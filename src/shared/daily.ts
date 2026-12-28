// Tagesmissionen: täglich drei zufällig ausgewürfelte Aufgaben (UTC-Tag), Tagestruhe für alle drei,
// und einmal am Tag „neu würfeln“, solange noch nichts eingelöst wurde.
// Wochenaufträge: drei größere Aufgaben pro Woche (Montag bis Sonntag, UTC) mit Wochentruhe.
// Sie zählen über dieselben Zähler wie die Tagesmissionen mit.
// Die Tagesserie (Anmeldebonus) läuft in claimSession.
import { hashSeed } from './combat'
import type { PlayerState, Resources } from './economy'
import { DAILY_TITLES_R7 } from './content104r7'

export type DailyKey = 'builds' | 'units' | 'research' | 'raids' | 'battles' | 'boss' | 'expeditions' | 'scouts' | 'trades' | 'tower' | 'dives'
export type DailyCounts = Partial<Record<DailyKey, number>>
export interface DailyState { day: string; counts: DailyCounts; claimed: string[]; rerolls?: number; week?: string; wcounts?: DailyCounts; wclaimed?: string[] }

interface DailyTemplate {
  key: DailyKey; min: number; max: number; step: number; weight: number
  title: string[]; desc: (n: number) => string
}

const POOL: DailyTemplate[] = [
  { key: 'builds', min: 2, max: 5, step: 1, weight: 1.2, title: ['Baumeister', 'Rückenarchitekt', 'Bauwut'], desc: (n) => `Starte ${n} Ausbauten.` },
  { key: 'units', min: 15, max: 60, step: 5, weight: 1.2, title: ['Brutsaison', 'Schwarmzeit', 'Volle Nester'], desc: (n) => `Züchte ${n} Einheiten in der Brutwerft.` },
  { key: 'research', min: 1, max: 2, step: 1, weight: 0.8, title: ['Genfluss', 'Mutationsschub'], desc: (n) => n > 1 ? `Starte ${n} Genforschungen.` : `Starte ${n} Genforschung.` },
  { key: 'raids', min: 1, max: 4, step: 1, weight: 1, title: ['Beutezug', 'Jagdfieber', 'Raubtier'], desc: (n) => n > 1 ? `Gewinne ${n} Raubzüge gegen wilde Kolosse.` : `Gewinne ${n} Raubzug gegen wilde Kolosse.` },
  { key: 'battles', min: 2, max: 5, step: 1, weight: 1, title: ['Kampfeslust', 'Klingen der Leere'], desc: (n) => `Bestreite ${n} Kämpfe.` },
  { key: 'boss', min: 1, max: 2, step: 1, weight: 0.4, title: ['Gigantenjagd', 'Herzschlag der Uralten'], desc: (n) => `Greife ${n}× einen Uralten an (Brutmutter geht auch allein).` },
  { key: 'expeditions', min: 1, max: 3, step: 1, weight: 0.9, title: ['Ins Unbekannte', 'Leerengänger', 'Sternenpfad'], desc: (n) => n > 1 ? `Schicke ${n} Expeditionen in die Leere.` : `Schicke ${n} Expedition in die Leere.` },
  { key: 'scouts', min: 1, max: 3, step: 1, weight: 0.8, title: ['Augen im Dunkel', 'Stille Späher'], desc: (n) => n > 1 ? `Führe ${n} Spionageflüge durch.` : `Führe ${n} Spionageflug durch.` },
  { key: 'dives', min: 1, max: 3, step: 1, weight: 0.5, title: ['Tiefgang', 'Rissläufer', 'Tauchfieber'], desc: (n) => n > 1 ? `Gewinne ${n} Tauchgänge im Riss.` : `Gewinne ${n} Tauchgang im Riss.` },
  { key: 'tower', min: 1, max: 3, step: 1, weight: 0.8, title: ['Turmgänger', 'Echojagd', 'Leerenstufen'], desc: (n) => n > 1 ? `Bezwinge ${n} Etagen im Leerenturm.` : `Bezwinge ${n} Etage im Leerenturm.` },
  { key: 'trades', min: 1, max: 3, step: 1, weight: 0.8, title: ['Basartag', 'Feilschen'], desc: (n) => `Handle ${n}× mit den Nomaden.` },
]

for (const t of POOL) t.title.push(...(DAILY_TITLES_R7[t.key] ?? []))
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

/** Wochenkennung: Datum des Montags (UTC) der Woche von t. */
export function weekOf(t: number) {
  const d = new Date(t); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}
/** Nächster Wochenwechsel (Montag 00:00 UTC). */
export function nextWeek(t: number) { return Date.parse(weekOf(t) + 'T00:00:00Z') + 7 * 86400000 }

/** Zustand für den Tag t (bei Tageswechsel zurückgesetzt, die Woche läuft weiter). */
export function dailyState(d: DailyState | null | undefined, t: number): DailyState {
  const day = dayOf(t), week = weekOf(t)
  const sameWeek = !!d && d.week === week
  const w = { week, wcounts: sameWeek ? { ...(d!.wcounts ?? {}) } : {}, wclaimed: sameWeek ? [...(d!.wclaimed ?? [])] : [] }
  return d && d.day === day
    ? { day, counts: { ...d.counts }, claimed: [...(d.claimed ?? [])], rerolls: d.rerolls ?? 0, ...w }
    : { day, counts: {}, claimed: [], rerolls: 0, ...w }
}

export const dailyList = (uid: string, d: DailyState) => dailyFor(uid, d.day, d.rerolls ?? 0)

export function bumpDaily(d: DailyState | null | undefined, t: number, key: DailyKey, n = 1): DailyState {
  const s = dailyState(d, t)
  // n < 0 nimmt einen Fortschritt zurück (abgebrochener Auftrag), nie unter 0
  s.counts[key] = Math.max(0, (s.counts[key] ?? 0) + n)
  s.wcounts![key] = Math.max(0, (s.wcounts![key] ?? 0) + n)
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

// ───── Wochenaufträge ─────
const WEEK_POOL: { key: DailyKey; min: number; max: number; step: number; title: string; desc: (n: number) => string }[] = [
  { key: 'builds', min: 10, max: 20, step: 2, title: 'Großbaustelle', desc: (n) => `Starte diese Woche ${n} Ausbauten.` },
  { key: 'units', min: 150, max: 400, step: 50, title: 'Brutwoche', desc: (n) => `Züchte diese Woche ${n} Einheiten.` },
  { key: 'research', min: 3, max: 6, step: 1, title: 'Genwoche', desc: (n) => `Starte diese Woche ${n} Genforschungen.` },
  { key: 'raids', min: 6, max: 14, step: 2, title: 'Jagdwoche', desc: (n) => `Gewinne diese Woche ${n} Raubzüge.` },
  { key: 'battles', min: 8, max: 20, step: 2, title: 'Kriegswoche', desc: (n) => `Bestreite diese Woche ${n} Kämpfe.` },
  { key: 'expeditions', min: 5, max: 12, step: 1, title: 'Entdeckerwoche', desc: (n) => `Schicke diese Woche ${n} Expeditionen los.` },
  { key: 'scouts', min: 4, max: 10, step: 2, title: 'Spähwoche', desc: (n) => `Führe diese Woche ${n} Spionageflüge durch.` },
  { key: 'dives', min: 3, max: 8, step: 1, title: 'Tauchwoche', desc: (n) => `Gewinne diese Woche ${n} Tauchgänge im Riss.` },
  { key: 'tower', min: 6, max: 15, step: 3, title: 'Turmwoche', desc: (n) => `Bezwinge diese Woche ${n} Etagen im Leerenturm.` },
  { key: 'trades', min: 5, max: 12, step: 1, title: 'Handelswoche', desc: (n) => `Handle diese Woche ${n}× mit den Nomaden.` },
]
export const WEEKLY_BONUS = 'w_bonus'
export const isWeeklyId = (id: string) => id.startsWith('w_')

/** Die drei Wochenaufträge (deterministisch aus Spieler und Woche). */
export function weeklyFor(uid: string, week: string): DailyDef[] {
  let seed = hashSeed(`${uid}:W:${week}`)
  const next = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
  const pool = [...WEEK_POOL], out: DailyDef[] = []
  while (out.length < 3 && pool.length) {
    const t = pool.splice(Math.floor(next() * pool.length), 1)[0]
    const goal = t.min + Math.floor(next() * (Math.floor((t.max - t.min) / t.step) + 1)) * t.step
    out.push({ id: `w_${t.key}`, key: t.key, goal, title: t.title, desc: t.desc(goal) })
  }
  return out
}
export function weeklyReward(s: PlayerState, bonus = false): Resources {
  const r = dailyReward(s), f = bonus ? 8 : 3
  return { erz: r.erz * f, kristall: r.kristall * f, plasma: r.plasma * f }
}
export const weeklyChronit = (bonus = false) => bonus ? 40 : 12

export function canClaimWeekly(uid: string, d: DailyState, id: string): DailyError | null {
  const list = weeklyFor(uid, d.week ?? '')
  const got = d.wclaimed ?? []
  if (got.includes(id)) return 'claimed'
  if (id === WEEKLY_BONUS) return list.every((q) => got.includes(q.id)) ? null : 'notDone'
  const q = list.find((x) => x.id === id)
  if (!q) return 'unknown'
  return ((d.wcounts ?? {})[q.key] ?? 0) >= q.goal ? null : 'notDone'
}

// ───── Tagesserie (Anmeldung, siehe claimSession) ─────
export interface LoginStreak { day: string; count: number }
/** Bonus für den ersten Besuch des Tages am Serientag count (Chronit ohne Herdenbonus). */
export const loginStreakBonus = (count: number) => ({ chronit: Math.min(10, 1 + count), erz: Math.min(5000, 300 * count) })
/** Serie, die beim nächsten Besuch zählt (verpasster Tag halbiert). */
export function nextLoginStreak(st: LoginStreak | null | undefined, t: number) {
  if (!st) return 1
  if (st.day === dayOf(t)) return st.count + 1
  return st.day === dayOf(t - 86400000) ? st.count + 1 : Math.max(1, Math.floor(st.count / 2))
}
