// Kolossgesang: Ab Kolossherz 5 singt der Koloss einmal am Tag eines von drei Liedern.
// Der Gesang steht am öffentlichen Koloss (alle sehen ihn auf der Karte) und wirkt nur für eine Weile.
//  - Ruf:        eigene Flotten starten 20 % schneller, Verstärkung der Herde fliegt 50 % schneller zu dir
//  - Verwirrung: Angreifer, die bei dir einschlagen, kämpfen mit 15 % weniger Angriffskraft
//  - Lockung:    Siege über wilde Kolosse bringen 25 % mehr Beute
// Kostet nur Plasma, kein Chronit (kein Vorteil für Geld).
import { HOUR } from './world'

export type SongKey = 'ruf' | 'wirr' | 'lock'
export const SONG_KEYS: SongKey[] = ['ruf', 'wirr', 'lock']
export const SONG_MIN_HERZ = 5
/** Nach dem Beginn eines Liedes dauert es so lange bis zum nächsten. */
export const SONG_COOLDOWN = 20 * HOUR

export interface SongDef { key: SongKey; name: string; icon: string; color: string; hours: number; desc: string }
export const SONGS: Record<SongKey, SongDef> = {
  ruf: { key: 'ruf', name: 'Lied des Rufes', icon: '📯', color: '#7fe3ff', hours: 3, desc: 'Deine Flotten starten 20 % schneller. Verstärkung deiner Herde fliegt 50 % schneller zu dir.' },
  wirr: { key: 'wirr', name: 'Lied der Verwirrung', icon: '🌀', color: '#a99bff', hours: 6, desc: 'Angreifer, die in dieser Zeit bei deinem Koloss einschlagen, kämpfen mit 15 % weniger Angriffskraft.' },
  lock: { key: 'lock', name: 'Lied der Lockung', icon: '🎶', color: '#ffd76a', hours: 3, desc: 'Siege über wilde Kolosse bringen 25 % mehr Beute.' },
}
export const SONG_RUF_SPEED = 1.2
export const SONG_RUF_ALLY_SPEED = 1.5
export const SONG_WIRR_ATTACK = 0.85
export const SONG_LOCK_LOOT = 1.25

/** Plasmakosten: 400 je Kolossherz-Stufe. */
export const songCost = (herz: number) => 400 * Math.max(1, herz)

/** `from`: Beginn des Liedes. Kämpfe werden zum Einschlagzeitpunkt gewertet, ein später angestimmtes Lied zählt dafür nicht. */
export interface SongState { key: SongKey; until: number; readyAt: number; from?: number }
export const isSongKey = (x: unknown): x is SongKey => x === 'ruf' || x === 'wirr' || x === 'lock'
/** Singt der Koloss zum Zeitpunkt t gerade dieses Lied (oder irgendeines, ohne key)? */
export function songActive(c: { song?: SongState | null } | null | undefined, t: number, key?: SongKey): boolean {
  const s = c?.song
  return !!s && (s.from ?? 0) <= t && s.until > t && (key == null || s.key === key)
}
export const songReady = (c: { song?: SongState | null } | null | undefined, now: number) => (c?.song?.readyAt ?? 0) <= now
/** Neuer Gesangszustand ab jetzt. */
export const startSong = (key: SongKey, now: number): SongState => ({ key, from: now, until: now + SONGS[key].hours * HOUR, readyAt: now + SONG_COOLDOWN })

/** Tempo beim Flottenstart: eigener Ruf, dazu Ruf des Ziels bei Verstärkung. */
export function songSpeed(own: { song?: SongState | null } | null | undefined, target: { song?: SongState | null } | null | undefined, defend: boolean, t: number): number {
  return (songActive(own, t, 'ruf') ? SONG_RUF_SPEED : 1) * (defend && songActive(target, t, 'ruf') ? SONG_RUF_ALLY_SPEED : 1)
}
