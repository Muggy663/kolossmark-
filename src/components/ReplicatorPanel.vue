<script setup lang="ts">
import { computed, ref } from 'vue'
import { RESOURCE_KEYS, replicatorQuote, replicatorRate, replicatorMax, type PlayerState, type ResourceKey } from '../shared/economy'
import { api, errMsg, failMsg } from '../firebase'
import { RES_LABEL, fmt } from '../format'
import { toast } from '../toast'
import { t } from '../i18n'
import { useConfirmFx } from '../confirmFx'
import { Boxes } from 'lucide-vue-next'
import { halfOf } from '../shared/r5util'

const props = defineProps<{ live: PlayerState }>()
const lv = computed(() => props.live.buildings.replikator ?? 0)
const from = ref<ResourceKey>('kristall')
const to = ref<ResourceKey>('erz')
const amount = ref(1000)
const max = computed(() => replicatorMax(lv.value))
const amt = computed(() => Math.max(0, Math.min(max.value, Math.floor(amount.value || 0))))
const got = computed(() => replicatorQuote(lv.value, props.live.genes, from.value, to.value, amt.value))
const rate = computed(() => replicatorRate(lv.value, props.live.genes))
const busy = ref(false)
const error = ref('')
const { fx, fire, on } = useConfirmFx()
function flip() { const f = from.value; from.value = to.value; to.value = f }
function half() { amount.value = halfOf(Math.min(max.value, Math.floor(props.live.res[from.value]))) }
const lossPct = computed(() => Math.max(0, Math.round((1 - rate.value) * 100)))
function all() { amount.value = Math.min(max.value, Math.floor(props.live.res[from.value])) }
async function run() {
  busy.value = true; error.value = ''
  try {
    const spent = amt.value, gain = got.value
    await api.replicate({ from: from.value, to: to.value, amount: spent })
    fire('rep', null, `−${fmt(spent)} ${t(RES_LABEL[from.value])}  +${fmt(gain)} ${t(RES_LABEL[to.value])}`)
    toast('🧊 Replikator', `${fmt(spent)} ${t(RES_LABEL[from.value])} → ${fmt(gain)} ${t(RES_LABEL[to.value])}`, 'success', 3200)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <section :class="['rep', { 'fx-on': on('rep') }]">
    <span v-if="on('rep')" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
    <h4><Boxes :size="15" /> {{ $t('Replikator') }} <span v-if="lv">{{ $t(`Stufe ${lv} · Kurs ${Math.round(rate * 100)} %`) }}</span></h4>
    <p v-if="!lv" class="hint">{{ $t('Bau den Replikator (Sternenfahrer-Technik, ab Kolossherz 3, braucht Kristallsieb 5 und Genlabor 2). Dann wandelst du Rohstoffe direkt an Bord um – ohne Station, aber mit Verlust.') }}</p>
    <template v-else>
      <div class="row">
        <select v-model="from" :aria-label="$t('Von')"><option v-for="k in RESOURCE_KEYS" :key="k" :value="k">{{ $t(RES_LABEL[k]) }}</option></select>
        <input v-model.number="amount" type="number" min="1" :max="max" inputmode="numeric" :aria-label="$t('Menge')" />
        <button type="button" class="arrow flip" :title="$t('Quelle und Ziel tauschen')" :aria-label="$t('Quelle und Ziel tauschen')" @click="flip">⇄</button>
        <select v-model="to" :aria-label="$t('Nach')"><option v-for="k in RESOURCE_KEYS" :key="k" :value="k">{{ $t(RES_LABEL[k]) }}</option></select>
        <b class="got" aria-live="polite">{{ fmt(got) }}</b>
      </div>
      <div class="quick" role="group" :aria-label="$t('Menge wählen')">
        <button type="button" :disabled="live.res[from] < 2" @click="half">{{ $t('Hälfte') }}</button>
        <button type="button" :disabled="live.res[from] < 1" @click="all">{{ $t('Alles') }}</button>
      </div>
      <small v-if="amt > 0 && from !== to" class="after">{{ $t(`Danach bleiben ${fmt(Math.max(0, live.res[from] - amt))} ${$t(RES_LABEL[from])} · du bekommst ${fmt(got)} ${$t(RES_LABEL[to])} (Verlust ${lossPct} %).`) }}</small>
      <small>{{ $t(`Höchstens ${fmt(max)} je Vorgang · vorhanden ${fmt(live.res[from])}.`) }}
        {{ $t('Fester Kurs nach Wert (Kristall 1,6 · Plasma 3 Erz), unabhängig von den Nomaden.') }}</small>
      <small v-if="live.res[from] < amt" class="short">{{ $t(`Dir fehlen ${fmt(Math.ceil(amt - live.res[from]))} ${$t(RES_LABEL[from])}.`) }}</small>
      <button class="go" :disabled="busy || from === to || got < 1 || amt < 1 || live.res[from] < amt" @click="run">{{ $t('Replizieren') }}</button>
    </template>
    <p v-if="error" class="err">{{ error }}</p>
  </section>
</template>

<style scoped>
.rep { display: grid; gap: 6px; padding: 10px; border-radius: 14px; border: 1px solid rgba(185,168,255,0.35);
  background: linear-gradient(160deg, rgba(60,40,140,0.35), rgba(8,11,28,0.6)); }
h4 { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 13px; color: #d9cfff; }
h4 span { margin-left: auto; font-weight: 400; font-size: 11px; color: var(--muted); }
.hint { margin: 0; font-size: 12px; color: var(--muted); }
.row { display: grid; grid-template-columns: minmax(86px, 1.2fr) minmax(0, 1fr) auto minmax(70px, 1fr) auto; gap: 4px; align-items: center; }
.row select, .row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 4px; width: 100%; box-sizing: border-box; font-size: 12px; min-width: 0; }
.arrow { opacity: 0.6; }
.got { color: #b9a8ff; font-size: 13px; min-width: 40px; text-align: right; }
small { font-size: 10px; color: var(--muted); } small a { color: #9fb4ff; }
.go { width: 100%; padding: 7px !important; border-color: #b9a8ff !important; color: #d9cfff !important; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
.short { color: #ff9f7a; }
@media (max-width: 380px) { .row { grid-template-columns: 1fr 1fr; } .arrow { display: none; } }
.flip { padding: 2px 9px; min-height: 40px; min-width: 40px; }
.row select, .row input { min-height: 40px; font-size: 13px; }
.quick { display: flex; gap: 6px; }
.quick button { min-height: 40px; padding: 4px 14px !important; border-radius: 10px; font-size: 12px; }
.after { color: #cbbfff; font-size: 11px; }
.go { min-height: 40px; }
</style>
