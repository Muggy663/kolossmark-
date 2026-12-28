<script setup lang="ts">
// Kampf-Wiedergabe wie eine Filmszene: Anflug mit Warpblitz, Kamerafahrten, Salven mit fliegenden
// Geschossen, Explosionen mit Druckwelle und Trümmern, Zeitlupe beim entscheidenden Treffer.
// Rein visuell, berechnet aus den Rundenständen des Berichts.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { t as tl } from '../i18n'
import { SkipForward, RotateCcw, X, Play, Pause, ChevronsRight } from 'lucide-vue-next'
import { rng } from '../shared/world'
import { hashSeed, type Army } from '../shared/combat'
import { UNITS, UNIT_KEYS, DEFENSE_KEYS, type UnitKey } from '../shared/units'
import type { Report } from '../shared/types'
import { fmt } from '../format'
import { summarize } from '../shared/battleSummary'
import type { Battle3D, B3Shot } from '../battle3d'
import { HEROES, isHeroKey } from '../shared/heroes'

import { enemyOf } from '../shared/k3enemy'
const props = defineProps<{ report: Report; myName?: string; /** k3: Riss-Gegner (Schlüssel aus FOES), falls der Aufrufer ihn kennt. */ foe?: string }>()
const emit = defineEmits<{ close: [] }>()

const canvas = ref<HTMLCanvasElement | null>(null)
/** 3D-Bühne (Three.js), sonst die bisherige 2D-Zeichnung. Umschalter oben rechts, Wahl wird gemerkt. */
const canvas3d = ref<HTMLCanvasElement | null>(null)
const mode3d = ref(localStorage.getItem('km-replay3d') !== '0')
const ready3d = ref(false)
let b3: Battle3D | null = null, b3Job: Promise<void> | null = null
const round = ref(0)
const finished = ref(false)
const W = 960, H = 540
const b = props.report.battle
/** Kommandant der Angreifer (falls dabei). */
const heroName = computed(() => isHeroKey(props.report.hero) ? `${tl(HEROES[props.report.hero].name)}, ${tl(HEROES[props.report.hero].role)}` : '')
const INTRO = 2600, ROUND = b.rounds.length > 5 ? 2500 : 3200
const END = INTRO + b.rounds.length * ROUND
const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

// ── Einheiten ──
type Weapon = 'bolt' | 'beam' | 'orb' | 'bomb' | 'zap' | null
const LOOK: Record<UnitKey, { size: number; weapon: Weapon }> = {
  jaeger: { size: 8, weapon: 'bolt' }, wespe: { size: 8, weapon: 'bolt' }, frachter: { size: 10, weapon: 'bolt' }, spaeher: { size: 6, weapon: null },
  lanze: { size: 15, weapon: 'beam' }, rochen: { size: 17, weapon: 'bomb' }, tragwal: { size: 22, weapon: 'bolt' }, leviathan: { size: 34, weapon: 'beam' },
  stachel: { size: 10, weapon: 'bolt' }, nessel: { size: 11, weapon: 'zap' }, plasmawerfer: { size: 12, weapon: 'orb' }, sporenkanone: { size: 16, weapon: 'orb' }, membran: { size: 7, weapon: null },
}
interface Unit { key: UnitKey; side: 'a' | 'd'; x: number; y: number; s: number; alive: boolean; doomed: boolean; ph: number; delay: number; hitAt: number; value: number }
const r = rng(hashSeed(props.report.id))

// Große Armeen: ein Symbol steht für mehrere Einheiten
const totalUnits = Object.values(b.attackerStart).reduce((s, n) => s + (n ?? 0), 0) + Object.values(b.defenderStart).reduce((s, n) => s + (n ?? 0), 0)
const scale = Math.max(1, Math.ceil(totalUnits / 90))
const vis = (n = 0) => Math.ceil(n / scale)

// Rücken des Kolosses: weiter Bogen unten im Bild
const backY = (x: number) => 452 - Math.sin(((x + 120) / (W + 240)) * Math.PI) * 92

function makeUnits(army: Army, side: 'a' | 'd'): Unit[] {
  const out: Unit[] = []
  const defs = UNIT_KEYS.filter((k) => UNITS[k].kind === 'defense').reduce((n, k) => n + vis(army[k]), 0)
  let di = 0
  for (const k of UNIT_KEYS) {
    const u = UNITS[k], heavy = u.cls === 'schwer'
    for (let i = 0; i < vis(army[k]); i++) {
      let x: number, y: number
      if (side === 'a') { x = (heavy ? 760 : 620) + r() * 150; y = 70 + r() * 250 }
      else if (u.kind === 'defense') { x = 70 + ((di++ + 0.5) / Math.max(1, defs)) * 500 + (r() - 0.5) * 18; y = backY(x) - 2 }
      else { x = 110 + r() * 380; y = 250 + r() * 100 }
      out.push({ key: k, side, x, y, s: LOOK[k].size, alive: true, doomed: false, ph: r() * 6.28, delay: r() * 900, hitAt: -1e9, value: (u.cost.erz + u.cost.kristall + u.cost.plasma) * scale })
    }
  }
  // Große Schiffe hinten zeichnen
  return out.sort((p, q) => q.s - p.s)
}
const attackers = makeUnits(b.attackerStart, 'a')
const defenders = makeUnits(b.defenderStart, 'd')
const all = [...defenders, ...attackers]
const startValue = { a: attackers.reduce((s, u) => s + u.value, 0) || 1, d: defenders.reduce((s, u) => s + u.value, 0) || 1 }
const bar = { a: 1, d: 1 }

// ── Effekte ──
interface Shot { kind: Exclude<Weapon, null>; from: Unit; to: Unit; t0: number; dur: number; kill: boolean; done: boolean; side: 'a' | 'd'; fx: number; fy: number; heavy: boolean }
interface Part { x: number; y: number; z?: number; vx: number; vy: number; t0: number; life: number; size: number; kind: 'spark' | 'smoke' | 'debris' | 'flash' | 'ring' | 'trail'; color: string; rot: number }
let shots: Shot[] = []
let parts: Part[] = []
let cards: { text: string; sub?: string; t0: number; big?: boolean }[] = []
const domeHits: number[] = []

// ── Zeit und Kamera ──
let st = 0                 // Szenenzeit (läuft in Zeitlupe langsamer)
let last = 0, raf = 0, slowUntil = 0, freezeUntil = 0
/** v0.105 p8: Zeitlupe (0,25×) und Zoom auf den entscheidenden Treffer. Aus bei reduzierter Bewegung und km-lessmotion. */
let zoomUntil = 0, zoomAt = { x: 0, y: 0 }
const isCalm = () => calm || (typeof document !== 'undefined' && document.documentElement.classList.contains('km-lessmotion'))
let shake = 0
const cam = { x: W / 2, y: H / 2, z: 1 }
let roundsStarted = -1

const muzzle = (u: Unit, t: number) => { const p = pos(u, t); return { x: p.x + (u.side === 'a' ? -u.s : u.s * 0.9), y: p.y - (UNITS[u.key].kind === 'defense' ? u.s * 0.9 : 0) } }
/** Aktuelle Position mit Schweben, Anflug und Vorstoß in der eigenen Salve. */
function pos(u: Unit, t: number) {
  if (UNITS[u.key].kind === 'defense') return { x: u.x, y: u.y }
  let x = u.x + Math.sin(t / 900 + u.ph) * 6, y = u.y + Math.sin(t / 620 + u.ph * 1.7) * 4
  if (u.side === 'a') {
    const k = Math.max(0, Math.min(1, (t - 500 - u.delay) / 700))
    x += (1 - easeOut(k)) * 900
    const ri = Math.floor((t - INTRO) / ROUND), rt = (t - INTRO) - ri * ROUND
    if (ri >= 0 && ri < b.rounds.length) x -= Math.sin(Math.min(1, rt / 2400) * Math.PI) * 34
    if (b.retreat === 'attacker' && t > END) { const k = Math.min(1, (t - END) / 1400); x += k * k * 900 }
  }
  return { x, y }
}
const easeOut = (k: number) => 1 - (1 - k) ** 3
const ease = (k: number) => k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2

// ── Runden planen: Opfer stehen fest, ihre Todesschüsse werden in die Salve eingeplant ──
function planRound(i: number, t0: number) {
  const snap = b.rounds[i]
  for (const [list, army] of [[defenders, snap.defender], [attackers, snap.attacker]] as const) {
    for (const k of UNIT_KEYS) {
      const alive = list.filter((u) => u.key === k && u.alive && !u.doomed)
      let kill = alive.length - vis(army[k])
      while (kill-- > 0) {
        const v = alive.splice(Math.floor(r() * alive.length), 1)[0]
        v.doomed = true
        fire(v.side === 'd' ? attackers : defenders, v, t0 + 500 + r() * 1500, true)
      }
    }
  }
  // Füllfeuer: Treffer ohne Abschuss (Schildfunken)
  const fill = (from: Unit[], to: Unit[], n: number, off: number) => {
    for (let j = 0; j < Math.min(n, 26); j++) {
      const targets = to.filter((u) => u.alive)
      if (!targets.length) return
      fire(from, targets[Math.floor(r() * targets.length)], t0 + off + r() * 1900, false)
    }
  }
  fill(attackers, defenders, Math.ceil(snap.attackerShots / scale / 2), 250)
  fill(defenders, attackers, Math.ceil(snap.defenderShots / scale / 2), 450)
}
function fire(from: Unit[], to: Unit, t0: number, kill: boolean) {
  const shooters = from.filter((u) => u.alive && LOOK[u.key].weapon && (!u.doomed || !kill))
  const s = shooters.length ? shooters[Math.floor(r() * shooters.length)] : null
  if (!s) { if (kill) shots.push({ kind: 'bolt', from: to, to, t0, dur: 1, kill, done: false, side: to.side === 'a' ? 'd' : 'a', fx: 0, fy: 0, heavy: false }); return }
  const kind = LOOK[s.key].weapon!
  const dur = kind === 'beam' ? 380 : kind === 'zap' ? 160 : kind === 'orb' ? 900 : kind === 'bomb' ? 1000 : 420
  shots.push({ kind, from: s, to, t0, dur, kill, done: false, side: s.side, fx: 0, fy: 0, heavy: s.s >= 15 })
}

// ── Partikel ──
function burst(x: number, y: number, size: number, side: 'a' | 'd', big: boolean, z = 0) {
  const hot = side === 'a' ? '#ffb36a' : '#7fe3ff', n0 = parts.length
  parts.push({ x, y, vx: 0, vy: 0, t0: st, life: big ? 260 : 160, size: size * (big ? 6 : 4), kind: 'flash', color: '#fff6e0', rot: 0 })
  parts.push({ x, y, vx: 0, vy: 0, t0: st, life: big ? 700 : 480, size: size * (big ? 7 : 4.5), kind: 'ring', color: hot, rot: 0 })
  const n = big ? 34 : 16
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, v = (0.12 + r() * 0.35) * (big ? 1.6 : 1)
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t0: st, life: 350 + r() * 450, size: 1 + r() * 2, kind: 'spark', color: r() < 0.5 ? '#ffe9b0' : hot, rot: 0 })
  }
  for (let i = 0; i < (big ? 10 : 5); i++) {
    const a = r() * 6.28, v = 0.05 + r() * 0.16
    parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.02, t0: st, life: 900 + r() * 700, size: size * (0.35 + r() * 0.3), kind: 'debris', color: side === 'a' ? '#5a3a30' : '#2a4058', rot: r() * 6.28 })
  }
  for (let i = 0; i < (big ? 8 : 4); i++) {
    parts.push({ x: x + (r() - 0.5) * size, y: y + (r() - 0.5) * size, vx: (r() - 0.5) * 0.04, vy: -0.015 - r() * 0.03, t0: st + 80, life: 1400 + r() * 900, size: size * (0.8 + r()), kind: 'smoke', color: '', rot: 0 })
  }
  for (let i = n0; i < parts.length; i++) parts[i].z = z
  if (parts.length > 900) parts.splice(0, parts.length - 900)
}
function spark(x: number, y: number, color: string, z = 0) {
  for (let i = 0; i < 6; i++) { const a = r() * 6.28, v = 0.08 + r() * 0.2; parts.push({ x, y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t0: st, life: 200 + r() * 200, size: 1 + r(), kind: 'spark', color, rot: 0 }) }
  parts.push({ x, y, z, vx: 0, vy: 0, t0: st, life: 120, size: 14, kind: 'flash', color, rot: 0 })
}

// ── Ablauf ──
let lastKill = Infinity
function step(dt: number) {
  st += dt
  // Rundenstart
  const ri = st < INTRO ? -1 : Math.floor((st - INTRO) / ROUND)
  while (roundsStarted < Math.min(ri, b.rounds.length - 1)) {
    roundsStarted++
    round.value = roundsStarted + 1
    const t0 = INTRO + roundsStarted * ROUND
    cards.push({ text: roundsStarted === b.rounds.length - 1 && b.rounds.length > 1 && !b.retreat ? tl('Letzte Runde') : tl(`Runde ${roundsStarted + 1}`), t0 })
    planRound(roundsStarted, t0)
    if (roundsStarted === b.rounds.length - 1) lastKill = Math.max(...shots.filter((s) => s.kill).map((s) => s.t0 + s.dur), 0)
  }
  // Treffer
  for (const s of shots) {
    if (s.done || st < s.t0 + s.dur) continue
    s.done = true
    const p = pos(s.to, st)
    if (s.kill && s.to.alive) {
      s.to.alive = false
      const big = s.to.s >= 15
      burst(p.x, p.y, s.to.s, s.to.side, big, zOf3(s.to))
      shake = Math.max(shake, big ? 16 : 6)
      if (big) freezeUntil = performance.now() + 70
      bar[s.to.side] = Math.max(0, bar[s.to.side] - s.to.value / startValue[s.to.side])
      if (s.t0 + s.dur >= lastKill - 1 && !isCalm()) { slowUntil = performance.now() + 1500; zoomUntil = slowUntil; zoomAt = { x: p.x, y: p.y } }
    } else if (s.to.alive) {
      s.to.hitAt = st
      const shield = s.to.side === 'd' && defenders.some((u) => u.key === 'membran' && u.alive)
      if (shield) domeHits.push(st)
      spark(p.x, p.y, s.side === 'a' ? '#ffcf8a' : '#9feaff', zOf3(s.to))
      if (s.heavy) shake = Math.max(shake, 4)
    }
  }
  shots = shots.filter((s) => !s.done || st - s.t0 - s.dur < 200)
  // Ende
  if (st > END + 700 && !finished.value) {
    finished.value = true
    cards.push({ text: winnerTitle.value, sub: winnerText.value, t0: st, big: true })
  }
}

// ── Kamera ──
function centroid(list: Unit[]) {
  const live = list.filter((u) => u.alive)
  if (!live.length) return { x: W / 2, y: H / 2 }
  const p = live.reduce((acc, u) => { const q = pos(u, st); acc.x += q.x; acc.y += q.y; return acc }, { x: 0, y: 0 })
  return { x: p.x / live.length, y: p.y / live.length }
}
function camTarget() {
  if (performance.now() < zoomUntil && !finished.value) return { x: zoomAt.x, y: zoomAt.y, z: 1.9 }
  if (st < INTRO) {
    const k = ease(Math.min(1, st / INTRO))
    return { x: 780 - k * 300, y: 200 + k * 70, z: 1.75 - k * 0.75 }
  }
  if (st > END) {
    const w = b.winner === 'attacker' ? centroid(attackers) : centroid(defenders)
    return { x: (w.x + W / 2) / 2, y: (w.y + H / 2) / 2, z: 1.22 }
  }
  const rt = (st - INTRO) % ROUND
  const a = centroid(attackers), d = centroid(defenders)
  if (rt < 1000) return { x: a.x * 0.6 + W / 2 * 0.4, y: a.y * 0.6 + H / 2 * 0.4, z: 1.28 }
  if (rt < 2300) return { x: d.x * 0.65 + W / 2 * 0.35, y: d.y * 0.65 + H / 2 * 0.35, z: 1.3 }
  return { x: W / 2, y: H / 2, z: 1.02 }
}

// ── Zeichnen ──
const stars = Array.from({ length: 160 }, () => ({ x: r() * W, y: r() * H, d: 0.2 + r() * 0.8, s: 0.4 + r() * 1.3 }))
let skin: CanvasPattern | null = null
const PAL = {
  a: { hull: ['#ffb08a', '#a8402a'], edge: '#ffd9c0', glow: '255,140,80', eye: '#ffe27a' },
  d: { hull: ['#a8e8ff', '#2a5a9a'], edge: '#d8f6ff', glow: '110,210,255', eye: '#7dffb0' },
}
function hullFill(ctx: CanvasRenderingContext2D, side: 'a' | 'd', s: number) {
  const g = ctx.createLinearGradient(0, -s, 0, s); g.addColorStop(0, PAL[side].hull[0]); g.addColorStop(1, PAL[side].hull[1]); return g
}
function glowDot(ctx: CanvasRenderingContext2D, x: number, y: number, rad: number, rgb: string, a = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`)
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rad, 0, 6.283); ctx.fill()
}
function drawShip(ctx: CanvasRenderingContext2D, u: Unit, t: number) {
  const s = u.s, P = PAL[u.side]
  // Triebwerk
  ctx.globalCompositeOperation = 'lighter'
  const flick = 0.75 + Math.sin(t / 40 + u.ph) * 0.25
  glowDot(ctx, -s * 1.05, 0, s * 0.9 * flick, P.glow, 0.9)
  ctx.globalCompositeOperation = 'source-over'
  ctx.fillStyle = hullFill(ctx, u.side, s); ctx.strokeStyle = P.edge; ctx.lineWidth = 0.8
  ctx.beginPath()
  switch (u.key) {
    case 'jaeger': ctx.moveTo(s, 0); ctx.lineTo(-s * 0.8, -s * 0.65); ctx.lineTo(-s * 0.4, 0); ctx.lineTo(-s * 0.8, s * 0.65); break
    case 'wespe': ctx.ellipse(0, 0, s * 0.9, s * 0.32, 0, 0, 6.283); ctx.moveTo(0, 0); ctx.lineTo(-s * 0.6, -s * 0.95); ctx.lineTo(-s * 0.2, 0); ctx.lineTo(-s * 0.6, s * 0.95); ctx.lineTo(0, 0); break
    case 'frachter': ctx.ellipse(0, 0, s, s * 0.6, 0, 0, 6.283); break
    case 'spaeher': ctx.moveTo(s, 0); ctx.lineTo(0, -s * 0.6); ctx.lineTo(-s, 0); ctx.lineTo(0, s * 0.6); break
    case 'lanze': ctx.moveTo(s * 1.4, 0); ctx.lineTo(s * 0.2, -s * 0.36); ctx.lineTo(-s, -s * 0.48); ctx.lineTo(-s * 0.8, 0); ctx.lineTo(-s, s * 0.48); ctx.lineTo(s * 0.2, s * 0.36); break
    case 'rochen': ctx.moveTo(s * 0.9, 0); ctx.quadraticCurveTo(0, -s * 1.3, -s * 0.8, -s * 0.9); ctx.quadraticCurveTo(-s * 0.3, 0, -s * 0.8, s * 0.9); ctx.quadraticCurveTo(0, s * 1.3, s * 0.9, 0); break
    case 'tragwal': ctx.ellipse(0, 0, s * 1.3, s * 0.55, 0, 0, 6.283); ctx.moveTo(-s * 1.1, 0); ctx.lineTo(-s * 1.7, -s * 0.5); ctx.lineTo(-s * 1.55, 0); ctx.lineTo(-s * 1.7, s * 0.5); break
    case 'leviathan': ctx.moveTo(s * 1.5, 0); ctx.lineTo(s * 0.9, -s * 0.3); ctx.lineTo(s * 0.2, -s * 0.55); ctx.lineTo(-s * 0.9, -s * 0.6); ctx.lineTo(-s * 1.2, -s * 0.2); ctx.lineTo(-s * 1.2, s * 0.2); ctx.lineTo(-s * 0.9, s * 0.6); ctx.lineTo(s * 0.2, s * 0.55); ctx.lineTo(s * 0.9, s * 0.3); break
    default: ctx.arc(0, 0, s * 0.7, 0, 6.283)
  }
  ctx.closePath(); ctx.fill(); ctx.stroke()
  // Details
  ctx.globalCompositeOperation = 'lighter'
  if (u.key === 'lanze' || u.key === 'leviathan') glowDot(ctx, s * 1.35, 0, s * 0.45, P.glow, 0.8)
  if (u.key === 'leviathan') { for (let i = 0; i < 5; i++) glowDot(ctx, s * (0.7 - i * 0.35), 0, s * 0.16, P.glow, 0.7 + 0.3 * Math.sin(t / 200 + i)) }
  if (u.key === 'tragwal') for (let i = 0; i < 4; i++) glowDot(ctx, s * (0.6 - i * 0.4), s * 0.32, s * 0.12, P.glow, 0.8)
  glowDot(ctx, s * 0.35, -s * 0.05, Math.max(1.5, s * 0.16), u.side === 'a' ? '255,226,122' : '125,255,176', 0.9)
  ctx.globalCompositeOperation = 'source-over'
}
function drawTower(ctx: CanvasRenderingContext2D, u: Unit, t: number) {
  const s = u.s, P = PAL.d
  ctx.fillStyle = hullFill(ctx, 'd', s); ctx.strokeStyle = P.edge; ctx.lineWidth = 0.8
  switch (u.key) {
    case 'stachel': ctx.beginPath(); ctx.moveTo(0, -s * 1.5); ctx.lineTo(-s * 0.45, 0); ctx.lineTo(s * 0.45, 0); ctx.closePath(); ctx.fill(); ctx.stroke(); break
    case 'nessel':
      ctx.strokeStyle = 'rgba(160,255,220,0.85)'; ctx.lineWidth = 1.6
      for (let i = 0; i < 5; i++) { const ox = (i - 2) * s * 0.3; ctx.beginPath(); ctx.moveTo(ox, 0); ctx.quadraticCurveTo(ox + Math.sin(t / 300 + i) * s * 0.5, -s * 0.8, ox + Math.sin(t / 250 + i * 2) * s * 0.4, -s * 1.5); ctx.stroke() }
      break
    case 'plasmawerfer':
      ctx.beginPath(); ctx.arc(0, 0, s * 0.8, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      ctx.globalCompositeOperation = 'lighter'; glowDot(ctx, 0, -s * 0.9, s * (0.6 + 0.15 * Math.sin(t / 180 + u.ph)), '255,138,224', 0.9); ctx.globalCompositeOperation = 'source-over'; break
    case 'sporenkanone':
      ctx.beginPath(); ctx.arc(0, 0, s * 0.75, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      ctx.save(); ctx.rotate(-0.55); ctx.fillRect(-s * 0.15, -s * 0.25, s * 1.5, s * 0.5); ctx.strokeRect(-s * 0.15, -s * 0.25, s * 1.5, s * 0.5); ctx.restore()
      ctx.globalCompositeOperation = 'lighter'; glowDot(ctx, s * 1.2, -s * 0.85, s * 0.35, '160,255,140', 0.7); ctx.globalCompositeOperation = 'source-over'; break
    case 'membran': ctx.globalCompositeOperation = 'lighter'; glowDot(ctx, 0, -2, s, '125,255,176', 0.8); ctx.globalCompositeOperation = 'source-over'; break
  }
}
let ui = 1   // Schriftfaktor: auf dem Handy wird das Bild stark verkleinert
/** Tiefe wie in battle3d.ts (zOf), hier gespiegelt, damit das 3D-Modul erst bei Bedarf lädt. */
const zOf3 = (u: Unit) => UNITS[u.key].kind === 'defense' ? Math.sin(u.ph * 5.1) * 3.2 : Math.sin(u.ph * 7.3) * 2.6
function render3d(ctx: CanvasRenderingContext2D, dpr: number, real: number) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H)
  const mem = defenders.some((u) => u.key === 'membran' && u.alive)
  const hit = domeHits.length ? Math.max(0, 1 - (st - domeHits[domeHits.length - 1]) / 300) : 0
  while (domeHits.length > 20) domeHits.shift()
  const list: B3Shot[] = []
  for (const s of shots) {
    if (st < s.t0 || s.from === s.to) continue
    const k = Math.min(1, (st - s.t0) / s.dur), m = muzzle(s.from, s.t0), e = pos(s.to, st)
    const big = s.from.key === 'sporenkanone' ? 1.6 : 1
    const col = s.kind === 'bomb' ? '#beff78' : s.from.key === 'sporenkanone' ? '#aaff8c' : '#ff8ae0'
    list.push({ kind: s.kind, side: s.side, heavy: s.heavy, k, done: s.done, age: st - s.t0 - s.dur, mx: m.x, my: m.y, mz: zOf3(s.from), ex: e.x, ey: e.y, ez: zOf3(s.to), big, col })
  }
  parts = parts.filter((p) => st - p.t0 < p.life)
  b3!.render({ st, real, cam, shake: calm ? 0 : shake, dome: mem ? hit : -1, pos: (u) => pos(u as Unit, st), shots: list, parts })
  drawOverlay(ctx, dpr)
}
function drawScene(ctx: CanvasRenderingContext2D, dpr: number, real: number) {
  if (b3 && mode3d.value && ready3d.value) return render3d(ctx, dpr, real)
  // Hintergrund (Bildschirmraum, mit leichter Parallaxe)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#03040b'; ctx.fillRect(0, 0, W, H)
  const px = (cam.x - W / 2), py = (cam.y - H / 2)
  let g = ctx.createRadialGradient(700 - px * 0.1, 120 - py * 0.1, 0, 700 - px * 0.1, 120 - py * 0.1, 520)
  g.addColorStop(0, 'rgba(130,50,180,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  g = ctx.createRadialGradient(140 - px * 0.08, 90 - py * 0.08, 0, 140 - px * 0.08, 90 - py * 0.08, 300)
  g.addColorStop(0, 'rgba(255,190,120,0.5)'); g.addColorStop(0.15, 'rgba(255,150,90,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  const warp = st < 1400 ? Math.max(0, 1 - st / 1400) : 0
  for (const s of stars) {
    const x = ((s.x - px * s.d * 0.3) % W + W) % W, y = ((s.y - py * s.d * 0.3) % H + H) % H
    ctx.fillStyle = `rgba(220,230,255,${0.35 + s.d * 0.5})`
    if (warp > 0.05) ctx.fillRect(x, y, s.s + warp * 60 * s.d, s.s * 0.6)
    else { ctx.beginPath(); ctx.arc(x, y, s.s * 0.6, 0, 6.283); ctx.fill() }
  }
  // Welt (Kamera)
  const sh = calm ? 0 : shake
  const sx = (r() - 0.5) * sh, sy = (r() - 0.5) * sh
  ctx.setTransform(dpr * cam.z, 0, 0, dpr * cam.z, dpr * (W / 2 - cam.x * cam.z + sx), dpr * (H / 2 - cam.y * cam.z + sy))
  // Schildkuppel
  const mem = defenders.filter((u) => u.key === 'membran' && u.alive).length
  if (mem) {
    const hit = domeHits.length ? Math.max(0, 1 - (st - domeHits[domeHits.length - 1]) / 300) : 0
    while (domeHits.length > 20) domeHits.shift()
    ctx.save(); ctx.beginPath(); ctx.ellipse(320, 430, 330, 230, 0, Math.PI, 0)
    g = ctx.createRadialGradient(320, 430, 150, 320, 430, 330); g.addColorStop(0, 'rgba(125,255,176,0)'); g.addColorStop(0.92, `rgba(125,255,176,${0.06 + hit * 0.25})`); g.addColorStop(1, `rgba(180,255,210,${0.25 + hit * 0.5})`)
    ctx.fillStyle = g; ctx.fill(); ctx.restore()
  }
  // Koloss-Rücken
  if (!skin) {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64; const q = c.getContext('2d')!
    q.fillStyle = '#16203e'; q.fillRect(0, 0, 64, 64)
    for (let i = 0; i < 26; i++) { q.fillStyle = `rgba(${90 + r() * 60},${120 + r() * 60},${200},${0.08 + r() * 0.1})`; q.beginPath(); q.arc(r() * 64, r() * 64, 2 + r() * 8, 0, 6.283); q.fill() }
    skin = ctx.createPattern(c, 'repeat')
  }
  ctx.fillStyle = skin ?? '#16203e'
  ctx.beginPath(); ctx.moveTo(-300, H + 300)
  for (let x = -300; x <= W + 300; x += 12) ctx.lineTo(x, backY(x) + 6)
  ctx.lineTo(W + 300, H + 300); ctx.closePath(); ctx.fill()
  g = ctx.createLinearGradient(0, 340, 0, H + 40); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,10,0.75)'); ctx.fillStyle = g; ctx.fill()
  ctx.strokeStyle = 'rgba(127,227,255,0.55)'; ctx.lineWidth = 2
  ctx.beginPath(); for (let x = -300; x <= W + 300; x += 12) x === -300 ? ctx.moveTo(x, backY(x) + 6) : ctx.lineTo(x, backY(x) + 6); ctx.stroke()
  ctx.globalCompositeOperation = 'lighter'
  for (let i = 0; i < 18; i++) { const x = -40 + i * 60, p = 0.4 + 0.6 * Math.max(0, Math.sin(real / 500 - i * 0.6)); glowDot(ctx, x, backY(x) + 28, 7, '160,255,220', p * 0.6) }
  ctx.globalCompositeOperation = 'source-over'
  // Einheiten
  for (const u of all) {
    if (!u.alive) continue
    const p = pos(u, st)
    if (u.side === 'a' && p.x > W + 400) continue
    ctx.save(); ctx.translate(p.x, p.y)
    if (UNITS[u.key].kind === 'defense') drawTower(ctx, u, real)
    else {
      if (u.side === 'a') ctx.scale(-1, 1)
      ctx.rotate(Math.sin(st / 700 + u.ph) * 0.06)
      drawShip(ctx, u, real)
    }
    if (st - u.hitAt < 120) { ctx.globalCompositeOperation = 'lighter'; glowDot(ctx, 0, 0, u.s * 1.4, '255,255,255', 0.6); ctx.globalCompositeOperation = 'source-over' }
    ctx.restore()
    // Warpblitz beim Eintreffen
    if (u.side === 'a') { const k = (st - 1200 - u.delay) / 260; if (k > 0 && k < 1) { ctx.globalCompositeOperation = 'lighter'; glowDot(ctx, p.x, p.y, u.s * (3 + k * 4), '255,220,180', 1 - k); ctx.globalCompositeOperation = 'source-over' } }
  }
  // Geschosse
  ctx.globalCompositeOperation = 'lighter'
  for (const s of shots) {
    if (st < s.t0 || s.from === s.to) continue
    const k = Math.min(1, (st - s.t0) / s.dur)
    const m = muzzle(s.from, s.t0), e = pos(s.to, st)
    const rgb = s.side === 'a' ? '255,170,90' : '120,220,255'
    if (s.done) {
      if (s.kind === 'beam') { const f = 1 - (st - s.t0 - s.dur) / 200; ctx.strokeStyle = `rgba(${rgb},${Math.max(0, f) * 0.6})`; ctx.lineWidth = s.heavy ? 5 : 3; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(e.x, e.y); ctx.stroke() }
      continue
    }
    if (s.kind === 'beam') {
      const w = (s.heavy ? 6 : 3) * (0.6 + 0.4 * Math.sin(k * Math.PI))
      ctx.strokeStyle = `rgba(${rgb},0.25)`; ctx.lineWidth = w * 2.6; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(e.x, e.y); ctx.stroke()
      ctx.strokeStyle = 'rgba(255,255,240,0.75)'; ctx.lineWidth = w * 0.5; ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(e.x, e.y); ctx.stroke()
      glowDot(ctx, m.x, m.y, w * 3, rgb, 0.9); glowDot(ctx, e.x, e.y, w * 2.5, rgb, 0.8)
    } else if (s.kind === 'zap') {
      ctx.strokeStyle = 'rgba(170,255,230,0.9)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(m.x, m.y)
      for (let i = 1; i <= 6; i++) { const q = i / 6; ctx.lineTo(m.x + (e.x - m.x) * q + (i < 6 ? (r() - 0.5) * 18 : 0), m.y + (e.y - m.y) * q + (i < 6 ? (r() - 0.5) * 18 : 0)) }
      ctx.stroke()
    } else {
      const arc = s.kind === 'orb' ? -120 : s.kind === 'bomb' ? -60 : 0
      const x = m.x + (e.x - m.x) * k, y = m.y + (e.y - m.y) * k + arc * Math.sin(k * Math.PI) * (s.kind === 'bomb' ? 0.4 : 1)
      if (s.kind === 'bolt') {
        const k0 = Math.max(0, k - 0.12), x0 = m.x + (e.x - m.x) * k0, y0 = m.y + (e.y - m.y) * k0
        ctx.strokeStyle = `rgba(${rgb},0.9)`; ctx.lineWidth = s.heavy ? 3.2 : 2.2; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x, y); ctx.stroke()
        glowDot(ctx, x, y, 6, rgb, 0.8)
        if (k < 0.15) glowDot(ctx, m.x, m.y, 9, rgb, 1 - k / 0.15)
      } else {
        const big = s.from.key === 'sporenkanone' ? 1.6 : 1
        const col = s.kind === 'bomb' ? '190,255,120' : s.from.key === 'sporenkanone' ? '170,255,140' : '255,138,224'
        glowDot(ctx, x, y, 11 * big, col, 0.9); glowDot(ctx, x, y, 4 * big, '255,255,255', 1)
        if (r() < 0.6) parts.push({ x, y, vx: (r() - 0.5) * 0.03, vy: (r() - 0.5) * 0.03, t0: st, life: 300, size: 5 * big, kind: 'trail', color: col, rot: 0 })
      }
    }
  }
  // Partikel
  parts = parts.filter((p) => st - p.t0 < p.life)
  for (const p of parts) {
    const a = st - p.t0
    if (a < 0) continue
    const k = a / p.life, x = p.x + p.vx * a, y = p.y + p.vy * a + (p.kind === 'debris' ? 0.00006 * a * a : 0)
    if (p.kind === 'flash') glowDot(ctx, x, y, p.size * (0.6 + k * 0.6), '255,246,224', 1 - k)
    else if (p.kind === 'ring') { ctx.strokeStyle = p.color; ctx.globalAlpha = (1 - k) * 0.8; ctx.lineWidth = 3 * (1 - k) + 0.5; ctx.beginPath(); ctx.arc(x, y, p.size * easeOut(k), 0, 6.283); ctx.stroke(); ctx.globalAlpha = 1 }
    else if (p.kind === 'spark') { ctx.strokeStyle = p.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = p.size; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - p.vx * 40, y - p.vy * 40); ctx.stroke(); ctx.globalAlpha = 1 }
    else if (p.kind === 'trail') glowDot(ctx, x, y, p.size * (1 - k), p.color, 0.5 * (1 - k))
  }
  ctx.globalCompositeOperation = 'source-over'
  for (const p of parts) {
    const a = st - p.t0
    if (a < 0 || (p.kind !== 'smoke' && p.kind !== 'debris')) continue
    const k = a / p.life, x = p.x + p.vx * a, y = p.y + p.vy * a + (p.kind === 'debris' ? 0.00006 * a * a : 0)
    if (p.kind === 'smoke') { const gr = ctx.createRadialGradient(x, y, 0, x, y, p.size * (1 + k * 1.5)); gr.addColorStop(0, `rgba(60,55,70,${0.45 * (1 - k)})`); gr.addColorStop(1, 'rgba(30,30,40,0)'); ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(x, y, p.size * (1 + k * 1.5), 0, 6.283); ctx.fill() }
    else { ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot + a * 0.006); ctx.globalAlpha = 1 - k; ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.fillStyle = 'rgba(255,160,80,0.8)'; ctx.fillRect(-p.size / 2, -0.5, 1.5, 1); ctx.restore(); ctx.globalAlpha = 1 }
  }

  drawOverlay(ctx, dpr)
}
// ── Bildschirm-Overlays: Kinobalken, Lebensbalken, Titelkarten ──
function drawOverlay(ctx: CanvasRenderingContext2D, dpr: number) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const vig = ctx.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, H * 0.95)
  vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.6)'); ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H)
  const lb = (ui > 1.4 ? 58 : 44) * Math.min(1, st / 500)
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, lb); ctx.fillRect(0, H - lb, W, lb)
  // Lebensbalken
  if (st > 1400) {
    const k = Math.min(1, (st - 1400) / 400)
    ctx.globalAlpha = k
    healthBar(ctx, 20, 12, props.report.defenderName, bar.d, '#7fe3ff', false)
    healthBar(ctx, W - 20, 12, props.report.attackerName, bar.a, '#ffb36a', true)
    ctx.globalAlpha = 1
  }
  // Titelkarten
  for (const c of cards) {
    const a = st - c.t0, life = c.big ? 1e9 : 1100
    if (a < 0 || a > life) continue
    const inK = Math.min(1, a / 180), outK = c.big ? 1 : Math.max(0, 1 - Math.max(0, a - 800) / 300)
    const sc = 1 + (1 - easeOut(inK)) * 0.7
    ctx.save(); ctx.translate(W / 2, H / 2 - (c.big ? 10 : 0)); ctx.scale(sc, sc); ctx.globalAlpha = inK * outK
    ctx.fillStyle = 'rgba(255,215,106,0.15)'; ctx.fillRect(-W, -2, W * 2, 4)
    ctx.font = `800 ${Math.round((c.big ? 46 : 34) * Math.min(1.5, ui))}px "Space Grotesk", Inter, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 18
    ctx.fillStyle = '#ffd76a'; ctx.fillText(c.text.toUpperCase(), 0, 0)
    if (c.sub) { ctx.font = `600 ${Math.round(18 * Math.min(1.7, ui))}px Inter, sans-serif`; ctx.fillStyle = '#e8eeff'; ctx.fillText(c.sub, 0, 40 * Math.min(1.5, ui)) }
    ctx.restore()
  }
  if (st < 1700) {
    const a = Math.min(1, st / 300) * Math.max(0, 1 - Math.max(0, st - 1300) / 400)
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.shadowColor = 'rgba(0,0,0,0.9)'; ctx.shadowBlur = 16
    ctx.font = '800 30px "Space Grotesk", Inter, sans-serif'; ctx.fillStyle = '#ffb36a'; ctx.fillText(props.report.attackerName, W / 2, H / 2 - 30)
    ctx.font = '700 16px Inter, sans-serif'; ctx.fillStyle = '#c9d4ff'; ctx.fillText(heroName.value ? tl(`greift an, geführt von ${heroName.value}`) : tl('greift an'), W / 2, H / 2)
    ctx.font = '800 30px "Space Grotesk", Inter, sans-serif'; ctx.fillStyle = '#7fe3ff'; ctx.fillText(props.report.defenderName, W / 2, H / 2 + 30)
    ctx.restore()
  }
}
function healthBar(ctx: CanvasRenderingContext2D, x: number, y: number, name: string, v: number, color: string, right: boolean) {
  const w = 300, h = 9 * Math.min(1.6, ui)
  const x0 = right ? x - w : x
  ctx.font = `700 ${Math.round(12 * ui)}px Inter, sans-serif`; ctx.textBaseline = 'alphabetic'; ctx.textAlign = right ? 'right' : 'left'; ctx.fillStyle = '#e8eeff'
  const by = y + 6 + 12 * ui
  ctx.fillText(name, x, by - 6)
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(x0, by, w, h)
  const shown = Math.max(0, v)
  ctx.fillStyle = color; if (right) ctx.fillRect(x0 + w * (1 - shown), by, w * shown, h); else ctx.fillRect(x0, by, w * shown, h)
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; if (right) ctx.fillRect(x0 + w * (1 - shown), by, w * shown, 2); else ctx.fillRect(x0, by, w * shown, 2)
}

/** Abspieltempo (1×, 2×, 4×) und Pause. Das Tempo wird gemerkt. */
const SPEEDS = [1, 2, 4, 0.5]
const speedIdx = ref(Math.max(0, SPEEDS.indexOf(Number(localStorage.getItem('km-replay-speed')) || 1)))
const paused = ref(false)
/** Alle vier Tempi nebeneinander (aufsteigend) und direkte Wahl. */
const SPEED_SHOW = [0.5, 1, 2, 4]
function setSpeed(v: number) { speedIdx.value = Math.max(0, SPEEDS.indexOf(v)); localStorage.setItem('km-replay-speed', String(v)) }
function cycleSpeed() { speedIdx.value = (speedIdx.value + 1) % SPEEDS.length; localStorage.setItem('km-replay-speed', String(SPEEDS[speedIdx.value])) }
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
  else if (e.key === ' ' && !finished.value) {
    // Auf einem Knopf löst die Leertaste schon den Knopf aus: nicht zusätzlich pausieren
    if (/^(BUTTON|INPUT|SELECT|TEXTAREA|A)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) return
    e.preventDefault(); paused.value = !paused.value
  }
  else if ((e.key === 'ArrowRight' || e.key === 'ArrowUp') && !finished.value && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) { e.preventDefault(); cycleSpeed() }
  else if ((e.key === 'n' || e.key === 'N') && !finished.value && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) nextRound()
  else if ((e.key === 's' || e.key === 'S') && !finished.value && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) skip()
  else if ((e.key === 'r' || e.key === 'R') && finished.value && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement | null)?.tagName ?? '')) replay()
}
function frame(now: number) {
  raf = requestAnimationFrame(frame)
  const dtReal = last ? Math.min(50, now - last) : 16
  last = now
  if (document.hidden) return
  const scaleT = paused.value ? 0 : now < freezeUntil ? 0 : now < slowUntil ? 0.25 : 1
  step(dtReal * scaleT * SPEEDS[speedIdx.value])
  shake *= Math.pow(0.86, dtReal / 16)
  const tgt = camTarget()
  const f = 1 - Math.pow(0.94, dtReal / 16)
  cam.x += (tgt.x - cam.x) * f; cam.y += (tgt.y - cam.y) * f; cam.z += (tgt.z - cam.z) * f
  cam.x = Math.max(W / 2 / cam.z, Math.min(W - W / 2 / cam.z, cam.x)); cam.y = Math.max(H / 2 / cam.z, Math.min(H - H / 2 / cam.z, cam.y))
  const cv = canvas.value
  const ctx = cv?.getContext('2d')
  if (!cv || !ctx) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = H * dpr }
  ui = Math.max(1, Math.min(2.2, W / Math.max(1, cv.clientWidth) * 0.75))
  drawScene(ctx, dpr, now)
}

/** Zur nächsten Runde springen (die Verluste der laufenden Runde werden sofort angewendet). Nach der letzten Runde: Ergebnis. */
function nextRound() {
  if (finished.value) return
  const nxt = roundsStarted + 1
  if (nxt >= b.rounds.length) { skip(); return }
  st = Math.max(st, INTRO + nxt * ROUND)
  slowUntil = 0; freezeUntil = 0; zoomUntil = 0
}
/** Sofort zum Ergebnis: alle Verluste anwenden. */
function skip() {
  const fin = b.rounds[b.rounds.length - 1]
  if (fin) for (const [list, army] of [[defenders, fin.defender], [attackers, fin.attacker]] as const) {
    for (const k of UNIT_KEYS) { const alive = list.filter((u) => u.key === k && u.alive); let n = alive.length - vis(army[k]); while (n-- > 0) { const u = alive.pop()!; u.alive = false; bar[u.side] = Math.max(0, bar[u.side] - u.value / startValue[u.side]) } }
  }
  shots = []; parts = []; cards = []; roundsStarted = b.rounds.length - 1; round.value = b.rounds.length
  for (const u of attackers) u.delay = -2000
  st = END + 800; slowUntil = 0; freezeUntil = 0; zoomUntil = 0
  finished.value = true
  cards.push({ text: winnerTitle.value, sub: winnerText.value, t0: st - 400, big: true })
}
function replay() {
  for (const u of all) { u.alive = true; u.doomed = false; u.hitAt = -1e9 }
  for (const u of attackers) u.delay = r() * 900
  bar.a = 1; bar.d = 1
  shots = []; parts = []; cards = []; domeHits.length = 0
  st = 0; last = 0; roundsStarted = -1; round.value = 0; finished.value = false; lastKill = Infinity; slowUntil = 0; zoomUntil = 0
  cam.x = W / 2; cam.y = H / 2; cam.z = 1
}

async function init3d() {
  if (b3 || b3Job || !canvas3d.value) return
  b3Job = (async () => {
    try {
      const { createBattle3D } = await import('../battle3d')
      b3 = canvas3d.value ? await createBattle3D(canvas3d.value, all, defenders.some((u) => u.key === 'membran'), enemyOf(props.report, props.foe)) : null
    } catch { b3 = null }
    if (b3) ready3d.value = true; else { mode3d.value = false }
    b3Job = null
  })()
}
function toggle3d() {
  mode3d.value = !mode3d.value
  localStorage.setItem('km-replay3d', mode3d.value ? '1' : '0')
  if (mode3d.value) void init3d()
}
onMounted(() => { raf = requestAnimationFrame(frame); if (mode3d.value) void init3d(); window.addEventListener('keydown', onKey) })
onBeforeUnmount(() => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey); b3?.dispose(); b3 = null })

/** Verlustaufstellung beider Seiten, die eigene zuerst. */
const summary = computed(() => summarize(props.report, props.myName ?? ''))
const sides = computed(() => [summary.value.me, summary.value.foe])
const sideTitle = (x: { mine: boolean; attacker: boolean; name: string }) => x.mine ? (x.attacker ? tl('Deine Angriffsflotte') : tl('Deine Verteidigung')) : x.name
const isTower = (k: UnitKey) => (DEFENSE_KEYS as string[]).includes(k)
const pct = (a: number, b: number) => b ? Math.round((a / b) * 100) : 0
const myResult = computed(() => {
  if (!summary.value.known) return null
  if (b.winner === 'draw') return { text: tl('Unentschieden'), cls: 'draw' }
  return (b.winner === 'attacker') === summary.value.iAttacked ? { text: tl('Sieg'), cls: 'win' } : { text: tl('Niederlage'), cls: 'loss' }
})
const winnerTitle = computed(() => tl(b.retreat === 'attacker' ? 'Rückzug!' : b.winner === 'attacker' ? 'Durchbruch!' : b.winner === 'defender' ? 'Abgewehrt!' : 'Patt'))
const winnerText = computed(() => b.retreat === 'attacker' ? tl(`${props.report.attackerName} dreht ab – ${props.report.defenderName} hält stand`)
  : (b.winner === 'attacker' ? tl(`${props.report.attackerName} siegt`) : b.winner === 'defender' ? tl(`${props.report.defenderName} hält stand`) : tl('Unentschieden')) + (b.points ? ' ' + tl('(nach Punkten)') : ''))
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal" role="dialog" aria-modal="true" :aria-label="report.attackerName + ' ⚔ ' + report.defenderName">
      <button class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h3>{{ report.attackerName }} ⚔ {{ report.defenderName }}<small v-if="heroName" class="hero">🎖 {{ heroName }}</small></h3>
      <div class="stage">
        <canvas v-show="mode3d && ready3d" ref="canvas3d" class="c3d" />
        <canvas ref="canvas" :class="{ over: mode3d && ready3d }" />
        <button class="mode" :aria-label="mode3d ? $t('Zur 2D-Ansicht (spart Akku)') : $t('Zur 3D-Ansicht')" :title="mode3d ? $t('Zur 2D-Ansicht (spart Akku)') : $t('Zur 3D-Ansicht')" @click="toggle3d">{{ mode3d ? '2D' : '3D' }}</button>
        <div class="round">{{ round ? $t(`Runde ${round} / ${b.rounds.length}`) : $t('Anflug …') }}<span v-if="scale > 1"> · {{ $t(`1 Symbol = ${scale} Einheiten`) }}</span></div>
        <div v-if="!finished" class="rctl">
          <button type="button" :aria-label="paused ? $t('Fortsetzen') : $t('Pause')" :title="$t('Pause (Leertaste)')" @click="paused = !paused"><Play v-if="paused" :size="14" /><Pause v-else :size="14" /></button>
          <button type="button" class="spd cyc" :title="$t('Abspieltempo')" :aria-label="$t(`Abspieltempo ${SPEEDS[speedIdx]}×`)" @click="cycleSpeed">{{ SPEEDS[speedIdx] }}×</button>
          <span class="spdgrp" role="group" :aria-label="$t('Abspieltempo')">
            <button v-for="v in SPEED_SHOW" :key="v" type="button" :class="['spd', { on: SPEEDS[speedIdx] === v }]" :aria-pressed="SPEEDS[speedIdx] === v" @click="setSpeed(v)">{{ v }}×</button>
          </span>
          <button type="button" class="nxt" :title="$t('Nächste Runde (Taste N)')" :aria-label="$t('Nächste Runde')" @click="nextRound"><ChevronsRight :size="15" /></button>
        </div>
        <div v-if="paused && !finished" class="pausebadge" aria-hidden="true"><Pause :size="16" /> {{ $t('Pause') }}</div>
        <button v-if="!finished" class="skip" :title="$t('Überspringen (Taste S)')" @click="skip"><SkipForward :size="14" /> {{ $t('Überspringen') }}</button>
      </div>
      <div class="acts" aria-live="polite">
        <button v-if="finished" :title="$t('Nochmal ansehen (Taste R)')" @click="replay"><RotateCcw :size="14" /> {{ $t('Nochmal ansehen') }}</button>
        <span v-if="finished && myResult" :class="['badge', myResult.cls]">{{ myResult.text }}</span>
        <span v-if="finished" class="res">{{ winnerText }}</span>
      </div>
      <p class="legend"><b>{{ $t('Vorher') }}</b> {{ $t('= vor dem Kampf') }} · <b class="lostc">{{ $t('Verloren') }}</b> {{ $t('= zerstört') }} · <b class="leftc">{{ $t('Übrig') }}</b> {{ $t('= danach noch da') }}</p>
      <div class="sides">
        <section v-for="x in sides" :key="x.name + x.attacker" :class="['side', { mine: x.mine }]">
          <h4>{{ sideTitle(x) }}</h4>
          <p class="tot">
            <span class="lostc">−{{ fmt(x.lost) }}</span> {{ $t(`verloren von ${fmt(x.before)} (${pct(x.lost, x.before)} %)`) }} · <span class="leftc">{{ fmt(x.left) }}</span> {{ $t('übrig') }}
            <span v-if="x.back" class="rb"> · {{ $t(`schon abgezogen: ${fmt(x.back)} gerettet (repariert oder neu gebaut)`) }}</span>
          </p>
          <table>
            <thead><tr><th>{{ $t('Einheit') }}</th><th>{{ $t('Vorher') }}</th><th>{{ $t('Verloren') }}</th><th>{{ $t('Übrig') }}</th></tr></thead>
            <tbody>
              <tr v-for="row in x.rows" :key="row.key">
                <td>{{ $t(UNITS[row.key].name) }}</td>
                <td>{{ fmt(row.before) }}</td>
                <td :class="row.lost ? 'lostc' : 'zero'">{{ row.lost ? '−' + fmt(row.lost) : '0' }}<small v-if="row.back" class="rb">{{ fmt(row.back) }} {{ isTower(row.key) ? $t('neu gebaut') : $t('repariert') }}</small></td>
                <td class="leftc">{{ fmt(row.left) }}</td>
              </tr>
            </tbody>
          </table>
        </section>
      </div>
      <p v-if="report.loot.erz + report.loot.kristall + report.loot.plasma > 0" class="loot">
        {{ $t(`Beute: ${fmt(report.loot.erz)} Erz · ${fmt(report.loot.kristall)} Kristall · ${fmt(report.loot.plasma)} Plasma`) }}
      </p>
      <p v-if="report.safe" class="loot safe" 
        :title="$t('Tresorkammer und Deflektorgitter des Verteidigers')">
        {{ $t(`Geschützt: ${fmt(report.safe.erz)} Erz · ${fmt(report.safe.kristall)} Kristall · ${fmt(report.safe.plasma)} Plasma`) }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.loot.safe { color: #ffc9a8; margin-top: 2px; }
.overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.78); display: flex; align-items: center; justify-content: center; z-index: 20; padding: 10px; }
.modal { position: relative; padding: 14px; width: min(1000px, 100%); max-height: 100%; overflow: auto; color: var(--text); font: 13px var(--font); border-radius: 18px;
  background: linear-gradient(160deg, rgba(20,26,60,0.92), rgba(8,11,28,0.96)); border: 1px solid var(--line); box-shadow: 0 18px 50px rgba(0,0,0,0.45); }
h3 { margin: 0 34px 10px 2px; color: var(--gold); font-family: var(--display); }
.x { position: absolute; top: 10px; right: 10px; display: grid; place-items: center; width: 30px; height: 30px; padding: 0 !important; }
.stage { position: relative; border-radius: 12px; overflow: hidden; background: #000; }
canvas { width: 100%; aspect-ratio: 16 / 9; display: block; position: relative; }
.c3d { position: absolute; inset: 0; height: 100%; }
.mode { position: absolute; bottom: 6px; right: 132px; z-index: 2; font-size: 11px; font-weight: 700; padding: 3px 10px !important; border-radius: 9px; background: rgba(8,12,30,0.65) !important; border-color: rgba(170,200,255,0.45) !important; }
.round { position: absolute; left: 50%; transform: translateX(-50%); top: 6px; white-space: nowrap; pointer-events: none; text-shadow: 0 0 6px #000; font-size: 11px; color: rgba(220,230,255,0.75); letter-spacing: 0.4px; }
.rctl { position: absolute; left: 10px; bottom: 6px; display: inline-flex; gap: 6px; }
.rctl button { padding: 4px 10px !important; font-size: 11px; min-height: 30px; display: inline-flex; align-items: center; justify-content: center; }
.spdgrp { display: none; gap: 3px; }
.rctl .spd.on { border-color: var(--gold) !important; color: var(--gold) !important; }
.pausebadge { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: inline-flex; align-items: center; gap: 6px; padding: 6px 14px; border-radius: 999px; font: 700 13px var(--display); color: var(--gold); background: rgba(8,12,30,0.7); border: 1px solid rgba(255,215,106,0.45); pointer-events: none; }
@media (min-width: 761px) { .spdgrp { display: inline-flex; } .rctl .cyc { display: none; } }
@media (pointer: coarse) { .rctl button, .skip, .mode, .x, .acts button { min-height: 40px; } .x { min-width: 40px; } }
/* Handy quer: das Bild bekommt die volle Höhe des Fensters, Tabellen darunter */
@media (max-height: 520px) {
  .modal { padding: 8px 10px; }
  h3 { margin: 0 40px 4px 2px; font-size: 14px; }
  .stage { width: min(100%, calc((100vh - 74px) * 16 / 9)); margin: 0 auto; }
  .legend { margin-top: 6px; }
}
.skip { position: absolute; right: 10px; bottom: 6px; display: inline-flex; align-items: center; gap: 5px; padding: 4px 10px !important; font-size: 11.5px; background: rgba(8,12,30,0.6) !important; }
.acts { display: flex; align-items: center; gap: 12px; margin-top: 10px; min-height: 32px; }
.acts button { display: inline-flex; align-items: center; gap: 6px; }
.res { font-weight: 700; color: var(--gold); }
h3 .hero { margin-left: 10px; font: 600 12px var(--font); color: #ffb38a; }
.legend { margin: 10px 0 0; font-size: 12px; color: rgba(215,225,255,0.8); }
.sides { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 6px; }
.side { padding: 8px 10px; border-radius: 12px; border: 1px solid rgba(120,160,255,0.18); background: rgba(8,12,30,0.4); min-width: 0; }
.side.mine { border-color: rgba(125,255,176,0.45); }
.side h4 { margin: 0; font: 700 13px var(--display); color: #fff; }
.tot { margin: 3px 0 4px; font-size: 12px; }
table { width: 100%; border-collapse: collapse; margin-top: 4px; }
th, td { text-align: left; padding: 3px 4px; border-bottom: 1px solid rgba(120,160,255,0.15); font-size: 12px; }
th { color: #9fb4ff; font-weight: 600; }
th:nth-child(n+2), td:nth-child(n+2) { text-align: right; }
.lostc { color: #ff8a8a; font-weight: 700; }
.leftc { color: var(--mint); font-weight: 700; }
td small.rb { display: block; font-weight: 500; font-size: 10.5px; }
.zero { color: rgba(200,210,255,0.4); }
.badge { padding: 3px 10px; border-radius: 20px; font-weight: 800; font-size: 12px; border: 1px solid; }
.badge.win { color: var(--mint); border-color: rgba(125,255,176,0.6); }
.badge.loss { color: #ff8a8a; border-color: rgba(255,138,138,0.6); }
.badge.draw { color: var(--gold); border-color: rgba(255,215,106,0.6); }
.rb { color: var(--mint); font-size: 11px; }
.loot { color: var(--mint); }
@media (max-width: 760px) { .modal { padding: 10px; } .round span { display: none; } .sides { grid-template-columns: 1fr; } }
</style>
