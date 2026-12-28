import { describe, it, expect } from 'vitest'
import { leaveAnimates, leaveStyle, leaveKind, isReplacement, LEAVE_MS, LEAVE_FALLBACK_MS, type LeaveContext } from './k4leave'

const base: LeaveContext = { webdriver: false, reduced: false, lessMotion: false, perf: 'ausgewogen', akkuLite: false, akkuSpar: false, hidden: false }

describe('k4leave: Animation ja/nein', () => {
  it('läuft im Normalfall', () => { expect(leaveAnimates(base)).toBe(true) })
  it('nicht bei Playwright (webdriver)', () => { expect(leaveAnimates({ ...base, webdriver: true })).toBe(false) })
  it('nicht bei weniger Bewegung (System oder Spiel)', () => {
    expect(leaveAnimates({ ...base, reduced: true })).toBe(false)
    expect(leaveAnimates({ ...base, lessMotion: true })).toBe(false)
  })
  it('nicht bei Sparstufe, Akku-Modus oder verstecktem Tab', () => {
    expect(leaveAnimates({ ...base, perf: 'sparsam' })).toBe(false)
    expect(leaveAnimates({ ...base, akkuSpar: true })).toBe(false)
    expect(leaveAnimates({ ...base, hidden: true })).toBe(false)
  })
  it('Touch-Geräte (akku-lite) schließen ohne Animation, Maus-Geräte mit der vollen', () => {
    expect(leaveStyle(base)).toBe('full')
    expect(leaveStyle({ ...base, akkuLite: true })).toBeNull() // v0.106.1: auf Touch-Geräten kein Geist
    expect(leaveStyle({ ...base, akkuLite: true, webdriver: true })).toBeNull()
    expect(leaveStyle({ ...base, akkuLite: true, akkuSpar: true })).toBeNull()
  })
  it('Dauer bleibt höchstens 260 ms', () => {
    expect(LEAVE_MS).toBeLessThanOrEqual(260)
    expect(LEAVE_FALLBACK_MS).toBeGreaterThan(LEAVE_MS)
  })
})

describe('k4leave: welche Elemente', () => {
  it('Fensterhintergründe und Basis-Leiste', () => {
    expect(leaveKind('DIV', ['overlay'])).toBe('modal')
    expect(leaveKind('DIV', ['acc-back'])).toBe('modal')
    expect(leaveKind('DIV', ['legal-back'])).toBe('modal')
    expect(leaveKind('DIV', ['sc-back'])).toBe('modal')
    expect(leaveKind('ASIDE', ['base', 'tall'])).toBe('sheet')
  })
  it('anderes, Geister und Vue-Übergänge nicht', () => {
    expect(leaveKind('DIV', ['toast'])).toBeNull()
    expect(leaveKind('DIV', ['overlay', 'km-k4-ghost'])).toBeNull()
    expect(leaveKind('DIV', ['overlay', 'fade-leave-active'])).toBeNull()
    expect(leaveKind('DIV', ['base'])).toBeNull()
  })
  it('Ersatz im selben Durchgang erzeugt keinen Geist', () => {
    expect(isReplacement(['overlay'], [['overlay']])).toBe(true)
    expect(isReplacement(['overlay'], [['toast']])).toBe(false)
    expect(isReplacement(['overlay'], [])).toBe(false)
  })
})
