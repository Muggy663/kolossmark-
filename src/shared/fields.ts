// Felder zum Einsammeln: Trümmerfelder nach Kämpfen (wie in OGame) und durchziehende Kometen.
// Flotten mit Laderaum fliegen hin (Mission „harvest“) und bringen so viel heim, wie sie tragen können.
import { HOUR, type Vec } from './world'
import { UNITS, SHIP_KEYS, type Ships } from './units'
import type { Resources } from './economy'

export type FieldKind = 'debris' | 'comet'
export interface FieldDoc {
  kind: FieldKind
  name: string
  pos: Vec
  res: Resources
  splitter?: number
  createdAt: number
  until: number
}
/** Anteil der zerstörten Schiffe, der als Trümmer liegen bleibt. */
export const DEBRIS_SHARE = 0.3
/** So lange treiben Trümmer, bevor sie verglühen. */
export const DEBRIS_MS = 48 * HOUR
/** Kleinere Trümmerfelder lohnen nicht. */
export const DEBRIS_MIN = 1500
/** Trümmer aus zerstörten Schiffen (Türme hinterlassen nichts). */
export function debrisOf(before: Partial<Ships>, after: Partial<Ships>): Resources {
  const r = { erz: 0, kristall: 0, plasma: 0 }
  for (const k of SHIP_KEYS) {
    const lost = Math.max(0, (before[k] ?? 0) - (after[k] ?? 0))
    if (!lost) continue
    const c = UNITS[k].cost
    r.erz += c.erz * lost * DEBRIS_SHARE; r.kristall += c.kristall * lost * DEBRIS_SHARE; r.plasma += c.plasma * lost * DEBRIS_SHARE
  }
  return { erz: Math.floor(r.erz), kristall: Math.floor(r.kristall), plasma: Math.floor(r.plasma) }
}
export const fieldValue = (r: Resources) => r.erz + r.kristall + r.plasma

// ── Kometen: alle 6 Tage zieht einer 2 Tage lang quer durchs System ──
const COMET_EVERY = 6 * 24 * HOUR
const COMET_STAY = 48 * HOUR
const COMET_EPOCH = Date.UTC(2026, 0, 1, 18)
export const COMET_POOL = { res: { erz: 20000, kristall: 160000, plasma: 40000 }, splitter: 40 }
const COMET_NAMES = ['Ilvar', 'Serrin', 'Kaduun', 'Moraeth', 'Tyss', 'Orrun']
/** Aktiver Komet zur Zeit t (oder null). Seine Bahn ist eine langsame Gerade durchs System. */
export function cometAt(t: number) {
  const n = Math.floor((t - COMET_EPOCH) / COMET_EVERY)
  const start = COMET_EPOCH + n * COMET_EVERY
  if (t < start || t >= start + COMET_STAY) return null
  const a = (n * 2.39996) % (Math.PI * 2)
  return { id: `komet-${n}`, name: `Komet ${COMET_NAMES[((n % COMET_NAMES.length) + COMET_NAMES.length) % COMET_NAMES.length]}`, start, until: start + COMET_STAY, angle: a }
}
export const nextCometAt = (t: number) => { const n = Math.floor((t - COMET_EPOCH) / COMET_EVERY) + 1; return COMET_EPOCH + n * COMET_EVERY }
/** Position des Kometen: von außen (r = 1100) durch die Nähe der Sonne (r = 260) wieder hinaus. */
export function cometPos(c: { start: number; until: number; angle: number }, t: number): Vec {
  const k = Math.min(1, Math.max(0, (t - c.start) / (c.until - c.start)))
  const along = (k - 0.5) * 2200, side = 260
  const ca = Math.cos(c.angle), sa = Math.sin(c.angle)
  return { x: ca * along - sa * side, y: sa * along + ca * side }
}
/** Flugplan zu einem (langsam wandernden) Punkt: Ankunftszeit iterativ bestimmen. */
export function planToField(from: Vec, now: number, speed: number, posAt: (t: number) => Vec): { arriveAt: number; point: Vec } | null {
  if (!(speed > 0)) return null
  let t = now
  for (let i = 0; i < 6; i++) {
    const p = posAt(t)
    t = now + (Math.hypot(p.x - from.x, p.y - from.y) / speed) * HOUR
  }
  return { arriveAt: Math.round(t), point: posAt(t) }
}
/** Einsammeln: höchstens `cargo`, anteilig über die Rohstoffe. */
export function harvest(field: Resources, cargo: number): Resources {
  const total = fieldValue(field)
  if (total <= 0 || cargo <= 0) return { erz: 0, kristall: 0, plasma: 0 }
  const f = Math.min(1, cargo / total)
  return { erz: Math.floor(field.erz * f), kristall: Math.floor(field.kristall * f), plasma: Math.floor(field.plasma * f) }
}
