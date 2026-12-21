<script setup lang="ts">
import { computed, ref } from 'vue'
import { generateSystem, WORLD_SEED, colossusPos, dist, type Colossus } from '../shared/world'
import {
  GOODS, GOOD_KEYS, TRADE_KEYS, BAZAAR_RANGE, TRADE_FEE, tradeQuote, tradeValue, stationFactor,
  type GoodKey, type TradeKey,
} from '../shared/frontier'
import type { PlayerState, ResourceKey } from '../shared/economy'
import { dayOf } from '../shared/daily'
import { api, errMsg, failMsg } from '../firebase'
import { fmt } from '../format'
import { toast } from '../toast'
import { useConfirmFx } from '../confirmFx'
import MarketPanel from './MarketPanel.vue'
import RelicPanel from './RelicPanel.vue'
import ReplicatorPanel from './ReplicatorPanel.vue'
import FactionsPanel from './FactionsPanel.vue'
import { nomadBonus } from '../shared/factions'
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
const quote = computed(() => Math.floor(tradeQuote(stationId.value, from.value, to.value, Math.floor(amount.value || 0), day.value, atBazaar.value) * nomadBonus(props.live.rep, atBazaar.value, TRADE_FEE)))
const busy = ref(false)
const error = ref('')
const { fx, fire, on } = useConfirmFx()

async function doTrade() {
  busy.value = true; error.value = ''
  try {
    const r = await api.trade({ station: stationId.value, from: from.value, to: to.value, amount: Math.floor(amount.value) })
    fire('trade', null, `−${fmt(amount.value)} ${t(LABEL[from.value])}  +${fmt(r.data.got)} ${t(LABEL[to.value])}`)
    toast('⚖ Handel abgeschlossen', `${fmt(amount.value)} ${LABEL[from.value]} → ${fmt(r.data.got)} ${LABEL[to.value]}`, 'success', 3500)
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

    <div :class="['form', { 'fx-on': on('trade') }]">
      <span v-if="on('trade')" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
      <div class="side">
        <label>{{ $t('Gib') }}</label>
        <select v-model="from"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ $t(LABEL[k]) }}</option></select>
        <input v-model.number="amount" type="number" min="1" />
        <small>{{ $t(`vorhanden: ${fmt(have(from))} ·`) }} <a href="#" @click.prevent="amount = Math.floor(have(from))">{{ $t('alles') }}</a></small>
      </div>
      <button class="swap" :title="$t('Tauschen')" @click="swap">⇄</button>
      <div class="side">
        <label>{{ $t('Erhalte') }}</label>
        <select v-model="to"><option v-for="k in TRADE_KEYS" :key="k" :value="k">{{ $t(LABEL[k]) }}</option></select>
        <div class="q">{{ fmt(quote) }}</div>
        <small>{{ atBazaar ? $t('ohne Gebühr') : $t(`inkl. ${TRADE_FEE * 100} % Gebühr`) }}</small>
      </div>
    </div>
    <button class="go" :disabled="busy || quote < 1 || from === to || have(from) < amount" @click="doTrade">{{ $t('⚖ Handeln') }}</button>
    <FactionsPanel :live="live" />
    <ReplicatorPanel :live="live" />
    <RelicPanel :live="live" />
    <MarketPanel :live="live" :now="now" />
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
.go { width: 100%; padding: 7px !important; border-color: #7dffb0 !important; color: #7dffb0 !important; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
