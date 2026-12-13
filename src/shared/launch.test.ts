import { describe, expect, it } from 'vitest'
import { fleetPos } from './missions'
import { launchColonies, COLONY_LAUNCH_LEVEL } from './colonies'
import { generateSystem, WORLD_SEED, colossusPos } from './world'

describe('Kolonie als Startpunkt', () => {
  it('nur Kolonien ab der Startstufe', () => {
    const list = [{ id: 'a', name: 'A', level: COLONY_LAUNCH_LEVEL - 1, tier: 0, tamedAt: 0 }, { id: 'b', name: 'B', level: COLONY_LAUNCH_LEVEL, tier: 0, tamedAt: 0 }]
    expect(launchColonies(list).map((c) => c.id)).toEqual(['b'])
    expect(launchColonies(undefined)).toEqual([])
  })
  it('Hinflug beginnt am Startpunkt, Rückflug endet am eigenen Koloss', () => {
    const home = generateSystem(WORLD_SEED).colossi[0]
    const from = { x: 500, y: 500 }, point = { x: 900, y: 500 }
    const out = fleetPos({ launchAt: 0, arriveAt: 1000, returnAt: null, point, status: 'outbound', from }, home, 0)
    expect(out.pos).toEqual(from)
    const back = fleetPos({ launchAt: 0, arriveAt: 1000, returnAt: 3000, point, status: 'returning', from }, home, 3000)
    const h = colossusPos(home, 3000)
    expect(back.pos.x).toBeCloseTo(h.x); expect(back.pos.y).toBeCloseTo(h.y)
  })
})
