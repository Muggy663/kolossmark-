// Wal-Kette: wilde Kolosse haben Stufen 1–10. Stufe N+1 wird erst angreifbar, wenn ein Wal der Stufe N besiegt ist.
// Der Fortschritt ergibt sich aus den bisherigen Siegen (wildWins), es gibt dafür kein eigenes Feld.
import { generateSystem, WORLD_SEED, HOUR } from './world'
import { VORRH_COLOSSI } from './vorrh'
import { wildLevel } from './colonies'
import { RING_SIZE, wildEff, RING_Q, wildRingMult, wildRingOf } from './rings'

const LEVEL_OF = new Map<string, number>([...generateSystem(WORLD_SEED).colossi, ...VORRH_COLOSSI].map((c) => [c.id, wildLevel(c)]))
/** IDs aller wilden Wale (beide Systeme). */
export const WILD_IDS = [...LEVEL_OF.keys()]
/** Alle Stufen, die es in der Welt gibt (aufsteigend). */
export const WILD_LEVELS = [...new Set(LEVEL_OF.values())].sort((a, b) => a - b)
export const WILD_TOP_LEVEL = WILD_LEVELS[WILD_LEVELS.length - 1] ?? 1
// ── Ringe: Wer die höchste Stufe besiegt hat, öffnet den nächsten Ring. Dieselben Wale haben dann die Stufen 21 bis 40 (und so weiter ohne Ende),
// mit exponentiell wachsender Stärke und Beute. Der Ring ergibt sich aus den Siegen (Schlüssel „r1:id“), es gibt dafür kein eigenes Feld.
export { RING_SIZE, wildEff, RING_Q, wildRingMult, wildRingOf }
/** Schlüssel in `wildWins`: im Grundring die nackte ID (wie bisher), danach „r1:id“. */
export const wildKey = (id: string, ring: number) => (ring > 0 ? `r${ring}:${id}` : id)
const parseKey = (key: string): { id: string; ring: number } => { const m = /^r(\d+):(.+)$/.exec(key); return m ? { id: m[2], ring: Number(m[1]) } : { id: key, ring: 0 } }
/** Höchste Stufe, über die der Spieler schon gesiegt hat (0 = noch keine), ringübergreifend. */
export function wildMaxOf(wins: Record<string, number> | null | undefined): number {
  let m = 0
  for (const [key, n] of Object.entries(wins ?? {})) {
    if (!(n > 0)) continue
    const { id, ring } = parseKey(key), base = LEVEL_OF.get(id)
    if (base != null) m = Math.max(m, wildEff(base, ring))
  }
  return m
}
/** Nächste vorhandene Stufe über `level`. Es gibt immer eine (der nächste Ring beginnt oben an). */
export function wildAbove(level: number): number {
  const r = wildRingOf(level)
  for (const l of WILD_LEVELS) if (wildEff(l, r) > level) return wildEff(l, r)
  return wildEff(WILD_LEVELS[0] ?? 1, r + 1)
}
/** Vorherige vorhandene Stufe unter `level` (oder 0). */
export function wildBelow(level: number): number {
  const lr = Math.floor((Math.max(1, level) - 1) / RING_SIZE), base = level - RING_SIZE * lr
  const prev = [...WILD_LEVELS].reverse().find((l) => l < base)
  if (prev != null) return wildEff(prev, lr)
  return lr > 0 ? wildEff(WILD_TOP_LEVEL, lr - 1) : 0
}
/** Angreifbar: alles bis zur nächsten vorhandenen Stufe über dem Höchststand. */
export function wildUnlocked(level: number, max: number): boolean {
  return level <= max || level <= wildAbove(max)
}
/** Sichtbar: angreifbar, plus die übernächste Stufe als gedimmtes Ziel. */
export function wildVisible(level: number, max: number): boolean {
  if (wildUnlocked(level, max)) return true
  return level <= wildAbove(wildAbove(max))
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
/** Stufe, die als Nächstes freigeschaltet wird. */
export const wildNextLevel = (max: number) => wildAbove(max)
