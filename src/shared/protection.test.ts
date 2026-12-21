import { describe, it, expect } from 'vitest'
import { strengthBlock, isWeakTarget, pruneFoes, REVENGE_WINDOW, INACTIVE_AFTER, STRENGTH_MIN_SCORE } from './protection'

const now = 10_000_000_000

describe('Stärkeschutz', () => {
  it('sperrt Ziele unter einem Fünftel der eigenen Punkte', () => {
    expect(isWeakTarget(1000, 199)).toBe(true)
    expect(isWeakTarget(1000, 200)).toBe(false)
    expect(strengthBlock({ myScore: 1000, targetScore: 100, now, targetLastSeen: now })).toMatch(/Stärkeschutz/)
    expect(strengthBlock({ myScore: 1000, targetScore: 300, now, targetLastSeen: now })).toBeNull()
  })
  it('greift nicht, solange beide Seiten klein sind', () => {
    expect(strengthBlock({ myScore: STRENGTH_MIN_SCORE - 1, targetScore: 0, now })).toBeNull()
  })
  it('erlaubt Vergeltung innerhalb von 48 h', () => {
    expect(strengthBlock({ myScore: 1000, targetScore: 10, now, revengeAt: now - REVENGE_WINDOW + 60_000, targetLastSeen: now })).toBeNull()
    expect(strengthBlock({ myScore: 1000, targetScore: 10, now, revengeAt: now - REVENGE_WINDOW - 60_000, targetLastSeen: now })).not.toBeNull()
  })
  it('erlaubt Angriffe auf Spieler, die 7 Tage nicht da waren', () => {
    expect(strengthBlock({ myScore: 1000, targetScore: 10, now, targetLastSeen: now - INACTIVE_AFTER })).toBeNull()
    expect(strengthBlock({ myScore: 1000, targetScore: 10, now, targetLastSeen: now - INACTIVE_AFTER + 60_000 })).not.toBeNull()
  })
  it('kürzt alte Vergeltungs-Einträge', () => {
    expect(pruneFoes({ a: now - 1000, b: now - REVENGE_WINDOW - 1 }, now)).toEqual({ a: now - 1000 })
    expect(pruneFoes(undefined, now)).toEqual({})
  })
})
