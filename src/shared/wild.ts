// Wal-Kette: wilde Kolosse haben Stufen 1–10. Stufe N+1 wird erst angreifbar, wenn ein Wal der Stufe N besiegt ist.
// Der Fortschritt ergibt sich aus den bisherigen Siegen (wildWins), es gibt dafür kein eigenes Feld.
import { generateSystem, WORLD_SEED, HOUR } from './world'
import { VORRH_COLOSSI } from './vorrh'
import { wildLevel } from './colonies'

const LEVEL_OF = new Map<string, number>([...generateSystem(WORLD_SEED).colossi, ...VORRH_COLOSSI].map((c) => [c.id, wildLevel(c)]))
/** Höchste Stufe, über die der Spieler schon gesiegt hat (0 = noch keine). */
export function wildMaxOf(wins: Record<string, number> | null | undefined): number {
  let m = 0
  for (const [id, n] of Object.entries(wins ?? {})) if (n > 0) m = Math.max(m, LEVEL_OF.get(id) ?? 0)
  return m
}
/** Alle Stufen, die es in der Welt gibt (aufsteigend). */
export const WILD_LEVELS = [...new Set(LEVEL_OF.values())].sort((a, b) => a - b)
export const WILD_TOP_LEVEL = WILD_LEVELS[WILD_LEVELS.length - 1] ?? 1
/** Nächste vorhandene Stufe über `level` (oder null). */
export const wildAbove = (level: number): number | null => WILD_LEVELS.find((l) => l > level) ?? null
/** Vorherige vorhandene Stufe unter `level` (oder 0). */
export const wildBelow = (level: number): number => [...WILD_LEVELS].reverse().find((l) => l < level) ?? 0
/** Angreifbar: alles bis zur nächsten vorhandenen Stufe über dem Höchststand. */
export function wildUnlocked(level: number, max: number): boolean {
  const next = wildAbove(max)
  return level <= max || (next != null && level <= next)
}
/** Sichtbar: angreifbar, plus die übernächste Stufe als gedimmtes Ziel. */
export function wildVisible(level: number, max: number): boolean {
  if (wildUnlocked(level, max)) return true
  const next = wildAbove(max), after = next != null ? wildAbove(next) : null
  return after != null && level <= after
}

/** Beute-Tank: ein Wal füllt sich in dieser Zeit vollständig wieder auf. */
export const WILD_TANK_H = 24
/** Wiederkehrer: derselbe Wal am selben Tag noch einmal angegriffen ist stärker (je Angriff, höchstens dreimal). */
export const WILD_REPEAT_STEP = 0.15
export const WILD_REPEAT_MAX = 3
export interface WildHit { at: number; n: number }
export const wildRepeatCount = (h: WildHit | null | undefined, now: number) => (h && now - h.at < 24 * HOUR ? h.n : 0)
export const wildRepeatMult = (n: number) => 1 + WILD_REPEAT_STEP * Math.min(n, WILD_REPEAT_MAX)
/** Weiches Tageslimit: ab dem 9. Angriff auf wilde Wale an einem Tag gibt es nur halbe Beute. */
export const WILD_DAY_SOFT = 8
export interface WildDay { day: string; n: number }
export const wildDayCount = (d: WildDay | null | undefined, day: string) => (d && d.day === day ? d.n : 0)

/** Prämie für den ersten Sieg über eine neue Stufe (einmalig). Keine Spielvorteile gegen Geld. */
export function firstClearReward(level: number) {
  return { chronit: level, splitter: 2 + level, perlen: level >= 4 ? Math.floor(level / 3) : 0 }
}
/** Stufe, die als Nächstes freigeschaltet wird (oder die höchste vorhandene). */
export const wildNextLevel = (max: number) => wildAbove(max) ?? WILD_TOP_LEVEL
