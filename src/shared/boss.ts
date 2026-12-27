// Uralte: Bosse in vier Größen. Ihre Verteidigung regeneriert nicht – jeder Angriff zählt.
// Belohnung nach Schadensanteil. Nach dem Fall kehren sie stärker zurück (Stufen, ohne Obergrenze).
// Stufenleiter je Herde (v0.100): Die Brutmutter gehört jedem Spieler selbst, die Herden-Uralten je einer Herde.
// So setzt ein starker Spieler nicht die Stufe für alle, und jede Herde hat immer ein nächstes Ziel.
import { HOUR, type Colossus } from './world'
import { UNITS, type UnitKey } from './units'
import type { Army } from './combat'

export type BossId = 'urkoloss' | 'brutmutter' | 'sternfresser' | 'v-hueter'
export interface BossDef {
  id: BossId
  colossus: Colossus
  /** Kurzbeschreibung für das Zielfenster. */
  lore: string
  /** Grundarmee (Stufe 1). */
  army: Army
  reward: { erz: number; kristall: number; plasma: number }
  herdOnly: boolean
  minHerz: number
  respawnMs: number
  color: number
  /** Bonus für jeden mit mindestens 5 % Schaden. */
  bonus: { chronit: number; urkern: number }
}
export const BOSSES: Record<BossId, BossDef> = {
  brutmutter: {
    id: 'brutmutter',
    colossus: { id: 'brutmutter', name: 'Brutmutter Ysra', owner: '', baseRadius: 380, wobble: 60, wobblePeriodH: 14, periodH: -140, phase: 4.6, size: 22, hue: 300 },
    lore: 'Die kleinste der Uralten – sie brütet Schwärme aus. Jeder Kommandant jagt seine eigene, Stufe für Stufe. Ideal für junge Kolosse.',
    army: { stachel: 220, nessel: 90, plasmawerfer: 25, membran: 10 },
    reward: { erz: 9000, kristall: 6000, plasma: 2500 }, herdOnly: false, minHerz: 2, respawnMs: 6 * HOUR, color: 0xff6ad5, bonus: { chronit: 4, urkern: 0 },
  },
  urkoloss: {
    id: 'urkoloss',
    colossus: { id: 'urkoloss', name: 'Urkoloss Vhaal', owner: '', baseRadius: 540, wobble: 90, wobblePeriodH: 30, periodH: 320, phase: 1.7, size: 34, hue: 18 },
    lore: 'Ein uralter Gigant. Seine Panzer wachsen nicht nach – jede Herde, die ihn angreift, bringt ihn dem Fall näher.',
    army: { stachel: 2600, plasmawerfer: 500, membran: 220 },
    reward: { erz: 40000, kristall: 26000, plasma: 12000 }, herdOnly: true, minHerz: 1, respawnMs: 12 * HOUR, color: 0xff7a30, bonus: { chronit: 10, urkern: 1 },
  },
  sternfresser: {
    id: 'sternfresser',
    colossus: { id: 'sternfresser', name: 'Sternfresser Kor’thal', owner: '', baseRadius: 980, wobble: 120, wobblePeriodH: 50, periodH: 600, phase: 0.4, size: 46, hue: 255 },
    lore: 'Er frisst ganze Sonnen. Nur große, starke Herden mit Flaggschiffen und Sporenkanonen haben eine Chance.',
    army: { stachel: 5200, plasmawerfer: 1800, sporenkanone: 700, membran: 500 },
    reward: { erz: 150000, kristall: 100000, plasma: 50000 }, herdOnly: true, minHerz: 6, respawnMs: 24 * HOUR, color: 0x9a7aff, bonus: { chronit: 20, urkern: 2 },
  },
  // Vorrh-12 (hinter dem Sprungtor, Koordinaten im Vorrh-System)
  'v-hueter': {
    id: 'v-hueter',
    colossus: { id: 'v-hueter', name: 'Torhüter Ul’Vas', owner: '', baseRadius: 560, wobble: 140, wobblePeriodH: 40, periodH: 420, phase: 2.2, size: 52, hue: 200 },
    lore: 'Er bewacht das Tor seit Äonen. Sein Panzer ist aus erkalteten Sternen. Nur die stärksten Herden, mit Warpkern und Flaggschiffen, kommen an ihm vorbei.',
    army: { stachel: 7000, nessel: 1500, plasmawerfer: 2500, sporenkanone: 1200, membran: 800 },
    reward: { erz: 220000, kristall: 160000, plasma: 80000 }, herdOnly: true, minHerz: 8, respawnMs: 24 * HOUR, color: 0x5ab8ff, bonus: { chronit: 25, urkern: 3 },
  },
}
export const BOSS_IDS = Object.keys(BOSSES) as BossId[]
export const isBossId = (id: string): id is BossId => (BOSS_IDS as string[]).includes(id)
export const BOSS_COLOSSI = BOSS_IDS.map((id) => BOSSES[id].colossus)
/** Uralte je System (Vorrh-IDs beginnen mit „v-“). */
export const SERAPH_BOSS_COLOSSI = BOSS_COLOSSI.filter((c) => !c.id.startsWith('v-'))
export const VORRH_BOSS_IDS = BOSS_IDS.filter((id) => id.startsWith('v-'))
/** Firestore-Dokument je Boss (Vhaal behält sein altes Dokument „state“). */
export const bossDocId = (id: BossId) => id === 'urkoloss' ? 'state' : id

// Abwärtskompatibel
export const BOSS_ID: BossId = 'urkoloss'
export const BOSS_COLOSSUS = BOSSES.urkoloss.colossus
export const BOSS_RESPAWN_MS = BOSSES.urkoloss.respawnMs

/** Jede Stufe ist so viel stärker als die vorige. Gegen eine wachsende Flotte bleibt die Leiter so auf Dauer eine Herausforderung. */
export const BOSS_GROWTH = 1.45
/** Beute wächst fast so schnell wie die Stärke: Der Kampf lohnt sich auf jeder Stufe ähnlich, die Verluste steigen mit. */
export const BOSS_REWARD_GROWTH = 1.4
/** Ab dieser Stufe wächst die Leiter flacher (1,45^n sprengt ab etwa Stufe 12 jede Flotte und die Rechenzeit der Simulation). */
export const BOSS_SOFT_FROM = 10
export const BOSS_SOFT_GROWTH = 1.3
export const BOSS_SOFT_REWARD_GROWTH = 1.25
const ladder = (g: number, hard: number, soft: number) => Math.pow(hard, Math.min(g, BOSS_SOFT_FROM)) * Math.pow(soft, Math.max(0, g - BOSS_SOFT_FROM))
export const bossStrengthFactor = (generation: number) => ladder(generation, BOSS_GROWTH, BOSS_SOFT_GROWTH)
export const bossRewardFactor = (generation: number) => ladder(generation, BOSS_REWARD_GROWTH, BOSS_SOFT_REWARD_GROWTH)
/** Bis v0.99 wuchsen die Uralten linear um 50 % je Stufe. Alte Stufe → Stufe gleicher Stärke auf der neuen Leiter. */
export const migrateBossGeneration = (old: number) => Math.max(0, Math.round(Math.log(1 + 0.5 * old) / Math.log(BOSS_GROWTH)))

/** Eigene Leiter: Herden-Uralte je Herde („h-…“), die Brutmutter je Spieler („p-…“). */
export function bossKey(id: BossId, herdId: string | null | undefined, uid: string): string {
  return BOSSES[id].herdOnly && herdId ? `h-${herdId}` : `p-${uid}`
}
/** Firestore-Dokument einer Leiter in world/{w}/boss. */
export const bossInstanceId = (id: BossId, key: string) => `${id}__${key}`
export const BOSS_BONUS_MAX_GEN = 8
/** Bonus für jeden mit mindestens 5 % Schaden: Chronit +25 % je Stufe, alle vier Stufen ein Urkern mehr. */
export function bossBonus(generation: number, id: BossId = 'urkoloss') {
  const b = BOSSES[id].bonus
  // Der Chronit-Bonus wächst bis Stufe 8 (dann ×3) und bleibt dort: Chronit ist die Tempo-Währung und soll nicht mit der Leiter ins Unendliche steigen
  return { chronit: Math.round(b.chronit * (1 + 0.25 * Math.min(generation, BOSS_BONUS_MAX_GEN))), urkern: b.urkern + Math.floor(generation / 4) }
}

export function bossArmy(generation: number, id: BossId = 'urkoloss'): Army {
  const f = bossStrengthFactor(generation)
  const a: Army = {}
  for (const [k, n] of Object.entries(BOSSES[id].army)) a[k as UnitKey] = Math.round((n ?? 0) * f)
  return a
}
/** Belohnungstopf, der beim Erlegen nach Schadensanteil verteilt wird. */
export function bossReward(generation: number, id: BossId = 'urkoloss') {
  const f = bossRewardFactor(generation), r = BOSSES[id].reward
  return { erz: Math.round(r.erz * f), kristall: Math.round(r.kristall * f), plasma: Math.round(r.plasma * f) }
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
export function freshBoss(generation: number, id: BossId = 'urkoloss'): BossState {
  const a = bossArmy(generation, id)
  return { generation, defense: { ...a }, maxDefense: { ...a }, damage: {}, names: {}, killedAt: null, respawnAt: null }
}
/** Aktueller Zustand inkl. automatischem Wiedererwachen. */
export function effectiveBoss(s: BossState | null | undefined, now: number, id: BossId = 'urkoloss'): BossState {
  if (!s) return freshBoss(0, id)
  if (s.killedAt && s.respawnAt && now >= s.respawnAt) return freshBoss(s.generation + 1, id)
  return s
}
export const isBossAlive = (s: BossState) => !s.killedAt
/** Herden-Uralte (eigene Leiter je Herde), ohne die Brutmutter. */
export const HERD_BOSS_IDS = BOSS_IDS.filter((id) => BOSSES[id].herdOnly)
/** Wie viele Stufen dieser Uralte auf seiner Leiter schon besiegt wurde (Stufe 1 erlegt = 1). */
export const bossTierOf = (s: Pick<BossState, 'generation' | 'killedAt'> | null | undefined) =>
  s ? Math.max(0, Math.floor(s.generation ?? 0) + (s.killedAt ? 1 : 0)) : 0
/** Summe der bezwungenen Stufen über alle Herden-Uralten einer Herde (Grundlage der Herdenwertung). */
export const herdBossTier = (states: (Pick<BossState, 'generation' | 'killedAt'> | null | undefined)[]) =>
  states.reduce((a, s) => a + bossTierOf(s), 0)

/** Wert einer Armee in Rohstoffpunkten (für Schaden und Lebensbalken). */
export function armyValue(a: Army): number {
  let v = 0
  for (const [k, n] of Object.entries(a) as [UnitKey, number][]) {
    const c = UNITS[k]?.cost
    if (c) v += (n ?? 0) * (c.erz + c.kristall + c.plasma)
  }
  return v
}
export function bossHealth(s: BossState): number {
  const max = armyValue(s.maxDefense)
  return max ? armyValue(s.defense) / max : 0
}

/** Beteiligte, die noch ein Spielerdokument haben (gelöschte Konten bekommen keine Beute, sonst entstünden halbe Dokumente). */
export const liveDamagers = (damage: Record<string, number>, gone: ReadonlySet<string>): [string, number][] => Object.entries(damage).filter(([u]) => !gone.has(u))

