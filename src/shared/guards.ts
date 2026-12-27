// Kleine, reine Schutzhelfer für die Cloud Functions (Eingaben prüfen, Kosten sparen). Testbar ohne Firebase.

/** Längste Kennung (Ziel, Flotte, Herkunft), die der Server aus Client-Daten annimmt. */
export const MAX_ID_LEN = 100
/** Gültige Dokument-ID aus Client-Eingaben: kein Schrägstrich, kein „.“/„..“, höchstens 128 Zeichen. */
export const isDocId = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9_-][A-Za-z0-9_:-]{0,127}$/.test(v)

/** Freitext aus dem Browser säubern: Steuerzeichen und Zeichen für Textrichtung raus, Leerzeichen zusammenfassen, kürzen. */
export function cleanText(raw: unknown, max: number): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max)
}

/** Kleiner Zwischenspeicher mit Ablaufzeit und Obergrenze (für Abfragen, die viele Dokumente lesen). */
export class TtlCache<V> {
  private m = new Map<string, { at: number; v: V }>()
  constructor(private ttlMs: number, private maxEntries = 200) {}
  get(key: string, now: number): V | undefined {
    const e = this.m.get(key)
    if (!e) return undefined
    if (now - e.at >= this.ttlMs) { this.m.delete(key); return undefined }
    return e.v
  }
  set(key: string, v: V, now: number) {
    if (this.m.size >= this.maxEntries) {
      for (const [k, e] of this.m) if (now - e.at >= this.ttlMs) this.m.delete(k)
      // Immer noch voll: den ältesten Eintrag entfernen
      if (this.m.size >= this.maxEntries) { const first = this.m.keys().next(); if (!first.done) this.m.delete(first.value) }
    }
    this.m.set(key, { at: now, v })
  }
  get size() { return this.m.size }
}

/** Gleitendes Fenster für die Aufruf-Bremse: gibt die bereinigte Liste zurück und ob der Aufruf erlaubt ist. */
export function slidingWindow(list: number[] | undefined, now: number, windowMs: number, limit: number): { list: number[]; ok: boolean } {
  const next = (list ?? []).filter((t) => now - t < windowMs)
  next.push(now)
  return { list: next, ok: next.length <= limit }
}
/** Entfernt Einträge, die länger als `windowMs` still sind (sonst wächst der Speicher mit jedem je gesehenen Spieler). */
export function pruneWindows(m: Map<string, number[]>, now: number, windowMs: number, maxKeys = 2000) {
  if (m.size <= maxKeys) return
  for (const [k, l] of m) if (!l.length || now - l[l.length - 1] >= windowMs) m.delete(k)
}

/** Ranglisten nur neu berechnen, wenn sich etwas bewegt hat oder die letzte Berechnung alt ist (spart Lesezugriffe auf alle Spielstände). */
export const RANKINGS_MAX_AGE_MS = 2 * 3_600_000
/** Mindestabstand bei Aktivit?t: Der 15-Minuten-Zeitplan rechnet so nur etwa alle 30 Minuten neu (halbiert die Lesezugriffe auf alle Spielst?nde). */
export const RANKINGS_MIN_AGE_MS = 20 * 60_000
export function shouldRecomputeRankings(lastAt: number | null | undefined, now: number, anyActivitySince: boolean, minAgeMs = 0): boolean {
  if (!lastAt || lastAt > now) return true
  if (now - lastAt >= RANKINGS_MAX_AGE_MS) return true
  if (now - lastAt < minAgeMs) return false
  return anyActivitySince
}

/** Wie viele Flotten liest der Sonar höchstens je Abfrage, und wie lange gilt ein Ergebnis? */
export const SONAR_MAX_FLEETS = 300
export const SONAR_CACHE_MS = 15_000

/** Namen, die nach Betreiber, Spielfiguren oder Systemmeldungen aussehen, dürfen neue Konten nicht tragen (Täuschung, „Admin“-Nachrichten). */
const RESERVED_NAMES = ['admin', 'administrator', 'moderator', 'support', 'kolossmark', 'system', 'server', 'betreiber', 'gamemaster', 'nomaden', 'nomade', 'pirat', 'piraten', 'urkoloss', 'brutmutter', 'sternfresser']
const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't' }
/** Vergleichsform eines Namens: klein, ohne Leer-/Trennzeichen, Ziffern-Tausch (4dm1n → admin). */
export const nameKey = (n: string) => n.toLowerCase().replace(/[ _-]/g, '').replace(/[013457]/g, (c) => LEET[c])
/** Fehlertext, wenn ein neuer Spieler- oder Kolossname unzulässig ist, sonst null (Zeichen und Länge prüft der Server separat). */
export function nameProblem(raw: string): string | null {
  if ((raw.match(/[A-Za-zÄÖÜäöüß0-9]/g) ?? []).length < 2) return 'Der Name braucht mindestens zwei Buchstaben oder Ziffern.'
  if (RESERVED_NAMES.includes(nameKey(raw))) return 'Dieser Name ist reserviert. Bitte wähle einen anderen.'
  return null
}

/** Piraten-Abklingzeit läuft noch? (Vorab-Prüfung im Zeitplan, damit für diese Spieler keine Transaktion nötig ist.) */
export const pirateCooldownActive = (lastPirateAt: number | undefined, cooldownMs: number, now: number) => (lastPirateAt ?? 0) > now - cooldownMs