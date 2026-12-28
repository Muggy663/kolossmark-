// Leerenturm: endlose Herausforderung. Jede Etage stellt eine stärkere Echo-Flotte mit eigener Regel.
// Die Echos sind Spiegelbilder aus der Leere: Eigene Schiffe gehen dabei nicht verloren.
// Siege kosten nichts, Niederlagen verbrauchen einen von fünf Tagesversuchen.
import { hashSeed, type Army, type BattleMods } from './combat'
import { UNITS, SHIP_KEYS, type UnitKey, type Ships } from './units'
import { hullMult, attackMult, shieldMult } from './genome'
import { relicHull } from './relics'
import { equipHull, equipAttack } from './equipment'
import { dailyReward, dayOf } from './daily'
import { TOWER_FLAVOR_R7, TOWER_GUARDIAN_FLAVOR_R7 } from './content104r7'
import { RESOURCE_KEYS, type PlayerState, type Resources } from './economy'

export const TOWER_TRIES = 5
/** Wert der Echo-Flotte auf Etage 1 (Rohstoffe) und Wachstum je Etage. */
export const TOWER_BASE = 3000
export const TOWER_GROWTH = 1.16
/** Mehr Einheiten simulieren wir nicht – darüber werden die Echos stattdessen zäher und schlagen härter zu. */
export const TOWER_MAX_UNITS = 1500

export interface TowerState { best: number; day?: string; losses?: number; soldDay?: string }

export type TowerRuleId = 'normal' | 'panzer' | 'schild' | 'schwarm' | 'koloss' | 'bollwerk' | 'nebel'
export interface TowerRule { id: TowerRuleId; name: string; desc: string }
export const TOWER_RULES: Record<TowerRuleId, TowerRule> = {
  normal: { id: 'normal', name: 'Echohalle', desc: 'Eine gemischte Echo-Flotte, keine Sonderregel.' },
  panzer: { id: 'panzer', name: 'Panzerecho', desc: 'Die Echos haben 30 % mehr Hülle.' },
  schild: { id: 'schild', name: 'Schildsturm', desc: 'Ein Ionensturm halbiert alle Schilde – auf beiden Seiten.' },
  schwarm: { id: 'schwarm', name: 'Schwarmflut', desc: 'Nur leichte Schiffe, dafür sehr viele. Plasmawespen helfen.' },
  koloss: { id: 'koloss', name: 'Kolossgrab', desc: 'Nur schwere Schiffe. Lanzenkreuzer und Leviathane helfen.' },
  bollwerk: { id: 'bollwerk', name: 'Bollwerk', desc: 'Die Echos verschanzen sich hinter Türmen. Stachelrochen helfen.' },
  nebel: { id: 'nebel', name: 'Dunkelnebel', desc: 'Im Nebel treffen deine Schiffe 20 % schwächer.' },
}
/** Stimmungszeile der Etage (festgelegt durch die Etage, für alle gleich). */
export const floorFlavor = (floor: number): string => {
  const lines = isGuardian(floor) ? TOWER_GUARDIAN_FLAVOR_R7 : TOWER_FLAVOR_R7[floorRule(floor).id]
  return lines[hashSeed(`flavor:${floor}`) % lines.length]
}
const ROTATION: TowerRuleId[] = ['normal', 'panzer', 'schwarm', 'schild', 'koloss', 'nebel', 'bollwerk']

/** Jede 5. Etage bewacht ein Wächter: stärker, mit besserer Belohnung. */
export const isGuardian = (floor: number) => floor % 5 === 0
export const floorRule = (floor: number): TowerRule => TOWER_RULES[floor <= 2 ? 'normal' : ROTATION[(floor * 3 + (floor >> 3)) % ROTATION.length]]
/** Wächter: Wert der Flotte ×1,2 und Hülle/Angriff ×1,05. Zusammen (Wert × Hülle × Angriff) ist ein Wächter etwa 1,5-mal so stark wie die Etage davor (vorher 1,8). */
export const GUARDIAN_VALUE = 1.2
export const GUARDIAN_POWER = 1.05
export const guardianStep = (floor = 0) => (floor > TOWER_SOFT_FROM ? TOWER_SOFT_GROWTH : TOWER_GROWTH) * GUARDIAN_VALUE * GUARDIAN_POWER * GUARDIAN_POWER
/** Ab dieser Etage wächst der Echo-Wert langsamer: Über 1500 Einheiten werden die Echos zäher UND stärker (Wert wirkt quadratisch), das sprengt sonst jede Flotte. */
export const TOWER_SOFT_FROM = 100
export const TOWER_SOFT_GROWTH = 1.08
export const floorGrowth = (floor: number) => Math.pow(TOWER_GROWTH, Math.min(floor, TOWER_SOFT_FROM) - 1) * Math.pow(TOWER_SOFT_GROWTH, Math.max(0, floor - TOWER_SOFT_FROM))
export const floorValue = (floor: number) => Math.round(TOWER_BASE * floorGrowth(floor) * (isGuardian(floor) ? GUARDIAN_VALUE : 1))

const MIX: Record<TowerRuleId, Partial<Record<UnitKey, number>>> = {
  normal: { jaeger: 3, wespe: 2, lanze: 2, rochen: 1, leviathan: 1 },
  panzer: { jaeger: 2, lanze: 3, rochen: 1, leviathan: 1 },
  schild: { jaeger: 3, wespe: 2, lanze: 2, leviathan: 1 },
  schwarm: { jaeger: 5, wespe: 4 },
  koloss: { lanze: 3, rochen: 1, leviathan: 2 },
  bollwerk: { jaeger: 1, lanze: 1, stachel: 2, nessel: 1, plasmawerfer: 2, sporenkanone: 1, membran: 1 },
  nebel: { jaeger: 3, wespe: 2, lanze: 2, rochen: 1, leviathan: 1 },
}
const unitValue = (k: UnitKey) => { const c = UNITS[k].cost; return c.erz + c.kristall + c.plasma }

export interface TowerFloor { floor: number; rule: TowerRule; guardian: boolean; army: Army; value: number; scale: number }
/** Echo-Flotte einer Etage (für alle Spieler gleich). */
export function towerFloor(floor: number): TowerFloor {
  const rule = floorRule(floor)
  const value = floorValue(floor)
  // Auf niedrigen Etagen keine teuren Großschiffe, damit die Flotte aus mehr als einem Schiff besteht
  const mix = Object.entries(MIX[rule.id]).filter(([k]) => unitValue(k as UnitKey) * 6 <= value || k === 'jaeger' || k === 'stachel') as [UnitKey, number][]
  const wsum = mix.reduce((a, [, w]) => a + w, 0)
  const army: Army = {}
  let total = 0
  for (const [k, w] of mix) {
    const n = Math.max(0, Math.round((value * w) / wsum / unitValue(k)))
    if (n) { army[k] = n; total += n }
  }
  if (!total) { army.jaeger = 1; total = 1 }
  let scale = 1
  if (total > TOWER_MAX_UNITS) {
    scale = total / TOWER_MAX_UNITS
    for (const k of Object.keys(army) as UnitKey[]) army[k] = Math.max(1, Math.round(army[k]! / scale))
  }
  return { floor, rule, guardian: isGuardian(floor), army, value, scale }
}

/** Kampfwerte der eigenen Flotte (Gene, Relikte, Ausrüstung). */
export function playerMods(s: PlayerState) {
  return {
    hull: hullMult(s.genes) * relicHull(s.relics) * equipHull(s.equipment),
    attack: attackMult(s.genes) * equipAttack(s.equipment),
    shield: shieldMult(s.genes),
  }
}
/** Alle Kampfschiffe zu Hause treten an (Frachter und Späher bleiben im Hangar). */
/** Ganze Flotte: Schiffe daheim plus alle eigenen Flotten unterwegs (Echo-Kämpfe kosten nichts, also zählt jedes Schiff). */
export function allShips(home: Partial<Ships>, away: { ships?: Partial<Ships> | null }[]): Partial<Ships> {
  const out: Partial<Ships> = { ...home }
  for (const f of away) for (const k of SHIP_KEYS) if (f.ships?.[k]) out[k] = (out[k] ?? 0) + f.ships[k]!
  return out
}
export function towerArmy(ships: Partial<Ships>): Army {
  const a: Army = {}
  for (const k of SHIP_KEYS) if (UNITS[k].attack > 2 && (ships[k] ?? 0) > 0) a[k] = ships[k]
  return a
}
export function towerMods(s: PlayerState, f: TowerFloor): BattleMods {
  const p = playerMods(s)
  const g = f.guardian ? GUARDIAN_POWER : 1
  const shield = f.rule.id === 'schild' ? 0.5 : 1
  return {
    attackerHull: p.hull, attackerAttack: p.attack * (f.rule.id === 'nebel' ? 0.8 : 1), attackerShield: p.shield * shield,
    defenderHull: f.scale * g * (f.rule.id === 'panzer' ? 1.3 : 1), defenderAttack: f.scale * g, defenderShield: shield,
    noRebuild: true,
  }
}
export const towerSeed = (uid: string, floor: number, day: string, losses: number) => hashSeed(`turm:${uid}:${floor}:${day}:${losses}`)

/** Zustand am Tag t (Niederlagen zählen pro UTC-Tag). */
export function towerState(t: TowerState | null | undefined, now: number): Required<TowerState> {
  const day = dayOf(now)
  return { best: t?.best ?? 0, day, losses: t?.day === day ? t.losses ?? 0 : 0, soldDay: t?.soldDay ?? '' }
}
export const triesLeft = (t: TowerState | null | undefined, now: number) => Math.max(0, TOWER_TRIES - towerState(t, now).losses)

/** Chronit je Wächter wächst bis Etage 100 (24) und bleibt dann dort: Chronit ist die Tempo-Währung und soll nicht mit dem Turm ins Unendliche steigen. */
export const TOWER_CHRONIT_MAX = 24
/** Belohnung beim ersten Bezwingen einer Etage. */
export function floorReward(s: PlayerState, floor: number): { res: Resources; chronit: number } {
  const base = dailyReward(s)
  const f = Math.min(3, 0.2 + floor * 0.03) * (isGuardian(floor) ? 2 : 1)
  const res = { erz: 0, kristall: 0, plasma: 0 } as Resources
  for (const k of RESOURCE_KEYS) res[k] = Math.round((base[k] ?? 0) * f)
  return { res, chronit: isGuardian(floor) ? Math.min(TOWER_CHRONIT_MAX, 4 + Math.floor(floor / 5)) : 0 }
}
/** Turmsold: einmal am Tag, wächst mit der höchsten Etage. */
export function towerSold(s: PlayerState, best: number): { res: Resources; chronit: number } {
  const base = dailyReward(s)
  const f = Math.min(4, 0.4 + best * 0.04)
  const res = { erz: 0, kristall: 0, plasma: 0 } as Resources
  for (const k of RESOURCE_KEYS) res[k] = Math.round((base[k] ?? 0) * f)
  return { res, chronit: Math.min(15, Math.floor(best / 10)) }
}
export const soldReady = (t: TowerState | null | undefined, now: number) => (t?.best ?? 0) > 0 && t?.soldDay !== dayOf(now)
/** Etagen, die in der Ruhmeshalle verewigt werden. */
export const FAME_FLOORS = [10, 25, 50, 75, 100, 150, 200]
