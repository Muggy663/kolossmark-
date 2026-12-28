<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { PlayerState } from '../shared/economy'
import { TRADE_KEYS, GOODS, type TradeKey } from '../shared/frontier'
import { ORDER_FEE, checkNewOrder, afterFee, type P9OrderRow } from '../shared/p9trade'
import { specOrderFee } from '../shared/p9branch'
import { marketLabel } from '../shared/market'
import { api, failMsg } from '../firebase'
import { fmt, fmtDur } from '../format'
import { toast } from '../toast'
import { t } from '../i18n'
const props = defineProps<{ live: PlayerState; now: number }>()
const open = ref(false)
const busy = ref(false)
const error = ref('')
const give = ref<TradeKey>('erz')
const want = ref<TradeKey>('kristall')
const giveN = ref(1000)
const wantN = ref(625)
const mine = ref<P9OrderRow[]>([])
const list = ref<P9OrderRow[]>([])
const next = ref<{ expiresAt: number; id: string } | null>(null)
const loaded = ref(false)
const fee = computed(() => specOrderFee(props.live.spec, ORDER_FEE))
const have = (k: TradeKey) => (k in GOODS ? props.live.goods[k as keyof PlayerState['goods']] : props.live.res[k as keyof PlayerState['res']])
const problem = computed(() => {
  const bad = checkNewOrder({ key: give.value, amount: giveN.value }, { key: want.value, amount: wantN.value }, undefined, props.now)
  if (bad === 'rate') return 'Der Kurs darf höchstens das Dreifache des üblichen Werts sein.'
  if (bad) return 'Bitte Ware und Menge prüfen.'
  return have(give.value) < giveN.value ? 'Davon hast du nicht genug.' : ''
})
const nonce = () => Array.from(crypto.getRandomValues(new Uint8Array(9)), (b) => (b % 36).toString(36)).join('')
let alive = true
onBeforeUnmount(() => { alive = false })
async function load(more = false) {
  busy.value = true; error.value = ''
  try {
    if (!more) { const m = await api.p9OrderList({ mine: true }); if (!alive) return; mine.value = m.data.orders; if (m.data.returned) toast('Aufträge abgelaufen', `${m.data.returned} Ware(n) sind zurück in deinem Lager.`, 'info', 3500) }
    const r = await api.p9OrderList({ limit: 15, after: more ? next.value : null })
    if (!alive) return
    list.value = more ? [...list.value, ...r.data.orders] : r.data.orders
    next.value = r.data.next ?? null; loaded.value = true
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
function toggle() { open.value = !open.value; if (open.value && !loaded.value) void load() }
async function create() {
  if (problem.value) return
  busy.value = true; error.value = ''
  try { await api.p9OrderCreate({ give: { key: give.value, amount: giveN.value }, want: { key: want.value, amount: wantN.value }, nonce: nonce() }); toast('Auftrag eingestellt', 'Die Ware liegt in Treuhand. Nach 48 Stunden läuft der Auftrag ab.', 'success', 3500) } catch (e) { error.value = failMsg(e); busy.value = false; return }
  busy.value = false; await load()
}
async function take(o: P9OrderRow) {
  busy.value = true; error.value = ''
  try { const r = await api.p9OrderTake({ id: o.id }); toast('Gehandelt', `Du bekommst ${fmt(r.data.got)} ${marketLabel(o.give.key)}.`, 'success', 3500) } catch (e) { error.value = failMsg(e); busy.value = false; return }
  busy.value = false; await load()
}
async function cancel(o: P9OrderRow) {
  busy.value = true; error.value = ''
  try { await api.p9OrderCancel({ id: o.id }) } catch (e) { error.value = failMsg(e); busy.value = false; return }
  busy.value = false; await load()
}
const side = (s: { key: string; amount: number }) => `${fmt(s.amount)} ${marketLabel(s.key)}`
const left = (o: P9OrderRow) => (o.expired ? t('abgelaufen') : fmtDur(o.expiresAt - props.now))
</script>
<template>
  <section class="p9o">
    <button class="head" :aria-expanded="open" @click="toggle">{{ $t('Handelsaufträge') }} <small>{{ $t('Spieler tauschen untereinander') }}</small></button>
    <div v-if="open" class="body">
      <p class="hint">{{ $t(`Du gibst Ware in Treuhand und nennst deinen Wunsch. ${Math.round(fee * 100)} % Gebühr verbrennen auf jeder Seite. Aufträge laufen nach 48 Stunden ab, Konten unter 3 Tagen handeln noch nicht.`) }}</p>
      <div class="form">
        <label>{{ $t('Ich gebe') }}
          <span><input v-model.number="giveN" type="number" min="1" inputmode="numeric" />
            <select v-model="give"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ marketLabel(k) }}</option></select></span>
        </label>
        <label>{{ $t('Ich will') }}
          <span><input v-model.number="wantN" type="number" min="1" inputmode="numeric" />
            <select v-model="want"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ marketLabel(k) }}</option></select></span>
        </label>
        <small v-if="!problem">{{ $t(`Der Käufer bekommt ${fmt(afterFee(giveN || 0, fee))}, du bekommst ${fmt(afterFee(wantN || 0, fee))}.`) }}</small>
        <small v-else class="err">{{ $t(problem) }}</small>
        <button class="go" :disabled="busy || !!problem" @click="create">{{ $t('Auftrag einstellen') }}</button>
      </div>
      <h5 v-if="mine.length">{{ $t('Meine Aufträge') }}</h5>
      <ul v-if="mine.length" class="rows">
        <li v-for="o in mine" :key="o.id"><span>{{ side(o.give) }} → {{ side(o.want) }}<small>{{ left(o) }}</small></span><button :disabled="busy" @click="cancel(o)">{{ $t('Zurückziehen') }}</button></li>
      </ul>
      <h5>{{ $t('Offene Aufträge') }}</h5>
      <ul v-if="list.length" class="rows">
        <li v-for="o in list" :key="o.id"><span>{{ $t(`${o.maker} gibt`) }} {{ side(o.give) }} → {{ $t('will') }} {{ side(o.want) }}<small>{{ $t(`Kurs ×${o.rate}`) }} · {{ left(o) }}</small></span>
          <button :disabled="busy || o.mine || have(o.want.key) < o.want.amount" @click="take(o)">{{ $t('Annehmen') }}</button></li>
      </ul>
      <p v-else-if="loaded" class="hint">{{ $t('Gerade gibt es keine offenen Aufträge.') }}</p>
      <button v-if="next" :disabled="busy" @click="load(true)">{{ $t('Mehr laden') }}</button>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </div>
  </section>
</template>
<style scoped>
.p9o { border-radius: 12px; border: 1px solid rgba(160, 190, 255, 0.2); background: var(--panel, rgba(10, 14, 34, 0.78)); }
.head { width: 100%; text-align: left; padding: 8px 10px; font-size: 12.5px; background: transparent; border: 0; }
.head small { margin-left: 6px; color: var(--muted, #9aa6cc); }
.body { display: grid; gap: 6px; padding: 0 10px 10px; }
.hint { margin: 0; font-size: 11.5px; color: var(--muted, #9aa6cc); }
.form { display: grid; gap: 6px; } label { display: grid; gap: 2px; font-size: 12px; }
label span { display: flex; gap: 6px; } input { width: 40%; min-width: 0; } select { flex: 1; min-width: 0; }
h5 { margin: 4px 0 0; font-size: 12.5px; }
.rows { margin: 0; padding: 0; list-style: none; display: grid; gap: 6px; }
.rows li { display: flex; justify-content: space-between; gap: 8px; align-items: center; font-size: 12px; }
.rows small { display: block; color: var(--muted, #9aa6cc); font-size: 11px; }
button { padding: 5px 10px; border-radius: 9px; font-size: 12px; }
.go { border-color: #7dffb0 !important; color: #7dffb0 !important; }
.err { margin: 0; font-size: 12px; color: #ff8a8a; }
@media (pointer: coarse) { button { min-height: 40px; } }
</style>
