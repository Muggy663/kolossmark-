// Paket k2 (v0.106): Herde ausbauen. Reine Logik für Client und Server:
// Herdenforschung, Herdenlager, Kalender, Umfragen, Erfolge, Aushang, Rechte, Wochenbericht und Kartenziel.
// Alles liegt im Feld `k2` des Herdendokuments (keine zusätzlichen Listener oder Sammlungen).
import { weekId } from './sternenruf'
import { goalTarget, HELP_DAILY_MAX, HERD_MAX_MEMBERS, type Herd, type HerdRes } from './herds'
import { RALLY_MAX_FLEETS } from './rally'
import { cleanText } from './r3herd'

const DAY = 86_400_000
const WEEK = 7 * DAY
const RES = ['erz', 'kristall', 'plasma'] as const
const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }

// ───────── Dokument ─────────
export interface K2Doc {
  tech?: Partial<Record<K2TechKey, number>>
  store?: K2Store
  events?: K2Event[]
  polls?: K2Poll[]
  /** Freigeschaltete Erfolge (Schlüssel → Zeitpunkt). */
  ach?: Record<string, number>
  cnt?: { rallies?: number; stored?: number }
  perms?: K2Perms
  /** Mitglieder mit dem Rang „Rekrut“. */
  recruits?: string[]
  recruit?: K2Recruit | null
  target?: K2Target | null
  rep?: K2Report
}
type HerdK2 = Pick<Herd, 'members'> & { k2?: K2Doc }
export const k2Of = (h: { k2?: K2Doc } | null | undefined): K2Doc => h?.k2 ?? {}

// ───────── 1. Forschung ─────────
export type K2TechKey = 'foerderung' | 'hilfe' | 'kontingent' | 'rally' | 'bauwerk' | 'lager'
export const K2_TECH_KEYS: K2TechKey[] = ['foerderung', 'hilfe', 'kontingent', 'rally', 'bauwerk', 'lager']
export const K2_TECH: Record<K2TechKey, { name: string; desc: string; max: number; base: HerdRes; effect: (lv: number) => string }> = {
  foerderung: { name: 'Erzadern-Kartografie', desc: 'Alle Mitglieder fördern mehr Rohstoffe.', max: 5, base: { erz: 6000, kristall: 4000, plasma: 1000 }, effect: (lv) => `+${lv} % Förderung` },
  hilfe: { name: 'Gemeinsame Werkbank', desc: 'Jede Herdenhilfe verkürzt Aufträge stärker.', max: 5, base: { erz: 3000, kristall: 2500, plasma: 500 }, effect: (lv) => `+${lv * 10} % Wirkung der Herdenhilfe` },
  kontingent: { name: 'Helfende Hände', desc: 'Mehr Herdenhilfen pro Tag und Mitglied.', max: 5, base: { erz: 3500, kristall: 2000, plasma: 400 }, effect: (lv) => `+${lv * 4} Hilfen pro Tag` },
  rally: { name: 'Sammelruf', desc: 'Mehr Flotten passen in einen Sammelangriff.', max: 3, base: { erz: 8000, kristall: 6000, plasma: 2500 }, effect: (lv) => `+${lv} Flotten im Sammelangriff` },
  bauwerk: { name: 'Steinmetzgilde', desc: 'Spenden ins Herdenbauwerk zählen mehr.', max: 5, base: { erz: 4000, kristall: 3000, plasma: 800 }, effect: (lv) => `−${lv * 5} % Kosten des Bauwerks` },
  lager: { name: 'Lagerhallen', desc: 'Das Herdenlager fasst mehr und erlaubt größere Hilfen.', max: 5, base: { erz: 3000, kristall: 3000, plasma: 600 }, effect: (lv) => `Lager +${lv * 50_000} je Rohstoff` },
}
export const isTechKey = (v: unknown): v is K2TechKey => typeof v === 'string' && (K2_TECH_KEYS as string[]).includes(v)
export const k2Lv = (h: { k2?: K2Doc } | null | undefined, key: K2TechKey) => Math.max(0, Math.min(K2_TECH[key].max, Math.floor(num(h?.k2?.tech?.[key]))))
/** Kosten der nächsten Stufe (lv = aktuelle Stufe), aus dem Herdenschatz. */
export function k2TechCost(key: K2TechKey, lv: number): HerdRes {
  const b = K2_TECH[key].base, f = Math.pow(1.8, Math.max(0, lv))
  return { erz: Math.round(b.erz * f), kristall: Math.round(b.kristall * f), plasma: Math.round(b.plasma * f) }
}
export const k2TechTotal = (h: { k2?: K2Doc } | null | undefined) => K2_TECH_KEYS.reduce((a, k) => a + k2Lv(h, k), 0)
/** Faktor auf die Förderung aller Mitglieder (zusätzlich zum Herdenbauwerk). */
export const k2FoerderMult = (h: { k2?: K2Doc } | null | undefined) => 1 + 0.01 * k2Lv(h, 'foerderung')
export const k2HelpMult = (h: { k2?: K2Doc } | null | undefined) => 1 + 0.1 * k2Lv(h, 'hilfe')
export const k2HelpDaily = (h: { k2?: K2Doc } | null | undefined) => HELP_DAILY_MAX + 4 * k2Lv(h, 'kontingent')
export const k2RallyMax = (h: { k2?: K2Doc } | null | undefined) => RALLY_MAX_FLEETS + k2Lv(h, 'rally')
/** Spenden ins Bauwerk werden um diesen Faktor aufgewertet (−5 % Kosten je Stufe). */
export const k2MonumentFactor = (h: { k2?: K2Doc } | null | undefined) => 1 / (1 - 0.05 * k2Lv(h, 'bauwerk'))

// ───────── 2. Rechte und Ränge ─────────
export type K2Right = 'invite' | 'pin' | 'tech' | 'give' | 'poll' | 'event' | 'target' | 'ad'
export const K2_RIGHTS: K2Right[] = ['invite', 'pin', 'tech', 'give', 'poll', 'event', 'target', 'ad']
export const K2_RIGHT_NAME: Record<K2Right, string> = {
  invite: 'Einladen', pin: 'Chat anheften', tech: 'Forschung starten', give: 'Lager verteilen', poll: 'Umfragen stellen', event: 'Termine anlegen', target: 'Kartenziel setzen', ad: 'Aushang bearbeiten',
}
export type K2Min = 'member' | 'officer' | 'leader'
/** Rechte, die nie an einfache Mitglieder gehen dürfen (Rohstoffe). */
export const K2_RIGHT_OPTIONS: Record<K2Right, K2Min[]> = {
  invite: ['member', 'officer', 'leader'], pin: ['member', 'officer', 'leader'], tech: ['officer', 'leader'], give: ['officer', 'leader'],
  poll: ['member', 'officer', 'leader'], event: ['member', 'officer', 'leader'], target: ['member', 'officer', 'leader'], ad: ['officer', 'leader'],
}
export type K2Perms = Partial<Record<K2Right, K2Min>>
export const K2_MIN_NAME: Record<K2Min, string> = { member: 'Mitglieder', officer: 'Offiziere', leader: 'Nur Anführer' }
export type K2Rank = 0 | 1 | 2 | 3
export const K2_RANK_NAME: Record<K2Rank, string> = { 0: 'Rekrut', 1: 'Mitglied', 2: 'Offizier', 3: 'Anführer' }
const MIN_RANK: Record<K2Min, number> = { member: 1, officer: 2, leader: 3 }
export const K2_RECRUITS_MAX = 10
export function k2Rank(h: Pick<Herd, 'leader' | 'officers'> & { k2?: K2Doc }, uid: string): K2Rank {
  if (h.leader === uid) return 3
  if (h.officers.includes(uid)) return 2
  return h.k2?.recruits?.includes(uid) ? 0 : 1
}
export function permOf(h: { k2?: K2Doc } | null | undefined, right: K2Right): K2Min {
  const p = h?.k2?.perms?.[right]
  return p && K2_RIGHT_OPTIONS[right].includes(p) ? p : 'officer'
}
export function k2Can(h: Pick<Herd, 'leader' | 'officers'> & { k2?: K2Doc }, uid: string, right: K2Right): boolean {
  return k2Rank(h, uid) >= MIN_RANK[permOf(h, right)]
}
/** Prüft eine Rechte-Eingabe. null = ungültig. */
export function parsePerms(raw: unknown): K2Perms | null {
  if (!raw || typeof raw !== 'object') return null
  const out: K2Perms = {}
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!(K2_RIGHTS as string[]).includes(k)) return null
    if (!(K2_RIGHT_OPTIONS[k as K2Right] as string[]).includes(String(v))) return null
    out[k as K2Right] = v as K2Min
  }
  return out
}

// ───────── 3. Herdenlager ─────────
export interface K2LogEntry { at: number; text: string }
export interface K2Store {
  res: HerdRes; day: string
  /** Heute eingelegt (je Mitglied, Summe aller Rohstoffe). */
  dep: Record<string, number>
  /** Heute erhalten (je Empfänger). */
  got: Record<string, number>
  /** Heute verteilt (je Verteiler). */
  out: Record<string, number>
  log: K2LogEntry[]
  /** Letzte Anfrage-Kennungen (macht Wiederholungen unschädlich). */
  ids: string[]
}
export const STORE_BASE_CAP = 200_000
export const STORE_CAP_PER_LV = 50_000
export const STORE_DEPOSIT_DAY = { member: 50_000, recruit: 10_000 } as const
export const STORE_GIVE_TARGET_DAY = 5_000
export const STORE_GIVE_TARGET_PER_LV = 1_000
export const STORE_GIVE_GIVER_DAY = 20_000
export const STORE_GIVE_GIVER_PER_LV = 4_000
/** Ein Mitglied gilt als „in Not“, wenn ein gewünschter Rohstoff unter diesem Anteil seines Lagers liegt. */
export const STORE_NEED_FRACTION = 0.3
export const STORE_LOG_MAX = 10
export const STORE_IDS_MAX = 20
export const STORE_ONCE_MAX = 50_000
export const emptyStore = (day: string): K2Store => ({ res: { erz: 0, kristall: 0, plasma: 0 }, day, dep: {}, got: {}, out: {}, log: [], ids: [] })
export const storeCap = (h: { k2?: K2Doc } | null | undefined) => STORE_BASE_CAP + STORE_CAP_PER_LV * k2Lv(h, 'lager')
export const storeGiveTarget = (h: { k2?: K2Doc } | null | undefined) => STORE_GIVE_TARGET_DAY + STORE_GIVE_TARGET_PER_LV * k2Lv(h, 'lager')
export const storeGiveGiver = (h: { k2?: K2Doc } | null | undefined) => STORE_GIVE_GIVER_DAY + STORE_GIVE_GIVER_PER_LV * k2Lv(h, 'lager')
/** Heutiger Stand des Lagers (ein neuer Tag setzt die Tageszähler zurück). */
export function storeToday(s: K2Store | null | undefined, day: string): K2Store {
  const cur = s ?? emptyStore(day)
  const res = { erz: Math.max(0, num(cur.res?.erz)), kristall: Math.max(0, num(cur.res?.kristall)), plasma: Math.max(0, num(cur.res?.plasma)) }
  if (cur.day === day) return { res, day, dep: { ...(cur.dep ?? {}) }, got: { ...(cur.got ?? {}) }, out: { ...(cur.out ?? {}) }, log: [...(cur.log ?? [])], ids: [...(cur.ids ?? [])] }
  return { res, day, dep: {}, got: {}, out: {}, log: [...(cur.log ?? [])], ids: [...(cur.ids ?? [])] }
}
export const resSum = (r: HerdRes) => r.erz + r.kristall + r.plasma
/** Prüft eine Mengenangabe (ganze Zahlen, höchstens STORE_ONCE_MAX je Rohstoff). */
export function parseStoreRes(raw: unknown): HerdRes | null {
  const o = (raw ?? {}) as Record<string, unknown>
  const r: HerdRes = { erz: 0, kristall: 0, plasma: 0 }
  for (const k of RES) {
    const n = Number(o[k] ?? 0)
    if (!Number.isInteger(n) || n < 0 || n > STORE_ONCE_MAX) return null
    r[k] = n
  }
  return resSum(r) > 0 ? r : null
}
export const parseReqId = (v: unknown): string => /^[A-Za-z0-9_-]{6,40}$/.test(String(v ?? '')) ? String(v) : ''
export type StoreResult = { ok: true; next: K2Store; dup?: boolean } | { ok: false; err: string }
const pushStoreLog = (s: K2Store, at: number, text: string) => { s.log = [{ at, text }, ...s.log].slice(0, STORE_LOG_MAX) }
const fmtN = (n: number) => n.toLocaleString('de-DE')
const resText = (r: HerdRes) => RES.filter((k) => r[k] > 0).map((k) => `${fmtN(r[k])} ${k === 'erz' ? 'Erz' : k === 'kristall' ? 'Kristall' : 'Plasma'}`).join(', ')
/** Legt Rohstoffe ins Lager. `recruit` senkt die Tagesgrenze. Der Spieler muss die Menge selbst abziehen. */
export function storeDeposit(s0: K2Store | null | undefined, o: { day: string; now: number; uid: string; name: string; give: HerdRes; recruit: boolean; cap: number; reqId: string }): StoreResult {
  const s = storeToday(s0, o.day)
  if (o.reqId && s.ids.includes(o.reqId)) return { ok: true, next: s, dup: true }
  const total = resSum(o.give)
  const max = o.recruit ? STORE_DEPOSIT_DAY.recruit : STORE_DEPOSIT_DAY.member
  const had = s.dep[o.uid] ?? 0
  if (had + total > max) return { ok: false, err: `Du kannst heute noch ${fmtN(Math.max(0, max - had))} Rohstoffe einlegen.` }
  for (const k of RES) if (s.res[k] + o.give[k] > o.cap) return { ok: false, err: `Das Lager fasst nur ${fmtN(o.cap)} je Rohstoff.` }
  for (const k of RES) s.res[k] += o.give[k]
  s.dep[o.uid] = had + total
  pushStoreLog(s, o.now, `${o.name} legt ${resText(o.give)} ein`)
  if (o.reqId) s.ids = [...s.ids, o.reqId].slice(-STORE_IDS_MAX)
  return { ok: true, next: s }
}
/** Verteilt Rohstoffe an ein Mitglied in Not. Prüft Tagesgrenzen für Empfänger und Verteiler. */
export function storeGive(s0: K2Store | null | undefined, o: { day: string; now: number; giver: string; giverName: string; to: string; toName: string; give: HerdRes; targetMax: number; giverMax: number; reqId: string }): StoreResult {
  const s = storeToday(s0, o.day)
  if (o.reqId && s.ids.includes(o.reqId)) return { ok: true, next: s, dup: true }
  const total = resSum(o.give)
  if (RES.some((k) => s.res[k] < o.give[k])) return { ok: false, err: 'So viel liegt nicht im Herdenlager.' }
  const got = s.got[o.to] ?? 0
  if (got + total > o.targetMax) return { ok: false, err: `Dieses Mitglied kann heute noch ${fmtN(Math.max(0, o.targetMax - got))} Rohstoffe bekommen.` }
  const out = s.out[o.giver] ?? 0
  if (out + total > o.giverMax) return { ok: false, err: `Du kannst heute noch ${fmtN(Math.max(0, o.giverMax - out))} Rohstoffe verteilen.` }
  for (const k of RES) s.res[k] -= o.give[k]
  s.got[o.to] = got + total
  s.out[o.giver] = out + total
  pushStoreLog(s, o.now, `${o.giverName} gibt ${o.toName} ${resText(o.give)}`)
  if (o.reqId) s.ids = [...s.ids, o.reqId].slice(-STORE_IDS_MAX)
  return { ok: true, next: s }
}
/** Ist der Empfänger „in Not“ für alle gewünschten Rohstoffe? */
export const inNeed = (have: HerdRes, give: HerdRes, lagerCap: number) => RES.every((k) => give[k] <= 0 || have[k] < lagerCap * STORE_NEED_FRACTION)

// ───────── 4. Kalender ─────────
export type K2EventKind = 'rally' | 'duel' | 'meet'
export const K2_EVENT_KINDS: K2EventKind[] = ['rally', 'duel', 'meet']
export const K2_EVENT_NAME: Record<K2EventKind, string> = { rally: 'Sammelangriff', duel: 'Herdenduell', meet: 'Treffen' }
export type K2Rsvp = 'y' | 'm' | 'n'
export interface K2Event { id: string; kind: K2EventKind; title: string; at: number; by: string; byName: string; rsvp: Record<string, K2Rsvp> }
export const K2_EVENTS_MAX = 10
export const K2_EVENT_AHEAD_MS = 30 * DAY
export const K2_EVENT_KEEP_MS = 6 * 3_600_000
export const K2_EVENT_SOON_MS = 5 * 60_000
export const isRsvp = (v: unknown): v is K2Rsvp => v === 'y' || v === 'm' || v === 'n'
export function parseEvent(raw: unknown, now: number): { kind: K2EventKind; title: string; at: number } | string {
  const o = (raw ?? {}) as Record<string, unknown>
  const kind = String(o.kind) as K2EventKind
  if (!K2_EVENT_KINDS.includes(kind)) return 'Unbekannte Terminart.'
  const at = Math.floor(num(o.at))
  if (!at || at < now + K2_EVENT_SOON_MS) return 'Der Termin muss mindestens fünf Minuten in der Zukunft liegen.'
  if (at > now + K2_EVENT_AHEAD_MS) return 'Termine liegen höchstens 30 Tage voraus.'
  const title = cleanText(o.title, 40)
  return { kind, title: title || K2_EVENT_NAME[kind], at }
}
/** Entfernt vergangene Termine (nach K2_EVENT_KEEP_MS) und sortiert nach Zeit. */
export const eventsPrune = (list: K2Event[] | undefined, now: number) => (list ?? []).filter((e) => e.at + K2_EVENT_KEEP_MS > now).sort((a, b) => a.at - b.at)
export const rsvpCount = (e: K2Event, members: readonly string[]) => {
  const c = { y: 0, m: 0, n: 0 }
  for (const [u, v] of Object.entries(e.rsvp ?? {})) if (members.includes(u) && isRsvp(v)) c[v]++
  return c
}

// ───────── 5. Umfragen ─────────
export interface K2Poll { id: string; q: string; opts: string[]; by: string; byName: string; at: number; until: number; votes: Record<string, number>; closed?: boolean }
export const K2_POLL_HOURS = 48
export const K2_POLLS_OPEN_MAX = 3
export const K2_POLLS_KEEP = 6
export function parsePoll(raw: unknown): { q: string; opts: string[] } | string {
  const o = (raw ?? {}) as Record<string, unknown>
  const q = cleanText(o.q, 80)
  if (q.length < 3) return 'Die Frage braucht mindestens 3 Zeichen.'
  if (!Array.isArray(o.opts)) return 'Gib 2 bis 4 Antworten an.'
  const opts = o.opts.map((x) => cleanText(x, 30)).filter(Boolean)
  if (opts.length < 2 || opts.length > 4 || o.opts.length > 4) return 'Gib 2 bis 4 Antworten an.'
  if (new Set(opts.map((x) => x.toLowerCase())).size !== opts.length) return 'Die Antworten müssen sich unterscheiden.'
  return { q, opts }
}
export const pollOpen = (p: K2Poll, now: number) => !p.closed && now < p.until
export function pollTally(p: K2Poll, members: readonly string[]): number[] {
  const c = p.opts.map(() => 0)
  for (const [u, i] of Object.entries(p.votes ?? {})) if (members.includes(u) && Number.isInteger(i) && i >= 0 && i < c.length) c[i]++
  return c
}
/** Behält alle offenen und die jüngsten beendeten Umfragen (höchstens K2_POLLS_KEEP). */
export function pollsPrune(list: K2Poll[] | undefined, now: number): K2Poll[] {
  const live = (list ?? []).filter((p) => pollOpen(p, now)), done = (list ?? []).filter((p) => !pollOpen(p, now) && now - p.until < 7 * DAY)
  return [...live.sort((a, b) => b.at - a.at), ...done.sort((a, b) => b.at - a.at)].slice(0, K2_POLLS_KEEP)
}

// ───────── 6. Erfolge ─────────
export interface K2Ach { key: string; name: string; desc: string; icon: string; progress: (h: HerdFull) => [number, number] }
type HerdFull = Pick<Herd, 'members' | 'memberCount'> & Partial<Pick<Herd, 'monument' | 'bossKills' | 'mothership' | 'projects'>> & { k2?: K2Doc }
const donorSum = (h: HerdFull) => Object.values(h.monument?.donors ?? {}).reduce((a, v) => a + num(v), 0)
export const K2_ACH: K2Ach[] = [
  { key: 'rally1', name: 'Erster Ruf', desc: 'Den ersten Sammelangriff starten.', icon: 'rocket', progress: (h) => [num(h.k2?.cnt?.rallies), 1] },
  { key: 'rally10', name: 'Treibjagd', desc: '10 Sammelangriffe starten.', icon: 'sword', progress: (h) => [num(h.k2?.cnt?.rallies), 10] },
  { key: 'boss1', name: 'Kolossjäger', desc: 'Einen Urkoloss besiegen.', icon: 'flame', progress: (h) => [num(h.bossKills), 1] },
  { key: 'boss10', name: 'Titanenbezwinger', desc: '10 Urkolosse besiegen.', icon: 'skull', progress: (h) => [num(h.bossKills), 10] },
  { key: 'bau5', name: 'Baumeister', desc: 'Das Herdenbauwerk auf Stufe 5 bringen.', icon: 'landmark', progress: (h) => [num(h.monument?.level), 5] },
  { key: 'bau10', name: 'Vollender', desc: 'Das Herdenbauwerk vollenden (Stufe 10).', icon: 'crown', progress: (h) => [num(h.monument?.level), 10] },
  { key: 'spende1m', name: 'Großzügige Herde', desc: '1 Mio. Punkte ins Herdenbauwerk spenden.', icon: 'gem', progress: (h) => [donorSum(h), 1_000_000] },
  { key: 'mother1', name: 'Mutterschiff erwacht', desc: 'Das Herden-Mutterschiff bauen.', icon: 'anchor', progress: (h) => [num(h.mothership?.level), 1] },
  { key: 'mother5', name: 'Flaggschiff', desc: 'Das Mutterschiff auf Stufe 5 ausbauen.', icon: 'star', progress: (h) => [num(h.mothership?.level), 5] },
  { key: 'proj5', name: 'Projektmeister', desc: 'Ein Herdenprojekt auf Stufe 5 bringen.', icon: 'zap', progress: (h) => [Math.max(0, ...Object.values(h.projects ?? {}).map(num)), 5] },
  { key: 'tech10', name: 'Forscherbund', desc: 'Zusammen 10 Stufen Herdenforschung erreichen.', icon: 'compass', progress: (h) => [k2TechTotal(h), 10] },
  { key: 'store100k', name: 'Vorratskammer', desc: '100.000 Rohstoffe ins Herdenlager legen.', icon: 'shield', progress: (h) => [num(h.k2?.cnt?.stored), 100_000] },
  { key: 'full', name: 'Volle Herde', desc: `${HERD_MAX_MEMBERS} Mitglieder in einer Herde.`, icon: 'heart', progress: (h) => [num(h.memberCount), HERD_MAX_MEMBERS] },
]
export const achDone = (a: K2Ach, h: HerdFull) => { const [c, m] = a.progress(h); return c >= m }
/** Erfolge, die erreicht, aber noch nicht eingetragen sind. */
export const achNew = (h: HerdFull): string[] => K2_ACH.filter((a) => !h.k2?.ach?.[a.key] && achDone(a, h)).map((a) => a.key)
export const achUnlocked = (h: HerdFull): K2Ach[] => K2_ACH.filter((a) => !!h.k2?.ach?.[a.key])

// ───────── 7. Aushang ─────────
export const K2_RECRUIT_ACT = ['low', 'mid', 'high'] as const
export const K2_RECRUIT_GOAL = ['relax', 'build', 'fight', 'trade'] as const
export type K2Act = typeof K2_RECRUIT_ACT[number]
export type K2Goal = typeof K2_RECRUIT_GOAL[number]
export const K2_ACT_NAME: Record<K2Act, string> = { low: 'Ruhig', mid: 'Regelmäßig', high: 'Sehr aktiv' }
export const K2_GOAL_NAME: Record<K2Goal, string> = { relax: 'Entspannt spielen', build: 'Aufbauen', fight: 'Kämpfen', trade: 'Handeln' }
export interface K2Recruit { on: boolean; lang: 'de' | 'en' | 'fr'; act: K2Act; goal: K2Goal; text: string; at: number }
export function parseRecruit(raw: unknown, now: number): K2Recruit | string {
  const o = (raw ?? {}) as Record<string, unknown>
  const lang = String(o.lang), act = String(o.act), goal = String(o.goal)
  if (!['de', 'en', 'fr'].includes(lang)) return 'Unbekannte Sprache.'
  if (!(K2_RECRUIT_ACT as readonly string[]).includes(act)) return 'Unbekannte Aktivität.'
  if (!(K2_RECRUIT_GOAL as readonly string[]).includes(goal)) return 'Unbekanntes Ziel.'
  return { on: o.on === true, lang: lang as K2Recruit['lang'], act: act as K2Act, goal: goal as K2Goal, text: cleanText(o.text, 120), at: now }
}
/** Passung eines Aushangs zu den Wünschen eines Spielers (höher = besser; -1 = nicht anzeigen). */
export function adScore(h: Pick<Herd, 'memberCount' | 'newbie'> & { k2?: K2Doc }, pref: { lang: string; goal?: K2Goal | '' }): number {
  const a = h.k2?.recruit
  if (!a?.on || h.newbie || h.memberCount >= HERD_MAX_MEMBERS) return -1
  return (a.lang === pref.lang ? 3 : 0) + (pref.goal && a.goal === pref.goal ? 2 : 0) + (h.memberCount >= 5 ? 1 : 0)
}

// ───────── 8. Kartenziel ─────────
export interface K2Target { id: string; label: string; by: string; at: number }

// ───────── 9. Wochenbericht ─────────
export interface K2Report { week: string; pts: number; target: number; top: { name: string; pts: number }[]; ach: string[]; monument: number; done: boolean }
export const prevWeekId = (now: number) => weekId(now - WEEK)
/** Anfang der Woche von `now` (Montag 00:00 MEZ), gleiche Rechnung wie in sternenruf.ts. */
const weekStart = (now: number) => { const epoch = Date.UTC(2024, 0, 1) - 3_600_000; return epoch + Math.floor((now - epoch) / WEEK) * WEEK }
/** Bericht der Vorwoche aus dem Wochenziel (liegt noch im Dokument, solange diese Woche niemand beigetragen hat). */
export function buildReport(h: HerdFull & Pick<Herd, 'memberNames'> & Partial<Pick<Herd, 'goal'>>, now: number): K2Report | null {
  const wk = prevWeekId(now), g = h.goal
  if (!g || g.week !== wk) return null
  const top = Object.entries(g.by ?? {}).filter(([u, v]) => h.members.includes(u) && v > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([u, v]) => ({ name: h.memberNames[u] ?? '?', pts: v }))
  const from = weekStart(now) - WEEK, to = weekStart(now)
  const ach = Object.entries(h.k2?.ach ?? {}).filter(([, t]) => t >= from && t < to).map(([k]) => k)
  const target = goalTarget(h.memberCount)
  return { week: wk, pts: g.pts, target, top, ach, monument: num(h.monument?.level), done: g.pts >= target }
}
/** Bericht der Vorwoche: live aus dem Wochenziel oder aus dem gespeicherten Abzug. */
export function weeklyReport(h: HerdFull & Pick<Herd, 'memberNames'> & Partial<Pick<Herd, 'goal'>>, now: number): K2Report | null {
  return buildReport(h, now) ?? (h.k2?.rep?.week === prevWeekId(now) ? h.k2.rep : null)
}
export type { HerdK2 }
