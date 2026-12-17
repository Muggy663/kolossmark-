// Winterschlaf und Archiv: Spieler, die lange nicht mehr kommen, belegen die Karte nicht dauerhaft.
//  - ab 14 Tagen ohne Anmeldung: Winterschlaf (Tarnnebel: unsichtbar, nicht angreifbar, 25 % Produktion)
//  - ab 90 Tagen: Archiv (Koloss und Name verschwinden von der Karte, der Spielstand bleibt gespeichert)
//  - beim nächsten Login wacht der Koloss auf bzw. wird wiederhergestellt, mit kurzem Neulingsschutz
import { HOUR } from './world'

export const DAY = 24 * HOUR
export const HIBERNATE_AFTER = 14 * DAY
export const ARCHIVE_AFTER = 90 * DAY
/** Endgültige Löschung eines archivierten Kontos (Datenschutz: keine unbegrenzte Speicherung). */
export const PURGE_AFTER_ARCHIVE = 365 * DAY
/** Schutz nach dem Aufwachen und nach der Wiederherstellung. */
export const WAKE_PROTECTION = 1 * DAY
export const RESTORE_PROTECTION = 3 * DAY

export type DormantStage = 'active' | 'sleep' | 'archive'
/** Zeitpunkt der letzten Anmeldung (Sitzung), sonst Beitritt, sonst letzte Berechnung. */
export const lastSeenOf = (p: { session?: { at?: number } | null; joinedAt?: number; lastUpdate?: number }) => p.session?.at ?? p.joinedAt ?? p.lastUpdate ?? 0
export function dormantStage(lastSeen: number, now: number): DormantStage {
  const idle = now - lastSeen
  return idle >= ARCHIVE_AFTER ? 'archive' : idle >= HIBERNATE_AFTER ? 'sleep' : 'active'
}
/** Name für die Wiederherstellung, falls der alte inzwischen vergeben ist (höchstens 20 Zeichen). */
export const altName = (name: string, n: number) => `${name.slice(0, 17)}${String(n).padStart(2, '0')}`.slice(0, 20)
