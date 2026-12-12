// Herden (Gilden): Regeln und Schwarmresonanz.
import { colossusPos, dist, type Colossus } from './world'

export const HERD_MAX_MEMBERS = 20
export const HERD_COST = { erz: 1000, kristall: 500, plasma: 0 }
export const HERD_NAME_RE = /^[A-Za-z0-9ÄÖÜäöüß _-]{3,24}$/
export const HERD_TAG_RE = /^[A-Z0-9]{2,5}$/
export const HERD_DESC_MAX = 300
export const CHAT_MAX = 300

/** Reichweite der Schwarmresonanz (Karteneinheiten). Mit Gen „Schwarmsinn“ größer. */
export const RESONANCE_RANGE = 250
export const RESONANCE_PER_ALLY = 0.05
export const RESONANCE_MAX_ALLIES = 4

export type HerdRole = 'leader' | 'officer' | 'member'

export interface Herd {
  id: string
  name: string
  tag: string
  description: string
  open: boolean
  leader: string
  officers: string[]
  members: string[]
  memberNames: Record<string, string>
  memberCount: number
  createdAt: number
  bossKills?: number
  treasury?: HerdRes
  projects?: HerdProjects
  log?: HerdLogEntry[]
}

// ---- Herdenschatz und Herdenprojekte ----
export type HerdRes = { erz: number; kristall: number; plasma: number }
export type HerdProjectKey = 'brutverbund' | 'leitstrahl' | 'resonanzchor'
export const HERD_PROJECT_KEYS: HerdProjectKey[] = ['brutverbund', 'leitstrahl', 'resonanzchor']
export const HERD_PROJECT_MAX = 5
export const HERD_PROJECTS: Record<HerdProjectKey, { name: string; desc: string; effect: (lv: number) => string; base: HerdRes }> = {
  brutverbund: {
    name: 'Brutverbund', desc: 'Die Herde teilt ihre Brutkammern. Alle Mitglieder züchten Einheiten schneller.',
    effect: (lv) => `−${lv * 4} % Zuchtzeit`, base: { erz: 4000, kristall: 2500, plasma: 800 },
  },
  leitstrahl: {
    name: 'Leitstrahl', desc: 'Ein gemeinsamer Navigationsstrahl. Flotten und Drohnen aller Mitglieder fliegen schneller.',
    effect: (lv) => `+${lv * 4} % Flugtempo`, base: { erz: 3000, kristall: 3500, plasma: 1200 },
  },
  resonanzchor: {
    name: 'Resonanzchor', desc: 'Die Kolosse singen im Gleichklang. Jede Stufe zahlt allen Mitgliedern täglich Chronit aus.',
    effect: (lv) => `+${lv} Chronit pro Tag und Mitglied`, base: { erz: 5000, kristall: 4000, plasma: 2000 },
  },
}
/** Kosten für die nächste Stufe (lv = aktuelle Stufe). */
export function herdProjectCost(key: HerdProjectKey, lv: number): HerdRes {
  const b = HERD_PROJECTS[key].base
  const f = Math.pow(1.9, lv)
  return { erz: Math.round(b.erz * f), kristall: Math.round(b.kristall * f), plasma: Math.round(b.plasma * f) }
}
export type HerdProjects = Partial<Record<HerdProjectKey, number>>
export const herdBreedMult = (p?: HerdProjects | null) => 1 - 0.04 * (p?.brutverbund ?? 0)
export const herdSpeedMult = (p?: HerdProjects | null) => 1 + 0.04 * (p?.leitstrahl ?? 0)
export const herdDailyChronit = (p?: HerdProjects | null) => p?.resonanzchor ?? 0
/** Höchstbetrag je Spende und Rohstoff. */
export const DONATE_MAX = 1_000_000
export const HERD_LOG_MAX = 15
export interface HerdLogEntry { at: number; text: string }

export function roleOf(h: Pick<Herd, 'leader' | 'officers'>, uid: string): HerdRole {
  return h.leader === uid ? 'leader' : h.officers.includes(uid) ? 'officer' : 'member'
}

/** Verbündete Kolosse in Resonanzreichweite zum Zeitpunkt t. */
export function alliesInRange(me: Colossus, allies: Colossus[], t: number, range = RESONANCE_RANGE): Colossus[] {
  const p = colossusPos(me, t)
  return allies.filter((a) => a.id !== me.id && dist(p, colossusPos(a, t)) <= range)
}

/** Produktionsfaktor durch Schwarmresonanz (1 = kein Bonus). */
export function resonanceFactor(me: Colossus, allies: Colossus[], t: number, range = RESONANCE_RANGE): number {
  if (!allies.length) return 1
  const n = Math.min(RESONANCE_MAX_ALLIES, alliesInRange(me, allies, t, range).length)
  return 1 + n * RESONANCE_PER_ALLY
}
