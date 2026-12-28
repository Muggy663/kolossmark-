// Deterministische Kampfsimulation (gleicher Seed = gleiches Ergebnis).
import { rng } from './world'
import { UNITS, MEMBRANE_BONUS, MEMBRANE_MAX, type UnitKey } from './units'

export type Army = Partial<Record<UnitKey, number>>

export interface RoundSnapshot { attacker: Army; defender: Army; attackerShots: number; defenderShots: number }

export interface BattleResult {
  rounds: RoundSnapshot[]        // Zustand nach jeder Runde
  attackerStart: Army
  defenderStart: Army
  attackerEnd: Army
  defenderEnd: Army
  defenderRebuilt: Army          // wieder aufgebaute Verteidigung
  /** 'draw' kommt nur noch in alten Berichten vor. */
  winner: 'attacker' | 'defender' | 'draw'
  /** Nach allen Runden ohne Entscheidung: Sieg nach Punkten (verbliebene Kampfkraft). */
  points?: boolean
  /** Der Angreifer hat zu viel verloren und abgedreht (Verteidiger kämpfen auf dem eigenen Koloss bis zuletzt). */
  retreat?: 'attacker'
}

export const MAX_ROUNDS = 8
/** Hat der Angreifer weniger als diesen Anteil seiner Stärke übrig, dreht er ab (70 % Verlust). */
export const RETREAT_AT = 0.3
/** Anteil zerstörter Verteidigungsanlagen, die sich nach dem Kampf regenerieren. */
export const DEFENSE_REBUILD = 0.7

interface Unit { key: UnitKey; hull: number; shield: number; max: number }
function expand(a: Army, hullMult = 1, towerHull = 1): Unit[] {
  const out: Unit[] = []
  for (const [k, n] of Object.entries(a) as [UnitKey, number][]) {
    const d = UNITS[k]
    if (!d) continue
    const h = d.hull * hullMult * (d.kind === 'defense' ? towerHull : 1)
    for (let i = 0; i < (n ?? 0); i++) out.push({ key: k, hull: h, shield: d.shield, max: h })
  }
  return out
}
function count(units: Unit[]): Army {
  const a: Army = {}
  for (const u of units) a[u.key] = (a[u.key] ?? 0) + 1
  return a
}
/** Schaden eines Schützen gegen ein Ziel: Grundangriff × Klassenfaktor × Angriffsbonus. */
export function damageVs(shooter: UnitKey, target: UnitKey, attackMult = 1): number {
  const s = UNITS[shooter]
  return s.attack * (s.vs?.[UNITS[target].cls] ?? 1) * attackMult
}
function fire(shooters: Unit[], targets: Unit[], r: () => number, attackMult: number, towerAttack = 1, kindMult?: Partial<Record<UnitKey, number>>, focus?: Line): number {
  let shots = 0
  if (!targets.length) return 0
  // k3: Zielschwerpunkt. 3 von 10 Schützen zielen auf die gewählte Linie, falls dort noch jemand steht.
  const pool = focus ? targets.filter((u) => lineOf(u.key) === focus) : []
  let n = 0
  for (const s of shooters) {
    if (UNITS[s.key].attack <= 0) continue
    const aimed = pool.length > 0 && (n++ % FOCUS_PERIOD) < FOCUS_SHARE
    const pick = aimed ? pool : targets
    const t = pick[Math.floor(r() * pick.length)]
    shots++
    let dmg = damageVs(s.key, t.key, attackMult) * (UNITS[s.key].kind === 'defense' ? towerAttack : 1) * (kindMult?.[s.key] ?? 1)
    // Schüsse unter 1 % des maximalen Schilds prallen ab
    if (dmg < UNITS[t.key].shield * 0.01) continue
    const absorbed = Math.min(t.shield, dmg)
    t.shield -= absorbed
    dmg -= absorbed
    t.hull -= dmg
  }
  return shots
}
/** Modifikatoren aus dem Genom (Panzerhaut, Klingenkiefer, Schildgewebe). */
export interface BattleMods {
  attackerHull?: number; defenderHull?: number; noRebuild?: boolean
  attackerAttack?: number; defenderAttack?: number; attackerShield?: number; defenderShield?: number
  /** Verteidigungs-Zweig: nur für Türme des Verteidigers. */
  defenderTowerHull?: number; defenderTowerAttack?: number; defenderRebuild?: number
  /** Formation je Seite (v0.105 p8). Ohne Angabe oder 'ausgewogen' bleibt alles wie zuvor. */
  attackerFormation?: Formation; defenderFormation?: Formation
  /** Zusatzschaden je Schiffsart des Angreifers (z. B. wöchentliche Schwäche eines Uralten: 1.2 = +20 %). */
  attackerKindAttack?: Partial<Record<UnitKey, number>>
  /** Zielschwerpunkt je Seite (v0.106 k3). Ohne Angabe oder 'front' bleibt alles bitgleich wie zuvor. */
  attackerFocus?: Focus; defenderFocus?: Focus
}
/** Linie einer Einheit: Schwere Schiffe vorne, leichte in der Mitte, Späher/Frachter/Unbewaffnete hinten. */
export type Line = 'vorne' | 'mitte' | 'hinten'
export function lineOf(k: UnitKey): Line {
  const d = UNITS[k]
  if (d.attack <= 0 || k === 'spaeher' || k === 'frachter' || k === 'tragwal') return 'hinten'
  return d.cls === 'schwer' ? 'vorne' : 'mitte'
}
/** Zielwahl: 'front' = wie bisher (alle Ziele gleich wahrscheinlich), sonst geht ein Teil des Feuers auf die Linie. */
export type Focus = 'front' | 'mitte' | 'hinten'
export const FOCI: Focus[] = ['front', 'mitte', 'hinten']
export const isFocus = (v: unknown): v is Focus => typeof v === 'string' && (FOCI as string[]).includes(v)
export const focusOf = (v: unknown): Focus => isFocus(v) ? v : 'front'
/** 3 von 10 Schützen zielen auf die Linie; dafür −5 % Gesamtschaden. */
export const FOCUS_SHARE = 3, FOCUS_PERIOD = 10, FOCUS_MALUS = 0.95
/** Gewählte Linie (Mitte/hinten) oder undefined bei „Front zuerst“. */
export const focusLine = (f: unknown): Line | undefined => { const v = focusOf(f); return v === 'front' ? undefined : v }
const focusMult = (f: unknown) => focusLine(f) ? FOCUS_MALUS : 1
export type Formation = 'ausgewogen' | 'keil' | 'schildwall'
export const FORMATIONS: Formation[] = ['ausgewogen', 'keil', 'schildwall']
/** Wirkung einer Formation auf Schaden und Hülle (Hülle unter 1 = mehr Verluste). */
export const FORMATION_FX: Record<Formation, { attack: number; hull: number }> = {
  ausgewogen: { attack: 1, hull: 1 },
  keil: { attack: 1.12, hull: 0.9 },
  schildwall: { attack: 0.92, hull: 1.15 },
}
export const isFormation = (v: unknown): v is Formation => typeof v === 'string' && (FORMATIONS as string[]).includes(v)
export const formationOf = (v: unknown): Formation => isFormation(v) ? v : 'ausgewogen'
/** Schildbonus der Verteidiger durch lebende Schildmembranen. */
function membraneBonus(units: Unit[]) {
  const n = units.reduce((a, u) => a + (u.key === 'membran' ? 1 : 0), 0)
  return Math.min(MEMBRANE_MAX, n * MEMBRANE_BONUS)
}
const unitValue = (k: UnitKey) => { const c = UNITS[k].cost; return (c.erz ?? 0) + (c.kristall ?? 0) + (c.plasma ?? 0) }
const value = (a: Army) => (Object.entries(a) as [UnitKey, number][]).reduce((s, [k, n]) => s + (UNITS[k] ? unitValue(k) * (n ?? 0) : 0), 0)
const strength = (units: Unit[]) => units.reduce((s, u) => s + unitValue(u.key) * Math.max(0, u.hull) / u.max, 0)
export function simulate(attacker: Army, defender: Army, seed: number, mods: BattleMods = {}): BattleResult {
  const r = rng(seed)
  const fxA = FORMATION_FX[formationOf(mods.attackerFormation)], fxD = FORMATION_FX[formationOf(mods.defenderFormation)]
  let att = expand(attacker, (mods.attackerHull ?? 1) * fxA.hull)
  let def = expand(defender, (mods.defenderHull ?? 1) * fxD.hull, mods.defenderTowerHull ?? 1)
  const rounds: RoundSnapshot[] = []
  const v0a = Math.max(1, value(attacker)), v0d = Math.max(1, value(defender))
  let retreat: 'attacker' | undefined
  for (let i = 0; i < MAX_ROUNDS && att.length && def.length && !retreat; i++) {
    // Schilde laden jede Runde neu (Verteidiger zusätzlich mit Membran-Bonus)
    const mb = membraneBonus(def)
    for (const u of att) u.shield = UNITS[u.key].shield * (mods.attackerShield ?? 1)
    for (const u of def) u.shield = UNITS[u.key].shield * (mods.defenderShield ?? 1) * (u.key === 'membran' ? 1 : 1 + mb)
    const as = fire(att, def, r, (mods.attackerAttack ?? 1) * fxA.attack * focusMult(mods.attackerFocus), 1, mods.attackerKindAttack, focusLine(mods.attackerFocus))
    const ds = fire(def, att, r, (mods.defenderAttack ?? 1) * fxD.attack * focusMult(mods.defenderFocus), mods.defenderTowerAttack ?? 1, undefined, focusLine(mods.defenderFocus))
    att = att.filter((u) => u.hull > 0)
    def = def.filter((u) => u.hull > 0)
    rounds.push({ attacker: count(att), defender: count(def), attackerShots: as, defenderShots: ds })
    // Rückzug: Fällt der Angreifer unter 30 % seiner Stärke und steht schlechter da als die Abwehr, dreht er ab
    if (att.length && def.length) {
      const fa = strength(att) / v0a
      if (fa < RETREAT_AT && fa <= strength(def) / v0d) retreat = 'attacker'
    }
  }
  const defenderEnd = count(def)
  const rebuilt: Army = {}
  for (const [k, n] of Object.entries(defender) as [UnitKey, number][]) {
    if (UNITS[k].kind !== 'defense' || mods.noRebuild) continue
    const lost = n - (defenderEnd[k] ?? 0)
    let back = 0
    const chance = Math.min(0.9, DEFENSE_REBUILD + (mods.defenderRebuild ?? 0))
    for (let i = 0; i < lost; i++) if (r() < chance) back++
    if (back) rebuilt[k] = back
  }

  // Kein Unentschieden: Vernichtung oder Rückzug entscheidet. Steht nach allen Runden noch jeder, zählt der
  // Anteil verbliebener Kampfkraft (Kosten × verbliebene Hülle). Gleichstand oder beide vernichtet: Der Verteidiger hält.
  let winner: 'attacker' | 'defender', points = false
  if (!def.length && att.length) winner = 'attacker'
  else if (!att.length) winner = 'defender'
  else if (retreat) winner = 'defender'
  else {
    points = true
    winner = strength(att) / v0a > strength(def) / v0d ? 'attacker' : 'defender'
  }
  return {
    rounds, attackerStart: { ...attacker }, defenderStart: { ...defender },
    attackerEnd: count(att), defenderEnd, defenderRebuilt: rebuilt, winner, ...(points ? { points } : {}), ...(retreat && att.length && def.length ? { retreat } : {}),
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
