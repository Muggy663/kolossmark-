<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { generateSystem, WORLD_SEED, colossusPos, dist, type Colossus } from '../shared/world'
import {
  GOODS, GOOD_KEYS, TRADE_KEYS, BAZAAR_RANGE, TRADE_FEE, tradeQuote, tradeValue, stationFactor, tradeNeed,
  type GoodKey, type TradeKey,
} from '../shared/frontier'
import type { PlayerState, ResourceKey } from '../shared/economy'
import { dayOf } from '../shared/daily'
import { api, errMsg, failMsg } from '../firebase'
import { fmt } from '../format'
import { toast } from '../toast'
import { useConfirmFx } from '../confirmFx'
import MarketPanel from './MarketPanel.vue'
import P9Orders from './P9Orders.vue'
import RelicPanel from './RelicPanel.vue'
import ReplicatorPanel from './ReplicatorPanel.vue'
import FactionsPanel from './FactionsPanel.vue'
import { nomadBonus } from '../shared/factions'
import { colonyTradeMult } from '../shared/colonies'
import { t, intlLocale } from '../i18n'

const props = defineProps<{ live: PlayerState; colossus: Colossus; now: number }>()
const { stations } = generateSystem(WORLD_SEED)

const LABEL: Record<TradeKey, string> = {
  erz: '⛏ Erz', kristall: '💎 Kristall', plasma: '🧪 Plasma',
  splitter: `${GOODS.splitter.icon} ${GOODS.splitter.name}`, perlen: `${GOODS.perlen.icon} ${GOODS.perlen.name}`, urkern: `${GOODS.urkern.icon} ${GOODS.urkern.name}`,
}
const day = computed(() => dayOf(props.now))
const ranked = computed(() => stations.map((s) => ({ s, d: dist(colossusPos(props.colossus, props.now), s.pos) })).sort((a, b) => a.d - b.d))
const stationId = ref(ranked.value[0].s.id)
const station = computed(() => ranked.value.find((r) => r.s.id === stationId.value)!)
const atBazaar = computed(() => station.value.d <= BAZAAR_RANGE)

const from = ref<TradeKey>('erz')
const to = ref<TradeKey>('kristall')
const amount = ref(1000)
const have = (k: TradeKey) => GOOD_KEYS.includes(k as GoodKey) ? props.live.goods[k as GoodKey] : props.live.res[k as ResourceKey]
const gotFor = (f: TradeKey, t2: TradeKey, n: number) => Math.floor(tradeQuote(stationId.value, f, t2, Math.floor(n || 0), day.value, atBazaar.value) * nomadBonus(props.live.rep, atBazaar.value, TRADE_FEE) * colonyTradeMult(props.live.colonies))
const quote = computed(() => gotFor(from.value, to.value, amount.value))
// „Ich brauche …“: Wunschmenge eingeben, der Einsatz wird zurückgerechnet (Server rechnet bei der Ausführung selbst nach)
const mode = ref<'give' | 'need'>('give')
const wantN = ref(25000)
const QUICK = [1000, 5000, 10000, 25000, 50000, 100000]
const needCost = (f: TradeKey) => f === to.value ? null : tradeNeed(Math.floor(wantN.value || 0), (n) => gotFor(f, to.value, n))
const needFor = computed(() => needCost(from.value))
const needGot = computed(() => needFor.value == null ? 0 : gotFor(from.value, to.value, needFor.value))
/** Was der gesamte Bestand des gewählten Rohstoffs höchstens bringt (nächstmögliche Menge). */
const maxGot = computed(() => gotFor(from.value, to.value, Math.floor(have(from.value))))
const options = computed(() => TRADE_KEYS.filter((k) => k !== to.value).map((k) => ({ k, cost: needCost(k) })))
/** Günstigste Quelle nach Erz-Wert, nur unter den Rohstoffen, die du dafür auch hast. */
const bestKey = computed(() => {
  let best: TradeKey | '' = '', bv = Infinity
  for (const o of options.value) {
    if (o.cost == null || have(o.k) < o.cost) continue
    const v = o.cost * tradeValue(stationId.value, o.k, day.value)
    if (v < bv) { bv = v; best = o.k }
  }
  return best
})
const needOk = computed(() => needFor.value != null && have(from.value) >= needFor.value)
const busy = ref(false)
const error = ref('')
const { fx, fire, on } = useConfirmFx()

// Fast den ganzen Bestand eines Sonderguts abgeben: erst nach zweitem Tipp
const armedTrade = ref(false)
let tradeTimer: ReturnType<typeof setTimeout> | null = null
onBeforeUnmount(() => { if (tradeTimer) clearTimeout(tradeTimer) })
watch([from, to, amount, wantN, mode], () => { armedTrade.value = false })
const spendNow = computed(() => mode.value === 'need' ? (needFor.value ?? 0) : Math.floor(amount.value || 0))
const bigGood = computed(() => GOOD_KEYS.includes(from.value as GoodKey) && spendNow.value > 0 && spendNow.value >= have(from.value) * 0.9)
const tradeLabel = computed(() => armedTrade.value ? t('Wirklich? Fast alles abgeben – noch einmal tippen') : t('⚖ Handeln'))
function askTrade() {
  if (bigGood.value && !armedTrade.value) {
    armedTrade.value = true
    if (tradeTimer) clearTimeout(tradeTimer)
    tradeTimer = setTimeout(() => { armedTrade.value = false }, 6000)
    return
  }
  armedTrade.value = false
  void doTrade()
}
async function doTrade() {
  busy.value = true; error.value = ''
  try {
    const need = mode.value === 'need'
    const r = await api.trade(need ? { station: stationId.value, from: from.value, to: to.value, want: Math.floor(wantN.value) } : { station: stationId.value, from: from.value, to: to.value, amount: Math.floor(amount.value) })
    const paid = need ? r.data.paid : Math.floor(amount.value)
    fire('trade', null, `−${fmt(paid)} ${t(LABEL[from.value])}  +${fmt(r.data.got)} ${t(LABEL[to.value])}`)
    toast('⚖ Handel abgeschlossen', `${fmt(paid)} ${t(LABEL[from.value])} → ${fmt(r.data.got)} ${t(LABEL[to.value])}`, 'success', 3500)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
function swap() { const f = from.value; from.value = to.value; to.value = f }
const trend = (k: TradeKey) => { const f = stationFactor(stationId.value, k, day.value); return f > 1.1 ? '▲' : f < 0.9 ? '▼' : '•' }
</script>

<template>
  <div class="trade">
    <p class="lead">{{ $t(`Die Nomaden handeln an den drei Stationen zu wechselnden Tageskursen. Liegt dein Koloss in Reichweite eines Basars, entfällt die Gebühr von ${TRADE_FEE * 100} %.`) }}</p>

    <div class="goods">
      <div v-for="g in GOOD_KEYS" :key="g" class="good" :title="$t(GOODS[g].desc)">
        <span class="ic">{{ GOODS[g].icon }}</span><strong>{{ fmt(live.goods[g]) }}</strong><small>{{ $t(GOODS[g].name) }}</small>
      </div>
    </div>

    <div class="stations">
      <button v-for="r in ranked" :key="r.s.id" :class="{ on: stationId === r.s.id, near: r.d <= BAZAAR_RANGE }" @click="stationId = r.s.id">
        {{ $t(r.s.name) }}<small>{{ r.d <= BAZAAR_RANGE ? $t('✓ in Reichweite') : $t(`${Math.round(r.d)} Einh.`) }}</small>
      </button>
    </div>

    <table class="rates">
      <tr v-for="k in TRADE_KEYS" :key="k">
        <td>{{ $t(LABEL[k]) }}</td>
        <td class="v">{{ $t(`${tradeValue(stationId, k, day).toLocaleString(intlLocale(), { minimumFractionDigits: k === 'erz' ? 0 : 2, maximumFractionDigits: k === 'erz' ? 0 : 2 })} Erz`) }}</td>
        <td :class="['tr', trend(k) === '▲' ? 'up' : trend(k) === '▼' ? 'down' : '']">{{ trend(k) }}</td>
      </tr>
    </table>

    <div class="seg" role="group" :aria-label="$t('Handelsart')">
      <button :class="{ on: mode === 'give' }" :aria-pressed="mode === 'give'" @click="mode = 'give'">{{ $t('Ich gebe …') }}</button>
      <button :class="{ on: mode === 'need' }" :aria-pressed="mode === 'need'" data-need @click="mode = 'need'">{{ $t('Ich brauche …') }}</button>
    </div>
    <div v-if="mode === 'need'" :class="['need', { 'fx-on': on('trade') }]">
      <span v-if="on('trade')" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
      <label class="nrow">{{ $t('Ich brauche') }}
        <input v-model.number="wantN" type="number" min="1" inputmode="numeric" />
        <select v-model="to"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ $t(LABEL[k]) }}</option></select>
      </label>
      <div class="chips"><button v-for="n in QUICK" :key="n" type="button" :class="{ on: wantN === n }" @click="wantN = n">{{ fmt(n) }}</button></div>
      <ul class="opts">
        <li v-for="o in options" :key="o.k" :class="{ pick: from === o.k, short: o.cost == null || have(o.k) < o.cost }" role="button" tabindex="0" :aria-pressed="from === o.k" @click="from = o.k" @keydown.enter.prevent="from = o.k" @keydown.space.prevent="from = o.k">
          <span>{{ $t('Dafür gibst du') }} <em v-if="bestKey === o.k" class="best">{{ $t('günstigste Wahl') }}</em></span>
          <b>{{ o.cost == null ? '–' : fmt(o.cost) }} {{ $t(LABEL[o.k]) }}</b>
          <small>{{ o.cost == null ? $t('nicht möglich') : have(o.k) >= o.cost ? $t(`du hast ${fmt(have(o.k))}`) : $t(`es fehlen ${fmt(o.cost - have(o.k))}`) }}</small>
        </li>
      </ul>
      <p v-if="needFor != null" class="sum">{{ $t(`Du gibst ${fmt(needFor)} ${$t(LABEL[from])} und bekommst ${fmt(needGot)} ${$t(LABEL[to])}`) }} · {{ atBazaar ? $t('ohne Gebühr') : $t(`inkl. ${TRADE_FEE * 100} % Gebühr`) }}</p>
      <p v-if="needFor != null && needOk" class="after">{{ $t(`Danach bleiben dir ${fmt(have(from) - needFor)} ${$t(LABEL[from])}.`) }}</p>
      <p v-if="needFor != null && !needOk && maxGot > 0" class="sum short">{{ $t(`Mit deinem Bestand bekommst du höchstens ${fmt(maxGot)} ${$t(LABEL[to])}.`) }} <a href="#" @click.prevent="wantN = maxGot">{{ $t('Diese Menge nehmen') }}</a></p>
      <button :class="['go', { danger: armedTrade }]" :disabled="busy || !needOk" @click="askTrade">{{ tradeLabel }}</button>
    </div>
    <div v-if="mode === 'give'" :class="['form', { 'fx-on': on('trade') }]">
      <span v-if="on('trade')" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
      <div class="side">
        <label>{{ $t('Gib') }}</label>
        <select v-model="from" :aria-label="$t('Gib')"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ $t(LABEL[k]) }}</option></select>
        <input v-model.number="amount" type="number" min="1" inputmode="numeric" :aria-label="$t('Menge')" />
        <small>{{ $t(`vorhanden: ${fmt(have(from))} ·`) }} <a href="#" @click.prevent="amount = Math.floor(have(from))">{{ $t('alles') }}</a></small>
        <small v-if="amount > 0 && have(from) >= amount">{{ $t(`danach bleiben ${fmt(have(from) - Math.floor(amount))}`) }}</small>
        <small v-else-if="amount > have(from)">{{ $t(`Dir fehlen ${fmt(Math.ceil(amount - have(from)))}`) }}</small>
      </div>
      <button class="swap" :title="$t('Tauschen')" :aria-label="$t('Tauschen')" @click="swap">⇄</button>
      <div class="side">
        <label>{{ $t('Erhalte') }}</label>
        <select v-model="to"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ $t(LABEL[k]) }}</option></select>
        <div class="q">{{ fmt(quote) }}</div>
        <small>{{ atBazaar ? $t('ohne Gebühr') : $t(`inkl. ${TRADE_FEE * 100} % Gebühr`) }}</small>
      </div>
    </div>
    <button v-if="mode === 'give'" :class="['go', { danger: armedTrade }]" :disabled="busy || quote < 1 || from === to || have(from) < amount" @click="askTrade">{{ tradeLabel }}</button>
    <FactionsPanel :live="live" />
    <ReplicatorPanel :live="live" />
    <RelicPanel :live="live" />
    <MarketPanel :live="live" :now="now" />
    <P9Orders :live="live" :now="now" />
  </div>
</template>

<style scoped>
.trade { display: grid; gap: 8px; }
.lead { margin: 0; font-size: 12px; opacity: 0.75; }
.goods { display: grid; grid-template-columns: repeat(3, 1fr); gap: 5px; }
.good { background: rgba(60,40,120,0.3); border: 1px solid rgba(201,182,255,0.3); border-radius: 8px; padding: 6px; text-align: center; display: grid; }
.good .ic { font-size: 18px; } .good small { font-size: 10px; opacity: 0.7; }
.stations { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
.stations button { font-size: 11px; padding: 5px 2px !important; display: grid; }
.stations small { font-size: 9px; opacity: 0.7; }
.stations button.on { border-color: #7dffb0 !important; color: #7dffb0 !important; }
.stations button.near small { color: #7dffb0; opacity: 1; }
.rates { width: 100%; font-size: 12px; border-collapse: collapse; }
.rates td { padding: 2px 4px; border-bottom: 1px solid rgba(120,160,255,0.1); }
.rates .v { text-align: right; opacity: 0.85; }
.tr { width: 16px; text-align: center; } .up { color: #7dffb0; } .down { color: #ff8a8a; }
.form { display: grid; grid-template-columns: 1fr auto 1fr; gap: 6px; align-items: center; }
.side { display: grid; gap: 3px; }
.side label { font-size: 11px; opacity: 0.7; }
.side select, .side input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 5px; padding: 4px; width: 100%; box-sizing: border-box; font-size: 12px; }
.side small { font-size: 10px; opacity: 0.6; } .side a { color: #9fb4ff; }
.q { font-size: 16px; font-weight: 700; color: #7dffb0; text-align: center; padding: 3px; }
.swap { padding: 4px 8px !important; }
.seg { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 3px; border-radius: 11px; background: rgba(8,12,30,0.6); border: 1px solid var(--line); }
.seg button { border-radius: 8px; padding: 6px; font-size: 12px; background: transparent; border-color: transparent; }
.seg button.on { background: linear-gradient(100deg, rgba(125,255,176,0.22), rgba(127,227,255,0.18)); border-color: rgba(125,255,176,0.5); color: #fff; }
.need { display: grid; gap: 6px; position: relative; }
.nrow { display: grid; grid-template-columns: auto 1fr 1fr; gap: 6px; align-items: center; font-size: 12px; }
.nrow input, .nrow select { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 5px; padding: 6px 4px; min-width: 0; box-sizing: border-box; font-size: 13px; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; } .chips button { padding: 5px 9px; font-size: 11.5px; border-radius: 999px; min-height: 30px; } .chips button.on { border-color: #7dffb0; color: #7dffb0; }
.opts { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.opts li { display: grid; grid-template-columns: 1fr auto; gap: 0 8px; padding: 6px 9px; border-radius: 10px; font-size: 12px; cursor: pointer; background: rgba(28,36,78,0.5); border: 1px solid rgba(120,160,255,0.2); transition: border-color .25s cubic-bezier(.2,.8,.3,1), transform .25s cubic-bezier(.2,.8,.3,1); }
.opts li span { grid-column: 1 / 2; opacity: 0.7; font-size: 11px; } .opts li b { grid-row: 1 / 3; grid-column: 2; align-self: center; color: #7dffb0; }
.opts li small { font-size: 10px; opacity: 0.65; }
.best { font-style: normal; font-size: 10px; padding: 0 6px; margin-left: 4px; border-radius: 999px; color: var(--mint); border: 1px solid rgba(125,255,176,0.45); }
.after { margin: 0; font-size: 11.5px; color: var(--muted); }
.opts li:focus-visible { outline: 2px solid var(--cyan); outline-offset: 1px; }
.opts li.short b { color: #ff9f7a; }
.opts li.pick { border-color: #7dffb0; transform: translateX(2px); }
.sum { margin: 0; font-size: 12px; color: #9fe8ff; } .sum.short { color: #ffb36a; } .sum a { color: #9fb4ff; }
.go { width: 100%; padding: 7px !important; border-color: #7dffb0 !important; color: #7dffb0 !important; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
