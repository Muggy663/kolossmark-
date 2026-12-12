<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import ColossusView from './ColossusView.vue'
import { toast } from '../toast'
import { sfx } from '../sound'
import { UNITS, UNIT_KEYS, type UnitKey } from '../shared/units'
import {
  BUILDINGS, BUILDING_KEYS, RESOURCE_KEYS, cost, buildTime, capacity, buildingEffect,
  baseProduction, beltAt, BELT_BONUS, type BuildingKey, type PlayerState,
} from '../shared/economy'
import type { Belt, Colossus } from '../shared/world'
import type { Fleet, Report } from '../shared/types'
import { api, errMsg } from '../firebase'
import { RES_LABEL as labels, fmt, fmtDur } from '../format'
import WerftTab from './WerftTab.vue'
import FleetList from './FleetList.vue'
import ReportList from './ReportList.vue'
import HerdTab from './HerdTab.vue'
import { alliesInRange, RESONANCE_RANGE, type Herd } from '../shared/herds'
import { productionFactors } from '../shared/economy'
import { productionMult, rangeBonus, stormResist, GENES, GENE_KEYS } from '../shared/genome'
import GenomeTab from './GenomeTab.vue'
import QueueActions from './QueueActions.vue'
import { Shield, CloudFog, Hammer, Dna, Rocket, Navigation, ScrollText, Scale, Users } from 'lucide-vue-next'
import { speedCost, refundShare, isOverloaded, OVERLOAD_DECAY } from '../shared/economy'
import TradeTab from './TradeTab.vue'
import { GOODS, GOOD_KEYS } from '../shared/frontier'
import { kolossTier, buildingCap, BUILDING_UNLOCK } from '../shared/economy'
// Hauptgebäude zuerst
const BUILDING_ORDER = ['nervenzentrum', 'erzbohrer', 'kristallsieb', 'plasmazapfer', 'lager', 'werft', 'genlabor', 'heilnest'] as const

const props = defineProps<{
  live: PlayerState; now: number; colossus: Colossus; belts: Belt[]
  fleets: Fleet[]; reports: Report[]; myId: string; myName: string
  herd: Herd | null; allies: Colossus[]; allColossi: Colossus[]
}>()
defineEmits<{ replay: [r: Report]; protection: [] }>()
const shieldOn = computed(() => (props.colossus.shieldUntil ?? 0) > props.now)

type Tab = 'bau' | 'genom' | 'werft' | 'flotten' | 'berichte' | 'handel' | 'herde'
const compact = ref(localStorage.getItem('km-compact') === '1')
function toggleCompact() { compact.value = !compact.value; localStorage.setItem('km-compact', compact.value ? '1' : '0') }
const tier = computed(() => kolossTier(props.live.buildings.nervenzentrum))
const tierProgress = computed(() => {
  const t = tier.value
  if (!t.next) return 1
  return (props.live.buildings.nervenzentrum - t.level) / (t.next.level - t.level)
})
const capOf = (b: BuildingKey) => buildingCap(b, props.live.buildings.nervenzentrum)
const lockedBy = (b: BuildingKey) => BUILDING_UNLOCK[b] && props.live.buildings.nervenzentrum < BUILDING_UNLOCK[b]! ? BUILDING_UNLOCK[b] : 0
const tab = ref<Tab>('bau')
const error = ref('')
const busy = ref(false)

const belt = computed(() => beltAt(props.colossus, props.belts, props.now))
const range = computed(() => RESONANCE_RANGE + rangeBonus(props.live.genes))
// Alle ortsabhängigen Faktoren gemeinsam mit der Server-Formel berechnen
const factors = computed(() => productionFactors(props.colossus, props.belts, props.now, props.allies, range.value, stormResist(props.live.genes)))
const prod = computed(() => {
  const p = baseProduction(props.live.buildings)
  const g = productionMult(props.live.genes)
  for (const k of RESOURCE_KEYS) p[k] *= factors.value[k] * g
  return p
})
const cap = computed(() => capacity(props.live.buildings.lager))
const overloaded = computed(() => isOverloaded(props.live))
const resoPct = computed(() => Math.round((factors.value.reso - 1) * 100))
const stormShelter = computed(() => alliesInRange(props.colossus, props.allies, props.now, range.value).length)
const incomingCount = computed(() => props.fleets.filter((f) => f.target === props.myId && f.status === 'outbound').length)
const ownCount = computed(() => props.fleets.filter((f) => f.owner === props.myId).length)

function affordable(b: BuildingKey) {
  const c = cost(b, props.live.buildings[b] + 1)
  return RESOURCE_KEYS.every((k) => props.live.res[k] >= c[k])
}

const queueProgress = computed(() => {
  const q = props.live.queue
  if (!q) return 0
  const total = buildTime(q.building, q.level, props.live.buildings.nervenzentrum)
  return Math.max(0, Math.min(1, 1 - (q.finishAt - props.now) / total))
})
const view = ref<InstanceType<typeof ColossusView> | null>(null)
const launching = ref<{ b: BuildingKey; text: string; id: number } | null>(null)

async function doBuild(b: BuildingKey) {
  error.value = ''; busy.value = true
  const c = cost(b, props.live.buildings[b] + 1)
  try {
    await api.build({ building: b })
    launching.value = {
      b, id: Date.now(),
      text: RESOURCE_KEYS.filter((k) => c[k]).map((k) => `−${fmt(c[k])} ${labels[k]}`).join('  '),
    }
    setTimeout(() => { if (launching.value?.b === b) launching.value = null }, 1600)
    view.value?.startBuild(b)
    sfx('build')
  } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}

// Fertige Ausbauten und geschlüpfte Einheiten feiern
watch(() => BUILDING_KEYS.map((k) => props.live.buildings[k]), (lv, old) => {
  if (!old) return
  BUILDING_KEYS.forEach((k, i) => {
    if (lv[i] > old[i]) {
      view.value?.celebrate(k)
      toast(`✨ ${BUILDINGS[k].name} Stufe ${lv[i]}`, 'Ausbau abgeschlossen!', 'epic')
    }
  })
})
watch(() => GENE_KEYS.map((g) => props.live.genes[g]), (lv, old) => {
  if (!old) return
  GENE_KEYS.forEach((g, i) => {
    if (lv[i] > old[i]) {
      view.value?.celebrate('genlabor')
      toast(`🧬 ${GENES[g].name} Stufe ${lv[i]}`, `Mutation erfolgreich: ${GENES[g].effect(lv[i])}`, 'epic')
    }
  })
})
const unitCount = (k: UnitKey) => UNITS[k].kind === 'ship'
  ? props.live.ships[k as keyof PlayerState['ships']] : props.live.defense[k as keyof PlayerState['defense']]
watch(() => UNIT_KEYS.map(unitCount), (now, old) => {
  if (!old) return
  const born = UNIT_KEYS.map((k, i) => ({ k, n: now[i] - old[i] })).filter((x) => x.n > 0)
  if (born.length) toast('🐣 Zucht abgeschlossen', born.map((x) => `+${x.n} ${UNITS[x.k].name}`).join(', '), 'success', 3000)
})
</script>

<template>
  <aside :class="['base', { compact }]">
    <div class="titlebar">
      <div>
        <h2>{{ colossus.name }}</h2>
        <div class="rank" :title="tier.next ? `Nächster Rang: ${tier.next.name} (Kolossherz ${tier.next.level})` : 'Höchster Rang'">
          {{ tier.icon }} {{ tier.name }} · Kolossherz {{ live.buildings.nervenzentrum }}
          <span v-if="tier.next" class="rankbar"><i :style="{ width: tierProgress * 100 + '%' }" /></span>
        </div>
      </div>
      <button :class="['protbtn', { on: shieldOn || live.cloakedSince }]" title="Schutz: Schildkuppel und Tarnnebel" @click="$emit('protection')">
        <Shield v-if="!live.cloakedSince" :size="15" /><CloudFog v-else :size="15" />
      </button>
      <button class="fold" :title="compact ? 'Ansicht ausklappen' : 'Ansicht einklappen'" @click="toggleCompact">{{ compact ? '▴' : '▾' }}</button>
    </div>
    <ColossusView v-show="!compact" ref="view" :live="live" :hue="colossus.hue" :now="now" :storm="factors.storm" />
    <p class="sub">
      <template v-if="belt">Im {{ belt.name }}: ×{{ BELT_BONUS }} {{ labels[belt.resource] }}</template>
      <template v-else>Im freien Raum</template>
      <span v-if="resoPct > 0" class="reso"> · Schwarmresonanz +{{ resoPct }} %</span>
    </p>
    <p v-if="factors.storm" class="stormwarn">
      ⚡ Im Leerensturm! Erz/Kristall ×{{ factors.erz.toFixed(2) }}, Plasma ×{{ factors.plasma.toFixed(1) }}
      <template v-if="stormShelter > 0"> · 🐋 {{ stormShelter }} Verbündete schirmen ab</template>
    </p>

    <div class="res">
      <div v-for="k in RESOURCE_KEYS" :key="k" :class="['r', k]">
        <span class="n">{{ labels[k] }}</span>
        <span class="v" :class="{ full: live.res[k] >= cap, over: live.res[k] > cap * 1.001 }">{{ fmt(live.res[k]) }}</span>
        <span class="p">+{{ fmt(prod[k]) }}/h</span>
      </div>
      <div v-if="overloaded" class="overwarn">⚠ Überladen! Der Überschuss verdunstet ({{ OVERLOAD_DECAY * 100 }} %/h) und lockt Piraten an. Ausgeben, handeln oder Frachtgewölbe ausbauen.</div>
      <div class="cap">Lager: {{ fmt(cap) }} <span class="chronit" title="Chronit: Zeitwährung zum Beschleunigen. Gibt es für Missionen.">⧗ {{ live.chronit }}</span>
        <span v-for="g in GOOD_KEYS" v-show="live.goods[g]" :key="g" class="goodpill" :title="GOODS[g].name">{{ GOODS[g].icon }} {{ live.goods[g] }}</span>
      </div>
    </div>

    <nav class="tabs">
      <button data-tab="bau" :class="{ on: tab === 'bau' }" @click="tab = 'bau'"><i><Hammer :size="16" /></i>Bauen</button>
      <button data-tab="genom" :class="{ on: tab === 'genom', glow: !!live.research }" @click="tab = 'genom'"><i><Dna :size="16" /></i>Genom</button>
      <button data-tab="werft" :class="{ on: tab === 'werft' }" @click="tab = 'werft'"><i><Rocket :size="16" /></i>Werft</button>
      <button data-tab="flotten" :class="{ on: tab === 'flotten', alarm: incomingCount }" @click="tab = 'flotten'">
        <i><Navigation :size="16" /></i>Flotten<span v-if="ownCount || incomingCount" class="badge">{{ incomingCount ? '⚠' + incomingCount : ownCount }}</span>
      </button>
      <button data-tab="berichte" :class="{ on: tab === 'berichte' }" @click="tab = 'berichte'"><i><ScrollText :size="16" /></i>Berichte</button>
      <button data-tab="handel" :class="{ on: tab === 'handel' }" @click="tab = 'handel'"><i><Scale :size="16" /></i>Handel</button>
      <button data-tab="herde" :class="{ on: tab === 'herde' }" @click="tab = 'herde'"><i><Users :size="16" /></i>Herde</button>
    </nav>

    <template v-if="tab === 'bau'">
      <div v-if="live.queue" class="queue">
        🏗 {{ BUILDINGS[live.queue.building].name }} → Stufe {{ live.queue.level }}
        <strong>{{ fmtDur(live.queue.finishAt - now) }}</strong>
        <div class="pbar"><div class="pfill" :style="{ width: queueProgress * 100 + '%' }" /></div>
        <QueueActions kind="build" :cost="speedCost(live, 'build', now)" :chronit="live.chronit" :refund="refundShare(live, 'build', 0, now)" />
      </div>
      <ul class="blist">
        <li v-for="b in BUILDING_ORDER" :key="b" :class="{ launch: launching?.b === b, active: live.queue?.building === b, heart: b === 'nervenzentrum' }">
          <span v-if="launching?.b === b" :key="launching.id" class="float">{{ launching.text }}</span>
          <div class="head">
            <strong>{{ BUILDINGS[b].name }}</strong>
            <span class="lvl">Stufe {{ live.buildings[b] }}<small> / {{ capOf(b) }}</small></span>
          </div>
          <p class="desc">{{ BUILDINGS[b].desc }}</p>
          <p class="effect">
            <span class="now">{{ live.buildings[b] ? buildingEffect(b, live.buildings[b]) : 'noch nicht gebaut' }}</span>
            <span class="arrow">➜</span>
            <span class="up">{{ buildingEffect(b, live.buildings[b] + 1) }}</span>
          </p>
          <div class="cost">
            <template v-for="k in RESOURCE_KEYS" :key="k">
              <span v-if="cost(b, live.buildings[b] + 1)[k]" :class="k"
                :style="{ opacity: live.res[k] >= cost(b, live.buildings[b] + 1)[k] ? 1 : 0.45 }">
                {{ labels[k] }} {{ fmt(cost(b, live.buildings[b] + 1)[k]) }}
              </span>
            </template>
            <span class="time">⏱ {{ fmtDur(buildTime(b, live.buildings[b] + 1, live.buildings.nervenzentrum)) }}</span>
          </div>
          <button v-if="lockedBy(b)" disabled>🔒 Benötigt Kolossherz {{ lockedBy(b) }}</button>
          <button v-else-if="live.buildings[b] >= capOf(b)" disabled>🔒 Kolossherz ausbauen (Grenze {{ capOf(b) }})</button>
          <button v-else :class="{ main: b === 'nervenzentrum' }" :disabled="busy || !!live.queue || !affordable(b)" @click="doBuild(b)">
            Ausbauen auf {{ live.buildings[b] + 1 }}
          </button>
        </li>
      </ul>
      <p v-if="error" class="err">{{ error }}</p>
    </template>
    <GenomeTab v-else-if="tab === 'genom'" :live="live" :now="now" />
    <WerftTab v-else-if="tab === 'werft'" :live="live" :now="now" />
    <FleetList v-else-if="tab === 'flotten'" :fleets="fleets" :my-id="myId" :now="now" :live="live" />
    <TradeTab v-else-if="tab === 'handel'" :live="live" :colossus="colossus" :now="now" />
    <HerdTab v-else-if="tab === 'herde'" :herd="herd" :my-id="myId" :my-name="myName" :live="live"
      :colossus="colossus" :allies="allies" :now="now" :all-colossi="allColossi" />
    <ReportList v-else :reports="reports" :my-name="myName" @open="$emit('replay', $event)" />
  </aside>
</template>

<style scoped>
.base { position: absolute; top: 70px; left: 12px; bottom: 50px; width: 310px; overflow-y: auto;
  color: #dfe7ff; font: 13px var(--font); background: linear-gradient(170deg, rgba(16,22,52,0.9), rgba(8,11,28,0.9));
  border: 1px solid var(--line); border-radius: var(--radius); box-shadow: 0 12px 40px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.05); padding: 12px; backdrop-filter: blur(6px); box-sizing: border-box; }
h2 { margin: 0; color: #ffd76a; letter-spacing: 1px; }
.titlebar { display: flex; justify-content: space-between; align-items: flex-start; gap: 6px; margin-bottom: 8px; }
.rank { font-size: 11px; color: #c9b6ff; display: flex; align-items: center; gap: 6px; margin-top: 2px; }
.rankbar { display: inline-block; width: 60px; height: 4px; border-radius: 2px; background: rgba(201,182,255,0.2); overflow: hidden; }
.rankbar i { display: block; height: 100%; background: linear-gradient(90deg, #8a6aff, #ff8ae0); }
.fold { padding: 2px 9px !important; font-size: 14px; }
.titlebar > button { flex: 0 0 auto; }
.protbtn { padding: 4px 7px !important; margin-left: auto; display: grid; place-items: center; }
.protbtn.on { color: #9fe8ff !important; border-color: rgba(127,227,255,0.8) !important; box-shadow: 0 0 14px rgba(127,227,255,0.45) !important; }
.goodpill { margin-left: 6px; color: #e0d4ff; }
.chronit { margin-left: 8px; color: #9fe8ff; font-weight: 700; text-shadow: 0 0 8px rgba(120,220,255,0.6); }
.lvl small { opacity: 0.5; }
.blist li.heart { border: 1px solid rgba(255,215,106,0.35); background: linear-gradient(135deg, rgba(80,60,10,0.4), rgba(30,40,80,0.45)); }
.blist button.main { border-color: #ffd76a; color: #ffd76a; }
.sub { margin: 2px 0 10px; opacity: 0.8; }
.sub .reso { color: #7dffb0; }
.res { display: grid; gap: 4px; margin-bottom: 10px; }
.r { display: grid; grid-template-columns: 70px 1fr auto; gap: 6px; }
.v { font-weight: 600; text-align: right; }
.v.full { color: #ffb38a; }
.v.over { color: #ff5a5a; animation: overPulse 1s infinite alternate; }
@keyframes overPulse { to { text-shadow: 0 0 10px #ff3a3a; } }
.overwarn { font-size: 11.5px; color: #ffc0c0; background: rgba(150,20,30,0.35); border: 1px solid rgba(255,90,90,0.5); border-radius: 8px; padding: 5px 7px; }
.p { opacity: 0.7; font-size: 12px; }
.cap { font-size: 12px; opacity: 0.6; }
.erz .n, span.erz { color: #e0a878; }
.kristall .n, span.kristall { color: #7fe3ff; }
.plasma .n, span.plasma { color: #ff8ae0; }
.tabs { display: grid; grid-template-columns: repeat(7, 1fr); gap: 4px; margin-bottom: 10px; position: sticky; top: -12px; background: rgba(8,12,28,0.95); padding: 4px 0; z-index: 1; }
.tabs button { padding: 3px 0 4px; font-size: 9.5px; display: grid; justify-items: center; gap: 1px; position: relative; }
.tabs button i { font-style: normal; line-height: 0; display: grid; place-items: center; height: 17px; }
.tabs button.glow { border-color: rgba(125,255,176,0.6); box-shadow: 0 0 8px rgba(125,255,176,0.3); }
.tabs .badge { position: absolute; top: -4px; right: -3px; background: #3a4a8a; border-radius: 6px; padding: 0 3px; font-size: 9px; }
.stormwarn { margin: -6px 0 10px; font-size: 12px; color: #c9a8ff; background: rgba(120,60,200,0.18); border: 1px solid rgba(180,140,255,0.5); border-radius: 6px; padding: 5px 7px; animation: stormPulse 1.4s infinite alternate; }
@keyframes stormPulse { to { box-shadow: 0 0 12px rgba(180,140,255,0.45); } }
.tabs button.on { border-color: var(--gold); color: var(--gold); background: linear-gradient(180deg, rgba(90,70,20,0.75), rgba(40,30,10,0.75)); box-shadow: 0 0 14px rgba(255,215,106,0.3), inset 0 0 10px rgba(255,215,106,0.15); }
.tabs button i { transition: transform .2s; }
.tabs button:hover i { transform: translateY(-2px) scale(1.12); }
h2 { font-size: 17px; }
.tabs button.alarm { border-color: #ff5a5a; color: #ff8a8a; animation: pulse 1s infinite alternate; }
@keyframes pulse { to { background: #4a1018; } }
.badge { margin-left: 3px; font-size: 10px; }
.queue { background: rgba(255,215,106,0.12); border: 1px solid rgba(255,215,106,0.4); border-radius: 6px; padding: 6px 8px; margin-bottom: 10px; }
.queue strong { float: right; color: #ffd76a; }
.pbar { position: relative; height: 6px; margin-top: 6px; border-radius: 3px; background: rgba(0,0,0,0.45); overflow: hidden; }
.pfill { height: 100%; border-radius: 3px; background: linear-gradient(90deg, #b8860b, #ffd76a); box-shadow: 0 0 8px #ffd76a; transition: width 1s linear; position: relative; overflow: hidden; }
.pfill::after { content: ''; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 20%, rgba(255,255,255,0.6) 50%, transparent 80%); animation: shimmer 1.6s infinite; }
@keyframes shimmer { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
.blist { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.blist li { position: relative; background: rgba(30,40,80,0.45); border-radius: 6px; padding: 8px; border: 1px solid transparent; transition: border-color .3s, box-shadow .3s; }
.blist li.active { border-color: rgba(255,215,106,0.5); background: linear-gradient(90deg, rgba(255,215,106,0.08), rgba(30,40,80,0.45) 60%); }
.blist li.launch { animation: launch 1.2s ease-out; }
@keyframes launch {
  0% { box-shadow: 0 0 0 0 rgba(255,215,106,0.9); border-color: #ffd76a; transform: scale(1); }
  15% { transform: scale(1.03); }
  100% { box-shadow: 0 0 0 18px rgba(255,215,106,0); transform: scale(1); }
}
.float { position: absolute; right: 10px; top: 6px; color: #ff9a7a; font-weight: 700; font-size: 12px; pointer-events: none; text-shadow: 0 0 6px #000;
  animation: floatUp 1.5s ease-out forwards; }
@keyframes floatUp { from { opacity: 1; transform: translateY(0); } to { opacity: 0; transform: translateY(-34px); } }
.blist li button:not(:disabled):hover { border-color: #ffd76a; box-shadow: 0 0 10px rgba(255,215,106,0.35); }
.head { display: flex; justify-content: space-between; }
.lvl { opacity: 0.7; }
.desc { margin: 4px 0; opacity: 0.7; font-size: 12px; }
.effect { margin: 2px 0 6px; font-size: 12px; display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
.effect .now { opacity: 0.8; }
.effect .arrow { color: #ffd76a; }
.effect .up { color: #7dffb0; font-weight: 600; background: rgba(125,255,176,0.1); border-radius: 4px; padding: 0 5px; }
.cost { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; margin-bottom: 6px; }
.time { opacity: 0.8; }
:deep(button) { background: linear-gradient(180deg, rgba(40,52,110,0.85), rgba(22,30,70,0.85)); color: var(--text); border: 1px solid rgba(110,135,220,0.45); border-radius: 4px; padding: 5px; cursor: pointer; }
.blist button { width: 100%; }
:deep(button:disabled) { opacity: 0.4; cursor: default; }
.err { color: #ff8a8a; }
@media (max-width: 760px) {
  .base { top: auto; left: 6px; right: 6px; width: auto; height: 46vh; bottom: 6px; transition: height .3s; padding: 10px; }
  .base.compact { height: 32vh; }
}
@media (max-height: 520px) {
  .base { top: 46px; bottom: 6px; left: 6px; right: auto; width: 46vw; height: auto; padding: 10px; }
  .base.compact { height: auto; }
}
</style>
