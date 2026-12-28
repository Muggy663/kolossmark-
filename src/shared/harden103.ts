// Kleine reine Helfer für Härtung, Kosten und Schutz der Cloud Functions (v0.103, Paket q5). Testbar ohne Firebase.
import { CLAIM_CALL_LIMITS } from './harden104r6'

// ───────── Aufruf-Bremse je Funktion ─────────
/** Allgemeine Grenze: Aufrufe je Spieler in 10 Sekunden (alle Funktionen zusammen). */
export const DEFAULT_CALL_LIMIT = 40
/**
 * Strengere Grenzen je Funktion (Aufrufe je Spieler, Funktion und 10 Sekunden). Schlüssel sind kleingeschrieben, so heißt der Dienst in Cloud Run (`K_SERVICE`).
 * Gedacht für teure Rechnungen (Turmkampf simuliert bis zu zehn Kämpfe), Wertübertragungen und Kontoaktionen.
 */
export const CALL_LIMITS: Record<string, number> = {
  towerfight: 8, claimminigame: 4, p10startround: 6, createoffer: 10, bidoffer: 12, acceptoffer: 12, setmentor: 3, claimmentor: 6,
  deletemyaccount: 2, exportmydata: 3, registerpush: 6, joinworld: 4, challengepirates: 4, sonarscan: 20, claimdailypuzzle: 6, setdefformation: 10, p7friendgift: 4, p7friendrequest: 5, p7duelchallenge: 3, p7duelstatus: 6, p7duelclaim: 4, p9ordercreate: 8, p9ordertake: 10, p9ordercancel: 10, p9orderlist: 15, p9setspec: 3, p9nightadd: 8, p9nightremove: 10, p9pushpref: 6, k2tech: 6, k2store: 10, k2event: 12, k2poll: 12, k2perms: 6, k2recruit: 6, k2target: 8, k2achieve: 6,
  ...CLAIM_CALL_LIMITS,
}
export const callLimit = (fn: string | undefined): number => CALL_LIMITS[String(fn ?? '').toLowerCase()] ?? DEFAULT_CALL_LIMIT
/** Wie viele Sekunden bis wieder ein Aufruf frei ist (mindestens 1). `list` ist das Fenster inklusive des abgelehnten Aufrufs. */
export function retryAfterSec(list: number[], now: number, windowMs: number, limit: number): number {
  const live = list.filter((t) => now - t < windowMs)
  if (live.length <= limit) return 1
  // Der Aufruf wird frei, sobald genug alte Einträge aus dem Fenster fallen: der (len - limit)-te älteste bestimmt den Zeitpunkt
  const idx = Math.max(0, live.length - limit - 1)
  const t0 = live[idx] ?? now
  return Math.max(1, Math.ceil((t0 + windowMs - now) / 1000))
}
export const rateLimitText = (sec: number) => `Etwas langsamer, Kommandant – bitte warte ${sec} s.`

// ───────── Löschen und Aufräumen in Runden ─────────
/** Teilt eine Liste in Stücke (Firestore-Stapel erlauben höchstens 500 Schreibvorgänge). */
export function chunk<T>(list: readonly T[], size: number): T[][] {
  const n = Math.max(1, Math.floor(size))
  const out: T[][] = []
  for (let i = 0; i < list.length; i += n) out.push(list.slice(i, i + n))
  return out
}
/**
 * Holt Stapel, bis keiner mehr voll ist oder die Rundengrenze erreicht ist (verhindert endlose Schleifen bei Dokumenten, die sich nicht löschen lassen).
 * `fetch` liefert höchstens `batchSize` Einträge, `handle` entfernt sie. Gibt die Zahl der bearbeiteten Einträge zurück.
 */
export async function drainQuery<T>(fetch: () => Promise<T[]>, handle: (batch: T[]) => Promise<void>, batchSize: number, maxRounds = 20): Promise<number> {
  let total = 0
  for (let round = 0; round < maxRounds; round++) {
    const batch = await fetch()
    if (!batch.length) break
    await handle(batch)
    total += batch.length
    if (batch.length < batchSize) break
  }
  return total
}

// ───────── Eingaben prüfen ─────────
/** Punktzahl eines Minispiels aus Client-Daten: nur echte Zahlen (kein Text, kein Boolean), ganzzahlig abgerundet; sonst null. */
export function cleanScore(raw: unknown, max: number): number | null {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > max) return null
  return Math.floor(raw)
}
/** Push-Token (FCM): nur Zeichen, die Tokens tatsächlich enthalten. Alles andere landet nicht im Spielerdokument. */
export const isPushToken = (v: unknown): v is string => typeof v === 'string' && v.length >= 20 && v.length <= 4096 && /^[A-Za-z0-9_:.\-]+$/.test(v)
/** Mehrere Meldungen an dieselbe Person zusammenfassen: höchstens `perUid` je Empfänger und Lauf (spart Lesezugriffe und Spam). Reihenfolge bleibt. */
export function capPushes<T extends { uid: string }>(list: readonly T[], perUid = 3): T[] {
  const seen = new Map<string, number>()
  const out: T[] = []
  for (const p of list) {
    const n = seen.get(p.uid) ?? 0
    if (n >= perUid) continue
    seen.set(p.uid, n + 1)
    out.push(p)
  }
  return out
}

// ───────── Piraten herausfordern ─────────
/** Mindestabstand zwischen zwei freiwilligen Herausforderungen. */
export const PIRATE_CHALLENGE_GAP_MS = 6 * 3_600_000
/** Wie lange (ms) die Herausforderung noch gesperrt ist. Gilt auch in der Transaktion, damit zwei gleichzeitige Aufrufe nicht zwei Flotten starten. */
export const challengeLeftMs = (lastPirateAt: number | undefined, now: number) => Math.max(0, (lastPirateAt ?? 0) + PIRATE_CHALLENGE_GAP_MS - now)

// ───────── Mentoren ─────────
/** Mentor-Konto muss schon so alt sein (verhindert frisch angelegte Zweitkonten als Mentoren). Ohne Angabe gilt das Konto als alt. */
export const MENTOR_MIN_ACCOUNT_AGE_MS = 10 * 86_400_000
export const mentorOldEnough = (joinedAt: number | undefined, now: number) => typeof joinedAt !== 'number' || now - joinedAt >= MENTOR_MIN_ACCOUNT_AGE_MS
/** Schützlinge, die es nicht mehr gibt oder die einen anderen Mentor haben (halten sonst einen Platz von MENTOR_MAX besetzt). */
export function staleMentees(ids: readonly string[], live: ReadonlySet<string>): string[] {
  return ids.filter((id) => !live.has(id))
}

// ───────── Abrechnungen und Betrieb ─────────
/** Ist die Woche `week` ("w154") schon vorbei? Admin-Abrechnung darf keine laufende Woche vorzeitig schließen (danach wäre sie als bezahlt markiert). */
export const weekOver = (week: string, currentWeek: string) => /^w\d{1,5}$/.test(week) && Number(week.slice(1)) < Number(currentWeek.slice(1))
/** Ist der Monat `season` ("s2027-01") schon vorbei? Formate sind gleich lang, der Textvergleich genügt. */
export const seasonOver = (season: string, currentSeason: string) => /^s\d{4}-\d{2}$/.test(season) && season < currentSeason
/** Tagesgrenze für Aufrufe: ganze Zahl zwischen 1000 und 5 Millionen (ein Tippfehler soll die Kostenbremse nicht abschalten). */
export const validDailyLimit = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 1000 && v <= 5_000_000
