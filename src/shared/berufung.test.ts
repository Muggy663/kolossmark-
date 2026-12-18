import { describe, it, expect } from 'vitest'
import { berufungBlock, berufungHull, berufungAttack, berufungHealLevels, berufungSonar, isBerufung, berufungWechselKosten, BERUFUNG_WECHSEL_MS, BERUFUNG_WECHSEL_CHRONIT } from './berufung'

describe('Berufungen', () => {
  const now = 10 * BERUFUNG_WECHSEL_MS
  it('gibt es erst ab Kolossherz 4', () => {
    expect(berufungBlock(3, null, undefined, now, 'seher')).toMatch(/ab Kolossherz 4/)
    expect(berufungBlock(4, null, undefined, now, 'seher')).toBeNull()
  })
  it('die erste Wahl ist frei, der Wechsel nach einer Woche kostenlos, früher kostet Chronit', () => {
    expect(berufungWechselKosten(null, undefined, now)).toBe(0)
    expect(berufungWechselKosten('seher', now - 1000, now)).toBe(BERUFUNG_WECHSEL_CHRONIT)
    expect(berufungWechselKosten('seher', now - BERUFUNG_WECHSEL_MS - 1, now)).toBe(0)
    expect(berufungBlock(6, 'seher', now - 1000, now, 'bollwerk')).toBeNull()
    expect(berufungBlock(6, 'seher', now - BERUFUNG_WECHSEL_MS - 1, now, 'seher')).toMatch(/schon/)
  })
  it('wirkt klein und nur bei der passenden Berufung', () => {
    expect(berufungHull('bollwerk')).toBe(1.1); expect(berufungHull('seher')).toBe(1); expect(berufungHull(undefined)).toBe(1)
    expect(berufungAttack('klingenwal')).toBe(1.05); expect(berufungAttack('bollwerk')).toBe(1)
    expect(berufungHealLevels('quellwal')).toBeCloseTo(1.25); expect(berufungHealLevels(null)).toBe(0)
    expect(berufungSonar('seher')).toBe(1.15); expect(berufungSonar('quellwal')).toBe(1)
  })
  it('erkennt gültige Schlüssel', () => {
    expect(isBerufung('seher')).toBe(true); expect(isBerufung('dieb')).toBe(false); expect(isBerufung(5)).toBe(false)
  })
})
