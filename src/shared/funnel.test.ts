import { describe, it, expect } from 'vitest'
import { funnelOf, funnelReached } from './funnel'
import { TUTORIAL } from './quests'

const joined = 1_000_000_000_000
describe('Einsteiger-Trichter', () => {
  it('erkennt Spieler, die nur angemeldet sind', () => {
    const p = { joinedAt: joined, session: { at: joined + 5000 }, buildings: { erzbohrer: 1, nervenzentrum: 1 }, quests: [] }
    expect(funnelReached(p)).toBe('angemeldet')
    expect(funnelOf(p).gebaut).toBe(false)
  })
  it('zählt einen laufenden Ausbau als ersten Bau', () => {
    expect(funnelReached({ joinedAt: joined, buildings: { erzbohrer: 1 }, queue: { building: 'erzbohrer' } })).toBe('gebaut')
  })
  it('folgt der Reihenfolge bis Kolossherz 3', () => {
    const p = { joinedAt: joined, session: { at: joined + 13 * 3_600_000 }, buildings: { erzbohrer: 4, nervenzentrum: 3 }, quests: TUTORIAL.map((q) => q.id) }
    expect(funnelReached(p)).toBe('herz3')
    // ohne Rückkehr bleibt der Spieler bei der Einweisung stehen, auch mit Herz 3
    expect(funnelReached({ ...p, session: { at: joined + 3_600_000 } })).toBe('einweisung')
  })
})
