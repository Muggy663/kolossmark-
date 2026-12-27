// Geplanter Welt-Wipe („neues Zeitalter“): Zeitpunkt, Datumsschutz und Ankündigung. Reine Logik, von Server und Client genutzt.

/** 31.12.2026, 23:59 Uhr Berlin (MEZ = UTC+1, also 22:59 UTC). */
export const WIPE_AT = Date.UTC(2026, 11, 31, 22, 59, 0)
/** Wie lange nach dem Zeitpunkt der Wipe noch starten bzw. fortgesetzt werden darf (Wiederholung nach Fehlern). */
export const WIPE_WINDOW_MS = 6 * 3_600_000
/** Ab wann vorher die Ankündigung im Spiel erscheint. */
export const WIPE_ANNOUNCE_MS = 7 * 86_400_000
/** Ehrentitel für alle, die beim Wipe dabei waren. */
export const WIPE_TITLE = 'Pionier'
export const WIPE_TITLE_STAT = 'pionier'
/** Ordner der Sicherung im Speicher. */
export const wipeBackupPath = (at: number) => `backups/wipe-${new Date(at + 3_600_000).toISOString().slice(0, 10)}`

/** Öffentlicher Hinweis (world/seraph7/meta/wipe), von allen lesbar. */
export interface WipeNotice { enabled: boolean; at: number; doneAt?: number | null }

/**
 * Datumsschutz: Der Wipe darf nur laufen, wenn jetzt genau im Fenster [at, at + 6 h] liegt
 * und `at` der fest einprogrammierte Zeitpunkt ist. Jedes andere Datum oder Jahr ist ein Nichtstun.
 */
export function wipeWindowOpen(now: number, at: number = WIPE_AT): boolean {
  return at === WIPE_AT && now >= at && now < at + WIPE_WINDOW_MS
}

/** Soll die Ankündigung gezeigt werden? Aktiv geschaltet, noch nicht erledigt, ab 7 Tage vorher bis kurz nach dem Zeitpunkt. */
export function wipeAnnounced(n: WipeNotice | null | undefined, now: number): boolean {
  if (!n || !n.enabled || n.doneAt) return false
  return now >= n.at - WIPE_ANNOUNCE_MS && now < n.at + WIPE_WINDOW_MS
}

/** Restzeit bis zum Wipe als Teile (Tage, Stunden, Minuten); alles 0, wenn der Zeitpunkt erreicht ist. */
export function wipeCountdown(at: number, now: number): { d: number; h: number; m: number; over: boolean } {
  const ms = Math.max(0, at - now)
  return { d: Math.floor(ms / 86_400_000), h: Math.floor(ms / 3_600_000) % 24, m: Math.floor(ms / 60_000) % 60, over: at - now <= 0 }
}
