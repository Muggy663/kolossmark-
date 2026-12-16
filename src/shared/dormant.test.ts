import { describe, it, expect } from 'vitest'
import { dormantStage, altName, lastSeenOf, DAY, HIBERNATE_AFTER, ARCHIVE_AFTER } from './dormant'

describe('Winterschlaf und Archiv', () => {
  const now = 1_000 * DAY
  it('stuft nach Tagen ohne Anmeldung ein', () => {
    expect(dormantStage(now - 13 * DAY, now)).toBe('active')
    expect(dormantStage(now - HIBERNATE_AFTER, now)).toBe('sleep')
    expect(dormantStage(now - 89 * DAY, now)).toBe('sleep')
    expect(dormantStage(now - ARCHIVE_AFTER, now)).toBe('archive')
  })
  it('liest die letzte Anmeldung mit Rückfall', () => {
    expect(lastSeenOf({ session: { at: 5 }, joinedAt: 1 })).toBe(5)
    expect(lastSeenOf({ joinedAt: 3, lastUpdate: 9 })).toBe(3)
    expect(lastSeenOf({ lastUpdate: 9 })).toBe(9)
    expect(lastSeenOf({})).toBe(0)
  })
  it('bildet Ersatznamen höchstens 20 Zeichen lang', () => {
    expect(altName('Muggy', 27)).toBe('Muggy27')
    expect(altName('A'.repeat(20), 27).length).toBeLessThanOrEqual(20)
  })
})
