import { describe, it, expect } from 'vitest'
import { awaySummary, awayEventful, AWAY_MIN } from './away'
import type { Report } from './types'

const H = 3_600_000
const rep = (p: Partial<Report> & { createdAt: number }): Report => ({
  id: String(Math.random()), participants: ['a', 'b'], attackerName: 'Ich', defenderName: 'Wal', targetKind: 'wild',
  battle: { winner: 'attacker' } as Report['battle'], loot: { erz: 100, kristall: 50, plasma: 10 }, ...p,
})

describe('Rückkehr-Bericht', () => {
  const now = 100 * H, since = now - 10 * H
  it('erst ab sechs Stunden Pause', () => {
    expect(awaySummary([], 'Ich', now - AWAY_MIN + 1, now)).toBeNull()
    expect(awaySummary([], 'Ich', null, now)).toBeNull()
    const s = awaySummary([], 'Ich', now - AWAY_MIN, now)!
    expect(s.ms).toBe(AWAY_MIN)
    expect(awayEventful(s)).toBe(false)
  })
  it('zählt nur Berichte aus der Pause und trennt Angriff und Verteidigung', () => {
    const s = awaySummary([
      rep({ createdAt: since - 1 }),                                                   // vor der Pause
      rep({ createdAt: since + H }),                                                   // eigener Sieg
      rep({ createdAt: since + 2 * H, battle: { winner: 'defender' } as Report['battle'] }), // eigene Niederlage
      rep({ createdAt: since + 3 * H, attackerName: 'Pirat', defenderName: 'Ich' }),   // Angriff auf mich verloren
      rep({ createdAt: since + 4 * H, attackerName: 'Pirat', defenderName: 'Ich', battle: { winner: 'defender' } as Report['battle'] }),
      rep({ createdAt: since + 5 * H, kind: 'harvest', loot: { erz: 0, kristall: 700, plasma: 0 } }),
      rep({ createdAt: since + 6 * H, kind: 'scouted' }),
      rep({ createdAt: since + 7 * H, kind: 'expedition' }),
    ], 'Ich', since, now)!
    expect([s.raidsWon, s.raidsLost, s.defWon, s.defLost, s.harvests, s.scoutedBy, s.expeditions]).toEqual([1, 1, 1, 1, 1, 1, 1])
    expect(s.loot).toEqual({ erz: 100, kristall: 50, plasma: 10 })
    expect(s.lost).toEqual({ erz: 100, kristall: 50, plasma: 10 })
    expect(s.harvested.kristall).toBe(700)
    expect(awayEventful(s)).toBe(true)
  })
})
