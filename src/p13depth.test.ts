import { describe, it, expect } from 'vitest'
import { tiltActive, tiltVars, TILT_MAX_X, TILT_MAX_Y } from './p13depth'

const base = { pointerType: 'mouse', lessMotion: false, perf: 'ausgewogen', akku: false, coarse: false }

describe('p13depth', () => {
  it('Neigung läuft nur mit Maus ohne Einschränkungen', () => {
    expect(tiltActive(base)).toBe(true)
    expect(tiltActive({ ...base, perf: 'hoch' })).toBe(true)
  })
  it('Neigung ist aus bei Touch, Stift, weniger Bewegung, sparsam und Akku-Modus', () => {
    expect(tiltActive({ ...base, pointerType: 'touch' })).toBe(false)
    expect(tiltActive({ ...base, pointerType: 'pen' })).toBe(false)
    expect(tiltActive({ ...base, lessMotion: true })).toBe(false)
    expect(tiltActive({ ...base, perf: 'sparsam' })).toBe(false)
    expect(tiltActive({ ...base, akku: true })).toBe(false)
    expect(tiltActive({ ...base, coarse: true })).toBe(false)
  })
  it('Winkel bleiben in den Grenzen', () => {
    const a = tiltVars(0, 0)
    expect(a.kx).toBe(-TILT_MAX_X)
    expect(a.ky).toBe(TILT_MAX_Y)
    const b = tiltVars(5, -3)
    expect(b.kx).toBe(TILT_MAX_X)
    expect(b.ky).toBe(TILT_MAX_Y)
    expect(b.lx).toBe(100)
    expect(b.ly).toBe(0)
    const m = tiltVars(0.5, 0.5)
    expect(Math.abs(m.kx)).toBe(0)
    expect(Math.abs(m.ky)).toBe(0)
  })
})
