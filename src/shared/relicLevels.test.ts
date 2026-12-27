import { describe, it, expect } from 'vitest'
import {
  rollFragment, parseFrag, fragKey, swapCost, swapFragment, upgradeRelic, relicLevel, relicProd, relicSpeed, relicHull, relicBuild, relicBreed,
  relicBonusPct, nextLevelCost, relicSpares, firstFragmentSure, FRAGMENT_CHANCE, RELIC_LEVEL_COSTS, RELIC_MAX_LEVEL,
} from './relics'

describe('Relikte: Seltenheit und Stufen', () => {
  it('6. Teil ist selten, Chancen sind niedrig', () => {
    let six = 0, n = 0
    for (let i = 0; i < 6000; i++) { const f = rollFragment('x' + i, 1); if (f) { n++; if (parseFrag(f)!.n === 6) six++ } }
    expect(six / n).toBeGreaterThan(0.025)
    expect(six / n).toBeLessThan(0.08)
    for (const c of Object.values(FRAGMENT_CHANCE)) expect(c).toBeLessThanOrEqual(0.3)
    expect(swapCost(1)).toBe(4)
    expect(swapCost(6)).toBe(8)
  })
  it('erstes Fragment sicher nur ohne Fragmente, Relikte und Merker', () => {
    expect(firstFragmentSure({}, [], false)).toBe(true)
    expect(firstFragmentSure({ 'frag:gesang:1': 0 }, undefined, undefined)).toBe(true)
    expect(firstFragmentSure({ 'frag:gesang:1': 1 }, [], false)).toBe(false)
    expect(firstFragmentSure({}, ['gesang'], false)).toBe(false)
    expect(firstFragmentSure({}, [], true)).toBe(false)
  })
  it('Stufe 1 entspricht dem alten Bonus, Stufe 5 ist 1,8-fach', () => {
    expect(relicProd(['gesang'])).toBe(1.06)
    expect(relicSpeed(['sternkarte'])).toBe(1.1)
    expect(relicHull(['urpanzer'])).toBe(1.1)
    expect(relicBuild(['zeitkristall'])).toBe(0.9)
    expect(relicBreed(['brutsamen'])).toBe(0.9)
    expect(relicProd([])).toBe(1)
    expect(relicProd(['lv:gesang:3'])).toBe(1)       // Stufe ohne Relikt zählt nicht
    const r5 = ['gesang', 'zeitkristall', 'lv:gesang:5', 'lv:zeitkristall:5']
    expect(relicProd(r5)).toBeCloseTo(1 + 0.06 * 1.8, 10)
    expect(relicBuild(r5)).toBeCloseTo(1 - 0.1 * 1.8, 10)
    expect(relicBonusPct('sternkarte', 5)).toBe(18)
    expect(relicBonusPct('gesang', 2)).toBe(7.2)
    expect(relicLevel(['gesang', 'lv:gesang:99'], 'gesang')).toBe(RELIC_MAX_LEVEL)
    expect(relicLevel(['gesang', 'lv:gesang:x'], 'gesang')).toBe(1)
  })
  it('Verbesserung: Kosten, Fehler, Bezahlung, Rückwärtskompatibilität', () => {
    const frags: Record<string, number> = {}
    for (let i = 1; i <= 5; i++) frags[fragKey('urpanzer', i)] = 1   // 5 Stück: noch zu wenig
    expect(upgradeRelic(frags, ['urpanzer'], 'quatsch')).toEqual({ error: 'unknown' })
    expect(upgradeRelic(frags, [], 'urpanzer')).toEqual({ error: 'missing' })
    expect(upgradeRelic(frags, ['urpanzer'], 'urpanzer')).toEqual({ error: 'poor' })
    expect(RELIC_LEVEL_COSTS).toEqual([6, 12, 20, 30])
    let f = { ...frags, [fragKey('urpanzer', 1)]: 4, [fragKey('urpanzer', 2)]: 4, [fragKey('urpanzer', 6)]: 3 }   // 5 + 3 + 3 = 11 Stück
    let relics = ['gesang', 'urpanzer']
    const a = upgradeRelic(f, relics, 'urpanzer')
    if ('error' in a) throw new Error(a.error)
    expect(a.level).toBe(2); expect(a.paid).toBe(6)
    expect(relicSpares(a.fragments, 'urpanzer')).toBe(relicSpares(f, 'urpanzer') - 6)
    expect(Object.values(a.fragments).every((c) => c >= 0)).toBe(true)
    expect(a.relics).toContain('gesang'); expect(a.relics).toContain('urpanzer')
    expect(a.relics.filter((x) => x.startsWith('lv:urpanzer')).length).toBe(1)
    expect(f[fragKey('urpanzer', 1)]).toBe(4)        // Eingabe unverändert
    // Stufe 2 → 3 kostet 12
    f = a.fragments; relics = a.relics
    expect(nextLevelCost(2)).toBe(12)
    expect(upgradeRelic(f, relics, 'urpanzer')).toEqual({ error: 'poor' })
    // Höchststufe
    expect(upgradeRelic({ [fragKey('urpanzer', 1)]: 99 }, ['urpanzer', 'lv:urpanzer:5'], 'urpanzer')).toEqual({ error: 'max' })
    expect(nextLevelCost(5)).toBeNull()
  })
  it('Tausch: doppelte Teile eines Relikts mit Stufe bleiben tauschbar', () => {
    const r = swapFragment({ 'frag:urpanzer:1': 6 }, ['urpanzer', 'lv:urpanzer:2'], 'frag:gesang:1')
    if ('error' in r) throw new Error(r.error)
    expect(r.fragments['frag:urpanzer:1']).toBe(6 - swapCost(1))
    expect(swapFragment({ 'frag:urpanzer:1': 3 }, ['urpanzer'], 'frag:gesang:1')).toEqual({ error: 'poor' })
  })
})
