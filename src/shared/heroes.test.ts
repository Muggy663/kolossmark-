import { describe, expect, it } from 'vitest'
import { heroLevel, heroProgress, heroSlots, recruitCost, heroMult, heroXpGain, canPay, HERO_MAX } from './heroes'

describe('Kommandanten', () => {
  it('Stufen aus Erfahrung', () => {
    expect(heroLevel(0)).toBe(1)
    expect(heroLevel(2)).toBe(1)
    expect(heroLevel(3)).toBe(2)
    expect(heroLevel(150)).toBe(HERO_MAX)
    expect(heroLevel(99999)).toBe(HERO_MAX)
    expect(heroProgress(150)).toBe(1)
    expect(heroProgress(5.5)).toBeCloseTo(0.5)
  })
  it('Plätze erst ab Kolossherz 5', () => {
    expect(heroSlots(4)).toBe(0)
    expect(heroSlots(5)).toBe(1)
    expect(heroSlots(8)).toBe(2)
    expect(heroSlots(14)).toBe(4)
  })
  it('erster Kommandant kostenlos, danach teurer', () => {
    expect(recruitCost(0)).toBeNull()
    const a = recruitCost(1)!, b = recruitCost(2)!
    expect(b.res.erz).toBeGreaterThan(a.res.erz)
    expect(canPay({ erz: 0, kristall: 0, plasma: 0 }, 0, null)).toBe(true)
    expect(canPay({ erz: 1, kristall: 1, plasma: 1 }, 0, a)).toBe(false)
  })
  it('Bonus nur auf den eigenen Wert', () => {
    expect(heroMult('ass', 0, 'attack')).toBeCloseTo(1.03)
    expect(heroMult('ass', 150, 'attack')).toBeCloseTo(1.3)
    expect(heroMult('ass', 150, 'speed')).toBe(1)
    expect(heroMult(null, 150, 'speed')).toBe(1)
  })
  it('Erfahrung nach Einsatz', () => {
    expect(heroXpGain({ mission: 'attack', loot: { erz: 10, kristall: 0, plasma: 0 } })).toBe(3)
    expect(heroXpGain({ mission: 'attack', loot: null })).toBe(2)
    expect(heroXpGain({ mission: 'scout' })).toBe(1)
  })
})
