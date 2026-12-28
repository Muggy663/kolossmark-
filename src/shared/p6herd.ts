// Paket p6 (v0.105): Herde A, Zusammenarbeit. Reine Logik für Client und Server:
// Herdenbauwerk, Banner, Rollenquests, Chat-Reaktionen und Teamrang.
import { weekIndex } from './sternenruf'

// ───────── 1. Herdenbauwerk (Monument) ─────────
export const MONUMENT_MAX = 10
/** Bonus auf die Förderung aller Mitglieder je Stufe (1 %), gedeckelt bei Stufe 10 (+10 %). */
export const MONUMENT_BONUS_PER_LEVEL = 0.01
/** Höchstbetrag je Rohstoff und Spende. */
export const MONUMENT_DONATE_MAX = 1_000_000
/** Höchstens so viele Spender werden gespeichert (kleinste fallen heraus). */
export const MONUMENT_DONORS_MAX = 40
/** Wert eines Rohstoffs für den Ausbau (Plasma ist seltener). */
export const MONUMENT_WEIGHT = { erz: 1, kristall: 1.5, plasma: 3 } as const
export interface MonumentDoc {
  level: number
  /** Fortschritt auf dem Weg zur nächsten Stufe (Punkte). */
  pts: number
  /** Spender: Summe der Punkte je Mitglied. */
  donors: Record<string, number>
}
/** Punkte, die für Stufe `lv` (1 bis 10) nötig sind. */
export const monumentCost = (lv: number) => Math.round(20_000 * Math.pow(1.5, Math.max(1, lv) - 1))
/** Wert einer Spende in Punkten. */
export const monumentPoints = (r: { erz: number; kristall: number; plasma: number }) =>
  Math.floor(r.erz * MONUMENT_WEIGHT.erz + r.kristall * MONUMENT_WEIGHT.kristall + r.plasma * MONUMENT_WEIGHT.plasma)
/** Produktionsfaktor aller Mitglieder (1 = kein Bonus). */
export const monumentMult = (m?: { level?: number } | null) => 1 + MONUMENT_BONUS_PER_LEVEL * Math.max(0, Math.min(MONUMENT_MAX, Math.floor(m?.level ?? 0)))
/** Wendet eine Spende an: füllt Stufen auf, Überschuss geht in die nächste Stufe; auf Stufe 10 wird nichts mehr angenommen. */
export function monumentApply(m: MonumentDoc | null | undefined, uid: string, pts: number): { next: MonumentDoc; used: number; ups: number } {
  const cur: MonumentDoc = { level: m?.level ?? 0, pts: m?.pts ?? 0, donors: { ...(m?.donors ?? {}) } }
  let left = Math.max(0, Math.floor(pts)), used = 0, ups = 0
  while (left > 0 && cur.level < MONUMENT_MAX) {
    const need = monumentCost(cur.level + 1) - cur.pts
    const put = Math.min(need, left)
    cur.pts += put; left -= put; used += put
    if (cur.pts >= monumentCost(cur.level + 1)) { cur.level++; cur.pts = 0; ups++ }
  }
  if (cur.level >= MONUMENT_MAX) cur.pts = 0
  if (used > 0) cur.donors[uid] = (cur.donors[uid] ?? 0) + used
  const keys = Object.keys(cur.donors)
  if (keys.length > MONUMENT_DONORS_MAX) {
    keys.sort((a, b) => cur.donors[a] - cur.donors[b])
    for (const k of keys.slice(0, keys.length - MONUMENT_DONORS_MAX)) delete cur.donors[k]
  }
  return { next: cur, used, ups }
}
/** Gesamtpunkte, die schon im Bauwerk stecken. */
export function monumentTotal(m?: MonumentDoc | null): number {
  let s = m?.pts ?? 0
  for (let l = 1; l <= (m?.level ?? 0); l++) s += monumentCost(l)
  return s
}

// ───────── 2. Banner ─────────
export interface HerdBanner { c: number; c2: number; i: string; p: string }
export const BANNER_COLORS = ['#e8b84a', '#ff7a59', '#e0525e', '#e06fb4', '#9a7bff', '#5b8cff', '#43c6e8', '#3fd4a4', '#8bd45a', '#e9e4d0', '#8791b0', '#2b3358'] as const
export const BANNER_ICONS = ['crown', 'shield', 'sword', 'star', 'flame', 'anchor', 'fish', 'rocket', 'moon', 'sun', 'skull', 'heart', 'zap', 'leaf', 'gem', 'compass'] as const
export const BANNER_PATTERNS = ['none', 'stripes', 'rings', 'stars'] as const
export const BANNER_DEFAULT: HerdBanner = { c: 5, c2: 11, i: 'shield', p: 'none' }
/** Prüft und bereinigt eine Banner-Eingabe. null = ungültig. */
export function parseBanner(raw: unknown): HerdBanner | null {
  if (!raw || typeof raw !== 'object') return null
  const o = raw as Record<string, unknown>
  const c = Number(o.c), c2 = Number(o.c2)
  const i = String(o.i), p = String(o.p)
  if (!Number.isInteger(c) || !Number.isInteger(c2) || c < 0 || c2 < 0 || c >= BANNER_COLORS.length || c2 >= BANNER_COLORS.length) return null
  if (!(BANNER_ICONS as readonly string[]).includes(i) || !(BANNER_PATTERNS as readonly string[]).includes(p)) return null
  return { c, c2, i, p }
}
/** Banner für die Anzeige: ungültige oder fehlende Werte werden durch Vorgaben ersetzt. */
export const bannerOf = (b: unknown): HerdBanner => parseBanner(b) ?? BANNER_DEFAULT

// ───────── 3. Rollenquests der Woche ─────────
export type HerdRoleKind = 'sammler' | 'kaempfer' | 'kundschafter'
export const ROLE_KEYS: HerdRoleKind[] = ['sammler', 'kaempfer', 'kundschafter']
export const ROLE_INFO: Record<HerdRoleKind, { name: string; desc: string }> = {
  sammler: { name: 'Sammler', desc: 'Zählt Spenden an den Herdenschatz (je 2.000 Rohstoffe ein Punkt) und abgeschlossene Handel.' },
  kaempfer: { name: 'Kämpfer', desc: 'Zählt Raubzüge, gewonnene Kämpfe, Treffer auf Uralte und Sammelangriffe (drei Punkte).' },
  kundschafter: { name: 'Kundschafter', desc: 'Zählt Späher, Expeditionen und abgefangene oder verstärkte Angriffe.' },
}
export const ROLE_MEMBER_CAP = 20
export const ROLE_PER_MEMBER = 10
export const ROLE_CHRONIT = 3
type StatsLike = Record<string, number | undefined>
const n = (v: number | undefined) => Math.max(0, Number(v) || 0)
/** Rollenwert aus den vorhandenen Spielerstatistiken (wächst nur). */
export function roleScore(role: HerdRoleKind, s: StatsLike | null | undefined): number {
  const x = s ?? {}
  switch (role) {
    case 'sammler': return Math.floor(n(x.donated) / 2000) + n(x.trades)
    case 'kaempfer': return n(x.raidsWon) + n(x.pvpWon) + n(x.bossHits) + n(x.rallies) * 3
    case 'kundschafter': return n(x.scouts) + n(x.expeditions) + n(x.intercepts) + n(x.defends)
  }
}
export interface HerdRolesDoc {
  week: string
  /** Wahl und Stand beim Wählen je Mitglied. */
  picks: Record<string, { role: HerdRoleKind; base: number }>
  /** Beitrag je Mitglied (zuletzt gemeldet). */
  prog: Record<string, number>
}
export const emptyRoles = (week: string): HerdRolesDoc => ({ week, picks: {}, prog: {} })
export const rolesOf = (r: HerdRolesDoc | null | undefined, week: string): HerdRolesDoc => r && r.week === week ? r : emptyRoles(week)
/** Beitrag eines Mitglieds seit der Wahl (höchstens ROLE_MEMBER_CAP). */
export const roleContribution = (role: HerdRoleKind, base: number, s: StatsLike | null | undefined) =>
  Math.max(0, Math.min(ROLE_MEMBER_CAP, roleScore(role, s) - base))
/** Rollenziel: je Mitglied, das die Rolle gewählt hat, ROLE_PER_MEMBER Punkte (mindestens zwei Mitglieder gerechnet). */
export const roleTarget = (picked: number) => ROLE_PER_MEMBER * Math.max(2, picked)
export interface RoleView { role: HerdRoleKind; picked: number; total: number; target: number; done: boolean }
export function roleViews(r: HerdRolesDoc | null | undefined, week: string, members: readonly string[]): RoleView[] {
  const d = rolesOf(r, week)
  const mine = new Set(members)
  return ROLE_KEYS.map((role) => {
    const ids = Object.keys(d.picks).filter((u) => mine.has(u) && d.picks[u].role === role)
    const total = ids.reduce((a, u) => a + Math.min(ROLE_MEMBER_CAP, d.prog[u] ?? 0), 0)
    const target = roleTarget(ids.length)
    return { role, picked: ids.length, total, target, done: ids.length > 0 && total >= target }
  })
}

// ───────── 4. Chat: Reaktionen, Anheften ─────────
export const CHAT_REACTIONS = ['like', 'heart', 'laugh', 'fire', 'target'] as const
export type ChatReaction = typeof CHAT_REACTIONS[number]
export const REACTION_EMOJI: Record<ChatReaction, string> = { like: '👍', heart: '❤️', laugh: '😂', fire: '🔥', target: '🎯' }
export const isReaction = (v: unknown): v is ChatReaction => typeof v === 'string' && (CHAT_REACTIONS as readonly string[]).includes(v)
/** Höchstens so viele Mitglieder je Reaktion gespeichert (hält das Nachrichtendokument klein). */
export const REACTION_MAX_USERS = 20
export type ReactMap = Partial<Record<ChatReaction, string[]>>
/** Schaltet die Reaktion eines Mitglieds um. */
export function toggleReaction(map: ReactMap | null | undefined, kind: ChatReaction, uid: string): ReactMap {
  const out: ReactMap = { ...(map ?? {}) }
  const cur = out[kind] ?? []
  const next = cur.includes(uid) ? cur.filter((u) => u !== uid) : [...cur, uid].slice(-REACTION_MAX_USERS)
  if (next.length) out[kind] = next
  else delete out[kind]
  return out
}
export const PINS_MAX = 3
export interface ChatPin { id: string; uid: string; name: string; text: string; at: number }
/** Heftet an (neueste zuerst) oder löst. Gibt null zurück, wenn schon drei angeheftet sind. */
export function pinsApply(pins: ChatPin[] | null | undefined, pin: ChatPin | null, unpinId: string | null): ChatPin[] | null {
  const cur = (pins ?? []).filter((p) => p.id !== (pin?.id ?? unpinId))
  if (!pin) return cur
  if (cur.length >= PINS_MAX) return null
  return [pin, ...cur]
}
/** Zählt Erwähnungen von `me` in Nachrichten anderer, die neuer sind als `since`. */
export function countMentions(msgs: { uid: string; text: string; at: number }[], me: string, myId: string, since: number): number {
  const m = me.trim().toLowerCase()
  if (!m) return 0
  const re = new RegExp('(^|\\s)@' + m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\p{N}_-])', 'iu')
  return msgs.filter((x) => x.uid !== myId && x.at > since && re.test(x.text)).length
}

// ───────── 5. Teamrang ─────────
export const TEAM_WEIGHTS = { goal: 5, help: 1, rally: 10, donate: 1 / 5000, monument: 40 } as const
export interface TeamInput { goalPts: number; helps: number; rallies: number; donated: number; monumentLevel: number }
/** Punkte für Teamarbeit: Wochenziel (aktuelle Woche), Herdenhilfe, Sammelangriffe und Spenden (gewichtet) sowie Bauwerk-Stufen. */
export function teamPoints(i: TeamInput): number {
  return Math.round(Math.max(0, i.goalPts) * TEAM_WEIGHTS.goal + Math.max(0, i.helps) * TEAM_WEIGHTS.help + Math.max(0, i.rallies) * TEAM_WEIGHTS.rally
    + Math.max(0, i.donated) * TEAM_WEIGHTS.donate + Math.max(0, i.monumentLevel) * TEAM_WEIGHTS.monument)
}
export interface TeamRow {
  id: string; name: string; tag: string; members: number; pts: number
  goal: number; helps: number; rallies: number; donated: number; monument: number; banner?: HerdBanner
}
export interface TeamRank { updatedAt: number; week: string; herds: TeamRow[] }
/** Eine Woche seit Epoche (für Tests und Anzeige). */
export const teamWeek = (t: number) => `w${weekIndex(t)}`
