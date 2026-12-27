import { describe, it, expect } from 'vitest'
import { marketUnitPrice, suggestWantAmount, suggestGiveAmount, offerValid } from './market'
import { tradeNeed, tradeQuote } from './frontier'
const off = (gk: string, ga: number, wk: string, wa: number, auction = false) => ({ give: { key: gk, amount: ga }, want: { key: wk, amount: wa }, auction: auction ? { minBid: 1 } : null }) as never
describe('Marktpreis-Vorschlag', () => {
  it('ohne Angebote gilt der Grundwert', () => {
    const p = marketUnitPrice('erz', 'plasma', [])
    expect(p.basis).toBe('grundwert')
    expect(p.price).toBeCloseTo(1 / 3, 6)
    expect(suggestWantAmount('erz', 3000, 'plasma', [])).toBe(1000)
  })
  it('Median offener Angebote, auch in Gegenrichtung, Auktionen zählen nicht', () => {
    const offers = [off('erz', 1000, 'plasma', 400), off('erz', 1000, 'plasma', 500), off('plasma', 300, 'erz', 1000), off('erz', 1000, 'plasma', 10, true)]
    const p = marketUnitPrice('erz', 'plasma', offers)
    expect(p.basis).toBe('angebote'); expect(p.n).toBe(3)
    expect(p.price).toBeCloseTo(0.4, 6)
  })
  it('Vorschlag bleibt im erlaubten Bereich', () => {
    const p = marketUnitPrice('erz', 'plasma', [off('erz', 1000, 'plasma', 1)])
    expect(offerValid({ key: 'erz', amount: 1000 }, { key: 'plasma', amount: Math.round(1000 * p.price) })).toBe(true)
    const give = suggestGiveAmount('erz', 'plasma', 25000, [])
    expect(give).toBe(75000)
  })
})
describe('Nomadenhandel „Ich brauche“ (tradeNeed)', () => {
  const got = (bazaar: boolean) => (n: number) => Math.floor(tradeQuote('s0', 'erz', 'plasma', n, '2026-01-01', bazaar))
  it('liefert den kleinsten Einsatz, der die Wunschmenge bringt', () => {
    for (const bazaar of [true, false]) for (const want of [1, 7, 250, 25000, 99999]) {
      const need = tradeNeed(want, got(bazaar))!
      expect(got(bazaar)(need)).toBeGreaterThanOrEqual(want)
      if (need > 1) expect(got(bazaar)(need - 1)).toBeLessThan(want)
    }
  })
  it('null bei unmöglichen oder ungültigen Mengen', () => {
    expect(tradeNeed(0, got(true))).toBeNull()
    expect(tradeNeed(1.5e9, got(true))).toBeNull()
    expect(tradeNeed(5, () => 0)).toBeNull()
  })
})
