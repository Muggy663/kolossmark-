import { describe, it, expect } from 'vitest'
import { outpostId, parseOutpostId, outpostBaseDefense, outpostPos } from './outposts'
import { generateSystem, WORLD_SEED } from './world'

describe('Außenposten verteidigen', () => {
  it('bildet Ziel-IDs und liest sie zurück', () => {
    const id = outpostId('abc123', 'b1')
    expect(id).toBe('op:abc123:b1')
    expect(parseOutpostId(id)).toEqual({ uid: 'abc123', belt: 'b1' })
    expect(parseOutpostId('wild4')).toBeNull()
    expect(parseOutpostId('op:x')).toBeNull()
    expect(parseOutpostId(undefined)).toBeNull()
  })
  it('Wachdrohnen wachsen mit der Stufe', () => {
    const a = outpostBaseDefense(1).jaeger, b = outpostBaseDefense(5).jaeger, c = outpostBaseDefense(10).jaeger
    expect(a).toBeGreaterThan(0)
    expect(b).toBeGreaterThan(a)
    expect(c).toBeGreaterThan(b)
    expect(c).toBeLessThan(400)
  })
  it('jeder Spieler hat seinen festen Platz im Gürtel', () => {
    const sys = generateSystem(WORLD_SEED)
    const p1 = outpostPos('u1', 'b0', sys.belts), p2 = outpostPos('u2', 'b0', sys.belts)
    expect(p1).not.toBeNull()
    expect(p1).toEqual(outpostPos('u1', 'b0', sys.belts))
    expect(p1).not.toEqual(p2)
  })
})
