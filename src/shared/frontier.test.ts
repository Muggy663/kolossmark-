import { describe, it, expect } from 'vitest'
import {
  scoutLevel, tradeQuote, tradeValue, expeditionOutcome, expeditionPoint, pirateFleet, estimateWin, EXPEDITION_HOURS,
} from './frontier'
import { dailyFor, dailyState, canReroll } from './daily'
import { armyValue } from './boss'

describe('Spionage', () => {
  it('mehr Drohnen = mehr Infos, Übermacht fängt ab', () => {
    expect(scoutLevel(1, 0)).toBe(1)
    expect(scoutLevel(3, 0)).toBe(2)
    expect(scoutLevel(6, 0)).toBe(3)
    expect(scoutLevel(5, 10)).toBe(0)
    expect(scoutLevel(10, 6)).toBe(2)
  })
  it('Siegchance plausibel', () => {
    expect(estimateWin({ lanze: 200 }, undefined, { stachel: 10 })).toBe(1)
    expect(estimateWin({ jaeger: 2 }, undefined, { plasmawerfer: 50 })).toBe(0)
    expect(estimateWin({ spaeher: 50 }, undefined, { stachel: 1 })).toBe(0)
  })
})

describe('Nomadenhandel', () => {
  it('Kurse stabil pro Tag, Gebühr außerhalb des Basars', () => {
    expect(tradeValue('s0', 'kristall', '2025-01-01')).toBe(tradeValue('s0', 'kristall', '2025-01-01'))
    const near = tradeQuote('s0', 'erz', 'kristall', 10000, '2025-01-01', true)
    const far = tradeQuote('s0', 'erz', 'kristall', 10000, '2025-01-01', false)
    expect(near).toBeGreaterThan(far)
    expect(tradeQuote('s0', 'erz', 'erz', 100, '2025-01-01', true)).toBe(0)
  })
  it('kein Gewinn durch Hin- und Rücktausch', () => {
    const k = tradeQuote('s1', 'erz', 'plasma', 30000, '2025-02-02', true)
    const back = tradeQuote('s1', 'plasma', 'erz', k, '2025-02-02', true)
    expect(back).toBeLessThan(30000)
  })
  it('Sondergüter sind wertvoll', () => {
    expect(tradeQuote('s2', 'splitter', 'erz', 1, '2025-01-01', true)).toBeGreaterThan(200)
  })
})

describe('Expeditionen', () => {
  it('deterministisch, alle Ausgänge kommen vor', () => {
    expect(expeditionOutcome('x1', { jaeger: 20 }, 2)).toEqual(expeditionOutcome('x1', { jaeger: 20 }, 2))
    const kinds = new Set(Array.from({ length: 400 }, (_, i) => expeditionOutcome(`f${i}`, { jaeger: 20, frachter: 4 }, 4).kind))
    for (const k of ['res', 'goods', 'ships', 'nothing', 'pirates', 'delay', 'void']) expect(kinds.has(k as never)).toBe(true)
    const from = { x: 600, y: 0 }
    const p = expeditionPoint('abc', from)
    const d = Math.hypot(p.x - from.x, p.y - from.y)
    expect(d).toBeGreaterThan(300); expect(d).toBeLessThan(420)
    expect(Math.hypot(p.x, p.y)).toBeGreaterThan(600)
    expect(EXPEDITION_HOURS).toContain(2)
  })
})

describe('Piraten', () => {
  it('Stärke passt sich dem Ziel an', () => {
    expect(armyValue(pirateFleet('a', 200000))).toBeGreaterThan(armyValue(pirateFleet('a', 20000)))
    expect(pirateFleet('a', 0).jaeger).toBeGreaterThanOrEqual(8)
  })
})

describe('Tagesmissionen-Würfel', () => {
  it('Ziele ausgewürfelt, Neu-Würfeln liefert andere Aufgaben', () => {
    const a = dailyFor('u9', '2025-03-03', 0), b = dailyFor('u9', '2025-03-03', 1)
    expect(a.map((d) => d.id + d.goal).join()).not.toBe(b.map((d) => d.id + d.goal).join())
    for (const d of a) expect(d.desc).toContain(String(d.goal))
    const s = dailyState(null, Date.UTC(2025, 2, 3))
    expect(canReroll(s)).toBe(true)
    s.rerolls = 1
    expect(canReroll(s)).toBe(false)
  })
})
