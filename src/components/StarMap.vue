<script setup lang="ts">
import { outpostPos, outpostId, type OutpostPublic } from '../shared/outposts'
import { drawShip, drawTrail } from '../sprites2d'
import { SHIP_KEYS as SHIP_ORDER, countUnits, type ShipKey } from '../shared/units'
import { onMounted, onBeforeUnmount, ref, computed, watch, defineAsyncComponent } from 'vue'
import type { MapFrame } from './Map3D.vue'
import { webglOk, notify3dFailed } from '../webgl'
import { makeGate, saver, idleMs } from '../powerSaver'
import { needsRedraw } from '../p1power'
import { logFrame } from '../p1log'
import { perfLevel, lessMotion } from '../prefs'
const gate = makeGate(Infinity, false)
import { gameNow } from '../clock'
import { GATE_SERAPH, SYSTEM_INNER, SYSTEM_RADIUS, zoneOfRadius, type Zone,
  generateSystem, planetPos, colossusPos, intercept, rng, dist, HOUR, WORLD_SEED,
  type Colossus, type Vec, type Planet,
} from '../shared/world'
import { fleetPos } from '../shared/missions'
import { cometAt, cometPos, COMET_POOL } from '../shared/fields'
import type { MapField } from './HarvestPanel.vue'
import { RESONANCE_RANGE } from '../shared/herds'
import { SERAPH_BOSS_COLOSSI, isBossId, bossHealth, isBossAlive, type BossState, type BossId } from '../shared/boss'
import { stormAt, nextStorm, STORM_INNER, STORM_OUTER, STORM_WIDTH } from '../shared/storm'
import { fmtDur, fmtClock } from '../format'
import { t as tl, intlLocale } from '../i18n'
import { eventAt, nextEvent } from '../shared/events'
import { SWARM_COLOSSUS, SWARM_ID } from '../shared/swarm'
import { PLANET_RANGE, traitOf } from '../shared/planets'
import { isShielded, isCloaked, isNewbie } from '../shared/protection'
import { songActive, SONGS } from '../shared/song'
import { winterShown, fireworksShown } from '../winterView'
import { createFireworks } from '../fireworks'
import { NEWYEAR, newYearStart } from '../shared/newyear'
import { toast } from '../toast'
import { wildLevel } from '../shared/colonies'
import { kolossTier } from '../shared/economy'
import { WILD_IDS, wildVisible, wildUnlocked, wildAbove, wildNextLevel, wildRingOf, wildEff, WILD_TANK_H } from '../shared/wild'
import { eliteToday } from '../shared/elite'
import { dayOf } from '../shared/daily'
import { Crosshair, Telescope, CloudLightning, Target, Anchor, Compass, Search, ZoomIn, ZoomOut, Info } from 'lucide-vue-next'
import { PARK_RADIUS } from '../shared/parking'
import { WEEKLY_ID, weeklyColossusW } from '../shared/weekly'
import { weekIndex } from '../shared/sternenruf'
import type { Fleet } from '../shared/types'
import { favTargets, recentTargets, isFav, toggleFav, pushRecent, focusRequest } from '../targetMemory'

const props = defineProps<{
  players: Colossus[]; myId: string; fleets?: Fleet[]; myHerdId?: string | null; boss?: BossState | null; panelOpen?: boolean
  /** Karte verdeckt (z. B. Vorrh-12 offen): nicht zeichnen, spart Akku. */
  paused?: boolean
  /** k2: gemeinsames Herdenziel (Koloss-ID) aus dem Herdendokument. */
  herdTarget?: { id: string; label: string } | null
  /** Andere Hauptansicht aktiv (Stadt/Galaxie): Karte nicht zeichnen */
  offmap?: boolean
  /** Trümmerfelder (aus Firestore). */
  fields?: MapField[]
  tamed?: Record<string, { tamedBy: string; tamedName: string }>
  bosses?: Partial<Record<BossId, BossState>>
  /** Eigene Außenposten (fester Platz auf dem Gürtel). */
  outposts?: { belt: string; level: number; stock?: number }[]
  /** Alle Außenposten (öffentlich): eigene, Herde und fremde. */
  pubOutposts?: OutpostPublic[]
  /** Höchste besiegte Wal-Stufe (steuert, welche Wale sichtbar und angreifbar sind) und wann welcher Wal zuletzt überfallen wurde. */
  wildMax?: number
  /** Riss am eigenen Wal zeigen (Tauchgänge) */
  rift?: boolean
  /** Wochenwal: übrige Kämpfe heute (null = noch nicht freigeschaltet). */
  weeklyLeft?: number | null
  wildRaid?: Record<string, number>
}>()
const emit = defineEmits<{ select: [c: Colossus | null]; gate: []; rift: [] }>()
const isAlly = (c: Colossus) => !!props.myHerdId && c.herdId === props.myHerdId && c.id !== props.myId

const sys = generateSystem(WORLD_SEED)
/** Piratenschwarm aktiv? (wird im Zeichenlauf nachgeführt) */
const swarmActive = ref(false)
// ───── Wal-Kette und Jagd-Filter ─────
const wildIds = new Set(sys.colossi.map((c) => c.id))
type Hunt = 'auto' | 'all' | number
const loadHunt = (): Hunt => { const v = localStorage.getItem('km-hunt'); if (!v || v === 'auto') return 'auto'; if (v === 'all') return 'all'; const n = Number(v); return n >= 1 && n <= 20 ? n : 'auto' }
const hunt = ref<Hunt>(loadHunt())
const huntOpen = ref(false)
// Kartenfilter: nur eigene, nur Herde oder nur wilde Kolosse hervorheben, der Rest wird blass
type MapFilter = 'all' | 'mine' | 'herd' | 'player' | 'wild' | 'boss'
const FILTERS: MapFilter[] = ['all', 'mine', 'herd', 'player', 'wild', 'boss']
const mapFilter = ref<MapFilter>((() => { const v = localStorage.getItem('km-mapfilter') as MapFilter | null; return v && FILTERS.includes(v) ? v : 'all' })())
function setMapFilter(f: MapFilter) { mapFilter.value = f; localStorage.setItem('km-mapfilter', f) }
const filterName = (f: MapFilter) => f === 'all' ? tl('Alle') : f === 'mine' ? tl('Meine') : f === 'herd' ? tl('Herde') : f === 'player' ? tl('Spieler') : f === 'boss' ? tl('Uralte') : tl('Wilde')
/** Passt der Koloss zum Filter? Eigene Herde und Wale gelten als Bosse nicht als wild. */
function filterHit(c: Colossus): boolean {
  const f = mapFilter.value
  if (f === 'all') return true
  if (f === 'mine') return c.id === props.myId
  if (f === 'herd') return c.id === props.myId || isAlly(c)
  if (f === 'player') return !!c.owner
  if (f === 'boss') return isBossId(c.id) || c.id === SWARM_ID
  return !c.owner && !isBossId(c.id) && c.id !== SWARM_ID && c.id !== WEEKLY_ID && !props.tamed?.[c.id]
}
let filterDim = false
// Suche: Name eintippen, die Karte springt zum Treffer
const searchText = ref('')
const searchMiss = ref(false)
function setHunt(h: Hunt) { hunt.value = h; localStorage.setItem('km-hunt', String(h)); huntOpen.value = false }
// Ringe: Wer die Stufe 20 besiegt hat, sieht alle Wale eine Stufenfolge höher (21 bis 40, dann 41 bis 60 …)
const ring = computed(() => wildRingOf(props.wildMax ?? 0))
// Elite-Wale des Tages (Stern über dem Wal)
const eliteDay = ref(dayOf(Date.now()))
const eliteTimer = setInterval(() => { eliteDay.value = dayOf(Date.now()) }, 60_000)
onBeforeUnmount(() => clearInterval(eliteTimer))
const eliteMap = computed(() => eliteToday(eliteDay.value, WILD_IDS))
const wLevelOf = (c: Colossus) => wildEff(wildLevel(c), ring.value)
/** Höchste Stufe in Seraph-7: höhere Siege (Vorrh-12) zählen für diese Karte nicht, sonst wäre sie leer. */
const seraphTopBase = Math.max(...sys.colossi.map((c) => wildLevel(c)))
const seraphTop = computed(() => wildEff(seraphTopBase, ring.value))
const seraphMax = computed(() => props.wildMax == null ? null : Math.min(props.wildMax, seraphTop.value))
/** Wal, den der Spieler noch nicht angreifen darf (nur als gedimmtes Ziel sichtbar). */
const isLockedWild = (c: Colossus) => seraphMax.value != null && wildIds.has(c.id) && !props.tamed?.[c.id] && !wildUnlocked(wLevelOf(c), seraphMax.value)
const huntShows = (c: Colossus) => {
  if (seraphMax.value == null || props.tamed?.[c.id]) return true
  const lv = wLevelOf(c), m = seraphMax.value
  if (!wildVisible(lv, m)) return false
  if (hunt.value === 'all') return true
  if (typeof hunt.value === 'number') return lv === hunt.value
  return lv >= Math.max(1, m - 1)
}
/** Stufen, die es im System gibt und die schon angreifbar sind. */
const huntLevels = computed(() => [...new Set(sys.colossi.map(wLevelOf))].filter((l) => seraphMax.value != null && (l <= seraphMax.value || l === wildAbove(seraphMax.value))).sort((a, b) => a - b))
const huntLabel = computed(() => hunt.value === 'auto' ? 'Automatisch' : hunt.value === 'all' ? 'Alle freigeschalteten' : `Stufe ${hunt.value}`)
// Wochenwal: wechselt jeden Montag (nur bei Wochenwechsel neu erzeugen)
const wkIdx = computed(() => weekIndex(simNow.value))
const weeklyCol = computed(() => weeklyColossusW(wkIdx.value))
const allColossi = computed(() => [...sys.colossi.filter(huntShows), ...SERAPH_BOSS_COLOSSI, weeklyCol.value, ...(swarmActive.value ? [SWARM_COLOSSUS] : []), ...props.players])
/** Schneller Zugriff pro Bild: Flotten suchen ihren Heimat-Koloss nicht mehr linear. */
const colossiById = computed(() => { const m = new Map<string, Colossus>(); for (const c of allColossi.value) m.set(c.id, c); return m })
const bossOf = (id: string) => props.bosses?.[id as BossId] ?? (id === 'urkoloss' ? props.boss : null) ?? null
const meRef = computed(() => props.players.find((c) => c.id === props.myId) ?? sys.colossi[0])
// Bildschirmleser: Liste der nächsten Ziele als versteckter Text (alle 8 s geprüft, nur bei Änderung neu gesprochen)
const nearText = ref('')
function updateNear() {
  if (props.paused || props.offmap) return
  const me = colossusPos(meRef.value, simNow.value)
  const list = allColossi.value.filter((c) => c.id !== meRef.value.id)
    .map((c) => ({ c, d: Math.round(dist(me, colossusPos(c, simNow.value)) / 10) * 10 }))
    .sort((a, b) => a.d - b.d).slice(0, 5)
  const txt = list.length ? tl('Ziele in der Nähe') + ': ' + list.map((x) => `${x.c.name}, ${x.d}`).join('; ') : ''
  if (txt !== nearText.value) nearText.value = txt
}
const nearTimer = setInterval(updateNear, 8000)
onBeforeUnmount(() => clearInterval(nearTimer))

const canvas = ref<HTMLCanvasElement | null>(null)
const selected = ref<Colossus | null>(null)
// Handy hochkant: das Ziel-Fenster füllt den Bereich bis zur oberen Leiste (wie das große Bau-Fenster). Alles darunter wird ausgeblendet.
const phoneMq = typeof matchMedia !== 'undefined' ? matchMedia('(max-width: 760px)') : null
watch(() => !!selected.value && !!phoneMq?.matches, (on) => document.body.classList.toggle('km-sheet', on), { immediate: true })
onBeforeUnmount(() => document.body.classList.remove('km-sheet'))
// Felder: Trümmer aus Kämpfen und der gerade durchziehende Komet
const selField = ref<MapField | null>(null)
const selOutpost = ref<OutpostPublic | null>(null)
// Flotte angetippt (immer der aktuelle Stand aus props.fleets)
const selFleetId = ref<string | null>(null)
const selFleet = computed(() => (selFleetId.value ? (props.fleets ?? []).find((f) => f.id === selFleetId.value) ?? null : null))
const mapFields = computed<MapField[]>(() => {
  const list = [...(props.fields ?? [])].filter((f) => f.until > simNow.value)
  const c = cometAt(simNow.value)
  if (c) {
    const stored = list.find((f) => f.id === c.id)
    const pos = cometPos(c, simNow.value)
    if (stored) stored.pos = pos
    else list.push({ id: c.id, kind: 'comet', name: c.name, pos, res: { ...COMET_POOL.res }, splitter: COMET_POOL.splitter, until: c.until })
  }
  return list
})
watch(selected, (s) => { if (s) { selField.value = null; selOutpost.value = null; selFleetId.value = null } })
// 3D-Ebene unter der Karte (abschaltbar)
const Map3D = defineAsyncComponent(() => import('./Map3D.vue'))
const map3dOn = ref(localStorage.getItem('km-3dmap') !== '0' && webglOk() && !saver.value)
const map3d = ref<{ render: (f: MapFrame) => void } | null>(null)
watch(saver, (v) => { if (v) map3dOn.value = false })
let threeOn = false
let frameBodies: MapFrame['bodies'] = []
let framePlanets: MapFrame['planets'] = []
function toggleMap3d() {
  if (!map3dOn.value && !webglOk()) { notify3dFailed(); return }
  map3dOn.value = !map3dOn.value; localStorage.setItem('km-3dmap', map3dOn.value ? '1' : '0')
}
const selPlanet = ref<Planet | null>(null)
// Sonne und Asteroidengürtel antippen: kurze Erklärung, was sie bewirken
const selInfo = ref<{ title: string; lines: string[] } | null>(null)
const RES_NAME = { erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma' } as const
function infoAt(wp: Vec): { title: string; lines: string[] } | null {
  const r = Math.hypot(wp.x, wp.y)
  if (r < 70) return { title: tl('☀ Sonne Seraph'), lines: [tl('Alle Kolosse ziehen auf ihren Bahnen um die Sonne.'), tl('Aus ihr brechen die Sonnenstürme: Im Sturmkeil sinken Erz und Kristall, dafür gibt es viel mehr Plasma.')] }
  const b = sys.belts.find((x) => r >= x.inner - 12 && r <= x.outer + 12)
  if (b) return { title: `🪨 ${tl(b.name)}`, lines: [tl(`Solange dein Koloss durch diesen Gürtel zieht, liefern deine ${RES_NAME[b.resource]}-Gebäude dreimal so viel.`), tl(`Ab Kolossherz 6 kannst du hier einen Außenposten bauen. Er sammelt ${RES_NAME[b.resource]} und erhöht den Gürtelbonus auf das Vierfache.`), ...(b.inner >= SYSTEM_INNER ? [tl('Dieser Gürtel liegt im Außenreich: Einen Außenposten baut nur ein Koloss, dessen Bahn durch den Gürtel führt.')] : [])] }
  return null
}
// Parken: Punkt im freien All w?hlen, an dem eine Flotte wartet
const parkMode = ref(false)
const parkSpot = ref<Vec | null>(null)
function toggleParkMode() { parkMode.value = !parkMode.value; if (parkMode.value) { selected.value = null; selField.value = null; selOutpost.value = null; selFleetId.value = null; selPlanet.value = null; parkSpot.value = null } }
const planetNear = computed(() => selPlanet.value ? Math.round(dist(colossusPos(meRef.value, simNow.value), planetPos(selPlanet.value, simNow.value))) : 0)
const timeScale = ref(1)            // 1 = Echtzeit; höhere Werte sind nur eine Vorschau
const fleetSpeed = 220               // Einheiten pro Stunde
// Spielzeit = Serverzeit + optionaler Vorschau-Versatz (nur Anzeige)
let previewOffset = 0
let simTime = gameNow()
const previewMs = ref(0)
const simNow = ref(simTime)
let lastFrame = performance.now()
let raf = 0
let focused = false

// Kamera
const cam = { x: 0, y: 0, zoom: 0.55 }
let drag: { x: number; y: number; moved: boolean } | null = null
let pinch: { d: number; zoom: number; mx: number; my: number } | null = null
const pointers = new Map<number, { x: number; y: number }>()

// Hintergrundsterne (fest, deterministisch)
const starRand = rng(42)
const STAR_COLORS = ['#ffffff', '#cfe0ff', '#bcd4ff', '#ffe9c4', '#ffd2e8', '#c4fff0']
const NEBULAE = [
  { x: 600, y: -400, r: 900, c: 'rgba(110,60,220,0.30)', ph: 0 },
  { x: -700, y: 300, r: 800, c: 'rgba(30,110,220,0.26)', ph: 2 },
  { x: 200, y: 700, r: 700, c: 'rgba(220,60,160,0.16)', ph: 4 },
  { x: -200, y: -800, r: 600, c: 'rgba(40,200,200,0.12)', ph: 1 },
]
const stars = Array.from({ length: 900 }, () => ({
  col: STAR_COLORS[Math.floor(starRand() * STAR_COLORS.length)],
  x: (starRand() - 0.5) * 4000, y: (starRand() - 0.5) * 4000,
  s: starRand() * 1.6 + 0.2, d: starRand() * 0.6 + 0.2, tw: starRand() * 6,
}))

// Milchstraßenband: einmal auf eine Leinwand gemalt, danach nur noch verschoben
let milky: HTMLCanvasElement | null = null
function milkyWay() {
  if (milky) return milky
  const S = 1024, c = document.createElement('canvas'); c.width = S; c.height = S
  const g = c.getContext('2d')!, rr = rng(99)
  g.translate(S / 2, S / 2); g.rotate(-0.5)
  for (let i = 0; i < 26; i++) {
    const x = (rr() - 0.5) * S * 1.3, y = (rr() - 0.5) * 140, rad = 80 + rr() * 160
    const gr = g.createRadialGradient(x, y, 0, x, y, rad)
    const col = rr() < 0.5 ? '150,120,255' : rr() < 0.5 ? '90,170,255' : '255,140,210'
    gr.addColorStop(0, `rgba(${col},0.07)`); gr.addColorStop(1, `rgba(${col},0)`)
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill()
  }
  for (let i = 0; i < 2600; i++) {
    const x = (rr() - 0.5) * S * 1.4, y = (rr() + rr() + rr() - 1.5) * 90
    g.fillStyle = `rgba(225,232,255,${0.15 + rr() * 0.5})`; g.fillRect(x, y, rr() < 0.92 ? 1 : 1.6, rr() < 0.92 ? 1 : 1.6)
  }
  // dunkle Staubfäden
  g.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 14; i++) { const x = (rr() - 0.5) * S * 1.2, y = (rr() - 0.5) * 50, rad = 30 + rr() * 60; const gr = g.createRadialGradient(x, y, 0, x, y, rad); gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill() }
  milky = c
  return c
}
let meteor: { x: number; y: number; vx: number; vy: number; t0: number } | null = null
let nextMeteor = 0
const fireworks = createFireworks()
const dust = Array.from({ length: 40 }, () => ({ x: starRand(), y: starRand(), s: 0.6 + starRand() * 1.4, v: 0.3 + starRand() * 0.7 }))

// Asteroiden in Gürteln
const asteroidRand = rng(7)
const asteroids = sys.belts.flatMap((b) =>
  Array.from({ length: b.inner >= SYSTEM_INNER ? 420 : 260 }, () => ({
    belt: b,
    r: b.inner + asteroidRand() * (b.outer - b.inner),
    a: asteroidRand() * Math.PI * 2,
    s: asteroidRand() * 1.8 + 0.4,
  })),
)
const beltColor = { erz: '#b98b62', kristall: '#7fe3ff', plasma: '#ff6ad5' }

// Abfangkurs nur 4× pro Sekunde neu berechnen
const interceptTick = ref(0)
const interceptInfo = computed(() => {
  void interceptTick.value
  const me = meRef.value
  if (!selected.value || selected.value.id === me.id) return null
  const from = colossusPos(me, simTime)
  const hit = intercept(from, simTime, fleetSpeed, selected.value)
  return hit ? { ...hit, from, etaH: (hit.time - simTime) / HOUR } : null
})

/** 3D-Karte: Blick schräg von oben (Neigung in Bogenmaß). Die Ebene wird dabei senkrecht gestaucht. */
const TILT = 0.8
/** Stauchung der y-Achse: 1 in 2D, cos(Neigung) in 3D. */
const tk = () => (map3dOn.value ? Math.cos(TILT) : 1)
function toScreen(p: Vec, w: number, h: number): Vec {
  return { x: (p.x - cam.x) * cam.zoom + w / 2, y: (p.y - cam.y) * cam.zoom * tk() + h / 2 }
}
function toWorld(sx: number, sy: number, w: number, h: number): Vec {
  return { x: (sx - w / 2) / cam.zoom + cam.x, y: (sy - h / 2) / (cam.zoom * tk()) + cam.y }
}

/** Beschriftungen der Karte: wichtigere zuerst, überlappende werden weggelassen (kein Textsalat beim Scrollen). */
type MapLabel = { x: number; y: number; w: number; h: number; draw: () => void }
const pendingLabels: { pri: number; make: () => MapLabel }[] = []
function queueLabel(pri: number, make: () => MapLabel) { pendingLabels.push({ pri, make }) }
function flushLabels() {
  pendingLabels.sort((a, b) => b.pri - a.pri)
  const placed: MapLabel[] = []
  for (const p of pendingLabels) {
    const l = p.make()
    if (p.pri < 90 && placed.some((q) => l.x < q.x + q.w + 4 && q.x < l.x + l.w + 4 && l.y < q.y + q.h + 2 && q.y < l.y + l.h + 2)) continue
    l.draw(); placed.push(l)
  }
  pendingLabels.length = 0
}
/** Nächster Wal der Zielstufe (bei „Automatisch“ die nächste freizuschaltende Stufe, sonst die gewählte). */
function huntTarget(): Colossus | null {
  if (seraphMax.value == null) return null
  let lv = typeof hunt.value === 'number' ? hunt.value : wildNextLevel(seraphMax.value)
  const me = colossusPos(meRef.value, simTime)
  for (; lv >= 1; lv--) {
    let best: Colossus | null = null, bd = Infinity
    for (const c of sys.colossi) {
      if (wLevelOf(c) !== lv || props.tamed?.[c.id] || !huntShows(c)) continue
      const p = colossusPos(c, simTime), d = Math.hypot(p.x - me.x, p.y - me.y)
      if (d < bd) { bd = d; best = c }
    }
    if (best || typeof hunt.value === 'number') return best
  }
  return null
}
/** Jagdziel dieses Bilds (sein normaler Name entfällt, der Kompass beschriftet ihn). */
let huntIdNow: string | null = null
/** Jagdkompass: gestrichelte Linie, Pfeil und Ring zum nächsten Ziel. */
function drawHuntCompass(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const t = huntTarget()
  if (!t || t.id === props.myId) return
  const a = toScreen(colossusPos(meRef.value, simTime), w, h), b = toScreen(colossusPos(t, simTime), w, h)
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 500), dist = Math.hypot(b.x - a.x, b.y - a.y)
  if (dist < 8) return
  ctx.save()
  ctx.strokeStyle = `rgba(150,255,190,${0.25 + 0.2 * pulse})`; ctx.lineWidth = 1.2; ctx.setLineDash([3, 8])
  ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([])
  const ang = Math.atan2(b.y - a.y, b.x - a.x), d = Math.min(64, dist * 0.45)
  ctx.translate(a.x + Math.cos(ang) * d, a.y + Math.sin(ang) * d); ctx.rotate(ang)
  ctx.fillStyle = `rgba(150,255,190,${0.65 + 0.3 * pulse})`; ctx.shadowColor = '#8dffc0'; ctx.shadowBlur = 8
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-5, -6); ctx.lineTo(-2, 0); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill()
  ctx.restore()
  ctx.save(); ctx.strokeStyle = 'rgba(150,255,190,0.85)'; ctx.lineWidth = 2; ctx.shadowColor = '#8dffc0'; ctx.shadowBlur = 10
  ctx.beginPath(); ctx.arc(b.x, b.y, 24 + 4 * pulse, 0, Math.PI * 2); ctx.stroke()
  ctx.shadowBlur = 0; ctx.font = '600 10.5px Inter, system-ui'; ctx.textAlign = 'center'
  const jl = tl(`🎯 Jagdziel · ${t.name} · Stufe ${wLevelOf(t)}`), jw = ctx.measureText(jl).width + 16, jy = b.y - 34
  ctx.fillStyle = 'rgba(6,24,18,0.72)'; ctx.strokeStyle = 'rgba(141,255,192,0.55)'; ctx.lineWidth = 1
  ctx.beginPath(); ctx.roundRect(b.x - jw / 2, jy - 12, jw, 17, 8.5); ctx.fill(); ctx.stroke()
  ctx.fillStyle = '#b8ffd8'; ctx.fillText(jl, b.x, jy)
  ctx.restore()
}
/** k2: Herdenziel als ruhiger goldener Ring mit Beschriftung (ohne Animation, zeichnet nur bei Änderungen). */
function drawHerdTarget(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const tg = props.herdTarget
  if (!tg) return
  const c = props.players.find((p) => p.id === tg.id)
  if (!c || (isCloaked(c) && c.id !== props.myId)) return
  const b = toScreen(colossusPos(c, simTime), w, h)
  ctx.save()
  ctx.strokeStyle = 'rgba(255,215,106,0.9)'; ctx.lineWidth = 2; ctx.shadowColor = '#ffd76a'; ctx.shadowBlur = 8; ctx.setLineDash([5, 4])
  ctx.beginPath(); ctx.arc(b.x, b.y, 30, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([])
  ctx.shadowBlur = 0; ctx.font = '600 10.5px Inter, system-ui'; ctx.textAlign = 'center'
  const lb = tl(`Herdenziel · ${tg.label}`), lw = ctx.measureText(lb).width + 16, ly = b.y + 52
  ctx.fillStyle = 'rgba(30,22,4,0.74)'; ctx.strokeStyle = 'rgba(255,215,106,0.55)'; ctx.lineWidth = 1
  ctx.beginPath(); ctx.roundRect(b.x - lw / 2, ly - 12, lw, 17, 8.5); ctx.fill(); ctx.stroke()
  ctx.fillStyle = '#ffe9a8'; ctx.fillText(lb, b.x, ly)
  ctx.restore()
}
/** Größenfaktor aus dem Kolossherz: Herz 1 = 1, Herz 9 ≈ 1,45, Herz 30 = 2,4. */
const herzScale = (hz: number) => 1 + Math.min(1.4, 0.055 * (Math.max(1, hz) - 1))
/**
 * Aura nach Rang (Wanderer ab Herz 3, Leviathan 5, Titan 8, Uralter 12, Sternengott 16): je höher, desto prächtiger.
 * Gezeichnet im Körperkoordinatensystem (x = Blickrichtung), funktioniert über der 2D- und der 3D-Karte.
 */
function drawHerzAura(ctx: CanvasRenderingContext2D, hz: number, L: number, W: number, size: number, t: number, hue: number, me: boolean) {
  const tier = kolossTier(hz).level
  const gold = me ? '255,215,106' : '255,226,150', cold = `hsla(${(hue + 40) % 360},100%,78%,`
  ctx.save(); ctx.globalCompositeOperation = 'lighter'
  // Wanderer: weicher Lichtkranz um den Körper
  const pulse = 0.5 + 0.5 * Math.sin(t / 700)
  ctx.strokeStyle = `${cold}${0.16 + pulse * 0.1})`; ctx.lineWidth = Math.max(1, size * 0.08)
  ctx.beginPath(); ctx.ellipse(0, 0, L * 1.18, W * 1.65, 0, 0, Math.PI * 2); ctx.stroke()
  // Leviathan: leuchtende Rückenplatten
  if (tier >= 5) {
    for (let i = 0; i < 6; i++) for (const side of [-1, 1]) {
      const x = L * 0.55 - i * L * 0.27, a = 0.45 + 0.45 * Math.max(0, Math.sin(t / 450 - i * 0.8))
      ctx.fillStyle = `${cold}${a})`
      ctx.beginPath(); ctx.moveTo(x + size * 0.18, side * W * 0.6); ctx.lineTo(x, side * W * 0.6 - size * 0.16); ctx.lineTo(x - size * 0.18, side * W * 0.6); ctx.lineTo(x, side * W * 0.6 + size * 0.16); ctx.closePath(); ctx.fill()
    }
  }
  // Titan: Goldene Hörner am Kopf
  if (tier >= 8) {
    ctx.strokeStyle = `rgba(${gold},0.9)`; ctx.lineWidth = Math.max(1.2, size * 0.12); ctx.lineCap = 'round'
    for (const side of [-1, 1]) for (let k = 0; k < 2; k++) {
      const bx = L * (0.62 - k * 0.14), by = side * W * (0.62 + k * 0.1)
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + L * 0.2, by + side * W * (0.5 + k * 0.25)); ctx.stroke()
    }
  }
  // Uralter: kreisender Ring mit drei Lichtern
  if (tier >= 12) {
    const a = t / 2600
    ctx.strokeStyle = `rgba(${gold},0.35)`; ctx.lineWidth = 1.2
    ctx.beginPath(); ctx.ellipse(0, 0, L * 1.55, W * 2.7, 0, 0, Math.PI * 2); ctx.stroke()
    for (let i = 0; i < 3; i++) {
      const aa = a + (i * Math.PI * 2) / 3
      ctx.fillStyle = `rgba(${gold},0.95)`; ctx.beginPath(); ctx.arc(Math.cos(aa) * L * 1.55, Math.sin(aa) * W * 2.7, Math.max(1.2, size * 0.14), 0, Math.PI * 2); ctx.fill()
    }
  }
  // Sternengott: Strahlenkranz
  if (tier >= 16) {
    ctx.strokeStyle = `rgba(255,255,255,${0.35 + pulse * 0.3})`; ctx.lineWidth = 1
    for (let i = 0; i < 12; i++) {
      const aa = (i / 12) * Math.PI * 2 + t / 6000, r0 = L * 1.7, r1 = L * (2.2 + 0.25 * Math.sin(t / 500 + i))
      ctx.beginPath(); ctx.moveTo(Math.cos(aa) * r0, Math.sin(aa) * r0 * 0.55); ctx.lineTo(Math.cos(aa) * r1, Math.sin(aa) * r1 * 0.55); ctx.stroke()
    }
  }
  ctx.restore()
}
function drawColossus(ctx: CanvasRenderingContext2D, c: Colossus, t: number, w: number, h: number) {
  const p = colossusPos(c, t)
  const ahead = colossusPos(c, t + HOUR * 0.5)
  const ang = Math.atan2(ahead.y - p.y, ahead.x - p.x)
  const s = toScreen(p, w, h)
  const isBoss = isBossId(c.id) || c.id === WEEKLY_ID
  const bst = isBossId(c.id) ? bossOf(c.id) : null
  if (isBoss && bst && !isBossAlive(bst)) return drawSleepingBoss(ctx, c, t, w, h)
  // Fremde Kolosse im Tarnnebel: nur ein Nebelschleier
  if (isCloaked(c) && c.id !== props.myId) return drawFog(ctx, colossusPos(c, t), w, h, c.size)
  // Größe wächst gedämpft mit dem Zoom, damit sich Kolosse beim Hineinzoomen nicht überdecken
  const hz = c.owner ? (c.herz ?? 1) : 1
  const size = Math.max(isBoss ? 9 : 3.5, c.size * herzScale(hz) * 0.75 * Math.pow(cam.zoom, 0.6))
  if (s.x < -100 || s.y < -100 || s.x > w + 100 || s.y > h + 100) return
  const tnow = performance.now()
  const seed = c.phase * 10
  const swim = Math.sin(tnow / 900 + seed)            // Schwimmrhythmus
  const isMe = c.id === meRef.value.id
  const isSel = c.id === selected.value?.id
  const wild = !c.owner && !isBoss
  const L = size * 2.4                                 // halbe Körperlänge
  const W = size * 0.75                                // halbe Körperbreite
  // Kielspur: biolumineszente Funken hinter dem Schwanz
  if (!threeOn) {
    const rgb = isMe ? '255,215,106' : isBoss ? '255,120,60' : wild ? '150,200,255' : '125,255,200'
    ctx.globalCompositeOperation = 'lighter'
    for (let i = 1; i <= 9; i++) {
      const d = L * (1 + i * 0.45), sway = Math.sin(tnow / 500 - i * 0.7 + seed) * W * 0.5 * (i / 9)
      const x = s.x - Math.cos(ang) * d - Math.sin(ang) * sway, y = s.y - Math.sin(ang) * d + Math.cos(ang) * sway
      const rad = Math.max(1, size * 0.5 * (1 - i / 11))
      const gg = ctx.createRadialGradient(x, y, 0, x, y, rad * 2.2)
      gg.addColorStop(0, `rgba(${rgb},${0.5 * (1 - i / 10)})`); gg.addColorStop(1, `rgba(${rgb},0)`)
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, rad * 2.2, 0, Math.PI * 2); ctx.fill()
    }
    ctx.globalCompositeOperation = 'source-over'
  }

  ctx.save()
  ctx.translate(s.x, s.y)
  ctx.rotate(ang)

  // Urkoloss: pulsierende Feueraura und Hornkranz
  if (isBoss) {
    const p = 0.5 + 0.5 * Math.sin(tnow / 500)
    const fg = ctx.createRadialGradient(0, 0, 0, 0, 0, L * 2.4)
    fg.addColorStop(0, `rgba(255,120,40,${0.35 + p * 0.2})`); fg.addColorStop(0.5, 'rgba(255,60,20,0.12)'); fg.addColorStop(1, 'transparent')
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, 0, L * 2.4, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#ffb36a'; ctx.lineWidth = 1.5
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(L * 0.3 - Math.abs(i) * L * 0.12, i * W * 0.28)
      ctx.lineTo(L * 0.1 - Math.abs(i) * L * 0.18, i * W * 0.28 + Math.sign(i || 1) * W * 0.9); ctx.stroke()
    }
  }

  const ally = isAlly(c)
  if (threeOn) {
    frameBodies.push({ id: c.id, x: p.x, y: p.y, ang, size: (size / cam.zoom) * 1.0, hue: c.hue, kind: isMe ? 'me' : isBoss ? 'boss' : c.id === SWARM_ID ? 'swarm' : wild ? 'wild' : ally ? 'ally' : 'player', sel: isSel })
  } else {
  // Leuchtende Aura
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, L * 1.4)
  g.addColorStop(0, `hsla(${c.hue},90%,65%,${wild ? 0.16 : 0.32})`)
  g.addColorStop(1, 'transparent')
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(0, 0, L * 1.4, 0, Math.PI * 2); ctx.fill()

  // Körper mit Verlauf: heller Rücken, dunkler Bauch – wirkt plastisch statt flach
  const bodyFill = ctx.createLinearGradient(0, -W * 1.2, 0, W * 1.2)
  bodyFill.addColorStop(0, `hsla(${c.hue},${wild ? 25 : 60}%,${wild ? 32 : 46}%,0.95)`)
  bodyFill.addColorStop(0.55, `hsla(${c.hue},${wild ? 20 : 45}%,${wild ? 16 : 22}%,0.95)`)
  bodyFill.addColorStop(1, `hsla(${(c.hue + 30) % 360},40%,8%,0.95)`)
  const edge = isMe ? '#ffd76a' : isSel ? '#ffffff' : ally ? '#7dffb0' : `hsla(${c.hue},70%,${wild ? 45 : 62}%,0.9)`
  ctx.fillStyle = bodyFill
  ctx.strokeStyle = edge
  ctx.lineWidth = isMe || isSel || ally ? 1.6 : 0.8
  ctx.shadowColor = isMe ? 'rgba(255,215,106,0.9)' : `hsla(${c.hue},90%,65%,${wild ? 0.3 : 0.7})`
  ctx.shadowBlur = (isMe || isSel ? 14 : 8) * Math.min(1.5, cam.zoom + 0.4)

  // Brustflossen (schlagen im Rhythmus)
  const fin = 0.35 + swim * 0.25
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(L * 0.25, side * W * 0.7)
    ctx.quadraticCurveTo(-L * 0.05, side * W * (1.9 + fin), -L * 0.35, side * W * (1.6 + fin))
    ctx.quadraticCurveTo(-L * 0.1, side * W * 0.9, -L * 0.1, side * W * 0.6)
    ctx.closePath(); ctx.fill(); ctx.stroke()
  }

  // Körper: runder Kopf, sich verjüngender Schwanz, der seitlich schwingt
  const sway = swim * W * 0.45
  ctx.beginPath()
  ctx.moveTo(L, 0)
  ctx.bezierCurveTo(L, -W * 1.1, L * 0.2, -W * 1.15, -L * 0.3, -W * 0.7)
  ctx.quadraticCurveTo(-L * 0.75, -W * 0.35 + sway * 0.5, -L * 1.05, sway)
  ctx.quadraticCurveTo(-L * 0.75, W * 0.35 + sway * 0.5, -L * 0.3, W * 0.7)
  ctx.bezierCurveTo(L * 0.2, W * 1.15, L, W * 1.1, L, 0)
  ctx.fill(); ctx.stroke()

  // Schwanzflosse
  ctx.beginPath()
  ctx.moveTo(-L * 1.0, sway)
  ctx.quadraticCurveTo(-L * 1.2, sway - W * 0.4, -L * 1.4, sway - W * 1.1)
  ctx.quadraticCurveTo(-L * 1.22, sway, -L * 1.4, sway + W * 1.1)
  ctx.quadraticCurveTo(-L * 1.2, sway + W * 0.4, -L * 1.0, sway)
  ctx.fill(); ctx.stroke()

  ctx.shadowBlur = 0
  // Biolumineszente Punkte entlang der Wirbelsäule
  for (let i = 0; i < 6; i++) {
    const x = L * 0.6 - i * L * 0.27
    const pulse = 0.4 + 0.6 * Math.max(0, Math.sin(tnow / 500 - i * 0.7 + seed))
    ctx.fillStyle = `hsla(${(c.hue + 40) % 360},100%,75%,${pulse * (wild ? 0.5 : 0.9)})`
    ctx.beginPath(); ctx.arc(x, i * sway * 0.12, Math.max(0.6, size * 0.09), 0, Math.PI * 2); ctx.fill()
  }

  // Auge
  ctx.fillStyle = wild ? 'rgba(255,120,90,0.8)' : '#e8f4ff'
  ctx.beginPath(); ctx.arc(L * 0.72, -W * 0.38, Math.max(0.7, size * 0.1), 0, Math.PI * 2); ctx.fill()

  // Stadtlichter auf dem Rücken (nur bei Spieler-Kolossen)
  if (!wild && size > 5) {
    const lr = rng(c.hue * 13 + 1)
    const px = Math.max(1, size * 0.11)
    for (let i = 0; i < 12; i++) {
      const lx = (lr() - 0.55) * L * 1.1
      const ly = (lr() - 0.5) * W * 1.0
      if (Math.sin(tnow / 1100 + i * 2.3 + c.hue) > -0.7) {
        ctx.fillStyle = isMe ? '#ffe9a8' : `hsl(${c.hue},100%,82%)`
        ctx.fillRect(lx, ly, px, px)
      }
    }
  }
  // Koloss-Evolution: Gestalt nach dem stärksten Forschungszweig (Stufe I–IV)
  if (c.form && c.form !== 'jung' && c.formStage) drawForm(ctx, c.form, c.formStage, L, W, size, tnow, c.hue)
  // Wiedergeboren: feiner Feuerkranz
  if (c.rebirths) {
    ctx.strokeStyle = `rgba(255,150,60,${0.35 + 0.25 * Math.sin(tnow / 400)})`; ctx.lineWidth = 1.2
    ctx.beginPath(); ctx.ellipse(0, 0, L * 1.25, W * 2.2, 0, 0, Math.PI * 2); ctx.stroke()
  }
  }
  if (c.owner && hz >= 3) drawHerzAura(ctx, hz, L, W, size, tnow, c.hue, isMe)
  ctx.restore()

  // Kolossgesang: drei Klangwellen in der Farbe des Liedes laufen nach außen
  if (c.owner && songActive(c, t)) {
    const col = SONGS[c.song!.key].color, base = L * 1.25, span = L * 1.1, pt = performance.now() / 2200
    ctx.save(); ctx.lineWidth = 1.5; ctx.shadowColor = col; ctx.shadowBlur = 6
    for (let i = 0; i < 3; i++) {
      const f = (pt + i / 3) % 1
      ctx.globalAlpha = 0.6 * (1 - f)
      ctx.strokeStyle = col
      ctx.beginPath(); ctx.arc(s.x, s.y, base + span * f, -Math.PI * 0.85, -Math.PI * 0.15); ctx.stroke()
      ctx.beginPath(); ctx.arc(s.x, s.y, base + span * f, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke()
    }
    ctx.restore()
  }
  // Schildkuppel: schimmernde Blase mit wanderndem Glanz
  if (isShielded(c, t)) {
    const r = L * 1.7, ph = performance.now() / 900
    const sg = ctx.createRadialGradient(s.x, s.y, r * 0.6, s.x, s.y, r)
    sg.addColorStop(0, 'rgba(127,227,255,0)'); sg.addColorStop(0.85, 'rgba(127,227,255,0.10)'); sg.addColorStop(1, 'rgba(160,235,255,0.35)')
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = 'rgba(170,240,255,0.55)'; ctx.lineWidth = 1.2
    ctx.beginPath(); ctx.arc(s.x, s.y, r, ph, ph + 1.2); ctx.stroke()
    ctx.beginPath(); ctx.arc(s.x, s.y, r, ph + Math.PI, ph + Math.PI + 0.7); ctx.stroke()
  }
  // Neulingsschutz: goldgrüner gestrichelter Ring mit kleinem Schild darüber (anders als die blaue Schildkuppel)
  if (c.owner && isNewbie(c, t) && !isCloaked(c)) {
    const r = L * 1.45, ph = performance.now() / 2600, pulse = 0.55 + 0.25 * Math.sin(performance.now() / 700)
    ctx.save(); ctx.strokeStyle = `rgba(150,255,190,${pulse})`; ctx.lineWidth = 1.4; ctx.setLineDash([5, 5]); ctx.lineDashOffset = -ph * 40
    ctx.shadowColor = 'rgba(125,255,176,0.8)'; ctx.shadowBlur = 8
    ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([])
    // Wappen: kleiner Schild am oberen Rand
    const sx = s.x, sy = s.y - r - 1
    ctx.shadowBlur = 0; ctx.fillStyle = 'rgba(10,30,24,0.9)'; ctx.strokeStyle = '#8dffc0'; ctx.lineWidth = 1.2
    ctx.beginPath(); ctx.moveTo(sx - 5, sy - 6); ctx.lineTo(sx + 5, sy - 6); ctx.lineTo(sx + 5, sy); ctx.quadraticCurveTo(sx + 5, sy + 4, sx, sy + 6); ctx.quadraticCurveTo(sx - 5, sy + 4, sx - 5, sy); ctx.closePath(); ctx.fill(); ctx.stroke()
    ctx.restore()
  }
  if (isCloaked(c)) drawFog(ctx, colossusPos(c, t), w, h, c.size)
  // Wale: Beute-Tank als kleiner Balken, gesperrte mit Schloss
  if (seraphMax.value != null && wildIds.has(c.id) && !props.tamed?.[c.id]) {
    if (isLockedWild(c)) {
      const lx = s.x, ly = s.y - L * 1.5 - 4
      ctx.save(); ctx.globalAlpha = 0.9; ctx.strokeStyle = '#c9d4ff'; ctx.lineWidth = 1.6; ctx.fillStyle = '#c9d4ff'
      ctx.beginPath(); ctx.arc(lx, ly - 4, 3.6, Math.PI, 0); ctx.stroke(); ctx.fillRect(lx - 5, ly - 4, 10, 8)
      ctx.restore()
    } else if (cam.zoom > 0.45 || isSel) {
      if (eliteMap.value.has(c.id)) { ctx.save(); ctx.font = '700 14px system-ui'; ctx.textAlign = 'center'; ctx.shadowColor = '#ffd76a'; ctx.shadowBlur = 10; ctx.fillStyle = '#ffd76a'; ctx.fillText('★', s.x, s.y - L * 1.3 - 6); ctx.restore() }
      const fill = Math.max(0, Math.min(1, (t - (props.wildRaid?.[c.id] ?? 0)) / (WILD_TANK_H * HOUR))), bw = 30, bx = s.x - bw / 2, by = s.y + L * 0.6 + 7
      ctx.fillStyle = 'rgba(8,12,30,0.78)'; ctx.fillRect(bx - 1, by - 1, bw + 2, 6)
      ctx.fillStyle = fill >= 0.75 ? '#7dffb0' : fill >= 0.35 ? '#ffd76a' : '#ff8a6a'; ctx.fillRect(bx, by, bw * fill, 4)
    }
  }
  if ((cam.zoom > 0.45 || isMe || isSel) && !(wild && c.id === huntIdNow) && !(filterDim && !isSel)) queueLabel(isMe ? 100 : isSel ? 90 : isBoss || c.id === SWARM_ID ? 70 : ally ? 60 : c.owner ? 50 : props.tamed?.[c.id] ? 40 : 10, () => {
    ctx.fillStyle = isMe ? '#ffd76a' : ally ? '#7dffb0' : wild ? 'rgba(180,190,210,0.5)' : 'rgba(220,230,255,0.85)'
    ctx.font = '11px Inter, system-ui'
    ctx.textAlign = 'center'
    const tag = c.herdTag ? `[${c.herdTag}] ` : ''
    if (isBoss) { ctx.fillStyle = '#ffb36a'; ctx.font = 'bold 13px system-ui' }
    const isSwarm = c.id === SWARM_ID
    if (isSwarm) { ctx.fillStyle = '#ff7ae0'; ctx.font = 'bold 12px Inter, system-ui' }
    const tm = props.tamed?.[c.id]
    if (tm) { ctx.fillStyle = tm.tamedBy === props.myId ? '#7dffb0' : '#c9b6ff' }
    const label = c.owner ? `${tag}${c.name} · ${c.owner}${c.herz ? ` · ${kolossTier(c.herz).icon} ${tl(`Herz ${c.herz}`)}` : ''}${c.title ? ` · ${c.title.slice(0, 22)}` : ''}${c.rebirths ? ` · 🔥${c.rebirths}` : ''}` : isBoss ? `🔥 ${tl(c.name)}` : isSwarm ? `☠ ${tl(c.name)}` : tm ? `🐋 ${tl(`${c.name} · Kolonie von ${tm.tamedName}`)}` : tl(`${c.name} · Stufe ${wildLevel(c)}`)
    const ly = s.y - L * 1.45 - 6
    const tw = ctx.measureText(label).width + 14
    const font = ctx.font, fill = ctx.fillStyle
    return { x: s.x - tw / 2, y: ly - 13, w: tw, h: 18, draw: () => {
    ctx.font = font; ctx.fillStyle = fill; ctx.textAlign = 'center'
    // Spieler-Kolosse bekommen eine Glas-Plakette
    if (c.owner || isBoss || isSwarm || tm) {
      const col = ctx.fillStyle as string
      ctx.fillStyle = 'rgba(8,12,30,0.62)'
      ctx.beginPath(); ctx.moveTo(s.x - tw / 2 + 8, ly - 12); ctx.arcTo(s.x + tw / 2, ly - 12, s.x + tw / 2, ly + 4, 8); ctx.arcTo(s.x + tw / 2, ly + 4, s.x - tw / 2, ly + 4, 8)
      ctx.arcTo(s.x - tw / 2, ly + 4, s.x - tw / 2, ly - 12, 8); ctx.arcTo(s.x - tw / 2, ly - 12, s.x + tw / 2, ly - 12, 8); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = isMe ? 'rgba(255,215,106,0.55)' : ally ? 'rgba(125,255,176,0.5)' : 'rgba(150,180,255,0.3)'; ctx.lineWidth = 1; ctx.stroke()
      ctx.fillStyle = col
    }
    ctx.fillText(label, s.x, ly)
  } }
  })
  if (isBoss && bst) {
    // Lebensbalken
    const bw = Math.min(120, Math.max(54, L * 1.7)), hp = bossHealth(bst), bh = 5
    const by = s.y + L * 0.8 + 10, bx = s.x - bw / 2
    ctx.save()
    ctx.fillStyle = 'rgba(20,6,10,0.8)'; ctx.beginPath(); ctx.roundRect(bx - 1, by - 1, bw + 2, bh + 2, 4); ctx.fill()
    if (hp > 0) { const gr = ctx.createLinearGradient(bx, 0, bx + bw, 0); gr.addColorStop(0, '#ff3a2a'); gr.addColorStop(1, '#ffb36a'); ctx.fillStyle = gr; ctx.shadowColor = '#ff6a3a'; ctx.shadowBlur = 6; ctx.beginPath(); ctx.roundRect(bx, by, Math.max(bh, bw * hp), bh, 2.5); ctx.fill() }
    ctx.restore()
  }
}

function drawFog(ctx: CanvasRenderingContext2D, p: Vec, w: number, h: number, size: number) {
  const s = toScreen(p, w, h)
  const t = performance.now() / 2000
  for (let i = 0; i < 4; i++) {
    const ox = Math.cos(t + i * 1.7) * size * 0.8 * cam.zoom, oy = Math.sin(t * 0.8 + i) * size * 0.5 * cam.zoom
    const r = Math.max(14, size * 2.6 * Math.pow(cam.zoom, 0.6))
    const g = ctx.createRadialGradient(s.x + ox, s.y + oy, 0, s.x + ox, s.y + oy, r)
    g.addColorStop(0, 'rgba(190,180,255,0.14)'); g.addColorStop(1, 'transparent')
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(s.x + ox, s.y + oy, r, 0, Math.PI * 2); ctx.fill()
  }
}

/** Gestalt-Schmuck in Körperkoordinaten (x = Länge, y = Breite). */
function drawForm(ctx: CanvasRenderingContext2D, form: string, stage: number, L: number, W: number, size: number, t: number, hue: number) {
  const k = 0.6 + stage * 0.2
  ctx.save()
  switch (form) {
    case 'kampf': { // Dornen entlang der Flanken
      ctx.fillStyle = `hsla(${hue},50%,75%,0.85)`
      const n = 2 + stage
      for (let i = 0; i < n; i++) for (const sd of [-1, 1]) {
        const x = L * 0.45 - i * (L * 0.9 / n)
        ctx.beginPath(); ctx.moveTo(x - L * 0.06, sd * W * 0.85); ctx.lineTo(x, sd * W * (1.15 + 0.35 * k)); ctx.lineTo(x + L * 0.06, sd * W * 0.85); ctx.closePath(); ctx.fill()
      }
      break
    }
    case 'navigation': { // Sonnensegel
      ctx.fillStyle = 'rgba(190,230,255,0.18)'; ctx.strokeStyle = 'rgba(190,230,255,0.6)'; ctx.lineWidth = 0.8
      for (const sd of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(L * 0.3, sd * W * 0.6); ctx.quadraticCurveTo(-L * 0.1, sd * W * (2.6 * k), -L * 0.6, sd * W * 0.7); ctx.closePath(); ctx.fill(); ctx.stroke()
      }
      break
    }
    case 'bergbau': { // Steinplatten
      ctx.fillStyle = 'rgba(150,115,80,0.8)'; ctx.strokeStyle = 'rgba(255,190,120,0.5)'; ctx.lineWidth = 0.6
      for (let i = 0; i < 2 + stage; i++) { const x = L * 0.35 - i * L * 0.25; ctx.beginPath(); ctx.ellipse(x, -W * 0.2, L * 0.09 * k, W * 0.35, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke() }
      break
    }
    case 'wirtschaft': { // leuchtender Brutbauch
      for (let i = 0; i < 3 + stage; i++) {
        const x = L * 0.4 - i * L * 0.2, p = 0.5 + 0.5 * Math.sin(t / 600 + i)
        ctx.fillStyle = `rgba(255,220,140,${0.4 + p * 0.5})`; ctx.beginPath(); ctx.arc(x, W * 0.45, Math.max(0.8, size * 0.12 * k), 0, Math.PI * 2); ctx.fill()
      }
      break
    }
    case 'technik': { // Schaltkreise
      ctx.strokeStyle = `rgba(120,220,255,${0.5 + 0.3 * Math.sin(t / 500)})`; ctx.lineWidth = Math.max(0.6, size * 0.06)
      ctx.beginPath(); ctx.moveTo(L * 0.6, 0); ctx.lineTo(L * 0.2, 0); ctx.lineTo(L * 0.05, -W * 0.4); ctx.lineTo(-L * 0.4, -W * 0.4)
      if (stage >= 2) { ctx.moveTo(L * 0.2, 0); ctx.lineTo(L * 0.05, W * 0.4); ctx.lineTo(-L * 0.5, W * 0.4) }
      ctx.stroke()
      break
    }
    case 'verteidigung': { // Schildpanzer
      ctx.strokeStyle = `rgba(160,180,255,${0.35 + 0.15 * stage})`; ctx.lineWidth = 0.8 + stage * 0.3
      ctx.beginPath(); ctx.ellipse(0, 0, L * 0.95, W * 1.35, 0, -Math.PI * 0.85, -Math.PI * 0.15); ctx.stroke()
      ctx.beginPath(); ctx.ellipse(0, 0, L * 0.95, W * 1.35, 0, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke()
      break
    }
  }
  ctx.restore()
}
/** Trümmerfelder glitzern, der Komet zieht einen Schweif von der Sonne weg. */
function drawFields(ctx: CanvasRenderingContext2D, t: number, w: number, h: number) {
  for (const fl of mapFields.value) {
    const s = toScreen(fl.pos, w, h)
    if (fl.kind === 'comet') {
      const r = Math.max(5, 9 * Math.pow(cam.zoom, 0.6)), len = r * 9
      const ang = Math.atan2(fl.pos.y, fl.pos.x)
      const tx = s.x + Math.cos(ang) * len, ty = s.y + Math.sin(ang) * len
      const g = ctx.createLinearGradient(s.x, s.y, tx, ty)
      g.addColorStop(0, 'rgba(190,240,255,0.75)'); g.addColorStop(1, 'transparent')
      ctx.strokeStyle = g; ctx.lineWidth = r * 1.4; ctx.lineCap = 'round'
      ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.lineCap = 'butt'
      const hg = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r * 2)
      hg.addColorStop(0, '#ffffff'); hg.addColorStop(0.4, 'rgba(160,230,255,0.9)'); hg.addColorStop(1, 'transparent')
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(s.x, s.y, r * 2, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#bdf4ff'; ctx.font = '600 11px Inter, system-ui'; ctx.textAlign = 'center'; ctx.fillText(`☄ ${tl(fl.name)}`, s.x, s.y - r * 2 - 4)
    } else {
      const r = Math.max(6, 10 * Math.pow(cam.zoom, 0.6))
      for (let i = 0; i < 14; i++) {
        const a = i * 2.39996 + t / (3000 + i * 170), d = r * (0.3 + ((i * 37) % 10) / 12)
        const glint = 0.35 + 0.65 * Math.max(0, Math.sin(t / 400 + i * 1.7))
        ctx.fillStyle = `rgba(214,200,170,${glint})`
        ctx.fillRect(s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 1.8, 1.8)
      }
      ctx.fillStyle = 'rgba(214,200,170,0.85)'; ctx.font = '600 10px Inter, system-ui'; ctx.textAlign = 'center'; ctx.fillText(tl('♻ Trümmer'), s.x, s.y - r - 5)
    }
  }
}
/** Sprungtor nach Vorrh-12: drei gegenläufige Lichtringe am Rand des Systems. */
function drawGate(ctx: CanvasRenderingContext2D, t: number, w: number, h: number) {
  const s = toScreen(GATE_SERAPH, w, h)
  const r = Math.max(10, 22 * Math.pow(cam.zoom, 0.7))
  ctx.save(); ctx.translate(s.x, s.y)
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 1.4)
  core.addColorStop(0, 'rgba(190,245,255,0.55)'); core.addColorStop(0.5, 'rgba(90,184,255,0.18)'); core.addColorStop(1, 'transparent')
  ctx.fillStyle = core; ctx.beginPath(); ctx.arc(0, 0, r * 1.4, 0, Math.PI * 2); ctx.fill()
  for (let i = 0; i < 3; i++) {
    ctx.save(); ctx.rotate((i % 2 ? -1 : 1) * t / (2200 + i * 600))
    ctx.strokeStyle = `rgba(127,227,255,${0.8 - i * 0.2})`; ctx.lineWidth = 2 - i * 0.4; ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 10
    ctx.beginPath(); ctx.arc(0, 0, r * (1 - i * 0.24), 0, Math.PI * 1.5); ctx.stroke(); ctx.restore()
  }
  ctx.restore()
  ctx.fillStyle = '#9fe8ff'; ctx.font = '600 11px Inter, system-ui'; ctx.textAlign = 'center'
  ctx.fillText(tl('🌀 Sprungtor · Vorrh-12'), s.x, s.y + r + 14)
}
/** Riss neben dem eigenen Wal: pulsierendes Portal, antippen öffnet die Tauchgänge. */
function riftScreen(w: number, h: number) {
  const s = toScreen(colossusPos(meRef.value, simTime), w, h)
  const off = w < 760 ? 40 : 52
  return { x: s.x + off, y: s.y - off }
}
function drawRift(ctx: CanvasRenderingContext2D, t: number, w: number, h: number) {
  const s = riftScreen(w, h)
  const r = 15 + 2 * Math.sin(t / 380)
  ctx.save(); ctx.translate(s.x, s.y)
  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 2.2)
  core.addColorStop(0, 'rgba(10,6,40,0.95)'); core.addColorStop(0.35, 'rgba(120,70,255,0.45)'); core.addColorStop(0.7, 'rgba(60,200,255,0.18)'); core.addColorStop(1, 'transparent')
  ctx.fillStyle = core; ctx.beginPath(); ctx.arc(0, 0, r * 2.2, 0, Math.PI * 2); ctx.fill()
  for (let i = 0; i < 3; i++) {
    ctx.save(); ctx.scale(1, 1.55); ctx.rotate((i % 2 ? -1 : 1) * t / (1800 + i * 500))
    ctx.strokeStyle = i === 1 ? `rgba(190,140,255,${0.8 - i * 0.18})` : `rgba(110,225,255,${0.8 - i * 0.18})`; ctx.lineWidth = 2 - i * 0.4; ctx.shadowColor = i === 1 ? '#b88cff' : '#6ee1ff'; ctx.shadowBlur = 9
    ctx.beginPath(); ctx.arc(0, 0, r * (0.62 - i * 0.12) * 1.5, 0, Math.PI * 1.55); ctx.stroke(); ctx.restore()
  }
  ctx.restore()
  ctx.fillStyle = '#c9b8ff'; ctx.font = '600 10.5px Inter, system-ui'; ctx.textAlign = 'center'
  ctx.fillText(tl('Riss'), s.x, s.y + 38)
}
function drawSleepingBoss(ctx: CanvasRenderingContext2D, c: Colossus, t: number, w: number, h: number) {
  const s = toScreen(colossusPos(c, t), w, h)
  const r = Math.max(10, 26 * Math.pow(cam.zoom, 0.6))
  ctx.fillStyle = `rgba(120,140,200,${0.12 + 0.06 * Math.sin(performance.now() / 1500)})`
  ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = 'rgba(180,190,220,0.6)'; ctx.font = '11px Inter, system-ui'; ctx.textAlign = 'center'
  ctx.fillText(tl(`💤 ${c.name} ruht`), s.x, s.y - r - 4)
}

function drawRoute(ctx: CanvasRenderingContext2D, c: Colossus, t: number, w: number, h: number, hours: number, color: string) {
  ctx.strokeStyle = color
  ctx.setLineDash([4, 6])
  ctx.lineWidth = 1.2
  ctx.beginPath()
  for (let i = 0; i <= 120; i++) {
    const s = toScreen(colossusPos(c, t + (hours * HOUR * i) / 120), w, h)
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y)
  }
  ctx.stroke()
  ctx.setLineDash([])
}

// ───── Reiche und Reisezeit-Ringe ─────
const travelRings = ref(localStorage.getItem('km-rings') === '1')
function toggleTravelRings() { travelRings.value = !travelRings.value; localStorage.setItem('km-rings', travelRings.value ? '1' : '0') }
/** Reisezeit-Ringe: so weit fliegt eine Flotte mit dem Vorschau-Tempo (fleetSpeed) in 1, 3 und 8 Stunden. */
const TRAVEL_HOURS = [1, 3, 8]
const myZone = ref<Zone>('inner')
/** Grenze des Innenreichs und Außenrand als dünne gestrichelte Ringe, beschriftet nahe der Bildmitte. */
function drawZones(ctx: CanvasRenderingContext2D, sun: Vec, w: number, h: number) {
  const mp = colossusPos(meRef.value, simTime), z = zoneOfRadius(Math.hypot(mp.x, mp.y))
  if (z !== myZone.value) myZone.value = z
  ctx.save()
  ctx.lineWidth = 1; ctx.setLineDash([5, 11])
  const camLen = Math.hypot(cam.x, cam.y), ang = camLen > 40 ? Math.atan2(cam.y, cam.x) : -Math.PI / 2
  for (const [r, col, name] of [[SYSTEM_INNER, '255,208,120', 'Grenze zum Außenreich'], [SYSTEM_RADIUS, '150,180,255', 'Rand des Systems']] as const) {
    const rad = r * cam.zoom
    if (rad < 24) continue
    ctx.strokeStyle = `rgba(${col},0.2)`
    ctx.beginPath(); ctx.ellipse(sun.x, sun.y, rad, rad * tk(), 0, 0, Math.PI * 2); ctx.stroke()
    const lx = sun.x + Math.cos(ang) * rad, ly = sun.y + Math.sin(ang) * rad * tk()
    if (lx < 30 || ly < 70 || lx > w - 30 || ly > h - 30) continue
    const nm = tl(name).toUpperCase()
    queueLabel(3, () => ({ x: lx - nm.length * 3.2, y: ly - 10, w: nm.length * 6.4, h: 12, draw: () => {
      ctx.fillStyle = `rgba(${col},0.6)`; ctx.font = '600 9px "Inter", system-ui'; ctx.textAlign = 'center'
      ctx.fillText(nm, lx, ly)
    } }))
  }
  ctx.restore()
}
function drawTravelRings(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const c = toScreen(colossusPos(meRef.value, simTime), w, h)
  ctx.save()
  ctx.lineWidth = 1.2; ctx.setLineDash([2, 6]); ctx.textAlign = 'center'
  for (const hr of TRAVEL_HOURS) {
    const rad = fleetSpeed * hr * cam.zoom
    if (rad < 18 || rad > 12000) continue
    ctx.strokeStyle = 'rgba(125,255,176,0.38)'
    ctx.beginPath(); ctx.ellipse(c.x, c.y, rad, rad * tk(), 0, 0, Math.PI * 2); ctx.stroke()
    const ly = c.y - rad * tk()
    if (ly < 70 || ly > h - 10 || c.x < 10 || c.x > w - 10) continue
    const txt = `${hr} h`
    queueLabel(4, () => ({ x: c.x - 12, y: ly - 10, w: 24, h: 12, draw: () => { ctx.fillStyle = 'rgba(141,255,192,0.8)'; ctx.font = '600 10px "Inter", system-ui'; ctx.fillText(txt, c.x, ly) } }))
  }
  ctx.restore()
}
/** Sturmkeil mit wirbelnden Schlieren und Blitzen. */
function drawStorm(ctx: CanvasRenderingContext2D, angle: number, sun: Vec, now: number) {
  const r0 = STORM_INNER * cam.zoom, r1 = STORM_OUTER * cam.zoom
  const a0 = angle - STORM_WIDTH / 2, a1 = angle + STORM_WIDTH / 2
  ctx.save()
  ctx.translate(sun.x, sun.y); ctx.scale(1, tk()); ctx.translate(-sun.x, -sun.y)
  ctx.beginPath(); ctx.arc(sun.x, sun.y, r1, a0, a1); ctx.arc(sun.x, sun.y, r0, a1, a0, true); ctx.closePath()
  const g = ctx.createRadialGradient(sun.x, sun.y, r0, sun.x, sun.y, r1)
  const flicker = 0.18 + 0.06 * Math.sin(now / 120) + (Math.random() < 0.03 ? 0.15 : 0)
  g.addColorStop(0, `rgba(120,70,255,${flicker * 0.4})`); g.addColorStop(0.5, `rgba(160,90,255,${flicker})`); g.addColorStop(1, `rgba(60,200,255,${flicker * 0.6})`)
  ctx.fillStyle = g; ctx.fill()
  ctx.clip()
  // Schlieren
  ctx.strokeStyle = 'rgba(200,170,255,0.18)'; ctx.lineWidth = 2
  for (let i = 0; i < 14; i++) {
    const rr = r0 + ((i / 14) * (r1 - r0) + now / 30) % (r1 - r0)
    const off = Math.sin(now / 900 + i) * 0.1
    ctx.beginPath(); ctx.arc(sun.x, sun.y, rr, a0 + off, a0 + off + STORM_WIDTH * 0.5); ctx.stroke()
  }
  // Blitze
  if (Math.random() < 0.25) {
    const a = a0 + Math.random() * STORM_WIDTH, rStart = r0 + Math.random() * (r1 - r0) * 0.6
    let x = sun.x + Math.cos(a) * rStart, y = sun.y + Math.sin(a) * rStart
    ctx.strokeStyle = 'rgba(230,220,255,0.9)'; ctx.lineWidth = 1.4; ctx.shadowColor = '#b48cff'; ctx.shadowBlur = 12
    ctx.beginPath(); ctx.moveTo(x, y)
    for (let k = 0; k < 6; k++) {
      x += Math.cos(a) * 18 + (Math.random() - 0.5) * 22; y += Math.sin(a) * 18 + (Math.random() - 0.5) * 22
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  ctx.restore()
  // Rand
  ctx.strokeStyle = 'rgba(180,140,255,0.5)'; ctx.lineWidth = 1; ctx.setLineDash([6, 6])
  ctx.beginPath(); ctx.moveTo(sun.x + Math.cos(a0) * r0, sun.y + Math.sin(a0) * r0); ctx.lineTo(sun.x + Math.cos(a0) * r1, sun.y + Math.sin(a0) * r1); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(sun.x + Math.cos(a1) * r0, sun.y + Math.sin(a1) * r0); ctx.lineTo(sun.x + Math.cos(a1) * r1, sun.y + Math.sin(a1) * r1); ctx.stroke()
  ctx.setLineDash([])
}

// Systemereignis (Brutzeit, Splitterregen, Beutezug)
const eventInfo = computed(() => {
  const t = simNow.value
  const cur = eventAt(t)
  if (cur) return { active: true, icon: cur.icon, name: tl(cur.name), short: fmtDur(cur.endsAt - t), title: tl(`${cur.name} läuft noch ${fmtDur(cur.endsAt - t)}: ${cur.desc}`) }
  const nx = nextEvent(t)
  return nx ? { active: false, icon: nx.icon, name: '', short: fmtDur(nx.startsAt - t), title: tl(`Nächstes Ereignis: ${nx.name} in ${fmtDur(nx.startsAt - t)}. ${nx.desc}`) } : null
})
/** Neujahrsgruß einmal pro Gerät, sobald das neue Jahr begonnen hat (bis 6. Januar). */
let greeted = false
function newYearGreeting(t: number) {
  if (greeted || t < newYearStart(NEWYEAR) || !winter.value.active) return
  greeted = true
  const key = `km-newyear-${NEWYEAR}`
  try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1') } catch { return }
  toast(tl(`🎆 Frohes neues Jahr ${NEWYEAR}!`), tl('Die Uralten schicken dir ein Neujahrsgeschenk. Du findest es bei den Missionen.'), 'epic', 10000)
}
/** Sternenwinter (24.12. bis 6.1.): Chip in der Leiste und goldene Sternschnuppen. */
const winter = computed(() => winterShown(simNow.value))
function winterTip() { toast(tl('❄ Sternenwinter'), tl(`Bis zum 6. Januar regnen Sternschnuppen über Seraph-7. Besiege wilde Wale, sammle Felder ein oder wehre Piraten ab, um Winterlichter zu fangen. Drei Wintermissionen belohnen 5, 15 und 30 Lichter, die letzte mit dem Ehrentitel „Lichterwal“. Noch ${fmtDur(winter.value.endsAt - simNow.value)}.`), 'epic', 9000) }
const stormInfo = computed(() => {
  const s = nextStorm(simNow.value)
  return s.active || (simNow.value >= s.startsAt && simNow.value < s.endsAt)
    ? { active: true, tip: tl(`Leerensturm tobt · noch ${fmtDur(s.endsAt - simNow.value)} – im Sturm weniger Erz/Kristall, aber mehr Plasma. Verbündete in der Nähe schirmen ab.`), short: fmtDur(s.endsAt - simNow.value) }
    : { active: false, tip: tl(`Nächster Leerensturm in ${fmtDur(s.startsAt - simNow.value)} – im Sturm weniger Erz/Kristall, aber mehr Plasma. Verbündete in der Nähe schirmen ab.`), short: fmtDur(s.startsAt - simNow.value) }
})

let lastIntercept = 0
let lastDrawn = 0
let dirtyAt = performance.now()
const markDirty = () => { dirtyAt = performance.now() }
function frame(now: number) {
  const el = canvas.value
  if (!el) return
  if (props.paused || props.offmap || !gate(now)) { if (props.paused || props.offmap || document.hidden) lastFrame = now; raf = requestAnimationFrame(frame); return }
  // v0.105 p1: Ruhemodus. 20 s ohne Eingabe, nichts geaendert, keine Flotten, kein Zeitraffer, kein Feuerwerk/Schnee: nur 1 Bild pro Sekunde
  if (!needsRedraw({ dirty: now - dirtyAt < 3000, animating: !!(timeScale.value !== 1 || (props.fleets?.length ?? 0) > 0 || fireworksShown(simTime) || winter.value), idleMs: idleMs(), sinceLastDraw: now - lastDrawn, lessMotion: lessMotion.value, fullRate: perfLevel.value === 'hoch' })) { raf = requestAnimationFrame(frame); return }
  lastDrawn = now; logFrame()
  const dt = now - lastFrame
  lastFrame = now
  previewOffset += dt * (timeScale.value - 1)
  simTime = gameNow() + previewOffset
  simNow.value = simTime
  previewMs.value = previewOffset
  if (now - lastIntercept > 250) { lastIntercept = now; interceptTick.value++ }

  if (!focused && props.myId && props.players.some((c) => c.id === props.myId)) {
    focused = true
    focusMe()
  }

  // Bei krummen Skalierungen (z. B. 125 % unter Windows) nicht in jedem Bild neu anlegen – das ließ die Karte weiß aufblitzen
  const w = el.clientWidth, h = el.clientHeight
  const dpr = Math.min(window.devicePixelRatio || 1, w < 760 || h < 520 ? 1.5 : 2)
  const pw = Math.round(w * dpr), ph = Math.round(h * dpr)
  if (el.width !== pw || el.height !== ph) { el.width = pw; el.height = ph }
  const ctx = el.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  threeOn = !!(map3dOn.value && map3d.value)
  frameBodies = []; framePlanets = []
  if (threeOn) ctx.clearRect(0, 0, w, h)
  else {
  // Hintergrund: tiefes Blau-Schwarz mit mehrlagigen, sanft wandernden Nebeln
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#05061a'); bg.addColorStop(1, '#020309')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)
  ctx.globalCompositeOperation = 'screen'
  for (const nb of NEBULAE) {
    const nx = (nb.x - cam.x * 0.15) * Math.pow(cam.zoom, 0.3) + w / 2 + Math.sin(now / 9000 + nb.ph) * 30
    const ny = (nb.y - cam.y * 0.15) * Math.pow(cam.zoom, 0.3) + h / 2 + Math.cos(now / 11000 + nb.ph) * 20
    const rad = nb.r * Math.pow(cam.zoom, 0.25) * Math.max(w, h) / 1000
    const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, rad)
    g.addColorStop(0, nb.c); g.addColorStop(0.5, nb.c.replace(/[\d.]+\)$/, '0.05)')); g.addColorStop(1, 'transparent')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
  }
  ctx.globalCompositeOperation = 'source-over'
  {
    const mw = milkyWay(), ms = Math.max(w, h) * 1.6
    ctx.globalAlpha = 0.9
    ctx.drawImage(mw, w / 2 - ms / 2 - cam.x * 0.04, h / 2 - ms / 2 - cam.y * 0.04, ms, ms)
    ctx.globalAlpha = 1
  }

  // Sterne: runde Lichtpunkte in drei Tiefenebenen, die hellsten mit Glanz
  const starZoom = Math.max(cam.zoom, 0.3)   // weit herausgezoomt (großes System) rücken die Sterne nicht zusammen
  for (const st of stars) {
    const sx = (st.x - cam.x * st.d) * starZoom * st.d + w / 2
    const sy = (st.y - cam.y * st.d) * starZoom * st.d + h / 2
    if (sx < -4 || sy < -4 || sx > w + 4 || sy > h + 4) continue
    const tw = 0.55 + Math.sin(now / 1300 + st.tw) * 0.35
    ctx.globalAlpha = tw * (0.4 + st.d)
    ctx.fillStyle = st.col
    ctx.beginPath(); ctx.arc(sx, sy, st.s * 0.7, 0, Math.PI * 2); ctx.fill()
    if (st.s > 1.55) {
      ctx.globalAlpha = tw * 0.25
      ctx.beginPath(); ctx.arc(sx, sy, st.s * 2.6, 0, Math.PI * 2); ctx.fill()
    }
  }
  ctx.globalAlpha = 1
  if (now > nextMeteor) {
    // Sternenwinter: Sternschnuppen fallen fast ununterbrochen, golden statt bläulich
    nextMeteor = now + (winter.value.active ? 900 + Math.random() * 1400 : 5000 + Math.random() * 9000)
    const a = 0.35 + Math.random() * 0.5
    meteor = { x: Math.random() * w * 0.8, y: Math.random() * h * 0.4, vx: Math.cos(a) * 0.9, vy: Math.sin(a) * 0.9, t0: now }
  }
  if (meteor) {
    const age = now - meteor.t0
    if (age > 900) meteor = null
    else {
      const k = age / 900, x = meteor.x + meteor.vx * age, y = meteor.y + meteor.vy * age
      const g = ctx.createLinearGradient(x, y, x - meteor.vx * 140, y - meteor.vy * 140)
      if (winter.value.active) { g.addColorStop(0, `rgba(255,246,214,${0.95 * (1 - k)})`); g.addColorStop(0.4, `rgba(255,215,106,${0.5 * (1 - k)})`); g.addColorStop(1, 'rgba(255,155,230,0)') }
      else { g.addColorStop(0, `rgba(255,255,255,${0.9 * (1 - k)})`); g.addColorStop(1, 'rgba(160,200,255,0)') }
      ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - meteor.vx * 140, y - meteor.vy * 140); ctx.stroke(); ctx.lineWidth = 1
    }
  }

  }
  // Sonne: Kern, Korona, langsam rotierende Strahlen
  const sun = toScreen({ x: 0, y: 0 }, w, h)
  const sr = 40 * cam.zoom
  if (!threeOn) {
  ctx.globalCompositeOperation = 'lighter'
  const corona = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sr * 7)
  corona.addColorStop(0, 'rgba(255,240,210,0.95)'); corona.addColorStop(0.12, 'rgba(255,190,90,0.7)')
  corona.addColorStop(0.35, 'rgba(255,110,40,0.18)'); corona.addColorStop(1, 'transparent')
  ctx.fillStyle = corona
  ctx.beginPath(); ctx.arc(sun.x, sun.y, sr * 7, 0, Math.PI * 2); ctx.fill()
  ctx.save(); ctx.translate(sun.x, sun.y); ctx.rotate(now / 40000)
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6)
    const len = sr * (3.2 + Math.sin(now / 1800 + i * 1.7) * 0.8)
    const rg = ctx.createLinearGradient(0, 0, len, 0)
    rg.addColorStop(0, 'rgba(255,210,140,0.22)'); rg.addColorStop(1, 'transparent')
    ctx.fillStyle = rg
    ctx.beginPath(); ctx.moveTo(0, -sr * 0.08); ctx.lineTo(len, 0); ctx.lineTo(0, sr * 0.08); ctx.fill()
  }
  ctx.restore()
  // Brodelnde Oberfläche: helle Flecken wandern über die Scheibe
  ctx.save(); ctx.beginPath(); ctx.arc(sun.x, sun.y, sr * 0.62, 0, Math.PI * 2); ctx.clip()
  for (let i = 0; i < 7; i++) {
    const a = now / (5000 + i * 900) + i * 2.1, d = sr * 0.35 * Math.sin(now / 3000 + i)
    const gx = sun.x + Math.cos(a) * d, gy = sun.y + Math.sin(a) * d
    const gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, sr * 0.3)
    gg.addColorStop(0, 'rgba(255,255,230,0.35)'); gg.addColorStop(1, 'rgba(255,200,120,0)')
    ctx.fillStyle = gg; ctx.fillRect(sun.x - sr, sun.y - sr, sr * 2, sr * 2)
  }
  ctx.restore()
  // Protuberanzen: leuchtende Bögen am Rand
  ctx.strokeStyle = 'rgba(255,150,70,0.5)'; ctx.lineWidth = Math.max(1, sr * 0.05)
  for (let i = 0; i < 3; i++) {
    const a = now / 20000 + i * 2.1, h0 = 0.25 + 0.15 * Math.sin(now / 1500 + i * 3)
    ctx.beginPath(); ctx.arc(sun.x + Math.cos(a) * sr * 0.66, sun.y + Math.sin(a) * sr * 0.66, sr * h0, a - 1.6, a + 1.6); ctx.stroke()
  }
  // Linsenreflex: waagerechter Lichtstreif und Geisterkreise zur Bildmitte
  if (sun.x > -sr * 4 && sun.x < w + sr * 4 && sun.y > -sr * 4 && sun.y < h + sr * 4) {
    const fl = ctx.createLinearGradient(sun.x - w * 0.6, 0, sun.x + w * 0.6, 0)
    fl.addColorStop(0, 'rgba(120,170,255,0)'); fl.addColorStop(0.5, 'rgba(200,220,255,0.28)'); fl.addColorStop(1, 'rgba(120,170,255,0)')
    ctx.fillStyle = fl; ctx.fillRect(sun.x - w * 0.6, sun.y - Math.max(1, sr * 0.025), w * 1.2, Math.max(2, sr * 0.05))
    const vx = w / 2 - sun.x, vy = h / 2 - sun.y
    for (const [k, rad, col] of [[0.5, 0.25, '140,200,255'], [0.8, 0.12, '255,170,220'], [1.25, 0.4, '160,255,210']] as const) {
      const gx = sun.x + vx * k, gy = sun.y + vy * k, rr2 = sr * rad * 2
      const gg = ctx.createRadialGradient(gx, gy, rr2 * 0.6, gx, gy, rr2)
      gg.addColorStop(0, `rgba(${col},0)`); gg.addColorStop(0.85, `rgba(${col},0.07)`); gg.addColorStop(1, `rgba(${col},0)`)
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(gx, gy, rr2, 0, Math.PI * 2); ctx.fill()
    }
  }
  ctx.globalCompositeOperation = 'source-over'
  }

  // Planetenbahnen (hauchdünn) und Planeten mit Atmosphäre
  ctx.lineWidth = 1
  for (const p of sys.planets) {
    ctx.strokeStyle = 'rgba(140,170,255,0.07)'
    ctx.beginPath(); ctx.ellipse(sun.x, sun.y, p.orbitRadius * cam.zoom, p.orbitRadius * cam.zoom * tk(), 0, 0, Math.PI * 2); ctx.stroke()
    const s = toScreen(planetPos(p, simTime), w, h)
    const pr = Math.max(3, p.size * cam.zoom * 1.4)
    if (!threeOn) {
      // Leuchtschweif auf der Bahn hinter dem Planeten
      const pa = Math.atan2(s.y - sun.y, s.x - sun.x), rad = p.orbitRadius * cam.zoom
      const pf = planetPos(p, simTime + HOUR * 6); let da = Math.atan2(pf.y, pf.x) - pa; if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI; const dir = Math.sign(da) || 1
      ctx.lineWidth = Math.max(1, pr * 0.35)
      for (let i = 0; i < 10; i++) {
        ctx.strokeStyle = p.color + Math.round((1 - i / 10) * 70).toString(16).padStart(2, '0')
        const a0 = pa - dir * i * 0.07, a1 = pa - dir * (i + 1) * 0.07
        ctx.beginPath(); ctx.arc(sun.x, sun.y, rad, Math.min(a0, a1), Math.max(a0, a1)); ctx.stroke()
      }
      ctx.lineWidth = 1
    }
    if (threeOn) { const wp = planetPos(p, simTime); framePlanets.push({ id: p.id, x: wp.x, y: wp.y, r: pr / cam.zoom, color: p.color }) }
    else {
    const atm = ctx.createRadialGradient(s.x, s.y, pr * 0.8, s.x, s.y, pr * 2.2)
    atm.addColorStop(0, p.color + '66'); atm.addColorStop(1, 'transparent')
    ctx.fillStyle = atm
    ctx.beginPath(); ctx.arc(s.x, s.y, pr * 2.2, 0, Math.PI * 2); ctx.fill()
    // Tag-/Nachtseite: Licht kommt von der Sonne
    const la = Math.atan2(sun.y - s.y, sun.x - s.x)
    const pg = ctx.createRadialGradient(s.x + Math.cos(la) * pr * 0.45, s.y + Math.sin(la) * pr * 0.45, pr * 0.1, s.x, s.y, pr)
    pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.3, p.color); pg.addColorStop(1, '#05060f')
    ctx.fillStyle = pg
    ctx.beginPath(); ctx.arc(s.x, s.y, pr, 0, Math.PI * 2); ctx.fill()
    // Ringe um die großen Planeten
    if (p.size >= 13) {
      ctx.strokeStyle = p.color + '88'; ctx.lineWidth = Math.max(1, pr * 0.12)
      ctx.beginPath(); ctx.ellipse(s.x, s.y, pr * 1.9, pr * 0.55, -0.35, 0, Math.PI * 2); ctx.stroke()
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = Math.max(0.5, pr * 0.05)
      ctx.beginPath(); ctx.ellipse(s.x, s.y, pr * 1.6, pr * 0.46, -0.35, 0, Math.PI * 2); ctx.stroke()
      ctx.lineWidth = 1
    }
    }
    if (cam.zoom > 0.35) {
      const nm = tl(p.name).toUpperCase(), ny = s.y + pr + 13
      queueLabel(5, () => ({ x: s.x - nm.length * 3.6, y: ny - 10, w: nm.length * 7.2, h: 13, draw: () => {
        ctx.fillStyle = 'rgba(200,210,240,0.55)'; ctx.font = '500 10px "Inter", system-ui'; ctx.textAlign = 'center'
        ctx.fillText(nm, s.x, ny)
      } }))
    }
  }

  // Asteroidengürtel: weiche, leuchtende Partikel
  ctx.globalCompositeOperation = 'lighter'
  for (const a of asteroids) {
    const ang = a.a + simTime / (HOUR * 200)
    const s = toScreen({ x: Math.cos(ang) * a.r, y: Math.sin(ang) * a.r }, w, h)
    if (s.x < -5 || s.y < -5 || s.x > w + 5 || s.y > h + 5) continue
    ctx.globalAlpha = 0.35
    ctx.fillStyle = beltColor[a.belt.resource]
    ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(0.6, a.s * cam.zoom * 0.9), 0, Math.PI * 2); ctx.fill()
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  drawZones(ctx, sun, w, h)
  if (travelRings.value) drawTravelRings(ctx, w, h)
  // Leerensturm
  const storm = stormAt(simTime)
  if (storm.active) drawStorm(ctx, storm.angle, sun, now)

  // Handelsstationen
  for (const st of sys.stations) {
    const s = toScreen(st.pos, w, h)
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(now / 3000)
    ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 1.5
    ctx.strokeRect(-8, -8, 16, 16)
    ctx.rotate(Math.PI / 4); ctx.strokeRect(-6, -6, 12, 12)
    ctx.restore()
    queueLabel(20, () => ({ x: s.x - st.name.length * 3.4, y: s.y + 11, w: st.name.length * 6.8, h: 14, draw: () => {
      ctx.fillStyle = '#7dffb0'; ctx.font = '11px Inter, system-ui'; ctx.textAlign = 'center'
      ctx.fillText(tl(st.name), s.x, s.y + 22)
    } }))
  }

  // Eigene Außenposten: kleiner Satellit in der Farbe des Gürtel-Rohstoffs
  for (const o of props.outposts ?? []) {
    const wp = outpostPos(props.myId, o.belt, sys.belts), b = sys.belts.find((x) => x.id === o.belt)
    if (!wp || !b) continue
    const s = toScreen(wp, w, h), col = b.resource === 'erz' ? '#ffb36a' : b.resource === 'kristall' ? '#7fe3ff' : '#ff8ae0'
    ctx.save(); ctx.translate(s.x, s.y)
    ctx.shadowColor = col; ctx.shadowBlur = 12
    ctx.fillStyle = 'rgba(8,12,30,0.85)'; ctx.strokeStyle = col; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.rotate(now / 4000)
    ctx.fillStyle = col; ctx.globalAlpha = 0.85
    ctx.fillRect(-15, -2.5, 8, 5); ctx.fillRect(7, -2.5, 8, 5)
    ctx.globalAlpha = 1; ctx.shadowBlur = 0
    ctx.restore()
    // Besatzung: stationierte eigene Schiffe, dazu ein Schutzring
    const garrison = (props.fleets ?? []).filter((f) => f.target === outpostId(props.myId, o.belt) && f.status === 'stationed').reduce((a, f) => a + countUnits(f.ships), 0)
    if (garrison) {
      ctx.save(); ctx.strokeStyle = 'rgba(125,255,176,0.75)'; ctx.lineWidth = 1.4; ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 8
      ctx.beginPath(); ctx.arc(s.x, s.y, 11, 0, Math.PI * 2); ctx.stroke(); ctx.restore()
    }
    const label = `${tl(`Außenposten · Stufe ${o.level}`)}${o.stock ? ` · ${tl(`Vorrat ${o.stock >= 1000 ? Math.round(o.stock / 1000) + ' k' : Math.round(o.stock)}`)}` : ''}${garrison ? ` · 🛡 ${garrison}` : ''}`
    queueLabel(22, () => ({ x: s.x - label.length * 3, y: s.y + 10, w: label.length * 6, h: 14, draw: () => {
      ctx.fillStyle = col; ctx.font = '600 10.5px Inter, system-ui'; ctx.textAlign = 'center'
      ctx.fillText(label, s.x, s.y + 20)
    } }))
  }

  // Fremde Außenposten und die der Herde
  for (const o of props.pubOutposts ?? []) {
    if (o.owner === props.myId) continue
    const owner = props.players.find((c) => c.id === o.owner)
    if (!owner || isCloaked(owner)) continue
    const b = sys.belts.find((x) => x.id === o.belt)
    if (!b) continue
    const ally = isAlly(owner)
    const s = toScreen(o.pos, w, h), col = ally ? '#7dffb0' : '#ff9a9a'
    ctx.save(); ctx.translate(s.x, s.y)
    ctx.shadowColor = col; ctx.shadowBlur = 8
    ctx.fillStyle = 'rgba(8,12,30,0.85)'; ctx.strokeStyle = col; ctx.lineWidth = 1.3
    ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    ctx.rotate(now / 5000)
    ctx.fillStyle = col; ctx.globalAlpha = 0.7
    ctx.fillRect(-13, -2, 7, 4); ctx.fillRect(6, -2, 7, 4)
    ctx.restore()
    if (cam.zoom >= 0.5 || selOutpost.value?.id === o.id) {
      const label = `${o.ownerName} · ${tl(`Außenposten ${o.level}`)}`
      queueLabel(21, () => ({ x: s.x - label.length * 3, y: s.y + 9, w: label.length * 6, h: 14, draw: () => {
        ctx.fillStyle = col; ctx.globalAlpha = 0.85; ctx.font = '600 10px Inter, system-ui'; ctx.textAlign = 'center'
        ctx.fillText(label, s.x, s.y + 19); ctx.globalAlpha = 1
      } }))
    }
  }
  if (selOutpost.value) {
    const s = toScreen(selOutpost.value.pos, w, h)
    ctx.save(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.setLineDash([3, 4]); ctx.lineWidth = 1.2
    ctx.beginPath(); ctx.arc(s.x, s.y, 14 + Math.sin(now / 300) * 1.5, 0, Math.PI * 2); ctx.stroke(); ctx.restore()
  }

  // Routen
  drawRoute(ctx, meRef.value, simTime, w, h, 24, 'rgba(255,215,106,0.5)')
  if (selected.value && selected.value.id !== meRef.value.id) {
    drawRoute(ctx, selected.value, simTime, w, h, 24, 'rgba(255,255,255,0.45)')
  }

  // Schwarmresonanz: Reichweite und Lichtbänder zu Verbündeten in der Nähe
  if (props.myHerdId) {
    const me = meRef.value
    const mp = colossusPos(me, simTime)
    const ms = toScreen(mp, w, h)
    ctx.strokeStyle = 'rgba(125,255,176,0.12)'; ctx.setLineDash([3, 8])
    ctx.beginPath(); ctx.ellipse(ms.x, ms.y, RESONANCE_RANGE * cam.zoom, RESONANCE_RANGE * cam.zoom * tk(), 0, 0, Math.PI * 2); ctx.stroke()
    ctx.setLineDash([])
    for (const a of props.players) {
      if (!isAlly(a)) continue
      const ap = colossusPos(a, simTime)
      if (Math.hypot(ap.x - mp.x, ap.y - mp.y) > RESONANCE_RANGE) continue
      const as = toScreen(ap, w, h)
      const pulse = 0.35 + 0.25 * Math.sin(now / 400)
      const grad = ctx.createLinearGradient(ms.x, ms.y, as.x, as.y)
      grad.addColorStop(0, `rgba(255,215,106,${pulse})`); grad.addColorStop(1, `rgba(125,255,176,${pulse})`)
      ctx.strokeStyle = grad; ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(ms.x, ms.y); ctx.lineTo(as.x, as.y); ctx.stroke()
      // wandernder Lichtpunkt
      const k = (now / 1200) % 1
      ctx.fillStyle = '#d8ffe9'
      ctx.beginPath(); ctx.arc(ms.x + (as.x - ms.x) * k, ms.y + (as.y - ms.y) * k, 2.5, 0, Math.PI * 2); ctx.fill()
      ctx.lineWidth = 1
    }
  }

  // Kolosse
  drawGate(ctx, now, w, h)
  if (props.rift) drawRift(ctx, now, w, h)
  drawFields(ctx, now, w, h)
  swarmActive.value = eventAt(simTime)?.key === 'piratenschwarm'
  huntIdNow = huntTarget()?.id ?? null
  for (const c of allColossi.value) { filterDim = !filterHit(c); const dim = filterDim || isLockedWild(c); if (dim) ctx.globalAlpha = filterDim ? 0.16 : 0.38; drawColossus(ctx, c, simTime, w, h); if (dim) ctx.globalAlpha = 1 }
  filterDim = false
  drawHuntCompass(ctx, w, h)
  drawHerdTarget(ctx, w, h)
  flushLabels()
  if (threeOn) map3d.value!.render({ w, h, camX: cam.x, camY: cam.y, zoom: cam.zoom, tilt: TILT, planets: framePlanets, bodies: frameBodies })

  // Flotten
  for (const f of props.fleets ?? []) {
    const home = colossiById.value.get(f.owner) ?? null
    if (!home && !f.from) continue
    // Stationierte Verstärkung schwebt neben dem bewachten Koloss
    const guarded = f.status === 'stationed' ? colossiById.value.get(f.target) ?? null : null
    if (guarded) {
      const g = toScreen(colossusPos(guarded, simTime), w, h), a = now / 1400
      ctx.strokeStyle = 'rgba(125,255,176,0.55)'; ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.arc(g.x, g.y, 22, a, a + Math.PI * 1.2); ctx.stroke()
      ctx.fillStyle = '#7dffb0'; ctx.beginPath(); ctx.arc(g.x + Math.cos(a) * 22, g.y + Math.sin(a) * 22, 3, 0, Math.PI * 2); ctx.fill()
      continue
    }
    if (f.status === 'stationed' && f.targetKind === 'point') {
      // Geparkt: Anker mit kreisenden Schiffen am Parkpunkt
      const p = toScreen(f.point, w, h), a = now / 1800
      ctx.save(); ctx.strokeStyle = 'rgba(125,255,176,0.6)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 5]); ctx.beginPath(); ctx.arc(p.x, p.y, 17, a, a + Math.PI * 1.6); ctx.stroke(); ctx.setLineDash([])
      if (selFleetId.value === f.id) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.6; ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(p.x, p.y, 22 + Math.sin(now / 220) * 1.5, 0, Math.PI * 2); ctx.stroke() }
      const sh0 = (f.ships ?? {}) as Partial<Record<ShipKey, number>>, ks = SHIP_ORDER.filter((k) => (sh0[k] ?? 0) > 0), ld: ShipKey = ks.length ? ks[ks.length - 1] : 'jaeger'
      ctx.translate(p.x, p.y); ctx.rotate(-Math.PI / 2 + Math.sin(now / 1500) * 0.1); drawShip(ctx, ld, 6, now, '#7dffb0'); ctx.restore()
      continue
    }
    const { pos, to, hidden } = fleetPos(f, home, simTime)
    if (hidden) continue   // gerade hinter dem Sprungtor
    const s = toScreen(pos, w, h), e = toScreen(to, w, h)
    const mine = f.owner === props.myId
    const friendly = mine || f.mission === 'defend' || !!f.sonar
    const color = f.sonar ? '#ffe39a' : f.mission === 'defend' && f.status !== 'returning' ? '#7dffb0' : mine
      ? (f.status === 'returning' ? '#7dffb0' : f.mission === 'scout' ? '#7fe3ff' : f.mission === 'expedition' ? '#c9b6ff' : '#ffb36a')
      : f.owner.startsWith('npc:') ? '#ff3ad0' : '#ff4a4a'
    // Eigene Flotten: kräftigere Linie (Hinflug gepunktet, Rückflug gestrichelt) mit Pfeilspitze am Ziel
    ctx.save()
    ctx.strokeStyle = color; ctx.globalAlpha = mine ? 0.62 : 0.35; ctx.lineWidth = mine ? 1.6 : 1; ctx.setLineDash(f.status === 'returning' ? [7, 4] : [2, 5])
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.stroke()
    ctx.setLineDash([])
    if (mine && Math.hypot(e.x - s.x, e.y - s.y) > 40) {
      const aa = Math.atan2(e.y - s.y, e.x - s.x), ax = e.x - Math.cos(aa) * 12, ay = e.y - Math.sin(aa) * 12
      ctx.globalAlpha = 0.85; ctx.fillStyle = color
      ctx.beginPath(); ctx.moveTo(ax + Math.cos(aa) * 7, ay + Math.sin(aa) * 7); ctx.lineTo(ax - Math.cos(aa) * 3 + Math.sin(aa) * 5, ay - Math.sin(aa) * 3 - Math.cos(aa) * 5); ctx.lineTo(ax - Math.cos(aa) * 3 - Math.sin(aa) * 5, ay - Math.sin(aa) * 3 + Math.cos(aa) * 5); ctx.closePath(); ctx.fill()
    }
    ctx.restore()
    const ang = Math.atan2(e.y - s.y, e.x - s.x)
    if (selFleetId.value === f.id) { ctx.save(); ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6; ctx.shadowColor = color; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(s.x, s.y, 15 + Math.sin(now / 220) * 1.5, 0, Math.PI * 2); ctx.stroke(); ctx.restore() }
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(ang)
    // Formation: das größte Schiff führt, zwei Begleiter dahinter
    const sh = (f.ships ?? {}) as Partial<Record<ShipKey, number>>
    const kinds = SHIP_ORDER.filter((k) => (sh[k] ?? 0) > 0)
    const lead: ShipKey = kinds.length ? kinds[kinds.length - 1] : 'jaeger'
    const wing: ShipKey = kinds.length ? kinds[0] : 'jaeger'
    const many = kinds.reduce((a, k) => a + (sh[k] ?? 0), 0) > 1 || !kinds.length
    drawTrail(ctx, 16, 1.6, color)
    drawShip(ctx, lead, lead === 'leviathan' || lead === 'tragwal' ? 7.5 : 6, now, color)
    if (many) for (const dy of [-6, 6]) { ctx.save(); ctx.translate(-8, dy); drawTrail(ctx, 9, 1, color); drawShip(ctx, wing, 3.8, now, color); ctx.restore() }
    ctx.restore()
    if (!friendly) {
      ctx.strokeStyle = '#ff4a4a'
      ctx.beginPath(); ctx.arc(e.x, e.y, 10 + Math.sin(now / 150) * 3, 0, Math.PI * 2); ctx.stroke()
    }
    // Zeitmarke am Ziel: bei Angriffen "Einschlag" (Kampfbeginn), sonst "Ankunft" bzw. "Heimkehr", mit Uhrzeit
    if (!f.sonar && f.status !== 'stationed' && (cam.zoom > 0.3 || mine || !friendly) && f.nextAt > gameNow()) {
      const hit = !friendly || (mine && f.status === 'outbound' && (f.mission ?? 'attack') === 'attack')
      const txt = (hit ? '⚔ ' : '') + fmtDur(f.nextAt - gameNow()) + ' · ' + fmtClock(f.nextAt)
      const lc = color, lx = e.x, ly = e.y + 22
      queueLabel(hit && !friendly ? 80 : 25, () => ({ x: lx - txt.length * 2.9, y: ly - 10, w: txt.length * 5.8, h: 12, draw: () => {
        ctx.save(); ctx.font = '600 10px Inter, system-ui'; ctx.textAlign = 'center'; ctx.fillStyle = lc; ctx.globalAlpha = 0.95; ctx.fillText(txt, lx, ly); ctx.restore()
      } }))
    }
  }

  // Gew?hlter Parkpunkt
  if (parkSpot.value) {
    const p = toScreen(parkSpot.value, w, h), k = 1 + Math.sin(now / 300) * 0.08
    ctx.save(); ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 1.6; ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 10
    ctx.beginPath(); ctx.arc(p.x, p.y, 14 * k, 0, Math.PI * 2); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(p.x - 20, p.y); ctx.lineTo(p.x - 8, p.y); ctx.moveTo(p.x + 8, p.y); ctx.lineTo(p.x + 20, p.y); ctx.moveTo(p.x, p.y - 20); ctx.lineTo(p.x, p.y - 8); ctx.moveTo(p.x, p.y + 8); ctx.lineTo(p.x, p.y + 20); ctx.stroke(); ctx.restore()
  }
  flushLabels()
  // Abfangkurs
  const ic = interceptInfo.value
  if (ic) {
    const a = toScreen(ic.from, w, h), b = toScreen(ic.point, w, h)
    ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
    ctx.beginPath(); ctx.arc(b.x, b.y, 8 + Math.sin(now / 200) * 2, 0, Math.PI * 2); ctx.stroke()
  }
  // Schwebender Staub im Vordergrund (starke Parallaxe = Tiefe)
  if (!threeOn) {
    ctx.fillStyle = 'rgba(200,215,255,0.35)'
    for (const d of dust) {
      const x = (((d.x * w * 1.2 - cam.x * cam.zoom * 1.4 * d.v + now * 0.004 * d.v) % (w * 1.2)) + w * 1.2) % (w * 1.2) - w * 0.1
      const y = (((d.y * h * 1.2 - cam.y * cam.zoom * 1.4 * d.v) % (h * 1.2)) + h * 1.2) % (h * 1.2) - h * 0.1
      ctx.globalAlpha = 0.25 + 0.25 * d.v
      ctx.beginPath(); ctx.arc(x, y, d.s, 0, Math.PI * 2); ctx.fill()
    }
    ctx.globalAlpha = 1
  }
  // Jahreswechsel: Feuerwerk über der Karte (auch über der 3D-Karte, das Canvas liegt darüber)
  fireworks.draw(ctx, w, h, now, fireworksShown(simTime))
  newYearGreeting(simTime)

  raf = requestAnimationFrame(frame)
}

function onDown(e: PointerEvent) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, zoom: cam.zoom, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 }
    drag = null
  } else {
    drag = { x: e.clientX, y: e.clientY, moved: false }
  }
}
function onMove(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    cam.zoom = clampZoom(pinch.zoom * ((Math.hypot(a.x - b.x, a.y - b.y) || 1) / pinch.d))
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2
    cam.x -= (mx - pinch.mx) / cam.zoom; cam.y -= (my - pinch.my) / (cam.zoom * tk())
    pinch.mx = mx; pinch.my = my
    return
  }
  if (!drag) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
  cam.x -= dx / cam.zoom; cam.y -= dy / (cam.zoom * tk())
  drag.x = e.clientX; drag.y = e.clientY
}
function onCancel(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinch = null
  drag = null
}
function onUp(e: PointerEvent) {
  const wasPinch = !!pinch
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinch = null
  if (wasPinch) {
    if (pointers.size === 1) { const [p] = [...pointers.values()]; drag = { x: p.x, y: p.y, moved: true } } else drag = null
    return
  }
  if (drag && !drag.moved && canvas.value) {
    const r = canvas.value.getBoundingClientRect()
    const wp = toWorld(e.clientX - r.left, e.clientY - r.top, r.width, r.height)
    selInfo.value = null
    // Flotten antippen (kleine Schiffe, deshalb mit großzügigem Radius)
    {
      const cx = e.clientX - r.left, cy = e.clientY - r.top
      let hit: string | null = null, hd = e.pointerType === 'touch' ? 30 : 22
      for (const f of props.fleets ?? []) {
        if (f.status === 'stationed' && f.targetKind !== 'point') continue
        const hm = allColossi.value.find((c) => c.id === f.owner) ?? null
        if (!hm && !f.from) continue
        const fp = f.status === 'stationed' ? { pos: f.point, hidden: false } : fleetPos(f, hm, simTime)
        if (fp.hidden) continue
        const sp = toScreen(fp.pos, r.width, r.height)
        const d = Math.hypot(sp.x - cx, sp.y - cy)
        if (d < hd) { hd = d; hit = f.id }
      }
      selFleetId.value = null
      if (hit) { drag = null; selected.value = null; selField.value = null; selOutpost.value = null; selPlanet.value = null; selFleetId.value = hit; return }
    }
    if (parkMode.value) {
      parkMode.value = false
      if (Math.hypot(wp.x, wp.y) <= PARK_RADIUS) { drag = null; selected.value = null; selField.value = null; selOutpost.value = null; selPlanet.value = null; parkSpot.value = { x: Math.round(wp.x), y: Math.round(wp.y) } }
      return
    }
    parkSpot.value = null
    if (props.rift) { const rs = riftScreen(r.width, r.height); if (Math.hypot(rs.x - (e.clientX - r.left), rs.y - (e.clientY - r.top)) < 30) { drag = null; selected.value = null; emit('rift'); return } }
    // Tr?mmer und Beute liegen oft direkt neben oder unter einem Koloss: das kleine Feld hat Vorrang vor dem gro?en K?rper
    {
      let bf0: MapField | null = null, bfd0 = (e.pointerType === 'touch' ? 36 : 26) / cam.zoom
      for (const fl of mapFields.value) { const d = Math.hypot(fl.pos.x - wp.x, fl.pos.y - wp.y); if (d < bfd0) { bf0 = fl; bfd0 = d } }
      if (bf0) { drag = null; selected.value = null; selOutpost.value = null; selPlanet.value = null; selField.value = bf0; return }
    }
    let best: Colossus | null = null, bestD = 40 / cam.zoom
    for (const c of allColossi.value) {
      if (isCloaked(c) && c.id !== props.myId) continue
      const p = colossusPos(c, simTime)
      const d = Math.hypot(p.x - wp.x, p.y - wp.y)
      if (d < bestD) { best = c; bestD = d }
    }
    // Kein Koloss getroffen: Feld antippen?
    if (!best) {
      let bf: MapField | null = null, bfd = 26 / cam.zoom
      for (const fl of mapFields.value) { const d = Math.hypot(fl.pos.x - wp.x, fl.pos.y - wp.y); if (d < bfd) { bf = fl; bfd = d } }
      if (bf) { drag = null; selected.value = null; selOutpost.value = null; selField.value = bf; return }
    }
    // Außenposten antippen (eigene, Herde, fremde)
    if (!best) {
      let bo: OutpostPublic | null = null, bod = 26 / cam.zoom
      for (const o of props.pubOutposts ?? []) {
        const owner = props.players.find((c) => c.id === o.owner)
        if (!owner || (o.owner !== props.myId && isCloaked(owner))) continue
        const d = Math.hypot(o.pos.x - wp.x, o.pos.y - wp.y)
        if (d < bod) { bo = o; bod = d }
      }
      if (bo) { drag = null; selected.value = null; selField.value = null; selOutpost.value = bo; return }
    }
    selOutpost.value = null
    selField.value = null
    // Kein Koloss getroffen, aber das Sprungtor: Vorrh-12 öffnen
    if (!best && Math.hypot(GATE_SERAPH.x - wp.x, GATE_SERAPH.y - wp.y) < 30 / cam.zoom) { drag = null; selected.value = null; emit('gate'); return }
    selected.value = best
    // Kein Koloss getroffen: Planet antippen zeigt seine Besonderheit
    selPlanet.value = null
    if (!best) {
      let bp: Planet | null = null, bd = 34 / cam.zoom
      for (const pl of sys.planets) {
        const pp = planetPos(pl, simTime)
        const d = Math.hypot(pp.x - wp.x, pp.y - wp.y) - pl.size
        if (d < bd) { bp = pl; bd = d }
      }
      selPlanet.value = bp
    }
    selInfo.value = !best && !selPlanet.value ? infoAt(wp) : null
  }
  drag = null
}
function onKey(e: KeyboardEvent) {
  // Strg/Alt/Cmd gehören dem Browser (z. B. Strg + Minus zum Zoomen der Seite)
  if (e.ctrlKey || e.metaKey || e.altKey) return
  const step = (e.shiftKey ? 180 : 60) / cam.zoom
  if (e.key === 'Escape') { if (!(selected.value || selField.value || selOutpost.value || selPlanet.value || selFleetId.value || parkSpot.value || selInfo.value || parkMode.value)) return; selInfo.value = null; parkSpot.value = null; parkMode.value = false; selected.value = null; selField.value = null; selOutpost.value = null; selFleetId.value = null; selPlanet.value = null }
  else if (e.key === '0') cam.zoom = clampZoom(1)
  else if (e.key === 'ArrowLeft') cam.x -= step
  else if (e.key === 'ArrowRight') cam.x += step
  else if (e.key === 'ArrowUp') cam.y -= step / tk()
  else if (e.key === 'ArrowDown') cam.y += step / tk()
  else if (e.key === '+' || e.key === '=') cam.zoom = clampZoom(cam.zoom * 1.2)
  else if (e.key === '-') cam.zoom = clampZoom(cam.zoom / 1.2)
  else if (e.key === 'Home') focusMe()
  else if (e.key === 'f' || e.key === 'F') { if (!toggleStarSel()) return }
  else if (e.key === 'h' || e.key === 'H') { if (!nextMate()) return }
  else if (e.key === 'g' || e.key === 'G') { if (!nextFav()) return }
  else if (e.key === 'w' || e.key === 'W') { if (!focusWild()) return }
  else return
  e.preventDefault()
}
/** Zoomknöpfe für Handy und Maus (Faktor wie die Plus- und Minus-Taste). */
function zoomBy(f: number) { cam.zoom = clampZoom(cam.zoom * f) }
const legendOpen = ref(false)
/** Legende: Farben der Kolosse und Flottenlinien (wie auf der Karte gezeichnet). */
const LEGEND: { color: string; label: string }[] = [
  { color: '#ffd76a', label: 'Dein Koloss' }, { color: '#7dffc8', label: 'Spieler und Herde' }, { color: '#96c8ff', label: 'Wilde Wale' }, { color: '#ff783c', label: 'Uralte und Mutterschiff' },
  { color: '#ffb36a', label: 'Deine Angriffsflotte' }, { color: '#7fe3ff', label: 'Deine Drohnen' }, { color: '#c9b6ff', label: 'Deine Expedition' }, { color: '#7dffb0', label: 'Heimflug und Verstärkung' },
  { color: '#ff4a4a', label: 'Fremde Flotte' }, { color: '#ff3ad0', label: 'Piraten' }, { color: '#ffe39a', label: 'Sonar-Kontakt' },
]
/** Entfernung eines gemerkten Ziels zu dir (null, wenn es gerade nicht auf der Karte ist). */
function favDist(id: string): number | null { const c = colossiById.value.get(id) ?? props.players.find((x) => x.id === id); return c ? distTo(c) : null }
let favIdx = 0
/** Taste G: das nächste gemerkte Ziel anfliegen. */
function nextFav() { const l = favTargets.value; if (!l.length) return false; flyToId(l[favIdx++ % l.length].id); return true }
// Anfrage aus anderen Fenstern (z. B. „Nochmal angreifen“ im Bericht): Ziel anfliegen und auswählen
watch(focusRequest, (rq) => { if (rq) flyToId(rq.id) })
/** Kleinster Zoom: Das ganze System (Durchmesser 4000) passt auch auf ein schmales Handy (390 px). */
const MIN_ZOOM = 0.07
const clampZoom = (z: number) => Math.min(3, Math.max(MIN_ZOOM, z))
function onWheel(e: WheelEvent) {
  e.preventDefault()
  cam.zoom = clampZoom(cam.zoom * (e.deltaY < 0 ? 1.12 : 0.89))
}
/** Kamera auf den eigenen Koloss – in den freien Bereich neben bzw. über den Panels. */
function focusMe() {
  const p = colossusPos(meRef.value, simTime)
  const el = canvas.value
  const w = el?.clientWidth ?? 1000, h = el?.clientHeight ?? 800
  cam.zoom = w < 760 || h < 520 ? 1.0 : 1.2
  let sx = 0, sy = 0
  if (h <= 520) sx = w * 0.24             // Handy quer: Panel links
  else if (w < 760) sy = -h * 0.2          // Handy hoch: Panel unten
  else if (props.panelOpen) sx = 160      // PC: Panel links
  cam.x = p.x - sx / cam.zoom
  cam.y = p.y - sy / (cam.zoom * tk())
}
/** Missionen: Den nächsten Wal der passenden Stufe heranholen und auswählen, damit Anfänger nicht suchen müssen. */
function focusWild() {
  const lvl = Math.min(wildNextLevel(props.wildMax ?? 0), seraphTop.value)
  const me = colossusPos(meRef.value, simTime)
  const list = sys.colossi.filter((c) => wLevelOf(c) === lvl)
  const best = list.map((c) => ({ c, d: Math.hypot(colossusPos(c, simTime).x - me.x, colossusPos(c, simTime).y - me.y) })).sort((a, b) => a.d - b.d)[0]?.c
  if (!best) return false
  selInfo.value = null; parkSpot.value = null; selField.value = null; selOutpost.value = null; selFleetId.value = null; selPlanet.value = null
  const p = colossusPos(best, simTime)
  const el = canvas.value
  const w = el?.clientWidth ?? 1000, h = el?.clientHeight ?? 800
  cam.zoom = w < 760 || h < 520 ? 1.0 : 1.2
  let sx = 0, sy = 0
  if (h <= 520) sx = w * 0.24
  else if (w < 760) sy = -h * 0.2
  else if (props.panelOpen) sx = 160
  cam.x = p.x - sx / cam.zoom
  cam.y = p.y - sy / (cam.zoom * tk())
  selected.value = best
  return true
}
/** Kamera auf einen Koloss (z. B. eigene Kolonie) setzen, ohne ihn auszuwählen. */
function focusColony(id: string) {
  const c = sys.colossi.find((x) => x.id === id)
  if (!c) return false
  const p = colossusPos(c, simTime)
  const el = canvas.value
  const w = el?.clientWidth ?? 1000, h = el?.clientHeight ?? 800
  cam.zoom = w < 760 || h < 520 ? 1.0 : 1.2
  cam.x = p.x; cam.y = p.y
  return true
}
/** Suche: erst Spieler, dann Wale; Treffer anfliegen und auswählen. */
function runSearch() {
  const q = searchText.value.trim().toLowerCase()
  if (!q) return
  const list = allColossi.value.filter((c) => c.name.toLowerCase().includes(q) || (c.owner ?? '').toLowerCase().includes(q))
  list.sort((a, b) => Number(!!b.owner) - Number(!!a.owner) || (a.name.toLowerCase().startsWith(q) ? 0 : 1) - (b.name.toLowerCase().startsWith(q) ? 0 : 1))
  const c = list[0]
  searchMiss.value = !c
  if (!c) return
  const p = colossusPos(c, simTime), el = canvas.value
  const w = el?.clientWidth ?? 1000, h = el?.clientHeight ?? 800
  cam.zoom = w < 760 || h < 520 ? 1.0 : 1.2
  let sx = 0, sy = 0
  if (h <= 520) sx = w * 0.24
  else if (w < 760) sy = -h * 0.2
  else if (props.panelOpen) sx = 160
  cam.x = p.x - sx / cam.zoom
  cam.y = p.y - sy / (cam.zoom * tk())
  selInfo.value = null; parkSpot.value = null; selField.value = null; selOutpost.value = null; selFleetId.value = null; selPlanet.value = null
  selected.value = c
  huntOpen.value = false
}
/** Kamera auf einen Koloss setzen und ihn auswählen (Merkliste, Zuletzt, Herde, Suchtreffer). */
function flyTo(c: Colossus) {
  const p = colossusPos(c, simTime), el = canvas.value
  const w = el?.clientWidth ?? 1000, h = el?.clientHeight ?? 800
  cam.zoom = w < 760 || h < 520 ? 1.0 : 1.2
  let sx = 0, sy = 0
  if (h <= 520) sx = w * 0.24
  else if (w < 760) sy = -h * 0.2
  else if (props.panelOpen) sx = 160
  cam.x = p.x - sx / cam.zoom
  cam.y = p.y - sy / (cam.zoom * tk())
  selInfo.value = null; parkSpot.value = null; selField.value = null; selOutpost.value = null; selFleetId.value = null; selPlanet.value = null
  selected.value = c
  huntOpen.value = false
}
/** Merkliste und Zuletzt: Ziel per Kennung finden, sonst Hinweis (z. B. wenn der Wal gerade ausgeblendet ist). */
function flyToId(id: string) {
  const c = allColossi.value.find((x) => x.id === id) ?? props.players.find((x) => x.id === id)
  if (c) flyTo(c)
  else toast(tl('Ziel gerade nicht sichtbar'), tl('Der Wal ist ausgeblendet. Stelle unter „Jagd“ „Alle freigeschalteten“ ein.'), 'info', 3000)
}
/** Suchtreffer während des Tippens (höchstens 5), Spieler zuerst. */
const searchHits = computed(() => {
  const q = searchText.value.trim().toLowerCase()
  if (q.length < 2) return []
  return allColossi.value.filter((c) => c.id !== props.myId && (c.name.toLowerCase().includes(q) || (c.owner ?? '').toLowerCase().includes(q))).sort((a, b) => Number(!!b.owner) - Number(!!a.owner)).slice(0, 5)
})
/** Herdenmitglieder zum Anspringen (ohne dich selbst). */
const herdMates = computed(() => props.players.filter(isAlly).sort((a, b) => a.name.localeCompare(b.name)).slice(0, 8))
let mateIdx = 0
function nextMate() { const l = herdMates.value; if (!l.length) return false; flyTo(l[mateIdx++ % l.length]); return true }
/** Zonensprung: Innenreich, Außenreich oder Sonne. Die Kamera sitzt auf dem Strahl durch deinen Koloss. */
function flyZone(z: 'inner' | 'outer' | 'sun') {
  const p = colossusPos(meRef.value, simTime), a = Math.atan2(p.y, p.x)
  const r = z === 'sun' ? 0 : z === 'inner' ? SYSTEM_INNER * 0.6 : (SYSTEM_INNER + SYSTEM_RADIUS) / 2
  cam.zoom = clampZoom(z === 'sun' ? 0.5 : 0.3)
  cam.x = Math.cos(a) * r; cam.y = Math.sin(a) * r
  huntOpen.value = false
}
/** Merken, Entfernung und Vergleich für das gewählte Ziel. */
const cmpTarget = ref<Colossus | null>(null)
const distTo = (c: Colossus) => { const p = colossusPos(c, simTime), m = colossusPos(meRef.value, simTime); return Math.round(Math.hypot(p.x - m.x, p.y - m.y)) }
const selDist = computed(() => (selected.value && selected.value.id !== meRef.value.id ? distTo(selected.value) : 0))
const cmpInfo = computed(() => {
  const s = selected.value, o = cmpTarget.value
  if (!s || !o || o.id === s.id || s.id === meRef.value.id) return null
  const ds = selDist.value, dof = distTo(o)
  return { name: o.name, d: dof, diff: ds - dof, hs: ds / fleetSpeed, ho: dof / fleetSpeed }
})
function toggleStarSel() {
  const s = selected.value
  if (!s || s.id === meRef.value.id) return false
  const on = toggleFav(s.id, s.name)
  toast(on ? tl('★ Ziel gemerkt') : tl('Ziel nicht mehr gemerkt'), s.name, 'info', 1800)
  return true
}
function setCompare() { cmpTarget.value = selected.value && selected.value.id !== meRef.value.id ? selected.value : null }
/** Angriffe auf dich: Alarmzeichen in der Kopfleiste, Antippen wählt den ersten Angreifer. */
const alarms = computed(() => (props.fleets ?? []).filter((f) => !f.sonar && f.target === props.myId && f.owner !== props.myId && f.status === 'outbound' && f.mission !== 'defend' && f.mission !== 'scout').sort((a, b) => a.arriveAt - b.arriveAt))
function showAlarm() {
  const f = alarms.value[0]
  if (!f) return
  selected.value = null; selField.value = null; selOutpost.value = null; selPlanet.value = null; selInfo.value = null; parkSpot.value = null
  selFleetId.value = f.id
}
/** Karte zum Wochenwal fliegen und ihn auswählen. */
function focusWeekly() {
  const c = weeklyCol.value, p = colossusPos(c, simTime)
  const el = canvas.value
  const w = el?.clientWidth ?? 1000, h = el?.clientHeight ?? 800
  cam.zoom = w < 760 || h < 520 ? 1.0 : 1.2
  let sx = 0, sy = 0
  if (h <= 520) sx = w * 0.24
  else if (w < 760) sy = -h * 0.2
  else if (props.panelOpen) sx = 160
  cam.x = p.x - sx / cam.zoom
  cam.y = p.y - sy / (cam.zoom * tk())
  selInfo.value = null; parkSpot.value = null; selField.value = null; selOutpost.value = null; selFleetId.value = null; selPlanet.value = null
  selected.value = c
}
defineExpose({ focusMe, focusWild, focusColony, focusWeekly, clearSelection: () => { selInfo.value = null; parkSpot.value = null; parkMode.value = false; selected.value = null; selField.value = null; selOutpost.value = null; selFleetId.value = null } })
watch(selected, (s) => { emit('select', s); if (s && s.id !== meRef.value.id) pushRecent(s.id, s.name) })
function whoText(c: NonNullable<typeof selected.value>) {
  if (!c.owner) return tl(`Wilder Koloss · Stufe ${wildLevel(c)} (herrenlos)`)
  let w = tl(`Kommandant: ${c.owner}`)
  if (c.herz) w += ` · ${kolossTier(c.herz).icon} ${tl(kolossTier(c.herz).name)}, ${tl(`Herz ${c.herz}`)}`
  if (isNewbie(c, simNow.value)) w += ` · ${tl('🛡 Neulingsschutz')}`
  if (songActive(c, simNow.value)) w += ` · ${tl(`🎵 singt: ${SONGS[c.song!.key].name}`)}`
  return w
}
function resetTime() { timeScale.value = 1; previewOffset = 0; simTime = gameNow() }
// Zurück auf Echtzeit = auch zurück zum Jetzt-Zeitpunkt
watch(timeScale, (v) => { if (v === 1) resetTime() })

// v0.105 p1: Aenderungen an Daten, Fenstergroesse oder Auswahl wecken die Karte aus dem Ruhemodus
watch(() => [props.herdTarget, props.players, props.fleets, props.fields, props.outposts, props.pubOutposts, props.boss, props.bosses, props.tamed, props.myId, props.rift, props.panelOpen, selected.value, selField.value, selOutpost.value, selPlanet.value, selFleetId.value, saver.value, perfLevel.value], markDirty)
onMounted(() => { raf = requestAnimationFrame(frame); window.addEventListener('resize', markDirty, { passive: true }) })
onBeforeUnmount(() => { cancelAnimationFrame(raf); window.removeEventListener('resize', markDirty) })

function fmtOffset(ms: number) {
  const h = Math.floor(ms / HOUR), m = Math.floor((ms % HOUR) / 60_000)
  return h ? `${h} h ${m} min` : `${m} min`
}
const fmtTime = (t: number) => new Date(t).toLocaleString(intlLocale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div :class="['wrap', { picking: !!selected || !!selField || !!selOutpost || !!selPlanet || !!selFleet, offmap }]">
    <Map3D v-if="map3dOn && !offmap" ref="map3d" @failed="map3dOn = false; notify3dFailed()" />
    <canvas
      ref="canvas" tabindex="0" role="application" :aria-label="$t('Sternenkarte. Pfeiltasten verschieben, Plus und Minus zoomen, Pos1 springt zum eigenen Koloss.')"
      @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onCancel" @keydown="onKey"
      @wheel="onWheel"
    />
    <div class="km-sr-only" role="status" aria-live="polite" aria-atomic="true">{{ nearText }}</div>
    <header class="hud top">
      <div class="brand"><span class="logo">K</span><strong>KOLOSSMARK</strong><span class="sys">Seraph-7</span></div>
      <label class="prev" :title="$t('Spult nur die Karte vor, um Routen zu planen')">
        <Telescope :size="15" />
        <select v-model.number="timeScale">
          <option :value="1">{{ $t('Echtzeit') }}</option>
          <option :value="60">60×</option>
          <option :value="600">600×</option>
          <option :value="3600">3600×</option>
        </select>
      </label>
      <button v-if="timeScale !== 1 || Math.abs(previewMs) > 5000" @click="resetTime">{{ $t('Jetzt') }}</button>
      <button :class="['parkbtn', { on: parkMode }]" :aria-pressed="parkMode" :aria-label="$t('Parken')" :title="$t('Flotte im freien All parken: Punkt auf der Karte antippen')" @click="toggleParkMode"><Anchor :size="15" /></button>
      <span :class="['stormchip', { active: stormInfo.active }]" :title="stormInfo.tip">
        <CloudLightning :size="14" /> <span>{{ stormInfo.short }}</span>
      </span>
      <button v-if="weeklyLeft != null" :class="['weeklychip', { ready: weeklyLeft > 0 }]" :title="$t(`${weeklyCol.name}: heute noch ${weeklyLeft} von 3 Kämpfen. Antippen fliegt hin.`)" @click="focusWeekly">🐋 <span class="wkname">{{ $t('Wochenwal') }}</span> {{ weeklyLeft }}/3</button>
      <button v-if="alarms.length" type="button" class="alarmchip" role="status" :aria-label="$t(`${alarms.length} Angriffe auf dich, erster Einschlag ${fmtClock(alarms[0].arriveAt)}`)" :title="$t(`Erster Einschlag ${fmtClock(alarms[0].arriveAt)}. Antippen zeigt den Angreifer.`)" @click="showAlarm">⚠ <span class="alname">{{ $t(`${alarms.length} Angriffe`) }}</span><template v-if="alarms.length === 1"><span class="alname"> · {{ fmtClock(alarms[0].arriveAt) }}</span></template><span class="alnum">{{ alarms.length }}</span></button>
      <span v-if="eventInfo" :class="['eventchip', { active: eventInfo.active }]" :title="eventInfo.title">
        <span>{{ eventInfo.icon }}</span><span v-if="eventInfo.name" class="evname">{{ eventInfo.name }} ·</span><span class="evtime">{{ eventInfo.short }}</span>
      </span>
      <button v-if="winter.active" type="button" class="winterchip" :title="$t('Sternenwinter: Winterlichter fangen')" @click="winterTip">❄<span class="wname">{{ $t('Sternenwinter') }}</span></button>
      <i class="brk" aria-hidden="true" />
      <slot name="toolbar" />
    </header>
    <slot />
    <div v-if="Math.abs(previewMs) > 60_000" class="hud preview">
      <Telescope :size="15" /> {{ $t(`Vorschau ${previewMs > 0 ? '+' : '−'}${fmtOffset(Math.abs(previewMs))} · nur Anzeige`) }}
      <button @click="resetTime">{{ $t('Zurück zu jetzt') }}</button>
    </div>
    <div v-if="selPlanet && !selected" class="hud panel planet">
      <button class="close" :aria-label="$t('Schließen')" @click="selPlanet = null">×</button>
      <h3><span class="pdot" :style="{ background: selPlanet.color }" /> {{ $t(selPlanet.name) }}</h3>
      <template v-if="traitOf(selPlanet)">
        <p class="ptitle">{{ $t(traitOf(selPlanet)!.title) }}</p>
        <p class="plore">{{ $t(traitOf(selPlanet)!.lore) }}</p>
        <p class="peff">✦ {{ $t(traitOf(selPlanet)!.effect) }}</p>
      </template>
      <p class="orb">{{ $t(`Wirkt, wenn dein Koloss näher als ${PLANET_RANGE} Einheiten vorbeizieht. Gerade: ${planetNear} Einheiten`) }} <b v-if="planetNear <= PLANET_RANGE" class="inr">{{ $t('· in Reichweite!') }}</b></p>
      <p class="orb">{{ $t(`Umlauf ${Math.round(selPlanet.periodH)} h · Bahn ${Math.round(selPlanet.orbitRadius)}. Tipp: Mit der Vorschau (Fernrohr) siehst du, wann du ihm nahe kommst.`) }}</p>
    </div>
    <div v-if="selInfo && !selected && !selPlanet" class="hud panel planet">
      <button class="close" :aria-label="$t('Schließen')" @click="selInfo = null">×</button>
      <h3>{{ selInfo.title }}</h3>
      <p v-for="(l, i) in selInfo.lines" :key="i" class="plore">{{ l }}</p>
    </div>
    <div v-if="selField && !selected" class="hud panel big">
      <button class="close" :aria-label="$t('Schließen')" @click="selField = null">×</button>
      <h3>{{ selField.kind === 'comet' ? '☄' : '♻' }} {{ $t(selField.name) }}</h3>
      <slot name="field" :field="selField" />
    </div>
    <div v-if="parkMode" class="hud preview"><Anchor :size="15" /> {{ $t('Tippe auf einen Punkt im All, an dem deine Flotte warten soll') }} <button @click="parkMode = false">{{ $t('Abbrechen') }}</button></div>
    <div v-if="parkSpot && !selected && !selField && !selOutpost && !selFleet" class="hud panel big">
      <button class="close" :aria-label="$t('Schließen')" @click="parkSpot = null">✕</button>
      <h3>📍 {{ $t('Parkpunkt im All') }}</h3>
      <slot name="park" :spot="parkSpot" :close="() => (parkSpot = null)" />
    </div>
    <div v-if="selFleet && !selected && !selField && !selOutpost" class="hud panel big">
      <button class="close" :aria-label="$t('Schließen')" @click="selFleetId = null">×</button>
      <slot name="fleet" :fleet="selFleet" :close="() => (selFleetId = null)" />
    </div>
    <div v-if="selOutpost && !selected && !selField" class="hud panel big">
      <button class="close" :aria-label="$t('Schließen')" @click="selOutpost = null">×</button>
      <h3>🛰 {{ $t(`Außenposten · Stufe ${selOutpost.level}`) }}</h3>
      <slot name="outpost" :outpost="selOutpost" />
    </div>
    <div v-if="selected" class="hud panel big">
      <button class="close" :aria-label="$t('Schließen')" @click="selected = null">×</button>
      <h3>{{ selected.owner ? selected.name : $t(selected.name) }}</h3>
      <p class="who">{{ whoText(selected) }}</p>
      <div v-if="selected.id !== meRef.id" class="seltools">
        <button type="button" :class="['tbtn', { on: isFav(selected.id) }]" :aria-pressed="isFav(selected.id)" :title="$t('Merken (Taste F)')" @click="toggleStarSel">{{ isFav(selected.id) ? '★' : '☆' }} {{ $t('Merken') }}</button>
        <button type="button" :class="['tbtn', { on: cmpTarget?.id === selected.id }]" :aria-pressed="cmpTarget?.id === selected.id" :title="$t('Als Vergleichsziel festlegen, dann ein zweites Ziel antippen')" @click="setCompare">{{ $t('⇄ Vergleichen') }}</button>
      </div>
      <p v-if="selDist" class="orb">{{ $t(`Entfernung zu dir: ${selDist} E · etwa ${fmtDur(selDist / fleetSpeed * 3_600_000)} bei Tempo ${fleetSpeed}`) }}</p>
      <p v-if="cmpInfo" class="orb cmp" role="status">{{ cmpInfo.diff < 0 ? $t(`Gegenüber ${cmpInfo.name} (${cmpInfo.d} E): ${Math.abs(cmpInfo.diff)} E näher, ${fmtDur(Math.abs(cmpInfo.hs - cmpInfo.ho) * 3_600_000)} kürzer`) : $t(`Gegenüber ${cmpInfo.name} (${cmpInfo.d} E): ${Math.abs(cmpInfo.diff)} E weiter, ${fmtDur(Math.abs(cmpInfo.hs - cmpInfo.ho) * 3_600_000)} länger`) }}</p>
      <p class="orb">{{ $t(`Bahnradius ≈ ${Math.round(selected.baseRadius)} · Umlauf ${Math.abs(Math.round(selected.periodH))} h`) }}</p>
      <template v-if="selected.id !== meRef.id">
        <slot name="target" :target="selected">
          <p v-if="interceptInfo" class="hit" v-html="$tr(`Abfangkurs: ${interceptInfo.etaH.toFixed(1)} h<br />Ankunft: ${fmtTime(interceptInfo.time)}`)" />
          <p v-else class="miss">{{ $t('Kein Abfangen innerhalb von 72 h möglich.') }}</p>
        </slot>
      </template>
      <p v-else>{{ $t('Das ist dein Sternenkoloss.') }}</p>
    </div>
    <button v-if="seraphMax != null" :class="['huntbtn', { on: huntOpen }]" :title="$t(`Jagd: ${huntLabel}`)" :aria-label="$t(`Jagd: ${huntLabel}`)" :aria-expanded="huntOpen" @click="huntOpen = !huntOpen"><Target :size="17" /></button>
    <div v-if="huntOpen && seraphMax != null" class="hud huntmenu">
      <h4>{{ $t('Jagd') }}</h4>
      <form class="srch" role="search" @submit.prevent="runSearch">
        <input v-model="searchText" type="search" maxlength="40" :placeholder="$t('Name suchen …')" :aria-label="$t('Koloss oder Spieler suchen')" @input="searchMiss = false" />
        <button type="submit" :aria-label="$t('Suchen')"><Search :size="14" /></button>
      </form>
      <p v-if="searchMiss" class="hn" role="status">{{ $t('Nichts gefunden.') }}</p>
      <div v-if="searchHits.length" class="chips" role="list" :aria-label="$t('Suchtreffer')"><button v-for="c in searchHits" :key="c.id" type="button" role="listitem" @click="flyTo(c)">{{ c.owner ? c.name : $t(c.name) }}</button></div>
      <template v-if="favTargets.length"><div class="hl">{{ $t('Merkliste (Taste G):') }}</div><div class="chips" role="list"><button v-for="x in favTargets" :key="x.id" type="button" role="listitem" @click="flyToId(x.id)">★ {{ x.name }}<small v-if="favDist(x.id) != null"> · {{ favDist(x.id) }}</small></button></div></template>
      <template v-if="recentTargets.length"><div class="hl">{{ $t('Zuletzt:') }}</div><div class="chips" role="list"><button v-for="x in recentTargets" :key="x.id" type="button" role="listitem" @click="flyToId(x.id)">{{ x.name }}</button></div></template>
      <template v-if="herdMates.length"><div class="hl">{{ $t('Herde (Taste H):') }}</div><div class="chips" role="list"><button v-for="c in herdMates" :key="c.id" type="button" role="listitem" @click="flyTo(c)">{{ c.name }}</button></div></template>
      <div class="hl">{{ $t('Springen zu:') }}</div>
      <div class="chips"><button type="button" @click="flyZone('inner')">{{ $t('Innenreich') }}</button><button type="button" @click="flyZone('outer')">{{ $t('Außenreich') }}</button><button type="button" @click="flyZone('sun')">{{ $t('Sonne') }}</button></div>
      <div class="hl">{{ $t('Anzeigen:') }}</div>
      <div class="lvs"><button v-for="f in FILTERS" :key="f" :class="{ on: mapFilter === f }" :aria-pressed="mapFilter === f" style="width:auto;padding:6px 8px" @click="setMapFilter(f)">{{ filterName(f) }}</button></div>
      <button :class="{ on: hunt === 'auto' }" @click="setHunt('auto')">{{ $t('Automatisch') }}</button>
      <button :class="{ on: hunt === 'all' }" @click="setHunt('all')">{{ $t('Alle freigeschalteten') }}</button>
      <div class="hl">{{ $t('Nur diese Stufe:') }}</div>
      <div class="lvs"><button v-for="n in huntLevels" :key="n" :class="{ on: hunt === n }" :aria-pressed="hunt === n" :aria-label="$t(`Nur Stufe ${n}`)" @click="setHunt(n)">{{ n }}</button></div>
      <p class="hn">{{ wildNextLevel(wildMax ?? 0) > seraphTop ? $t(`Besiegt bis Stufe ${wildMax ?? 0}. Nächstes Ziel: Stufe ${wildNextLevel(wildMax ?? 0)} (in Vorrh-12). Höhere Wale erscheinen, sobald du sie freischaltest.`) : $t(`Besiegt bis Stufe ${wildMax ?? 0}. Nächstes Ziel: Stufe ${wildNextLevel(wildMax ?? 0)}. Höhere Wale erscheinen, sobald du sie freischaltest.`) }}</p>
    </div>
    <div class="zoomcol" role="group" :aria-label="$t('Karte zoomen')">
      <button type="button" :title="$t('Hineinzoomen (Taste +)')" :aria-label="$t('Hineinzoomen')" @click="zoomBy(1.4)"><ZoomIn :size="18" /></button>
      <button type="button" :title="$t('Herauszoomen (Taste -)')" :aria-label="$t('Herauszoomen')" @click="zoomBy(1 / 1.4)"><ZoomOut :size="18" /></button>
      <button type="button" :class="{ on: legendOpen }" :title="$t('Legende: Farben auf der Karte')" :aria-label="$t('Legende')" :aria-expanded="legendOpen" @click="legendOpen = !legendOpen"><Info :size="18" /></button>
    </div>
    <div v-if="legendOpen" class="hud legend" role="region" :aria-label="$t('Legende')">
      <h4>{{ $t('Legende') }}</h4>
      <ul><li v-for="x in LEGEND" :key="x.label"><i :style="{ background: x.color, boxShadow: '0 0 8px ' + x.color }" />{{ $t(x.label) }}</li></ul>
      <p>{{ $t('Gepunktete Linie: Hinflug. Gestrichelt: Rückflug. Die Zahl am Ziel ist die Ankunft.') }}</p>
    </div>
    <button class="gps" :title="$t('Zu meinem Koloss')" :aria-label="$t('Zu meinem Koloss')" @click="focusMe"><Crosshair :size="22" /></button>
    <button :class="['ringbtn', { on: travelRings }]" :aria-pressed="travelRings" :aria-label="$t('Reisezeit-Ringe')" :title="$t(`Reisezeit-Ringe: so weit fliegt eine Flotte in 1, 3 und 8 Stunden (Tempo ${fleetSpeed} E/h)`)" @click="toggleTravelRings"><Compass :size="20" /></button>
    <div class="hud zonechip" :title="$t(`Innenreich bis ${SYSTEM_INNER}, Außenreich bis ${SYSTEM_RADIUS} Einheiten von der Sonne. Das Außenreich hat eigene Planeten, Gürtel und Wale.`)"><span :class="['zi', { me: myZone === 'inner' }]"><i class="zd in" />{{ $t('Innenreich') }}</span><span :class="['zi', { me: myZone === 'outer' }]"><i class="zd out" />{{ $t('Außenreich') }}</span></div>
    <button class="mapmode" :title="map3dOn ? $t('Karte in 2D (spart Akku)') : $t('Karte in 3D')" :aria-label="map3dOn ? $t('Karte in 2D (spart Akku)') : $t('Karte in 3D')" @click="toggleMap3d">{{ map3dOn ? '2D' : '3D' }}</button>
    <div class="hud hint">{{ $t('Ziehen = verschieben · Mausrad/Zwei Finger = zoomen · Klick auf Koloss = Route & Abfangkurs') }}</div>
  </div>
</template>

<style scoped>
.wrap { position: fixed; inset: 0; background: #04050c; -webkit-user-select: none; user-select: none; -webkit-tap-highlight-color: transparent; }
.wrap :deep(input), .wrap :deep(textarea) { -webkit-user-select: text; user-select: text; }
canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
.huntbtn { position: absolute; right: 118px; bottom: 18px; z-index: 3; width: 40px; height: 36px; border-radius: 12px; display: grid; place-items: center; background: rgba(8,12,30,0.75) !important; border-color: rgba(125,255,176,0.5) !important; color: #8dffc0 !important; }
.huntbtn.on { box-shadow: 0 0 14px rgba(125,255,176,0.4); }
.huntmenu { max-height: calc(100% - 140px); overflow-y: auto; overscroll-behavior: contain; }
.huntmenu .chips { display: flex; flex-wrap: wrap; gap: 4px; }
.huntmenu .chips button { width: auto; padding: 5px 8px; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.seltools { display: flex; flex-wrap: wrap; gap: 6px; margin: 4px 0; }
.tbtn { font-size: 11.5px; padding: 4px 10px !important; border-radius: 999px !important; min-height: 30px; }
.tbtn.on { color: var(--gold) !important; border-color: rgba(255,215,106,0.6) !important; }
.cmp { color: #9fe8ff; }
.alarmchip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 9px !important; border-radius: 999px !important; font-size: 12px; color: #ffb0b0 !important; border-color: rgba(255,90,90,0.65) !important; background: rgba(120,20,30,0.45) !important; }
.alarmchip .alnum { display: none; }
@media (max-width: 760px) { .alarmchip .alname { display: none; } .alarmchip .alnum { display: inline; } }
.huntmenu { position: absolute; right: 118px; bottom: 62px; z-index: 5; width: 230px; display: grid; gap: 5px; padding: 10px; border-radius: 16px; font-size: 12px; }
.huntmenu h4 { margin: 0 0 2px; font-family: var(--display); color: #8dffc0; }
.huntmenu button { padding: 6px 8px; border-radius: 10px; text-align: left; }
.huntmenu button.on { border-color: #8dffc0; color: #8dffc0; box-shadow: 0 0 10px rgba(125,255,176,0.25); }
.huntmenu .hl { color: var(--muted); font-size: 11px; margin-top: 2px; }
.huntmenu .lvs { display: flex; flex-wrap: wrap; gap: 4px; }
.huntmenu .lvs button { width: 32px; text-align: center; padding: 6px 0; }
.huntmenu .hn { margin: 2px 0 0; font-size: 11px; color: var(--muted); }
.huntmenu .srch { display: flex; gap: 4px; }
.huntmenu .srch input { flex: 1; min-width: 0; font-size: 16px; padding: 5px 8px; border-radius: 10px; }
.huntmenu .srch button { padding: 6px 9px; text-align: center; }
@media (prefers-reduced-motion: reduce) { .gps::after { animation: none; } }
.ringbtn { position: absolute; right: 166px; bottom: 18px; z-index: 3; width: 40px; height: 36px; border-radius: 12px; display: grid; place-items: center; background: rgba(8,12,30,0.75) !important; border-color: rgba(170,200,255,0.45) !important; color: #b9c8ee !important; }
.ringbtn.on { border-color: rgba(125,255,176,0.6) !important; color: #8dffc0 !important; box-shadow: 0 0 12px rgba(125,255,176,0.35); }
.zonechip { position: absolute; left: 12px; bottom: 12px; top: auto; right: auto; z-index: 2; display: inline-flex; gap: 10px; align-items: center; padding: 4px 10px; border-radius: 20px; font-size: 11.5px; background: rgba(8,12,30,0.6); border: 1px solid rgba(170,200,255,0.2); pointer-events: auto; }
.zonechip .zi { display: inline-flex; align-items: center; gap: 5px; opacity: 0.55; }
/* Handy: unten liegt die Reiterleiste der Basis, die Grenzringe auf der Karte zeigen die Zonen auch (v0.100) */
@media (max-width: 760px), (max-height: 520px) { .zonechip { display: none; } }
.zonechip .zi.me { opacity: 1; font-weight: 700; }
.zonechip .zd { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.zonechip .zd.in { background: #ffd078; }
.zonechip .zd.out { background: #96b4ff; }
.mapmode { position: absolute; right: 70px; bottom: 18px; z-index: 3; width: 40px; height: 36px; border-radius: 12px; font-weight: 700; font-size: 12px; background: rgba(8,12,30,0.75) !important; border-color: rgba(170,200,255,0.45) !important; }
.hud { position: absolute; color: var(--text); font: 13px var(--font);
  background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72));
  border: 1px solid var(--line); border-radius: 16px; padding: 8px 12px; backdrop-filter: blur(18px) saturate(1.5);
  box-shadow: 0 18px 50px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.08); }
.top { top: 10px; left: 10px; right: 10px; display: flex; gap: 8px; align-items: center; flex-wrap: nowrap; padding: 6px 10px; z-index: 9; }
.brand { display: flex; align-items: center; gap: 8px; margin-right: 6px; white-space: nowrap; }
/* Desktop-Breiten: Leiste schrittweise verdichten statt überlaufen */
@media (max-width: 1365px) { .eventchip .evname { display: none; } }
.winterchip { display: inline-flex; align-items: center; gap: 5px; padding: 4px 11px !important; border-radius: 999px !important; font-size: 12px; font-weight: 600; color: #fff6d8 !important;
  background: linear-gradient(100deg, rgba(127,227,255,0.22), rgba(255,215,106,0.22)) !important; border: 1px solid rgba(255,230,170,0.5) !important; box-shadow: 0 0 12px rgba(255,215,106,0.25); }
@media (max-width: 1799px) { .winterchip .wname { display: none; } }
@media (max-width: 760px) and (min-height: 521px) { .winterchip { order: 0; padding: 4px 8px !important; } }
@media (max-width: 1279px) { .brand strong { display: none; } .top { gap: 6px; } }
@media (max-width: 1099px) { .sys, .prev { display: none; } }
.logo { width: 26px; height: 26px; border-radius: 8px; display: grid; place-items: center; font-weight: 800; font-family: var(--display);
  color: #0a0a18; background: conic-gradient(from 200deg, #7fe3ff, #c9b6ff, #ffd76a, #7fe3ff); box-shadow: 0 0 16px rgba(160,180,255,0.6); }
.brand strong { font-family: var(--display); font-weight: 700; letter-spacing: 3px; font-size: 13px;
  background: linear-gradient(90deg, #ffffff, #c9d6ff); -webkit-background-clip: text; background-clip: text; color: transparent; }
.sys { font-size: 11px; color: var(--muted); letter-spacing: 1px; }
.prev { display: flex; align-items: center; gap: 4px; color: var(--muted); }
.weeklychip { display: inline-flex; align-items: center; gap: 4px; padding: 4px 9px !important; border-radius: 999px !important; font-size: 12px; color: var(--muted); }
.weeklychip.ready { color: #bfefff; border-color: rgba(127,227,255,0.6) !important; box-shadow: 0 0 10px rgba(127,227,255,0.35); }
@media (max-width: 1099px) { .weeklychip .wkname { display: none; } }
.parkbtn { display: inline-flex; align-items: center; padding: 5px 8px !important; }
.brk { display: none; }
.parkbtn.on { border-color: var(--mint) !important; color: var(--mint); box-shadow: 0 0 12px rgba(125,255,176,0.55); }
.panel { top: 64px; right: 10px; width: 280px; max-height: calc(100% - 140px); overflow-y: auto; z-index: 3; padding: 12px 14px; }
.planet .ptitle { color: var(--gold); font-weight: 600; font-family: var(--display); }
.planet .plore { font-size: 12px; color: #dfe4f7; line-height: 1.45; }
.planet .peff { color: var(--mint); font-weight: 600; }
.planet .inr { color: var(--mint); }
.pdot { display: inline-block; width: 12px; height: 12px; border-radius: 50%; box-shadow: 0 0 10px currentColor; vertical-align: -1px; }
.panel h3 { margin: 0 0 4px; color: #fff; font-size: 17px; font-family: var(--display); }
.panel { border-radius: 20px; box-shadow: 0 18px 50px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08); }
.panel :deep(input) { border-radius: 8px !important; }
.panel :deep(.row) { padding: 2px 0; }
.panel p { margin: 3px 0; }
.who { color: var(--muted); font-size: 12px; } .orb { color: var(--muted); font-size: 11px; }
.close { position: absolute; top: 6px; right: 8px; border: none !important; background: none !important; font-size: 18px; box-shadow: none !important; }
.hit { color: #ff8a8a; }
.miss { color: #999; }
.hint { bottom: 12px; right: 124px; opacity: 0.65; font-size: 11.5px; max-width: calc(50vw - 470px); text-align: right; }
@media (max-width: 1699px) { .hint { display: none; } }
.wrap.offmap > canvas, .wrap.offmap .zoomcol, .wrap.offmap .legend, .wrap.offmap .gps, .wrap.offmap .mapmode, .wrap.offmap .hint, .wrap.offmap .preview, .wrap.offmap .prev { display: none !important; }
@media (max-width: 760px), (max-height: 520px) { .wrap.picking .zoomcol, .wrap.picking .legend, .wrap.picking .gps, .wrap.picking .zonechip, .wrap.picking .ringbtn, .wrap.picking .mapmode, .wrap.picking .huntbtn, .wrap.picking .huntmenu { display: none; } }
.wrap.offmap .huntbtn, .wrap.offmap .huntmenu, .wrap.offmap .ringbtn { display: none !important; }
/* Merken gibt es schon oben im Kartenfenster: den zweiten Knopf im Zielfenster darunter ausblenden */
.panel:has(.seltools) :deep(.attack button.star) { display: none; }
.zoomcol { position: absolute; right: 14px; top: 120px; z-index: 2; display: flex; flex-direction: column; gap: 6px; }
.zoomcol button { width: 44px; height: 44px; padding: 0 !important; border-radius: 12px; display: grid; place-items: center; background: rgba(8,12,30,0.75) !important; border-color: rgba(170,200,255,0.45) !important; color: #dfe8ff !important; }
.zoomcol button.on { border-color: var(--cyan) !important; color: var(--cyan) !important; }
.legend { right: 70px; top: 120px; z-index: 5; width: 220px; padding: 10px 12px; }
.legend h4 { margin: 0 0 6px; font-family: var(--display); color: var(--cyan); }
.legend ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 5px; font-size: 12px; }
.legend li { display: flex; align-items: center; gap: 8px; }
.legend li i { width: 10px; height: 10px; border-radius: 50%; flex: 0 0 auto; }
.legend p { margin: 8px 0 0; font-size: 11px; color: var(--muted); }
.huntmenu .chips small { opacity: 0.7; }
.gps { position: absolute; right: 14px; bottom: 12px; width: 48px; height: 48px; border-radius: 50%; display: grid; place-items: center; z-index: 3;
  color: #fff !important; border: 1px solid rgba(160,200,255,0.6) !important;
  background: radial-gradient(circle at 35% 30%, rgba(120,170,255,0.9), rgba(60,40,180,0.85)) !important;
  box-shadow: 0 8px 28px rgba(80,120,255,0.55), inset 0 1px 0 rgba(255,255,255,0.4) !important; }
.gps::after { content: ''; position: absolute; inset: -6px; border-radius: 50%; border: 1px solid rgba(140,190,255,0.5); animation: ping 2.4s ease-out infinite; }
@keyframes ping { from { transform: scale(0.85); opacity: 1; } to { transform: scale(1.35); opacity: 0; } }
.eventchip { display: inline-flex; gap: 5px; align-items: center; font-size: 12px; color: var(--gold); padding: 4px 9px; border-radius: 20px; border: 1px solid rgba(255,215,106,0.3); white-space: nowrap; }
@media (max-width: 480px) { .stormchip span { display: none; } .stormchip { padding: 4px 7px; } }
@media (max-width: 760px) { .eventchip .evname { display: none; } .eventchip:not(.active) .evtime { display: none; } }
.eventchip.active { color: #1a1204; font-weight: 700; border-color: transparent; background: linear-gradient(100deg, #ffd76a, #ffb36a); box-shadow: 0 0 16px rgba(255,200,90,0.45); }
/* Zeiten ändern ihre Breite nicht: Mindestbreite (nur auf breiten Bildschirmen, auf dem Handy zählt jeder Pixel) */
@media (min-width: 761px) { .stormchip span, .eventchip .evtime { display: inline-block; min-width: 6.6ch; text-align: left; } }
.stormchip { display: inline-flex; gap: 5px; align-items: center; font-size: 12px; color: #c9a8ff; padding: 4px 9px; border-radius: 20px; border: 1px solid rgba(180,140,255,0.35); white-space: nowrap; }
.stormchip.active { color: #fff; border-color: #b48cff; background: linear-gradient(90deg, rgba(90,40,180,0.8), rgba(40,20,100,0.8)); animation: stormGlow 1.2s infinite alternate; }
@keyframes stormGlow { to { box-shadow: 0 0 22px rgba(180,140,255,0.7); } }
.preview { top: 64px; left: 50%; transform: translateX(-50%); border-color: rgba(127,227,255,0.6); color: #bff2ff;
  display: flex; gap: 10px; align-items: center; z-index: 3; white-space: nowrap; }
:deep(button), select { padding: 5px 11px; font-size: 12.5px; }
select { background: rgba(22,30,70,0.7); color: var(--text); border: 1px solid rgba(110,135,220,0.45); border-radius: 9px; font-family: var(--font); padding: 4px 6px; }

/* ───────── Tablets / Handy hochkant ───────── */
@media (max-width: 760px) {
  .brand strong, .sys, .hint, .prev { display: none; }
  .top { gap: 5px; padding: 5px 6px; top: 6px; left: 6px; right: 6px; border-radius: 14px; }
  :deep(.top button) { padding: 6px 8px; }
  .panel { top: 104px; left: 6px; right: 6px; width: auto; max-height: calc(54vh - 110px); }
  .panel.big { top: 60px; bottom: 6px; max-height: none; z-index: 7; padding: 14px 14px 18px; background: linear-gradient(160deg, rgba(16,21,50,0.97), rgba(7,10,26,0.98)); }
  .panel.big h3 { font-size: 20px; padding-right: 34px; }
  .preview { top: 104px; white-space: normal; width: 80%; font-size: 12px; }
  .gps { bottom: auto; top: 56px; right: 8px; width: 40px; height: 40px; }
  .mapmode { bottom: auto; top: 102px; right: 8px; width: 40px; height: 32px; font-size: 11px; }
  .huntbtn { bottom: auto; top: 140px; right: 8px; width: 40px; height: 32px; }
  .ringbtn { bottom: auto; top: 178px; right: 8px; width: 40px; height: 32px; }
  .zoomcol { bottom: auto; top: 216px; right: 8px; gap: 4px; }
  .zoomcol button { width: 40px; height: 40px; }
  .legend { right: 56px; bottom: auto; top: 216px; }
  .huntmenu { bottom: auto; top: 140px; right: 56px; width: 210px; }
}
/* Schmale Handys (360 px und darunter): Leiste enger, damit auch mit Angriffsalarm alles passt */
@media (max-width: 400px) {
  .top { gap: 3px; padding: 5px 4px; }
  :deep(.top button) { padding: 6px 6px; }
  .eventchip, .stormchip { min-width: 0; flex: 0 1 auto; padding: 4px 6px; overflow: hidden; }
  .eventchip .evtime, .stormchip span { overflow: hidden; text-overflow: ellipsis; max-width: 56px; }
}
/* Handy hochkant: zwei Zeilen. Oben Status (Sturm, Wochenwal, Ereignis) gut lesbar, unten die Knöpfe. */
@media (max-width: 760px) and (min-height: 521px) {
  .top { flex-wrap: wrap; row-gap: 5px; gap: 5px; padding: 6px 7px; }
  .brk { display: block; flex-basis: 100%; height: 0; }
  .eventchip, .stormchip, .weeklychip { padding: 4px 9px !important; overflow: visible; }
  /* Zeile 1: Logo und Status. Zeile 2: alle Knöpfe (auch der Anker). Das Ereignis füllt den Rest von Zeile 1 und kürzt seinen Namen statt umzubrechen. */
  .top > :deep(*) { order: 2; }
  .brand, .stormchip, .weeklychip, .eventchip { order: 0; }
  .brk { order: 1; }
  .eventchip { flex: 1 1 0; min-width: 0; justify-content: center; overflow: hidden; }
  .eventchip .evname { display: inline; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; flex: 0 1 auto; }
  .eventchip .evtime { flex: 0 0 auto; }
  .eventchip:not(.active) .evtime, .eventchip .evtime { display: inline; max-width: none; overflow: visible; }
  .stormchip span { display: inline; max-width: none; overflow: visible; }
  .weeklychip .wkname { display: none; }
  /* v0.106.4: Zeile 2 bricht nie in eine dritte Zeile um – bei vielen Knöpfen werden alle gleichmäßig schmaler
     (Grundbreite 0, darf schrumpfen). Sonst rutschte die Rohstoffleiste halb unter die Leiste. */
  .top > :deep(*:not(.brand):not(.stormchip):not(.weeklychip):not(.eventchip):not(.brk):not(.grow):not(.tbmore):not([role=menu])) { flex: 1 1 0; min-width: 0; max-width: 40px; overflow: visible; padding-left: 0 !important; padding-right: 0 !important; justify-content: center; }
  .top > :deep(.alarmchip) { max-width: 72px; }
  .top > :deep(.grow) { flex: 0.001 1 0; min-width: 0; }
  .panel.big { top: calc(60px + var(--bar2)); }
  .preview { top: calc(104px + var(--bar2)); }
  .gps { top: calc(56px + var(--bar2)); }
  .mapmode { top: calc(102px + var(--bar2)); }
  .huntbtn { top: calc(140px + var(--bar2)); }
  .ringbtn { top: calc(178px + var(--bar2)); }
  .zoomcol { top: calc(216px + var(--bar2)); }
  .legend { top: calc(216px + var(--bar2)); }
  .huntmenu { top: calc(140px + var(--bar2)); }
}
/* ───────── Handy quer: Panels links/rechts statt übereinander ───────── */
@media (max-height: 520px) {
  .brand strong, .sys, .hint, .prev { display: none; }
  .top { left: 6px; right: 6px; top: 4px; padding: 3px 6px; gap: 4px; }
  :deep(.top button) { padding: 4px 7px; font-size: 12px; }
  .panel { top: 46px; right: 6px; left: auto; width: 44vw; max-height: calc(100vh - 54px); }
  .gps { top: auto; bottom: 6px; right: 6px; width: 44px; height: 44px; }
  .mapmode { top: auto; bottom: 10px; right: 58px; width: 38px; height: 34px; }
  .huntbtn { bottom: 10px; right: 100px; width: 38px; height: 34px; }
  .ringbtn { top: auto; bottom: 10px; right: 142px; width: 38px; height: 34px; }
  .huntmenu { bottom: 52px; right: 100px; width: 200px; }
  .zoomcol { top: auto; bottom: 8px; left: 8px; right: auto; flex-direction: row; }
  .zoomcol button { width: 42px; height: 42px; }
  .legend { top: auto; bottom: 58px; left: 8px; right: auto; }
  .preview { top: 46px; }
}
</style>
<style>
/* Ziel-Fenster groß (Handy): Ansichtswahl, Rohstoffe, Missionen, Ticker und das Basis-Fenster darunter ausblenden */
body.km-sheet .viewswitch, body.km-sheet .hudres, body.km-sheet .mt, body.km-sheet .ticker, body.km-sheet aside.base { visibility: hidden; }
</style>
