import { describe, it, expect } from 'vitest'
import { winterAt, winterStatAt, WINTER_STAT, WINTER_YEAR } from './winter'
import { QUESTS, isDone, emptyStats } from './quests'
import { TITLE_BY_ID, titleEarned } from './titles'
import { newPlayerState } from './economy'

const at = (s: string) => Date.parse(s)
describe('Sternenwinter', () => {
  it('läuft vom 24.12. bis einschließlich 6.1. deutscher Zeit', () => {
    expect(winterAt(at('2026-12-23T22:59:00Z')).active).toBe(false)
    expect(winterAt(at('2026-12-23T23:00:00Z')).active).toBe(true)
    expect(winterAt(at('2027-01-06T22:59:00Z')).active).toBe(true)
    expect(winterAt(at('2027-01-06T23:00:00Z')).active).toBe(false)
    expect(winterAt(at('2027-01-01T12:00:00Z')).year).toBe(2026)
  })
  it('zählt Lichter nur im Winter des laufenden Jahrgangs', () => {
    expect(winterStatAt(at('2026-12-25T10:00:00Z'))).toBe(WINTER_STAT)
    expect(winterStatAt(at('2026-12-20T10:00:00Z'))).toBeNull()
    expect(winterStatAt(at(`${WINTER_YEAR + 1}-12-25T10:00:00Z`))).toBeNull()
  })
  it('Wintermissionen und Titel hängen an der Zahl der Lichter', () => {
    const c = { s: newPlayerState(0), stats: { ...emptyStats(), [WINTER_STAT]: 30 }, inHerd: false }
    const winter = QUESTS.filter((q) => q.winter)
    expect(winter.length).toBe(3)
    for (const q of winter) expect(isDone(q, c)).toBe(true)
    expect(titleEarned(TITLE_BY_ID.get('lichterwal')!, c)).toBe(true)
    expect(isDone(winter[0], { ...c, stats: { ...emptyStats(), [WINTER_STAT]: 4 } })).toBe(false)
  })
})
