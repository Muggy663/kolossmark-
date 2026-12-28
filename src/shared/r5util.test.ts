import { describe, expect, it } from 'vitest'
import { etaAfford, halfOf, maxAffordable, clockAt, ratesPerHour } from './r5util'

describe('r5util', () => {
  const rate = { erz: 100, kristall: 50, plasma: 0 }
  it('etaAfford: 0 wenn leistbar', () => expect(etaAfford({ erz: 10, kristall: 10, plasma: 0 }, { erz: 5 }, rate)).toBe(0))
  it('etaAfford: längste Wartezeit zählt', () => expect(etaAfford({ erz: 0, kristall: 0, plasma: 0 }, { erz: 100, kristall: 100 }, rate)).toBe(2 * 3_600_000))
  it('etaAfford: null bei Rate 0', () => expect(etaAfford({ erz: 0, kristall: 0, plasma: 0 }, { plasma: 1 }, rate)).toBeNull())
  it('maxAffordable', () => {
    expect(maxAffordable({ erz: 1000, kristall: 90, plasma: 0 }, { erz: 100, kristall: 20 })).toBe(4)
    expect(maxAffordable({ erz: 1000, kristall: 90, plasma: 0 }, { erz: 100 }, 3)).toBe(3)
    expect(maxAffordable({ erz: 1, kristall: 0, plasma: 0 }, { erz: 100 })).toBe(0)
    expect(maxAffordable({ erz: 1, kristall: 0, plasma: 0 }, {})).toBe(0)
  })
  it('halfOf', () => { expect(halfOf(0)).toBe(0); expect(halfOf(1)).toBe(1); expect(halfOf(7)).toBe(3) })
  it('clockAt: heute nur Uhrzeit, sonst mit Tag', () => {
    const now = new Date(2026, 0, 5, 10, 0).getTime()
    expect(clockAt(new Date(2026, 0, 5, 18, 5).getTime(), now)).toMatch(/^18:05$/)
    expect(clockAt(new Date(2026, 0, 6, 8, 0).getTime(), now).length).toBeGreaterThan(5)
  })
  it('ratesPerHour liefert positive Werte', () => {
    const r = ratesPerHour({ buildings: {} as never, genes: undefined as never, relics: undefined, rebirths: 0 })
    expect(r.erz).toBeGreaterThan(0)
  })
})
