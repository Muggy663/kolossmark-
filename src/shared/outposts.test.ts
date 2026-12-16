import { describe, it, expect } from 'vitest'
import { outpostSlots, outpostCap, outpostOutput, outpostCost, outpostTotal, outpostBuildBlock, hasOutpost, outpostCapStock, nextBeltPass, OUTPOST_STOCK_H } from './outposts'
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
  it('sammelt Vorrat außerhalb des Gürtels und liefert ihn beim Durchzug', () => {
    const H = 3_600_000, belt = sys.belts[2]
    const mk = (radius: number): Colossus => ({ ...sys.colossi[0], id: 'me', baseRadius: radius, wobble: 0, periodH: 100000, phase: 0 })
    const fresh = (): PlayerState => ({ ...newPlayerState(0), boostUntil: 0, outposts: [{ belt: belt.id, level: 2, builtAt: 0 }] })
    const none: PlayerState = { ...newPlayerState(0), boostUntil: 0 }
    // außerhalb aller Gürtel: nichts geliefert, der Vorrat wächst
    const a = fresh()
    const away = produce(a, mk(100), sys.belts, 0, 10 * H), base = produce(none, mk(100), sys.belts, 0, 10 * H)
    expect(away.plasma).toBeCloseTo(base.plasma, 3)
    expect(a.outposts![0].stock).toBeCloseTo(outpostOutput('plasma', 2) * 10, 0)
    // danach eine Stunde im Gürtel: der gesamte Vorrat wird geliefert (plus Gürtelbonus und Versorgung)
    const inBelt = mk((belt.inner + belt.outer) / 2)
    const got = produce(a, inBelt, sys.belts, 10 * H, 11 * H), ref = produce(none, inBelt, sys.belts, 10 * H, 11 * H)
    expect(got.plasma - ref.plasma).toBeGreaterThanOrEqual(outpostOutput('plasma', 2) * 10)
    expect(a.outposts![0].stock).toBe(0)
  })
  it('der Vorrat ist auf 72 Stunden begrenzt', () => {
    const belt = sys.belts[0], c: Colossus = { ...sys.colossi[0], id: 'me', baseRadius: 100, wobble: 0, periodH: 100000, phase: 0 }
    const a: PlayerState = { ...newPlayerState(0), boostUntil: 0, outposts: [{ belt: belt.id, level: 3, builtAt: 0 }] }
    produce(a, c, sys.belts, 0, 500 * 3_600_000)
    expect(a.outposts![0].stock).toBeCloseTo(outpostCapStock('erz', 3), 0)
    expect(OUTPOST_STOCK_H).toBe(72)
  })
  it('nächster Durchzug: findet das Band, sonst nichts', () => {
    const belt = sys.belts[1]
    const inside: Colossus = { ...sys.colossi[0], baseRadius: (belt.inner + belt.outer) / 2, wobble: 0, periodH: 100000, phase: 0 }
    const outside: Colossus = { ...inside, baseRadius: 100 }
    expect(nextBeltPass(inside, belt, 5_000_000)).toBe(5_000_000)
    expect(nextBeltPass(outside, belt, 5_000_000)).toBeNull()
  })
})
