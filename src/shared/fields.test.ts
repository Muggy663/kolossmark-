import { describe, expect, it } from 'vitest'
import { fitCargo, debrisOf, harvest, cometAt, nextCometAt, cometPos, planToField, DEBRIS_SHARE } from './fields'
import { UNITS } from './units'
import { HOUR } from './world'

describe('Trümmer und Kometen', () => {
  it('30 % der zerstörten Schiffe bleiben als Trümmer', () => {
    const d = debrisOf({ lanze: 10, jaeger: 5 }, { lanze: 6, jaeger: 5 })
    expect(d.erz).toBe(Math.floor(UNITS.lanze.cost.erz * 4 * DEBRIS_SHARE))
    expect(debrisOf({ jaeger: 3 }, { jaeger: 3 }).erz).toBe(0)
  })
  it('Einsammeln nach Laderaum, anteilig', () => {
    const r = harvest({ erz: 1000, kristall: 1000, plasma: 0 }, 500)
    expect(r.erz + r.kristall).toBeLessThanOrEqual(500)
    expect(r.erz).toBe(r.kristall)
    expect(harvest({ erz: 100, kristall: 0, plasma: 0 }, 1e6).erz).toBe(100)
  })
  it('Kometen kommen regelmäßig und ziehen eine Gerade', () => {
    const t = nextCometAt(Date.UTC(2026, 11, 10))
    const c = cometAt(t + HOUR)!
    expect(c).not.toBeNull()
    expect(cometAt(t - HOUR)?.id ?? null).not.toBe(c.id)
    const a = cometPos(c, c.start), b = cometPos(c, c.until)
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1500)
    const p = planToField({ x: 0, y: 0 }, c.start, 300, (x) => cometPos(c, x))!
    const at = cometPos(c, p.arriveAt)
    expect(Math.hypot(at.x - p.point.x, at.y - p.point.y)).toBeLessThan(1)
  })
})
describe('Passende Fracht', () => {
  const ships = (o: Partial<Record<string, number>>) => o as never
  it('Frachtlarven allein, wenn sie reichen', () => {
    const r = fitCargo(4000, ships({ frachter: 10, tragwal: 5 }))
    expect(r.pick.frachter).toBe(3); expect(r.pick.tragwal).toBe(0); expect(r.complete).toBe(true); expect(r.cargo).toBeGreaterThanOrEqual(4000)
  })
  it('Tragwale kommen dazu, wenn die Frachtlarven nicht reichen, und zwar so knapp wie möglich', () => {
    const r = fitCargo(20000, ships({ frachter: 3, tragwal: 5 }))
    expect(r.complete).toBe(true); expect(r.pick.tragwal).toBeGreaterThan(0)
    const over = r.cargo - 20000
    expect(over).toBeLessThan(7000)
    expect(r.extra).toEqual([])
  })
  it('andere Schiffe füllen den Rest, wenn Frachtlarven und Tragwale nicht reichen', () => {
    const r = fitCargo(20000, ships({ frachter: 2, tragwal: 1, jaeger: 400, lanze: 50 }))
    expect(r.pick.frachter).toBe(2); expect(r.pick.tragwal).toBe(1)
    expect(r.complete).toBe(true); expect(r.extra.length).toBeGreaterThan(0); expect(r.pick.jaeger).toBeGreaterThan(0)
    expect(r.pick.spaeher).toBe(0)
  })
  it('reicht die ganze Flotte nicht, fährt alles mit und es gibt den Anteil', () => {
    const r = fitCargo(1_000_000, ships({ frachter: 5, tragwal: 2, jaeger: 100, spaeher: 40 }))
    expect(r.complete).toBe(false); expect(r.share).toBeGreaterThan(0); expect(r.share).toBeLessThan(0.1)
    expect(r.pick.frachter).toBe(5); expect(r.pick.tragwal).toBe(2); expect(r.pick.jaeger).toBe(100); expect(r.pick.spaeher).toBe(0)
  })
  it('Laderaum-Boni zählen, nichts zu holen heißt nichts schicken, ohne Schiffe bleibt es leer', () => {
    expect(fitCargo(1500, ships({ frachter: 10 }), 2).pick.frachter).toBe(1)
    expect(fitCargo(0, ships({ frachter: 10 })).pick.frachter).toBe(0)
    const none = fitCargo(5000, ships({}))
    expect(none.complete).toBe(false); expect(none.cargo).toBe(0); expect(none.share).toBe(0)
  })
})
