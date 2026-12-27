// Felder zum Einsammeln: Trümmerfelder nach Kämpfen (wie in OGame) und durchziehende Kometen.
// Flotten mit Laderaum fliegen hin (Mission „harvest“) und bringen so viel heim, wie sie tragen können.
import { HOUR, type Vec } from './world'
import { UNITS, SHIP_KEYS, emptyShips, fleetCargo, type Ships, type ShipKey } from './units'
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
/** Kometen, die ab diesem Zeitpunkt starten, nehmen die große Bahn (laufende Kometen vom Update-Tag behalten ihre alte, damit nichts springt). */
export const COMET_WIDE_FROM = Date.UTC(2026, 11, 30)
/** Seitlicher Abstand der Kometenbahn zur Sonne, reihum: nah (Innenreich), weit (Außenreich) und dazwischen. */
export const COMET_SIDES = [260, 900, -500, 1200]
const COMET_NAMES = ['Ilvar', 'Serrin', 'Kaduun', 'Moraeth', 'Tyss', 'Orrun']
/** Aktiver Komet zur Zeit t (oder null). Seine Bahn ist eine langsame Gerade durchs System. */
export function cometAt(t: number) {
  const n = Math.floor((t - COMET_EPOCH) / COMET_EVERY)
  const start = COMET_EPOCH + n * COMET_EVERY
  if (t < start || t >= start + COMET_STAY) return null
  const a = (n * 2.39996) % (Math.PI * 2)
  // Ab COMET_WIDE_FROM ziehen Kometen durchs ganze System (bis in den Außenrand) und streifen je nach Nummer verschieden weit an der Sonne vorbei.
  const wide = start >= COMET_WIDE_FROM
  const side = wide ? COMET_SIDES[((n % COMET_SIDES.length) + COMET_SIDES.length) % COMET_SIDES.length] : 260
  return { id: `komet-${n}`, name: `Komet ${COMET_NAMES[((n % COMET_NAMES.length) + COMET_NAMES.length) % COMET_NAMES.length]}`, start, until: start + COMET_STAY, angle: a, side, half: wide ? 1700 : 1100 }
}
export const nextCometAt = (t: number) => { const n = Math.floor((t - COMET_EPOCH) / COMET_EVERY) + 1; return COMET_EPOCH + n * COMET_EVERY }
/** Position des Kometen: eine gerade Bahn von Rand zu Rand (früher ±1100, jetzt ±1700 Einheiten), seitlich um `side` versetzt (früher immer 260). */
export function cometPos(c: { start: number; until: number; angle: number; side?: number; half?: number }, t: number): Vec {
  const k = Math.min(1, Math.max(0, (t - c.start) / (c.until - c.start)))
  const along = (k - 0.5) * 2 * (c.half ?? 1100), side = c.side ?? 260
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
export interface CargoFit { pick: Ships; cargo: number; need: number; /** Reicht die gewählte Fracht für alles? */ complete: boolean; /** Anteil des Feldes, den die Fracht schafft (0 bis 1). */ share: number; /** Welche Schiffsarten über Frachtlarven und Tragwale hinaus mitfahren. */ extra: ShipKey[] }
/**
 * Passende Flotte zum Einsammeln: erst Frachtlarven (wenn sie allein reichen), sonst Frachtlarven und Tragwale so knapp wie möglich,
 * danach weitere Schiffe mit dem besten Laderaum je Kosten, bis alles passt. Reicht die ganze Flotte nicht, fährt alles mit (`complete` ist dann false).
 * `avail` sind die Schiffe daheim (ohne Späher), `mult` die Laderaum-Boni.
 */
export function fitCargo(need: number, avail: Partial<Ships>, mult = 1): CargoFit {
  const pick = emptyShips()
  const per = (k: ShipKey) => (UNITS[k].cargo ?? 0) * mult
  const have = (k: ShipKey) => Math.max(0, Math.floor(avail[k] ?? 0))
  const extra: ShipKey[] = []
  const done = (): CargoFit => { const cargo = fleetCargo(pick, mult); return { pick, cargo, need, complete: cargo >= need, share: need > 0 ? Math.min(1, cargo / need) : 1, extra } }
  if (!(need > 0)) return done()
  const pf = per('frachter'), pt = per('tragwal'), af = have('frachter'), at = have('tragwal')
  // 1. Frachtlarven allein
  if (pf > 0 && af * pf >= need) { pick.frachter = Math.ceil(need / pf); return done() }
  // 2. Frachtlarven und Tragwale so knapp wie möglich
  let best: { t: number; f: number; over: number } | null = null
  if (pt > 0) for (let t = 1; t <= Math.min(at, 5000); t++) {
    const f = pf > 0 ? Math.max(0, Math.ceil((need - t * pt) / pf)) : 0
    if (f > af || t * pt + f * pf < need) continue
    const over = t * pt + f * pf - need
    if (!best || over < best.over || (over === best.over && t + f < best.t + best.f)) best = { t, f, over }
  }
  if (best) { pick.tragwal = best.t; pick.frachter = best.f; return done() }
  pick.frachter = af; pick.tragwal = at
  let rest = need - (af * pf + at * pt)
  // 3. Weitere Schiffe: viel Laderaum für wenig Geld zuerst
  const value = (k: ShipKey) => { const c = UNITS[k].cost; return c.erz + c.kristall + c.plasma }
  const others = (SHIP_KEYS.filter((k) => k !== 'frachter' && k !== 'tragwal' && k !== 'spaeher' && per(k) > 0 && have(k) > 0) as ShipKey[]).sort((a, b) => per(b) / value(b) - per(a) / value(a))
  for (const k of others) {
    if (rest <= 0) break
    const n = Math.min(have(k), Math.ceil(rest / per(k)))
    if (n > 0) { pick[k] = n; rest -= n * per(k); extra.push(k) }
  }
  return done()
}
export function harvest(field: Resources, cargo: number): Resources {
  const total = fieldValue(field)
  if (total <= 0 || cargo <= 0) return { erz: 0, kristall: 0, plasma: 0 }
  const f = Math.min(1, cargo / total)
  return { erz: Math.floor(field.erz * f), kristall: Math.floor(field.kristall * f), plasma: Math.floor(field.plasma * f) }
}
