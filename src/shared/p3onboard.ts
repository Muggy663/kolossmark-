// v0.105 Paket p3 (Einstieg und Bindung): reine Logik für Iria-Einweisung, Tag-2-Brief, Mentor-Vorschläge,
// Neulingsbucht und Rückkehrer-Paket. Client und Server nutzen dieselben Regeln.
import { baseProduction, capacity, type Resources } from './economy'

// ───────── Iria begleitet die ersten Schritte ─────────
/** Ein bis zwei kurze Sätze je Einweisungsschritt (gleiche Reihenfolge wie in TutorialOverlay.vue). */
export const IRIA_STEPS: string[] = [
  'Hörst du mich? Fang beim Erz an, alles andere wächst daraus.',
  'Das sind deine Vorräte. Sie fließen auch, wenn du schläfst, nur das Lager hat einen Boden.',
  'Das ist die Stadt auf dem Rücken deines Kolosses. Jedes Modul, das du baust, spürt er.',
  'Seraph-7. Dort ziehen die Kolosse ihre Bahnen, die grauen sind wild und noch niemandes Beute.',
  'Die Missionen sind mein Faden für dich. Verirrst du dich, sagt dir die Karte „Was jetzt?“, was fehlt.',
]
/** Erklärvideo je Einweisungsschritt (Schlüssel aus public/vid/manifest.json). */
export const STEP_VIDEO: Record<number, string> = { 0: 'tut-bauen', 3: 'tut-karte' }
/** Erklärvideo je neuem Tab (für die Tab-Info, wenn ein Bereich erscheint). */
export const TAB_VIDEO: Record<string, string> = { werft: 'tut-zuechten', flotten: 'tut-angriff' }

// ───────── Tag-2-Brief ─────────
const DAY = 86_400_000
/** Kalendertag in Ortszeit als Zahl (für „am zweiten Kalendertag“). */
export function localDayNo(t: number, offsetMin = new Date(t).getTimezoneOffset()): number {
  return Math.floor((t - offsetMin * 60_000) / DAY)
}
/** Soll der Tag-2-Brief erscheinen? Ab dem Kalendertag nach der Kontoerstellung (bis Tag 3), nur einmal. */
export function dayTwoDue(joinedAt: number | undefined, now: number, seen: boolean, offsetMin?: number): boolean {
  if (seen || !joinedAt || joinedAt > now) return false
  const d = localDayNo(now, offsetMin) - localDayNo(joinedAt, offsetMin)
  return d >= 1 && d <= 3
}
type Levels = Record<string, number>
/** Wie viele Bauten sind seit dem Schnappschuss um Stufen gewachsen (Stufen insgesamt, Gebäude einzeln)? */
export function levelDiff(before: Levels | null | undefined, after: Levels): { levels: number; buildings: string[] } {
  if (!before) return { levels: 0, buildings: [] }
  const buildings: string[] = []
  let levels = 0
  for (const k of Object.keys(after)) {
    const d = (after[k] ?? 0) - (before[k] ?? 0)
    if (d > 0) { levels += d; buildings.push(k) }
  }
  return { levels, buildings }
}
/** Geschätzte Produktion in `ms` Abwesenheit: nie mehr, als ins Lager passt. */
export function overnightProduction(buildings: Levels, ms: number): Resources {
  const prod = baseProduction(buildings as never)
  const cap = capacity(buildings.lager ?? 1)
  const h = Math.max(0, ms) / 3_600_000
  const f = (k: 'erz' | 'kristall' | 'plasma') => Math.max(0, Math.min(Math.round(prod[k] * h), cap))
  return { erz: f('erz'), kristall: f('kristall'), plasma: f('plasma') }
}
export interface DayTwoFacts {
  hours: number
  produced: Resources
  /** null = unbekannt (kein Schnappschuss vom letzten Besuch auf diesem Gerät) */
  levels: number | null
  raidsWon: number; raidsLost: number; defWon: number; defLost: number; scoutedBy: number
}
/** Absätze des Briefs von Kira Vell. `n` formatiert Zahlen (Sprache des Spielers). */
export function dayTwoParagraphs(f: DayTwoFacts, n: (x: number) => string): string[] {
  const out: string[] = []
  const h = Math.max(1, Math.round(f.hours))
  out.push(`Du warst ${h} Stunden weg. Der Koloss hat in der Zeit gefördert: ungefähr ${n(f.produced.erz)} Erz, ${n(f.produced.kristall)} Kristall und ${n(f.produced.plasma)} Plasma.`)
  if (f.levels === null) { /* unbekannt: nichts behaupten */ }
  else if (f.levels > 0) out.push(f.levels === 1 ? 'Ein Bau ist fertig geworden.' : `${f.levels} Ausbaustufen sind fertig geworden.`)
  else out.push('Kein Bau ist fertig geworden. Gib ihm heute einen neuen Auftrag, damit die Werkstatt nicht leer läuft.')
  const att = f.defWon + f.defLost
  if (att > 0) out.push(`Auf dich gab es ${att} ${att === 1 ? 'Angriff' : 'Angriffe'}: ${f.defWon} abgewehrt, ${f.defLost} verloren.`)
  else if (f.scoutedBy > 0) out.push(`Man hat dich ${f.scoutedBy}-mal ausspioniert, angegriffen hat niemand.`)
  else out.push('Angegriffen hat dich niemand. Die Nacht war ruhig.')
  if (f.raidsWon + f.raidsLost > 0) out.push(`Deine Raubzüge: ${f.raidsWon} gewonnen, ${f.raidsLost} verloren.`)
  return out
}
export const dayTwoSpeech = (paras: string[]) => `Guten Morgen, Kommandant. ${paras.join(' ')}`

// ───────── Rückkehrer-Paket nach 7 Tagen Pause ─────────
export const RETURN_MIN_MS = 7 * DAY
export const RETURN_CHRONIT = 10
/** Das Paket entspricht dieser Zahl Stunden Grundproduktion, höchstens ein Viertel des Lagers je Rohstoff. */
export const RETURN_HOURS = 6
export interface ReturnPack { chronit: number; res: Resources }
export function returnPackFor(buildings: Levels): ReturnPack {
  const prod = baseProduction(buildings as never)
  const cap = Math.floor(capacity(buildings.lager ?? 1) / 4)
  const f = (k: 'erz' | 'kristall' | 'plasma') => Math.max(0, Math.min(Math.round(prod[k] * RETURN_HOURS), cap))
  return { chronit: RETURN_CHRONIT, res: { erz: f('erz'), kristall: f('kristall'), plasma: f('plasma') } }
}
/** Neue Pause erkannt? Dann wird ein offenes Paket für genau diese Pause vorgemerkt. */
export function newReturnMark(prevSessionAt: number | undefined, now: number): { since: number; claimed: false } | null {
  if (!prevSessionAt || now - prevSessionAt < RETURN_MIN_MS) return null
  return { since: prevSessionAt, claimed: false }
}
/** Changelog-Punkte seit `sinceMs` (Datum des Eintrags nach dem letzten Besuch), neueste zuerst, höchstens `max`. */
export function changelogSince(entries: { version: string; date: string; items: string[] }[], sinceMs: number, max = 6): { version: string; text: string }[] {
  const out: { version: string; text: string }[] = []
  const sinceDay = new Date(sinceMs).toISOString().slice(0, 10)
  for (const e of entries) {
    if (e.date <= sinceDay) continue
    for (const it of e.items) { if (out.length < max) out.push({ version: e.version, text: it }) }
  }
  return out
}
export function herdLogSince(log: { at: number; text: string }[] | undefined, sinceMs: number, max = 3): { at: number; text: string }[] {
  return (log ?? []).filter((l) => l.at > sinceMs).sort((a, b) => b.at - a.at).slice(0, max)
}

// ───────── Mentor-Vorschläge ─────────
export const MENTOR_SUGGEST_MAX_HERZ = 5
export const MENTOR_CACHE_MS = 60 * 60_000
export interface MentorCand { uid: string; name: string; herz: number; free: number }
/** Wählt bis zu `n` Vorschläge: nicht man selbst, keine Schützlinge, nur freie Plätze, zufällig gemischt. */
export function pickMentors(list: MentorCand[], me: string, own: string[], n = 3, rnd: () => number = Math.random): MentorCand[] {
  const pool = list.filter((c) => c.uid !== me && !own.includes(c.uid) && c.free > 0)
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
  return pool.slice(0, n)
}
export function mentorEligibleMentee(herz: number, joinedAt: number | undefined, hasMentor: boolean, now: number, windowMs: number): boolean {
  return !hasMentor && herz <= MENTOR_SUGGEST_MAX_HERZ && !!joinedAt && now - joinedAt <= windowMs
}

// ───────── Neulingsbucht ─────────
export const BAY_PREFIX = 'neulingsbucht-'
export const BAY_COUNT = 10
export const BAY_DAYS = 3
export const BAY_MAX_HERZ = 5
export const BAY_SIGNUP_DAYS = 14
export const BAY_LEADER = 'p3-bay'
export const isBayId = (id: string | null | undefined) => !!id && id.startsWith(BAY_PREFIX)
export const bayId = (i: number) => `${BAY_PREFIX}${i}`
export function bayEligible(p: { herz: number; joinedAt?: number; herdId?: string | null; used?: boolean }, now: number): string | null {
  if (p.herdId) return 'Du bist bereits in einer Herde.'
  if (p.used) return 'Die Neulingsbucht kannst du nur einmal besuchen.'
  if (p.herz > BAY_MAX_HERZ) return `Die Neulingsbucht ist für Kommandanten bis Kolossherz ${BAY_MAX_HERZ}.`
  if (!p.joinedAt || now - p.joinedAt > BAY_SIGNUP_DAYS * DAY) return `Die Neulingsbucht steht in den ersten ${BAY_SIGNUP_DAYS} Tagen offen.`
  return null
}
export const bayExpired = (until: number | undefined, now: number) => !!until && now >= until
/** Erste Bucht mit freiem Platz (members = Mitgliederzahl je Bucht, null = noch nicht angelegt). */
export function pickBay(counts: (number | null)[], max: number): number {
  for (let i = 0; i < counts.length; i++) if ((counts[i] ?? 0) < max) return i + 1
  return -1
}
