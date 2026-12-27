import { describe, expect, it } from 'vitest'
import { repLevel, repProgress, nomadBonus, pirateCooldownMult, sternResearchMult, tradeRep, tributeRep } from './factions'
import { TRADE_FEE } from './frontier'
import { replicatorRate } from './economy'
import { newPlayerState, startResearch } from './economy'

describe('Ruf', () => {
  it('Stufen und Fortschritt', () => {
    expect(repLevel(undefined)).toBe(0)
    expect(repLevel(-50)).toBe(0)
    expect(repLevel(100)).toBe(1)
    expect(repLevel(99999)).toBe(4)
    expect(repProgress(200)).toBeCloseTo(0.5)
    expect(tradeRep(100)).toBe(1)
    expect(tributeRep(5000)).toBe(5)
  })
  it('Nomaden-Ruf öffnet keine Gewinnschleife mit dem Replikator', () => {
    // Am Basar unverändert, aus der Ferne höchstens 5 % Gebühr
    expect(nomadBonus({ nomaden: 99999 }, true, TRADE_FEE)).toBe(1)
    const best = 0.95 * nomadBonus({ nomaden: 99999 }, false, TRADE_FEE) * (1 - TRADE_FEE)
    expect(best).toBeLessThan(0.95)
    expect(0.95 * replicatorRate(99, { replikatormatrix: 99 }) / 0.75).toBeLessThan(1)
  })
  it('Piraten-Ruf macht Überfälle seltener, Legende beendet sie', () => {
    expect(pirateCooldownMult({})).toBe(1)
    expect(pirateCooldownMult({ piraten: 300 })).toBe(2)
    expect(pirateCooldownMult({ piraten: 1500 })).toBe(Infinity)
  })
  it('Sternenfahrer-Ruf verkürzt nur Technik-Forschung', () => {
    expect(sternResearchMult({ sternenfahrer: 700 })).toBeCloseTo(0.91)
    const s = newPlayerState(0)
    s.buildings.genlabor = 3; s.buildings.sonar = 1; s.buildings.plasmazapfer = 5; s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }
    const a = startResearch(s, 'warpfeld', 0) as ReturnType<typeof newPlayerState>
    const b = startResearch({ ...s, rep: { sternenfahrer: 1500 } }, 'warpfeld', 0) as ReturnType<typeof newPlayerState>
    expect(b.research!.finishAt).toBeLessThan(a.research!.finishAt)
    const c = startResearch({ ...s, rep: { sternenfahrer: 1500 } }, 'stoffwechsel', 0) as ReturnType<typeof newPlayerState>
    const d = startResearch(s, 'stoffwechsel', 0) as ReturnType<typeof newPlayerState>
    expect(c.research!.finishAt).toBe(d.research!.finishAt)
  })
})
