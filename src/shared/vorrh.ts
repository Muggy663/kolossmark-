// Vorrh-12: das System hinter dem Sprungtor. Die Kolosse der Spieler bleiben in Seraph-7 (Herde, Resonanz,
// Nachbarn bleiben erhalten) – nur Flotten springen hinüber. Dort ziehen größere, reichere wilde Kolosse.
import { colossusPos, dist, intercept, rng, HOUR, GATE_SERAPH, GATE_VORRH, JUMP_MS, type Belt, type Colossus, type Planet, type Vec } from './world'
export { GATE_SERAPH, GATE_VORRH, JUMP_MS }
import { fleetSpeed, type Ships } from './units'
import { MAX_FLIGHT_H, planReturn, type FlightPlan } from './missions'

export const VORRH_ID = 'vorrh12'
export const VORRH_NAME = 'Vorrh-12'
const VORRH_SEED = 4242
/** Ohne Warpkern dieser Stufe zerreißt der Sprung die Schiffe. */
export const GATE_WARPKERN = 3
/** Vorrh-Kolosse sind wehrhafter und tragen mehr Beute. */
export const VORRH_DEFENSE = 2
export const VORRH_LOOT = 2.5

export const isVorrhId = (id: string) => id.startsWith('v-')

const TAU = Math.PI * 2
function generateVorrh() {
  const r = rng(VORRH_SEED)
  const planetNames = ['Ysk', 'Morrow', 'Calyx']
  const planetColors = ['#7fd6c8', '#d9a3ff', '#ffb070']
  const planets: Planet[] = planetNames.map((name, i) => ({
    id: `vp${i}`, name, orbitRadius: 220 + i * 260 + r() * 40, periodH: 24 * (3 + i * 2), phase: r() * TAU, size: 9 + r() * 8, color: planetColors[i],
  }))
  const belts: Belt[] = [
    { id: 'vb0', name: 'Glutgürtel Ashar', inner: 380, outer: 430, resource: 'plasma' },
    { id: 'vb1', name: 'Splitterfeld Nyx', inner: 640, outer: 700, resource: 'kristall' },
  ]
  const syll = ['Vor', 'Ky', 'Ash', 'Nyr', 'Zel', 'Oro', 'Thu', 'Qa']
  const colossi: Colossus[] = Array.from({ length: 12 }, (_, i) => ({
    id: `v-wild${i}`,
    name: syll[Math.floor(r() * syll.length)] + syll[Math.floor(r() * syll.length)].toLowerCase() + 'rax',
    owner: '',
    baseRadius: 250 + r() * 650,
    wobble: 50 + r() * 120,
    wobblePeriodH: 8 + r() * 18,
    periodH: (r() < 0.6 ? 1 : -1) * (60 + r() * 140),
    phase: r() * TAU,
    size: 18 + r() * 10,
    hue: 160 + Math.floor(r() * 120),
  }))
  return { planets, belts, colossi }
}
export const VORRH = generateVorrh()
export const VORRH_COLOSSI = VORRH.colossi

export interface GatePlan extends FlightPlan { gateAt: number; exitAt: number }
/** Flug durchs Sprungtor: zum Tor in Seraph-7, Sprung, dann Abfangkurs in Vorrh-12. */
export function planGateFlight(from: Colossus, target: Colossus, ships: Partial<Ships>, now: number, speedFactor = 1): GatePlan | null {
  const speed = fleetSpeed(ships) * speedFactor
  if (!speed) return null
  const gateAt = now + Math.round((dist(colossusPos(from, now), GATE_SERAPH) / speed) * HOUR)
  const exitAt = gateAt + JUMP_MS
  const hit = intercept(GATE_VORRH, exitAt, speed, target, MAX_FLIGHT_H)
  if (!hit || hit.time - now > MAX_FLIGHT_H * HOUR) return null
  return { arriveAt: hit.time, point: hit.point, speed, gateAt, exitAt }
}
/** Rückflug aus Vorrh-12: zum Tor, Sprung, dann heim zum weitergezogenen Koloss. */
export function planGateReturn(from: Vec, home: Colossus, speed: number, departAt: number) {
  const atGate = departAt + Math.round((dist(from, GATE_VORRH) / Math.max(1, speed)) * HOUR)
  const returnGateAt = atGate + JUMP_MS
  return { returnGateAt, returnAt: planReturn(GATE_SERAPH, home, speed, returnGateAt) }
}
export interface GateFleet {
  launchAt: number; arriveAt: number; returnAt: number | null; point: Vec; status: string; from?: Vec | null
  system?: string; gateAt?: number; exitAt?: number; returnGateAt?: number
}
/** Position einer Flotte in Vorrh-12 (null = gerade nicht dort). */
export function vorrhFleetPos(f: GateFleet, t: number): { pos: Vec; from: Vec; to: Vec } | null {
  const lerp = (a: Vec, b: Vec, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })
  const clamp = (k: number) => Math.min(1, Math.max(0, k))
  if (f.status === 'outbound') {
    const start = f.exitAt ?? f.launchAt
    if (t < start) return null
    const from = f.exitAt ? GATE_VORRH : (f.from ?? GATE_VORRH)
    return { pos: lerp(from, f.point, clamp((t - start) / Math.max(1, f.arriveAt - start))), from, to: f.point }
  }
  if (f.status === 'returning' && f.returnGateAt) {
    const end = f.returnGateAt - JUMP_MS
    if (t > end) return null
    return { pos: lerp(f.point, GATE_VORRH, clamp((t - f.arriveAt) / Math.max(1, end - f.arriveAt))), from: f.point, to: GATE_VORRH }
  }
  return null
}
