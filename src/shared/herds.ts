// Herden (Gilden): Regeln und Schwarmresonanz.
import { colossusPos, dist, type Colossus } from './world'
import type { MonumentDoc, HerdBanner, HerdRolesDoc, ChatPin } from './p6herd'
import type { K2Doc } from './k2herd'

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
  /** Herden-Mutterschiff: produziert in den Herdenschatz und stärkt Angriffe auf den Urkoloss. */
  mothership?: { level: number; lastCollect: number } | null
  projects?: HerdProjects
  log?: HerdLogEntry[]
  /** Wochenziel der Herde (Beiträge aller Mitglieder). */
  goal?: HerdGoal
  /** Hauptsprache der Herde (Anzeige in der Herdensuche). */
  lang?: 'de' | 'en' | 'fr'
  /** p3: Einsteiger-Herde „Neulingsbucht“ (serverseitig verwaltet; nicht in Ranglisten, Wochenzielen, Duellen). */
  newbie?: boolean
  /** p6: Herdenbauwerk (Stufen 1–10, +1 % Förderung je Stufe für alle Mitglieder). */
  monument?: MonumentDoc
  /** p6: Banner (Farben, Symbol, Muster). */
  banner?: HerdBanner
  /** p6: Rollenquests der Woche. */
  roles?: HerdRolesDoc
  /** p6: angeheftete Chatnachrichten (höchstens drei). */
  pins?: ChatPin[]
  /** k2 (v0.106): Forschung, Lager, Kalender, Umfragen, Erfolge, Aushang, Rechte, Kartenziel. */
  k2?: K2Doc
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

// ───────── Herden-Mutterschiff ─────────
export const MOTHER_MAX = 10
/** Kosten für Stufe `lv` (1 = Bau). Wird aus dem Herdenschatz bezahlt. */
export function motherCost(lv: number): HerdRes {
  const f = Math.pow(1.8, lv - 1)
  return { erz: Math.round(20000 * f), kristall: Math.round(15000 * f), plasma: Math.round(8000 * f) }
}
/** Produktion pro Stunde in den Herdenschatz. */
export function motherOutput(lv: number): HerdRes {
  if (!lv) return { erz: 0, kristall: 0, plasma: 0 }
  const f = lv * Math.pow(1.12, lv)
  return { erz: Math.round(450 * f), kristall: Math.round(300 * f), plasma: Math.round(130 * f) }
}
/** Angriffsbonus der Herdenmitglieder gegen den Urkoloss. */
export const motherBossMult = (lv: number) => 1 + 0.08 * (lv || 0)
/** Bis `now` angefallene Produktion des Mutterschiffs (höchstens 72 h auf einmal). */
export function motherPending(m: Herd['mothership'], now: number): HerdRes {
  if (!m?.level) return { erz: 0, kristall: 0, plasma: 0 }
  const h = Math.min(72, Math.max(0, now - m.lastCollect) / 3_600_000)
  const o = motherOutput(m.level)
  return { erz: Math.floor(o.erz * h), kristall: Math.floor(o.kristall * h), plasma: Math.floor(o.plasma * h) }
}
// ───────── Herdenhilfe ─────────
/** Höchstens so viele Mitglieder können denselben Auftrag verkürzen. */
export const HELP_MAX_PER_JOB = 5
/** Aufträge, die ein Mitglied pro Tag verkürzen darf. */
export const HELP_DAILY_MAX = 30
/** Minimale und maximale Verkürzung je Hilfe. */
export const HELP_MIN_MS = 30_000
export const HELP_CAP_MS = 5 * 60_000
/** Wie viel eine Hilfe von einem Auftrag abzieht: 4 % der Gesamtdauer (30 s bis 5 min), nie unter 10 s Restzeit. */
export function helpCut(totalMs: number, remainingMs: number): number {
  const cut = Math.min(HELP_CAP_MS, Math.max(HELP_MIN_MS, Math.round(totalMs * 0.04)))
  return Math.max(0, Math.min(cut, remainingMs - 10_000))
}

// ───────── Herdenziel der Woche ─────────
export interface HerdGoal { week: string; pts: number; by: Record<string, number> }
export const GOAL_PER_MEMBER = 25
export const GOAL_MEMBER_CAP = 40
export const GOAL_CHRONIT = 5
/** Zusätzlich zum Chronit: so viele Tagesbelohnungen an Rohstoffen (wächst mit dem Ausbau). */
export const GOAL_RES_DAYS = 2
export const GOAL_POINTS = { help: 1, rally: 8, donateMax: 5 } as const
/** Zielwert: wächst mit der Herdengröße (2 bis 8 Mitglieder zählen). */
export const goalTarget = (members: number) => GOAL_PER_MEMBER * Math.max(2, Math.min(8, members))
/** Punkte für eine Spende (1 je 2.000 Rohstoffe, höchstens 5). */
export const donatePoints = (total: number) => Math.min(GOAL_POINTS.donateMax, Math.floor(total / 2000))
/** Aktuelles Ziel der Woche; ein altes Ziel beginnt neu. */
export const goalOf = (g: HerdGoal | null | undefined, week: string): HerdGoal => g && g.week === week ? g : { week, pts: 0, by: {} }
/** Schreibt Punkte gut (je Mitglied höchstens GOAL_MEMBER_CAP). */
export function goalAdd(g: HerdGoal | null | undefined, week: string, uid: string, pts: number): HerdGoal {
  const cur = goalOf(g, week)
  const had = cur.by[uid] ?? 0
  const add = Math.max(0, Math.min(pts, GOAL_MEMBER_CAP - had))
  if (!add) return cur
  return { week, pts: cur.pts + add, by: { ...cur.by, [uid]: had + add } }
}
export const goalDone = (g: HerdGoal | null | undefined, week: string, members: number) => !!g && g.week === week && g.pts >= goalTarget(members)