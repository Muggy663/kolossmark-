// Paket p8 (v0.105): Kampf und Taktik. Reine, deterministische Hilfen für Client und Server:
// Formationen, Boss-Phasen und -Schwäche, Kampfvorschau mit Prozenten, Spähberichte mit Unsicherheit, Tagesrätsel.
import { simulate, plunder, hashSeed, formationOf, FORMATIONS, FORMATION_FX, lineOf, focusOf, FOCI, FOCUS_SHARE, FOCUS_PERIOD, FOCUS_MALUS, type Army, type BattleMods, type Formation, type Line, type Focus } from './combat'
import { rng } from './world'
import { UNITS, SHIP_KEYS, fleetCargo, type Ships, type ShipKey, type UnitKey } from './units'
import { strikeForce, genesMods } from './frontier'
import { weekId } from './sternenruf'
import type { BossId } from './boss'
import type { PlayerState } from './economy'

export { FORMATIONS, FORMATION_FX, formationOf, lineOf, focusOf, FOCI, FOCUS_SHARE, FOCUS_PERIOD, FOCUS_MALUS }
export type { Formation, Line, Focus }

// ───── Formationen ─────
export const FORMATION_INFO: Record<Formation, { name: string; short: string; line: string }> = {
  ausgewogen: { name: 'Ausgewogen', short: 'Standard', line: 'Normaler Schaden, normale Verluste.' },
  keil: { name: 'Keil', short: '+12 % Schaden', line: 'Vorne dicht gestaffelt: 12 % mehr Schaden, dafür 10 % weniger Hülle (mehr Verluste vorne).' },
  schildwall: { name: 'Schildwall', short: '+15 % Hülle', line: 'Enge Schilde: 15 % mehr Hülle (weniger Verluste), dafür 8 % weniger Schaden.' },
}
/** Zielwahl (k3): Front zuerst = Standard (wie bisher), sonst geht 30 % des Feuers auf die gewählte Linie, bei 5 % weniger Gesamtschaden. */
export const FOCUS_INFO: Record<Focus, { name: string; line: string }> = {
  front: { name: 'Front zuerst', line: 'Das Feuer verteilt sich wie gewohnt auf alle Gegner.' },
  mitte: { name: 'Mitte', line: '30 % des Feuers gehen auf die mittlere Linie des Gegners, dafür 5 % weniger Gesamtschaden.' },
  hinten: { name: 'Hinterlinie', line: '30 % des Feuers gehen auf die Hinterlinie des Gegners, dafür 5 % weniger Gesamtschaden.' },
}

// ───── Uralte: Phasen und wöchentliche Schwäche ─────
export interface BossPhase { phase: 1 | 2 | 3; name: string; attack: number; hull: number }
/** Schwellen der Lebenskraft: darunter beginnt die nächste Phase. Die Brutmutter hat nur zwei Phasen. */
export const BOSS_PHASE_AT: Record<BossId, number[]> = {
  brutmutter: [0.5],
  urkoloss: [0.66, 0.33],
  sternfresser: [0.66, 0.33],
  'v-hueter': [0.66, 0.33],
}
const PHASE_FX: { name: string; attack: number; hull: number }[] = [
  { name: 'Panzerphase', attack: 1, hull: 1 },
  { name: 'Gereizte Phase', attack: 1.1, hull: 1.1 },
  { name: 'Raserei', attack: 1.2, hull: 1.15 },
]
/** Phase eines Uralten nach seiner Lebenskraft (1 = voll, 0 = tot). Gilt für den ganzen Kampf (Stand zu Beginn). */
export function bossPhase(id: BossId, health: number): BossPhase {
  const cuts = BOSS_PHASE_AT[id] ?? []
  let i = 0
  for (const c of cuts) if (health <= c) i++
  // Die Brutmutter (eine Schwelle) nutzt Phase 1 und 3 der Tabelle: Panzer, dann Raserei
  const fx = PHASE_FX[cuts.length === 1 && i === 1 ? 2 : i]
  return { phase: (i + 1) as 1 | 2 | 3, ...fx }
}
export const BOSS_WEAK_SHIPS: ShipKey[] = ['jaeger', 'wespe', 'lanze', 'rochen', 'leviathan']
export const BOSS_WEAK_MULT = 1.2
/** Schiffsart, die diese Woche +20 % Schaden gegen den Uralten macht. Je Woche und Uralter eine andere. */
export function bossWeakness(id: BossId, t: number): ShipKey {
  return BOSS_WEAK_SHIPS[hashSeed(`${weekId(t)}:${id}`) % BOSS_WEAK_SHIPS.length]
}
/** Kampfmodifikatoren, die ein Uralter auf seiner Seite setzt (Phase) und für den Angreifer (Schwäche). */
export function bossMods(id: BossId, health: number, t: number) {
  const ph = bossPhase(id, health), weak = bossWeakness(id, t)
  return { phase: ph, weak, defenderAttack: ph.attack, defenderHull: ph.hull, attackerKindAttack: { [weak]: BOSS_WEAK_MULT } as Partial<Record<UnitKey, number>> }
}

// ───── Kampfvorschau mit Prozenten ─────
export interface Outlook8 {
  /** Siegchance 0 … 1 und in Prozent (gerundet, 1 … 99 außer sicher/aussichtslos). */
  chance: number; percent: number
  /** Verlustanteil (Wert der verlorenen Schiffe an der Flotte): Mittel, gute und schlechte Seite (Probekämpfe). */
  lossShare: number; lossLow: number; lossHigh: number
  lostShips: number
  /** Erwartete Beute (Mittel über alle Probekämpfe, Verlust = 0) in Rohstoffen. */
  loot: number
  runs: number
}
export interface Outlook8Opts {
  formation?: Formation; defFormation?: Formation
  focus?: Focus; defFocus?: Focus
  kindAttack?: Partial<Record<UnitKey, number>>
  /** Zusatzfaktoren der Verteidigung (Wal-Ringe, Elite, Boss-Phase). */
  defMult?: { hull?: number; attack?: number; shield?: number }
  /** Rohstoffe des Ziels (für die Beute-Erwartung). */
  res?: { erz: number; kristall: number; plasma: number }
  cargoMult?: number
  runs?: number
  noRebuild?: boolean
}
const valueOf = (k: UnitKey) => UNITS[k].cost.erz + UNITS[k].cost.kristall + UNITS[k].cost.plasma
/** Prozent mit ehrlichen Rändern: nie 0 oder 100, solange nicht alle Probekämpfe gleich ausgingen. */
export function chancePercent(wins: number, runs: number): number {
  if (!runs) return 0
  if (wins <= 0) return 0
  if (wins >= runs) return 100
  return Math.min(99, Math.max(1, Math.round((wins / runs) * 100)))
}
/** Siegchance, Verlustspanne und Beute-Erwartung aus wenigen Probekämpfen mit festem Seed (schnell, bei gleicher Eingabe gleiche Zahl). */
export function estimateOutlook8(att: Partial<Ships>, attGenes: PlayerState['genes'] | undefined, defender: Army, defGenes?: PlayerState['genes'], o: Outlook8Opts = {}): Outlook8 {
  const runs = Math.max(4, Math.min(24, o.runs ?? 12))
  const army = strikeForce(att)
  const startV = SHIP_KEYS.reduce((a, k) => a + (army[k] ?? 0) * valueOf(k), 0)
  const none: Outlook8 = { chance: 0, percent: 0, lossShare: 0, lossLow: 0, lossHigh: 0, lostShips: 0, loot: 0, runs: 0 }
  if (!startV) return none
  if (!Object.values(defender).some((n) => (n ?? 0) > 0)) return { ...none, chance: 1, percent: 100, runs: 0 }
  const m = genesMods(attGenes, defGenes)
  const x = { hull: 1, attack: 1, shield: 1, ...(o.defMult ?? {}) }
  const mods: BattleMods = {
    ...m, defenderHull: m.defenderHull * x.hull, defenderAttack: m.defenderAttack * x.attack, defenderShield: m.defenderShield * x.shield,
    attackerFormation: o.formation, defenderFormation: o.defFormation, attackerFocus: o.focus, defenderFocus: o.defFocus, attackerKindAttack: o.kindAttack, noRebuild: o.noRebuild,
  }
  let wins = 0, lostN = 0, loot = 0
  const shares: number[] = []
  for (let i = 0; i < runs; i++) {
    const r = simulate(army, defender, 7919 * (i + 1), mods)
    const won = r.winner === 'attacker'
    if (won) wins++
    let lv = 0
    const left: Partial<Ships> = {}
    for (const k of SHIP_KEYS) {
      const end = r.attackerEnd[k] ?? 0
      left[k] = end
      const lost = Math.max(0, (r.attackerStart[k] ?? 0) - end)
      lv += lost * valueOf(k); lostN += lost
    }
    shares.push(Math.min(1, lv / startV))
    if (won && o.res) {
      const p = plunder(o.res, fleetCargo({ ...att, ...left } as Partial<Ships>, o.cargoMult ?? 1))
      loot += p.erz + p.kristall + p.plasma
    }
  }
  shares.sort((a, b) => a - b)
  const at = (q: number) => shares[Math.min(shares.length - 1, Math.max(0, Math.round(q * (shares.length - 1))))]
  return {
    chance: wins / runs, percent: chancePercent(wins, runs),
    lossShare: shares.reduce((a, b) => a + b, 0) / runs, lossLow: at(0.1), lossHigh: at(0.9),
    lostShips: Math.round(lostN / runs), loot: Math.round(loot / runs), runs,
  }
}
/** „12–35 %“ (oder „unter 5 %“) für die Verlustspanne. */
export function lossRangeText(low: number, high: number): string {
  const a = Math.round(low * 100), b = Math.round(high * 100)
  if (b < 5) return '< 5 %'
  return a >= b ? `${b} %` : `${a}–${b} %`
}

// ───── Spähberichte mit Unsicherheit ─────
export interface ScoutAccuracy { exact: boolean; band: number }
/**
 * Genauigkeit der Armee-Angaben: Viele Späher im Verhältnis zur Abwehr (4× + 6) liefern exakte Zahlen wie bisher,
 * sonst Spannen von ±10 % (Stufe 3), ±20 % (Stufe 2) oder ±35 %.
 */
export function scoutAccuracy(sent: number, targetScouts: number): ScoutAccuracy {
  if (sent >= targetScouts * 4 + 6) return { exact: true, band: 0 }
  if (sent >= targetScouts * 2 + 6) return { exact: false, band: 0.1 }
  if (sent >= targetScouts + 3) return { exact: false, band: 0.2 }
  return { exact: false, band: 0.35 }
}
/** Spanne [von, bis] um die wahre Zahl `n`. Die wahre Zahl liegt immer darin, die Lage ist je Seed fest. */
export function fuzzRange(n: number, band: number, u: number): [number, number] {
  if (n <= 0 || band <= 0) return [n, n]
  const mag = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1))
  const step = Math.max(1, mag * (band >= 0.2 ? 2 : 1))
  const w = n * band * 2
  const lo = n - w * u
  return [Math.max(0, Math.floor(lo / step) * step), Math.ceil((lo + w) / step) * step]
}
export interface FuzzedArmy { army: Army; ranges: Record<string, [number, number]> }
/** Armee für den Bericht: Mitte jeder Spanne als Zahl, dazu die Spannen. Bei `exact` unverändert. */
export function fuzzArmy(army: Army, acc: ScoutAccuracy, seed: string): FuzzedArmy {
  if (acc.exact) return { army, ranges: {} }
  const out: Army = {}, ranges: Record<string, [number, number]> = {}
  for (const [k, n] of Object.entries(army) as [UnitKey, number][]) {
    if (!n) continue
    const u = hashSeed(`${seed}:${k}`) / 4294967296
    const [a, b] = fuzzRange(n, acc.band, u)
    ranges[k] = [a, b]
    out[k] = Math.round((a + b) / 2)
  }
  return { army: out, ranges }
}
/** „ca. 120–160“ aus einer Spanne. */
export const rangeText = (r: [number, number]) => r[0] === r[1] ? String(r[0]) : `ca. ${r[0]}–${r[1]}`

// ───── Tagesrätsel ─────
export interface Puzzle {
  day: string
  fleet: Partial<Ships>
  enemy: Army
  seed: number
  /** Höchster Verlustanteil für das Ziel (Sieg + höchstens so viel Verlust). */
  maxLoss: number
  /** Formationen, mit denen das Ziel erreichbar ist (mindestens eine). */
  solutions: Formation[]
}
export const PUZZLE_MAX_LOSS = 0.4
export const PUZZLE_REWARD = { erz: 600, kristall: 400, chronit: 2 }
export interface PuzzleResult { won: boolean; lossShare: number; ok: boolean }
const lossShareOf = (fleet: Partial<Ships>, end: Army) => {
  let s = 0, l = 0
  for (const k of SHIP_KEYS) { const n = fleet[k] ?? 0; s += n * valueOf(k); l += Math.max(0, n - (end[k] ?? 0)) * valueOf(k) }
  return s ? l / s : 0
}
export function playPuzzle(p: Pick<Puzzle, 'fleet' | 'enemy' | 'seed' | 'maxLoss'>, formation: Formation): PuzzleResult {
  const r = simulate({ ...p.fleet } as Army, p.enemy, p.seed, { attackerFormation: formation, noRebuild: true })
  const lossShare = lossShareOf(p.fleet, r.attackerEnd)
  const won = r.winner === 'attacker'
  return { won, lossShare, ok: won && lossShare <= p.maxLoss }
}
const scaleArmy = (a: Army, f: number): Army => { const o: Army = {}; for (const [k, n] of Object.entries(a) as [UnitKey, number][]) o[k] = Math.max(1, Math.round(n * f)); return o }
/** Tagesrätsel: feste Flotte gegen feste Gegner. Die Stärke der Gegner wird so gewählt, dass mindestens eine Formation das Ziel erreicht. */
export function dailyPuzzle(day: string): Puzzle {
  const seed = hashSeed(`p8puzzle:${day}`)
  const r = rng(seed)
  const pick = (a: number, b: number) => a + Math.floor(r() * (b - a + 1))
  const fleet: Partial<Ships> = { jaeger: pick(20, 60), lanze: pick(6, 18), wespe: pick(0, 14), rochen: pick(0, 10) }
  if (r() < 0.3) fleet.leviathan = pick(1, 3)
  const towers: Army[] = [
    { stachel: pick(20, 50), nessel: pick(6, 20) },
    { plasmawerfer: pick(6, 16), stachel: pick(10, 30) },
    { sporenkanone: pick(3, 9), nessel: pick(8, 24), membran: pick(1, 4) },
    { stachel: pick(15, 40), plasmawerfer: pick(3, 10), membran: pick(1, 3) },
  ]
  const base = towers[Math.floor(r() * towers.length)]
  const battleSeed = pick(1, 1_000_000)
  const puzzle: Puzzle = { day, fleet, enemy: base, seed: battleSeed, maxLoss: PUZZLE_MAX_LOSS, solutions: [] }
  // Von stark nach schwach: die erste Stärke, die lösbar ist, gilt. So bleibt das Rätsel knapp.
  for (let f = 1.8; f >= 0.1; f -= 0.1) {
    const enemy = scaleArmy(base, f)
    const sols = FORMATIONS.filter((fm) => playPuzzle({ ...puzzle, enemy }, fm).ok)
    if (sols.length) return { ...puzzle, enemy, solutions: sols }
  }
  const enemy = scaleArmy(base, 0.05)
  return { ...puzzle, enemy, solutions: FORMATIONS.filter((fm) => playPuzzle({ ...puzzle, enemy }, fm).ok) }
}
