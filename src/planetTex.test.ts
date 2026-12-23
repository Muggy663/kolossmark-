import { describe, expect, it } from 'vitest'
import { planetLook } from './planetTex'

describe('planetLook', () => {
  it('gibt den Seraph-7-Planeten feste Typen', () => {
    expect(planetLook('p1').kind).toBe('ocean')
    expect(planetLook('p4')).toMatchObject({ kind: 'gas', rings: true })
  })
  it('ist für andere Kennungen deterministisch und gültig', () => {
    for (const id of ['x1', 'vorrh-3', 'abc']) {
      const a = planetLook(id)
      expect(planetLook(id)).toEqual(a)
      expect(['rock', 'ocean', 'gas', 'ice', 'lava']).toContain(a.kind)
      if (a.kind === 'gas') expect(a.rings).toBe(true)
    }
  })
})
