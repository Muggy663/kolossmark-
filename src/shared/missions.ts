// Flottenmissionen: wilde Kolosse, Flugzeiten, Neulingsschutz.
import { colossusPos, intercept, rng, HOUR, GATE_SERAPH, isOuterOrbit, type Colossus, type Vec } from './world'
import { hashSeed, type Army } from './combat'
import { fleetSpeed, type Ships } from './units'
import type { Resources } from './economy'
import { wildLevel } from './colonies'
import { wildEff, RING_SIZE } from './rings'

/** Neue Spieler sind so lange vor Angriffen geschützt (endet früher, wenn sie selbst Spieler angreifen). */
export const PROTECTION_MS = 3 * 24 * HOUR
/** Maximale Flugzeit bis zum Ziel. */
export const MAX_FLIGHT_H = 48
/** Herdenverteidigung: so lange bleibt eine Verstärkung beim Verbündeten (Stunden). */
export const DEFEND_HOURS = [2, 8, 24]

/** Wachstum der Wal-Verteidigung je Stufe (Anzahl der Einheiten). Die Kampfkraft wächst etwa mit dem Quadrat.
 * Bis Stufe 9 steil, danach flacher (WILD_G_LATE), damit die Stufen 10–20 für einen voll ausgebauten Koloss erreichbar bleiben. */
export const WILD_G = 2.15
export const WILD_G_LATE = 1.6
const wildScale = (L: number) => L <= 9 ? Math.pow(WILD_G, L - 1) : Math.pow(WILD_G, 8) * Math.pow(WILD_G_LATE, L - 9)
/** Verteidigung eines wilden Kolosses. Hängt nur von seiner ID ab. Die Stufe (1–20) bestimmt Menge und Mischung. */
export function wildDefense(c: Colossus, ring = 0): Army {
  const r = rng(hashSeed(c.id))
  // Im Ring ab 1 bleibt die Mischung wie auf der obersten Stufe, die Wucht kommt über wildRingMult in den Kampfwerten
  const L = Math.min(wildEff(wildLevel(c), ring), RING_SIZE)
  const g = (from: number) => wildScale(L) / wildScale(from)
  const n = (x: number) => Math.max(1, Math.round(x))
  return {
    stachel: n((4 + Math.floor(r() * 6)) * g(1)),
    ...(L >= 3 ? { membran: n(1.2 * g(3)) } : {}),
    ...(L >= 4 ? { plasmawerfer: n((2 + Math.floor(r() * 2)) * g(4)) } : {}),
    ...(L >= 5 ? { nessel: n(3 * g(5)) } : {}),
    ...(L >= 7 ? { sporenkanone: n(1.5 * g(7)) } : {}),
  }
}

/** Beute-Faktor je Stufe (Rohstoffe wachsen mit der Schwierigkeit). */
export const WILD_LOOT_G = 1.55
export const WILD_LOOT_G_LATE = 1.3
const lootScale = (L: number) => L <= 9 ? Math.pow(WILD_LOOT_G, L - 1) : Math.pow(WILD_LOOT_G, 8) * Math.pow(WILD_LOOT_G_LATE, L - 9)
/** Fernbonus: Wale im Außenreich tragen mehr Beute (der Weg ist weiter). Die Verteidigung bleibt gleich. */
export const OUTER_LOOT = 1.25
/** Rohstoffe, die ein wilder Koloss seit dem letzten Raub angesammelt hat (Tank füllt sich in 24 h). */
export function wildResources(c: Colossus, lastRaidAt: number, now: number, ring = 0): Resources {
  const L = wildEff(wildLevel(c), ring)
  const max = 3500 * lootScale(L) * (isOuterOrbit(c) ? OUTER_LOOT : 1)   // Stufe 1: 3.500 Erz, Stufe 9: rund 118.000, Stufe 20: rund 2 Mio. Im Außenreich +25 %
  const perH = max / 24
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

/** Erster Raubzug: Wer noch keinen wilden Wal besiegt hat, fliegt höchstens so lange hin (und gleich schnell zurück).
 * Vorher dauerte der erste Flug oft 40 Minuten und mehr, das hat Neulinge mitten in der Einweisung verloren. */
export const FIRST_RAID_MAX_MS = 2 * 60_000
export const isFirstRaid = (wildMax: number, targetIsWild: boolean, mission: string) => targetIsWild && mission === 'attack' && wildMax <= 0
/** Während der Einweisung fliegen auch weitere Raubzüge so schnell, aber nur gegen Wale bis zu dieser Stufe (kleine Beute, nichts auszunutzen). */
export const TUTORIAL_RAID_MAX_LEVEL = 2
/** Schneller Flug: erster Raubzug überhaupt oder ein Raubzug auf einen kleinen Wal, solange die Einweisung läuft (Schritt „3 Raubzüge“). */
export const isFastStartRaid = (o: { wildMax: number; targetIsWild: boolean; mission: string; tutorialDone: boolean; level: number }) =>
  isFirstRaid(o.wildMax, o.targetIsWild, o.mission) || (o.targetIsWild && o.mission === 'attack' && !o.tutorialDone && o.level <= TUTORIAL_RAID_MAX_LEVEL)
/** Wie planFlight, beim ersten Raubzug aber so beschleunigt, dass die Flotte nach höchstens FIRST_RAID_MAX_MS ankommt. */
export function planFirstRaid(from: Colossus, target: Colossus, ships: Partial<Ships>, now: number, speedFactor = 1): FlightPlan | null {
  let f = speedFactor
  let plan = planFlight(from, target, ships, now, f)
  // Das Ziel bewegt sich weiter, daher in wenigen Schritten nachschärfen
  for (let i = 0; i < 4 && plan && plan.arriveAt - now > FIRST_RAID_MAX_MS; i++) {
    f *= ((plan.arriveAt - now) / FIRST_RAID_MAX_MS) * 1.05
    plan = planFlight(from, target, ships, now, f)
  }
  return plan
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
