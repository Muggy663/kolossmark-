<script setup lang="ts">
// Spielermarkt: Angebote anderer Kommandanten annehmen oder eigene einstellen.
import { computed, onBeforeUnmount, ref } from 'vue'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { api, auth, db, errMsg } from '../firebase'
import { GOODS, GOOD_KEYS, TRADE_KEYS, type GoodKey, type TradeKey } from '../shared/frontier'
import type { PlayerState, ResourceKey } from '../shared/economy'
import { MARKET_FEE, MARKET_MAX_OPEN, MARKET_HOURS, offerRatio, offerValid, MARKET_RATIO_MIN, MARKET_RATIO_MAX, type MarketOffer } from '../shared/market'
import { fmt, fmtDur } from '../format'
import { toast } from '../toast'
import { sfx } from '../sound'
import { Store } from 'lucide-vue-next'

const props = defineProps<{ live: PlayerState; now: number }>()
const me = computed(() => auth.currentUser?.uid ?? '')
const LABEL: Record<TradeKey, string> = {
  erz: '⛏ Erz', kristall: '💎 Kristall', plasma: '🧪 Plasma',
  splitter: `${GOODS.splitter.icon} ${GOODS.splitter.name}`, perlen: `${GOODS.perlen.icon} ${GOODS.perlen.name}`, urkern: `${GOODS.urkern.icon} ${GOODS.urkern.name}`,
}
const have = (k: TradeKey) => GOOD_KEYS.includes(k as GoodKey) ? props.live.goods[k as GoodKey] : props.live.res[k as ResourceKey]

const offers = ref<MarketOffer[]>([])
const unsub = onSnapshot(query(collection(db, 'market'), orderBy('createdAt', 'desc'), limit(60)),
  (s) => { offers.value = s.docs.map((d) => ({ ...(d.data() as Omit<MarketOffer, 'id'>), id: d.id })) }, () => {})
onBeforeUnmount(() => unsub())
const open = computed(() => offers.value.filter((o) => o.expiresAt > props.now))
const mine = computed(() => offers.value.filter((o) => o.seller === me.value))
const others = computed(() => open.value.filter((o) => o.seller !== me.value))

const give = ref<TradeKey>('erz')
const want = ref<TradeKey>('kristall')
const giveN = ref(5000)
const wantN = ref(3000)
const ratio = computed(() => offerRatio({ key: give.value, amount: giveN.value || 0 }, { key: want.value, amount: wantN.value || 0 }))
const valid = computed(() => giveN.value > 0 && wantN.value > 0 && offerValid({ key: give.value, amount: giveN.value }, { key: want.value, amount: wantN.value }))
const busy = ref(false)
const error = ref('')

async function run(f: () => Promise<unknown>, ok: string) {
  busy.value = true; error.value = ''
  try { await f(); toast('⚖ Spielermarkt', ok, 'success', 3000); sfx('trade') } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
const create = () => run(() => api.createOffer({ give: { key: give.value, amount: Math.floor(giveN.value) }, want: { key: want.value, amount: Math.floor(wantN.value) } }), 'Angebot eingestellt. Die Ware liegt bis dahin bei den Nomaden.')
const accept = (o: MarketOffer) => run(() => api.acceptOffer({ id: o.id }), `Gekauft: ${fmt(o.give.amount)} ${LABEL[o.give.key]}`)
const cancel = (o: MarketOffer) => run(() => api.cancelOffer({ id: o.id }), 'Angebot zurückgezogen, Ware ist wieder bei dir.')
</script>

<template>
  <div class="market">
    <h4><Store :size="15" /> Spielermarkt</h4>
    <p class="lead">Handle direkt mit anderen Kommandanten. Deine Ware liegt treuhänderisch bei den Nomaden, bis jemand annimmt
      (höchstens {{ MARKET_HOURS }} h). Der Verkäufer zahlt {{ MARKET_FEE * 100 }} % Gebühr. Unrealistische Preise lassen die Nomaden nicht zu.</p>

    <ul class="olist">
      <li v-if="!others.length" class="empty">Gerade keine fremden Angebote. Stell doch selbst eins ein!</li>
      <li v-for="o in others" :key="o.id">
        <div class="row1"><span class="give">{{ fmt(o.give.amount) }} {{ LABEL[o.give.key] }}</span><span class="arrow">für</span><span class="want">{{ fmt(o.want.amount) }} {{ LABEL[o.want.key] }}</span></div>
        <div class="row2"><span>von {{ o.sellerName }} · noch {{ fmtDur(o.expiresAt - now) }}</span>
          <button :disabled="busy || have(o.want.key) < o.want.amount" @click="accept(o)">{{ have(o.want.key) < o.want.amount ? 'Zu wenig' : 'Annehmen' }}</button></div>
      </li>
    </ul>

    <template v-if="mine.length">
      <h5>Deine Angebote ({{ mine.length }}/{{ MARKET_MAX_OPEN }})</h5>
      <ul class="olist">
        <li v-for="o in mine" :key="o.id" class="own">
          <div class="row1"><span class="give">{{ fmt(o.give.amount) }} {{ LABEL[o.give.key] }}</span><span class="arrow">für</span><span class="want">{{ fmt(o.want.amount) }} {{ LABEL[o.want.key] }}</span></div>
          <div class="row2"><span>{{ o.expiresAt > now ? `läuft noch ${fmtDur(o.expiresAt - now)}` : 'abgelaufen – zurückziehen' }}</span><button :disabled="busy" @click="cancel(o)">Zurückziehen</button></div>
        </li>
      </ul>
    </template>

    <h5>Neues Angebot</h5>
    <div class="form">
      <label>Ich gebe<input v-model.number="giveN" type="number" min="1" inputmode="numeric" /><select v-model="give"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ LABEL[k] }}</option></select></label>
      <label>und will<input v-model.number="wantN" type="number" min="1" inputmode="numeric" /><select v-model="want"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ LABEL[k] }}</option></select></label>
      <p :class="['ratio', { bad: !valid }]">Preis: {{ (ratio * 100).toFixed(0) }} % des üblichen Werts (erlaubt {{ MARKET_RATIO_MIN * 100 }}–{{ MARKET_RATIO_MAX * 100 }} %) · du hast {{ fmt(have(give)) }}</p>
      <button class="go" :disabled="busy || !valid || have(give) < giveN || mine.length >= MARKET_MAX_OPEN" @click="create">Angebot einstellen</button>
    </div>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.market { margin-top: 14px; display: grid; gap: 6px; }
h4 { margin: 0; font-family: var(--display); color: #ffe39a; display: flex; align-items: center; gap: 6px; }
h5 { margin: 6px 0 0; font-size: 12px; color: #9fb4ff; }
.lead { margin: 0; font-size: 11.5px; color: var(--muted); }
.olist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.olist li { border-radius: 12px; padding: 8px 10px; background: linear-gradient(160deg, rgba(28,36,78,0.55), rgba(10,14,34,0.55)); border: 1px solid rgba(255,227,154,0.18); }
.olist li.own { border-color: rgba(127,227,255,0.3); }
.olist .empty { font-size: 12px; color: var(--muted); }
.row1 { display: flex; flex-wrap: wrap; gap: 6px; align-items: baseline; font-weight: 600; }
.give { color: #7dffb0; } .want { color: #ffe39a; } .arrow { font-size: 11px; color: var(--muted); font-weight: 400; }
.row2 { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--muted); margin-top: 4px; }
.row2 button { border-radius: 9px; padding: 4px 10px; font-size: 12px; }
.form { display: grid; gap: 5px; }
.form label { display: grid; grid-template-columns: 70px 1fr 1fr; gap: 5px; align-items: center; font-size: 12px; }
.form input, .form select { min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 5px; font: inherit; }
.ratio { margin: 0; font-size: 11px; color: #9fe8ff; } .ratio.bad { color: #ff8a8a; }
.go { border-radius: 10px; padding: 7px; font-weight: 700; color: #1a1204; border: none; background: linear-gradient(100deg, #ffd76a, #ffb36a); }
.go:disabled { color: var(--text); background: rgba(40,52,110,0.6); }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
