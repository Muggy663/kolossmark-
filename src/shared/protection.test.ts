import { describe, it, expect } from 'vitest'
import { newPlayerState, produce, resolve, capacity, isOverloaded, OVERLOAD_DECAY } from './economy'
import { isShielded, isCloaked, CLOAK_PRODUCTION, SHIELDS } from './protection'
import { generateSystem, makePlayerColossus, HOUR, WORLD_SEED } from './world'

const T = Date.UTC(2025, 0, 1)
const { belts } = generateSystem(WORLD_SEED)
const col = makePlayerColossus(0, 'u', 'K', 'K')

describe('Schutz', () => {
  it('Schild und Tarnung erkennen', () => {
    expect(isShielded({ shieldUntil: T + 1000 }, T)).toBe(true)
    expect(isShielded({ shieldUntil: T - 1 }, T)).toBe(false)
    expect(isCloaked({ cloakedSince: T })).toBe(true)
    expect(isCloaked({ cloakedSince: null })).toBe(false)
    expect(isCloaked({ cloakedSince: null, divingUntil: T + 1000 }, T)).toBe(true)
    expect(isCloaked({ cloakedSince: null, divingUntil: T - 1 }, T)).toBe(false)
    expect(SHIELDS.map((s) => s.hours)).toEqual([8, 24, 72])
  })
  it('Tarnnebel drosselt die Produktion', () => {
    const a = newPlayerState(T)
    const b = newPlayerState(T); b.cloakedSince = T
    const pa = produce(a, col, belts, T, T + HOUR), pb = produce(b, col, belts, T, T + HOUR)
    expect(pb.erz / pa.erz).toBeCloseTo(CLOAK_PRODUCTION, 5)
  })
})

describe('Überladung', () => {
  it('Überschuss verdunstet, Lager bleibt', () => {
    const s = newPlayerState(T)
    const cap = capacity(0)
    s.res.erz = cap + 10000
    expect(isOverloaded(s)).toBe(true)
    const r = resolve(s, col, belts, T + 10 * HOUR)
    expect(r.res.erz).toBeLessThan(cap + 10000)
    expect(r.res.erz).toBeCloseTo(cap + 10000 * Math.exp(-OVERLOAD_DECAY * 10), -1)
    expect(r.res.erz).toBeGreaterThan(cap)
  })
  it('unter dem Limit keine Verdunstung', () => {
    const s = newPlayerState(T)
    expect(isOverloaded(s)).toBe(false)
    expect(resolve(s, col, belts, T + HOUR).res.erz).toBeGreaterThan(s.res.erz)
  })
})
