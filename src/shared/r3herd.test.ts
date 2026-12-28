import { describe, expect, it } from 'vitest'
import {
  nextWeekStart, weekLeftMs, splitLeft, relTime, contribLevel, mentionParts, cleanText, parseHerdLang,
  rallyPhase, rollSnapshot, rankDelta, topMovers,
} from './r3herd'
import { weekIndex } from './sternenruf'

describe('Wochenwechsel', () => {
  it('liegt auf einem Montag 00:00 MEZ und gehört zur nächsten Woche', () => {
    const now = Date.UTC(2026, 2, 4, 12, 0, 0)
    const n = nextWeekStart(now)
    expect(n).toBeGreaterThan(now)
    expect(n - now).toBeLessThanOrEqual(7 * 86_400_000)
    expect(weekIndex(n)).toBe(weekIndex(now) + 1)
    expect(weekIndex(n - 1)).toBe(weekIndex(now))
    expect(new Date(n + 3_600_000 - 3_600_000).getUTCDay()).toBe(0) // Sonntag 23:00 UTC = Montag 00:00 MEZ
    expect(weekLeftMs(n - 5000)).toBe(5000)
  })
  it('splitLeft zerlegt', () => {
    expect(splitLeft(2 * 86_400_000 + 3 * 3_600_000 + 4 * 60_000 + 59_000)).toEqual({ d: 2, h: 3, m: 4 })
    expect(splitLeft(-5)).toEqual({ d: 0, h: 0, m: 0 })
  })
})

describe('relTime', () => {
  const now = 10 * 86_400_000
  it('Stufen', () => {
    expect(relTime(now - 5_000, now).unit).toBe('now')
    expect(relTime(now + 5_000, now).unit).toBe('now')
    expect(relTime(now - 5 * 60_000, now)).toEqual({ unit: 'min', n: 5 })
    expect(relTime(now - 3 * 3_600_000, now)).toEqual({ unit: 'h', n: 3 })
    expect(relTime(now - 30 * 3_600_000, now).unit).toBe('yesterday')
    expect(relTime(now - 4 * 86_400_000, now)).toEqual({ unit: 'd', n: 4 })
  })
})

describe('Beitrag', () => {
  it('none/some/full', () => {
    expect(contribLevel(0, 40)).toBe('none')
    expect(contribLevel(5, 40)).toBe('some')
    expect(contribLevel(40, 40)).toBe('full')
  })
})

describe('Erwähnungen', () => {
  it('markiert @Name und eigene Erwähnung', () => {
    const p = mentionParts('Hallo @Nova und @Kai!', 'Nova')
    expect(p.filter((x) => x.at).length).toBe(2)
    expect(p.find((x) => x.me)?.p).toBe('@Nova')
    expect(mentionParts('ohne', 'Nova')).toEqual([{ p: 'ohne', at: false, me: false }])
  })
  it('Sonderzeichen im Namen brechen den regulären Ausdruck nicht', () => {
    expect(() => mentionParts('hi @a.b(c', 'a.b(c')).not.toThrow()
    expect(mentionParts('hi @a.b(c', 'a.b(c').some((x) => x.me)).toBe(true)
  })
})

describe('cleanText', () => {
  it('entfernt Steuer- und Richtungszeichen und kürzt', () => {
    expect(cleanText('  a\u0000b\u202Ec  d ', 50)).toBe('abc d')
    expect(cleanText('x'.repeat(500), 300).length).toBe(300)
    expect(cleanText(null, 10)).toBe('')
  })
  it('behält Zeilenumbrüche auf Wunsch, aber höchstens eine Leerzeile', () => {
    expect(cleanText('a\n\n\n\nb', 50, true)).toBe('a\n\nb')
    expect(cleanText('a\nb', 50)).toBe('a b')
  })
})

describe('Herdensprache', () => {
  it('nur bekannte Sprachen', () => {
    expect(parseHerdLang('fr')).toBe('fr')
    expect(parseHerdLang('xx')).toBeNull()
    expect(parseHerdLang(undefined)).toBeNull()
  })
})

describe('Sammelangriff-Erinnerung', () => {
  it('Phasen', () => {
    const now = 1_000_000
    expect(rallyPhase(now + 3_600_000, now)).toBe('calm')
    expect(rallyPhase(now + 4 * 60_000, now)).toBe('soon')
    expect(rallyPhase(now + 30_000, now)).toBe('urgent')
    expect(rallyPhase(now, now)).toBe('over')
  })
})

describe('Rangänderung', () => {
  it('erster Besuch hat keinen Vergleich', () => {
    const s = rollSnapshot(null, 'w1', { a: 1 })
    expect(s.base).toEqual({})
    expect(rankDelta(s.base, 'a', 1)).toBeNull()
  })
  it('gleiche Woche behält Stand und Vergleich', () => {
    const s0 = rollSnapshot(null, 'w1', { a: 3 })
    const s1 = rollSnapshot(s0, 'w1', { a: 1 })
    expect(s1).toEqual(s0)
  })
  it('neue Woche: Vergleich ist der Stand der Vorwoche', () => {
    const s0 = rollSnapshot(null, 'w1', { a: 5, b: 1 })
    const s1 = rollSnapshot(s0, 'w2', { a: 2, b: 3 })
    expect(s1.base).toEqual({ a: 5, b: 1 })
    expect(rankDelta(s1.base, 'a', 2)).toBe(3)
    expect(rankDelta(s1.base, 'b', 3)).toBe(-2)
    expect(topMovers(s1.base, [{ uid: 'a', rank: 2 }, { uid: 'b', rank: 3 }, { uid: 'c', rank: 1 }])).toEqual([{ uid: 'a', delta: 3 }])
  })
})
