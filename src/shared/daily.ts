// Tagesmissionen: drei wechselnde Aufgaben pro Tag (UTC), dazu eine Tagestruhe für alle drei.
import { hashSeed } from './combat'
import type { PlayerState, Resources } from './economy'

export type DailyKey = 'builds' | 'units' | 'research' | 'raids' | 'battles' | 'boss'
export type DailyCounts = Partial<Record<DailyKey, number>>
export interface DailyState { day: string; counts: DailyCounts; claimed: string[] }

export interface DailyDef { id: string; key: DailyKey; goal: number; title: string; desc: string; weight: number }

export const DAILY_POOL: DailyDef[] = [
  { id: 'd_build', key: 'builds', goal: 3, title: 'Baumeister', desc: 'Starte 3 Ausbauten.', weight: 1 },
  { id: 'd_units', key: 'units', goal: 30, title: 'Brutsaison', desc: 'Züchte 30 Einheiten.', weight: 1 },
  { id: 'd_research', key: 'research', goal: 1, title: 'Genfluss', desc: 'Starte eine Genforschung.', weight: 1 },
  { id: 'd_raid', key: 'raids', goal: 2, title: 'Beutezug', desc: 'Gewinne 2 Raubzüge gegen wilde Kolosse.', weight: 1 },
  { id: 'd_battle', key: 'battles', goal: 3, title: 'Kampfeslust', desc: 'Bestreite 3 Kämpfe.', weight: 1 },
  { id: 'd_boss', key: 'boss', goal: 1, title: 'Gigantenjagd', desc: 'Greife den Urkoloss an.', weight: 0.5 },
]
export const DAILY_BONUS = 'd_bonus'

export const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10)

/** Nächster Tageswechsel (Mitternacht UTC). */
export function nextReset(t: number) {
  const d = new Date(t); d.setUTCHours(24, 0, 0, 0); return d.getTime()
}

/** Die drei Tagesmissionen eines Spielers (deterministisch aus Spieler und Tag). */
export function dailyFor(uid: string, day: string): DailyDef[] {
  let seed = hashSeed(`${uid}:${day}`)
  const pool = [...DAILY_POOL]
  const out: DailyDef[] = []
  while (out.length < 3 && pool.length) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const total = pool.reduce((a, d) => a + d.weight, 0)
    let r = (seed / 4294967296) * total
    const i = pool.findIndex((d) => (r -= d.weight) <= 0)
    out.push(pool.splice(Math.max(0, i), 1)[0])
  }
  return out
}

/** Zustand für den Tag t (bei Tageswechsel zurückgesetzt). */
export function dailyState(d: DailyState | null | undefined, t: number): DailyState {
  const day = dayOf(t)
  return d && d.day === day ? { day, counts: { ...d.counts }, claimed: [...(d.claimed ?? [])] } : { day, counts: {}, claimed: [] }
}

export function bumpDaily(d: DailyState | null | undefined, t: number, key: DailyKey, n = 1): DailyState {
  const s = dailyState(d, t)
  s.counts[key] = (s.counts[key] ?? 0) + n
  return s
}

/** Belohnungen wachsen mit dem Ausbau des Kolosses. */
export function dailyScale(s: PlayerState) {
  return 1 + Object.values(s.buildings).reduce((a, b) => a + b, 0) / 12
}
export function dailyReward(s: PlayerState, bonus = false): Resources {
  const f = dailyScale(s) * (bonus ? 2.5 : 1)
  return { erz: Math.round(1200 * f), kristall: Math.round(800 * f), plasma: Math.round(300 * f) }
}

export type DailyError = 'unknown' | 'claimed' | 'notDone'

export function canClaimDaily(uid: string, d: DailyState, id: string): DailyError | null {
  const list = dailyFor(uid, d.day)
  if (d.claimed.includes(id)) return 'claimed'
  if (id === DAILY_BONUS) return list.every((q) => d.claimed.includes(q.id)) ? null : 'notDone'
  const q = list.find((x) => x.id === id)
  if (!q) return 'unknown'
  return (d.counts[q.key] ?? 0) >= q.goal ? null : 'notDone'
}
