// Tagesmissionen: täglich drei zufällig ausgewürfelte Aufgaben (UTC-Tag), Tagestruhe für alle drei,
// und einmal am Tag „neu würfeln“, solange noch nichts eingelöst wurde.
import { hashSeed } from './combat'
import type { PlayerState, Resources } from './economy'

export type DailyKey = 'builds' | 'units' | 'research' | 'raids' | 'battles' | 'boss' | 'expeditions' | 'scouts' | 'trades' | 'tower'
export type DailyCounts = Partial<Record<DailyKey, number>>
export interface DailyState { day: string; counts: DailyCounts; claimed: string[]; rerolls?: number }

interface DailyTemplate {
  key: DailyKey; min: number; max: number; step: number; weight: number
  title: string[]; desc: (n: number) => string
}

const POOL: DailyTemplate[] = [
  { key: 'builds', min: 2, max: 5, step: 1, weight: 1.2, title: ['Baumeister', 'Rückenarchitekt', 'Bauwut'], desc: (n) => `Starte ${n} Ausbauten.` },
  { key: 'units', min: 15, max: 60, step: 5, weight: 1.2, title: ['Brutsaison', 'Schwarmzeit', 'Volle Nester'], desc: (n) => `Züchte ${n} Einheiten in der Brutwerft.` },
  { key: 'research', min: 1, max: 2, step: 1, weight: 0.8, title: ['Genfluss', 'Mutationsschub'], desc: (n) => `Starte ${n} Genforschung${n > 1 ? 'en' : ''}.` },
  { key: 'raids', min: 1, max: 4, step: 1, weight: 1, title: ['Beutezug', 'Jagdfieber', 'Raubtier'], desc: (n) => `Gewinne ${n} Raubzug${n > 1 ? 'züge' : ''} gegen wilde Kolosse.` },
  { key: 'battles', min: 2, max: 5, step: 1, weight: 1, title: ['Kampfeslust', 'Klingen der Leere'], desc: (n) => `Bestreite ${n} Kämpfe.` },
  { key: 'boss', min: 1, max: 2, step: 1, weight: 0.4, title: ['Gigantenjagd', 'Herzschlag der Uralten'], desc: (n) => `Greife ${n}× einen Uralten an (Brutmutter geht auch allein).` },
  { key: 'expeditions', min: 1, max: 3, step: 1, weight: 0.9, title: ['Ins Unbekannte', 'Leerengänger', 'Sternenpfad'], desc: (n) => `Schicke ${n} Expedition${n > 1 ? 'en' : ''} in die Leere.` },
  { key: 'scouts', min: 1, max: 3, step: 1, weight: 0.8, title: ['Augen im Dunkel', 'Stille Späher'], desc: (n) => `Führe ${n} Spionageflug${n > 1 ? 'flüge' : ''} durch.` },
  { key: 'tower', min: 1, max: 3, step: 1, weight: 0.8, title: ['Turmgänger', 'Echojagd', 'Leerenstufen'], desc: (n) => `Bezwinge ${n} Etage${n > 1 ? 'n' : ''} im Leerenturm.` },
  { key: 'trades', min: 1, max: 3, step: 1, weight: 0.8, title: ['Basartag', 'Feilschen'], desc: (n) => `Handle ${n}× mit den Nomaden.` },
]

export interface DailyDef { id: string; key: DailyKey; goal: number; title: string; desc: string }
export const DAILY_BONUS = 'd_bonus'
export const MAX_REROLLS = 1

export const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10)

/** Nächster Tageswechsel (Mitternacht UTC). */
export function nextReset(t: number) {
  const d = new Date(t); d.setUTCHours(24, 0, 0, 0); return d.getTime()
}

/** Die drei Tagesmissionen (deterministisch aus Spieler, Tag und Würfelrunde). */
export function dailyFor(uid: string, day: string, reroll = 0): DailyDef[] {
  let seed = hashSeed(`${uid}:${day}:${reroll}`)
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const pool = [...POOL]
  const out: DailyDef[] = []
  while (out.length < 3 && pool.length) {
    const total = pool.reduce((a, d) => a + d.weight, 0)
    let r = next() * total
    const i = Math.max(0, pool.findIndex((d) => (r -= d.weight) <= 0))
    const t = pool.splice(i, 1)[0]
    const steps = Math.floor((t.max - t.min) / t.step)
    const goal = t.min + Math.floor(next() * (steps + 1)) * t.step
    out.push({ id: `d_${t.key}`, key: t.key, goal, title: t.title[Math.floor(next() * t.title.length)], desc: t.desc(goal) })
  }
  return out
}

/** Zustand für den Tag t (bei Tageswechsel zurückgesetzt). */
export function dailyState(d: DailyState | null | undefined, t: number): DailyState {
  const day = dayOf(t)
  return d && d.day === day
    ? { day, counts: { ...d.counts }, claimed: [...(d.claimed ?? [])], rerolls: d.rerolls ?? 0 }
    : { day, counts: {}, claimed: [], rerolls: 0 }
}

export const dailyList = (uid: string, d: DailyState) => dailyFor(uid, d.day, d.rerolls ?? 0)

export function bumpDaily(d: DailyState | null | undefined, t: number, key: DailyKey, n = 1): DailyState {
  const s = dailyState(d, t)
  s.counts[key] = (s.counts[key] ?? 0) + n
  return s
}

export const canReroll = (d: DailyState) => (d.rerolls ?? 0) < MAX_REROLLS && d.claimed.length === 0

/** Belohnungen wachsen mit dem Ausbau des Kolosses und mit der Schwierigkeit. */
export function dailyScale(s: PlayerState) {
  return 1 + Object.values(s.buildings).reduce((a, b) => a + b, 0) / 12
}
export function dailyReward(s: PlayerState, bonus = false): Resources {
  const f = dailyScale(s) * (bonus ? 2.5 : 1)
  return { erz: Math.round(1200 * f), kristall: Math.round(800 * f), plasma: Math.round(300 * f) }
}

export const dailyChronit = (bonus = false) => bonus ? 10 : 3

export type DailyError = 'unknown' | 'claimed' | 'notDone'

export function canClaimDaily(uid: string, d: DailyState, id: string): DailyError | null {
  const list = dailyList(uid, d)
  if (d.claimed.includes(id)) return 'claimed'
  if (id === DAILY_BONUS) return list.every((q) => d.claimed.includes(q.id)) ? null : 'notDone'
  const q = list.find((x) => x.id === id)
  if (!q) return 'unknown'
  return (d.counts[q.key] ?? 0) >= q.goal ? null : 'notDone'
}
