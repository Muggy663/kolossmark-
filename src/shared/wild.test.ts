import { describe, it, expect } from 'vitest'
import { wildMaxOf, wildUnlocked, wildVisible, wildAbove, wildBelow, WILD_LEVELS, WILD_TOP_LEVEL, wildRepeatCount, wildRepeatMult, wildDayCount, WILD_DAY_SOFT, firstClearReward, WILD_TANK_H } from './wild'
import { generateSystem, WORLD_SEED, HOUR } from './world'
import { wildLevel } from './colonies'
import { wildResources, wildDefense } from './missions'
import { armyValue } from './boss'
import { VORRH_COLOSSI } from './vorrh'

const wilds = generateSystem(WORLD_SEED).colossi
const byLevel = (l: number) => wilds.find((c) => wildLevel(c) === l)!

describe('Wal-Kette', () => {
  it('es gibt 20 Stufen, Seraph-7 deckt die unteren ab, Vorrh-12 die oberen', () => {
    expect(WILD_LEVELS[0]).toBe(1)
    expect(WILD_TOP_LEVEL).toBeGreaterThanOrEqual(18)
    expect(WILD_TOP_LEVEL).toBeLessThanOrEqual(20)
    expect(wildAbove(WILD_TOP_LEVEL)).toBeNull()
    expect(wildBelow(1)).toBe(0)
    for (const c of wilds) expect(wildLevel(c)).toBeLessThanOrEqual(10)
  })
  it('Lücken in der Stufenfolge blockieren nicht: nach der obersten Seraph-Stufe folgt die erste Vorrh-Stufe', () => {
    const topSeraph = Math.max(...wilds.map((c) => wildLevel(c)))
    const firstVorrh = WILD_LEVELS.find((l) => l > topSeraph)!
    expect(wildUnlocked(firstVorrh, topSeraph)).toBe(true)
    expect(wildUnlocked(WILD_LEVELS.find((l) => l > firstVorrh)!, topSeraph)).toBe(false)
  })
  it('ohne Siege ist nur Stufe 1 angreifbar, Stufe 2 sichtbar, Stufe 3 versteckt', () => {
    expect(wildMaxOf(undefined)).toBe(0)
    expect(wildUnlocked(1, 0)).toBe(true); expect(wildUnlocked(2, 0)).toBe(false)
    expect(wildVisible(2, 0)).toBe(true); expect(wildVisible(3, 0)).toBe(false)
  })
  it('der Fortschritt kommt aus den Siegen: Stufe N besiegt schaltet N+1 frei', () => {
    const a = byLevel(1), c = byLevel(4)
    expect(wildMaxOf({ [a.id]: 1 })).toBe(1)
    expect(wildMaxOf({ [a.id]: 3, [c.id]: 2 })).toBe(4)
    expect(wildMaxOf({ [c.id]: 0 })).toBe(0)
    expect(wildUnlocked(wildAbove(4)!, 4)).toBe(true); expect(wildUnlocked(wildAbove(wildAbove(4)!)!, 4)).toBe(false)
  })
  it('Verteidigung und Beute wachsen von Stufe zu Stufe (Durchschnitt je Stufe)', () => {
    const all = [...wilds, ...VORRH_COLOSSI]
    const avg = (l: number, f: (c: (typeof all)[number]) => number) => { const xs = all.filter((c) => wildLevel(c) === l).map(f); return xs.reduce((a, b) => a + b, 0) / xs.length }
    let lastDef = 0, lastLoot = 0
    for (const l of WILD_LEVELS) {
      const d = avg(l, (c) => armyValue(wildDefense(c))), loot = avg(l, (c) => wildResources(c, 0, 1e12).erz)
      if (lastDef) { expect(d).toBeGreaterThan(lastDef * 1.15); expect(loot).toBeGreaterThan(lastLoot) }
      lastDef = d; lastLoot = loot
    }
  })
  it('Beute-Tank füllt sich in 24 h und nicht schneller', () => {
    const c = byLevel(5), full = wildResources(c, 0, 1e12).erz
    expect(wildResources(c, 0, 12 * HOUR).erz).toBeCloseTo(full / 2, 0)
    expect(wildResources(c, 0, WILD_TANK_H * HOUR).erz).toBeCloseTo(full, 0)
    expect(wildResources(c, 0, 48 * HOUR).erz).toBeCloseTo(full, 0)
  })
  it('Wiederkehrer: nur am selben Tag, höchstens dreimal Aufschlag', () => {
    const T = 1_000_000 * HOUR
    expect(wildRepeatCount(undefined, T)).toBe(0)
    expect(wildRepeatCount({ at: T - 2 * HOUR, n: 2 }, T)).toBe(2)
    expect(wildRepeatCount({ at: T - 30 * HOUR, n: 2 }, T)).toBe(0)
    expect(wildRepeatMult(0)).toBe(1)
    expect(wildRepeatMult(1)).toBeCloseTo(1.15)
    expect(wildRepeatMult(9)).toBeCloseTo(1.45)
  })
  it('Tageslimit zählt nur den heutigen Tag', () => {
    expect(wildDayCount({ day: '2026-12-15', n: 5 }, '2026-12-15')).toBe(5)
    expect(wildDayCount({ day: '2026-12-14', n: 5 }, '2026-12-15')).toBe(0)
    expect(WILD_DAY_SOFT).toBe(8)
  })
  it('Erstsieg-Prämie wächst mit der Stufe', () => {
    expect(firstClearReward(1).chronit).toBe(1)
    expect(firstClearReward(9).splitter).toBeGreaterThan(firstClearReward(1).splitter)
    expect(firstClearReward(1).perlen).toBe(0)
    expect(firstClearReward(9).perlen).toBe(3)
  })
})
