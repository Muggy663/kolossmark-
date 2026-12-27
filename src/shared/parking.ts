// Flotten im freien All parken: ein Punkt auf der Karte, die Flotte wartet dort bis zum Rückruf (höchstens 24 Stunden).
import type { Vec } from './world'

export const PARK_PREFIX = 'pt:'
export const PARK_MAX_MS = 24 * 3_600_000
/** Weiter als so viele Einheiten von der Sonne entfernt kann man nicht parken. */
export const PARK_RADIUS = 2200   // Außenrand des Systems (2000) plus Platz zum Warten

export const parkId = (p: Vec) => `${PARK_PREFIX}${Math.round(p.x)},${Math.round(p.y)}`

/** Parkpunkt aus der Ziel-ID lesen, `null` bei fremden oder ungültigen IDs. */
export function parseParkId(id: string): Vec | null {
  if (!id.startsWith(PARK_PREFIX)) return null
  const m = /^pt:(-?\d{1,5}),(-?\d{1,5})$/.exec(id)
  if (!m) return null
  const p = { x: +m[1], y: +m[2] }
  return Math.hypot(p.x, p.y) <= PARK_RADIUS ? p : null
}
