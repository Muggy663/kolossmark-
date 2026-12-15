import { describe, it, expect } from 'vitest'
import { outpostSlots, outpostCap, outpostOutput, outpostCost, outpostTotal, outpostBuildBlock, hasOutpost } from './outposts'
import { generateSystem, WORLD_SEED } from './world'
import { newPlayerState, produce, outpostSupply, type PlayerState } from './economy'
import type { Colossus } from './world'

const sys = generateSystem(WORLD_SEED)

describe('Außenposten', () => {
  it('Plätze und Höchststufe hängen am Kolossherz', () => {
    expect([5, 6, 8, 9, 11, 12, 20].map(outpostSlots)).toEqual([0, 1, 1, 2, 2, 3, 3])
    expect(outpostCap(4)).toBe(4)
    expect(outpostCap(15)).toBe(10)
  })
  it('Förderung und Kosten steigen mit der Stufe', () => {
    expect(outpostOutput('erz', 2)).toBeGreaterThan(outpostOutput('erz', 1))
    expect(outpostCost(2).erz).toBeGreaterThan(outpostCost(1).erz)
  })
  it('liefert nur den Rohstoff des eigenen Gürtels', () => {
    const t = outpostTotal([{ belt: 'b1', level: 3, builtAt: 0 }], sys.belts)
    expect(t.erz).toBe(0)
    expect(t.plasma).toBe(0)
    expect(t.kristall).toBe(outpostOutput('kristall', 3))
  })
  it('je Gürtel höchstens einer, Plätze begrenzt', () => {
    const one = [{ belt: 'b0', level: 1, builtAt: 0 }]
    expect(outpostBuildBlock([], 'b0', 5, sys.belts)).toMatch(/Kolossherz 6/)
    expect(outpostBuildBlock([], 'b0', 6, sys.belts)).toBeNull()
    expect(outpostBuildBlock(one, 'b0', 12, sys.belts)).toMatch(/schon/)
    expect(outpostBuildBlock(one, 'b1', 6, sys.belts)).toMatch(/Kolossherz 9/)
    expect(outpostBuildBlock(one, 'b1', 9, sys.belts)).toBeNull()
    expect(outpostBuildBlock([], 'x9', 12, sys.belts)).toMatch(/Unbekannt/)
    expect(hasOutpost(one, 'b0')).toBe(true)
  })
  it('Versorgung hebt den Gürtelbonus nur im eigenen Gürtel', () => {
    const s = { outposts: [{ belt: 'b0', level: 1, builtAt: 0 }] }
    expect(outpostSupply(s, sys.belts[0])).toBeCloseTo(4 / 3)
    expect(outpostSupply(s, sys.belts[1])).toBe(1)
    expect(outpostSupply(s, null)).toBe(1)
  })
  it('fließt in die Produktion ein', () => {
    const c: Colossus = { ...sys.colossi[0], id: 'me' }
    const a: PlayerState = newPlayerState(0)
    a.boostUntil = 0
    const b: PlayerState = { ...a, outposts: [{ belt: 'b2', level: 2, builtAt: 0 }] }
    const H = 3_600_000
    const ga = produce(a, c, sys.belts, 0, H), gb = produce(b, c, sys.belts, 0, H)
    expect(gb.plasma - ga.plasma).toBeGreaterThanOrEqual(outpostOutput('plasma', 2) - 1)
  })
})
