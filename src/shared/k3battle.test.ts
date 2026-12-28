import { describe, it, expect } from 'vitest'
import { simulate, focusOf, isFocus, FOCI, FOCUS_SHARE, FOCUS_PERIOD, FOCUS_MALUS, lineOf, type Army } from './combat'
import { estimateOutlook8 } from './p8battle'

const att: Army = { jaeger: 40, lanze: 12, leviathan: 2, wespe: 10 }
const def: Army = { leviathan: 3, jaeger: 30, wespe: 20, spaeher: 10, frachter: 6 }

describe('k3 Zielwahl', () => {
  it('ohne Wahl und mit „front“ bitgleich zum bisherigen Ergebnis', () => {
    for (const seed of [1, 7919, 123456, 99]) {
      const base = simulate(att, def, seed)
      expect(simulate(att, def, seed, { attackerFocus: undefined, defenderFocus: undefined })).toEqual(base)
      expect(simulate(att, def, seed, { attackerFocus: 'front', defenderFocus: 'front' })).toEqual(base)
      const m = { attackerFormation: 'keil' as const, defenderFormation: 'schildwall' as const }
      expect(simulate(att, def, seed, { ...m, attackerFocus: 'front' })).toEqual(simulate(att, def, seed, m))
    }
  })
  it('Konstanten: 30 % des Feuers, 5 % Malus', () => {
    expect(FOCUS_SHARE / FOCUS_PERIOD).toBeCloseTo(0.3)
    expect(FOCUS_MALUS).toBe(0.95)
  })
  it('Prüfung und Rückfall der Eingabe', () => {
    expect(FOCI).toEqual(['front', 'mitte', 'hinten'])
    expect(isFocus('mitte')).toBe(true)
    expect(isFocus('vorne')).toBe(false)
    expect(focusOf('quatsch')).toBe('front')
    expect(focusOf(undefined)).toBe('front')
    expect(focusOf('hinten')).toBe('hinten')
  })
  it('deterministisch: gleiche Eingabe, gleiches Ergebnis', () => {
    const a = simulate(att, def, 42, { attackerFocus: 'hinten' }), b = simulate(att, def, 42, { attackerFocus: 'hinten' })
    expect(b).toEqual(a)
  })
  it('Hinterlinie: mehr Treffer auf Späher und Frachter in Runde 1', () => {
    let backFocus = 0, backBase = 0
    const back = (r: ReturnType<typeof simulate>) => (r.defenderStart.spaeher ?? 0) - (r.rounds[0].defender.spaeher ?? 0) + (r.defenderStart.frachter ?? 0) - (r.rounds[0].defender.frachter ?? 0)
    for (let s = 1; s <= 40; s++) {
      backBase += back(simulate(att, def, s * 31))
      backFocus += back(simulate(att, def, s * 31, { attackerFocus: 'hinten' }))
    }
    expect(backFocus).toBeGreaterThan(backBase)
  })
  it('Linie ohne Ziele: Feuer wie bisher verteilt (Rückfall), nur der Malus bleibt', () => {
    const noBack: Army = { jaeger: 20, leviathan: 2 }
    const r = simulate(att, noBack, 5, { attackerFocus: 'hinten' })
    expect(r.rounds.length).toBeGreaterThan(0)
    expect(r.rounds[0].attackerShots).toBeGreaterThan(0)
  })
  it('Linienzuordnung', () => {
    expect(lineOf('leviathan')).toBe('vorne')
    expect(lineOf('jaeger')).toBe('mitte')
    expect(lineOf('spaeher')).toBe('hinten')
  })
  it('Vorschau berücksichtigt die Wahl und bleibt ohne Wahl gleich', () => {
    const ships = { jaeger: 40, lanze: 12, wespe: 10 }
    const a = estimateOutlook8(ships, undefined, def)
    expect(estimateOutlook8(ships, undefined, def, undefined, { focus: 'front' })).toEqual(a)
    const b = estimateOutlook8(ships, undefined, def, undefined, { focus: 'hinten' })
    expect(b).not.toEqual(a)
  })
})
