import { describe, expect, it } from 'vitest'
import { weekId, weekEndAt, weekTheme, rufTarget, rufTier, rufClaimable, rufMin, RUF_THEMES } from './sternenruf'

describe('Sternenruf', () => {
  it('Wochen beginnen montags und wechseln das Thema', () => {
    const mon = Date.UTC(2026, 11, 14, 0, 30)   // Montag 01:30 MEZ
    const sun = Date.UTC(2026, 11, 13, 21, 0)   // Sonntag 22:00 MEZ
    expect(weekId(mon)).not.toBe(weekId(sun))
    expect(weekEndAt(sun)).toBeLessThanOrEqual(mon)
    expect(weekTheme(mon).kind).not.toBe(weekTheme(sun).kind)
    const kinds = new Set(Array.from({ length: RUF_THEMES.length }, (_, i) => weekTheme(mon + i * 7 * 86_400_000).kind))
    expect(kinds.size).toBe(RUF_THEMES.length)
  })
  it('Ziel wächst mit den Spielern, mindestens für zwei', () => {
    expect(rufTarget('raids', 0)).toBe(rufTarget('raids', 2))
    expect(rufTarget('raids', 10)).toBe(5 * rufTarget('raids', 2))
  })
  it('Stufen und Abholen', () => {
    expect(rufTier(0, 100)).toBe(-1)
    expect(rufTier(34, 100)).toBe(0)
    expect(rufTier(100, 100)).toBe(2)
    const d = { kind: 'raids' as const, total: 70, target: 100, contrib: { a: 10, b: 1 } }
    expect(rufClaimable(d, 'a', -1)).toEqual([0, 1])
    expect(rufClaimable(d, 'a', 0)).toEqual([1])
    expect(rufClaimable(d, 'b', -1)).toEqual([])   // unter dem Mindestbeitrag
    expect(rufMin(100)).toBe(2)
  })
})
