<script setup lang="ts">
// 15 Minispiele für die Wartezeit – jeden Tag ein anderes (gleiches Spiel für alle, gemeinsame Bestenliste).
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { doc, getDoc, onSnapshot } from 'firebase/firestore'
import { api, auth, db, errMsg, failMsg } from '../firebase'
import { sfx } from '../sound'
import { fmt } from '../format'
import { dayOf } from '../shared/daily'
import { gameNow } from '../clock'
import { MINIGAME_SECONDS, MINIGAME_PLAYS, MINIGAME_MAX_SCORE, MINIGAMES, gameOfDay, type MinigameDef } from '../shared/minigame'
import { isP10, P10_SECONDS } from '../shared/p10games'
import P10Rhythm from './P10Rhythm.vue'
import P10Stars from './P10Stars.vue'
import P10Fog from './P10Fog.vue'
import P10Salvage from './P10Salvage.vue'
import { Fx, THEMES, drawBackdrop, drawTimer, drawCombo, facetShard, coin, drawPop, starsFor, clearOf } from '../minigameFx'
import { X, Sparkles } from 'lucide-vue-next'
import { fragName } from '../shared/relics'
import { webglOk } from '../webgl'
import type { Mg3D, Item3D } from '../mg3d'
import { t as tl } from '../i18n'
import { lootSnap, announceLoot, gearOutLines, showGearLoot, type GearOutLike } from '../gearLoot'

const props = defineProps<{ playsLeft: number }>()
const emit = defineEmits<{ close: [] }>()

const game = ref<MinigameDef>(gameOfDay(dayOf(gameNow())))
/** Nur das Spiel des Tages bringt Belohnung. Alle anderen kann man üben (ohne Belohnung, ohne Rundenzähler). */
const dailyKey = game.value.key
const dailyDef = game.value
const isDaily = computed(() => game.value.key === dailyKey)
const isP = ref(isP10(game.value.key))
const pickOpen = ref(false)
const roundSeed = ref(1)
const runKey = ref(0)
const starting = ref(false)
const P10_COMP = { walgesang: P10Rhythm, sternraetsel: P10Stars, nebelfahrt: P10Fog, bergung: P10Salvage }
const p10Comp = computed(() => (isP10(game.value.key) ? P10_COMP[game.value.key] : null))
const tomorrow = gameOfDay(dayOf(gameNow() + 86_400_000))
const durOf = (k: string) => (k === 'sturmlauf' ? 20 : isP10(k) ? P10_SECONDS[k] : MINIGAME_SECONDS)
let DURATION = durOf(game.value.key)
const durationShow = ref(DURATION)
const canvas = ref<HTMLCanvasElement | null>(null)
const back = ref<HTMLCanvasElement | null>(null)
const canvas3d = ref<HTMLCanvasElement | null>(null)
const use3d = ref(false)
let m3d: Mg3D | null = null
let sizeKey = ''
const phase = ref<'intro' | 'ready' | 'play' | 'done'>('intro')
const count = ref(3)
const fx = new Fx()
let theme = THEMES[game.value.key]
let cd = 0
/** Angezeigte Punktzahl im Ergebnis: zählt in 0,7 s hoch. */
const shownScore = ref(0)
const starCount = computed(() => starsFor(score.value, MINIGAME_MAX_SCORE))
watch(phase, (p) => {
  if (p !== 'done') return
  const to = score.value, t0 = performance.now()
  const step = () => { const k = Math.min(1, (performance.now() - t0) / 700); shownScore.value = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1 && phase.value === 'done') requestAnimationFrame(step) }
  shownScore.value = 0; requestAnimationFrame(step)
  if (to >= MINIGAME_MAX_SCORE * 0.4) setTimeout(() => fx.confetti(W, to >= MINIGAME_MAX_SCORE * 0.7 ? 110 : 60), 250)
})
const score = ref(0)
const combo = ref(0)
const left = ref(DURATION)
const hud = ref('')
const result = ref<{ res: { erz: number; kristall: number; plasma: number }; chronit: number } | null>(null)
const error = ref('')
const busy = ref(false)
const foundFrag = ref<string | null>(null)
const lootLine = ref('')
const top = ref<{ uid: string; name: string; score: number }[]>([])
const myUid = auth.currentUser?.uid ?? ''
const myRank = computed(() => top.value.findIndex((e) => e.uid === myUid))
// Wochenrückblick: Sieger der letzten sechs Tage aus den vorhandenen Tageslisten (jeder Tag hat ein anderes Spiel)
const weekOpen = ref(false)
const week = ref<{ day: string; game: MinigameDef; win: { name: string; score: number } | null; mine: number }[] | null>(null)
async function toggleWeek() {
  weekOpen.value = !weekOpen.value
  if (!weekOpen.value || week.value) return
  const days = Array.from({ length: 6 }, (_, i) => dayOf(gameNow() - (i + 1) * 86_400_000))
  const rows = await Promise.all(days.map(async (day) => {
    try {
      const list = ((await getDoc(doc(db, 'minigameTop', day))).data()?.list ?? []) as { uid: string; name: string; score: number }[]
      return { day, game: gameOfDay(day), win: list[0] ? { name: list[0].name, score: list[0].score } : null, mine: list.find((e) => e.uid === myUid)?.score ?? 0 }
    } catch { return null }
  }))
  week.value = rows.filter((r): r is NonNullable<typeof r> => !!r && !!r.win)
}
const unsubTop = onSnapshot(doc(db, 'minigameTop', dayOf(gameNow())), (s) => { top.value = (s.data()?.list ?? []) as typeof top.value }, () => {})

type Kind = 'shard' | 'gold' | 'jelly' | 'pink' | 'giant' | 'streak' | 'rock' | 'power'
interface Thing { x: number; y: number; z: number; vx: number; vy: number; r: number; kind: Kind; rot: number; born: number; hp: number; dead?: boolean; boss?: boolean; pu?: 'time' | 'dbl' }
// Tipp-Spiele mit fliegenden Objekten: hier gibt es Combo-Bonus, Power-ups und einen Boss
const TAP = ['splitterjagd', 'goldrausch', 'quallenfang', 'farbwechsel', 'sturmlauf', 'kettenreaktion', 'riesenkristalle', 'sternschnuppen', 'schwarmsog']
const BOSS_GAMES = ['splitterjagd', 'goldrausch', 'quallenfang', 'farbwechsel', 'sturmlauf']
let isTapGame = TAP.includes(game.value.key)
const tapShow = ref(isTapGame)
let extra = 0, doubleUntil = 0, nextPower = 0, bossDone = false
let bestKey = 'km-mg-best-' + game.value.key
const best = ref(0)
try { best.value = Number(localStorage.getItem(bestKey) ?? 0) || 0 } catch { best.value = 0 }
const newRecord = ref(false)
/** Anderes Spiel zum Üben wählen (nur im Einführungsbild). */
function selectGame(def: MinigameDef) {
  pickOpen.value = false
  if (phase.value !== 'intro' || def.key === game.value.key) return
  game.value = def
  DURATION = durOf(def.key); durationShow.value = DURATION; left.value = DURATION
  theme = THEMES[def.key]; m3d?.setTheme(theme.a, theme.b, theme.star)
  isTapGame = TAP.includes(def.key); tapShow.value = isTapGame
  isP.value = isP10(def.key)
  bestKey = 'km-mg-best-' + def.key
  try { best.value = Number(localStorage.getItem(bestKey) ?? 0) || 0 } catch { best.value = 0 }
  error.value = ''; hud.value = ''; sfx('click')
}
interface Pop { x: number; y: number; t: number; text: string; color: string }
let things: Thing[] = []
let pops: Pop[] = []
let readyAt = 0
const cdStart = () => readyAt
let raf = 0, startAt = 0, lastSpawn = 0, last = 0, W = 300, H = 400
const stars = Array.from({ length: 120 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }))
const COLORS: Record<string, string> = { shard: '#7fe3ff', gold: '#ffd76a', pink: '#ff8ae0' }

// ── Spielspezifischer Zustand ──
let target: 'shard' | 'gold' | 'pink' = 'shard', targetAt = 0
let orbs: { x: number; y: number; n: number }[] = [], nextOrb = 1
let cards: { x: number; y: number; w: number; h: number; sym: string; open: boolean; done: boolean; flip?: number }[] = [], openIdx: number[] = [], lockUntil = 0
let rx: { state: 'wait' | 'go' | 'cool'; at: number } = { state: 'wait', at: 0 }
let shipX = 0.5, invulnUntil = 0
let rings: { born: number; speed: number; hit?: boolean }[] = [], lastRing = 0
let seq: number[] = [], showUntil = 0, inputIdx = 0, starPts: { x: number; y: number }[] = [], flashStar = -1, flashAt = 0

function add(n: number, x: number, y: number, color?: string) {
  const tn = performance.now()
  if (isTapGame) {
    if (n > 0) {
      combo.value++
      if (combo.value >= 8) n += 1
      if (tn < doubleUntil) n *= 2
      if (combo.value === 8 || (combo.value > 8 && combo.value % 12 === 0)) {
        pops.push({ x: W / 2, y: H * 0.3, t: tn, text: tl('Combo!'), color: '#ffd76a' })
        fx.ring(W / 2, H / 2, '#ffd76a', 110); m3d?.shock(W / 2, H / 2, '#ffd76a', Math.max(W, H) * 0.5, 0.7); m3d?.kick(0.8); sfx('done')
      }
    } else if (n < 0) combo.value = 0
  }
  score.value = Math.max(0, score.value + n)
  const c = color ?? (n > 0 ? '#9fe8ff' : '#ff6ad5')
  pops.push({ x, y, t: tn, text: n > 0 ? `+${n}` : `${n}`, color: c })
  if (n > 0) {
    fx.burst(x, y, c, 8 + Math.min(14, n * 3), 150); if (n >= 3) fx.ring(x, y, c); navigator.vibrate?.(8)
    if (m3d) { m3d.burst(x, y, c, 10 + Math.min(26, n * 4), 170); if (n >= 3) { m3d.shock(x, y, c, 80); m3d.kick(0.5) } }
  } else {
    fx.burst(x, y, '#ff5a8a', 10, 130); fx.shake(5, 220); fx.flash('#ff2a6a', 140); navigator.vibrate?.([20, 30, 20])
    if (m3d) { m3d.burst(x, y, '#ff5a8a', 18, 150); m3d.shock(x, y, '#ff2a6a', 70); m3d.kick(0.9) }
  }
  sfx(n > 0 ? 'click' : 'error')
}
function spawnSpecial(k: 'power' | 'boss', t: number) {
  const fromLeft = Math.random() < 0.5, boss = k === 'boss'
  things.push({ x: fromLeft ? -40 : W + 40, y: 100 + Math.random() * Math.max(10, H - 220), z: 1, vx: (fromLeft ? 1 : -1) * (boss ? 34 : 55), vy: (Math.random() - 0.5) * (boss ? 10 : 24), r: boss ? 38 : 16, kind: boss ? 'giant' : 'power', rot: 0, born: t, hp: boss ? 6 : 1, boss, pu: Math.random() < 0.5 ? 'time' : 'dbl' })
}
function takePower(o: Thing, t: number) {
  const time = o.pu === 'time'
  if (time) extra += 3; else doubleUntil = t + 6000
  const c = time ? '#7dffb0' : '#c9a0ff'
  pops.push({ x: o.x, y: o.y - 20, t, text: time ? '+3 s' : '×2', color: c })
  fx.burst(o.x, o.y, c, 22, 190); fx.ring(o.x, o.y, c, 80); m3d?.burst(o.x, o.y, c, 34, 200); m3d?.shock(o.x, o.y, c, 110); m3d?.kick(0.6)
  sfx('done'); navigator.vibrate?.(14)
}

function spawn(t: number) {
  const k = (t - startAt) / (DURATION * 1000)
  const g = game.value.key
  const speedMul = g === 'sturmlauf' ? 2.2 : g === 'riesenkristalle' ? 0.5 : 1
  let kind: Kind = 'shard'
  const roll = Math.random()
  if (g === 'splitterjagd') kind = roll < 0.18 + k * 0.12 ? 'jelly' : roll > 0.93 ? 'gold' : 'shard'
  else if (g === 'goldrausch') kind = roll < 0.4 ? 'gold' : 'shard'
  else if (g === 'quallenfang') kind = roll < 0.5 ? 'jelly' : 'shard'
  else if (g === 'farbwechsel') kind = roll < 0.33 ? 'shard' : roll < 0.66 ? 'gold' : 'pink'
  else if (g === 'riesenkristalle') kind = 'giant'
  else if (g === 'sternschnuppen') kind = 'streak'
  const fromLeft = Math.random() < 0.5
  let x = fromLeft ? -30 : W + 30, y = 60 + Math.random() * (H - 140)
  let vx = (fromLeft ? 1 : -1) * (40 + Math.random() * 60) * (1 + k * 1.4) * speedMul, vy = (Math.random() - 0.5) * 40
  if (g === 'sternschnuppen') { x = Math.random() * W; y = -20; vx = (Math.random() - 0.5) * 300; vy = 380 + Math.random() * 200 }
  if (g === 'schwarmsog') {
    const a = Math.random() * Math.PI * 2, d = Math.max(W, H) * 0.6
    x = W / 2 + Math.cos(a) * d; y = H / 2 + Math.sin(a) * d; vx = 0; vy = 0
  }
  if (g === 'kettenreaktion') { x = 40 + Math.random() * (W - 80); y = -20; vx = (Math.random() - 0.5) * 30; vy = 40 + Math.random() * 40 }
  things.push({ x, y, z: 0.6 + Math.random() * 0.7, vx, vy, r: kind === 'giant' ? 30 : kind === 'jelly' ? 20 : kind === 'streak' ? 10 : 13, kind, rot: Math.random() * 6, born: t, hp: kind === 'giant' ? 3 : 1 })
}

function setupGame() {
  const g = game.value.key
  things = []; pops = []; rings = []; openIdx = []; lockUntil = 0
  if (g === 'zahlenfolge') newOrbs()
  if (g === 'memory') newCards()
  if (g === 'reaktion') rx = { state: 'wait', at: performance.now() + 1200 + Math.random() * 1800 }
  if (g === 'farbwechsel') { target = 'shard'; targetAt = performance.now() }
  if (g === 'sternbild') { starPts = Array.from({ length: 6 }, (_, i) => ({ x: 0.2 + (i % 3) * 0.3, y: 0.3 + Math.floor(i / 3) * 0.35 })); seq = [rand6()]; playSeq() }
  shipX = 0.5
}
const rand6 = () => Math.floor(Math.random() * 6)
function playSeq() { inputIdx = 0; showUntil = performance.now() + 600 + seq.length * 650 }
function newOrbs() {
  orbs = []; nextOrb = 1
  for (let n = 1; n <= 8; n++) {
    let p = { x: 0, y: 0 }, tries = 0
    do { p = { x: 40 + Math.random() * (W - 80), y: 80 + Math.random() * (H - 140) }; tries++ } while (tries < 40 && orbs.some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 64))
    orbs.push({ ...p, n })
  }
}
function newCards() {
  const syms = ['🫀', '🥚', '🛡', '🌠', '📡', '⚡'].flatMap((s) => [s, s]).sort(() => Math.random() - 0.5)
  const cols = 4, rows = 3, gap = 10, cw = Math.min(90, (W - gap * (cols + 1)) / cols), ch = Math.min(110, (H - 90 - gap * (rows + 1)) / rows)
  const ox = (W - (cw * cols + gap * (cols - 1))) / 2, oy = 70 + (H - 90 - (ch * rows + gap * (rows - 1))) / 2
  cards = syms.map((sym, i) => ({ x: ox + (i % cols) * (cw + gap), y: oy + Math.floor(i / cols) * (ch + gap), w: cw, h: ch, sym, open: false, done: false }))
  openIdx = []
}

async function start() {
  if ((isDaily.value && props.playsLeft <= 0) || phase.value !== 'intro' || starting.value) return
  roundSeed.value = Math.floor(Math.random() * 2 ** 31)
  error.value = ''
  // Neue Spiele am Tag der Belohnung: Der Server vergibt den Seed und merkt sich den Start
  if (isDaily.value && isP10(game.value.key)) {
    starting.value = true
    try { roundSeed.value = (await api.p10StartRound({ game: game.value.key })).data.seed } catch (e) { error.value = failMsg(e); return } finally { starting.value = false }
  }
  runKey.value++
  phase.value = 'ready'; readyAt = performance.now(); count.value = 3; score.value = 0; combo.value = 0; things = []; pops = []
  sfx('click')
  const tick = () => { count.value--; if (count.value <= 0) begin(); else { sfx('click'); cd = window.setTimeout(tick, 650) } }
  cd = window.setTimeout(tick, 650)
}
/** Noch eine Runde direkt aus dem Ergebnis, ohne das Fenster zu schließen. */
function again() {
  if ((isDaily.value && props.playsLeft <= 0) || busy.value) return
  result.value = null; foundFrag.value = null; lootLine.value = ''; error.value = ''; phase.value = 'intro'
}
function onKey(e: KeyboardEvent) { if (e.key === 'Escape' && phase.value !== 'play' && phase.value !== 'ready') emit('close') }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
function begin() {
  phase.value = 'play'
  left.value = DURATION
  startAt = performance.now(); lastSpawn = 0; last = startAt
  extra = 0; doubleUntil = 0; bossDone = false; nextPower = startAt + 6000 + Math.random() * 2500; newRecord.value = false
  setupGame()
  fx.ring(W / 2, H / 2, '#9fe8ff', 90)
  sfx('build')
}

function pos(e: PointerEvent) { const r = canvas.value!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
function move(e: PointerEvent) { if (phase.value === 'play' && game.value.key === 'asteroiden') shipX = Math.min(0.95, Math.max(0.05, pos(e).x / W)) }

function hit(e: PointerEvent) {
  if (phase.value !== 'play' || !canvas.value) return
  const { x, y } = pos(e)
  const g = game.value.key, t = performance.now()
  if (g === 'asteroiden') { move(e); return }
  if (g === 'zahlenfolge') {
    const o = orbs.find((q) => Math.hypot(q.x - x, q.y - y) < 26)
    if (!o) return
    if (o.n === nextOrb) { add(1, o.x, o.y); nextOrb++; orbs = orbs.filter((q) => q !== o); if (!orbs.length) { add(3, W / 2, H / 2, '#ffd76a'); newOrbs() } }
    else add(-1, o.x, o.y)
    return
  }
  if (g === 'memory') {
    if (t < lockUntil) return
    const i = cards.findIndex((c) => !c.done && !c.open && x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h)
    if (i < 0) return
    cards[i].open = true; openIdx.push(i); sfx('click')
    if (openIdx.length === 2) {
      const [a, b] = openIdx
      if (cards[a].sym === cards[b].sym) { cards[a].done = cards[b].done = true; add(3, cards[b].x + cards[b].w / 2, cards[b].y, '#7dffb0'); openIdx = []; if (cards.every((c) => c.done)) setTimeout(newCards, 400) }
      else { lockUntil = t + 650; setTimeout(() => { cards[a].open = false; cards[b].open = false; openIdx = [] }, 650) }
    }
    return
  }
  if (g === 'reaktion') {
    if (rx.state === 'go') {
      const ms = t - rx.at, pts = ms < 300 ? 5 : ms < 450 ? 3 : ms < 700 ? 2 : 1
      add(pts, W / 2, H / 2 - 60, '#ffd76a'); m3d?.shock(W / 2, H / 2, '#ffd76a', 150); hud.value = `${Math.round(ms)} ms`
      rx = { state: 'cool', at: t + 600 }
    } else if (rx.state === 'wait') { add(-2, W / 2, H / 2 - 60); hud.value = tl('zu früh!'); rx = { state: 'wait', at: t + 1200 + Math.random() * 1800 } }
    return
  }
  if (g === 'herzschlag') {
    const R0 = Math.min(W, H) * 0.12
    const ring = rings.filter((r) => !r.hit).map((r) => ({ r, rad: ringRadius(r, t) })).sort((a, b) => Math.abs(a.rad - R0) - Math.abs(b.rad - R0))[0]
    if (!ring) return
    const d = Math.abs(ring.rad - R0)
    ring.r.hit = true
    if (d < 9) { add(2, W / 2, H / 2 - R0 - 20, '#ff8ae0'); m3d?.shock(W / 2, H / 2, '#ff8ae0', R0 * 2.4); m3d?.kick(0.7) } else if (d < 22) add(1, W / 2, H / 2 - R0 - 20); else { combo.value = 0; pops.push({ x: W / 2, y: H / 2 - R0 - 20, t, text: tl('daneben'), color: '#9aa6cc' }) }
    return
  }
  if (g === 'sternbild') {
    if (t < showUntil) return
    const i = starPts.findIndex((p) => Math.hypot(p.x * W - x, p.y * H - y) < 34)
    if (i < 0) return
    flashStar = i; flashAt = t
    if (i === seq[inputIdx]) {
      inputIdx++; sfx('click')
      if (inputIdx === seq.length) { add(seq.length, W / 2, 50, '#ffd76a'); seq.push(rand6()); setTimeout(playSeq, 500); showUntil = t + 100000 }
    } else { add(-1, x, y); seq = [rand6()]; setTimeout(playSeq, 500); showUntil = t + 100000 }
    return
  }
  // Tipp-Spiele mit fliegenden Objekten
  const order = [...things].filter((o) => !o.dead).sort((a, b) => b.z - a.z)
  const o = order.find((q) => Math.hypot(q.x - x, q.y - y) < q.r * q.z + 16)
  if (!o) { combo.value = 0; return }
  const kill = () => { o.dead = true }
  if (o.kind === 'power') { kill(); takePower(o, t); return }
  if (o.boss) {
    o.hp--
    if (o.hp <= 0) {
      kill(); add(8, o.x, o.y, '#ffb36a'); fx.shake(9, 320); fx.confetti(W, 50); m3d?.burst(o.x, o.y, '#ffb36a', 60, 260, 1); m3d?.shock(o.x, o.y, '#ffb36a', Math.max(W, H) * 0.55, 0.8)
    } else { sfx('click'); fx.burst(o.x, o.y, '#ffb36a', 10, 150); fx.shake(3, 120); m3d?.burst(o.x, o.y, '#ffb36a', 16, 170); m3d?.kick(0.5); o.r *= 0.96 }
    return
  }
  switch (g) {
    case 'splitterjagd':
      kill()
      if (o.kind === 'jelly') add(-3, o.x, o.y); else add(o.kind === 'gold' ? 3 : 1, o.x, o.y, o.kind === 'gold' ? '#ffd76a' : undefined)
      break
    case 'goldrausch': kill(); if (o.kind === 'gold') add(2, o.x, o.y, '#ffd76a'); else add(-1, o.x, o.y); break
    case 'quallenfang': kill(); if (o.kind === 'jelly') add(1, o.x, o.y, '#ff8ae0'); else add(-2, o.x, o.y); break
    case 'farbwechsel': kill(); if (o.kind === target) add(1, o.x, o.y, COLORS[target]); else add(-2, o.x, o.y); break
    case 'sturmlauf': case 'schwarmsog': kill(); add(1, o.x, o.y); break
    case 'sternschnuppen': kill(); add(2, o.x, o.y, '#ffe39a'); break
    case 'riesenkristalle': o.hp--; if (o.hp <= 0) { kill(); add(3, o.x, o.y, '#c9b6ff') } else { sfx('click'); o.r *= 0.85 } break
    case 'kettenreaktion': {
      kill(); let n = 1
      for (const q of things) if (!q.dead && q.kind !== 'power' && !q.boss && Math.hypot(q.x - o.x, q.y - o.y) < 90) { q.dead = true; n++; m3d?.burst(q.x, q.y, '#ffb36a', 8, 130) }
      add(n, o.x, o.y, n > 2 ? '#ffd76a' : undefined)
      break
    }
  }
}

async function finish() {
  phase.value = 'done'; busy.value = true; error.value = ''
  if (score.value > best.value) { newRecord.value = best.value > 0; best.value = score.value; try { localStorage.setItem(bestKey, String(score.value)) } catch { /* ohne Speicher */ } }
  lootLine.value = ''
  if (!isDaily.value) { busy.value = false; return }
  const snap = lootSnap()
  try { const r = (await api.claimMinigame({ score: score.value, game: game.value.key })).data; result.value = r.reward; foundFrag.value = r.fragment ?? null; sfx('reward')
    const gear = (r as { gear?: GearOutLike }).gear
    if (gearOutLines(gear).length) showGearLoot(gear, 'Minispiel', (l) => { lootLine.value = l.join(', ') })
    else announceLoot(snap, 'Minispiel', (l) => { lootLine.value = l.join(', ') }) }
  catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}

function onP10Hud(h: { left: number; score: number; text: string }) { left.value = h.left; score.value = h.score; hud.value = h.text }
function onP10Done(s: number) {
  score.value = s
  fx.flash('#ffffff', 260); fx.ring(W / 2, H / 2, '#ffd76a', 120)
  void finish()
}
const ringRadius = (r: { born: number; speed: number }, t: number) => Math.min(W, H) * 0.5 - ((t - r.born) / 1000) * r.speed

// ── Zeichnen ──
/** Beschreibung eines fliegenden Objekts für die 3D-Ebene. */
const thingItem = (o: Thing): Item3D => ({
  type: o.kind === 'power' ? 'orb' : o.kind === 'gold' ? 'gold' : o.kind === 'jelly' ? 'jelly' : o.kind === 'streak' ? 'streak' : o.kind === 'rock' ? 'rock' : o.kind === 'giant' ? 'giant' : 'crystal',
  x: o.x, y: o.y, s: o.kind === 'power' ? o.r : o.r * o.z, rot: o.rot, z: o.z, hp: o.boss ? Math.max(1, Math.ceil(o.hp / 2)) : o.hp, vx: o.vx, vy: o.vy, born: o.born, lit: o.kind === 'power',
  color: o.kind === 'power' ? (o.pu === 'time' ? '#7dffb0' : '#c9a0ff') : o.boss ? '#ffb36a' : o.kind === 'pink' ? '#ff8ae0' : o.kind === 'giant' ? '#c9b6ff' : '#7fe3ff',
})
function drawShard(ctx: CanvasRenderingContext2D, o: Thing, t: number) {
  if (o.kind === 'power') { orbGlow(ctx, o.x, o.y, o.r, o.pu === 'time' ? 'rgba(125,255,176,0.8)' : 'rgba(201,160,255,0.8)'); return }
  const s = o.r * o.z
  if (o.kind === 'gold') { coin(ctx, o.x, o.y, s * 1.1, t); return }
  const col = o.kind === 'pink' ? '#ff8ae0' : o.kind === 'giant' ? '#c9b6ff' : '#7fe3ff'
  const dark = o.kind === 'pink' ? '#8a1f7a' : o.kind === 'giant' ? '#4a3a9a' : '#2a4ad0'
  const size = o.kind === 'giant' ? s * 1.3 : s
  facetShard(ctx, o.x, o.y, size, o.rot + t / 900, col, dark, t)
  if (o.kind === 'giant') {
    ctx.save(); ctx.translate(o.x, o.y)
    for (let i = 0; i < 3 - o.hp; i++) { ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(-size * 0.3 + i * 6, -size * 0.6); ctx.lineTo(size * 0.2 + i * 4, size * 0.5); ctx.stroke() }
    ctx.restore()
  }
}
function drawJelly(ctx: CanvasRenderingContext2D, o: Thing, t: number) {
  const s = o.r * o.z, p = Math.sin(t / 200 + o.born) * 0.12
  ctx.save(); ctx.translate(o.x, o.y)
  const g = ctx.createRadialGradient(0, -s * 0.3, 0, 0, 0, s * 1.2)
  g.addColorStop(0, 'rgba(255,200,250,0.95)'); g.addColorStop(0.5, 'rgba(220,60,200,0.7)'); g.addColorStop(1, 'rgba(120,20,140,0)')
  ctx.fillStyle = g; ctx.shadowColor = '#ff3ad0'; ctx.shadowBlur = 14
  ctx.beginPath(); ctx.ellipse(0, 0, s * (1 + p), s * (0.75 - p), 0, Math.PI, 0); ctx.closePath(); ctx.fill()
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,140,230,0.7)'; ctx.lineWidth = 1.2
  for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(i * s * 0.35, 0); ctx.quadraticCurveTo(i * s * 0.35 + Math.sin(t / 160 + i) * 5, s * 0.8, i * s * 0.3, s * 1.4); ctx.stroke() }
  ctx.restore()
}
function drawStreak(ctx: CanvasRenderingContext2D, o: Thing) {
  const len = 40, n = Math.hypot(o.vx, o.vy) || 1
  const g = ctx.createLinearGradient(o.x, o.y, o.x - (o.vx / n) * len, o.y - (o.vy / n) * len)
  g.addColorStop(0, '#fff8d0'); g.addColorStop(1, 'rgba(255,248,208,0)')
  ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x - (o.vx / n) * len, o.y - (o.vy / n) * len); ctx.stroke()
  ctx.fillStyle = '#fff'; ctx.shadowColor = '#ffe39a'; ctx.shadowBlur = 12; ctx.beginPath(); ctx.arc(o.x, o.y, 4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0
}
function drawRock(ctx: CanvasRenderingContext2D, o: Thing) {
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot)
  const g = ctx.createRadialGradient(-o.r * 0.3, -o.r * 0.3, 0, 0, 0, o.r)
  g.addColorStop(0, '#a08a7a'); g.addColorStop(1, '#3a2c28'); ctx.fillStyle = g
  ctx.beginPath(); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, rr = o.r * (0.8 + ((i * 37) % 10) / 40); ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) } ctx.closePath(); ctx.fill()
  ctx.restore()
}
function orbGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string, a = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2)
  g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.3, col); g.addColorStop(1, clearOf(col))
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, Math.PI * 2); ctx.fill()
}

function frame() {
  const el = canvas.value
  if (!el) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  W = el.clientWidth; H = el.clientHeight
  if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr) }
  const ctx = el.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const t = performance.now(), dt = Math.min(0.05, (t - last) / 1000); last = t
  const g = game.value.key
  const D3 = use3d.value && !!m3d && !!back.value
  const bctx = D3 ? back.value!.getContext('2d')! : ctx
  const sh = fx.offset(t)
  if (D3) {
    const key = W + 'x' + H + 'x' + dpr
    if (key !== sizeKey) { sizeKey = key; m3d!.resize(W, H, dpr); back.value!.width = Math.round(W * dpr); back.value!.height = Math.round(H * dpr) }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H)
    m3d!.shakeX = -sh.x; m3d!.shakeY = sh.y
    m3d!.warp += ((g === 'sturmlauf' ? 6 : combo.value >= 8 ? 2.4 : 1) - m3d!.warp) * Math.min(1, dt * 3)
    bctx.setTransform(dpr, 0, 0, dpr, sh.x * dpr, sh.y * dpr)
  }
  ctx.setTransform(dpr, 0, 0, dpr, sh.x * dpr, sh.y * dpr)
  drawBackdrop(bctx, W, H, t, theme, stars, g === 'sturmlauf' ? 0.012 : 0.004, combo.value >= 8 ? 1 : 0)
  const items: Item3D[] = []

  if (phase.value === 'play' && !isP.value) {
    const el2 = (t - startAt) / 1000
    const total = DURATION + extra
    left.value = Math.max(0, Math.ceil(total - el2))
    const tapGame = isTapGame
    if (tapGame) {
      const every = g === 'sturmlauf' ? 230 : g === 'kettenreaktion' ? 180 : g === 'riesenkristalle' ? 900 : g === 'sternschnuppen' ? 520 : Math.max(260, 650 - el2 * 14)
      if (t - lastSpawn > every) { spawn(t); lastSpawn = t }
      if (BOSS_GAMES.includes(g) && !bossDone && el2 > DURATION * 0.55) {
        bossDone = true; spawnSpecial('boss', t); pops.push({ x: W / 2, y: 80, t, text: tl('BOSS!'), color: '#ffb36a' }); fx.flash('#ff9b6a', 220); fx.shake(4, 260); m3d?.kick(0.9); sfx('alarm')
      }
      if (g !== 'schwarmsog' && t > nextPower) { nextPower = t + 7000 + Math.random() * 4000; spawnSpecial('power', t) }
      if (g === 'farbwechsel' && t - targetAt > 6000) { target = (['shard', 'gold', 'pink'] as const)[Math.floor(Math.random() * 3)]; targetAt = t; sfx('click') }
      for (const o of things) {
        if (g === 'schwarmsog') {
          const dx = W / 2 - o.x, dy = H / 2 - o.y, d = Math.hypot(dx, dy) || 1, sp = 50 + el2 * 3
          o.vx = (dx / d) * sp + (-dy / d) * sp * 0.8; o.vy = (dy / d) * sp + (dx / d) * sp * 0.8
          if (d < 22 && !o.dead) { o.dead = true; combo.value = 0; pops.push({ x: W / 2, y: H / 2 - 30, t, text: tl('verschluckt'), color: '#9aa6cc' }) }
        }
        o.x += o.vx * dt * (g === 'sternschnuppen' ? 1 : o.z); o.y += o.vy * dt; o.rot += 0.01
      }
      things = things.filter((o) => !o.dead && o.x > -80 && o.x < W + 80 && o.y < H + 80 && o.y > -120)
      if (g === 'schwarmsog' && D3) items.push({ type: 'hole', x: W / 2, y: H / 2, s: 60 })
      else if (g === 'schwarmsog') {
        const bh = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, 60)
        bh.addColorStop(0, '#000'); bh.addColorStop(0.45, '#000'); bh.addColorStop(0.6, 'rgba(255,180,90,0.6)'); bh.addColorStop(1, 'transparent')
        ctx.fillStyle = bh; ctx.beginPath(); ctx.arc(W / 2, H / 2, 60, 0, Math.PI * 2); ctx.fill()
      }
      for (const o of [...things].sort((a, b) => a.z - b.z)) {
        if (D3) { items.push(thingItem(o)); continue }
        if (o.kind === 'shard' || o.kind === 'gold' || o.kind === 'pink') {
          ctx.strokeStyle = 'rgba(180,220,255,0.16)'; ctx.lineWidth = o.r * o.z * 0.8; ctx.lineCap = 'round'
          ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x - o.vx * 0.1, o.y - o.vy * 0.1); ctx.stroke()
        }
        if (o.kind === 'jelly') drawJelly(ctx, o, t); else if (o.kind === 'streak') drawStreak(ctx, o); else drawShard(ctx, o, t)
      }
      ctx.font = '800 12px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#06081a'
      for (const o of things) if (o.kind === 'power') ctx.fillText(o.pu === 'time' ? '+3s' : '×2', o.x, o.y + 1)
      if (g === 'farbwechsel') hud.value = tl(target === 'shard' ? 'Ziel: Blau' : target === 'gold' ? 'Ziel: Gold' : 'Ziel: Pink')
    } else if (g === 'zahlenfolge') {
      ctx.font = '700 15px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      for (const o of orbs) {
        if (D3) items.push({ type: 'orb', x: o.x, y: o.y, s: 17, color: o.n === nextOrb ? '#ffd76a' : '#7fe3ff', lit: o.n === nextOrb })
        else orbGlow(ctx, o.x, o.y, 16, o.n === nextOrb ? 'rgba(255,215,106,0.8)' : 'rgba(127,227,255,0.6)')
        ctx.fillStyle = '#06081a'; ctx.fillText(String(o.n), o.x, o.y + 1)
      }
      hud.value = tl(`Nächste: ${nextOrb}`)
    } else if (g === 'memory') {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
      for (const c of cards) {
        if (D3) {
          c.flip = (c.flip ?? 0) + ((c.open || c.done ? 1 : 0) - (c.flip ?? 0)) * Math.min(1, dt * 10)
          items.push({ type: 'card', x: c.x + c.w / 2, y: c.y + c.h / 2, s: 1, w: c.w, h: c.h, sym: c.sym, flip: c.flip, done: c.done })
          continue
        }
        const gg = ctx.createLinearGradient(c.x, c.y, c.x + c.w, c.y + c.h)
        gg.addColorStop(0, c.done ? 'rgba(125,255,176,0.35)' : c.open ? 'rgba(127,227,255,0.35)' : 'rgba(60,70,160,0.6)'); gg.addColorStop(1, 'rgba(20,24,60,0.8)')
        ctx.fillStyle = gg; ctx.strokeStyle = c.done ? '#7dffb0' : c.open ? '#7fe3ff' : 'rgba(170,190,255,0.4)'; ctx.lineWidth = 1.5
        ctx.beginPath(); ctx.roundRect(c.x, c.y, c.w, c.h, 12); ctx.fill(); ctx.stroke()
        ctx.font = `${Math.min(c.w, c.h) * 0.45}px system-ui`; ctx.fillStyle = '#fff'
        ctx.fillText(c.open || c.done ? c.sym : '✦', c.x + c.w / 2, c.y + c.h / 2 + 2)
      }
    } else if (g === 'reaktion') {
      if (rx.state === 'wait' && t >= rx.at) { rx = { state: 'go', at: t }; m3d?.shock(W / 2, H / 2, '#ffd76a', 160, 0.7); m3d?.kick(0.5) }
      if (rx.state === 'cool' && t >= rx.at) rx = { state: 'wait', at: t + 1000 + Math.random() * 2200 }
      const lit = rx.state === 'go'
      if (D3) items.push({ type: 'core', x: W / 2, y: H / 2, s: lit ? 46 : 26, color: lit ? '#ffd76a' : '#5a6ad0', lit })
      else orbGlow(ctx, W / 2, H / 2, lit ? 46 : 26, lit ? 'rgba(255,215,106,0.9)' : 'rgba(90,100,180,0.5)', lit ? 1 : 0.4)
      ctx.fillStyle = '#dfe4f7'; ctx.font = '600 14px Inter, sans-serif'; ctx.textAlign = 'center'
      ctx.fillText(lit ? tl('JETZT!') : rx.state === 'wait' ? tl('warten …') : '', W / 2, H / 2 + 80)
    } else if (g === 'asteroiden') {
      if (t - lastSpawn > Math.max(260, 600 - el2 * 10)) {
        lastSpawn = t
        const rock = Math.random() < 0.55
        things.push({ x: 20 + Math.random() * (W - 40), y: -30, z: 1, vx: (Math.random() - 0.5) * 30, vy: (rock ? 120 : 100) + el2 * 6, r: rock ? 16 + Math.random() * 14 : 11, kind: rock ? 'rock' : 'shard', rot: 0, born: t, hp: 1 })
      }
      const pad = Math.max(110, H * 0.2), sx = shipX * W, sy = H - pad
      // Steuerzone unter dem Jäger
      const zy = H - pad + 40
      const zg = ctx.createLinearGradient(0, zy, 0, H)
      zg.addColorStop(0, 'rgba(127,227,255,0)'); zg.addColorStop(1, 'rgba(127,227,255,0.10)')
      ctx.fillStyle = zg; ctx.fillRect(0, zy, W, H - zy)
      ctx.strokeStyle = 'rgba(127,227,255,0.25)'; ctx.setLineDash([4, 6]); ctx.beginPath(); ctx.moveTo(14, zy); ctx.lineTo(W - 14, zy); ctx.stroke(); ctx.setLineDash([])
      ctx.fillStyle = 'rgba(189,244,255,0.45)'; ctx.font = '600 12px Inter, sans-serif'; ctx.textAlign = 'center'
      ctx.fillText(tl('Hier wischen zum Steuern'), W / 2, H - pad / 2 + 22)
      ctx.beginPath(); ctx.arc(sx, H - pad / 2 + 2, 5, 0, Math.PI * 2); ctx.fill()
      for (const o of things) {
        o.x += o.vx * dt; o.y += o.vy * dt; o.rot += 0.02
        if (!o.dead && Math.hypot(o.x - sx, o.y - sy) < o.r + 14) {
          o.dead = true
          if (o.kind === 'rock') { if (t > invulnUntil) { add(-3, sx, sy - 30); invulnUntil = t + 1000 } } else add(1, sx, sy - 30)
        }
      }
      things = things.filter((o) => !o.dead && o.y < H + 40)
      for (const o of things) { if (D3) items.push(thingItem(o)); else if (o.kind === 'rock') drawRock(ctx, o); else drawShard(ctx, o, t) }
      // Jäger
      if (D3) items.push({ type: 'ship', x: sx, y: sy, s: 15, alpha: t < invulnUntil ? 0.4 : 1 })
      else {
        ctx.save(); ctx.translate(sx, sy); if (t < invulnUntil && Math.floor(t / 100) % 2) ctx.globalAlpha = 0.4
        ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 16; ctx.fillStyle = '#bdf4ff'
        ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(12, 12); ctx.lineTo(0, 6); ctx.lineTo(-12, 12); ctx.closePath(); ctx.fill()
        ctx.fillStyle = '#ffb36a'; ctx.beginPath(); ctx.arc(0, 14 + Math.random() * 3, 4, 0, Math.PI * 2); ctx.fill()
        ctx.restore(); ctx.globalAlpha = 1; ctx.shadowBlur = 0
      }
    } else if (g === 'herzschlag') {
      const R0 = Math.min(W, H) * 0.12
      if (t - lastRing > Math.max(520, 1100 - el2 * 18)) { lastRing = t; rings.push({ born: t, speed: 140 + el2 * 4 }) }
      const beat = 0.5 + 0.5 * Math.sin(t / 180)
      if (D3) { items.push({ type: 'core', x: W / 2, y: H / 2, s: R0 * (0.8 + beat * 0.12), color: '#ff8ac8', lit: beat > 0.7 }); items.push({ type: 'ring', x: W / 2, y: H / 2, s: R0, dim: true }) }
      else {
        orbGlow(ctx, W / 2, H / 2, R0 * (0.85 + beat * 0.1), 'rgba(255,140,200,0.8)')
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(W / 2, H / 2, R0, 0, Math.PI * 2); ctx.stroke()
      }
      rings = rings.filter((r) => { const rad = ringRadius(r, t); if (rad < R0 - 26 && !r.hit) { combo.value = 0; r.hit = true } return rad > 4 })
      for (const r of rings) {
        const rad = ringRadius(r, t)
        if (D3) { items.push({ type: 'ring', x: W / 2, y: H / 2, s: Math.max(1, rad), dim: !!r.hit }); continue }
        ctx.strokeStyle = r.hit ? 'rgba(160,170,220,0.25)' : 'rgba(255,215,106,0.9)'; ctx.lineWidth = r.hit ? 2 : 4
        ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.max(1, rad), 0, Math.PI * 2); ctx.stroke()
      }
    } else if (g === 'sternbild') {
      const showing = t < showUntil
      let lit = -1
      if (showing) { const k = Math.floor((t - (showUntil - seq.length * 650)) / 650); if (k >= 0 && k < seq.length && (t - (showUntil - seq.length * 650)) % 650 < 450) lit = seq[k] }
      if (t - flashAt < 250) lit = flashStar
      ctx.strokeStyle = 'rgba(170,190,255,0.15)'; ctx.lineWidth = 1
      ctx.beginPath(); starPts.forEach((p, i) => i ? ctx.lineTo(p.x * W, p.y * H) : ctx.moveTo(p.x * W, p.y * H)); ctx.stroke()
      starPts.forEach((p, i) => {
        if (D3) items.push({ type: 'orb', x: p.x * W, y: p.y * H, s: i === lit ? 24 : 14, color: i === lit ? '#ffd76a' : '#7fe3ff', lit: i === lit })
        else orbGlow(ctx, p.x * W, p.y * H, i === lit ? 26 : 14, i === lit ? 'rgba(255,215,106,0.95)' : 'rgba(127,227,255,0.45)', i === lit ? 1 : 0.5)
      })
      hud.value = showing ? tl('Merken …') : tl(`Nachtippen ${inputIdx}/${seq.length}`)
    }
    drawTimer(ctx, W, 1 - el2 / total, left.value, t)
    drawCombo(ctx, W, H, combo.value, t)
    if (t < doubleUntil) {
      const k = Math.min(1, (doubleUntil - t) / 6000)
      ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '800 15px "Space Grotesk", Inter, sans-serif'
      ctx.shadowColor = '#c9a0ff'; ctx.shadowBlur = 14; ctx.fillStyle = '#e4d2ff'; ctx.fillText('×2', W / 2, 62)
      ctx.fillStyle = 'rgba(201,160,255,0.85)'; ctx.fillRect(W / 2 - 22, 72, 44 * k, 3); ctx.restore()
    }
    if (el2 >= total) { fx.flash('#ffffff', 260); fx.ring(W / 2, H / 2, '#ffd76a', 120); void finish() }
  }
  pops = pops.filter((p) => t - p.t < 800)
  for (const p of pops) drawPop(ctx, p.x, p.y, p.text, p.color, (t - p.t) / 800)
  fx.update(dt); fx.draw(ctx, W, H, t)
  if (D3) m3d!.render(items, t)
  if (import.meta.env.DEV && shotWanted) {
    // Nur für Testbilder: alle Ebenen direkt nach dem Rendern zusammensetzen (danach ist der WebGL-Puffer leer)
    shotWanted = false
    const o = document.createElement('canvas'); o.width = el.width; o.height = el.height
    const ox = o.getContext('2d')!
    for (const c of [back.value, canvas3d.value, el]) if (c && (D3 || c === el)) ox.drawImage(c, 0, 0, o.width, o.height)
    shotUrl = o.toDataURL('image/png')
  }
  if (phase.value === 'ready') {
    const k = 1 - ((performance.now() - (cdStart())) % 650) / 650
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(0.8 + k * 0.5, 0.8 + k * 0.5)
    ctx.globalAlpha = Math.min(1, k * 1.6); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.font = '800 96px "Space Grotesk", Inter, sans-serif'; ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(2,4,18,0.8)'; ctx.strokeText(String(count.value), 0, 0)
    ctx.shadowColor = '#9fe8ff'; ctx.shadowBlur = 28; ctx.fillStyle = '#fff'; ctx.fillText(String(count.value), 0, 0)
    ctx.restore()
  }
  raf = requestAnimationFrame(frame)
}
onMounted(() => {
  raf = requestAnimationFrame(frame)
  // 3D-Ebene nachladen (eigener Teil des Pakets); ohne WebGL bleibt die 2D-Darstellung
  if (webglOk()) void import('../mg3d').then(({ Mg3D: Cls }) => {
    try { if (!canvas3d.value) return; m3d = new Cls(canvas3d.value, '#7fa8ff'); m3d.setTheme(theme.a, theme.b, theme.star); use3d.value = true } catch { m3d = null; use3d.value = false }
  }).catch(() => { use3d.value = false })
})
onBeforeUnmount(() => { cancelAnimationFrame(raf); clearTimeout(cd); unsubTop(); m3d?.dispose(); m3d = null })
let shotWanted = false, shotUrl = ''
if (import.meta.env.DEV) {
  const w = window as unknown as { __mg?: () => unknown; __mgShot?: () => Promise<string> }
  w.__mg = () => ({ m3d, use3d: use3d.value, things: things.length, phase: phase.value, score: score.value })
  w.__mgShot = () => new Promise((res) => { shotUrl = ''; shotWanted = true; const wait = () => (shotUrl ? res(shotUrl) : setTimeout(wait, 30)); wait() })
}
</script>

<template>
  <div class="mg-back" @click.self="phase !== 'play' && phase !== 'ready' && emit('close')">
    <div class="mg" role="dialog" aria-modal="true" :aria-label="$t(game.name)">
      <header>
        <strong><Sparkles :size="16" /> {{ game.icon }} {{ $t(game.name) }}</strong>
        <span v-if="phase === 'play'" class="hud">⏱ {{ left }} s · ✦ {{ score }}<template v-if="combo >= 3"> · {{ $t(`Combo ${combo}`) }}</template><template v-if="hud"> · {{ hud }}</template></span>
        <button class="x" :disabled="phase === 'play' || phase === 'ready'" :title="phase === 'play' || phase === 'ready' ? $t('Während der Runde nicht möglich') : $t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="16" /></button>
      </header>
      <div class="stage">
        <canvas ref="back" class="layer" v-show="use3d" />
        <canvas ref="canvas3d" class="layer" v-show="use3d" />
        <canvas ref="canvas" class="layer front" @pointerdown="hit" @pointermove="move" />
        <component :is="p10Comp" v-if="phase === 'play' && isP && p10Comp" :key="runKey" :seed="roundSeed" @hud="onP10Hud" @done="onP10Done" />
      </div>
      <div v-if="phase === 'intro'" class="over">
        <p class="kicker">{{ isDaily ? $t(`Minispiel des Tages · 1 von ${MINIGAMES.length}`) : $t('Übung · ohne Belohnung') }}</p>
        <div class="bigicon" aria-hidden="true">{{ game.icon }}</div>
        <h3>{{ $t(game.name) }}</h3>
        <p class="chips"><span>⏱ {{ durationShow }} s</span><template v-if="isDaily"><span>🎯 {{ $t(`${playsLeft} / ${MINIGAME_PLAYS} Runden`) }}</span><span>⧗ {{ $t('ab 18 Punkten') }}</span></template><span v-if="best > 0">🏅 {{ $t(`Dein Bestwert: ${best}`) }}</span></p>
        <p>{{ $t(game.rules) }}</p>
        <p v-if="tapShow" class="tip">{{ $t('Neu: Grüne und violette Leuchtkugeln geben +3 Sekunden oder doppelte Punkte. Ab Combo 8 gibt es Bonuspunkte, und in der zweiten Hälfte wartet ein Boss.') }}</p>
        <p v-if="isDaily" class="small">{{ $t(`${durationShow} Sekunden. Jeder Punkt bringt etwa eine Minute deiner Produktion, ab 18 Punkten Chronit.`) }}
          {{ $t(`Noch ${playsLeft} von ${MINIGAME_PLAYS} Runden heute.`) }} {{ $t(`Morgen: ${tomorrow.icon} ${$t(tomorrow.name)}.`) }}</p>
        <p v-else class="small">{{ $t(`Übungsrunde: ${durationShow} Sekunden, keine Belohnung und kein Rundenzähler. Die Belohnung gibt es heute für ${dailyDef.icon} ${$t(dailyDef.name)}.`) }}</p>
        <p v-if="error" class="err">{{ error }}</p>
        <button type="button" class="weekbtn" :aria-expanded="pickOpen" @click="pickOpen = !pickOpen">{{ pickOpen ? $t('Spielauswahl schließen') : $t('Anderes Spiel üben') }}</button>
        <ul v-if="pickOpen" class="pick" :aria-label="$t('Alle Minispiele')">
          <li v-for="g in MINIGAMES" :key="g.key"><button type="button" :class="{ on: g.key === game.key }" :aria-pressed="g.key === game.key" @click="selectGame(g)">{{ g.icon }} {{ $t(g.name) }}<small v-if="g.key === dailyKey"> ★ {{ $t('heute') }}</small></button></li>
        </ul>
        <ol v-if="top.length" class="top" :data-title="$t('Bestenliste heute')"><li v-for="(e, i) in top.slice(0, 5)" :key="e.uid" :class="{ me: e.uid === myUid }"><span>{{ i + 1 }}. {{ e.name }}</span><b>{{ e.score }}</b></li><li v-if="myRank >= 5" class="me"><span>{{ myRank + 1 }}. {{ $t('Du') }}</span><b>{{ top[myRank].score }}</b></li></ol>
        <button type="button" class="weekbtn" :aria-expanded="weekOpen" @click="toggleWeek">{{ weekOpen ? $t('Wochenrückblick schließen') : $t('Wochenrückblick: Sieger der letzten Tage') }}</button>
        <ul v-if="weekOpen" class="week" aria-live="polite">
          <li v-if="!week">{{ $t('Wird geladen …') }}</li>
          <li v-else-if="!week.length">{{ $t('Noch keine Ergebnisse aus den letzten Tagen.') }}</li>
          <li v-for="w in week" :key="w.day"><span>{{ w.game.icon }} {{ $t(w.game.name) }}</span><b>{{ w.win ? w.win.name + ' · ' + w.win.score : '–' }}</b><small v-if="w.mine">{{ $t(`du: ${w.mine}`) }}</small></li>
        </ul>
        <p v-if="isDaily && playsLeft <= 0" class="small">{{ $t(`Heute sind alle ${MINIGAME_PLAYS} Runden gespielt. Morgen wartet ${tomorrow.icon} ${$t(tomorrow.name)}.`) }}</p>
        <button class="go" :disabled="(isDaily && playsLeft <= 0) || starting" @click="start">{{ !isDaily ? $t('Üben') : playsLeft > 0 ? $t('Los geht’s') : $t('Morgen wieder') }}</button>
      </div>
      <div v-else-if="phase === 'done'" class="over" aria-live="polite">
        <h3>✦ {{ $t(`${shownScore} Punkte`) }}</h3>
        <div class="starsrow" aria-hidden="true"><span v-for="i in 3" :key="i" :class="{ on: i <= starCount }" :style="{ animationDelay: i * 0.25 + 's' }">★</span></div>
        <p v-if="newRecord" class="champ">🏅 {{ $t('Neuer Bestwert!') }}</p>
        <p v-if="isDaily && myRank === 0 && top.length > 1" class="champ">🏆 {{ $t('Platz 1 heute!') }}</p>
        <p v-if="!isDaily" class="small">{{ $t('Übungsrunde: keine Belohnung.') }}</p>
        <p v-else-if="busy">{{ $t('Wird gutgeschrieben …') }}</p>
        <p v-else-if="result">{{ $t(`+${fmt(result.res.erz)} Erz · +${fmt(result.res.kristall)} Kristall · +${fmt(result.res.plasma)} Plasma`) }}<template v-if="result.chronit"> · +{{ result.chronit }} ⧗</template></p>
        <p v-if="foundFrag" class="fragf">🧩 {{ $t(`Relikt-Fragment: ${fragName(foundFrag)}`) }}</p>
        <p v-if="lootLine" class="fragf">{{ $t('Neue Beute im Lager') }}: {{ lootLine }}</p>
        <p v-if="error" class="err">{{ error }}</p>
        <ol v-if="top.length" class="top" :data-title="$t('Bestenliste heute')"><li v-for="(e, i) in top.slice(0, 5)" :key="e.uid" :class="{ me: e.uid === myUid }"><span>{{ i + 1 }}. {{ e.name }}</span><b>{{ e.score }}</b></li><li v-if="myRank >= 5" class="me"><span>{{ myRank + 1 }}. {{ $t('Du') }}</span><b>{{ top[myRank].score }}</b></li></ol>
        <button v-if="!busy && !isDaily" class="again" @click="again">{{ $t('Noch eine Übungsrunde') }}</button>
        <button v-else-if="!busy && playsLeft > 0" class="again" @click="again">{{ $t(`Noch eine Runde (${playsLeft} übrig)`) }}</button>
        <button class="go" @click="emit('close')">{{ $t('Weiter') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mg-back { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(2,3,10,0.6); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); padding: 12px; }
.mg { position: relative; width: min(520px, 100%); height: min(640px, 88vh); border-radius: 22px; overflow: hidden; display: grid; grid-template-rows: auto 1fr;
  background: linear-gradient(160deg, rgba(20,26,60,0.85), rgba(8,11,28,0.92)); border: 1px solid var(--line-strong); box-shadow: 0 30px 80px rgba(0,0,0,0.6), 0 0 60px rgba(120,80,255,0.2); }
header { display: flex; align-items: center; gap: 10px; padding: 10px 12px; font-family: var(--display); }
header strong { display: inline-flex; align-items: center; gap: 6px; color: #bdf4ff; white-space: nowrap; }
.hud { margin-left: auto; font-variant-numeric: tabular-nums; color: #ffe39a; font-size: 13px; text-align: right; }
.x { margin-left: auto; display: grid; place-items: center; min-width: 40px; min-height: 40px; padding: 0 !important; border-radius: 10px; }
.hud + .x { margin-left: 8px; }
.stage { position: relative; min-height: 0; }
.layer { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
canvas { touch-action: none; cursor: crosshair; }
.layer:not(.front) { pointer-events: none; }
.over { position: absolute; inset: 52px 0 0; display: grid; place-content: center; text-align: center; gap: 10px; padding: 24px; background: radial-gradient(circle at 50% 40%, rgba(10,14,40,0.6), rgba(4,5,14,0.85)); overflow-y: auto; }
.over h3 { margin: 0; font-size: 24px; background: linear-gradient(90deg, #fff, #9fe8ff, #c9b6ff); -webkit-background-clip: text; background-clip: text; color: transparent; }
.over p { margin: 0; color: #dfe4f7; line-height: 1.5; }
.kicker { font-size: 10.5px; letter-spacing: 1.2px; text-transform: uppercase; color: var(--gold) !important; }
.over .small { font-size: 12px; color: var(--muted); }
.go { justify-self: center; padding: 11px 26px; border-radius: 14px; font-weight: 700; color: #06081a; border: none; background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 10px 30px rgba(140,160,255,0.35); }
.err { color: #ff8a8a; }
.bigicon { font-size: 58px; line-height: 1; filter: drop-shadow(0 0 18px rgba(150,200,255,0.7)); animation: floaty 3.2s ease-in-out infinite; }
@keyframes floaty { 50% { transform: translateY(-8px) rotate(4deg); } }
.chips { display: flex; justify-content: center; flex-wrap: wrap; gap: 6px; }
.chips span { padding: 3px 10px; border-radius: 999px; font-size: 11.5px; border: 1px solid rgba(150,180,255,0.3); background: rgba(20,26,60,0.6); color: #cfe0ff; }
.starsrow { display: flex; justify-content: center; gap: 6px; font-size: 34px; color: rgba(255,255,255,0.16); }
.starsrow span.on { color: #ffd76a; text-shadow: 0 0 16px rgba(255,200,80,0.8); animation: starin .5s cubic-bezier(.2,.8,.3,1) both; }
@keyframes starin { from { transform: scale(0.2) rotate(-60deg); opacity: 0; } }
.champ { color: var(--gold) !important; font-weight: 800; }
.over .tip { font-size: 12px; color: #c9b6ff; padding: 6px 10px; border-radius: 10px; border: 1px solid rgba(201,182,255,0.28); background: rgba(40,30,90,0.4); }
.go { position: relative; overflow: hidden; }
.go::after { content: ''; position: absolute; inset: 0; background: linear-gradient(110deg, transparent 30%, rgba(255,255,255,0.45) 50%, transparent 70%); transform: translateX(-120%); animation: shine 3s ease-in-out infinite; }
@keyframes shine { 60%, 100% { transform: translateX(120%); } }
.fragf { color: #ffd76a !important; font-weight: 700; animation: pop .6s cubic-bezier(.2,.8,.3,1); }
@keyframes pop { from { transform: scale(0.4) rotateY(180deg); opacity: 0; } }
.top { list-style: none; margin: 0 auto; padding: 8px 12px; min-width: 220px; display: grid; gap: 3px; border-radius: 12px; background: rgba(8,12,30,0.7); border: 1px solid rgba(255,215,106,0.3); font-size: 13px; text-align: left; }
.top li.me { color: var(--mint); font-weight: 600; }
.top li { display: flex; justify-content: space-between; gap: 12px; } .top b { color: var(--gold); }
.again { justify-self: center; padding: 8px 18px; border-radius: 12px; font-size: 13px; }
@media (max-height: 520px) {
  .mg { height: 96vh; }
  .over { padding: 10px 16px; gap: 6px; }
  .over h3 { font-size: 20px; }
  .bigicon { display: none; }
  .starsrow { font-size: 24px; }
}
@media (prefers-reduced-motion: reduce) { .bigicon, .go::after, .fragf, .starsrow span.on { animation: none; } }
.top::before { content: attr(data-title); font-size: 10px; letter-spacing: 1px; text-transform: uppercase; color: var(--gold); }
.pick { list-style: none; margin: 0 auto; padding: 6px; max-width: 100%; display: flex; flex-wrap: wrap; justify-content: center; gap: 5px; border-radius: 12px; background: rgba(8,12,30,0.7); border: 1px solid rgba(150,180,255,0.25); }
.pick button { font-size: 12px; padding: 5px 10px; min-height: 34px; border-radius: 999px; }
.pick button.on { border-color: var(--gold) !important; color: var(--gold); }
.pick small { color: var(--gold); }
.weekbtn { justify-self: center; font-size: 12px; padding: 5px 12px; border-radius: 999px; min-height: 30px; }
.week { list-style: none; margin: 0 auto; padding: 8px 12px; min-width: 240px; max-width: 100%; display: grid; gap: 4px; border-radius: 12px; background: rgba(8,12,30,0.7); border: 1px solid rgba(150,180,255,0.25); font-size: 12.5px; text-align: left; }
.week li { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.week b { color: var(--gold); } .week small { color: var(--mint); width: 100%; text-align: right; }
</style>
