<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { UNITS, SHIP_KEYS, DEFENSE_KEYS, MAX_ORDER, unitTime, CLASS_NAME, type UnitKey, type ShipKey, type UnitClass } from '../shared/units'
import { colonyBreedMult } from '../shared/colonies'
import { tractorCargo, holoBreed, hangarUsed, hangarCapacity, shipSpace, RESOURCE_KEYS, WORLD_SPEED, speedCost, refundShare, type PlayerState } from '../shared/economy'
import QueueActions from './QueueActions.vue'
import TipBox from './TipBox.vue'
import ReqList from './ReqList.vue'
import { requirementsMet, unitTarget } from '../shared/requirements'
import { toast } from '../toast'
import { breedMult, attackMult, hullMult, shieldMult, cargoMult, GENES, type GeneKey } from '../shared/genome'
import { Rocket, Shield, Wrench, Medal } from 'lucide-vue-next'
import HeroPanel from './HeroPanel.vue'
import { myHeroes } from '../heroStore'
import { HERO_UNLOCK_HERZ } from '../shared/heroes'
import { MODULES, MODULE_KEYS, MODULE_MAX, moduleCost, moduleWerft, moduleResearchMissing, equipAttack, equipHull, equipCargo, type ModuleKey } from '../shared/equipment'
import { GENES as GENE_DEFS } from '../shared/genome'
import { api, errMsg, failMsg } from '../firebase'
import { RES_LABEL, fmt, fmtDur, lackOf } from '../format'
import { useConfirmFx } from '../confirmFx'
import { totalHint, herdProjects, shipsAway } from '../away'
import { herdBreedMult } from '../shared/herds'
import { eventBreedMult } from '../shared/events'
import { relicBreed, relicHull } from '../shared/relics'
import { t, intlLocale } from '../i18n'
import { ratesPerHour, etaAfford, halfOf, clockAt } from '../shared/r5util'
import { tutFocus } from '../tutfocus'
import { requestJump } from '../reqJump'
import { keepAnchor } from '../subscroll'

const props = defineProps<{ live: PlayerState; now: number }>()

const amount = reactive<Record<string, number>>({})
const busy = ref(false)
const error = ref('')

/** Freie Liegeplätze im Schwarmhangar geteilt durch den Platzbedarf (Türme: unbegrenzt). */
function spaceFor(k: UnitKey) {
  if (UNITS[k].kind !== 'ship') return MAX_ORDER
  return Math.max(0, Math.floor((hCap.value - hUsed.value) / shipSpace(k as ShipKey)))
}
function maxAffordable(k: UnitKey) {
  const c = UNITS[k].cost
  let m = Math.min(MAX_ORDER, spaceFor(k))
  for (const r of RESOURCE_KEYS) if (c[r] > 0) m = Math.min(m, Math.floor(props.live.res[r] / c[r]))
  return Math.max(0, m)
}
/** Nur die Rohstoffe entscheiden (ohne Hangar), damit der Hinweis „Hangar voll“ die richtige Ursache nennt. */
const resOnly = (k: UnitKey) => { const c = UNITS[k].cost; let m = MAX_ORDER; for (const r of RESOURCE_KEYS) if (c[r] > 0) m = Math.min(m, Math.floor(props.live.res[r] / c[r])); return Math.max(0, m) }
const hangarBlocks = (k: UnitKey) => UNITS[k].kind === 'ship' && resOnly(k) > 0 && spaceFor(k) < 1
/** Menge im Feld auf 1 bis MAX_ORDER bringen (leer oder Unsinn wird 1). */
function clampAmount(k: UnitKey) { const n = Math.floor(Number(amount[k])); amount[k] = Number.isFinite(n) ? Math.min(MAX_ORDER, Math.max(1, n)) : 1 }
const wanted = (k: UnitKey) => Math.min(MAX_ORDER, Math.max(1, Math.floor(Number(amount[k])) || 1))
/** Summe der Kosten und Zuchtzeit für die eingetragene Menge. */
const sumText = (k: UnitKey) => {
  const n = wanted(k)
  if (n < 2) return ''
  const c = UNITS[k].cost
  return RESOURCE_KEYS.filter((r) => c[r] > 0).map((r) => fmt(c[r] * n) + ' ' + t(RES_LABEL[r])).join(' · ')
}

const { fx, fire, on } = useConfirmFx()
async function order(k: UnitKey) {
  const n = Math.floor(amount[k] || 1)
  error.value = ''; busy.value = true
  const uc = UNITS[k].cost, total = { erz: uc.erz * n, kristall: uc.kristall * n, plasma: uc.plasma * n }
  try {
    await api.buildUnits({ unit: k, count: n }); amount[k] = 1
    fire('u:' + k, total, t(`🥚 ${n}× in der Brut`))
    toast(`🥚 ${n}× ${UNITS[k].name} in der Brut`, 'Die Zucht hat begonnen.', 'success', 2500)
  }
  catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}

// Wann reicht der Vorrat (grob) und wann ist ein Auftrag fertig (Uhrzeit)?
const rates = computed(() => ratesPerHour(props.live))
const etaLack = (k: UnitKey) => { const ms = etaAfford(props.live.res, UNITS[k].cost, rates.value); return ms == null || ms <= 0 ? '' : ' ' + t(`Etwa in ${fmtDur(ms)} leistbar.`) }
const clock = (ts: number) => clockAt(ts, props.now, intlLocale())
/** Zuchtzeit einer Einheit mit allen Boni. */
const unitMs = (k: UnitKey) => unitTime(k, Math.max(1, props.live.buildings.werft), WORLD_SPEED) * breedMult(props.live.genes) * herdBreedMult(herdProjects.value) * eventBreedMult(props.now) * relicBreed(props.live.relics) * holoBreed(props.live.buildings.holokammer) * colonyBreedMult(props.live.colonies)
const owned = (k: UnitKey) => UNITS[k].kind === 'ship'
  ? props.live.ships[k as keyof PlayerState['ships']]
  : props.live.defense[k as keyof PlayerState['defense']]

/** Wann der letzte Auftrag der ganzen Zucht fertig ist. */
const queueAllEta = computed(() => props.live.unitQueue.length < 2 ? 0 : Math.max(...props.live.unitQueue.map((o) => o.startAt + o.count * o.unitMs)) - props.now)
function queueEta(i: number) {
  const o = props.live.unitQueue[i]
  return o.startAt + o.count * o.unitMs - props.now
}
type WView = 'ships' | 'def' | 'equip' | 'heroes'
// Letzte Ansicht pro Gerät merken (Kommandanten nicht: sie gibt es nicht immer)
const savedView = localStorage.getItem('km-wview')
const view = ref<WView>(savedView === 'def' || savedView === 'equip' ? savedView : 'ships')
watch(view, (v) => { if (v !== 'heroes') localStorage.setItem('km-wview', v) })
/** Ansicht wechseln, ohne dass die Liste unter dem Finger springt. */
function pickView(e: Event, v: WView) { keepAnchor((e.currentTarget as HTMLElement).parentElement, () => { view.value = v }) }
/** Anteil des Preises, der schon im Lager liegt (für den Vorratsbalken). */
const pct = (k: (typeof RESOURCE_KEYS)[number], need: number) => need <= 0 ? 100 : Math.round(Math.min(1, props.live.res[k] / need) * 100)
/** Kommandanten erst zeigen, wenn sie möglich sind. */
const heroesShown = computed(() => props.live.buildings.nervenzentrum >= HERO_UNLOCK_HERZ || Object.keys(myHeroes.value).length > 0)
// Schiffe in zwei Unterpunkte: Kampf und Fracht & Aufklärung
const SHIP_CATS = [
  { key: 'kampf', name: '⚔ Kampf', list: ['jaeger', 'wespe', 'lanze', 'rochen', 'leviathan'] as ShipKey[] },
  { key: 'zivil', name: '📦 Fracht & Späher', list: ['frachter', 'spaeher', 'tragwal'] as ShipKey[] },
]
const scat = ref<'kampf' | 'zivil'>((localStorage.getItem('km-scat') as 'kampf' | 'zivil') || 'kampf')
const setScat = (e: Event, c: string) => keepAnchor((e.currentTarget as HTMLElement).parentElement, () => { scat.value = c as 'kampf' | 'zivil'; localStorage.setItem('km-scat', c) })
// Einweisung: zur gesuchten Einheit wechseln (Schiffe, passender Unterpunkt)
watch(tutFocus, (f) => { const c = SHIP_CATS.find((x) => x.list.includes(f as ShipKey)); if (c) { view.value = 'ships'; scat.value = c.key as 'kampf' | 'zivil' } }, { immediate: true })
const shownUnits = computed<UnitKey[]>(() => view.value === 'ships' ? SHIP_CATS.find((c) => c.key === scat.value)!.list.filter((k) => SHIP_KEYS.includes(k)) : DEFENSE_KEYS)
const eq = (k: ModuleKey) => props.live.equipment?.[k] ?? 0
async function upMod(k: ModuleKey) {
  busy.value = true; error.value = ''
  const mc = moduleCost(eq(k) + 1)
  try { await api.upgradeModule({ module: k }); fire('m:' + k, mc.res, `✴ −${mc.splitter}${mc.perlen ? ` · 🔮 −${mc.perlen}` : ''}`); toast(`${MODULES[k].icon} ${MODULES[k].name} Stufe ${eq(k) + 1}`, MODULES[k].effect(eq(k) + 1), 'epic', 3500) }
  catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const CLASS_LABEL: Record<UnitClass, string> = { leicht: 'Leicht', schwer: 'Schwer', turm: 'Turm' }
const CLASS_COLOR: Record<UnitClass, string> = { leicht: '#7fe3ff', schwer: '#ffb36a', turm: '#c9b6ff' }
const atk = computed(() => attackMult(props.live.genes) * equipAttack(props.live.equipment))
const hull = computed(() => hullMult(props.live.genes) * equipHull(props.live.equipment) * relicHull(props.live.relics))
const shd = computed(() => shieldMult(props.live.genes))
const cargo = computed(() => cargoMult(props.live.genes) * equipCargo(props.live.equipment) * tractorCargo(props.live.buildings.traktor))
const geneMissing = (k: UnitKey) => { const g = UNITS[k].gene; return !!g && (props.live.genes[g.key as GeneKey] ?? 0) < g.level }
const unitReq = (k: UnitKey) => requirementsMet(props.live, unitTarget(k))
/** Fehlende Brutwerft oder fehlendes Gen: direkt zur passenden Karte springen. */
const jumpWerft = () => requestJump({ kind: 'building', key: 'werft' })
/** Zahlfeld beim Antippen markieren, damit die Eingabe die 1 ersetzt (Handy). */
const selAll = (e: Event) => (e.target as HTMLInputElement).select()
const jumpGene = (key: string) => requestJump({ kind: 'gene', key: key as GeneKey })
const blocked = (k: UnitKey) => props.live.buildings.werft < UNITS[k].werft || geneMissing(k)
const available = (k: UnitKey) => props.live.buildings.werft >= UNITS[k].werft && !geneMissing(k) && unitReq(k).ok
function vsText(k: UnitKey) {
  const v = UNITS[k].vs
  if (!v) return ''
  const strong = Object.entries(v).filter(([, f]) => f > 1).map(([c, f]) => `${t(CLASS_NAME[c as UnitClass])} ×${f}`)
  const weak = Object.entries(v).filter(([, f]) => f < 1).map(([c, f]) => `${t(CLASS_NAME[c as UnitClass])} ×${f}`)
  return [strong.length ? t(`Stark gegen ${strong.join(', ')}`) : '', weak.length ? t(`schwach gegen ${weak.join(', ')}`) : ''].filter(Boolean).join(' · ')
}
// Schwarmhangar: belegte Liegeplätze (daheim, unterwegs, in der Zucht)
const hUsed = computed(() => hangarUsed(props.live, shipsAway.value))
const hCap = computed(() => hangarCapacity(props.live.buildings.hangar))
</script>

<template>
  <div>
    <p v-if="live.buildings.werft === 0" class="note" v-html="$tr('Baue zuerst eine <strong>Brutwerft</strong> (Tab „Bauen“), um Schiffe und Türme zu züchten.')" />

    <div v-if="live.unitQueue.length" class="queue">
      <p v-if="queueAllEta > 0" class="qall">{{ $t(`${live.unitQueue.length} Aufträge, alle fertig in`) }} <strong>{{ fmtDur(queueAllEta) }}</strong> <small>{{ $t(`(um ${clock(now + queueAllEta)})`) }}</small></p>
      <div v-for="(o, i) in live.unitQueue" :key="i + ':' + o.startAt" class="qrow">
        <span>{{ $t(`${o.count}× ${UNITS[o.key].name} · fertig in`) }} <strong>{{ fmtDur(queueEta(i)) }}</strong> <small class="clk">{{ $t(`um ${clock(now + queueEta(i))}`) }}</small></span>
        <QueueActions kind="units" :index="i" :speed="i === 0" :cost="i === 0 ? speedCost(live, 'units', now) : 0" :chronit="live.chronit" :refund="refundShare(live, 'units', i, now)" />
      </div>
    </div>

    <div :class="['seg', { four: heroesShown }]" role="group" :aria-label="$t('Werft-Bereiche')">
      <button :class="{ on: view === 'ships' }" :aria-pressed="view === 'ships'" @click="pickView($event, 'ships')"><Rocket :size="14" /> {{ $t('Schiffe') }}</button>
      <button :class="{ on: view === 'def' }" :aria-pressed="view === 'def'" @click="pickView($event, 'def')"><Shield :size="14" /> {{ $t('Verteidigung') }}</button>
      <button :class="{ on: view === 'equip' }" :aria-pressed="view === 'equip'" @click="pickView($event, 'equip')"><Wrench :size="14" /> {{ $t('Ausrüstung') }}</button>
      <button v-if="heroesShown" :class="{ on: view === 'heroes' }" :aria-pressed="view === 'heroes'" data-view="heroes" @click="pickView($event, 'heroes')"><Medal :size="14" /> {{ $t('Kommandanten') }}</button>
    </div>
    <HeroPanel v-if="view === 'heroes'" :live="live" />
    <template v-if="view === 'heroes'" />
    <template v-else-if="view === 'equip'">
      <p class="lead">{{ $t('Module wirken auf alle Schiffe (Panzer und Waffen auch auf Türme). Jedes Modul wird zuerst im Genom erforscht. Bezahlt wird mit Rohstoffen und Sondergütern aus Raubzügen und Expeditionen.') }}</p>
      <ul class="ulist">
        <li v-for="k in MODULE_KEYS" :key="k" :class="{ 'fx-on': on('m:' + k) }" :style="{ '--acc': '#ffd76a' }">
          <span v-if="on('m:' + k)" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
          <div class="head"><strong>{{ MODULES[k].icon }} {{ $t(MODULES[k].name) }}</strong><span class="own">{{ $t(`Stufe ${eq(k)}/${MODULE_MAX}`) }}</span></div>
          <p class="desc">{{ $t(MODULES[k].desc) }}</p>
          <p class="vs">{{ $t('Jetzt:') }} {{ eq(k) ? $t(MODULES[k].effect(eq(k))) : $t('keine Wirkung') }}<template v-if="eq(k) < MODULE_MAX"> ➜ {{ $t(MODULES[k].effect(eq(k) + 1)) }}</template></p>
          <template v-if="eq(k) < MODULE_MAX">
            <div class="cost">
              <span v-for="r in RESOURCE_KEYS" :key="r" :class="[r, 'cs']" :style="{ opacity: live.res[r] >= moduleCost(eq(k) + 1).res[r] ? 1 : 0.6, '--p': pct(r, moduleCost(eq(k) + 1).res[r]) }">{{ $t(RES_LABEL[r]) }} {{ fmt(moduleCost(eq(k) + 1).res[r]) }}</span>
              <span :style="{ opacity: live.goods.splitter >= moduleCost(eq(k) + 1).splitter ? 1 : 0.45 }">✴ {{ moduleCost(eq(k) + 1).splitter }}</span>
              <span v-if="moduleCost(eq(k) + 1).perlen" :style="{ opacity: live.goods.perlen >= moduleCost(eq(k) + 1).perlen ? 1 : 0.45 }">🔮 {{ moduleCost(eq(k) + 1).perlen }}</span>
            </div>
            <p v-if="moduleResearchMissing(k, eq(k) + 1, live.genes)" class="req link" role="link" tabindex="0" :title="$t('Zum fehlenden Eintrag springen')" @click="jumpGene(moduleResearchMissing(k, eq(k) + 1, live.genes)!.gene)" @keydown.enter="jumpGene(moduleResearchMissing(k, eq(k) + 1, live.genes)!.gene)">{{ $t(`🧬 Erst erforschen: ${GENE_DEFS[moduleResearchMissing(k, eq(k) + 1, live.genes)!.gene as keyof typeof GENE_DEFS].name} Stufe ${moduleResearchMissing(k, eq(k) + 1, live.genes)!.level} (Tab Genom)`) }}</p>
            <p v-else-if="live.buildings.werft < moduleWerft(eq(k) + 1)" class="req link" role="link" tabindex="0" :title="$t('Zum fehlenden Eintrag springen')" @click="jumpWerft" @keydown.enter="jumpWerft">{{ $t(`🔒 Benötigt Brutwerft Stufe ${moduleWerft(eq(k) + 1)}`) }}</p>
            <button v-else class="full" :disabled="busy" @click="upMod(k)">{{ $t('Verbessern (sofort)') }}</button>
          </template>
        </li>
      </ul>
    </template>
    <template v-else>
    <div v-if="view === 'ships'" :class="['hangar', { full: hUsed >= hCap }]" :title="$t('Jäger brauchen 1 Platz, große Schiffe mehr. Schiffe unterwegs und in der Zucht zählen mit.')">
      <span>{{ live.buildings.hangar ? $t(`🛖 Schwarmhangar Stufe ${live.buildings.hangar}`) : $t('🛖 Schwarmhangar (nicht gebaut)') }}</span>
      <b>{{ $t(`${fmt(hUsed)} / ${fmt(hCap)} Plätze`) }}</b>
      <i role="progressbar" :aria-label="$t('Schwarmhangar')" aria-valuemin="0" :aria-valuemax="hCap" :aria-valuenow="Math.min(hUsed, hCap)"><i :style="{ width: Math.min(100, hUsed / Math.max(1, hCap) * 100) + '%' }" /></i>
    </div>
    <div v-if="view === 'ships'" class="scats" role="group" :aria-label="$t('Schiffsarten')"><button v-for="c in SHIP_CATS" :key="c.key" :class="{ on: scat === c.key }" :aria-pressed="scat === c.key" @click="setScat($event, c.key)">{{ $t(c.name) }}</button></div>
    <p class="lead">{{ view === 'ships' ? $t('Schiffe fliegen Angriffe, Expeditionen und Verstärkungen und verteidigen daheim mit.') : $t('Türme bleiben auf deinem Koloss. 70 % der zerstörten Türme wachsen nach einem Kampf nach.') }}</p>
    <ul class="ulist">
      <li v-for="k in shownUnits" :key="k" :data-u="k" :class="['withimg', { locked: !available(k), 'fx-on': on('u:' + k), 'tut-goal': tutFocus === k }]" :style="{ '--acc': CLASS_COLOR[UNITS[k].cls] }">
        <span v-if="on('u:' + k)" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
        <span v-if="tutFocus === k" class="tut-tag">{{ $t('👉 Hier') }}</span>
        <img class="uimg" :src="`/img/u/${k}.webp`" :alt="$t(UNITS[k].name)" width="84" height="84" loading="lazy" decoding="async" />
        <div class="head">
          <strong>{{ $t(UNITS[k].name) }}</strong>
          <span class="own">{{ $t(`${fmt(owned(k))} vorhanden`) }} <small v-if="UNITS[k].kind === 'ship'">{{ totalHint(owned(k), k as ShipKey) }}</small></span>
        </div>
        <div class="chips">
          <span class="chip cls">{{ $t(CLASS_LABEL[UNITS[k].cls]) }}</span>
          <span class="chip role">{{ $t(UNITS[k].role) }}</span>
        </div>
        <p class="desc">{{ $t(UNITS[k].desc) }}</p>
        <div class="stats">
          <span :title="$t('Angriff: Schaden pro Schuss und Runde')">⚔ {{ fmt(Math.round(UNITS[k].attack * atk)) }}</span>
          <span :title="$t('Hülle: so viel Schaden hält die Einheit aus')">♥ {{ fmt(Math.round(UNITS[k].hull * hull)) }}</span>
          <span :title="$t('Schild: fängt jede Runde zuerst Schaden ab und lädt sich wieder auf')">◈ {{ fmt(Math.round(UNITS[k].shield * shd)) }}</span>
          <template v-if="UNITS[k].speed"><span class="spd" :title="$t('Tempo in Einheiten pro Stunde')">➤ {{ UNITS[k].speed }} E/h</span><span :title="$t('Ladekapazität für Beute')">▣ {{ fmt(Math.floor(UNITS[k].cargo! * cargo)) }}</span></template>
        </div>
        <p v-if="vsText(k)" class="vs">{{ vsText(k) }}</p>
        <div class="cost">
          <template v-for="r in RESOURCE_KEYS" :key="r">
            <span v-if="UNITS[k].cost[r]" :class="[r, 'cs']" :style="{ '--p': pct(r, UNITS[k].cost[r]) }">{{ $t(RES_LABEL[r]) }} {{ fmt(UNITS[k].cost[r]) }}</span>
          </template>
          <span>⏱ {{ fmtDur(unitMs(k)) }}</span>
        </div>
        <p v-if="live.buildings.werft < UNITS[k].werft" class="req link" role="link" tabindex="0" :title="$t('Zum fehlenden Eintrag springen')" @click="jumpWerft" @keydown.enter="jumpWerft" @keydown.space.prevent="jumpWerft">{{ $t(`🔒 Benötigt Brutwerft Stufe ${UNITS[k].werft}`) }} ➜</p>
        <p v-else-if="geneMissing(k)" class="req link" role="link" tabindex="0" :title="$t('Zum fehlenden Eintrag springen')" @click="jumpGene(UNITS[k].gene!.key)" @keydown.enter="jumpGene(UNITS[k].gene!.key)" @keydown.space.prevent="jumpGene(UNITS[k].gene!.key)">{{ $t(`🔒 Benötigt Gen ${GENES[UNITS[k].gene!.key as GeneKey].name} Stufe ${UNITS[k].gene!.level}`) }} ➜</p>
        <ReqList v-if="blocked(k) && !unitReq(k).ok" :checks="unitReq(k).all" jumpable :state="live" :target="unitTarget(k)" />
        <ReqList v-if="!blocked(k)" :checks="unitReq(k).all" jumpable :state="live" :target="unitTarget(k)" />
        <p v-else-if="maxAffordable(k) < 1" class="lack">{{ $t(`Es fehlen: ${lackOf(live.res, UNITS[k].cost)}`) }}{{ etaLack(k) }}</p>
        <p v-if="!(live.buildings.werft < UNITS[k].werft) && !geneMissing(k) && maxAffordable(k) < 1 && unitReq(k).ok" class="lack">{{ $t(`Es fehlen: ${lackOf(live.res, UNITS[k].cost)}`) }}{{ etaLack(k) }}</p>
        <div v-if="!(live.buildings.werft < UNITS[k].werft) && !geneMissing(k) && unitReq(k).ok" class="row">
          <input v-model.number="amount[k]" type="number" min="1" :max="MAX_ORDER" placeholder="1" inputmode="numeric" :aria-label="$t('Anzahl')" @focus="selAll" @blur="clampAmount(k)" @keydown.enter.prevent="maxAffordable(k) >= 1 && !busy && order(k)" />
          <button class="mini" :disabled="maxAffordable(k) < 2" :title="$t('Die Hälfte der Menge, die du jetzt bezahlen kannst')" @click="amount[k] = halfOf(maxAffordable(k))">{{ $t('Hälfte') }}</button>
          <button class="mini" :disabled="maxAffordable(k) < 1" :title="$t('Höchste Menge, die du jetzt bezahlen kannst')" @click="amount[k] = Math.max(1, maxAffordable(k))">{{ $t(`max ${maxAffordable(k)}`) }}</button>
          <button :disabled="busy || maxAffordable(k) < 1 || wanted(k) > maxAffordable(k)" @click="order(k)">{{ $t('Züchten') }}</button>
        </div>
        <p v-if="sumText(k)" class="sumline">{{ $t('Summe:') }} {{ sumText(k) }} · ⏱ {{ fmtDur(unitMs(k) * wanted(k)) }}</p>
        <p v-if="hangarBlocks(k)" class="lack">{{ $t('Der Schwarmhangar ist voll: Baue ihn aus, um mehr Schiffe zu züchten.') }}</p>
        <p v-else-if="maxAffordable(k) >= 1 && wanted(k) > maxAffordable(k)" class="lack">{{ $t(`Du kannst jetzt höchstens ${maxAffordable(k)} bezahlen.`) }}</p>
      </li>
    </ul>
    </template>
    <TipBox id="kampf" :title="$t('So funktioniert der Kampf')">
      <li v-html="$tr('Bis zu <b>4 Runden</b>. Jede Einheit schießt pro Runde einmal auf ein zufälliges Ziel.')" />
      <li v-html="$tr('<b>◈ Schild</b> fängt zuerst Schaden ab und lädt sich jede Runde neu auf. Was durchkommt, trifft die <b>♥ Hülle</b>.')" />
      <li v-html="$tr('<b>Stärken und Schwächen:</b> Manche Einheiten machen gegen leichte Schiffe, schwere Schiffe oder Türme mehr oder weniger Schaden. Mische deine Flotte!')" />
      <li>{{ $t('Leichte Schwärme gegen Nesselfelder sind teuer – schicke Stachelrochen gegen Türme und Lanzen gegen schwere Ziele.') }}</li>
      <li v-html="$tr('Gene <b>Klingenkiefer</b>, <b>Schildgewebe</b> und <b>Panzerhaut</b> stärken alle Einheiten. Die Werte oben enthalten deine Gene schon.')" />
    </TipBox>
    <TipBox id="zucht" :title="$t('Schneller züchten')">
      <li v-html="$tr('<b>Brutwerft ausbauen:</b> jede Stufe beschleunigt die Zucht und schaltet stärkere Einheiten frei.')" />
      <li v-html="$tr('Gen <b>Brutinstinkt</b> (Genom): −8 % Zuchtzeit je Stufe.')" />
      <li v-html="$tr('Herdenprojekt <b>Brutverbund</b>: −4 % je Stufe für alle Mitglieder.')" />
      <li v-html="$tr('Ereignis <b>Brutzeit</b> (dienstags): −25 % Zuchtzeit.')" />
      <li v-html="$tr('Mit <b>⧗ Chronit</b> den ersten Auftrag sofort fertigstellen.')" />
      <li>{{ $t('Bis zu 5 Aufträge reihen sich hintereinander – vor dem Schlafen die Warteschlange füllen.') }}</li>
    </TipBox>
  </div>
</template>

<style scoped>
h4 { margin: 12px 0 6px; color: #9fb4ff; font-weight: 600; letter-spacing: 1px; }
.note { background: rgba(120,160,255,0.1); border-radius: 6px; padding: 8px; }
.queue { background: rgba(255,215,106,0.12); border: 1px solid rgba(255,215,106,0.4); border-radius: 8px; padding: 6px 8px; display: grid; gap: 6px; }
.qrow { display: grid; } .qrow .qa { margin-top: 2px; }
.scats { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; margin: 0 0 6px; }
.scats button { font-size: 11.5px; padding: 6px 4px !important; border-radius: 11px; background: rgba(20,26,60,0.5); }
.scats button.on { border-color: var(--mint); color: #fff; background: linear-gradient(160deg, rgba(125,255,176,0.22), rgba(20,26,60,0.6)); }
.hangar { display: grid; grid-template-columns: 1fr auto; gap: 3px 8px; font-size: 12px; padding: 7px 9px; border-radius: 10px; border: 1px solid rgba(214,180,138,0.4); background: rgba(60,40,20,0.25); margin-bottom: 6px; }
.hangar > i { grid-column: 1 / -1; display: block; height: 4px; border-radius: 2px; background: rgba(255,255,255,0.08); overflow: hidden; }
.hangar > i > i { display: block; height: 100%; background: linear-gradient(90deg, #d6b48a, #ffd76a); }
.hangar.full { border-color: rgba(255,106,106,0.6); } .hangar.full b { color: #ffb0b0; }
.ulist { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.ulist li { background: rgba(30,40,80,0.45); border-radius: 6px; padding: 8px; }
.ulist li.locked { opacity: 0.55; }
/* Bild der Einheit (Blender-Rendering) rechts oben, Kopf, Rolle und Text lassen daneben Platz */
.ulist li.withimg .uimg { position: absolute; top: 4px; right: 6px; width: 84px; height: 84px; object-fit: contain; pointer-events: none;
  filter: drop-shadow(0 6px 14px rgba(0,0,0,0.55)) drop-shadow(0 0 10px color-mix(in srgb, var(--acc, #7fe3ff) 25%, transparent)); transition: transform .35s cubic-bezier(.2,.8,.3,1); }
.ulist li.withimg:hover .uimg { transform: translateY(-2px) scale(1.05); }
.ulist li.withimg > .head, .ulist li.withimg > .chips, .ulist li.withimg > .desc { padding-right: 86px; }
.ulist li.withimg > .head .own { display: block; }
/* Zeigepfeil unter das Bild rechts, damit er den Namen links nicht verdeckt */
.ulist li > .tut-tag { left: auto; right: 6px; top: 86px; }
@media (max-width: 760px) { .ulist li > .tut-tag { top: 68px; } }
.ulist li.locked .uimg { filter: grayscale(0.8) drop-shadow(0 6px 14px rgba(0,0,0,0.5)); }
@media (max-width: 760px) { .ulist li.withimg .uimg { width: 66px; height: 66px; } .ulist li.withimg > .head, .ulist li.withimg > .chips, .ulist li.withimg > .desc { padding-right: 68px; } }
.head { display: flex; justify-content: space-between; }
.own { opacity: 0.75; }
.desc, .stats { margin: 3px 0; font-size: 12px; opacity: 0.75; }
.cost { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; margin-bottom: 6px; }
.erz { color: #e0a878; } .kristall { color: #7fe3ff; } .plasma { color: #ff8ae0; }
.spd { color: #9fe8ff; font-weight: 600; }
.req { margin: 0; font-size: 12px; color: #ffb38a; }
.row { display: flex; gap: 6px; }
.row input { width: 70px; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 4px; }
.row button { flex: 1; min-height: 40px; }
.row input { min-height: 40px; }
.row .mini { flex: 0 0 auto; font-size: 11px; }
.clk, .qall small { color: var(--muted); font-size: 11px; }
.seg button, .scats button { min-height: 40px; }
.err { color: #ff8a8a; }
/* ───── Look 2030 ───── */
h4 { font-family: var(--display); }
.queue { border-radius: 14px; padding: 9px 11px; background: linear-gradient(135deg, rgba(127,227,255,0.14), rgba(169,155,255,0.1)); border: 1px solid rgba(127,227,255,0.45); box-shadow: 0 0 22px rgba(127,227,255,0.12); }
.ulist { gap: 8px; }
.ulist li { position: relative; border-radius: 14px; padding: 10px 11px 11px 13px; background: linear-gradient(160deg, rgba(28,36,78,0.55), rgba(10,14,34,0.55)); border: 1px solid rgba(150,180,255,0.12); transition: border-color .3s cubic-bezier(.2,.8,.3,1); }
.ulist li::before { content: ''; position: absolute; left: 0; top: 12px; bottom: 12px; width: 3px; border-radius: 0 3px 3px 0; background: var(--acc, #7fe3ff); box-shadow: 0 0 10px var(--acc, #7fe3ff); opacity: 0.8; }
.ulist li:hover { border-color: rgba(170,200,255,0.35); }
.ulist li.active { border-color: rgba(127,227,255,0.6); }
.ulist li strong { font-family: var(--display); font-weight: 600; }
.ulist button { border-radius: 10px; padding: 7px; font-weight: 600; }
.ulist button:not(:disabled) { background: linear-gradient(100deg, rgba(127,227,255,0.22), rgba(169,155,255,0.22) 55%, rgba(255,155,230,0.2)); border-color: rgba(170,200,255,0.55); }.seg { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4px; padding: 4px; border-radius: 12px; background: rgba(8,12,30,0.6); border: 1px solid var(--line); margin: 4px 0 6px; }
.seg.four { grid-template-columns: 1fr 1fr; }
.seg button { display: inline-flex; justify-content: center; align-items: center; gap: 6px; border-radius: 9px; padding: 7px; background: transparent; border-color: transparent; }
.seg button.on { background: linear-gradient(100deg, rgba(127,227,255,0.25), rgba(169,155,255,0.25)); border-color: rgba(170,200,255,0.55); color: #fff; }
.lead { font-size: 11.5px; color: var(--muted); margin: 0 0 6px; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; margin: 4px 0 2px; }
.chip { font-size: 10.5px; padding: 1px 7px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--acc) 45%, transparent); color: var(--acc); }
.chip.role { color: #dfe4f7; border-color: rgba(170,190,255,0.25); }
.stats { display: flex; flex-wrap: wrap; gap: 4px 10px; font-variant-numeric: tabular-nums; opacity: 0.9; }
.full { width: 100%; }
.vs { margin: 2px 0 4px; font-size: 11.5px; color: #ffe39a; }
.own { font-variant-numeric: tabular-nums; }
/* Feste Kartengrößen */
.ulist li { display: flex; flex-direction: column; min-height: 214px; min-width: 0; }
.ulist li > .row, .ulist li > .full, .ulist li > .req { margin-top: auto; }
.ulist li .desc { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.4; height: 2.8em; }
.ulist li .vs { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
@media (max-width: 760px) { .ulist li { min-height: 0; } .ulist li > button, .ulist li > .buy { margin-top: 8px; } }
@media (max-width: 760px) { .ulist li .desc, .ulist li p.d { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 12px; } .ulist li { padding: 9px 10px 10px 12px; } }
.lack { margin: 0 0 6px; font-size: 11.5px; color: #ffb38a; }
.qall { margin: 0 0 4px; font-size: 11.5px; color: #bdf4ff; } .qall strong { font-variant-numeric: tabular-nums; }
.sumline { margin: 4px 0 0; font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
</style>
