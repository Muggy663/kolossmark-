// Schiffe und Verteidigungsanlagen.
import { HOUR } from './world'

export type ShipKey = 'jaeger' | 'lanze' | 'frachter' | 'spaeher'
export type DefenseKey = 'stachel' | 'plasmawerfer' | 'membran'
export type UnitKey = ShipKey | DefenseKey

export interface UnitDef {
  name: string
  desc: string
  kind: 'ship' | 'defense'
  cost: { erz: number; kristall: number; plasma: number }
  attack: number
  hull: number
  shield: number
  speed?: number   // Einheiten pro Stunde (nur Schiffe)
  cargo?: number
  werft: number    // benötigte Werftstufe
}

export const UNITS: Record<UnitKey, UnitDef> = {
  jaeger: {
    name: 'Schwarmjäger', desc: 'Schnell und billig. Stark in großer Zahl.', kind: 'ship',
    cost: { erz: 300, kristall: 100, plasma: 0 }, attack: 12, hull: 40, shield: 5, speed: 320, cargo: 50, werft: 1,
  },
  frachter: {
    name: 'Frachtlarve', desc: 'Trägt Beute nach Hause. Kaum bewaffnet.', kind: 'ship',
    cost: { erz: 400, kristall: 400, plasma: 0 }, attack: 1, hull: 80, shield: 10, speed: 240, cargo: 1500, werft: 1,
  },
  lanze: {
    name: 'Lanzenkreuzer', desc: 'Schwerer Kreuzer mit Plasmalanze.', kind: 'ship',
    cost: { erz: 900, kristall: 450, plasma: 120 }, attack: 60, hull: 160, shield: 25, speed: 220, cargo: 100, werft: 2,
  },
  spaeher: {
    name: 'Späherdrohne', desc: 'Schnell und unbewaffnet. Spioniert Ziele aus. Je mehr Drohnen, desto genauer der Bericht.', kind: 'ship',
    cost: { erz: 100, kristall: 300, plasma: 0 }, attack: 0, hull: 10, shield: 0, speed: 650, cargo: 5, werft: 1,
  },
  stachel: {
    name: 'Stachelturm', desc: 'Einfacher Turm auf dem Rücken des Kolosses.', kind: 'defense',
    cost: { erz: 200, kristall: 0, plasma: 0 }, attack: 10, hull: 30, shield: 5, werft: 1,
  },
  plasmawerfer: {
    name: 'Plasmawerfer', desc: 'Schwerer Turm gegen Kreuzer.', kind: 'defense',
    cost: { erz: 600, kristall: 300, plasma: 150 }, attack: 50, hull: 100, shield: 20, werft: 3,
  },
  membran: {
    name: 'Schildmembran', desc: 'Lebende Schutzhaut. Fängt viel Schaden ab.', kind: 'defense',
    cost: { erz: 1000, kristall: 1000, plasma: 0 }, attack: 0, hull: 300, shield: 120, werft: 2,
  },
}

export const SHIP_KEYS: ShipKey[] = ['jaeger', 'frachter', 'lanze', 'spaeher']
export const DEFENSE_KEYS: DefenseKey[] = ['stachel', 'plasmawerfer', 'membran']
export const UNIT_KEYS: UnitKey[] = [...SHIP_KEYS, ...DEFENSE_KEYS]

export type Ships = Record<ShipKey, number>
export type Defense = Record<DefenseKey, number>

export const emptyShips = (): Ships => ({ jaeger: 0, frachter: 0, lanze: 0, spaeher: 0 })
export const emptyDefense = (): Defense => ({ stachel: 0, plasmawerfer: 0, membran: 0 })

export interface UnitOrder { key: UnitKey; count: number; unitMs: number; startAt: number }

export const MAX_ORDER = 500
export const MAX_ORDERS = 5

export function unitTime(key: UnitKey, werft: number, worldSpeed: number): number {
  const c = UNITS[key].cost
  const hours = (c.erz + c.kristall) / 5000 / (1 + werft) / worldSpeed
  return Math.max(3000, Math.round(hours * HOUR))
}

/** Langsamstes Schiff bestimmt das Flottentempo. */
export function fleetSpeed(ships: Partial<Ships>): number {
  let v = Infinity
  for (const k of SHIP_KEYS) if ((ships[k] ?? 0) > 0) v = Math.min(v, UNITS[k].speed!)
  return v === Infinity ? 0 : v
}

export function fleetCargo(ships: Partial<Ships>): number {
  return SHIP_KEYS.reduce((sum, k) => sum + (ships[k] ?? 0) * UNITS[k].cargo!, 0)
}

export function countUnits(u: Partial<Record<UnitKey, number>>): number {
  return Object.values(u).reduce((a, b) => a + (b ?? 0), 0)
}
