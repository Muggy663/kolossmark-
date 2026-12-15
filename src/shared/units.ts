// Schiffe und Verteidigungsanlagen.
import { HOUR } from './world'

export type ShipKey = 'jaeger' | 'lanze' | 'frachter' | 'spaeher' | 'wespe' | 'rochen' | 'tragwal' | 'leviathan'
export type DefenseKey = 'stachel' | 'plasmawerfer' | 'membran' | 'nessel' | 'sporenkanone'
export type UnitKey = ShipKey | DefenseKey
/** Klassen für Stärken und Schwächen im Kampf. */
export type UnitClass = 'leicht' | 'schwer' | 'turm'
export const CLASS_NAME: Record<UnitClass, string> = { leicht: 'leichte Schiffe', schwer: 'schwere Schiffe', turm: 'Türme' }
export interface UnitDef {
  name: string
  desc: string
  kind: 'ship' | 'defense'
  cls: UnitClass
  /** Schadensfaktor gegen Klassen (1 = normal). */
  vs?: Partial<Record<UnitClass, number>>
  /** Kurzer Rollenhinweis für die Oberfläche. */
  role: string
  cost: { erz: number; kristall: number; plasma: number }
  attack: number
  hull: number
  shield: number
  speed?: number   // Einheiten pro Stunde (nur Schiffe)
  cargo?: number
  werft: number    // benötigte Werftstufe
  /** Zusätzliche Voraussetzung (Genstufe). */
  gene?: { key: string; level: number }
}
export const UNITS: Record<UnitKey, UnitDef> = {
  jaeger: {
    name: 'Schwarmjäger', desc: 'Schnell und billig. Stark in großer Zahl.', kind: 'ship', cls: 'leicht', role: 'Allrounder für den Anfang',
    cost: { erz: 300, kristall: 100, plasma: 0 }, attack: 12, hull: 40, shield: 5, speed: 320, cargo: 50, werft: 1,
  },
  frachter: {
    name: 'Frachtlarve', desc: 'Trägt Beute nach Hause. Kaum bewaffnet.', kind: 'ship', cls: 'leicht', role: 'Beute tragen (1.500)',
    cost: { erz: 400, kristall: 400, plasma: 0 }, attack: 1, hull: 80, shield: 10, speed: 240, cargo: 1500, werft: 1,
  },
  spaeher: {
    name: 'Späherdrohne', desc: 'Schnell und unbewaffnet. Spioniert Ziele aus und vergeht nach dem Bericht. Je mehr Drohnen, desto genauer der Bericht.', kind: 'ship', cls: 'leicht', role: 'Spionage (Einweg)',
    cost: { erz: 100, kristall: 300, plasma: 0 }, attack: 0, hull: 10, shield: 0, speed: 3000, cargo: 5, werft: 1,
  },
  wespe: {
    name: 'Plasmawespe', desc: 'Wendiger Abfangjäger. Zerlegt leichte Schiffe, prallt aber an schweren Panzern ab.', kind: 'ship', cls: 'leicht', vs: { leicht: 2.2, schwer: 0.6 }, role: 'Jäger gegen leichte Schiffe',
    cost: { erz: 500, kristall: 300, plasma: 50 }, attack: 16, hull: 55, shield: 10, speed: 400, cargo: 30, werft: 2,
  },
  lanze: {
    name: 'Lanzenkreuzer', desc: 'Schwerer Kreuzer mit Plasmalanze. Durchschlägt dicke Panzer.', kind: 'ship', cls: 'schwer', vs: { schwer: 1.5 }, role: 'Kreuzer gegen schwere Ziele',
    cost: { erz: 900, kristall: 450, plasma: 120 }, attack: 60, hull: 160, shield: 25, speed: 220, cargo: 100, werft: 2,
  },
  rochen: {
    name: 'Stachelrochen', desc: 'Gepanzerter Bomber. Lässt Sporenbomben auf Türme regnen – gegen Schiffe eher schwach.', kind: 'ship', cls: 'schwer', vs: { turm: 3, leicht: 0.5 }, role: 'Bomber gegen Türme',
    cost: { erz: 1600, kristall: 900, plasma: 350 }, attack: 45, hull: 260, shield: 40, speed: 200, cargo: 200, werft: 3, gene: { key: 'klingenkiefer', level: 2 },
  },
  tragwal: {
    name: 'Tragwal', desc: 'Riesiger Lastenträger. Langsam, aber er schluckt ganze Lager.', kind: 'ship', cls: 'schwer', role: 'Beute tragen (7.000)',
    cost: { erz: 2500, kristall: 2500, plasma: 400 }, attack: 2, hull: 600, shield: 60, speed: 180, cargo: 7000, werft: 4,
  },
  leviathan: {
    name: 'Leviathan-Brecher', desc: 'Das Flaggschiff der Herde. Ein lebender Rammbock mit gewaltiger Panzerung.', kind: 'ship', cls: 'schwer', vs: { schwer: 1.5, turm: 1.5 }, role: 'Flaggschiff',
    cost: { erz: 14000, kristall: 9000, plasma: 3500 }, attack: 420, hull: 2200, shield: 260, speed: 150, cargo: 1200, werft: 6, gene: { key: 'panzerhaut', level: 4 },
  },
  stachel: {
    name: 'Stachelturm', desc: 'Einfacher Turm auf dem Rücken des Kolosses.', kind: 'defense', cls: 'turm', role: 'Günstige Grundabwehr',
    cost: { erz: 200, kristall: 0, plasma: 0 }, attack: 10, hull: 30, shield: 5, werft: 1,
  },
  nessel: {
    name: 'Nesselfeld', desc: 'Ein Wald aus Nesselfäden. Fängt leichte Schiffe in Scharen, schwere reißen sich los.', kind: 'defense', cls: 'turm', vs: { leicht: 3, schwer: 0.4 }, role: 'Abwehr gegen Jäger-Schwärme',
    cost: { erz: 350, kristall: 200, plasma: 0 }, attack: 9, hull: 60, shield: 10, werft: 2,
  },
  plasmawerfer: {
    name: 'Plasmawerfer', desc: 'Schwerer Turm gegen Kreuzer.', kind: 'defense', cls: 'turm', vs: { schwer: 1.6 }, role: 'Abwehr gegen Kreuzer',
    cost: { erz: 600, kristall: 300, plasma: 150 }, attack: 50, hull: 100, shield: 20, werft: 3,
  },
  sporenkanone: {
    name: 'Sporenkanone', desc: 'Schießt verdichtete Sporenballen. Bricht selbst Flaggschiffe auf.', kind: 'defense', cls: 'turm', vs: { schwer: 2.5, leicht: 0.5 }, role: 'Schwere Abwehr gegen große Schiffe',
    cost: { erz: 2600, kristall: 1600, plasma: 800 }, attack: 140, hull: 380, shield: 70, werft: 4, gene: { key: 'panzerhaut', level: 2 },
  },
  membran: {
    name: 'Schildmembran', desc: 'Lebende Schutzhaut über dem Rücken. Hat selbst keine Waffen, aber sie stärkt die Schilde aller anderen Verteidiger um 10 % je Membran (höchstens +50 %) und fängt mit 300 Hülle und 120 Schild viele Treffer ab.', kind: 'defense', cls: 'turm', role: 'Stärkt Schilde aller Verteidiger',
    cost: { erz: 1000, kristall: 1000, plasma: 0 }, attack: 0, hull: 300, shield: 120, werft: 2,
  },
}
export const SHIP_KEYS: ShipKey[] = ['jaeger', 'frachter', 'spaeher', 'wespe', 'lanze', 'rochen', 'tragwal', 'leviathan']
export const DEFENSE_KEYS: DefenseKey[] = ['stachel', 'nessel', 'plasmawerfer', 'sporenkanone', 'membran']
export const UNIT_KEYS: UnitKey[] = [...SHIP_KEYS, ...DEFENSE_KEYS]
/** Schildbonus der Schildmembran für alle Verteidiger. */
export const MEMBRANE_BONUS = 0.1
export const MEMBRANE_MAX = 0.5
export type Ships = Record<ShipKey, number>
export type Defense = Record<DefenseKey, number>

export const emptyShips = (): Ships => ({ jaeger: 0, frachter: 0, lanze: 0, spaeher: 0, wespe: 0, rochen: 0, tragwal: 0, leviathan: 0 })
export const emptyDefense = (): Defense => ({ stachel: 0, plasmawerfer: 0, membran: 0, nessel: 0, sporenkanone: 0 })

export interface UnitOrder { key: UnitKey; count: number; unitMs: number; startAt: number }

export const MAX_ORDER = 500
export const MAX_ORDERS = 5

export function unitTime(key: UnitKey, werft: number, worldSpeed: number): number {
  const c = UNITS[key].cost
  const hours = (c.erz + c.kristall) / 5000 / (1 + werft) / worldSpeed
  return Math.max(3000, Math.round(hours * HOUR))
}

/** Langsamstes Schiff bestimmt das Flottentempo. */
/** Alle Flotten fliegen so viel schneller als die Grundwerte der Schiffe. */
export const FLIGHT_MULT = 2
export function fleetSpeed(ships: Partial<Ships>): number {
  let v = Infinity
  for (const k of SHIP_KEYS) if ((ships[k] ?? 0) > 0) v = Math.min(v, UNITS[k].speed!)
  return v === Infinity ? 0 : v * FLIGHT_MULT
}

export function fleetCargo(ships: Partial<Ships>, mult = 1): number {
  return Math.floor(SHIP_KEYS.reduce((sum, k) => sum + (ships[k] ?? 0) * UNITS[k].cargo!, 0) * mult)
}

export function countUnits(u: Partial<Record<UnitKey, number>>): number {
  return Object.values(u).reduce((a, b) => a + (b ?? 0), 0)
}
