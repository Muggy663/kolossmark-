// Paket r3 (v0.104): kleine, reine Helfer für Herde, Chat und Ranglisten (Client und Server).
import { weekIndex } from './sternenruf'

const WEEK_MS = 7 * 86_400_000
// Wie in sternenruf.ts: Wochen beginnen montags 00:00 MEZ (Montag 1.1.2024 = Woche 0)
const EPOCH = Date.UTC(2024, 0, 1) - 3_600_000

/** Beginn der nächsten Woche (Montag 00:00 MEZ). Dann beginnt auch das neue Herdenziel. */
export const nextWeekStart = (now: number) => EPOCH + (weekIndex(now) + 1) * WEEK_MS
/** Restzeit bis zum Wochenwechsel in ms. */
export const weekLeftMs = (now: number) => Math.max(0, nextWeekStart(now) - now)

/** Zeitabstand in Tagen/Stunden/Minuten, gerundet nach unten (für „noch 2 d 5 h“). */
export function splitLeft(ms: number): { d: number; h: number; m: number } {
  const m = Math.max(0, Math.floor(ms / 60_000))
  return { d: Math.floor(m / 1440), h: Math.floor((m % 1440) / 60), m: m % 60 }
}

export type RelUnit = 'now' | 'min' | 'h' | 'yesterday' | 'd'
/** Relative Zeitangabe für den Chat. */
export function relTime(ts: number, now: number): { unit: RelUnit; n: number } {
  const diff = Math.max(0, now - ts)
  if (diff < 60_000) return { unit: 'now', n: 0 }
  if (diff < 3_600_000) return { unit: 'min', n: Math.floor(diff / 60_000) }
  if (diff < 86_400_000) return { unit: 'h', n: Math.floor(diff / 3_600_000) }
  if (diff < 2 * 86_400_000) return { unit: 'yesterday', n: 1 }
  return { unit: 'd', n: Math.floor(diff / 86_400_000) }
}

/** Grober Beitragsstand eines Mitglieds im Wochenziel (keine Tracking-Daten, nur Punkte der Woche). */
export type Contrib = 'none' | 'some' | 'full'
export const contribLevel = (pts: number, cap: number): Contrib => pts <= 0 ? 'none' : pts >= cap ? 'full' : 'some'

/** Nachrichtentext in Teile zerlegen: @Name wird markiert, eine Erwähnung von `me` zusätzlich. */
export function mentionParts(text: string, me: string): { p: string; at: boolean; me: boolean }[] {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const m = me.trim()
  const re = new RegExp('(' + (m ? esc('@' + m) + '|' : '') + '@\\S+)', 'gi')
  return text.split(re).filter((p) => p !== '').map((p) => ({
    p, at: /^@\S/.test(p), me: !!m && p.toLowerCase().startsWith('@' + m.toLowerCase()),
  }))
}

/** Text säubern: Steuerzeichen und Nullbreiten-Zeichen raus, Leerraum straffen, Länge begrenzen. */
export function cleanText(v: unknown, max: number, keepNewlines = false): string {
  let s = String(v ?? '')
  // eslint-disable-next-line no-control-regex
  s = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
  s = keepNewlines ? s.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n') : s.replace(/\s+/g, ' ')
  return s.trim().slice(0, max)
}

/** Sprachen, die eine Herde angeben kann. */
export const HERD_LANGS = ['de', 'en', 'fr'] as const
export type HerdLang = typeof HERD_LANGS[number]
export const parseHerdLang = (v: unknown): HerdLang | null => (HERD_LANGS as readonly string[]).includes(String(v)) ? (v as HerdLang) : null

/** Grenzen gegen Missbrauch. */
export const REQUESTS_MAX = 30
export const INVITES_PER_HERD_MAX = 40

// ───────── Sammelangriff ─────────
export type RallyPhase = 'calm' | 'soon' | 'urgent' | 'over'
/** Erinnerung kurz vor Ende des Sammelfensters (nur im Spiel). */
export function rallyPhase(closesAt: number, now: number): RallyPhase {
  const left = closesAt - now
  return left <= 0 ? 'over' : left <= 60_000 ? 'urgent' : left <= 5 * 60_000 ? 'soon' : 'calm'
}

// ───────── Ranglisten ─────────
export interface RankSnap { week: string; ranks: Record<string, number>; base: Record<string, number> }
/** Sichert die Ränge je Woche. Als Vergleich dient der Stand der Vorwoche (erster Besuch dort), sonst der erste Besuch dieser Woche. */
export function rollSnapshot(stored: RankSnap | null, week: string, ranks: Record<string, number>): RankSnap {
  if (!stored) return { week, ranks, base: {} }
  if (stored.week === week) return { week, ranks: stored.ranks, base: stored.base }
  return { week, ranks, base: stored.ranks }
}
/** Rangänderung gegenüber dem Vergleichsstand: positiv = aufgestiegen, null = unbekannt. */
export function rankDelta(base: Record<string, number>, uid: string, rank: number): number | null {
  const b = base[uid]
  return b === undefined ? null : b - rank
}
/** Die größten Aufsteiger (Rangänderung > 0), höchstens n. */
export function topMovers(base: Record<string, number>, current: { uid: string; rank: number }[], n = 3): { uid: string; delta: number }[] {
  return current.map((c) => ({ uid: c.uid, delta: rankDelta(base, c.uid, c.rank) ?? 0 }))
    .filter((x) => x.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, n)
}
