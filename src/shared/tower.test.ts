import { describe, it, expect } from 'vitest'
import { towerFloor, towerArmy, towerMods, towerState, triesLeft, soldReady, floorReward, TOWER_MAX_UNITS, TOWER_TRIES } from './tower'
import { simulate, winChance } from './combat'
import { countUnits } from './units'
import { newPlayerState } from './economy'

describe('Leerenturm', () => {
  const s = newPlayerState(0)
  it('Etage 1 ist eine kleine Jägerstaffel', () => {
    const f = towerFloor(1)
    expect(Object.keys(f.army)).toEqual(['jaeger'])
    expect(countUnits(f.army)).toBeLessThanOrEqual(10)
  })
  it('jede Etage ist stärker als die vorige', () => {
    for (let i = 1; i < 120; i++) expect(towerFloor(i + 1).value * (towerFloor(i + 1).guardian ? 1 : 1.3)).toBeGreaterThan(towerFloor(i).value * (towerFloor(i).guardian ? 1 : 1.3) * 0.99)
  })
  it('hohe Etagen bleiben rechenbar (begrenzte Einheitenzahl, dafür zäher)', () => {
    const f = towerFloor(150)
    expect(countUnits(f.army)).toBeLessThanOrEqual(TOWER_MAX_UNITS + 10)
    expect(f.scale).toBeGreaterThan(1)
  })
  it('Wächter auf jeder 5. Etage mit Chronit', () => {
    expect(towerFloor(5).guardian).toBe(true)
    expect(floorReward(s, 5).chronit).toBeGreaterThan(0)
    expect(floorReward(s, 4).chronit).toBe(0)
  })
  it('Frachter und Späher kämpfen nicht mit', () => {
    expect(towerArmy({ jaeger: 3, frachter: 5, spaeher: 2, tragwal: 1 })).toEqual({ jaeger: 3 })
  })
  it('20 Jäger schaffen Etage 1, aber nicht Etage 30', () => {
    const a = { jaeger: 20 }
    expect(winChance(a, towerFloor(1).army, towerMods(s, towerFloor(1)))).toBeGreaterThan(0.8)
    expect(simulate(a, towerFloor(30).army, 1, towerMods(s, towerFloor(30))).winner).not.toBe('attacker')
  })
  it('Niederlagen zählen pro Tag', () => {
    const day1 = Date.UTC(2026, 0, 1, 12)
    const t = { best: 7, day: '2026-01-01', losses: TOWER_TRIES }
    expect(triesLeft(t, day1)).toBe(0)
    expect(triesLeft(t, day1 + 86_400_000)).toBe(TOWER_TRIES)
    expect(towerState(t, day1 + 86_400_000).best).toBe(7)
  })
  it('Turmsold erst nach der ersten Etage, einmal am Tag', () => {
    const now = Date.UTC(2026, 0, 1, 12)
    expect(soldReady({ best: 0 }, now)).toBe(false)
    expect(soldReady({ best: 3 }, now)).toBe(true)
    expect(soldReady({ best: 3, soldDay: '2026-01-01' }, now)).toBe(false)
  })
})
