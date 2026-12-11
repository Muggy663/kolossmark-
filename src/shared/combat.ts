// Deterministische Kampfsimulation (gleicher Seed = gleiches Ergebnis).
import { rng } from './world'
import { UNITS, type UnitKey } from './units'

export type Army = Partial<Record<UnitKey, number>>

export interface RoundSnapshot { attacker: Army; defender: Army; attackerShots: number; defenderShots: number }

export interface BattleResult {
  rounds: RoundSnapshot[]        // Zustand nach jeder Runde
  attackerStart: Army
  defenderStart: Army
  attackerEnd: Army
  defenderEnd: Army
  defenderRebuilt: Army          // wieder aufgebaute Verteidigung
  winner: 'attacker' | 'defender' | 'draw'
}

export const MAX_ROUNDS = 4
/** Anteil zerstörter Verteidigungsanlagen, die sich nach dem Kampf regenerieren. */
export const DEFENSE_REBUILD = 0.7

interface Unit { key: UnitKey; hull: number; shield: number }

function expand(a: Army, hullMult = 1): Unit[] {
  const out: Unit[] = []
  for (const [k, n] of Object.entries(a) as [UnitKey, number][]) {
    const d = UNITS[k]
    for (let i = 0; i < (n ?? 0); i++) out.push({ key: k, hull: d.hull * hullMult, shield: d.shield })
  }
  return out
}

function count(units: Unit[]): Army {
  const a: Army = {}
  for (const u of units) a[u.key] = (a[u.key] ?? 0) + 1
  return a
}

function fire(shooters: Unit[], targets: Unit[], r: () => number): number {
  let shots = 0
  if (!targets.length) return 0
  for (const s of shooters) {
    const atk = UNITS[s.key].attack
    if (atk <= 0) continue
    const t = targets[Math.floor(r() * targets.length)]
    shots++
    // Schüsse unter 1 % des maximalen Schilds prallen ab
    if (atk < UNITS[t.key].shield * 0.01) continue
    let dmg = atk
    const absorbed = Math.min(t.shield, dmg)
    t.shield -= absorbed
    dmg -= absorbed
    t.hull -= dmg
  }
  return shots
}

/** Modifikatoren aus dem Genom (Panzerhaut). */
export interface BattleMods { attackerHull?: number; defenderHull?: number; noRebuild?: boolean }

export function simulate(attacker: Army, defender: Army, seed: number, mods: BattleMods = {}): BattleResult {
  const r = rng(seed)
  let att = expand(attacker, mods.attackerHull ?? 1)
  let def = expand(defender, mods.defenderHull ?? 1)
  const rounds: RoundSnapshot[] = []

  for (let i = 0; i < MAX_ROUNDS && att.length && def.length; i++) {
    for (const u of [...att, ...def]) u.shield = UNITS[u.key].shield   // Schilde laden jede Runde neu
    const as = fire(att, def, r)
    const ds = fire(def, att, r)
    att = att.filter((u) => u.hull > 0)
    def = def.filter((u) => u.hull > 0)
    rounds.push({ attacker: count(att), defender: count(def), attackerShots: as, defenderShots: ds })
  }

  const defenderEnd = count(def)
  const rebuilt: Army = {}
  for (const [k, n] of Object.entries(defender) as [UnitKey, number][]) {
    if (UNITS[k].kind !== 'defense' || mods.noRebuild) continue
    const lost = n - (defenderEnd[k] ?? 0)
    let back = 0
    for (let i = 0; i < lost; i++) if (r() < DEFENSE_REBUILD) back++
    if (back) rebuilt[k] = back
  }

  const winner = !def.length && att.length ? 'attacker' : !att.length && def.length ? 'defender' : !att.length && !def.length ? 'draw' : 'draw'
  return {
    rounds, attackerStart: { ...attacker }, defenderStart: { ...defender },
    attackerEnd: count(att), defenderEnd, defenderRebuilt: rebuilt, winner,
  }
}

/** Beute: bis zu 50 % der Rohstoffe, begrenzt durch Laderaum, gleichmäßig verteilt. */
export function plunder(res: { erz: number; kristall: number; plasma: number }, cargo: number) {
  const avail = { erz: res.erz * 0.5, kristall: res.kristall * 0.5, plasma: res.plasma * 0.5 }
  const loot = { erz: 0, kristall: 0, plasma: 0 }
  let left = cargo
  // Mehrere Durchgänge, damit freier Platz auf andere Rohstoffe verteilt wird
  for (let pass = 0; pass < 3 && left > 0.5; pass++) {
    const keys = (['erz', 'kristall', 'plasma'] as const).filter((k) => avail[k] - loot[k] > 0.5)
    if (!keys.length) break
    const share = left / keys.length
    for (const k of keys) {
      const take = Math.min(share, avail[k] - loot[k])
      loot[k] += take
      left -= take
    }
  }
  return { erz: Math.floor(loot.erz), kristall: Math.floor(loot.kristall), plasma: Math.floor(loot.plasma) }
}

/** Siegchance des Angreifers aus mehreren Simulationen (0..1). */
export function winChance(attacker: Army, defender: Army, mods: BattleMods = {}, runs = 16): number {
  if (!Object.values(attacker).some((n) => (n ?? 0) > 0)) return 0
  if (!Object.values(defender).some((n) => (n ?? 0) > 0)) return 1
  let wins = 0
  for (let i = 0; i < runs; i++) if (simulate(attacker, defender, 7919 * (i + 1), mods).winner === 'attacker') wins++
  return wins / runs
}

/** Einfacher String-Hash für Seeds. */
export function hashSeed(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
