// Kleine reine Helfer für Eingaben, Logs und Kosten der Cloud Functions (v0.104, Paket r6). Testbar ohne Firebase.
import { MAX_ID_LEN } from './guards'

// ───────── Eingaben prüfen ─────────
/** Kennung oder Schlüssel aus Client-Daten: nur Text, höchstens `max` Zeichen, keine Steuerzeichen. Sonst ''. (Ein leerer Wert führt bei Aufrufern zur Meldung „unbekannt“.) */
export function boundedKey(raw: unknown, max = MAX_ID_LEN): string {
  if (typeof raw !== 'string' || raw.length > max) return ''
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001F\u007F]/.test(raw)) return ''
  return raw
}

/**
 * Ganze Zahl aus Client-Daten. Erlaubt sind echte Zahlen und reine Ziffernfolgen („12“, „-3“).
 * Abgelehnt werden NaN, Infinity, Dezimalzahlen, leerer Text, Wahrheitswerte, Listen und Objekte (Number([5]) wäre 5, Number(true) wäre 1).
 */
export function strictInt(raw: unknown, min: number, max: number): number | null {
  let n: number
  if (typeof raw === 'number') n = raw
  else if (typeof raw === 'string' && /^-?\d{1,15}$/.test(raw)) n = Number(raw)
  else return null
  if (!Number.isSafeInteger(n) || n < min || n > max) return null
  return n
}

/** Wahr, wenn `key` ein eigener Schlüssel von `obj` ist („constructor“ und „toString“ zählen nicht). */
export const hasOwnKey = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key)

/** Wochenkennung „w123“ (1 bis 5 Ziffern) oder null. */
export function weekKey(raw: unknown): string | null {
  return typeof raw === 'string' && /^w\d{1,5}$/.test(raw) ? raw : null
}

/** Monatskennung „s2027-01“ oder null (Monat 01 bis 12). */
export function seasonKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const m = /^s(\d{4})-(\d{2})$/.exec(raw)
  if (!m) return null
  const month = Number(m[2])
  return month >= 1 && month <= 12 ? raw : null
}

/** Spielername als Suchschlüssel (klein, getrimmt) oder null, wenn er nie gültig sein kann (verhindert Pfade wie „a/b“ in `names/…`). */
export function nameLookup(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 60) return null
  const s = raw.trim().toLowerCase()
  return /^[a-z0-9äöüß _-]{3,20}$/.test(s) ? s : null
}

/** E-Mail-Adresse für Admin-Abfragen: klein, getrimmt, höchstens 254 Zeichen, ein „@“ mit Punkt dahinter. Sonst null. */
export function cleanEmail(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 300) return null
  const s = raw.trim().toLowerCase()
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null
}

/** Liste von Texten aus Client-Daten: nur Texte, ohne Doppelte, höchstens `max` Einträge, jeder höchstens `maxLen` Zeichen lang. */
export function uniqueStrings(raw: unknown, max: number, maxLen = MAX_ID_LEN): string[] {
  if (!Array.isArray(raw)) return []
  const out = new Set<string>()
  for (const x of raw) {
    const k = boundedKey(x, maxLen)
    if (k) out.add(k)
    if (out.size >= max) break
  }
  return [...out]
}

/** Hat eine Gutschrift überhaupt einen Inhalt? (Eine leere Gutschrift würde nur ein Dokument und eine Nachricht erzeugen.) */
export const hasAnyAmount = (g: Record<string, number>): boolean => Object.values(g).some((v) => v > 0)

// ───────── Logs ohne personenbezogene Daten ─────────
/** Kurze, nicht umkehrbare Kennung für Logs („u3f9a1c2e“). Dieselbe Eingabe ergibt dieselbe Kennung, so lassen sich Fehler eines Kontos trotzdem verfolgen. */
export function logId(id: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return 'u' + h.toString(16).padStart(8, '0')
}

/** Entfernt E-Mail-Adressen, Konto-Kennungen (28 Zeichen) und Dokumentpfade mit Kennungen aus einem Text. */
export function redactForLog(text: string): string {
  return text
    .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[mail]')
    .replace(/\b(players|names|fleets|market|herds|reports|feedback|colossi|outposts)\/[^\s/'",)]+/g, '$1/[id]')
    .replace(/\b[A-Za-z0-9]{28}\b/g, '[uid]')
}

/** Fehler für das Log: Code und gekürzte, bereinigte Meldung statt des ganzen Objekts (das Pfade und Kennungen enthalten kann). */
export function logErr(e: unknown): string {
  const x = (e ?? {}) as { code?: unknown; name?: unknown; message?: unknown }
  const head = String(x.code ?? x.name ?? 'Fehler').slice(0, 60)
  const msg = typeof x.message === 'string' ? x.message : typeof e === 'string' ? e : ''
  return `${head}: ${redactForLog(msg).slice(0, 300)}`
}

// ───────── Kosten und Laufzeit ─────────
/** Arbeitet eine Liste in Gruppen ab: innerhalb einer Gruppe gleichzeitig, die Gruppen nacheinander. Gibt die Ergebnisse in Eingabereihenfolge zurück. */
export async function mapInChunks<T, R>(items: readonly T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const n = Math.max(1, Math.floor(size) || 1)
  const out: R[] = []
  for (let i = 0; i < items.length; i += n) out.push(...(await Promise.all(items.slice(i, i + n).map(fn))))
  return out
}

/** Zusätzliche Aufruf-Grenzen (Aufrufe je Spieler, Funktion und 10 Sekunden) für Einlöse- und Admin-Aktionen. Schlüssel klein, wie `K_SERVICE`. */
export const CLAIM_CALL_LIMITS: Record<string, number> = {
  claimstreakmilestone: 6, buytraderoffer: 6, claimseason: 10, claimruf: 8, claimcareer: 10, claimquest: 20, claimdaily: 20,
  startdive: 6, submitfeedback: 4, adminsetfeedback: 20, admingrant: 10, adminsettester: 6,
}
