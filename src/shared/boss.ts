// Der Urkoloss: ein riesiger Weltboss, den Herden gemeinsam erlegen.
// Seine Verteidigung regeneriert nicht – jeder Angriff zählt. Belohnung nach Schadensanteil.
import { HOUR, type Colossus } from './world'
import { UNITS, type UnitKey } from './units'
import type { Army } from './combat'

export const BOSS_ID = 'urkoloss'
export const BOSS_RESPAWN_MS = 12 * HOUR

export const BOSS_COLOSSUS: Colossus = {
  id: BOSS_ID,
  name: 'Urkoloss Vhaal',
  owner: '',
  baseRadius: 540,
  wobble: 90,
  wobblePeriodH: 30,
  periodH: 320,
  phase: 1.7,
  size: 34,
  hue: 18,
}

export function bossArmy(generation: number): Army {
  const f = 1 + generation * 0.5
  // Bewusst so stark, dass eine Herde mehrere Angriffswellen braucht
  return {
    stachel: Math.round(2600 * f),
    plasmawerfer: Math.round(500 * f),
    membran: Math.round(220 * f),
  }
}

/** Belohnungstopf, der beim Erlegen nach Schadensanteil verteilt wird. */
export function bossReward(generation: number) {
  const f = 1 + generation * 0.6
  return { erz: Math.round(40000 * f), kristall: Math.round(26000 * f), plasma: Math.round(12000 * f) }
}

export interface BossState {
  generation: number
  defense: Army
  maxDefense: Army
  damage: Record<string, number>   // uid → Schadenspunkte
  names: Record<string, string>
  killedAt: number | null
  respawnAt: number | null
  lastKiller?: string | null
}

export function freshBoss(generation: number): BossState {
  const a = bossArmy(generation)
  return { generation, defense: { ...a }, maxDefense: { ...a }, damage: {}, names: {}, killedAt: null, respawnAt: null }
}

/** Aktueller Zustand inkl. automatischem Wiedererwachen. */
export function effectiveBoss(s: BossState | null | undefined, now: number): BossState {
  if (!s) return freshBoss(0)
  if (s.killedAt && s.respawnAt && now >= s.respawnAt) return freshBoss(s.generation + 1)
  return s
}

export const isBossAlive = (s: BossState) => !s.killedAt

/** Wert einer Armee in Rohstoffpunkten (für Schaden und Lebensbalken). */
export function armyValue(a: Army): number {
  let v = 0
  for (const [k, n] of Object.entries(a) as [UnitKey, number][]) {
    const c = UNITS[k].cost
    v += (n ?? 0) * (c.erz + c.kristall + c.plasma)
  }
  return v
}

export function bossHealth(s: BossState): number {
  const max = armyValue(s.maxDefense)
  return max ? armyValue(s.defense) / max : 0
}
