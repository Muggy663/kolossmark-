import { describe, expect, it } from 'vitest'
import { BOSSES, BOSS_GROWTH, armyValue, bossArmy, bossBonus, bossInstanceId, bossKey, bossReward, migrateBossGeneration } from './boss'

describe('Stufenleiter der Uralten (v0.100)', () => {
  it('Herden-Uralte gehören der Herde, die Brutmutter dem Spieler', () => {
    expect(bossKey('urkoloss', 'H1', 'U1')).toBe('h-H1')
    expect(bossKey('sternfresser', 'H1', 'U1')).toBe('h-H1')
    expect(bossKey('v-hueter', 'H1', 'U1')).toBe('h-H1')
    expect(bossKey('brutmutter', 'H1', 'U1')).toBe('p-U1')
    expect(bossKey('brutmutter', null, 'U1')).toBe('p-U1')
    // Ohne Herde gibt es keinen Angriff auf Herden-Uralte; die Anzeige nutzt dann die eigene (leere) Leiter
    expect(bossKey('urkoloss', null, 'U1')).toBe('p-U1')
    expect(bossInstanceId('urkoloss', 'h-H1')).toBe('urkoloss__h-H1')
  })
  it('jede Stufe ist 45 % stärker, ohne Obergrenze', () => {
    for (const id of Object.keys(BOSSES) as (keyof typeof BOSSES)[]) {
      const v0 = armyValue(bossArmy(0, id)), v1 = armyValue(bossArmy(1, id)), v10 = armyValue(bossArmy(10, id))
      expect(v1 / v0).toBeCloseTo(BOSS_GROWTH, 1)
      expect(v10 / v0).toBeGreaterThan(40)
    }
  })
  it('Beute wächst fast so schnell wie die Stärke', () => {
    const r0 = bossReward(0, 'urkoloss').erz, r5 = bossReward(5, 'urkoloss').erz
    const a0 = armyValue(bossArmy(0, 'urkoloss')), a5 = armyValue(bossArmy(5, 'urkoloss'))
    expect(r5 / r0).toBeGreaterThan(4)
    expect(r5 / r0).toBeLessThan(a5 / a0)
  })
  it('Bonus steigt mit der Stufe', () => {
    expect(bossBonus(0, 'urkoloss')).toEqual({ chronit: 10, urkern: 1 })
    expect(bossBonus(4, 'urkoloss')).toEqual({ chronit: 20, urkern: 2 })
    expect(bossBonus(0, 'brutmutter').urkern).toBe(0)
    expect(bossBonus(8, 'brutmutter')).toEqual({ chronit: 12, urkern: 2 })
  })
  it('alte Stufen werden auf gleiche Stärke umgerechnet', () => {
    expect(migrateBossGeneration(0)).toBe(0)
    expect(migrateBossGeneration(1)).toBe(1)
    expect(migrateBossGeneration(5)).toBe(3)
    expect(migrateBossGeneration(11)).toBe(5)
    // Stärke nach der Umrechnung liegt nahe der alten (linear +50 % je Stufe)
    for (const g of [1, 5, 11]) {
      const ratio = Math.pow(BOSS_GROWTH, migrateBossGeneration(g)) / (1 + 0.5 * g)
      expect(ratio).toBeGreaterThan(0.75)
      expect(ratio).toBeLessThan(1.3)
    }
  })
})
