// Einsteiger-Trichter für den Admin: Wie weit kommen neue Spieler? Nur aus dem Spielstand abgeleitet, ohne Tracking.
import { TUTORIAL } from './quests'

export const FUNNEL_STEPS = [
  { key: 'angemeldet', label: 'Angemeldet' },
  { key: 'gebaut', label: 'Ersten Ausbau gestartet' },
  { key: 'einweisung', label: 'Einweisung abgeschlossen' },
  { key: 'wieder', label: 'Später wiedergekommen (nach 12 h)' },
  { key: 'herz3', label: 'Kolossherz 3 erreicht' },
] as const
export type FunnelKey = (typeof FUNNEL_STEPS)[number]['key']

export interface FunnelInput {
  joinedAt?: number
  session?: { at?: number } | null
  buildings?: Record<string, number>
  queue?: unknown
  buildQueue?: unknown[]
  quests?: string[]
}
const RETURN_AFTER = 12 * 3_600_000

/** Welche Schritte hat der Spieler erreicht? (Jeder Schritt für sich, damit Lücken sichtbar werden.) */
export function funnelOf(p: FunnelInput): Record<FunnelKey, boolean> {
  const b = p.buildings ?? {}
  const claimed = new Set(p.quests ?? [])
  return {
    angemeldet: true,
    gebaut: (b.erzbohrer ?? 1) >= 2 || !!p.queue || (p.buildQueue?.length ?? 0) > 0 || (b.nervenzentrum ?? 1) >= 2,
    einweisung: TUTORIAL.every((q) => claimed.has(q.id)),
    wieder: !!p.joinedAt && (p.session?.at ?? 0) - p.joinedAt >= RETURN_AFTER,
    herz3: (b.nervenzentrum ?? 1) >= 3,
  }
}
/** Weitester Schritt in der Reihenfolge des Trichters. */
export function funnelReached(p: FunnelInput): FunnelKey {
  const f = funnelOf(p)
  let last: FunnelKey = 'angemeldet'
  for (const s of FUNNEL_STEPS) { if (f[s.key]) last = s.key; else break }
  return last
}
