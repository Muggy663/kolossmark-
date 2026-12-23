// Sternenwinter: Jahreswechsel-Ereignis vom 24.12. bis 6.1. (deutsche Zeit).
// In dieser Zeit regnen Sternschnuppen über Seraph-7. Wer wilde Wale besiegt, Felder einsammelt oder Piraten abwehrt,
// fängt Winterlichter. Drei Wintermissionen belohnen 5, 15 und 30 Lichter, die letzte mit dem Ehrentitel „Lichterwal“.
// Die Zählung gilt je Winter (Statistik-Schlüssel mit Jahreszahl).

/** Winter, für den die Missionen gelten (Beginn im Dezember dieses Jahres). Für den nächsten Winter anheben. */
export const WINTER_YEAR = 2026
export const WINTER_STAT = `winter${WINTER_YEAR}` as const
export const WINTER_GOALS = [5, 15, 30] as const
/** So viele Lichter gibt es je Tat. */
export const WINTER_GAIN = { raid: 1, harvest: 1, pirates: 2 } as const

/** Deutsche Zeit im Winter = UTC + 1 h: 24.12. 00:00 Uhr = 23.12. 23:00 UTC. */
export function winterWindow(year: number) {
  return { startsAt: Date.UTC(year, 11, 23, 23), endsAt: Date.UTC(year + 1, 0, 6, 23) }
}
export interface WinterState { active: boolean; year: number; startsAt: number; endsAt: number }
/** Laufender Sternenwinter zum Zeitpunkt t (oder der nächste, active = false). */
export function winterAt(t: number): WinterState {
  const y = new Date(t).getUTCFullYear()
  for (const year of [y - 1, y]) {
    const w = winterWindow(year)
    if (t >= w.startsAt && t < w.endsAt) return { active: true, year, ...w }
  }
  const year = t < winterWindow(y).startsAt ? y : y + 1
  return { active: false, year, ...winterWindow(year) }
}
/** Lichterstadt: Wie viele von n Bauplätzen (vom Kolossherz nach außen) bei so vielen Lichtern leuchten.
 *  Das erste Licht entzündet sofort den Herzplatz, beim letzten Ziel (30) leuchtet die ganze Stadt. */
export function winterLitPlots(lights: number, n: number): number {
  const l = Math.max(0, Math.floor(lights || 0))
  if (!l || n <= 0) return 0
  return Math.min(n, Math.max(1, Math.round((l / WINTER_GOALS[WINTER_GOALS.length - 1]) * n)))
}
/** Nächstes Ziel über der aktuellen Lichterzahl (null, wenn alle erreicht sind). */
export function winterNextGoal(lights: number): number | null {
  return WINTER_GOALS.find((g) => g > (lights || 0)) ?? null
}
/** Statistik-Schlüssel für Lichter, wenn zum Zeitpunkt t Winter ist (sonst null). Nur der Winter aus WINTER_YEAR zählt. */
export function winterStatAt(t: number): string | null {
  const w = winterAt(t)
  return w.active && w.year === WINTER_YEAR ? WINTER_STAT : null
}
