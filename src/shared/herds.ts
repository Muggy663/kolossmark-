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
}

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
