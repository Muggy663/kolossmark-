// Paket p10: vier neue Minispiele (Walgesang, Sternbild-Rätsel, Nebelfahrt, Bergung).
// Reine Logik für Client und Server: Seeds, Level-Erzeugung, Punkte und Plausibilitätsgrenzen.
// Der Server vergibt den Seed einer Runde und rechnet die Belohnung; der Browser meldet nur die Punktzahl.
import type { SongKey } from './song'

export type P10Key = 'walgesang' | 'sternraetsel' | 'nebelfahrt' | 'bergung'
export const P10_KEYS: P10Key[] = ['walgesang', 'sternraetsel', 'nebelfahrt', 'bergung']
export const isP10 = (k: unknown): k is P10Key => typeof k === 'string' && (P10_KEYS as string[]).includes(k)

/** Alle vier Spiele melden 0 bis 50 Punkte. 45 (Belohnungsgrenze) erreicht man ab etwa 90 % der Höchstleistung. */
export const P10_PERFECT = 50
/** Nominale Rundendauer in Sekunden (für Anzeige und Zeitlimit im Spiel). */
export const P10_SECONDS: Record<P10Key, number> = { walgesang: 38, sternraetsel: 90, nebelfahrt: 45, bergung: 75 }
/** Höchstens so viele Punkte je Sekunde seit dem Rundenstart (Server), plus 2 Punkte Spielraum. */
export const P10_RATE: Record<P10Key, number> = { walgesang: 1.5, sternraetsel: 3.5, nebelfahrt: 1.6, bergung: 2 }
/** Eine Runde, die der Server vor so langer Zeit gestartet hat, gilt als abgelaufen. */
export const P10_SESSION_MAX_MS = 20 * 60_000

/** Größte plausible Punktzahl nach `ms` Millisekunden seit dem Rundenstart. */
export function p10Cap(game: P10Key, ms: number): number {
  const sec = Math.max(0, Number.isFinite(ms) ? ms : 0) / 1000
  return Math.min(P10_PERFECT, Math.floor(sec * P10_RATE[game]) + 2)
}
export type P10Check = 'ok' | 'expired' | 'tooFast'
/** Prüft eine gemeldete Punktzahl gegen die Laufzeit der Runde. */
export function p10Check(game: P10Key, score: number, ms: number): P10Check {
  if (!Number.isFinite(ms) || ms < 0 || ms > P10_SESSION_MAX_MS) return 'expired'
  if (score > p10Cap(game, ms)) return 'tooFast'
  return 'ok'
}

// ───────── Zufall ─────────
/** Kleiner, schneller Zufallsgenerator (mulberry32). Gleicher Seed = gleiche Folge, auf Client und Server. */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export function hashSeed(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
/** Seed des täglichen Sternbild-Rätsels: für alle Spieler eines Tages gleich. */
export const daySeed = (day: string) => hashSeed('p10-sternraetsel:' + day)
/** Seed einer Runde: Sternbild-Rätsel ist täglich gleich, die anderen Spiele bekommen eine Zufallszahl vom Server. */
export function roundSeed(game: P10Key, day: string, random: number): number {
  return game === 'sternraetsel' ? daySeed(day) : (Math.floor(random * 2 ** 31) >>> 0)
}

// ───────── 1. Walgesang (Rhythmus) ─────────
export interface RNote { t: number; lane: 0 | 1 | 2; midi: number }
interface Melody { bpm: number; root: number; offs: number[]; beats: number[] }
/** Eine Melodie je Lied (Halbtonabstände zum Grundton, Längen in Schlägen). */
export const MELODIES: Record<SongKey, Melody> = {
  ruf: { bpm: 84, root: 52, offs: [0, 4, 7, 9, 7, 4, 2, 4, 0, 2, 4, 7, 12, 9, 7, 4], beats: [1, 1, 1, 2, 1, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 2] },
  wirr: { bpm: 80, root: 50, offs: [0, 3, 7, 3, 5, 10, 7, 3, 0, 5, 8, 5, 3, 0, 2, 3], beats: [1, 1, 2, 1, 1, 2, 1, 1, 1, 1, 2, 1, 1, 1, 1, 2] },
  lock: { bpm: 92, root: 55, offs: [0, 2, 5, 2, 0, -3, 0, 2, -3, 0, 2, 5, 9, 12, 9, 5], beats: [1, 1, 1, 1, 2, 1, 1, 2, 1, 1, 1, 1, 1, 1, 1, 2] },
  herd: { bpm: 76, root: 48, offs: [0, 0, 7, 7, 9, 9, 7, 5, 5, 4, 4, 2, 2, 0, 2, 4], beats: [1, 1, 1, 1, 1, 1, 2, 1, 1, 1, 1, 1, 1, 2, 1, 2] },
}
export const RHYTHM_NOTES = 40
export const RHYTHM_LEAD = 1.8
const laneOf = (off: number): 0 | 1 | 2 => (off <= 3 ? 0 : off <= 8 ? 1 : 2)
/** Das Lied zum Seed: Tempo, Grundton und Startstelle variieren leicht, die Melodie bleibt erkennbar. */
export function rhythmSong(seed: number): SongKey {
  const keys: SongKey[] = ['ruf', 'wirr', 'lock', 'herd']
  return keys[seed % 4]
}
export function rhythmChart(song: SongKey, seed: number): RNote[] {
  const m = MELODIES[song]
  const bpm = m.bpm * (0.95 + ((seed >>> 2) % 5) * 0.025)
  const root = m.root + ((seed >>> 5) % 5)
  const start = (seed >>> 8) % 4
  const sec = 60 / bpm
  const out: RNote[] = []
  let beat = 0
  for (let i = 0; i < RHYTHM_NOTES; i++) {
    const k = (start + i) % m.offs.length
    out.push({ t: RHYTHM_LEAD + beat * sec, lane: laneOf(m.offs[k]), midi: root + m.offs[k] })
    beat += m.beats[k]
  }
  return out
}
export const chartEnd = (c: RNote[]) => (c.length ? c[c.length - 1].t + 1.2 : 0)
export const HIT_PERFECT_MS = 75
export const HIT_GOOD_MS = 150
export type Judge = 'perfect' | 'good' | null
export const judge = (dtMs: number): Judge => { const d = Math.abs(dtMs); return d <= HIT_PERFECT_MS ? 'perfect' : d <= HIT_GOOD_MS ? 'good' : null }
export const rhythmMaxRaw = (n: number) => n * 2 + Math.floor(n / 8)
/** Perfekt 2, gut 1, dazu 1 Bonus je 8 Treffer in der längsten Serie, minus ein halber Punkt je Fehltipp (gegen wildes Tippen). 50 Punkte nur bei durchgehend perfekter Runde. */
export function rhythmScore(perfect: number, good: number, bestStreak: number, notes: number, strays = 0): number {
  const raw = Math.max(0, Math.max(0, perfect) * 2 + Math.max(0, good) + Math.floor(Math.max(0, bestStreak) / 8) - Math.max(0, strays) * 0.5)
  return Math.min(P10_PERFECT, Math.round((raw / Math.max(1, rhythmMaxRaw(notes))) * P10_PERFECT))
}

// ───────── 2. Sternbild-Rätsel ─────────
export interface SPoint { x: number; y: number }
export interface StarPuzzle { stars: SPoint[]; need: number[]; solution: [number, number][] }
export const PUZZLE_SIZES = [5, 6, 7]
export const PUZZLE_SECONDS = 90
const orient = (a: SPoint, b: SPoint, c: SPoint) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
/** Echte Kreuzung zweier Strecken (gemeinsame Endpunkte zählen nicht). */
export function segCross(a: SPoint, b: SPoint, c: SPoint, d: SPoint): boolean {
  const same = (p: SPoint, q: SPoint) => p.x === q.x && p.y === q.y
  if (same(a, c) || same(a, d) || same(b, c) || same(b, d)) return false
  const o1 = orient(a, b, c), o2 = orient(a, b, d), o3 = orient(c, d, a), o4 = orient(c, d, b)
  return o1 * o2 < 0 && o3 * o4 < 0
}
function distToSeg(p: SPoint, a: SPoint, b: SPoint): number {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
export const STAR_CLEARANCE = 0.05
export const edgeKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`)
export type EdgeCheck = 'ok' | 'dup' | 'cross' | 'over' | 'self'
/** Darf die Linie a–b dazu? 'dup' heißt: es gibt sie schon (zum Entfernen). */
export function checkEdge(pz: StarPuzzle, edges: [number, number][], a: number, b: number): EdgeCheck {
  if (a === b) return 'self'
  const key = edgeKey(a, b)
  if (edges.some(([x, y]) => edgeKey(x, y) === key)) return 'dup'
  const deg = (i: number) => edges.filter(([x, y]) => x === i || y === i).length
  if (deg(a) >= pz.need[a] || deg(b) >= pz.need[b]) return 'over'
  const A = pz.stars[a], B = pz.stars[b]
  for (const [x, y] of edges) if (segCross(A, B, pz.stars[x], pz.stars[y])) return 'cross'
  for (let i = 0; i < pz.stars.length; i++) if (i !== a && i !== b && distToSeg(pz.stars[i], A, B) < STAR_CLEARANCE) return 'cross'
  return 'ok'
}
/** Gelöst: Jeder Stern hat genau so viele Linien wie seine Zahl, keine Kreuzungen (wird beim Zeichnen verhindert), alles hängt zusammen. */
export function isSolved(pz: StarPuzzle, edges: [number, number][]): boolean {
  const n = pz.stars.length
  const deg = new Array<number>(n).fill(0)
  const adj: number[][] = Array.from({ length: n }, () => [])
  for (const [a, b] of edges) { deg[a]++; deg[b]++; adj[a].push(b); adj[b].push(a) }
  if (deg.some((d, i) => d !== pz.need[i])) return false
  const seen = new Set<number>([0]); const q = [0]
  while (q.length) { const v = q.pop()!; for (const w of adj[v]) if (!seen.has(w)) { seen.add(w); q.push(w) } }
  return seen.size === n
}
/** Hinweis: eine Linie der Musterlösung, die noch fehlt. */
export function hintEdge(pz: StarPuzzle, edges: [number, number][]): [number, number] | null {
  const have = new Set(edges.map(([a, b]) => edgeKey(a, b)))
  return pz.solution.find(([a, b]) => !have.has(edgeKey(a, b))) ?? null
}
export function makePuzzle(seed: number, k: number): StarPuzzle {
  const r = rng(seed)
  for (let attempt = 0; attempt < 200; attempt++) {
    const stars: SPoint[] = []
    let guard = 0
    while (stars.length < k && guard++ < 400) {
      const p = { x: 0.1 + r() * 0.8, y: 0.12 + r() * 0.76 }
      if (stars.every((s) => Math.hypot(s.x - p.x, s.y - p.y) >= 0.2)) stars.push(p)
    }
    if (stars.length < k) continue
    const cand: { a: number; b: number; w: number }[] = []
    for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) cand.push({ a, b, w: Math.hypot(stars[a].x - stars[b].x, stars[a].y - stars[b].y) * (0.8 + r() * 0.5) })
    cand.sort((p, q) => p.w - q.w)
    const parent = Array.from({ length: k }, (_, i) => i)
    const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
    const edges: [number, number][] = []
    const free = (a: number, b: number) => {
      for (const [x, y] of edges) if (segCross(stars[a], stars[b], stars[x], stars[y])) return false
      for (let i = 0; i < k; i++) if (i !== a && i !== b && distToSeg(stars[i], stars[a], stars[b]) < STAR_CLEARANCE) return false
      return true
    }
    for (const c of cand) if (find(c.a) !== find(c.b) && free(c.a, c.b)) { edges.push([c.a, c.b]); parent[find(c.a)] = find(c.b) }
    if (edges.length !== k - 1) continue
    // Ab 6 Sternen eine zusätzliche Linie, damit es einen Kreis gibt
    if (k >= 6) for (const c of cand) if (!edges.some(([x, y]) => edgeKey(x, y) === edgeKey(c.a, c.b)) && free(c.a, c.b)) { edges.push([c.a, c.b]); break }
    const need = new Array<number>(k).fill(0)
    for (const [a, b] of edges) { need[a]++; need[b]++ }
    return { stars, need, solution: edges }
  }
  // Notfall (praktisch nie): feste Kette
  const stars = Array.from({ length: k }, (_, i) => ({ x: 0.12 + (0.76 * i) / (k - 1), y: i % 2 ? 0.35 : 0.65 }))
  const solution: [number, number][] = Array.from({ length: k - 1 }, (_, i) => [i, i + 1])
  const need = new Array<number>(k).fill(0)
  for (const [a, b] of solution) { need[a]++; need[b]++ }
  return { stars, need, solution }
}
/** Die drei Rätsel des Tages. */
export const dailyPuzzles = (seed: number) => PUZZLE_SIZES.map((k, i) => makePuzzle(seed + i * 7919, k))
/** Je Rätsel 12 Punkte, bis 4 Zeitbonus, 2 Punkte Abzug je Hinweis (mindestens 4). Drei Rätsel: höchstens 48. */
export function puzzleScore(ms: number, hints: number): number {
  const bonus = ms <= 15_000 ? 4 : ms <= 25_000 ? 3 : ms <= 40_000 ? 2 : ms <= 60_000 ? 1 : 0
  return Math.max(4, 12 + bonus - 2 * Math.max(0, hints))
}
export const sternScore = (list: { ms: number; hints: number }[]) => Math.min(P10_PERFECT, list.reduce((s, p) => s + puzzleScore(p.ms, p.hints), 0))
/** Nach so vielen abgelehnten Linien in einem Rätsel gibt es einen Hinweis. */
export const HINT_AFTER_ERRORS = 2

// ───────── 3. Nebelfahrt ─────────
export type FogKind = 'debris' | 'fog' | 'light'
export interface FogObj { t: number; x: number; kind: FogKind; r: number }
export const FOG_SECONDS = 45
export const FOG_LIVES = 3
/** Fall-Geschwindigkeit in Bildhöhen je Sekunde (steigt langsam). */
export const fogSpeed = (t: number) => 0.34 + Math.min(0.2, t * 0.0045)
export function fogSchedule(seed: number): FogObj[] {
  const r = rng(seed)
  const out: FogObj[] = []
  let t = 1.2
  let lastX = 0.5
  while (t < FOG_SECONDS) {
    const roll = r()
    const kind: FogKind = roll < 0.6 ? 'debris' : roll < 0.78 ? 'fog' : 'light'
    // Nie zweimal direkt am selben Fleck, damit immer ein Weg bleibt
    let x = 0.1 + r() * 0.8
    if (Math.abs(x - lastX) < 0.12) x = x < 0.5 ? Math.min(0.9, x + 0.25) : Math.max(0.1, x - 0.25)
    lastX = x
    out.push({ t, x, kind, r: kind === 'fog' ? 0.16 + r() * 0.08 : kind === 'debris' ? 0.045 + r() * 0.025 : 0.03 })
    t += Math.max(0.34, 0.62 - t * 0.006) + r() * 0.15
  }
  return out
}
/** Pro Sekunde 0,8 Punkte, jedes Glühfischlicht +2. Mit allen Sekunden und 7 Lichtern sind es 50. */
export const fogScore = (seconds: number, lights: number) => Math.min(P10_PERFECT, Math.floor(Math.max(0, seconds) * 0.8) + 2 * Math.max(0, lights))

// ───────── 4. Bergungs-Puzzle ─────────
export const SALV_W = 5
export const SALV_H = 5
export const SALV_MOVES = 20
export const SALV_TOP = 4
/** So viele gleiche Teile müssen zusammenliegen, damit sie verschmelzen. */
export const SALV_MIN = 3
export const SALV_TIERS = ['Schrott', 'Platte', 'Zahnrad', 'Bauteil']
export interface SalvState { grid: number[]; moves: number; raw: number; delivered: number; draws: number; seed: number }
const SCALE_RAW = 0.28
const SALV_MIX = [0.36, 0.66]
/** Punkte je entstandenem Teil der Stufe 2, 3, 4 (plus 1 je zusätzlichem Teil in der Gruppe, höchstens 2) und fürs Einbauen. */
const SALV_BASE = [0, 0, 1, 3, 6]
const SALV_DELIVER = 6
/** Neue Teile: Mischung aus Schrott, Platten und Zahnrädern, damit die Gruppen klein bleiben und Planung zählt. */
const tierOf = (roll: number) => (roll < SALV_MIX[0] ? 1 : roll < SALV_MIX[1] ? 2 : 3)
const nextTier = (seed: number, draws: number) => tierOf(rng(seed + draws * 40503)())
export function groupAt(grid: number[], i: number): number[] {
  const t = grid[i]
  if (!t) return []
  const seen = new Set<number>([i]); const st = [i]
  while (st.length) {
    const v = st.pop()!
    const x = v % SALV_W, y = Math.floor(v / SALV_W)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy
      if (nx < 0 || ny < 0 || nx >= SALV_W || ny >= SALV_H) continue
      const w = ny * SALV_W + nx
      if (!seen.has(w) && grid[w] === t) { seen.add(w); st.push(w) }
    }
  }
  return [...seen]
}
export const hasMove = (grid: number[]) => grid.some((t, i) => t === SALV_TOP || (t > 0 && groupAt(grid, i).length >= SALV_MIN))
export function newSalvage(seed: number): SalvState {
  for (let s = 0; s < 50; s++) {
    const r = rng(seed + s * 977)
    const grid = Array.from({ length: SALV_W * SALV_H }, () => tierOf(r()))
    if (hasMove(grid)) return { grid, moves: SALV_MOVES, raw: 0, delivered: 0, draws: 0, seed }
  }
  return { grid: new Array(SALV_W * SALV_H).fill(1), moves: SALV_MOVES, raw: 0, delivered: 0, draws: 0, seed }
}
export interface SalvTap { ok: boolean; state: SalvState; gained: number; size: number; tier: number; kind: 'none' | 'merge' | 'deliver' }
function settle(grid: number[], seed: number, draws: number): number {
  for (let x = 0; x < SALV_W; x++) {
    const col: number[] = []
    for (let y = SALV_H - 1; y >= 0; y--) if (grid[y * SALV_W + x]) col.push(grid[y * SALV_W + x])
    for (let y = SALV_H - 1, k = 0; y >= 0; y--, k++) {
      if (k < col.length) grid[y * SALV_W + x] = col[k]
      else grid[y * SALV_W + x] = nextTier(seed, draws++)
    }
  }
  return draws
}
/** Tippen: Gleiche Teile in einer Gruppe (mindestens 2) werden zum nächsthöheren Teil. Ein Bauteil (Stufe 4) wird eingebaut. Gültige Tipps kosten einen Zug. */
export function tapSalvage(s: SalvState, i: number): SalvTap {
  const none: SalvTap = { ok: false, state: s, gained: 0, size: 0, tier: 0, kind: 'none' }
  if (s.moves <= 0 || i < 0 || i >= s.grid.length || !s.grid[i]) return none
  const grid = s.grid.slice()
  const tier = grid[i]
  let gained = 0, kind: SalvTap['kind'], size: number
  let delivered = s.delivered
  if (tier >= SALV_TOP) {
    grid[i] = 0; size = 1; kind = 'deliver'; gained = SALV_DELIVER; delivered++
  } else {
    const grp = groupAt(grid, i)
    if (grp.length < SALV_MIN) return none
    size = grp.length
    for (const g of grp) grid[g] = 0
    grid[i] = tier + 1
    kind = 'merge'; gained = SALV_BASE[tier + 1] + Math.min(2, size - SALV_MIN)
  }
  // Das neue Teil bleibt liegen, der Rest rutscht nach und wird aufgefüllt
  const draws = settle(grid, s.seed, s.draws)
  return { ok: true, state: { grid, moves: s.moves - 1, raw: s.raw + gained, delivered, draws, seed: s.seed }, gained, size, tier: tier + (kind === 'merge' ? 1 : 0), kind }
}export const salvageScore = (raw: number) => Math.min(P10_PERFECT, Math.round(Math.max(0, raw) * SCALE_RAW))
