<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import { attachHSwipe, attachSheetSwipe, neighbourTab } from '../p2gestures'
import ColossusView from './ColossusView.vue'
// 3D-Ansicht wird erst bei Bedarf geladen (eigene Datei, Three.js)
const Colossus3D = defineAsyncComponent(() => import('./Colossus3D.vue'))
import { toast } from '../toast'
import { sfx } from '../sound'
import { useConfirmFx } from '../confirmFx'
import { UNITS, UNIT_KEYS, type UnitKey } from '../shared/units'
import {
  BUILDINGS, BUILDING_KEYS, RESOURCE_KEYS, cost, buildTime, capacity, buildingEffect,
  baseProduction, beltAt, BELT_BONUS, type BuildingKey, type PlayerState,
} from '../shared/economy'
import type { Belt, Colossus } from '../shared/world'
import type { Fleet, Report } from '../shared/types'
import { api, errMsg, failMsg } from '../firebase'
import { RES_LABEL as labels, fmt, fmtDur } from '../format'
import WerftTab from './WerftTab.vue'
import type { HerdRaid } from '../shared/raids'
import FleetList from './FleetList.vue'
import ReportList from './ReportList.vue'
import HerdTab from './HerdTab.vue'
import { alliesInRange, RESONANCE_RANGE, type Herd } from '../shared/herds'
import { productionFactors, outpostSupply } from '../shared/economy'
import { OUTPOST_FIRST_HERZ, OUTPOST_BELT_BONUS, OUTPOST_STOCK_H, outpostSlots, outpostCap, outpostOutput, outpostCapStock, outpostCost, outpostBuildBlock, beltReachBlock, nextBeltPass } from '../shared/outposts'
import { productionMult, rangeBonus, stormResist, resGeneMult, GENES, GENE_KEYS } from '../shared/genome'
import GenomeTab from './GenomeTab.vue'
import type { BerufungKey } from '../shared/berufung'
import { herzMarken } from '../shared/herzgate'
import QueueActions from './QueueActions.vue'
import P9Plan from './P9Plan.vue'
import { buildingImage } from '../buildingImages'
import { t as tl, intlLocale } from '../i18n'
import { Shield, CloudFog, Hammer, Dna, Rocket, Navigation, ScrollText, Scale, Users, Pickaxe, Gem, Droplets, Warehouse, Heart, FlaskConical, HeartPulse, Egg, Container, Radar, ChevronUp, ChevronDown, Satellite, Boxes, Magnet, Atom, RadioTower, ShieldHalf, Grid3x3, Vault, Lock, Lightbulb } from 'lucide-vue-next'
import { vaultSafe, speedCost, speedFree, refundShare, isOverloaded, OVERLOAD_DECAY, hasSlot2, SLOT2_COST, SLOT2_HOURS, BUILD_QUEUE_MAX, plannedLevel, queuedCost, buildingRequirements, missingRequirement } from '../shared/economy'
import TradeTab from './TradeTab.vue'
import RebirthBox from './RebirthBox.vue'
import { tabVisible, buildingVisible, newlyVisible, isExpert, TAB_INFO } from '../onboarding'
import { tutFocus } from '../tutfocus'
import { keepAnchor } from '../subscroll'
import { rebirthMult, evolutionOf, formLabel } from '../shared/evolution'
import TipBox from './TipBox.vue'
import ReqList from './ReqList.vue'
import { requirementsMet, buildingTarget } from '../shared/requirements'
import { jumpPending, jumpFocus, jumpRecent, focusCard, isJumpHl, requestJump, type JumpFocus } from '../reqJump'
import { waitMs, storageBlock, fullInMs, costGrowthPct, refundAmounts, nextOutpostSlotHerz, sumRes, clockLabel } from '../shared/r1base'
import { sharedProd } from '../r1prod'
import { webglOk, notify3dFailed } from '../webgl'
import { saver } from '../powerSaver'
import { planetsNear, traitOf } from '../shared/planets'
import { relicBuild, relicProd } from '../shared/relics'
import { TAME_WINS, COLONY_MAX_LEVEL, colonySlots, colonyOutput, colonyTotal, colonyUpgradeCost, COLONY_MODULES, COLONY_MODULE_KEYS, COLONY_MODULE_MAX, colonyModuleCost, colonyModuleBlock, colonyModuleSum, COLONY_LAUNCH_LEVEL, COLONY_FIRST_HERZ, nextColonySlotHerz, type ColonyModuleKey } from '../shared/colonies'
import { GOODS, GOOD_KEYS } from '../shared/frontier'
import { kolossTier, buildingCap, BUILDING_UNLOCK, NEWBIE_BOOST } from '../shared/economy'
// Hauptgebäude zuerst
const BUILDING_ORDER = ['nervenzentrum', 'erzbohrer', 'kristallsieb', 'plasmazapfer', 'lager', 'tresor', 'werft', 'hangar', 'genlabor', 'heilnest', 'sonar', 'replikator', 'traktor', 'warpkern', 'subraum', 'deflektor', 'holokammer'] as const
const B_ICON = { erzbohrer: Pickaxe, kristallsieb: Gem, plasmazapfer: Droplets, lager: Warehouse, tresor: Vault, nervenzentrum: Heart, genlabor: FlaskConical, heilnest: HeartPulse, werft: Egg, hangar: Container, sonar: Radar, replikator: Boxes, traktor: Magnet, warpkern: Atom, subraum: RadioTower, deflektor: ShieldHalf, holokammer: Grid3x3 } as const
const B_ACCENT: Record<BuildingKey, string> = { erzbohrer: '#ffb36a', kristallsieb: '#7fe3ff', plasmazapfer: '#ff8ae0', lager: '#9fb4ff', tresor: '#ff9f7a', nervenzentrum: '#ffd76a', genlabor: '#7dffb0', heilnest: '#8dffcf', werft: '#a6f0ff', hangar: '#d6b48a', sonar: '#ffe39a', replikator: '#b9a8ff', traktor: '#6affd8', warpkern: '#5ab8ff', subraum: '#c6ff7a', deflektor: '#8f9bff', holokammer: '#ffcf5a' }

const props = defineProps<{
  live: PlayerState; now: number; colossus: Colossus; belts: Belt[]
  fleets: Fleet[]; reports: Report[]; myId: string; myName: string; berufung?: BerufungKey | null; berufungAt?: number; markenGate?: boolean; fleetSlots?: number[] | null
  herd: Herd | null; allies: Colossus[]; allColossi: Colossus[]
  raids?: HerdRaid[]
  quests?: string[]; inHerd?: boolean
  /** Große Stadtansicht aktiv: kleine Ansicht im Fenster ausblenden */
  hideView?: boolean
  /** Stadtansicht zeigt die Rohstoffe schon oben: Kacheln weglassen. */
  hideRes?: boolean
}>()
defineEmits<{ replay: [r: Report]; protection: [] }>()
const shieldOn = computed(() => (props.colossus.shieldUntil ?? 0) > props.now)

type Tab = 'bau' | 'genom' | 'werft' | 'flotten' | 'berichte' | 'handel' | 'herde'
/** Fenstergröße in drei Stufen: mini (nur Kopfzeile), normal, groß (nur Handy hochkant). Jeder Pfeil geht genau eine Stufe. */
type Size = 'mini' | 'normal' | 'tall'
const phoneMq = typeof matchMedia !== 'undefined' ? matchMedia('(max-width: 760px)') : null
const isPhone = ref(!!phoneMq?.matches)
const onMq = () => { isPhone.value = !!phoneMq?.matches; if (!isPhone.value && size.value === 'tall') size.value = 'normal'; if (isPhone.value && size.value === 'normal') size.value = 'mini' }
phoneMq?.addEventListener?.('change', onMq)
onBeforeUnmount(() => phoneMq?.removeEventListener?.('change', onMq))
const saved = localStorage.getItem('km-size') as Size | null
const size = ref<Size>(saved === 'mini' || saved === 'tall' ? saved : 'normal')
if (size.value === 'tall' && !isPhone.value) size.value = 'normal'
// Auf dem Handy gibt es kein halbes Fenster mehr
if (size.value === 'normal' && isPhone.value) size.value = 'mini'
const compact = computed(() => size.value === 'mini')
const tall = computed(() => size.value === 'tall')
// Handy, Fenster ganz offen: schwebende Kartenknöpfe (3D, Ortung, Jagd) ausblenden, damit sie keinen Text verdecken
watchEffect(() => document.documentElement.classList.toggle('km-base-tall', isPhone.value && tall.value))
onBeforeUnmount(() => document.documentElement.classList.remove('km-base-tall'))
const canGrow = computed(() => size.value === 'mini')
function setSize(s: Size) { size.value = s; localStorage.setItem('km-size', s) }
function grow() { setSize(isPhone.value ? 'tall' : size.value === 'mini' ? 'normal' : 'tall') }
function shrink() { setSize(isPhone.value ? 'mini' : size.value === 'tall' ? 'normal' : 'mini') }
function toggleCompact() { if (size.value === 'mini') setSize(isPhone.value ? 'tall' : 'normal') }
/** Kleine Kästen in der eingeklappten Leiste: öffnen das Fenster direkt im passenden Bereich. */
function openTab(t: Tab) { toggleCompact(); pickTab(t) }
// Großes Fenster auf dem Handy: alles darunter ausblenden (Ansichtswahl, Rohstoffe, Missionen, Ticker)
watch(() => tall.value && isPhone.value, (on) => document.body.classList.toggle('km-tall', on), { immediate: true })
onBeforeUnmount(() => document.body.classList.remove('km-tall'))
// Einführung: Schritte im Fenster öffnen es, Schritte auf Karte oder Stadt klappen es ein
const onPanelEvt = (e: Event) => { if (!isPhone.value) return; const d = (e as CustomEvent<string>).detail; if (d === 'open' && size.value === 'mini') setSize('tall'); else if (d === 'close' && size.value === 'tall') setSize('mini') }
window.addEventListener('km-panel', onPanelEvt)
onBeforeUnmount(() => window.removeEventListener('km-panel', onPanelEvt))
const tier = computed(() => kolossTier(props.live.buildings.nervenzentrum))
const tierProgress = computed(() => {
  const t = tier.value
  if (!t.next) return 1
  return (props.live.buildings.nervenzentrum - t.level) / (t.next.level - t.level)
})
const capOf = (b: BuildingKey) => buildingCap(b, props.live.buildings.nervenzentrum)
const lockedBy = (b: BuildingKey) => BUILDING_UNLOCK[b] && props.live.buildings.nervenzentrum < BUILDING_UNLOCK[b]! ? BUILDING_UNLOCK[b] : 0
const tab = ref<Tab>('bau')
// Ruhiger Start: Tabs und Gebäude erscheinen nach und nach
const ALL_TABS: Tab[] = ['bau', 'genom', 'werft', 'flotten', 'berichte', 'handel', 'herde']
const TAB_ICON = { bau: Hammer, genom: Dna, werft: Rocket, flotten: Navigation, berichte: ScrollText, handel: Scale, herde: Users } as const
const TAB_LABEL: Record<Tab, string> = { bau: 'Bauen', genom: 'Genom', werft: 'Werft', flotten: 'Flotten', berichte: 'Berichte', handel: 'Handel', herde: 'Herde' }
const shownTabs = computed(() => ALL_TABS.filter((t) => tabVisible(t, props.quests ?? [], props.live, !!props.inHerd)))
const tv = (t: Tab) => shownTabs.value.includes(t)
/** Warteschlange (mit Aufpreis) erst nach den ersten Schritten zeigen – sonst verwirrt sie Neulinge. */
const queueUi = computed(() => isExpert(props.live) || (props.quests ?? []).includes('e4'))
const shownBuildings = computed(() => BUILDING_ORDER.filter((b) => buildingVisible(b, props.live)))
const hiddenBuildings = computed(() => BUILDING_ORDER.length - shownBuildings.value.length)
// Unterpunkte der Bauliste (das Kolossherz steht nur unter „Forschung“)
type BCat = 'rohstoffe' | 'kern' | 'flotte' | 'technik'
const B_CATS: { key: BCat; name: string; list: BuildingKey[] }[] = [
  { key: 'rohstoffe', name: '⛏ Rohstoffe', list: ['erzbohrer', 'kristallsieb', 'plasmazapfer', 'lager', 'tresor'] },
  { key: 'flotte', name: '🚀 Flotte', list: ['werft', 'hangar', 'heilnest'] },
  { key: 'kern', name: '🧬 Forschung', list: ['nervenzentrum', 'genlabor', 'sonar'] },
  { key: 'technik', name: '🖖 Technik', list: ['replikator', 'traktor', 'warpkern', 'subraum', 'deflektor', 'holokammer'] },
]
const bcat = ref<BCat>((localStorage.getItem('km-bcat') as BCat) || 'rohstoffe')
watch(bcat, (c) => localStorage.setItem('km-bcat', c))
const catOf = (b: BuildingKey) => B_CATS.find((c) => c.list.includes(b))?.key ?? 'kern'
const visibleCats = computed(() => B_CATS.filter((c) => c.list.some((b) => shownBuildings.value.includes(b))))
watch(visibleCats, (v) => { if (v.length && !v.some((c) => c.key === bcat.value)) bcat.value = v[0].key }, { immediate: true })
// Einweisung: zum Unterpunkt des gesuchten Gebäudes springen (sonst sucht ein Neuling die Brutwerft unter „Rohstoffe“)
watch(tutFocus, (f) => { if (f && f in BUILDINGS) bcat.value = catOf(f as BuildingKey) }, { immediate: true })
/** Gebäude des gewählten Unterpunkts (das Kolossherz gehört nur zu „Forschung“). */
// Einsteiger (Kolossherz 1): zuerst bezahlbare Gebäude wie der Erzbohrer, das Kolossherz ans Ende
const catBuildings = computed(() => {
  const l = shownBuildings.value.filter((b) => catOf(b) === bcat.value)
  return props.live.buildings.nervenzentrum < 2 ? [...l.filter((b) => b !== 'nervenzentrum'), ...l.filter((b) => b === 'nervenzentrum')] : l
})
/** Läuft in diesem Unterpunkt gerade ein Bau? (Punkt auf dem Knopf) */
const catBusy = (c: BCat) => B_CATS.find((x) => x.key === c)!.list.some((b) => props.live.queue?.building === b || props.live.queue2?.building === b || (props.live.buildQueue ?? []).some((q) => q.building === b))
watch(shownTabs, (now) => {
  for (const t of newlyVisible(now)) {
    toast(TAB_INFO[t].title, TAB_INFO[t].text, 'info', 7000)
    nextTick(() => { const el = document.querySelector(`[data-tab=${t}]`); el?.classList.add('km-highlight'); setTimeout(() => el?.classList.remove('km-highlight'), 4000) })
  }
  if (!now.includes(tab.value)) tab.value = 'bau'
}, { immediate: true })
const rootEl = ref<HTMLElement | null>(null)
const tabsEl = ref<HTMLElement | null>(null)
/** Handy: Platz, den das Fenster unten belegt, als CSS-Variable – damit der Ticker immer knapp darüber sitzt. */
function publishSpace() {
  const r = rootEl.value?.getBoundingClientRect()
  const root = document.documentElement.style
  if (!r || window.innerWidth > 760 || window.innerHeight <= 520) { root.removeProperty('--base-space'); return }
  root.setProperty('--base-space', `${Math.max(0, Math.round(window.innerHeight - r.top))}px`)
}
let spaceRo: ResizeObserver | null = null
onMounted(() => { spaceRo = new ResizeObserver(publishSpace); if (rootEl.value) spaceRo.observe(rootEl.value); window.addEventListener('resize', publishSpace); publishSpace() })
onBeforeUnmount(() => { spaceRo?.disconnect(); window.removeEventListener('resize', publishSpace); document.documentElement.style.removeProperty('--base-space') })
// v0.105 p2: links/rechts wischen wechselt den Reiter; am Handy vom Kopf nach unten wischen klappt das Fenster ein
let p2off: (() => void)[] = []
onMounted(() => { const r = rootEl.value; if (!r) return; p2off = [
  attachHSwipe(r, (d) => { if (compact.value) return; const n = neighbourTab(shownTabs.value, tab.value, d); if (n) pickTab(n) }),
  attachSheetSwipe(r, () => ({ top: r.getBoundingClientRect().top, scrollTop: r.scrollTop }), () => { if (isPhone.value && tall.value) shrink() }),
] })
onBeforeUnmount(() => { for (const f of p2off) f() })
/** Tableiste klebt oben (dann deckt sie den Rand darüber ab). */
const stuck = ref(false)
function onScroll() {
  const r = rootEl.value, n = tabsEl.value
  if (!r || !n || r.scrollTop <= 0) { stuck.value = false; return }
  const pad = parseFloat(getComputedStyle(r).paddingTop) || 0, top = parseFloat(getComputedStyle(n).top) || 0
  stuck.value = n.getBoundingClientRect().top - r.getBoundingClientRect().top - r.clientTop <= pad + top + 0.5
}
/** Tab wählen. Auf kleinen Bildschirmen den Inhalt direkt unter die Tableiste holen, statt ihn unter der Stadtansicht zu verstecken. */
function pickTab(t: Tab) {
  tab.value = t
  if (window.innerWidth > 760 && window.innerHeight > 520) return
  nextTick(() => {
    const r = rootEl.value, n = tabsEl.value
    if (!r || !n) return
    const top = n.offsetTop - 6
    // sofort statt weich: weiches Scrollen kämpft auf dem Handy mit dem Schwung des Fingers und lässt die Leiste zucken
    if (r.scrollTop < top) r.scrollTop = top
  })
}
/** Unterpunkt der Bauliste wählen, ohne dass die Liste unter dem Finger springt. */
function pickCat(e: Event, c: BCat) { keepAnchor((e.currentTarget as HTMLElement).parentElement, () => { bcat.value = c }) }
const error = ref('')
const busy = ref(false)

const belt = computed(() => beltAt(props.colossus, props.belts, props.now))
const range = computed(() => RESONANCE_RANGE + rangeBonus(props.live.genes))
// Alle ortsabhängigen Faktoren gemeinsam mit der Server-Formel berechnen
const factors = computed(() => productionFactors(props.colossus, props.belts, props.now, props.allies, range.value, stormResist(props.live.genes)))
/** Aufholhilfe der ersten Woche. */
const evo = computed(() => evolutionOf(props.live.genes))
const boosted = computed(() => (props.live.boostUntil ?? 0) > props.now)
const prod = computed(() => {
  const p = baseProduction(props.live.buildings)
  const g = productionMult(props.live.genes) * relicProd(props.live.relics) * rebirthMult(props.live.rebirths) * (boosted.value ? NEWBIE_BOOST : 1)
  for (const k of RESOURCE_KEYS) p[k] *= factors.value[k] * g * resGeneMult(props.live.genes, k)
  const sup = outpostSupply(props.live, factors.value.belt)
  if (factors.value.belt) p[factors.value.belt.resource] *= sup
  const col = colonyTotal(props.live.colonies)
  for (const k of RESOURCE_KEYS) p[k] += col[k]
  return p
})
// Bestätigungseffekt (Außenposten, Kolonien): wie beim Bauen
const { fx, fire, on } = useConfirmFx()
// Außenposten: Vorrat und nächster Durchzug (einmal pro Minute neu gesucht)
const passEta = ref<Record<string, number | null>>({})
watch(() => [Math.floor(props.now / 60000), props.live.outposts?.length ?? 0], () => {
  const m: Record<string, number | null> = {}
  for (const o of props.live.outposts ?? []) { const b = props.belts.find((x) => x.id === o.belt); if (b) m[o.belt] = nextBeltPass(props.colossus, b, props.now) }
  passEta.value = m
}, { immediate: true })
const passText = (beltId: string) => {
  if (belt.value?.id === beltId) return tl('Dein Koloss steht gerade im Gürtel: Der Vorrat wird geliefert.')
  const t = passEta.value[beltId]
  return t == null ? tl('In den nächsten 10 Tagen zieht dein Koloss nicht durch diesen Gürtel.') : tl(`Nächste Lieferung in etwa ${fmtDur(t - props.now)}, wenn dein Koloss durch den Gürtel zieht.`)
}
const stockPct = (beltId: string, resource: 'erz' | 'kristall' | 'plasma') => { const o = props.live.outposts?.find((x) => x.belt === beltId); return o ? Math.min(100, ((o.stock ?? 0) / outpostCapStock(resource, o.level)) * 100) : 0 }
/** Wann der Vorrat des Außenpostens bei seiner Förderung voll ist (leer, wenn unbekannt). */
const stockFullText = (beltId: string, resource: 'erz' | 'kristall' | 'plasma') => {
  const o = props.live.outposts?.find((x) => x.belt === beltId)
  if (!o) return ''
  const out = outpostOutput(resource, o.level), room = outpostCapStock(resource, o.level) - (o.stock ?? 0)
  return out > 0 && room > 0 ? tl(`voll in etwa ${fmtDur((room / out) * 3600000)}`) : ''
}
// Außenposten
const opOf = (beltId: string) => props.live.outposts?.find((o) => o.belt === beltId) ?? null
// Wie der Server: Außengürtel nur, wenn die eigene Bahn hindurchf?hrt (v0.100)
const opBlock = (beltId: string) => { const bd = props.belts.find((x) => x.id === beltId); return outpostBuildBlock(props.live.outposts, beltId, props.live.buildings.nervenzentrum, props.belts) ?? (bd ? beltReachBlock(props.colossus, bd) : null) }
const opAffordable = (level: number) => { const c = outpostCost(level); return RESOURCE_KEYS.every((k) => props.live.res[k] >= c[k]) }
async function buildOp(belt: string) {
  error.value = ''; busy.value = true
  try { await api.buildOutpost({ belt }); fire('o:' + belt, outpostCost(1), tl('🛰 gebaut')); toast('🛰 Außenposten steht', 'Er sammelt jetzt Vorrat und liefert ihn, sobald dein Koloss durch diesen Gürtel zieht. Dort wirkt auch der Gürtelbonus stärker.', 'success', 5000) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function upOp(belt: string) {
  error.value = ''; busy.value = true
  const oc = outpostCost((opOf(belt)?.level ?? 0) + 1), nl = (opOf(belt)?.level ?? 0) + 1
  try { await api.upgradeOutpost({ belt }); fire('o:' + belt, oc, tl(`⬆ Stufe ${nl}`)) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const cap = computed(() => capacity(props.live.buildings.lager))
/** Von der Tresorkammer gesicherte Menge je Rohstoff. */
const safeAmt = computed(() => vaultSafe(props.live.buildings.tresor ?? 0))
const overloaded = computed(() => isOverloaded(props.live))
/** Zeit (ms) bis das Lager für einen Rohstoff voll ist; null, wenn schon voll oder ohne Förderung. */
const fullMs = (k: (typeof RESOURCE_KEYS)[number]) => {
  const room = cap.value - props.live.res[k]
  return room <= 0 || prod.value[k] <= 0 ? null : (room / prod.value[k]) * 3600000
}
/** Rohstoffe, deren Lager in den nächsten 6 Stunden voll läuft (Warnung mit Restzeit). */
const fullSoon = computed(() => RESOURCE_KEYS.map((k) => ({ k, ms: fullMs(k) })).filter((x) => x.ms !== null && x.ms < 6 * 3600000))
const fullSoonText = computed(() => fullSoon.value.map((x) => tl(`${tl(labels[x.k])} voll in ${fmtDur(x.ms ?? 0)}`)).join(' · '))
/** Zahl mit Landesformat, auf zwei Stellen gerundet (Faktoren wie ×1,25). */
const mx = (n: number) => '×' + (Math.round(n * 100) / 100).toLocaleString(intlLocale())
/** Aufschlüsselung der Förderung je Rohstoff: Basis, Ort, Gene, Relikte, Wiedergeburt, Jungtier-Schub, Kolonien. */
const prodRows = computed(() => {
  const col = colonyTotal(props.live.colonies)
  const base = baseProduction(props.live.buildings)
  return RESOURCE_KEYS.map((k) => ({
    k, base: base[k], place: factors.value[k], genes: productionMult(props.live.genes) * resGeneMult(props.live.genes, k),
    relics: relicProd(props.live.relics), reborn: rebirthMult(props.live.rebirths), young: boosted.value ? NEWBIE_BOOST : 1, col: col[k], total: prod.value[k],
  }))
})
const showProd = ref(false)
const colonyTotalAny = computed(() => (props.live.colonies?.length ?? 0) > 0)
// ───── v0.104 r1: Förderung teilen, Uhrzeiten, Zusammenfassungen ─────
// Die Rohstoffleiste oben zeigt dieselbe Förderung wie dieses Fenster (gerundet, damit sie nicht jede Sekunde neu zeichnet)
watch(prod, (p) => {
  const r = { erz: Math.round(p.erz), kristall: Math.round(p.kristall), plasma: Math.round(p.plasma) }
  const o = sharedProd.value
  if (!o || o.erz !== r.erz || o.kristall !== r.kristall || o.plasma !== r.plasma) sharedProd.value = r
}, { immediate: true })
onBeforeUnmount(() => { sharedProd.value = null })
/** „14:32“ oder „Sa. 03:10“ für einen Zeitpunkt. */
const clockAt = (ts: number) => clockLabel(ts, props.now, intlLocale())
/** Lagerzeit je Rohstoff für die Förderungstabelle (leer, wenn nie voll oder schon voll). */
const fullRow = computed(() => RESOURCE_KEYS.map((k) => { const ms = fullInMs(props.live.res[k], cap.value, prod.value[k]); return { k, text: ms === null ? (props.live.res[k] >= cap.value ? tl('voll') : '–') : fmtDur(ms) } }))
/** Nur bezahlbare Gebäude zeigen (pro Gerät gemerkt). */
const bonly = ref(localStorage.getItem('km-bonly') === '1')
watch(bonly, (v) => localStorage.setItem('km-bonly', v ? '1' : '0'))
const colSum = computed(() => colonyTotal(props.live.colonies))
const colFreeModules = computed(() => (props.live.colonies ?? []).reduce((a, c) => a + Math.max(0, c.level - colonyModuleSum(c)), 0))
const opSum = computed(() => sumRes((props.live.outposts ?? []).map((o) => {
  const r = { erz: 0, kristall: 0, plasma: 0 }
  const bd = props.belts.find((x) => x.id === o.belt)
  if (bd) r[bd.resource] = outpostOutput(bd.resource, o.level)
  return r
})))
const opNextHerz = computed(() => nextOutpostSlotHerz(props.live.buildings.nervenzentrum))
/** Erstattung beim Abbrechen des laufenden Baus (Text mit Mengen). */
function cancelText(kind: 'build' | 'build2') {
  const q = kind === 'build' ? props.live.queue : props.live.queue2
  if (!q) return ''
  const a = refundAmounts(cost(q.building, q.level), refundShare(props.live, kind, 0, props.now))
  return RESOURCE_KEYS.filter((k) => a[k] > 0).map((k) => `+${fmt(a[k])} ${tl(labels[k])}`).join(' · ')
}
/** Erstattung beim Streichen eines Eintrags der Warteschlange (voll, samt Aufpreis). */
function unqueueText(q: { building: BuildingKey; level: number; surcharge: number }) {
  const c = cost(q.building, q.level)
  return RESOURCE_KEYS.filter((k) => c[k] > 0).map((k) => `+${fmt(Math.round(c[k] * (1 + q.surcharge)))} ${tl(labels[k])}`).join(' · ')
}
/** Weitere Aufträge (Forschung, Zucht) neben dem Bau, damit alles an einer Stelle steht. */
const otherJobs = computed(() => {
  const l = props.live, out: { key: string; icon: string; text: string; ms: number; tab: Tab }[] = []
  if (l.research) out.push({ key: 'r1', icon: '🧬', text: tl(GENES[l.research.gene].name), ms: l.research.finishAt - props.now, tab: 'genom' })
  if (l.research2) out.push({ key: 'r2', icon: '🧬', text: tl(GENES[l.research2.gene].name), ms: l.research2.finishAt - props.now, tab: 'genom' })
  if (l.unitQueue.length) {
    const last = Math.max(...l.unitQueue.map((o) => o.startAt + o.count * o.unitMs))
    const n = l.unitQueue.reduce((a, o) => a + o.count, 0)
    out.push({ key: 'u', icon: '🥚', text: tl(`Zucht: ${fmt(n)} Einheiten`), ms: last - props.now, tab: 'werft' })
  }
  return out
})
/** Ansage für Screenreader (Ausbau, Forschung, Zucht fertig). */
const announce = ref('')
function say(s: string) { announce.value = ''; nextTick(() => { announce.value = s }) }
/** Sortierung der Bauliste (pro Gerät gemerkt). */
type BSort = 'std' | 'cheap' | 'low' | 'ready'
const savedSort = localStorage.getItem('km-bsort')
const bsort = ref<BSort>(savedSort === 'cheap' || savedSort === 'low' || savedSort === 'ready' ? savedSort : 'std')
watch(bsort, (v) => localStorage.setItem('km-bsort', v))
const costSum = (b: BuildingKey) => { const c = cost(b, props.live.buildings[b] + 1); return c.erz + c.kristall + c.plasma }
const sortedBuildings = computed<BuildingKey[]>(() => {
  const l = bonly.value ? catBuildings.value.filter((b) => canBuyNow(b) || props.live.queue?.building === b || props.live.queue2?.building === b || jumpFocus.value?.key === b) : [...catBuildings.value]
  if (bsort.value === 'cheap') return l.sort((a, b) => costSum(a) - costSum(b))
  if (bsort.value === 'low') return l.sort((a, b) => props.live.buildings[a] - props.live.buildings[b])
  if (bsort.value === 'ready') return l.sort((a, b) => Number(canBuyNow(b)) - Number(canBuyNow(a)))
  return l
})
const resoPct = computed(() => Math.round((factors.value.reso - 1) * 100))
const stormShelter = computed(() => alliesInRange(props.colossus, props.allies, props.now, range.value).length)
const incomingCount = computed(() => props.fleets.filter((f) => f.target === props.myId && f.status === 'outbound').length)
const ownCount = computed(() => props.fleets.filter((f) => f.owner === props.myId).length)
/** Berichte seit dem letzten Öffnen des Tabs (pro Gerät gemerkt). */
const SEEN_KEY = 'km-reports-seen'
const reportsSeen = ref(Number(localStorage.getItem(SEEN_KEY) ?? 0))
const unreadReports = computed(() => props.reports.filter((r) => (r.createdAt ?? 0) > reportsSeen.value).length)
function markReportsSeen() {
  const newest = Math.max(reportsSeen.value, ...props.reports.map((r) => r.createdAt ?? 0))
  if (newest > reportsSeen.value) { reportsSeen.value = newest; localStorage.setItem(SEEN_KEY, String(newest)) }
}
// Erster Start auf diesem Gerät: alte Berichte nicht als neu zählen
if (!localStorage.getItem(SEEN_KEY)) watch(() => props.reports.length, (n) => { if (n && !localStorage.getItem(SEEN_KEY)) markReportsSeen() }, { immediate: true })
watch([tab, () => props.reports.length], () => { if (tab.value === 'berichte') markReportsSeen() })
/** Voraussetzungen für den nächsten Ausbau eines Gebäudes. */
const reqOf = (b: BuildingKey) => requirementsMet(props.live, buildingTarget(b, props.live.buildings[b] + 1))
/**
 * Sprung zu einer fehlenden Voraussetzung (aus ReqList oder Stadtkarte): Fenster ausklappen, Tab und Bereich wählen,
 * Karte unter die Tableiste scrollen. Der Zweig und der Filter im Genom werden in GenomeTab umgestellt (gleiche Anfrage).
 */
async function runJump(j: JumpFocus) {
  jumpPending.value = null
  if (compact.value) toggleCompact()
  if (j.kind === 'gene') {
    tab.value = 'genom'
    await nextTick()
    const el = await focusCard(`.glist li[data-g="${j.key}"]`)
    if (!el) toast(tl('Dieses Gen ist noch nicht sichtbar.'))
    return
  }
  const b = j.key as BuildingKey
  tab.value = 'bau'
  if (!shownBuildings.value.includes(b)) { toast(tl(`${BUILDINGS[b].name} erscheint, sobald du weiter bist.`)); return }
  bcat.value = catOf(b)
  bonly.value = false
  await nextTick()
  const sel = `.blist li[data-b="${b}"]`
  // Fenster eben erst aufgeklappt (Handy): die Karte ist erst nach dem Layout sichtbar, daher länger warten und einmal neu versuchen
  let el = await focusCard(sel, 2500)
  if (!el) { bcat.value = catOf(b); await nextTick(); el = await focusCard(sel, 1500) }
  if (!el) toast(tl(`${BUILDINGS[b].name} ist gerade nicht in der Liste.`))
}
// Alte Anfragen (Basisfenster war zu) verfallen nach 5 s, damit nicht später ein Sprung aus dem Nichts kommt
watch(jumpPending, (j) => { if (j && Date.now() - j.at < 5000) runJump(j); else if (j) jumpPending.value = null }, { immediate: true })
/** Gesperrte Knöpfe sind jetzt Wegweiser: Sie springen zum ersten fehlenden Eintrag. */
const jumpMissing = (b: BuildingKey) => { const m = reqOf(b).missing[0]; if (m) requestJump({ kind: m.kind, key: m.key, level: m.level }) }
const jumpHeart = () => requestJump({ kind: 'building', key: 'nervenzentrum' })
// Gebäude in der Stadtansicht angetippt: Karte in der Bauliste zeigen
const pickedB = ref<BuildingKey | null>(null)
async function onPick(b: BuildingKey) {
  tab.value = 'bau'
  if (compact.value) toggleCompact()
  bcat.value = catOf(b)
  pickedB.value = b
  await nextTick()
  document.querySelector(`.blist li[data-b="${b}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  setTimeout(() => { if (pickedB.value === b) pickedB.value = null }, 1800)
}
/** Von der Stadtansicht aus: Gebäude-Karte oder Tab öffnen. */
function openFor(b: BuildingKey | null, t: string) {
  if (jumpRecent()) return
  if (compact.value) toggleCompact()
  if (t === 'bau' && b) return onPick(b)
  if ((ALL_TABS as string[]).includes(t)) pickTab(t as Tab)
}
defineExpose({ openFor })
const herzPct = (l: number) => Math.round((1 - 1 / (1 + l * 0.1)) * 100)
const slot2On = computed(() => hasSlot2(props.live, props.now))
/** Bauplatz frei? Mit zweitem Bauplatz zwei verschiedene Gebäude gleichzeitig. */
const canStart = (b: BuildingKey) => {
  const s = props.live
  if (s.queue?.building === b || s.queue2?.building === b) return false
  return !s.queue || (slot2On.value && !s.queue2)
}
const queue2Progress = computed(() => {
  const q = props.live.queue2
  if (!q) return 0
  const total = q.startAt ? q.finishAt - q.startAt : 1
  return Math.max(0, Math.min(1, 1 - (q.finishAt - props.now) / total))
})
async function buySlot() {
  error.value = ''; busy.value = true
  try { await api.buyBuildSlot(); toast('⧗ Zweiter Bauplatz', `Für ${SLOT2_HOURS} h kannst du zwei Gebäude gleichzeitig bauen.`, 'success', 3500) }
  catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function upModule(id: string, module: ColonyModuleKey) {
  error.value = ''; busy.value = true
  const mc = colonyModuleCost((props.live.colonies?.find((x) => x.id === id)?.modules?.[module] ?? 0) + 1)
  try { await api.upgradeColonyModule({ id, module }); fire('c:' + id, mc, tl('⬆ Gebäude ausgebaut')) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const modAffordable = (n: number) => { const c = colonyModuleCost(n); return RESOURCE_KEYS.every((k) => props.live.res[k] >= c[k]) }
const colNextHerz = computed(() => nextColonySlotHerz(props.live.buildings.nervenzentrum))
const releaseAsk = ref('')
async function relColony(id: string) {
  error.value = ''; busy.value = true
  const cl = props.live.colonies?.find((x) => x.id === id)
  try { await api.releaseColony({ id }); releaseAsk.value = ''; toast(tl('Kolonie aufgelöst'), tl(`${cl?.name ?? ''} zieht wieder frei. Der Platz ist frei.`), 'info', 4000) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function upColony(id: string) {
  error.value = ''; busy.value = true
  const cl = props.live.colonies?.find((x) => x.id === id), uc = colonyUpgradeCost((cl?.level ?? 0) + 1)
  try { await api.upgradeColony({ id }); fire('c:' + id, uc, tl(`⬆ Stufe ${(cl?.level ?? 0) + 1}`)) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const nearPlanets = computed(() => planetsNear(props.colossus, props.now))
const qAffordable = (b: BuildingKey) => { const c = queuedCost(props.live, b).cost; return RESOURCE_KEYS.every((k) => props.live.res[k] >= c[k]) }
async function queueIt(b: BuildingKey) {
  error.value = ''; busy.value = true
  try { await api.queueBuild({ building: b }); sfx('click'); toast('⏳ In der Warteschlange', `${BUILDINGS[b].name} startet, sobald der Bauplatz frei ist.`, 'success', 3000) }
  catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function unqueue(i: number) {
  error.value = ''; busy.value = true
  try { await api.unqueueBuild({ index: i }) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const fillOf = (k: (typeof RESOURCE_KEYS)[number]) => Math.min(1, props.live.res[k] / Math.max(1, cap.value))
/** Wie viel vom Preis schon im Lager liegt (0 bis 100), für den Balken unter der Kostenzahl. */
const costPct = (k: (typeof RESOURCE_KEYS)[number], need: number) => need <= 0 ? 100 : Math.round(Math.min(1, props.live.res[k] / need) * 100)
/** Wann ein Preis bei der heutigen Förderung bezahlbar ist (leer, wenn nichts fehlt oder die Förderung 0 ist). */
function waitText(c: Record<(typeof RESOURCE_KEYS)[number], number>) {
  if (storageBlock(c, cap.value).length) return tl('Das Lager ist zu klein: baue zuerst das Lager aus.')
  const ms = waitMs(c, props.live.res, prod.value, cap.value)
  return ms ? tl(`reicht in etwa ${fmtDur(ms)} (um ${clockAt(props.now + ms)})`) : ''
}
/** Lager kleiner als ein Preis dieses Ausbaus? Dann führt ein Knopf zum Lager. */
const tooSmall = (b: BuildingKey) => b !== 'lager' && storageBlock(cost(b, props.live.buildings[b] + 1), cap.value).length > 0
/** Wie viel teurer die nächste Stufe gegenüber der aktuellen ist (nur wenn schon gebaut). */
const growthOf = (b: BuildingKey) => props.live.buildings[b] > 0 ? costGrowthPct(cost(b, props.live.buildings[b]), cost(b, props.live.buildings[b] + 1)) : 0
/** Fehlt-Zeile für Preise außerhalb der Bauliste (Kolonie, Außenposten): was fehlt und wann es reicht. */
const lackLine = (c: Record<(typeof RESOURCE_KEYS)[number], number>) => {
  const l = lackText(c)
  if (!l) return ''
  const w = waitText(c)
  return tl(`Es fehlen: ${l}`) + (w ? ' · ' + w : '')
}
const isLacking = (k: (typeof RESOURCE_KEYS)[number], need: number) => props.live.res[k] < need
const toLager = () => requestJump({ kind: 'building', key: 'lager' })
/** Was als Nächstes lohnt: das niedrigste bezahlbare Gebäude (bei vollem Lager zuerst das Lager). Nur, solange ein Bauplatz frei ist. */
const nextHint = computed<BuildingKey | null>(() => {
  if (isExpert(props.live)) return null
  const l = props.live
  const ok = shownBuildings.value.filter((b) => !lockedBy(b) && l.buildings[b] < capOf(b) && canStart(b) && !missingRequirement(l, b, l.buildings[b] + 1) && affordable(b))
  if (!ok.length) return null
  if (overloaded.value && ok.includes('lager')) return 'lager'
  return [...ok].sort((a, b) => l.buildings[a] - l.buildings[b])[0]
})
/** Gebäude, dessen Ausbau gerade fertig wurde (kurzes Leuchten in der Liste). */
const doneB = ref<BuildingKey | null>(null)

/** "1.200 Erz · 300 Plasma" – was zum Bezahlen noch fehlt. */
function lackText(c: Record<(typeof RESOURCE_KEYS)[number], number>) {
  return RESOURCE_KEYS.filter((k) => props.live.res[k] < c[k]).map((k) => `${fmt(Math.ceil(c[k] - props.live.res[k]))} ${tl(labels[k])}`).join(' · ')
}
/** Tiefenmarken, die der nächste Ausbau kostet (nur das Kolossherz, nur mit Sperre). */
const needMarken = (b: BuildingKey) => props.markenGate && b === 'nervenzentrum' ? herzMarken(props.live.buildings[b] + 1) : 0
function affordable(b: BuildingKey) {
  const c = cost(b, props.live.buildings[b] + 1)
  return RESOURCE_KEYS.every((k) => props.live.res[k] >= c[k]) && (props.live.marken ?? 0) >= needMarken(b)
}

/** Jetzt ausbaubar und bezahlbar (für die Sortierung „Bezahlbar zuerst“). */
const canBuyNow = (b: BuildingKey) => !lockedBy(b) && props.live.buildings[b] < capOf(b) && !missingRequirement(props.live, b, props.live.buildings[b] + 1) && affordable(b)
const queueProgress = computed(() => {
  const q = props.live.queue
  if (!q) return 0
  const total = buildTime(q.building, q.level, props.live.buildings.nervenzentrum, props.live.genes)
  return Math.max(0, Math.min(1, 1 - (q.finishAt - props.now) / total))
})
const view = ref<{ celebrate: (b: BuildingKey) => void; startBuild: (b: BuildingKey) => void } | null>(null)
const use3D = ref(localStorage.getItem('km-3d') !== '0' && webglOk() && !saver.value)
watch(saver, (v) => { if (v) use3D.value = false })
if (localStorage.getItem('km-3d') !== '0' && !use3D.value) notify3dFailed()
function toggle3D() {
  if (!use3D.value && !webglOk()) { notify3dFailed(); return }
  use3D.value = !use3D.value; localStorage.setItem('km-3d', use3D.value ? '1' : '0')
}
const launching = ref<{ b: BuildingKey; text: string; id: number } | null>(null)

async function doBuild(b: BuildingKey) {
  error.value = ''; busy.value = true
  const c = cost(b, props.live.buildings[b] + 1)
  try {
    await api.build({ building: b })
    launching.value = {
      b, id: Date.now(),
      text: RESOURCE_KEYS.filter((k) => c[k]).map((k) => `−${fmt(c[k])} ${tl(labels[k])}`).join('  '),
    }
    setTimeout(() => { if (launching.value?.b === b) launching.value = null }, 1600)
    view.value?.startBuild(b)
    sfx('build')
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}

// Fertige Ausbauten und geschlüpfte Einheiten feiern
watch(() => BUILDING_KEYS.map((k) => props.live.buildings[k]), (lv, old) => {
  if (!old) return
  BUILDING_KEYS.forEach((k, i) => {
    if (lv[i] > old[i]) {
      view.value?.celebrate(k)
      doneB.value = k
      setTimeout(() => { if (doneB.value === k) doneB.value = null }, 2200)
      toast(`✨ ${BUILDINGS[k].name} Stufe ${lv[i]}`, 'Ausbau abgeschlossen!', 'epic')
      say(tl(`${BUILDINGS[k].name} Stufe ${lv[i]}: Ausbau abgeschlossen`))
    }
  })
})
watch(() => GENE_KEYS.map((g) => props.live.genes[g]), (lv, old) => {
  if (!old) return
  GENE_KEYS.forEach((g, i) => {
    if (lv[i] > old[i]) {
      view.value?.celebrate('genlabor')
      toast(`🧬 ${GENES[g].name} Stufe ${lv[i]}`, `Mutation erfolgreich: ${GENES[g].effect(lv[i])}`, 'epic')
      say(tl(`${GENES[g].name} Stufe ${lv[i]}: Forschung abgeschlossen`))
    }
  })
})
const unitCount = (k: UnitKey) => UNITS[k].kind === 'ship'
  ? props.live.ships[k as keyof PlayerState['ships']] : props.live.defense[k as keyof PlayerState['defense']]
watch(() => UNIT_KEYS.map(unitCount), (now, old) => {
  if (!old) return
  const born = UNIT_KEYS.map((k, i) => ({ k, n: now[i] - old[i] })).filter((x) => x.n > 0)
  if (born.length) { toast('🐣 Zucht abgeschlossen', born.map((x) => `+${x.n} ${UNITS[x.k].name}`).join(', '), 'success', 3000); say(tl('Zucht abgeschlossen')) }
})
</script>

<template>
  <aside ref="rootEl" :class="['base', { compact, mini: compact, tall }]" @scroll.passive="onScroll">
    <div class="titlebar">
      <div>
        <h2>{{ colossus.name }}</h2>
        <div class="rank" :title="tier.next ? $t(`Nächster Rang: ${tier.next.name} (Kolossherz ${tier.next.level})`) : $t('Höchster Rang')">
          {{ tier.icon }} {{ $t(tier.name) }} · {{ $t(`Kolossherz ${live.buildings.nervenzentrum}`) }}<template v-if="evo.stage"> · {{ $t(formLabel(evo.form, evo.stage)) }}</template><template v-if="live.rebirths"> · 🔥×{{ live.rebirths }}</template>
          <span v-if="tier.next" class="rankbar"><i :style="{ width: tierProgress * 100 + '%' }" /></span>
        </div>
      </div>
      <button :class="['protbtn', { on: shieldOn || live.cloakedSince }]" :title="$t('Schutz: Schildkuppel und Tarnnebel')" @click="$emit('protection')">
        <Shield v-if="!live.cloakedSince" :size="15" /><CloudFog v-else :size="15" />
      </button>
      <span v-if="!isPhone" class="szbtns">
        <button v-if="size !== 'mini'" class="szbtn shrink" :title="size === 'tall' ? $t('Fenster verkleinern') : $t('Fenster einklappen')" @click="shrink"><ChevronUp v-if="!isPhone" :size="17" /><ChevronDown v-else :size="17" /></button>
        <button v-if="canGrow" class="szbtn grow" :title="size === 'mini' ? $t('Fenster ausklappen') : $t('Fenster vergrößern')" @click="grow"><ChevronDown v-if="!isPhone" :size="17" /><ChevronUp v-else :size="17" /></button>
      </span>
    </div>
    <!-- Handy: Größen-Griff sitzt fest an der Oberkante des Fensters und scrollt nie weg -->
    <Teleport to="body">
      <div v-if="isPhone" class="sizehandle">
        <button v-if="size !== 'mini'" class="szbtn shrink" :title="$t('Fenster einklappen')" @click="shrink"><ChevronDown :size="18" /></button>
        <button v-else class="szbtn grow" :title="$t('Fenster öffnen')" @click="grow"><ChevronUp :size="18" /></button>
      </div>
    </Teleport>
    <button v-if="compact" class="minirow" :title="$t('Fenster ausklappen')" @click="grow">
      <span v-if="live.queue" class="mq"><Hammer :size="13" /> {{ $t(BUILDINGS[live.queue.building].name) }} → {{ live.queue.level }} <b :title="$t(`fertig um ${clockAt(live.queue.finishAt)}`)">{{ fmtDur(live.queue.finishAt - now) }}</b><i class="mbar"><i :style="{ width: queueProgress * 100 + '%' }" /></i></span>
      <span v-else class="mq idle"><Hammer :size="13" /> {{ $t('Bauplatz frei') }}</span>
      <span v-if="live.queue2" class="mq"><Hammer :size="13" /> {{ $t(BUILDINGS[live.queue2.building].name) }} <b>{{ fmtDur(live.queue2.finishAt - now) }}</b></span>
      <span v-if="live.research" class="mq gen"><Dna :size="13" /> <b>{{ fmtDur(live.research.finishAt - now) }}</b></span>
      <span v-if="live.unitQueue.length" class="mq units"><Egg :size="13" /> <b>{{ fmtDur(Math.max(...live.unitQueue.map((o) => o.startAt + o.count * o.unitMs)) - now) }}</b></span>
      <span v-if="incomingCount" class="mq alarm">{{ $t(`⚠ ${incomingCount} im Anflug`) }}</span>
    </button>
    <nav v-if="compact && isPhone && shownTabs.length" class="minitabs" :style="{ gridTemplateColumns: `repeat(${shownTabs.length}, 1fr)` }">
      <button v-for="t in shownTabs" :key="t" :data-tab="t" :class="{ alarm: t === 'flotten' && incomingCount }" @click="openTab(t)">
        <component :is="TAB_ICON[t]" :size="17" /><span>{{ $t(TAB_LABEL[t]) }}</span>
        <i v-if="t === 'berichte' && unreadReports" class="mb">{{ unreadReports > 9 ? '9+' : unreadReports }}</i>
        <i v-else-if="t === 'flotten' && incomingCount" class="mb warn">!</i>
        <i v-else-if="t === 'flotten' && ownCount" class="mb" :title="$t(`${ownCount} eigene Flotten unterwegs`)">{{ ownCount > 9 ? '9+' : ownCount }}</i>
      </button>
    </nav>
    <div v-show="!compact" class="pbody">
    <div v-if="tall && isPhone" class="miniRes" :title="$t('Deine Rohstoffe')">
      <span v-for="k in RESOURCE_KEYS" :key="k" :class="['mr', k, { full: live.res[k] >= cap }]"><small>{{ $t(labels[k]) }}</small><b>{{ fmt(live.res[k]) }}</b></span>
      <span class="mr chr"><small>⧗</small><b>{{ live.chronit }}</b></span>
    </div>
    <div v-show="!compact && !hideView" class="viewwrap">
      <Colossus3D v-if="use3D && !hideView" ref="view" :live="live" :hue="colossus.hue" :now="now" :storm="factors.storm" @pick="onPick" @failed="use3D = false; notify3dFailed()" />
      <ColossusView v-else-if="!hideView" ref="view" :live="live" :hue="colossus.hue" :now="now" :storm="factors.storm" @pick="onPick" />
      <button class="dim" :title="use3D ? $t('Zur 2D-Ansicht (spart Akku)') : $t('Zur 3D-Ansicht')" @click="toggle3D">{{ use3D ? '2D' : '3D' }}</button>
    </div>
    <p class="sub">
      <template v-if="belt">{{ $t(`Im ${belt.name}: ×${opOf(belt.id) ? OUTPOST_BELT_BONUS : BELT_BONUS} ${labels[belt.resource]}`) }}<span v-if="opOf(belt.id)" class="reso"> {{ $t('(Außenposten versorgt)') }}</span></template>
      <template v-else>{{ $t('Im freien Raum') }}</template>
      <span v-if="resoPct > 0" class="reso"> · {{ $t(`Schwarmresonanz +${resoPct} %`) }}</span>
      <span v-if="boosted" class="reso" :title="$t('Junge Kolosse wachsen schneller, damit Neulinge aufholen können.')"> · {{ $t(`🐣 Jungtier-Schub +${Math.round((NEWBIE_BOOST - 1) * 100)} %`) }} <span class="nw">{{ $t(`noch ${fmtDur((live.boostUntil ?? 0) - now)}`) }}</span></span>
      <span v-for="pl in nearPlanets" :key="pl.id" class="pl"> · 🪐 {{ pl.name }}: {{ $t((traitOf(pl)?.effect ?? '').replace(' in der Nähe', '')) }}</span>
    </p>
    <p v-if="factors.storm" class="stormwarn">
      {{ $t(`⚡ Im Leerensturm! Erz/Kristall ×${factors.erz.toFixed(2)}, Plasma ×${factors.plasma.toFixed(1)}`) }}
      <template v-if="stormShelter > 0"> · {{ $t(`🐋 ${stormShelter} Verbündete schirmen ab`) }}</template>
    </p>

    <div class="res">
      <div v-if="!hideRes" class="tiles">
        <div v-for="k in RESOURCE_KEYS" :key="k" :class="['r', k]" :title="$t(`+${fmt(prod[k])} pro Stunde, +${fmt(prod[k] * 24)} pro Tag`)">
          <span class="n">{{ $t(labels[k]) }}</span>
          <span class="v" :class="{ full: live.res[k] >= cap, over: live.res[k] > cap * 1.001 }">{{ fmt(live.res[k]) }}</span>
          <span class="p">+{{ fmt(prod[k]) }}/h</span>
          <span class="fill" :title="$t(`${Math.round(fillOf(k) * 100)} % des Lagers`)"><i :style="{ width: fillOf(k) * 100 + '%' }" /></span>
        </div>
      </div>
      <div v-if="overloaded" class="overwarn" :title="$t(`Der Überschuss verdunstet (${OVERLOAD_DECAY * 100} %/h) und lockt Piraten an.`)">{{ $t('⚠ Lager voll: ausgeben, handeln oder Frachtgewölbe ausbauen') }}</div>
      <p v-if="!overloaded && fullSoon.length" class="fullsoon" role="status">⏳ {{ fullSoonText }}</p>
      <button type="button" class="prodtoggle" :aria-expanded="showProd" @click="showProd = !showProd">📈 {{ $t('Förderung im Detail') }} {{ showProd ? '▴' : '▾' }}</button>
      <table v-if="showProd" class="prodtab" :aria-label="$t('Förderung im Detail')">
        <thead><tr><th scope="col" /><th v-for="r in prodRows" :key="r.k" scope="col" :class="r.k">{{ $t(labels[r.k]) }}</th></tr></thead>
        <tbody>
          <tr><th scope="row">{{ $t('Gebäude') }}</th><td v-for="r in prodRows" :key="r.k">{{ fmt(r.base) }}</td></tr>
          <tr><th scope="row">{{ $t('Ort und Resonanz') }}</th><td v-for="r in prodRows" :key="r.k">{{ mx(r.place) }}</td></tr>
          <tr><th scope="row">{{ $t('Gene') }}</th><td v-for="r in prodRows" :key="r.k">{{ mx(r.genes) }}</td></tr>
          <tr><th scope="row">{{ $t('Relikte') }}</th><td v-for="r in prodRows" :key="r.k">{{ mx(r.relics) }}</td></tr>
          <tr v-if="live.rebirths"><th scope="row">{{ $t('Wiedergeburt') }}</th><td v-for="r in prodRows" :key="r.k">{{ mx(r.reborn) }}</td></tr>
          <tr v-if="boosted"><th scope="row">{{ $t('Jungtier-Schub') }}</th><td v-for="r in prodRows" :key="r.k">{{ mx(r.young) }}</td></tr>
          <tr v-if="colonyTotalAny"><th scope="row">{{ $t('Kolonien') }}</th><td v-for="r in prodRows" :key="r.k">+{{ fmt(r.col) }}</td></tr>
          <tr class="sum"><th scope="row">{{ $t('pro Stunde') }}</th><td v-for="r in prodRows" :key="r.k">+{{ fmt(r.total) }}</td></tr>
          <tr class="sum"><th scope="row">{{ $t('pro Tag') }}</th><td v-for="r in prodRows" :key="r.k">+{{ fmt(r.total * 24) }}</td></tr>
          <tr><th scope="row">{{ $t('Lager voll in') }}</th><td v-for="r in fullRow" :key="r.k">{{ r.text }}</td></tr>
        </tbody>
      </table>
      <div class="cap">{{ $t(`Lager: ${fmt(cap)}`) }} <span v-if="safeAmt" class="safe" :title="$t(`Die Tresorkammer schützt ${fmt(safeAmt)} von jedem Rohstoff vor Plünderung.`)"><Lock :size="11" /> {{ $t(`${fmt(safeAmt)} sicher`) }}</span> <span v-if="!hideRes" class="chronit" :title="$t('Chronit: Zeitwährung zum Beschleunigen. Gibt es für Missionen.')">⧗ {{ live.chronit }}</span>
        <span v-for="g in GOOD_KEYS" v-show="live.goods[g]" :key="g" class="goodpill" :title="$t(GOODS[g].name)">{{ GOODS[g].icon }} {{ live.goods[g] }}</span>
      </div>
    </div>

    <nav v-show="shownTabs.length > 1" ref="tabsEl" :aria-label="$t('Bereiche des Basisfensters')" :class="['tabs', { stuck }]" :style="{ gridTemplateColumns: `repeat(${shownTabs.length}, 1fr)` }">
      <button v-if="tv('bau')" data-tab="bau" :aria-pressed="tab === 'bau'" :class="{ on: tab === 'bau' }" @click="pickTab('bau')"><i><Hammer :size="16" /></i>{{ $t('Bauen') }}</button>
      <button v-if="tv('genom')" data-tab="genom" :aria-pressed="tab === 'genom'" :class="{ on: tab === 'genom', glow: !!live.research }" @click="pickTab('genom')"><i><Dna :size="16" /></i>{{ $t('Genom') }}</button>
      <button v-if="tv('werft')" data-tab="werft" :aria-pressed="tab === 'werft'" :class="{ on: tab === 'werft' }" @click="pickTab('werft')"><i><Rocket :size="16" /></i>{{ $t('Werft') }}</button>
      <button v-if="tv('flotten')" data-tab="flotten" :aria-pressed="tab === 'flotten'" :class="{ on: tab === 'flotten', alarm: incomingCount }" @click="pickTab('flotten')">
        <i><Navigation :size="16" /></i>{{ $t('Flotten') }}<span v-if="ownCount || incomingCount" class="badge">{{ incomingCount ? '⚠' + incomingCount : ownCount }}</span>
      </button>
      <button v-if="tv('berichte')" data-tab="berichte" :aria-pressed="tab === 'berichte'" :class="{ on: tab === 'berichte' }" @click="pickTab('berichte')"><i><ScrollText :size="16" /></i>{{ $t('Berichte') }}<span v-if="unreadReports && tab !== 'berichte'" class="badge new" :title="$t(`${unreadReports} neue Berichte`)">{{ unreadReports > 9 ? '9+' : unreadReports }}</span></button>
      <button v-if="tv('handel')" data-tab="handel" :aria-pressed="tab === 'handel'" :class="{ on: tab === 'handel' }" @click="pickTab('handel')"><i><Scale :size="16" /></i>{{ $t('Handel') }}</button>
      <button v-if="tv('herde')" data-tab="herde" :aria-pressed="tab === 'herde'" :class="{ on: tab === 'herde' }" @click="pickTab('herde')"><i><Users :size="16" /></i>{{ $t('Herde') }}</button>
    </nav>

    <template v-if="tab === 'bau'">
      <ul v-if="otherJobs.length" class="alljobs" :aria-label="$t('Weitere Aufträge')">
        <li v-for="j in otherJobs" :key="j.key"><button type="button" :title="$t(`Zum Tab wechseln · fertig um ${clockAt(now + j.ms)}`)" @click="pickTab(j.tab)"><span>{{ j.icon }} {{ j.text }}</span><b>{{ fmtDur(j.ms) }}</b></button></li>
      </ul>
      <div v-if="live.queue" class="queue">
        <span v-if="slot2On" class="slot">{{ $t('1. Bauplatz') }}</span> 🏗 {{ $t(`${BUILDINGS[live.queue.building].name} → Stufe ${live.queue.level}`) }}
        <strong>{{ fmtDur(live.queue.finishAt - now) }}</strong>
        <small class="fin">{{ $t(`fertig um ${clockAt(live.queue.finishAt)}`) }}</small>
        <div class="pbar" role="progressbar" :aria-label="$t('Baufortschritt')" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(queueProgress * 100)"><div class="pfill" :style="{ width: queueProgress * 100 + '%' }" /></div>
        <QueueActions kind="build" :cost="speedCost(live, 'build', now)" :free="speedFree(live, 'build', now)" :chronit="live.chronit" :refund="refundShare(live, 'build', 0, now)" :refund-text="cancelText('build')" />
      </div>
      <div v-if="live.queue2" class="queue q2">
        <span class="slot">{{ $t('2. Bauplatz') }}</span> 🏗 {{ $t(`${BUILDINGS[live.queue2.building].name} → Stufe ${live.queue2.level}`) }}
        <strong>{{ fmtDur(live.queue2.finishAt - now) }}</strong>
        <small class="fin">{{ $t(`fertig um ${clockAt(live.queue2.finishAt)}`) }}</small>
        <div class="pbar" role="progressbar" :aria-label="$t('Baufortschritt')" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(queue2Progress * 100)"><div class="pfill" :style="{ width: queue2Progress * 100 + '%' }" /></div>
        <QueueActions kind="build2" :cost="speedCost(live, 'build2', now)" :free="speedFree(live, 'build2', now)" :chronit="live.chronit" :refund="refundShare(live, 'build2', 0, now)" :refund-text="cancelText('build2')" />
      </div>
      <div v-if="live.buildQueue?.length" class="bq">
        <div class="bqh">{{ $t(`⏳ Warteschlange (${live.buildQueue.length}/${BUILD_QUEUE_MAX}) – startet automatisch nacheinander`) }}</div>
        <div v-for="(q, i) in live.buildQueue" :key="i + q.building + q.level" class="bqr">
          <span>{{ i + 1 }}. {{ $t(`${BUILDINGS[q.building].name} → Stufe ${q.level}`) }} <small>(+{{ Math.round(q.surcharge * 100) }} %)</small></span>
          <button :disabled="busy" :title="$t(`Streichen: volle Erstattung ${unqueueText(q)}`)" :aria-label="$t(`Streichen: volle Erstattung ${unqueueText(q)}`)" @click="unqueue(i)">✕</button>
        </div>
      </div>
      <P9Plan :live="live" :now="now" />
      <div v-if="live.queue" class="slot2">
        <template v-if="slot2On">
          <span>{{ $t(`⧗ Zweiter Bauplatz aktiv · noch ${fmtDur((live.slot2Until ?? 0) - now)}`) }}</span>
          <button class="ext" :disabled="busy || live.chronit < SLOT2_COST" @click="buySlot">+24 h ({{ SLOT2_COST }} ⧗)</button>
        </template>
        <template v-else>
          <span>{{ $t(`Zwei Gebäude gleichzeitig bauen? Zweiter Bauplatz für ${SLOT2_HOURS} h.`) }}</span>
          <button class="ext" :disabled="busy || live.chronit < SLOT2_COST" @click="buySlot">{{ $t(`Freischalten (${SLOT2_COST} ⧗)`) }}</button>
        </template>
      </div>
      <button v-if="nextHint" type="button" class="nexthint" @click="onPick(nextHint)">
        <Lightbulb :size="15" />
        <span>{{ $t(`Tipp: ${BUILDINGS[nextHint].name} auf Stufe ${live.buildings[nextHint] + 1} ausbauen`) }}<small>{{ $t('Bezahlbar und gerade am niedrigsten.') }}</small></span>
      </button>
      <p v-else-if="!live.queue && queueUi && tab === 'bau'" class="colhint idle">{{ $t('🏗 Bauplatz frei: Wähle unten ein Gebäude zum Ausbauen.') }}</p>
      <div v-if="visibleCats.length > 1" class="bcats" role="group" :aria-label="$t('Bereich der Bauliste')">
        <button v-for="c in visibleCats" :key="c.key" :class="{ on: bcat === c.key }" :aria-pressed="bcat === c.key" @click="pickCat($event, c.key)">{{ $t(c.name) }}<span v-if="catBusy(c.key)" class="busyico" :title="$t('Hier wird gerade gebaut')"><Hammer :size="10" :stroke-width="2.6" /></span></button>
      </div>
      <label v-if="queueUi && catBuildings.length > 2" class="bsort">{{ $t('Sortieren:') }}
        <select v-model="bsort">
          <option value="std">{{ $t('Standard') }}</option>
          <option value="ready">{{ $t('Bezahlbar zuerst') }}</option>
          <option value="cheap">{{ $t('Günstigste zuerst') }}</option>
          <option value="low">{{ $t('Niedrigste Stufe zuerst') }}</option>
        </select>
      </label>
      <label v-if="queueUi && catBuildings.length > 2" class="bsort bonly"><input v-model="bonly" type="checkbox" /> {{ $t('Nur bezahlbare zeigen') }}</label>
      <p v-if="!catBuildings.length" class="colhint">{{ $t('Hier gibt es noch keine Gebäude. Sie erscheinen, sobald du weiter bist.') }}</p>
      <p v-else-if="!sortedBuildings.length" class="colhint">{{ $t('Gerade ist hier nichts bezahlbar. Schalte den Filter aus, um alles zu sehen.') }}</p>
      <ul class="blist">
        <li v-for="b in sortedBuildings" :key="b" :data-b="b" :style="{ '--acc': B_ACCENT[b] }" :class="{ launch: launching?.b === b, active: live.queue?.building === b || live.queue2?.building === b, heart: b === 'nervenzentrum', picked: pickedB === b, jumphl: isJumpHl('building', b), empty: !live.buildings[b], 'tut-goal': tutFocus === b, done: doneB === b }">
          <span v-if="tutFocus === b" class="tut-tag">{{ $t('👉 Hier') }}</span>
          <span v-else-if="nextHint === b" class="nexttag"><Lightbulb :size="11" /> {{ $t('Als Nächstes sinnvoll') }}</span>
          <span v-if="launching?.b === b" :key="launching.id" class="float">{{ launching.text }}</span>
          <img class="bimg" :src="buildingImage(b, live.buildings[b])" :alt="$t(BUILDINGS[b].name)" width="76" height="76" loading="lazy" decoding="async" />
          <div class="head">
            <strong class="bname"><span class="bico"><component :is="B_ICON[b]" :size="14" /></span>{{ $t(BUILDINGS[b].name) }}</strong>
            <span class="lvl">{{ $t(`Stufe ${live.buildings[b]}`) }}<small> / {{ capOf(b) }}</small></span>
          </div>
          <p class="desc">{{ $t(BUILDINGS[b].desc) }}</p>
          <p class="effect" :title="`${live.buildings[b] ? $t(buildingEffect(b, live.buildings[b])) : $t('noch nicht gebaut')} ➜ ${$t(buildingEffect(b, live.buildings[b] + 1))}`">
            <span class="now">{{ live.buildings[b] ? $t(buildingEffect(b, live.buildings[b])) : $t('noch nicht gebaut') }}</span>
            <span class="arrow">➜</span>
            <span class="up">{{ $t(buildingEffect(b, live.buildings[b] + 1)) }}</span>
          </p>
          <div class="cost">
            <template v-for="k in RESOURCE_KEYS" :key="k">
              <span v-if="cost(b, live.buildings[b] + 1)[k]" :class="[k, 'cs', { short: isLacking(k, cost(b, live.buildings[b] + 1)[k]) }]"
                :title="isLacking(k, cost(b, live.buildings[b] + 1)[k]) ? $t(`Es fehlen ${fmt(cost(b, live.buildings[b] + 1)[k] - live.res[k])} ${labels[k]}`) : ''"
                :style="{ opacity: live.res[k] >= cost(b, live.buildings[b] + 1)[k] ? 1 : 0.6, '--p': costPct(k, cost(b, live.buildings[b] + 1)[k]) }">
                {{ $t(labels[k]) }} {{ fmt(cost(b, live.buildings[b] + 1)[k]) }}<template v-if="isLacking(k, cost(b, live.buildings[b] + 1)[k])"> <i class="miss">−{{ fmt(cost(b, live.buildings[b] + 1)[k] - live.res[k]) }}</i></template>
              </span>
            </template>
            <span v-if="needMarken(b)" class="marken" :style="{ opacity: (live.marken ?? 0) >= needMarken(b) ? 1 : 0.5 }" :title="$t('Tiefenmarken bekommst du im Riss (Tauchgänge)')">{{ $t(`🌀 ${fmt(needMarken(b))} Tiefenmarken`) }}</span>
            <span class="time">⏱ {{ fmtDur(buildTime(b, live.buildings[b] + 1, live.buildings.nervenzentrum, live.genes) * relicBuild(live.relics)) }}</span>
          </div>
          <ReqList :checks="reqOf(b).all" jumpable :state="live" :target="buildingTarget(b, live.buildings[b] + 1)" />
          <p v-if="!lockedBy(b) && live.buildings[b] < capOf(b) && canStart(b) && !affordable(b)" class="lack">{{ $t(`Es fehlen: ${lackText(cost(b, live.buildings[b] + 1))}`) }}<template v-if="waitText(cost(b, live.buildings[b] + 1))"> · {{ waitText(cost(b, live.buildings[b] + 1)) }}</template></p>
          <button v-if="!lockedBy(b) && live.buildings[b] < capOf(b) && tooSmall(b)" type="button" class="tolager" @click="toLager"><Warehouse :size="13" /> {{ $t('Zum Lager: zu klein für diesen Preis') }}</button>
          <p v-if="growthOf(b) > 0 && live.buildings[b] < capOf(b)" class="growth">{{ $t(`Kosten +${growthOf(b)} % gegenüber Stufe ${live.buildings[b]}`) }}</p>
          <button v-if="lockedBy(b)" type="button" class="lockgo" :title="$t('Zum fehlenden Eintrag springen')" @click="jumpHeart">{{ $t(`🔒 Benötigt Kolossherz ${lockedBy(b)}`) }}</button>
          <button v-else-if="missingRequirement(live, b, live.buildings[b] + 1) && !(live.queue?.building === b)" type="button" class="lockgo" :title="$t('Zum fehlenden Eintrag springen')" @click="jumpMissing(b)">{{ $t(`🔒 Erst ${missingRequirement(live, b, live.buildings[b] + 1)!.name} Stufe ${missingRequirement(live, b, live.buildings[b] + 1)!.level}`) }}</button>
          <button v-else-if="live.buildings[b] >= capOf(b)" type="button" class="lockgo" :title="$t('Zum fehlenden Eintrag springen')" @click="jumpHeart">{{ $t(`🔒 Kolossherz ausbauen (Grenze ${capOf(b)})`) }}</button>
          <button v-else-if="canStart(b) || !live.queue" :class="{ main: b === 'nervenzentrum' }" :disabled="busy || !canStart(b) || !affordable(b)" @click="doBuild(b)">
            {{ $t(`Ausbauen auf ${live.buildings[b] + 1}`) }}
          </button>
          <button v-else-if="!queueUi" disabled>{{ $t('⏳ Bauplatz belegt') }}</button>
          <button v-else-if="(live.buildQueue?.length ?? 0) < BUILD_QUEUE_MAX && plannedLevel(live, b) <= capOf(b)" class="qbtn" :disabled="busy || !qAffordable(b)" @click="queueIt(b)">
            {{ $t(`⏳ In Warteschlange: Stufe ${plannedLevel(live, b)} (+${Math.round(queuedCost(live, b).surcharge * 100)} %)`) }}
          </button>
          <button v-else disabled>{{ (live.buildQueue?.length ?? 0) >= BUILD_QUEUE_MAX ? $t('Warteschlange voll') : $t('🔒 Grenze erreicht') }}</button>
        </li>
      </ul>
      <RebirthBox v-if="live.buildings.nervenzentrum >= 12 || live.rebirths" :live="live" />
      <TipBox id="bauzeit" class="tipafter" title="Bauzeit verkürzen">
        <li v-html="$tr(`<b>Kolossherz ausbauen:</b> jede Stufe verkürzt alle Bauzeiten. Jetzt −${herzPct(live.buildings.nervenzentrum)} %, mit Stufe ${live.buildings.nervenzentrum + 1} −${herzPct(live.buildings.nervenzentrum + 1)} %.`)" />
        <li v-html="$tr(`<b>⧗ Chronit:</b> in der Bauleiste auf „Beschleunigen“ tippen – 1 Chronit je 5 Minuten Restzeit. Du hast ${live.chronit}. Chronit gibt es für Missionen, Tagesmissionen, die Tagesserie, Piratenabwehr und den Urkoloss.`)" />
        <li v-html="$tr('<b>Planen:</b> Kurze Ausbauten, solange du spielst – lange über Nacht. Die Zeit läuft auch, wenn du offline bist.')" />
        <li v-html="$tr('<b>Abbrechen</b> gibt die Rohstoffe anteilig zur Restzeit zurück (höchstens 95 %).')" />
      </TipBox>
      <p v-if="hiddenBuildings" class="colhint more">{{ $t(`✨ ${hiddenBuildings} weitere Gebäude schalten sich mit höherem Kolossherz frei.`) }}</p>
      <template v-if="live.buildings.nervenzentrum >= COLONY_FIRST_HERZ - 1 || live.colonies?.length">
      <h4 class="colh">{{ $t('🐋 Kolonien') }} <span>{{ live.colonies?.length ?? 0 }}/{{ colonySlots(live.buildings.nervenzentrum) }}</span></h4>
      <p v-if="live.colonies?.length" class="colhint colsum" role="status">{{ $t(`Gesamt: +${fmt(colSum.erz)} Erz · +${fmt(colSum.kristall)} Kristall · +${fmt(colSum.plasma)} Plasma /h`) }}<template v-if="colFreeModules"> · {{ $t(`${colFreeModules} Gebäudeplätze frei`) }}</template></p>
      <p v-if="colNextHerz" class="colhint colslot">
        <template v-if="(live.colonies?.length ?? 0) >= colonySlots(live.buildings.nervenzentrum)">{{ $t(`Alle Kolonieplätze belegt. Der nächste Platz öffnet sich mit Kolossherz ${colNextHerz} (du hast ${live.buildings.nervenzentrum}).`) }}</template>
        <template v-else>{{ $t(`Weitere Kolonieplätze: ab Kolossherz ${colNextHerz}.`) }}</template>
        <button class="sm ghost" @click="requestJump({ kind: 'building', key: 'nervenzentrum', level: colNextHerz })">{{ $t('Zum Kolossherz') }}</button>
      </p>
      <p v-if="!live.colonies?.length" class="colhint">
        {{ $t(`Besiege einen wilden Koloss ${TAME_WINS}-mal, dann kannst du ihn im Zielfenster zähmen. Kolonien ziehen ihre eigene Bahn und liefern rund um die Uhr Rohstoffe. Erste Kolonie ab Kolossherz ${COLONY_FIRST_HERZ}, weitere ab 11, 14 und 18.`) }}
      </p>
      <ul v-else class="clist">
        <li v-for="c in live.colonies" :key="c.id" :class="{ 'fx-on': on('c:' + c.id) }">
          <span v-if="on('c:' + c.id)" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
          <div class="head"><strong class="bname"><span class="bico">🐋</span>{{ c.name }}</strong><span class="lvl">{{ $t(`Stufe ${c.level}`) }}<small> / {{ Math.min(COLONY_MAX_LEVEL, live.buildings.nervenzentrum + 2) }}</small></span></div>
          <p class="effect"><span class="now">{{ $t(`+${fmt(colonyOutput(c).erz)} Erz · +${fmt(colonyOutput(c).kristall)} Kristall · +${fmt(colonyOutput(c).plasma)} Plasma /h`) }}</span></p>
          <p class="colhint">{{ c.level >= COLONY_LAUNCH_LEVEL ? $t('🚀 Brutbucht offen: Angriffe und Spionage können hier starten (Zielfenster → Start von).') : $t(`🚀 Ab Kolonie-Stufe ${COLONY_LAUNCH_LEVEL} können Flotten von hier starten.`) }}</p>
          <template v-if="c.level < Math.min(COLONY_MAX_LEVEL, live.buildings.nervenzentrum + 2)">
            <p class="effect"><span class="arrow">➜</span><span class="up">{{ $t(`+${fmt(colonyOutput({ ...c, level: c.level + 1 }).erz)} Erz · +${fmt(colonyOutput({ ...c, level: c.level + 1 }).kristall)} Kristall · +${fmt(colonyOutput({ ...c, level: c.level + 1 }).plasma)} Plasma /h`) }}</span></p>
            <div class="cost">
              <span v-for="k in RESOURCE_KEYS" :key="k" :class="k" :style="{ opacity: live.res[k] >= colonyUpgradeCost(c.level + 1)[k] ? 1 : 0.45 }">{{ $t(labels[k]) }} {{ fmt(colonyUpgradeCost(c.level + 1)[k]) }}</span>
            </div>
            <p v-if="lackLine(colonyUpgradeCost(c.level + 1))" class="lack">{{ lackLine(colonyUpgradeCost(c.level + 1)) }}</p>
            <button :disabled="busy || RESOURCE_KEYS.some((k) => live.res[k] < colonyUpgradeCost(c.level + 1)[k])" @click="upColony(c.id)">{{ $t('Kolonie ausbauen (sofort)') }}</button>
          </template>
          <div class="cmods">
            <p class="cmhead">{{ $t('Kolonie-Gebäude') }} <span>{{ $t(`${colonyModuleSum(c)}/${c.level} Bauplätze`) }}</span></p>
            <div v-for="k in COLONY_MODULE_KEYS" :key="k" class="cmod">
              <span class="cmname">{{ COLONY_MODULES[k].icon }} {{ $t(COLONY_MODULES[k].name) }} <b>{{ c.modules?.[k] ?? 0 }}/{{ COLONY_MODULE_MAX }}</b></span>
              <small>{{ $t(COLONY_MODULES[k].desc) }}</small>
              <span v-if="!colonyModuleBlock(c, k)" class="cmcost">
                <span v-for="r in RESOURCE_KEYS" :key="r" :class="r" :style="{ opacity: live.res[r] >= colonyModuleCost((c.modules?.[k] ?? 0) + 1)[r] ? 1 : 0.45 }">{{ $t(labels[r]) }} {{ fmt(colonyModuleCost((c.modules?.[k] ?? 0) + 1)[r]) }}</span>
              </span>
              <p v-if="!colonyModuleBlock(c, k) && lackLine(colonyModuleCost((c.modules?.[k] ?? 0) + 1))" class="lack cmlack">{{ lackLine(colonyModuleCost((c.modules?.[k] ?? 0) + 1)) }}</p>
              <button class="cmbtn" :disabled="busy || !!colonyModuleBlock(c, k) || !modAffordable((c.modules?.[k] ?? 0) + 1)" :title="$t(colonyModuleBlock(c, k) ?? '')" @click="upModule(c.id, k)">{{ colonyModuleBlock(c, k) ? (c.modules?.[k] ?? 0) >= COLONY_MODULE_MAX ? $t('Max') : $t('Voll') : $t('Ausbauen') }}</button>
            </div>
          </div>
          <div class="crel">
            <button v-if="releaseAsk !== c.id" class="sm ghost danger" :disabled="busy" @click="releaseAsk = c.id">{{ $t('Kolonie auflösen') }}</button>
            <template v-else>
              <p class="colhint">{{ $t(`${c.name} wird wieder wild und zieht frei weiter. Stufe und Kolonie-Gebäude gehen verloren, es gibt nichts zurück. Deine Siege über ihn bleiben gezählt, du kannst ihn später erneut zähmen.`) }}</p>
              <button class="sm danger" :disabled="busy" @click="relColony(c.id)">{{ $t('Ja, auflösen') }}</button>
              <button class="sm ghost" :disabled="busy" @click="releaseAsk = ''">{{ $t('Abbrechen') }}</button>
            </template>
          </div>
        </li>
      </ul>
      </template>
      <template v-if="live.buildings.nervenzentrum >= OUTPOST_FIRST_HERZ - 1 || live.outposts?.length">
      <h4 class="colh">{{ $t('🛰 Außenposten') }} <span>{{ live.outposts?.length ?? 0 }}/{{ outpostSlots(live.buildings.nervenzentrum) }}</span></h4>
      <p class="colhint">{{ $t(`Ein Außenposten sammelt den Rohstoff seines Gürtels als Vorrat (bis ${OUTPOST_STOCK_H} Stunden) und liefert ihn, sobald dein Koloss durch diesen Gürtel zieht. Dort steigt auch der Gürtelbonus von ×${BELT_BONUS} auf ×${OUTPOST_BELT_BONUS}. Plane deine Bahn mit dem Fernrohr. Plätze ab Kolossherz ${OUTPOST_FIRST_HERZ}, 9 und 12. Andere Kommandanten sehen ihn auf der Karte und können ihn plündern. Tippe ihn dort an und stationiere Schiffe als Besatzung.`) }}</p>
      <p v-if="live.outposts?.length" class="colhint colsum" role="status">{{ $t(`Gesamt: +${fmt(opSum.erz)} Erz · +${fmt(opSum.kristall)} Kristall · +${fmt(opSum.plasma)} Plasma /h im Vorrat`) }}</p>
      <p v-if="opNextHerz" class="colhint colslot">
        <template v-if="(live.outposts?.length ?? 0) >= outpostSlots(live.buildings.nervenzentrum)">{{ $t(`Alle Außenposten-Plätze belegt. Der nächste Platz öffnet sich mit Kolossherz ${opNextHerz} (du hast ${live.buildings.nervenzentrum}).`) }}</template>
        <template v-else>{{ $t(`Noch ${outpostSlots(live.buildings.nervenzentrum) - (live.outposts?.length ?? 0)} freie Plätze. Weitere ab Kolossherz ${opNextHerz}.`) }}</template>
        <button class="sm ghost" @click="requestJump({ kind: 'building', key: 'nervenzentrum', level: opNextHerz })">{{ $t('Zum Kolossherz') }}</button>
      </p>
      <ul class="clist oplist">
        <li v-for="b in belts" :key="b.id" :data-op="b.id" :class="['op', b.resource, { own: !!opOf(b.id), 'fx-on': on('o:' + b.id) }]">
          <span v-if="on('o:' + b.id)" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
          <div class="head">
            <strong class="bname"><span class="bico"><Satellite :size="14" /></span>{{ $t(b.name) }}</strong>
            <span v-if="opOf(b.id)" class="lvl">{{ $t(`Stufe ${opOf(b.id)!.level}`) }}<small> / {{ outpostCap(live.buildings.nervenzentrum) }}</small></span>
          </div>
          <template v-if="opOf(b.id)">
            <p class="effect">
              <span class="now">+{{ fmt(outpostOutput(b.resource, opOf(b.id)!.level)) }} {{ $t(labels[b.resource]) }}/h</span>
              <template v-if="opOf(b.id)!.level < outpostCap(live.buildings.nervenzentrum)"><span class="arrow">➜</span><span class="up">+{{ fmt(outpostOutput(b.resource, opOf(b.id)!.level + 1)) }} {{ $t(labels[b.resource]) }}/h</span></template>
            </p>
            <div :class="['opstock', { full: stockPct(b.id, b.resource) >= 100 }]"><span>{{ $t(`Vorrat ${fmt(opOf(b.id)!.stock ?? 0)} / ${fmt(outpostCapStock(b.resource, opOf(b.id)!.level))}`) }}<em v-if="stockPct(b.id, b.resource) >= 100"> · {{ $t('voll, Zuwachs geht verloren') }}</em><em v-else-if="stockFullText(b.id, b.resource)"> · {{ stockFullText(b.id, b.resource) }}</em></span><i role="progressbar" :aria-label="$t('Vorrat')" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(stockPct(b.id, b.resource))"><i :style="{ width: stockPct(b.id, b.resource) + '%' }" /></i></div>
            <p class="colhint">{{ passText(b.id) }}</p>
            <template v-if="opOf(b.id)!.level < outpostCap(live.buildings.nervenzentrum)">
              <div class="cost"><span v-for="k in RESOURCE_KEYS" :key="k" :class="k" :style="{ opacity: live.res[k] >= outpostCost(opOf(b.id)!.level + 1)[k] ? 1 : 0.45 }">{{ $t(labels[k]) }} {{ fmt(outpostCost(opOf(b.id)!.level + 1)[k]) }}</span></div>
              <p v-if="lackLine(outpostCost(opOf(b.id)!.level + 1))" class="lack">{{ lackLine(outpostCost(opOf(b.id)!.level + 1)) }}</p>
              <button :disabled="busy || !opAffordable(opOf(b.id)!.level + 1)" @click="upOp(b.id)">{{ $t(`Ausbauen auf ${opOf(b.id)!.level + 1} (sofort)`) }}</button>
            </template>
            <p v-else class="colhint">{{ opOf(b.id)!.level >= 10 ? $t('Voll ausgebaut.') : $t('Höhere Stufen mit höherem Kolossherz.') }}</p>
          </template>
          <template v-else>
            <p class="effect"><span class="now">{{ $t('noch kein Außenposten') }}</span><span class="arrow">➜</span><span class="up">+{{ fmt(outpostOutput(b.resource, 1)) }} {{ $t(labels[b.resource]) }}/h</span></p>
            <div class="cost"><span v-for="k in RESOURCE_KEYS" :key="k" :class="k" :style="{ opacity: live.res[k] >= outpostCost(1)[k] ? 1 : 0.45 }">{{ $t(labels[k]) }} {{ fmt(outpostCost(1)[k]) }}</span></div>
            <p v-if="opBlock(b.id)" class="lack">{{ $t(opBlock(b.id)!) }}.</p>
            <p v-if="!opBlock(b.id) && lackLine(outpostCost(1))" class="lack">{{ lackLine(outpostCost(1)) }}</p>
            <button class="opbuild" :disabled="busy || !!opBlock(b.id) || !opAffordable(1)" @click="buildOp(b.id)">{{ $t('Außenposten bauen') }}</button>
          </template>
        </li>
      </ul>
      </template>
    </template>
    <GenomeTab v-else-if="tab === 'genom'" :live="live" :now="now" :berufung="berufung" :berufung-at="berufungAt" :song="colossus.song" />
    <WerftTab v-else-if="tab === 'werft'" :live="live" :now="now" />
    <FleetList v-else-if="tab === 'flotten'" :fleets="fleets" :my-id="myId" :now="now" :live="live" :fleet-slots="fleetSlots" />
    <TradeTab v-else-if="tab === 'handel'" :live="live" :colossus="colossus" :now="now" />
    <HerdTab v-else-if="tab === 'herde'" :herd="herd" :my-id="myId" :my-name="myName" :live="live"
      :colossus="colossus" :allies="allies" :now="now" :all-colossi="allColossi" :raids="raids" />
    <ReportList v-else :reports="reports" :my-name="myName" @open="$emit('replay', $event)" />
    <p class="km-sr" role="status" aria-live="polite">{{ announce }}</p>
    </div>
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
.szbtns { display: inline-flex; gap: 4px; }
.szbtn { display: grid; place-items: center; width: 34px; height: 30px; padding: 0 !important; border-radius: 10px !important; touch-action: manipulation; }
.base.mini .titlebar { margin-bottom: 6px; }
.base.mini .rank { display: none; }
.sizehandle { position: fixed; right: 12px; bottom: calc(var(--base-space, 0px) - 22px); z-index: 8; display: flex; gap: 4px; padding: 3px; border-radius: 13px;
  background: linear-gradient(160deg, rgba(24,30,68,0.96), rgba(10,13,32,0.97)); border: 1px solid rgba(150,180,255,0.35); box-shadow: 0 6px 18px rgba(0,0,0,0.5); transition: bottom .3s cubic-bezier(.2,.8,.3,1); }
.sizehandle .szbtn { width: 38px; height: 26px; color: #dfe7ff; background: rgba(40,52,110,0.6); border: 1px solid rgba(110,135,220,0.4); cursor: pointer; }
.minirow { width: 100%; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; text-align: left; padding: 6px 8px !important; border-radius: 12px !important;
  background: rgba(10,14,34,0.55) !important; border-color: rgba(150,180,255,0.16) !important; font-size: 12px; }
.minirow .mq { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; color: #bdf4ff; position: relative; }
.minirow .mq b { font-family: var(--display); font-variant-numeric: tabular-nums; color: #fff; }
.minirow .mq.idle { color: var(--gold); }
.minirow .mq.gen { color: var(--mint); }
.minirow .mq.alarm { color: #ff8a8a; font-weight: 700; }
.miniRes { display: flex; gap: 6px; margin: 0 0 8px; padding: 5px 6px; border-radius: 12px; font-size: 11.5px;
  background: rgba(9,13,32,0.7); border: 1px solid rgba(150,180,255,0.18); }
.miniRes .mr { flex: 1; display: flex; align-items: baseline; justify-content: center; gap: 4px; white-space: nowrap; font-variant-numeric: tabular-nums; }
.miniRes .mr small { font-size: 9.5px; text-transform: uppercase; letter-spacing: 0.3px; opacity: 0.85; }
.miniRes .mr b { font-family: var(--display); font-size: 12.5px; }
.miniRes .erz small { color: #e0a878; } .miniRes .kristall small { color: #7fe3ff; } .miniRes .plasma small { color: #ff8ae0; } .miniRes .chr small { color: #9fe8ff; }
.miniRes .mr.full b { color: #ffb38a; }
.minitabs { display: grid; gap: 5px; margin-top: 7px; }
.minitabs button { position: relative; display: grid; justify-items: center; gap: 2px; padding: 7px 0 6px !important; border-radius: 12px !important; font-size: 10px; font-weight: 600; color: #dfe7ff;
  background: linear-gradient(160deg, rgba(40,52,110,0.55), rgba(14,18,44,0.7)) !important; border: 1px solid rgba(150,180,255,0.22) !important; touch-action: manipulation; }
.minitabs button:active { transform: scale(0.95); }
.minitabs button.alarm { border-color: #ff6a6a !important; color: #ffb0b0; animation: pulse 1s infinite alternate; }
.minitabs .mb { position: absolute; top: -5px; right: 2px; font-style: normal; font-size: 9px; font-weight: 700; padding: 0 4px; border-radius: 7px; color: #1a0820; background: linear-gradient(135deg, #ff8ae0, #a99bff); }
.minitabs .mb.warn { background: #ff5a5a; color: #fff; }
.minirow .mbar { display: inline-block; width: 46px; height: 4px; border-radius: 2px; background: rgba(255,255,255,0.1); overflow: hidden; }
.minirow .mbar i { display: block; height: 100%; background: linear-gradient(90deg, #7fe3ff, #a99bff); }
.titlebar > button { flex: 0 0 auto; }
.protbtn { padding: 4px 7px !important; margin-left: auto; display: grid; place-items: center; }
.protbtn.on { color: #9fe8ff !important; border-color: rgba(127,227,255,0.8) !important; box-shadow: 0 0 14px rgba(127,227,255,0.45) !important; }
.goodpill { margin-left: 6px; color: #e0d4ff; }
.safe { margin-left: 6px; color: #ffc9a8; display: inline-flex; align-items: center; gap: 3px; }
.chronit { margin-left: 8px; color: #9fe8ff; font-weight: 700; text-shadow: 0 0 8px rgba(120,220,255,0.6); }
.lvl small { opacity: 0.5; }
.blist li.heart { border: 1px solid rgba(255,215,106,0.35); background: linear-gradient(135deg, rgba(80,60,10,0.4), rgba(30,40,80,0.45)); }
.blist button.main { border-color: #ffd76a; color: #ffd76a; }
.sub { margin: 2px 0 10px; opacity: 0.8; }
.sub .reso { color: #7dffb0; }
.sub .reso .nw { white-space: nowrap; }
.sub .pl { color: #ffe39a; }
.res { display: grid; gap: 4px; margin-bottom: 10px; }
.r { display: grid; grid-template-columns: 70px 1fr auto; gap: 6px; }
.v { font-weight: 600; text-align: right; }
.v.full { color: #ffb38a; }
.v.over { color: #ff5a5a; animation: overPulse 1s infinite alternate; }
@keyframes overPulse { to { text-shadow: 0 0 10px #ff3a3a; } }
.overwarn { font-size: 11.5px; line-height: 1.4; color: #ffd2c8; background: linear-gradient(120deg, rgba(150,40,40,0.28), rgba(120,60,20,0.18)); border: 1px solid rgba(255,120,100,0.35); border-left: 3px solid #ff7a6a; border-radius: 12px; padding: 7px 10px; }
.p { opacity: 0.7; font-size: 12px; }
.cap { font-size: 12px; opacity: 0.6; }
.erz .n, span.erz { color: #e0a878; }
.kristall .n, span.kristall { color: #7fe3ff; }
.plasma .n, span.plasma { color: #ff8ae0; }
.tabs { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; margin-bottom: 10px; position: sticky; top: -12px; background: rgba(8,12,28,0.95); padding: 4px 0; z-index: 1; }
.tabs button { padding: 3px 0 4px; font-size: 9.5px; display: grid; justify-items: center; gap: 1px; position: relative; min-width: 0; white-space: nowrap; }
.tabs button i { font-style: normal; line-height: 0; display: grid; place-items: center; height: 17px; }
.tabs button.glow { border-color: rgba(125,255,176,0.6); box-shadow: 0 0 8px rgba(125,255,176,0.3); }
.tabs .badge { position: absolute; top: -4px; right: -3px; background: #3a4a8a; border-radius: 6px; padding: 0 3px; font-size: 9px; }
.tabs .badge.new { background: linear-gradient(135deg, #ff8ae0, #a99bff); color: #1a0820; font-weight: 700; padding: 0 4px; box-shadow: 0 0 8px rgba(255,138,224,0.6); }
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
/* ───── Look 2030 ───── */
.reqs { display: flex; flex-wrap: wrap; gap: 4px 8px; margin: 0 0 6px; font-size: 11px; color: #ffb38a; }
.reqs .ok { color: var(--mint); }
.lack { margin: 0 0 6px; font-size: 11.5px; color: #ffb38a; }
.bq { margin: -4px 0 10px; padding: 7px 9px; border-radius: 12px; border: 1px solid rgba(255,215,106,0.35); background: rgba(80,60,10,0.18); display: grid; gap: 4px; font-size: 12px; }
.bqh { color: var(--gold); font-weight: 600; font-size: 11.5px; }
.bqr { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.bqr small { color: var(--muted); }
.bqr button { padding: 1px 7px; border-radius: 7px; font-size: 11px; color: #ffb0b0; }
.qbtn { color: #ffe39a !important; border-color: rgba(255,215,106,0.5) !important; background: rgba(80,60,10,0.3) !important; }
.colh { margin: 14px 0 6px; font-family: var(--display); color: #c9b6ff; display: flex; justify-content: space-between; }
.colh span { font-size: 11px; color: var(--muted); font-family: var(--font); }
.colhint { font-size: 12px; color: var(--muted); margin: 0; }
.bcats { display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); gap: 4px; margin: 2px 0 10px; }
.tipafter { margin-top: 10px; }
.bcats button { position: relative; font-size: 11.5px; padding: 6px 4px !important; border-radius: 11px; background: rgba(20,26,60,0.5); white-space: nowrap; }
.bcats button.on { border-color: var(--mint); color: #fff; background: linear-gradient(160deg, rgba(125,255,176,0.22), rgba(20,26,60,0.6)); box-shadow: 0 0 14px rgba(125,255,176,0.2); }
.bcats .busyico { position: absolute; top: -5px; right: -3px; width: 16px; height: 16px; border-radius: 50%; display: grid; place-items: center; color: #06202a; background: var(--cyan); box-shadow: 0 0 8px var(--cyan); animation: busyPulse 1.6s ease-in-out infinite; }
@keyframes busyPulse { 50% { box-shadow: 0 0 14px var(--cyan); } }
.colhint.more { margin: 8px 0 4px; text-align: center; color: #c9b6ff; }
.clist { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.clist li { --acc: #c9b6ff; position: relative; border-radius: 14px; padding: 10px 11px; background: linear-gradient(160deg, rgba(60,40,120,0.4), rgba(10,14,34,0.55)); border: 1px solid rgba(201,182,255,0.3); }
.clist button { width: 100%; border-radius: 10px; padding: 7px; font-weight: 600; }
.cmods { margin-top: 8px; display: grid; gap: 6px; border-top: 1px solid rgba(201,182,255,0.18); padding-top: 7px; }
.cmhead { margin: 0; font-size: 12px; font-weight: 600; display: flex; justify-content: space-between; }
.cmhead span { color: var(--muted); font-weight: 400; }
.cmod { display: grid; grid-template-columns: 1fr auto; gap: 2px 8px; align-items: center; font-size: 12px; }
.cmod small { color: var(--muted); grid-column: 1; }
.cmcost { grid-column: 1; display: flex; flex-wrap: wrap; gap: 6px; font-size: 11px; }
.clist .cmbtn { grid-column: 2; grid-row: 1 / span 3; width: auto; min-width: 78px; padding: 6px 10px; font-size: 12px; }
.viewwrap { position: relative; }
.oplist li.op { --acc: #ffb36a; border-color: color-mix(in srgb, var(--acc) 30%, transparent); background: linear-gradient(160deg, color-mix(in srgb, var(--acc) 16%, rgba(10,14,34,0.6)), rgba(10,14,34,0.55)); }
.oplist li.op.kristall { --acc: #7fe3ff; } .oplist li.op.plasma { --acc: #ff8ae0; }
.oplist li.op .bico { color: var(--acc); background: color-mix(in srgb, var(--acc) 14%, transparent); border: 1px solid color-mix(in srgb, var(--acc) 35%, transparent); }
.oplist li.op.own { box-shadow: inset 3px 0 0 var(--acc); }
.opstock { display: grid; gap: 4px; margin: 4px 0 2px; font-size: 11.5px; color: var(--muted); }
.opstock > i { display: block; height: 5px; border-radius: 3px; background: rgba(255,255,255,0.08); overflow: hidden; }
.opstock > i > i { display: block; height: 100%; border-radius: 3px; background: linear-gradient(90deg, var(--acc), #fff); transition: width .6s cubic-bezier(.2,.8,.3,1); }
.dim { position: absolute; top: 8px; right: 8px; z-index: 2; font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 9px; background: rgba(8,12,30,0.75); border-color: rgba(170,200,255,0.45); }
.base { background: linear-gradient(160deg, rgba(20,26,60,0.72), rgba(8,11,28,0.82)); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
  border-radius: 20px; box-shadow: 0 18px 50px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.06); width: 320px; }
@media (min-width: 1600px) and (min-height: 800px) { .base { width: 370px; } }
h2 { font-family: var(--display); font-weight: 700; background: linear-gradient(90deg, #ffe7a0, #ffd76a 40%, #ffb36a); -webkit-background-clip: text; background-clip: text; color: transparent; }
.tiles { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.tiles .r { display: grid; grid-template-columns: none; gap: 1px; padding: 7px 8px 8px; border-radius: 12px; position: relative; overflow: hidden;
  background: linear-gradient(160deg, rgba(30,38,80,0.55), rgba(10,14,34,0.6)); border: 1px solid rgba(150,180,255,0.14); }
.tiles .r::before { content: ''; position: absolute; inset: 0 0 auto 0; height: 2px; background: var(--rc); opacity: 0.8; }
.tiles .r.erz { --rc: linear-gradient(90deg, #ffb36a, #e0a878); }
.tiles .r.kristall { --rc: linear-gradient(90deg, #7fe3ff, #9fb4ff); }
.tiles .r.plasma { --rc: linear-gradient(90deg, #ff8ae0, #c9b6ff); }
.tiles .n { font-size: 10.5px; letter-spacing: 0.4px; text-transform: uppercase; opacity: 0.85; }
.tiles .v { text-align: left; font-family: var(--display); font-size: 15px; font-variant-numeric: tabular-nums; }
.tiles .p { font-size: 10.5px; color: var(--mint); opacity: 0.85; }
.fill { display: block; height: 3px; border-radius: 2px; background: rgba(255,255,255,0.08); margin-top: 4px; overflow: hidden; }
.fill i { display: block; height: 100%; border-radius: 2px; background: var(--rc); transition: width .6s cubic-bezier(.2,.8,.3,1); }
.cap { margin-top: 2px; display: flex; flex-wrap: wrap; align-items: center; gap: 2px; }
.tabs { background: rgb(9,13,32); border-radius: 12px; padding: 4px; }
/* Erst beim Festkleben deckt die Leiste den Text darüber und darunter ab – sonst verdeckt sie die Lagerzeile */
.tabs.stuck { box-shadow: 0 10px 14px -6px rgb(9,13,32), 0 -14px 0 2px rgb(9,13,32); }
@media (max-width: 760px), (max-height: 520px) { .tabs { top: -10px; } }
/* Abdeckung über der klebenden Tableiste: gescrollter Text scheint sonst oberhalb durch */
.tabs.stuck::before { content: ''; position: absolute; left: -14px; right: -14px; top: -16px; height: 16px; background: rgba(9,12,30,0.97); pointer-events: none; }
.tabs button { border-radius: 10px; border-color: transparent; background: transparent; }
.tabs button:not(.on):hover { background: rgba(120,150,255,0.12); }
.tabs button.on { border-color: rgba(255,215,106,0.55); }
.queue { border-radius: 14px; padding: 9px 11px; background: linear-gradient(135deg, rgba(127,227,255,0.14), rgba(169,155,255,0.1)); border: 1px solid rgba(127,227,255,0.45); box-shadow: 0 0 22px rgba(127,227,255,0.12); }
.queue strong { color: #bdf4ff; font-family: var(--display); }
.queue.q2 { margin-top: -4px; border-color: rgba(255,155,230,0.45); }
.queue .slot { font-size: 10px; letter-spacing: 0.5px; text-transform: uppercase; color: #ffb8ee; margin-right: 4px; }
.slot2 { display: flex; align-items: center; gap: 8px; font-size: 11.5px; color: #bdf4ff; margin: -4px 0 10px; padding: 6px 8px; border-radius: 12px; border: 1px dashed rgba(127,227,255,0.35); }
.slot2 span { flex: 1; }
.slot2 .ext { white-space: nowrap; border-radius: 9px; padding: 5px 8px; font-size: 11.5px; color: #bdf4ff; border-color: rgba(127,227,255,0.55); }
.pfill { background: linear-gradient(90deg, #7fe3ff, #a99bff 60%, #ff9be6); box-shadow: 0 0 10px rgba(127,227,255,0.7); }
.blist li { border-radius: 14px; padding: 10px 11px 11px 13px; background: linear-gradient(160deg, rgba(28,36,78,0.55), rgba(10,14,34,0.55)); border: 1px solid rgba(150,180,255,0.12);
  transition: border-color .3s cubic-bezier(.2,.8,.3,1), box-shadow .3s, transform .3s cubic-bezier(.2,.8,.3,1); }
.blist li::before { content: ''; position: absolute; left: 0; top: 12px; bottom: 12px; width: 3px; border-radius: 0 3px 3px 0; background: var(--acc); box-shadow: 0 0 10px var(--acc); opacity: 0.85; }
.blist li.empty::before { opacity: 0.3; box-shadow: none; }
/* Bild des Gebäudes (Stufe wie gebaut, nicht gebaut: blass) rechts oben, der Text fließt daneben */
.blist .bimg { float: right; width: 76px; height: 76px; margin: -4px -4px 2px 8px; object-fit: contain; pointer-events: none;
  filter: drop-shadow(0 6px 14px rgba(0,0,0,0.55)) drop-shadow(0 0 10px color-mix(in srgb, var(--acc) 28%, transparent)); transition: transform .35s cubic-bezier(.2,.8,.3,1); }
.blist li:hover .bimg { transform: translateY(-2px) scale(1.04); }
.blist li.empty .bimg { opacity: 0.42; filter: grayscale(0.7) drop-shadow(0 6px 14px rgba(0,0,0,0.5)); }
.blist li.heart .bimg { width: 92px; height: 92px; }
.blist .effect, .blist .cost, .blist .reqs { clear: none; }
@media (max-width: 760px) { .blist .bimg { width: 62px; height: 62px; } .blist li.heart .bimg { width: 74px; height: 74px; } }
.blist li:hover { border-color: color-mix(in srgb, var(--acc) 45%, transparent); }
.blist li.heart { background: linear-gradient(135deg, rgba(90,70,20,0.42), rgba(28,36,78,0.5)); border-color: rgba(255,215,106,0.35); }
.blist li.active { border-color: rgba(127,227,255,0.6); background: linear-gradient(135deg, rgba(127,227,255,0.1), rgba(28,36,78,0.5) 60%); }
.blist li.picked { border-color: var(--acc); box-shadow: 0 0 0 2px color-mix(in srgb, var(--acc) 35%, transparent), 0 0 26px color-mix(in srgb, var(--acc) 35%, transparent); transform: translateX(3px); }
.bname { display: inline-flex; align-items: center; gap: 7px; font-family: var(--display); font-weight: 600; font-size: 13.5px; }
.bico { display: grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; color: var(--acc);
  background: color-mix(in srgb, var(--acc) 14%, transparent); border: 1px solid color-mix(in srgb, var(--acc) 35%, transparent); }
.lvl { font-variant-numeric: tabular-nums; font-size: 12px; }
.effect .up { border-radius: 6px; padding: 1px 6px; }
.blist button { border-radius: 10px; padding: 7px; font-weight: 600; }
.blist li:not(.empty) button:not(:disabled):not(.main), .blist li.empty button:not(:disabled) { background: linear-gradient(100deg, rgba(127,227,255,0.22), rgba(169,155,255,0.22) 55%, rgba(255,155,230,0.2)); border-color: rgba(170,200,255,0.55); }
.blist button.main:not(:disabled) { background: linear-gradient(100deg, #ffd76a, #ffb36a); color: #1a1204; border-color: transparent; box-shadow: 0 6px 20px rgba(255,190,90,0.3); }
@media (max-width: 760px) { .tiles .v { font-size: 14px; } }@media (max-width: 760px) {
  .base { top: auto; left: 6px; right: 6px; width: auto; height: 46vh; bottom: 6px; transition: height .3s; padding: 10px; }
  .base.compact { height: auto; max-height: 40vh; }
  /* Groß gezogen: deckt alles bis zur oberen Leiste ab (Rohstoffleiste, Missionen, Ticker, Ansichtswahl) */
  .base.tall { height: calc(100vh - 64px - var(--bar2, 0px)); height: calc(100dvh - 64px - var(--bar2, 0px)); z-index: 7; box-shadow: 0 -20px 60px rgba(0,0,0,0.6); background: linear-gradient(160deg, rgba(16,21,50,0.97), rgba(7,10,26,0.98)); }
  /* Kompakte Karten: Beschreibungen zweizeilig, weniger Innenabstand */
  .blist li { padding: 9px 10px; }
.blist .desc { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 12px; margin: 2px 0 4px; }
  .bcats { grid-template-columns: repeat(4, 1fr); }
  .bcats button { font-size: 11px; padding: 6px 2px !important; }
}
/* Feste Kartengrößen: nichts springt, wenn Zeiten oder Bedingungen wechseln */
.blist li { display: flex; flex-direction: column; min-height: 196px; min-width: 0; }
.blist li > button { margin-top: auto; }
.blist .effect { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.blist .desc { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.4; height: 2.8em; }
.base.compact { bottom: auto; overflow: hidden; }
@media (max-width: 760px) { .base { padding-top: 24px; } .base.compact { bottom: 6px; padding: 22px 10px 8px; } .base.compact h2 { font-size: 15px; } }
@media (max-height: 520px) {
  .base { top: 46px; bottom: 6px; left: 6px; right: auto; width: 46vw; height: auto; padding: 10px; }
  .base.compact { height: auto; }
}
/* Handy: eine Spalte, Karten nur so hoch wie ihr Inhalt */
@media (max-width: 760px) { .blist li { min-height: 0; } .blist li > button { margin-top: 8px; } .blist .desc { height: auto; } }
.cost .marken { color: #9fe6ff; font-weight: 600; }
/* Tipp „als Nächstes“ und leerer Bauplatz */
.nexthint { display: flex; align-items: center; gap: 9px; width: 100%; text-align: left; margin: 0 0 10px; padding: 8px 10px !important; border-radius: 13px !important; font-size: 12.5px; color: #e9fff3;
  background: linear-gradient(120deg, rgba(125,255,176,0.16), rgba(127,227,255,0.1)) !important; border: 1px solid rgba(125,255,176,0.45) !important; animation: nhIn .5s cubic-bezier(.2,.8,.3,1) backwards; }
.nexthint svg { flex: none; color: var(--mint); }
.nexthint small { display: block; margin-top: 1px; font-size: 11px; color: var(--muted); }
@keyframes nhIn { from { opacity: 0; transform: translateY(-6px); } }
.colhint.idle { margin: 0 0 10px; padding: 7px 10px; border-radius: 12px; border: 1px dashed rgba(127,227,255,0.3); }
/* Ausbau fertig: grünes Aufleuchten der Karte */
.blist li.done { animation: doneGlow 1.8s ease-out; }
@keyframes doneGlow { 0% { box-shadow: 0 0 0 0 rgba(125,255,176,0.85); border-color: var(--mint); } 100% { box-shadow: 0 0 0 18px rgba(125,255,176,0); } }
.queue .slot { white-space: nowrap; }
.colslot { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; }
.crel { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 8px; }
.crel .colhint { flex: 1 1 100%; margin: 0; }
.colslot button, .crel button { padding: 5px 11px; min-height: 32px; font-size: 12px; border-radius: 10px; }
.colslot button.ghost, .crel button.ghost { background: rgba(127,227,255,0.08); border: 1px solid rgba(127,227,255,0.3); color: var(--cyan, #7fe3ff); }
.crel button.danger { background: rgba(255,107,129,0.14); border: 1px solid rgba(255,107,129,0.45); color: #ffb3bf; }
.crel button.ghost.danger { background: transparent; border-color: rgba(255,107,129,0.3); color: #ff9fae; }
/* v0.104 r1: Uhrzeit, Kostenvergleich, Lager-Hinweis, Zusammenfassungen */
.queue .fin { display: block; clear: both; font-size: 11px; color: var(--muted); margin-top: 1px; }
.nexttag { position: absolute; top: -7px; left: 12px; z-index: 1; display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 600; color: #06241a; background: linear-gradient(100deg, #7dffb0, #7fe3ff); box-shadow: 0 0 10px rgba(125,255,176,0.35); }
.cost .cs.short { color: #ffb38a; }
.cost .miss { font-style: normal; font-size: 10.5px; opacity: 0.9; }
.growth { margin: -2px 0 6px; font-size: 11px; color: var(--muted); }
.blist button.tolager { display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin: 0 0 6px; font-size: 12px; color: #bdf4ff; background: rgba(127,227,255,0.1) !important; border: 1px dashed rgba(127,227,255,0.5) !important; }
.blist li > button.tolager { margin-top: 0; }
.bsort.bonly { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; font-size: 12px; color: var(--muted); min-height: 32px; }
.bsort.bonly input { width: 18px; height: 18px; accent-color: #7dffb0; }
.colsum { color: #d9ccff; margin-bottom: 4px; }
.lack.cmlack { grid-column: 1 / -1; margin: 2px 0 0; }
.clist .lack { margin: 0 0 6px; }
@media (pointer: coarse) {
  .bqr button { min-width: 40px; min-height: 40px; }
  .bcats button { min-height: 40px; }
  .slot2 .ext, .qbtn { min-height: 40px; }
  .prodtoggle, .alljobs button { min-height: 40px; }
  .blist li > button, .clist button { min-height: 40px; }
  .bsort select { min-height: 40px; }
  .bsort.bonly { min-height: 40px; }
}
/* Handy: Wirkungszeile darf umbrechen statt abzuschneiden */
@media (max-width: 760px), (max-height: 520px) { .blist .effect { white-space: normal; overflow: visible; text-overflow: clip; } }
</style>
<style>
/* Größen-Griff (per Teleport im body) unter dem geöffneten Hauptmenü ausblenden */
body:has(.tbmore.open) .sizehandle { display: none; }
body.km-tall .viewswitch, body.km-tall .hudres, body.km-tall .mt, body.km-tall .ticker, body.km-tall .cityview .cam, body.km-tall .cityview .card, body.km-tall .mapctl { visibility: hidden; }
</style>
