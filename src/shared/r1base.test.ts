import { describe, expect, it } from 'vitest'
import { clockLabel, costGrowthPct, fullInMs, nextOutpostSlotHerz, refundAmounts, storageBlock, sumRes, waitMs } from './r1base'

const r = (erz: number, kristall = 0, plasma = 0) => ({ erz, kristall, plasma })

describe('r1base', () => {
  it('waitMs: bezahlbar = 0, sonst längste Wartezeit', () => {
    expect(waitMs(r(100), r(200), r(10), 1000)).toBe(0)
    expect(waitMs(r(300, 100), r(200, 100), r(100, 10), 1000)).toBe(3600000)
    expect(waitMs(r(300, 400), r(200, 100), r(100, 100), 1000)).toBe(3 * 3600000)
  })
  it('waitMs: nie bei Lager zu klein oder ohne Förderung', () => {
    expect(waitMs(r(2000), r(0), r(100), 1000)).toBeNull()
    expect(waitMs(r(0, 0, 50), r(0), r(100, 100, 0), 1000)).toBeNull()
  })
  it('storageBlock nennt zu große Preise', () => {
    expect(storageBlock(r(2000, 500, 1500), 1000)).toEqual(['erz', 'plasma'])
    expect(storageBlock(r(10), 1000)).toEqual([])
  })
  it('fullInMs', () => {
    expect(fullInMs(500, 1000, 250)).toBe(2 * 3600000)
    expect(fullInMs(1000, 1000, 250)).toBeNull()
    expect(fullInMs(0, 1000, 0)).toBeNull()
  })
  it('costGrowthPct', () => {
    expect(costGrowthPct(r(100, 100), r(150, 150))).toBe(50)
    expect(costGrowthPct(r(0), r(100))).toBe(0)
  })
  it('refundAmounts rundet ab und begrenzt den Anteil', () => {
    expect(refundAmounts(r(101, 50, 0), 0.5)).toEqual(r(50, 25, 0))
    expect(refundAmounts(r(100), 2)).toEqual(r(100))
    expect(refundAmounts(r(100), -1)).toEqual(r(0))
  })
  it('nextOutpostSlotHerz', () => {
    expect(nextOutpostSlotHerz(1)).toBe(6)
    expect(nextOutpostSlotHerz(6)).toBe(9)
    expect(nextOutpostSlotHerz(10)).toBe(12)
    expect(nextOutpostSlotHerz(12)).toBeNull()
  })
  it('sumRes', () => {
    expect(sumRes([r(1, 2, 3), r(10, 20, 30)])).toEqual(r(11, 22, 33))
    expect(sumRes([])).toEqual(r(0))
  })
  it('clockLabel: heute nur Uhrzeit, später mit Wochentag', () => {
    const now = new Date(2026, 5, 10, 12, 0).getTime()
    expect(clockLabel(new Date(2026, 5, 10, 14, 32).getTime(), now, 'de-DE')).toBe('14:32')
    expect(clockLabel(new Date(2026, 5, 11, 3, 10).getTime(), now, 'de-DE')).toMatch(/^\S+ 03:10$/)
  })
})
