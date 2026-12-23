// Jahreswechsel im Sternenwinter: Feuerwerk über der Sternenkarte und ein Neujahrsgeschenk ab 1. Januar, 0 Uhr deutscher Zeit.
import { WINTER_YEAR } from './winter'

/** Erstes Jahr nach dem laufenden Winter (Geschenk und Feuerwerk). */
export const NEWYEAR = WINTER_YEAR + 1
/** 1. Januar 0 Uhr deutscher Zeit (UTC + 1 h) = 31.12. 23 Uhr UTC. */
export const newYearStart = (year: number) => Date.UTC(year - 1, 11, 31, 23)
const H = 3_600_000

/** Stärke des Feuerwerks zum Zeitpunkt t (0 = keins, 1 = volles Feuerwerk).
 *  Ab 31.12. 20 Uhr vereinzelte Raketen, ab 23:45 mehr, in den ersten zwei Stunden des Jahres volles Feuerwerk, danach bis Mitternacht vereinzelt. */
export function fireworksAt(t: number, year = NEWYEAR): number {
  const s = newYearStart(year), d = t - s
  if (d < -4 * H || d >= 24 * H) return 0
  if (d < -0.25 * H) return 0.12
  if (d < 0) return 0.35
  if (d < 2 * H) return 1
  return 0.1
}
