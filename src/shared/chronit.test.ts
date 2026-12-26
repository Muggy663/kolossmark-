import { describe, it, expect } from 'vitest'
import {
  newPlayerState, startBuild, startResearch, orderUnits, cancelBuild, cancelResearch, cancelUnits, refundShare,
  speedUp, speedCost, speedFree, chronitCost, resolve, cost, buildTime, START_CHRONIT, MAX_REFUND, FREE_FINISH_MS, FREE_FINISH_NEW_MS, type PlayerState,
} from './economy'
import { geneCost } from './genome'
import { UNITS } from './units'
import { generateSystem, makePlayerColossus, WORLD_SEED } from './world'

const T = Date.UTC(2025, 0, 1)
const { belts } = generateSystem(WORLD_SEED)
const col = makePlayerColossus(0, 'u', 'K', 'K')
const rich = () => {
  const s = newPlayerState(T)
  s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }
  s.buildings.werft = 1; s.buildings.genlabor = 1; s.buildings.nervenzentrum = 2
  return s
}

describe('Chronit', () => {
  it('Startguthaben und Preis', () => {
    expect(newPlayerState(T).chronit).toBe(START_CHRONIT)
    expect(chronitCost(1)).toBe(1)
    expect(chronitCost(5 * 60_000)).toBe(1)
    expect(chronitCost(5 * 60_000 + 1)).toBe(2)
  })

  it('Bau sofort fertigstellen', () => {
    const s = startBuild(rich(), 'erzbohrer', T) as PlayerState
    const price = speedCost(s, 'build', T)
    const r = speedUp(s, 'build', T) as PlayerState
    expect(r.chronit).toBe(START_CHRONIT - price)
    expect(resolve(r, col, belts, T).buildings.erzbohrer).toBe(2)
  })

  it('zu wenig Chronit wird abgelehnt', () => {
    const r0 = rich(); r0.buildings.nervenzentrum = 3
    const s = startBuild(r0, 'lager', T) as PlayerState
    s.chronit = 0
    expect(speedUp(s, 'build', T)).toBe('chronit')
    expect(speedUp(rich(), 'build', T)).toBe('none')
  })

  it('kurze Restzeit: kostenlos (Einsteiger bis 10 min, sonst 3 min), Zucht nie', () => {
    // Einsteiger (Kolossherz 2): Frachtgewölbe dauert unter 10 Minuten → gratis
    const s = startBuild(rich(), 'lager', T) as PlayerState
    s.chronit = 0
    expect(buildTime('lager', 1, 2)).toBeLessThanOrEqual(FREE_FINISH_NEW_MS)
    expect(speedFree(s, 'build', T)).toBe(true)
    expect(speedCost(s, 'build', T)).toBe(0)
    const r = resolve(speedUp(s, 'build', T) as PlayerState, col, belts, T)
    expect(r.buildings.lager).toBe(1)
    expect(r.chronit).toBe(0)
    // Ab Kolossherz 3 nur noch die letzten 3 Minuten
    const h3 = rich(); h3.buildings.nervenzentrum = 3
    const b3 = startBuild(h3, 'lager', T) as PlayerState
    const left = b3.queue!.finishAt - T
    expect(speedFree(b3, 'build', T)).toBe(left <= FREE_FINISH_MS)
    expect(speedFree(b3, 'build', b3.queue!.finishAt - FREE_FINISH_MS)).toBe(true)
    // Zucht bleibt kostenpflichtig, auch wenn nur Sekunden übrig sind
    const u = orderUnits(rich(), 'jaeger', 1, T) as PlayerState
    expect(speedFree(u, 'units', T)).toBe(false)
    expect(speedCost(u, 'units', T)).toBeGreaterThan(0)
    // Nichts läuft: weder gratis noch Preis
    expect(speedFree(rich(), 'research', T)).toBe(false)
  })

  it('Zucht sofort fertig, Folgeaufträge rücken nach', () => {
    let s = orderUnits(rich(), 'jaeger', 10, T) as PlayerState
    s = orderUnits(s, 'stachel', 5, T) as PlayerState
    const r = resolve(speedUp(s, 'units', T) as PlayerState, col, belts, T)
    expect(r.ships.jaeger).toBe(10)
    expect(r.unitQueue).toHaveLength(1)
    expect(r.unitQueue[0].startAt).toBe(T)
  })
})

describe('Abbrechen (Erstattung nach Restzeit)', () => {
  it('sofort abbrechen: 95 %, zur Hälfte: 50 %', () => {
    const s0 = rich()
    const b = startBuild(s0, 'lager', T) as PlayerState
    const c = cost('lager', 1)
    expect(refundShare(b, 'build', 0, T)).toBe(MAX_REFUND)
    const half = T + buildTime('lager', 1, 2) / 2
    expect(refundShare(b, 'build', 0, half)).toBeCloseTo(0.5, 2)
    const cb = cancelBuild(b, half) as PlayerState
    expect(cb.res.erz).toBe(b.res.erz + Math.floor(c.erz * refundShare(b, 'build', 0, half)))
    expect(cb.queue).toBeNull()
    expect(cancelBuild(s0, T)).toBe('none')
  })

  it('Forschung anteilig', () => {
    const r = startResearch(rich(), 'stoffwechsel', T) as PlayerState
    const cr = cancelResearch(r, T) as PlayerState
    expect(cr.res.kristall).toBe(r.res.kristall + Math.floor(geneCost('stoffwechsel', 1).kristall * MAX_REFUND))
  })

  it('Zuchtauftrag in der Mitte abbrechen, Folgeaufträge rücken nach', () => {
    let s = orderUnits(rich(), 'jaeger', 5, T) as PlayerState
    s = orderUnits(s, 'frachter', 2, T) as PlayerState
    s = orderUnits(s, 'stachel', 3, T) as PlayerState
    const c = cancelUnits(s, 1, T) as PlayerState
    expect(c.unitQueue.map((o) => o.key)).toEqual(['jaeger', 'stachel'])
    expect(c.res.erz).toBe(s.res.erz + Math.floor(UNITS.frachter.cost.erz * 2 * MAX_REFUND))
    expect(c.unitQueue[1].startAt).toBe(c.unitQueue[0].startAt + c.unitQueue[0].count * c.unitQueue[0].unitMs)
  })
})
