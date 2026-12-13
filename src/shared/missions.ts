// Flottenmissionen: wilde Kolosse, Flugzeiten, Neulingsschutz.
import { colossusPos, intercept, rng, HOUR, GATE_SERAPH, type Colossus, type Vec } from './world'
import { hashSeed, type Army } from './combat'
import { fleetSpeed, type Ships } from './units'
import type { Resources } from './economy'

/** Neue Spieler sind so lange vor Angriffen geschützt (endet früher, wenn sie selbst Spieler angreifen). */
export const PROTECTION_MS = 3 * 24 * HOUR
/** Maximale Flugzeit bis zum Ziel. */
export const MAX_FLIGHT_H = 48
/** Herdenverteidigung: so lange bleibt eine Verstärkung beim Verbündeten (Stunden). */
export const DEFEND_HOURS = [2, 8, 24]

/** Verteidigung eines wilden Kolosses. Hängt nur von seiner ID ab. */
export function wildDefense(c: Colossus): Army {
  const r = rng(hashSeed(c.id))
  const tier = Math.floor((c.size - 10) / 2.5)          // 0..3 (Vorrh-12: bis 7), größere Kolosse sind stärker
  const v = c.id.startsWith('v-') ? 2 : 1
  return {
    stachel: (4 + Math.floor(r() * 6) + tier * 8) * v,
    ...(tier >= 2 ? { membran: (tier - 1) * v } : {}),
    ...(tier >= 3 ? { plasmawerfer: (2 + Math.floor(r() * 3)) * v } : {}),
    ...(v > 1 ? { nessel: tier * 4, sporenkanone: Math.max(0, tier - 4) } : {}),
  }
}

/** Rohstoffe, die ein wilder Koloss seit dem letzten Raub angesammelt hat. */
export function wildResources(c: Colossus, lastRaidAt: number, now: number): Resources {
  const tier = Math.max(0, Math.floor((c.size - 10) / 2.5))
  const v = c.id.startsWith('v-') ? 2.5 : 1
  const max = (3000 + tier * 4000) * v
  const perH = (600 + tier * 500) * v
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
