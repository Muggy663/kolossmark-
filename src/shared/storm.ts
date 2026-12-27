// Leerensturm: Ein Sturmkeil fegt regelmäßig durch das System.
// Wer drin ist, verliert Erz/Kristall-Produktion, erntet aber Plasma.
// Herdenmitglieder in der Nähe schirmen sich gegenseitig ab.
import { rng, HOUR, SYSTEM_RADIUS, type Vec } from './world'

export const STORM_PERIOD = 6 * HOUR       // alle 6 Stunden ein Sturm
export const STORM_DURATION = 1.5 * HOUR   // er tobt 90 Minuten
export const STORM_WIDTH = (55 * Math.PI) / 180
export const STORM_SWEEP = Math.PI * 0.9   // so weit dreht sich der Keil während des Sturms
export const STORM_INNER = 160
export const STORM_OUTER = SYSTEM_RADIUS   // der Keil fegt durch das ganze System (früher bis 1000)
export const STORM_MALUS = 0.6             // −60 % Erz und Kristall
export const STORM_PLASMA = 2.5            // ×2,5 Plasma (Sturmernte)
export const STORM_SHELTER_PER_ALLY = 0.25 // jeder nahe Verbündete fängt 25 % des Malus ab

export interface StormState {
  active: boolean
  startsAt: number
  endsAt: number
  angle: number          // Mittelachse des Keils (rad)
  progress: number       // 0..1 innerhalb des Sturms
}

/** Sturm im Zeitfenster von t (deterministisch). */
export function stormAt(t: number): StormState {
  const slot = Math.floor(t / STORM_PERIOD)
  const r = rng(slot * 7919 + 13)
  const startsAt = slot * STORM_PERIOD + Math.floor(r() * (STORM_PERIOD - STORM_DURATION))
  const endsAt = startsAt + STORM_DURATION
  const a0 = r() * Math.PI * 2
  const dir = r() < 0.5 ? 1 : -1
  const progress = Math.min(1, Math.max(0, (t - startsAt) / STORM_DURATION))
  return { active: t >= startsAt && t < endsAt, startsAt, endsAt, angle: a0 + dir * STORM_SWEEP * progress, progress }
}

/** Nächster Sturm ab t (aktueller, falls er noch nicht vorbei ist). */
export function nextStorm(t: number): StormState {
  const s = stormAt(t)
  if (t < s.endsAt) return s
  return stormAt((Math.floor(t / STORM_PERIOD) + 1) * STORM_PERIOD)
}

function angleDiff(a: number, b: number) {
  const d = ((a - b) % (Math.PI * 2) + Math.PI * 3) % (Math.PI * 2) - Math.PI
  return Math.abs(d)
}

export function inStorm(p: Vec, t: number): boolean {
  const s = stormAt(t)
  if (!s.active) return false
  const r = Math.hypot(p.x, p.y)
  if (r < STORM_INNER || r > STORM_OUTER) return false
  return angleDiff(Math.atan2(p.y, p.x), s.angle) <= STORM_WIDTH / 2
}

/** Produktionsfaktoren im Sturm. `resist` aus Sturmhaut, `allies` = Verbündete in Resonanzreichweite. */
export function stormFactors(resist: number, allies: number) {
  const shelter = Math.min(1, allies * STORM_SHELTER_PER_ALLY)
  const malus = STORM_MALUS * (1 - resist) * (1 - shelter)
  return { erz: 1 - malus, kristall: 1 - malus, plasma: STORM_PLASMA }
}
