// Rückkehr-Bericht: Was ist passiert, während der Kommandant weg war? Nur aus den vorhandenen Berichten (kein Tracking).
import type { Report } from './types'

/** Ab dieser Pause zeigt das Spiel den Bericht. */
export const AWAY_MIN = 6 * 3_600_000
type Res3 = { erz: number; kristall: number; plasma: number }
const zero = (): Res3 => ({ erz: 0, kristall: 0, plasma: 0 })
const add = (a: Res3, b?: Partial<Res3> | null) => { a.erz += b?.erz ?? 0; a.kristall += b?.kristall ?? 0; a.plasma += b?.plasma ?? 0 }

export interface AwaySummary {
  /** Dauer der Pause in ms. */
  ms: number
  raidsWon: number; raidsLost: number; loot: Res3
  defWon: number; defLost: number; lost: Res3
  harvests: number; harvested: Res3
  scoutedBy: number
  expeditions: number
}

/** Zusammenfassung aller Berichte seit `since`. Null, wenn die Pause kürzer als AWAY_MIN war. */
export function awaySummary(reports: Report[], myName: string, since: number | null | undefined, now: number): AwaySummary | null {
  if (!since || now - since < AWAY_MIN) return null
  const s: AwaySummary = { ms: now - since, raidsWon: 0, raidsLost: 0, loot: zero(), defWon: 0, defLost: 0, lost: zero(), harvests: 0, harvested: zero(), scoutedBy: 0, expeditions: 0 }
  for (const r of reports) {
    if (r.createdAt <= since || r.createdAt > now) continue
    const kind = r.kind ?? 'battle'
    if (kind === 'harvest') { s.harvests++; add(s.harvested, r.loot) }
    else if (kind === 'expedition') s.expeditions++
    else if (kind === 'scouted') s.scoutedBy++
    else if (kind === 'battle' && r.battle && r.battle.winner !== 'draw') {
      const iAttacked = r.attackerName === myName
      const attWon = r.battle.winner === 'attacker'
      if (iAttacked) { if (attWon) { s.raidsWon++; add(s.loot, r.loot) } else s.raidsLost++ }
      else if (attWon) { s.defLost++; add(s.lost, r.loot) } else s.defWon++
    }
  }
  return s
}

/** Ist etwas passiert, das im Bericht stehen sollte? */
export const awayEventful = (s: AwaySummary) => s.raidsWon + s.raidsLost + s.defWon + s.defLost + s.harvests + s.scoutedBy + s.expeditions > 0
