// Lager-Warnung per Push (v0.105, Paket p9). Reine Regeln, testbar ohne Firebase.
export const STORAGE_WARN_LEAD_MS = 60 * 60_000
/** Mindestabstand: Pro Füllung höchstens eine Meldung. Ein neuer Füllstand muss mindestens so viel später liegen als die letzte Meldung. */
export const STORAGE_WARN_GAP_MS = 6 * 3_600_000
export const STORAGE_WARN_TITLE = '📦 Lager bald voll'
export const STORAGE_WARN_BODY = 'Dein Lager läuft in weniger als einer Stunde über. Gib Rohstoffe aus oder baue das Frachtgewölbe aus, bevor etwas verdunstet.'

export interface StorageWarnDoc { fullAt?: number; fullPushedAt?: number; p9PushOff?: boolean; pushTokens?: string[] }
/** Soll jetzt eine Meldung raus? Lager noch nicht voll, in der nächsten Stunde voll, nicht abgeschaltet, ein Gerät registriert, nicht schon für diese Füllung gemeldet. */
export function storageWarnDue(p: StorageWarnDoc, now: number): boolean {
  const at = p.fullAt ?? 0
  if (!at || at <= now || at > now + STORAGE_WARN_LEAD_MS) return false
  if (p.p9PushOff) return false
  if (!p.pushTokens?.length) return false
  return (p.fullPushedAt ?? 0) < at - STORAGE_WARN_GAP_MS
}
