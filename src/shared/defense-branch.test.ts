import { describe, expect, it } from 'vitest'
import { simulate } from './combat'
import { armyValue } from './boss'
import { towerHullMult, towerAttackMult, rebuildBonus, geneUnlocked, BRANCHES } from './genome'

describe('Verteidigungs-Zweig', () => {
  it('Effekte und Baum', () => {
    expect(towerHullMult({ bollwerk: 5 })).toBeCloseTo(1.4)
    expect(towerAttackMult({ stachelgift: 2, festung: 1 })).toBeCloseTo(1.18)
    expect(rebuildBonus({ wiederaufbau: 50 })).toBe(0.2)
    expect(geneUnlocked('festung', { bollwerk: 4 })).toBe(false)
    expect(BRANCHES.find((b) => b.key === 'verteidigung')!.genes).toHaveLength(4)
  })
  it('stärkere Türme halten mehr aus, Schiffe des Verteidigers bleiben gleich', () => {
    const atk = { lanze: 60 }, def = { stachel: 80, plasmawerfer: 10 }
    const base = simulate(atk, def, 7, {})
    const strong = simulate(atk, def, 7, { defenderTowerHull: 1.8, defenderTowerAttack: 1.5 })
    expect(armyValue(strong.attackerEnd)).toBeLessThanOrEqual(armyValue(base.attackerEnd))
    expect(armyValue(strong.defenderEnd)).toBeGreaterThanOrEqual(armyValue(base.defenderEnd))
    // Nur Schiffe beim Verteidiger: Turm-Boni wirken nicht
    const ships = { jaeger: 40 }
    expect(simulate(atk, ships, 3, { defenderTowerHull: 3 }).defenderEnd).toEqual(simulate(atk, ships, 3, {}).defenderEnd)
  })
})
