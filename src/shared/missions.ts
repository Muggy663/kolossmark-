// Flottenmissionen: wilde Kolosse, Flugzeiten, Neulingsschutz.
import { colossusPos, intercept, rng, HOUR, GATE_SERAPH, type Colossus, type Vec } from './world'
import { hashSeed, type Army } from './combat'
import { fleetSpeed, type Ships } from './units'
import type { Resources } from './economy'
import { wildLevel } from './colonies'

/** Neue Spieler sind so lange vor Angriffen geschützt (endet früher, wenn sie selbst Spieler angreifen). */
export const PROTECTION_MS = 3 * 24 * HOUR
/** Maximale Flugzeit bis zum Ziel. */
export const MAX_FLIGHT_H = 48
/** Herdenverteidigung: so lange bleibt eine Verstärkung beim Verbündeten (Stunden). */
export const DEFEND_HOURS = [2, 8, 24]

/** Verteidigung eines wilden Kolosses. Hängt nur von seiner ID ab. */
export function wildDefense(c: Colossus): Army {
  const r = rng(hashSeed(c.id))
  const L = wildLevel(c)                                 // 1..10: ab Stufe 4 kommen Plasma, Nesseln und Membranen dazu
  const v = c.id.startsWith('v-') ? 2 : 1
  const n = (x: number) => Math.round(x * v)
  return {
    stachel: n(4 + Math.floor(r() * 6) + (L - 1) * 9),
    ...(L >= 3 ? { membran: n((L - 2) * 1.5) } : {}),
    ...(L >= 4 ? { plasmawerfer: n((L - 3) * 2 + Math.floor(r() * 3)) } : {}),
    ...(L >= 5 ? { nessel: n((L - 4) * 3) } : {}),
    ...(L >= 7 ? { sporenkanone: n((L - 6) * 2) } : {}),
  }
}

/** Rohstoffe, die ein wilder Koloss seit dem letzten Raub angesammelt hat. */
export function wildResources(c: Colossus, lastRaidAt: number, now: number): Resources {
  const L = wildLevel(c)
  const v = c.id.startsWith('v-') ? 2.5 : 1
  const max = 3500 * Math.pow(1.45, L - 1) * v            // Stufe 1: 3.500 Erz, Stufe 10: rund 99.000
  const perH = max / 5                                     // nach einem Raub füllt er sich in rund 5 Stunden wieder
  const amount = Math.min(max, ((now - lastRaidAt) / HOUR) * perH)
  return { erz: amount, kristall: amount * 0.6, plasma: amount * 0.25 }
}

export interface FlightPlan { arriveAt: number; point: Vec; speed: number }

/** Plant den Flug vom eigenen Koloss zum Abfangpunkt des Ziels. */
export function planFlight(from: Colossus, target: Colossus, ships: Partial<Ships>, now: number, speedFactor = 1): FlightPlan | null {
  const speed = fleetSpeed(ships) * speedFactor
  if (!speed) return null
  const hit = intercept(colossusPos(from, now), now, speed, target, MAX_FLIGHT_H)
  return hit ? { arriveAt: hit.time, point: hit.point, speed } : null
}

/** Position einer Flotte zur Zeit t (Hinflug und Rückflug geradlinig). */
export function fleetPos(
  f: { launchAt: number; arriveAt: number; returnAt: number | null; point: Vec; status: string; from?: Vec | null; system?: string; gateAt?: number; returnGateAt?: number },
  home: Colossus | null, t: number,
): { pos: Vec; from: Vec; to: Vec; hidden?: boolean } {
  if (f.system === 'vorrh' && home) {
    const lerp2 = (a: Vec, b: Vec, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })
    if (f.status === 'outbound' && f.gateAt && t < f.gateAt) {
      const from = f.from ?? colossusPos(home, f.launchAt)
      return { pos: lerp2(from, GATE_SERAPH, Math.max(0, (t - f.launchAt) / Math.max(1, f.gateAt - f.launchAt))), from, to: GATE_SERAPH }
    }
    if (f.status === 'returning' && f.returnGateAt && f.returnAt && t >= f.returnGateAt) {
      const to = colossusPos(home, f.returnAt)
      return { pos: lerp2(GATE_SERAPH, to, Math.min(1, (t - f.returnGateAt) / Math.max(1, f.returnAt - f.returnGateAt))), from: GATE_SERAPH, to }
    }
    return { pos: GATE_SERAPH, from: GATE_SERAPH, to: GATE_SERAPH, hidden: true }
  }
  if (!home) {
    const from = f.from ?? { x: 0, y: 0 }
    const k = Math.min(1, Math.max(0, (t - f.launchAt) / (f.arriveAt - f.launchAt)))
    return { pos: { x: from.x + (f.point.x - from.x) * k, y: from.y + (f.point.y - from.y) * k }, from, to: f.point }
  }
  const lerp = (a: Vec, b: Vec, k: number) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k })
  const clamp = (k: number) => Math.min(1, Math.max(0, k))
  if (f.status === 'returning' && f.returnAt) {
    const to = colossusPos(home, f.returnAt)
    return { pos: lerp(f.point, to, clamp((t - f.arriveAt) / (f.returnAt - f.arriveAt))), from: f.point, to }
  }
  // Start an einer Kolonie: fester Startpunkt, sonst der eigene Koloss beim Start
  const from = f.from ?? colossusPos(home, f.launchAt)
  return { pos: lerp(from, f.point, clamp((t - f.launchAt) / (f.arriveAt - f.launchAt))), from, to: f.point }
}

/** Rückflug vom Kampfort zum (weitergezogenen) Heimatkoloss. */
export function planReturn(from: Vec, home: Colossus, speed: number, departAt: number): number {
  const hit = intercept(from, departAt, speed, home, 240)
  return hit ? hit.time : departAt + MAX_FLIGHT_H * HOUR
}
