import { describe, it, expect } from 'vitest'
import { shouldRemind, comebackText, COMEBACK_FROM, COMEBACK_UNTIL } from './comeback'
const now = 1_800_000_000_000
describe('Rückkehr-Erinnerung', () => {
  const p = (idle: number, extra = {}) => ({ sessionAt: now - idle, tokens: 1, ...extra })
  it('nur im Fenster zwischen 24 und 48 Stunden', () => {
    expect(shouldRemind(p(COMEBACK_FROM - 1), now)).toBe(false)
    expect(shouldRemind(p(COMEBACK_FROM + 1), now)).toBe(true)
    expect(shouldRemind(p(COMEBACK_UNTIL), now)).toBe(false)
  })
  it('höchstens einmal je Abwesenheit', () => {
    expect(shouldRemind(p(COMEBACK_FROM + 5, { remindedAt: now - 1000 }), now)).toBe(false)
    expect(shouldRemind(p(COMEBACK_FROM + 5, { remindedAt: now - 100 * 3600_000 }), now)).toBe(true)
  })
  it('nur mit erlaubten Benachrichtigungen, nicht im Winterschlaf oder Tarnnebel', () => {
    expect(shouldRemind(p(COMEBACK_FROM + 5, { tokens: 0 }), now)).toBe(false)
    expect(shouldRemind(p(COMEBACK_FROM + 5, { dormant: 'sleep' }), now)).toBe(false)
    expect(shouldRemind(p(COMEBACK_FROM + 5, { cloaked: true }), now)).toBe(false)
    expect(shouldRemind({ tokens: 1 }, now)).toBe(false)
  })
  it('liefert immer einen Text', () => { for (const s of ['a', 'bb', 'xyz']) expect(comebackText(s).length).toBeGreaterThan(10) })
})
