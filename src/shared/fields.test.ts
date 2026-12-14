import { describe, expect, it } from 'vitest'
import { debrisOf, harvest, cometAt, nextCometAt, cometPos, planToField, DEBRIS_SHARE } from './fields'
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
