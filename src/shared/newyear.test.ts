import { describe, it, expect } from 'vitest'
import { fireworksAt, newYearStart, NEWYEAR } from './newyear'
import { QUEST_BY_ID, isDone, emptyStats, canClaim, TUTORIAL } from './quests'
import { newPlayerState } from './economy'

const at = (s: string) => Date.parse(s)
describe('Jahreswechsel', () => {
  it('Mitternacht deutscher Zeit', () => {
    expect(newYearStart(2027)).toBe(at('2026-12-31T23:00:00Z'))
  })
  it('Feuerwerk vom Silvesterabend bis Neujahr', () => {
    expect(fireworksAt(at('2026-12-31T18:59:00Z'), 2027)).toBe(0)
    expect(fireworksAt(at('2026-12-31T20:00:00Z'), 2027)).toBeGreaterThan(0)
    expect(fireworksAt(at('2026-12-31T23:30:00Z'), 2027)).toBe(1)
    expect(fireworksAt(at('2027-01-01T05:00:00Z'), 2027)).toBeLessThan(1)
    expect(fireworksAt(at('2027-01-01T23:00:00Z'), 2027)).toBe(0)
  })
  it('Neujahrsgeschenk erst ab 1. Januar einlösbar', () => {
    const q = QUEST_BY_ID.get(`f_newyear${NEWYEAR}`)!
    expect(q.winter).toBe(true)
    const c = { s: newPlayerState(0), stats: emptyStats(), inHerd: false }
    const claimed = TUTORIAL.map((x) => x.id)
    expect(isDone(q, { ...c, now: newYearStart(NEWYEAR) - 1 })).toBe(false)
    expect(isDone(q, c)).toBe(false)
    expect(canClaim(q.id, claimed, { ...c, now: newYearStart(NEWYEAR) - 1 })).toBe('notDone')
    expect(canClaim(q.id, claimed, { ...c, now: newYearStart(NEWYEAR) })).toBeNull()
  })
})
