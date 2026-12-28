import { describe, it, expect } from 'vitest'
import { shortHash, weekOf, sumWeek, estimateEur, opsOf, giftFlags, tradeFlags, brakeFlags, minigameFlags, isAdminAction, ADMIN_ACTIONS, type UsageDay } from './p11ops'

describe('p11ops', () => {
  it('shortHash ist stabil, kurz und unterscheidet', () => {
    expect(shortHash('abc')).toBe(shortHash('abc'))
    expect(shortHash('abc')).toHaveLength(6)
    expect(shortHash('abc')).not.toBe(shortHash('abd'))
  })
  it('weekOf: ISO-Wochen', () => {
    expect(weekOf('2026-01-01')).toBe('2026-W01')
    expect(weekOf('2026-12-31')).toBe('2026-W53')
    expect(weekOf('2027-01-03')).toBe('2026-W53')
    expect(weekOf('2027-01-04')).toBe('2027-W01')
  })
  it('sumWeek summiert nur die gewählte Woche und sortiert', () => {
    const days: UsageDay[] = [
      { day: '2026-03-02', total: 30, users: 5, calls: { sync: 20, buildUnits: 10 } },
      { day: '2026-03-03', total: 10, users: 7, calls: { sync: 10 } },
      { day: '2026-03-09', total: 99, users: 1, calls: { sync: 99 } },
    ]
    const w = sumWeek(weekOf('2026-03-02'), days)
    expect(w.days).toBe(2); expect(w.total).toBe(40); expect(w.maxUsers).toBe(7)
    expect(w.rows[0]).toMatchObject({ fn: 'sync', calls: 30 })
    expect(w.reads).toBe(30 * opsOf('sync').r + 10 * opsOf('buildUnits').r)
  })
  it('estimateEur: unter Freikontingent kostet nichts, darüber steigt es', () => {
    expect(estimateEur({ days: 7, reads: 100_000, writes: 10_000, total: 5000 }).total).toBe(0)
    const big = estimateEur({ days: 7, reads: 70_000_000, writes: 14_000_000, total: 3_000_000 })
    expect(big.firestore).toBeGreaterThan(20)
    expect(big.functions).toBeGreaterThan(0)
  })
  it('giftFlags: Absender mit vielen Empfängern und Limit mit wenigen Absendern', () => {
    const r: Parameters<typeof giftFlags>[0] = Array.from({ length: 4 }, (_, i) => ({ uid: 'u' + i, day: 'D', n: 1, from: ['Bot'] }))
    r.push({ uid: 'x', name: 'Opfer', day: 'D', n: 5, from: ['A', 'A'] })
    r.push({ uid: 'alt', day: 'ALT', n: 5, from: ['Q'] })
    const f = giftFlags(r, 'D')
    expect(f.some((x) => x.who === 'Bot' && x.kind === 'geschenke')).toBe(true)
    expect(f.some((x) => x.who === 'Opfer')).toBe(true)
    expect(f.some((x) => x.who === 'Q')).toBe(false)
  })
  it('tradeFlags: Paar zählt unabhängig von der Richtung, Selbsthandel nicht', () => {
    const p = [...Array(3).fill({ a: 'A', b: 'B' }), ...Array(2).fill({ a: 'B', b: 'A' }), { a: 'C', b: 'C' }]
    const f = tradeFlags(p)
    expect(f).toHaveLength(1)
    expect(f[0].detail).toContain('5')
    expect(tradeFlags(p, 6)).toHaveLength(0)
  })
  it('brakeFlags und minigameFlags', () => {
    expect(brakeFlags([{ day: 'a', hits: { trade: 12 } }, { day: 'b', hits: { trade: 12 }, hitUsers: { abc123: 150 } }])).toHaveLength(2)
    expect(brakeFlags([{ day: 'a', hits: { trade: 3 } }])).toHaveLength(0)
    const m = minigameFlags([{ day: 'd', list: [{ uid: 'u', name: 'Max', score: 90 }, { uid: 'v', name: 'Ok', score: 30 }] }], 90)
    expect(m).toHaveLength(1); expect(m[0].who).toBe('Max')
  })
  it('Dispatcher kennt nur eigene Aktionen', () => {
    expect(isAdminAction('grant')).toBe(true)
    expect(isAdminAction('__proto__')).toBe(false)
    expect(isAdminAction(5)).toBe(false)
    expect(new Set(ADMIN_ACTIONS).size).toBe(ADMIN_ACTIONS.length)
  })
})
