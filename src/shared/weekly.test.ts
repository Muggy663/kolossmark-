import { describe, expect, it } from 'vitest'
import { bumpDaily, canClaimWeekly, dailyState, loginStreakBonus, nextLoginStreak, weekOf, weeklyFor, WEEKLY_BONUS } from './daily'

const MON = Date.parse('2026-12-14T10:00:00Z') // Montag
const DAY = 86400000

describe('Wochenaufträge', () => {
  it('Woche beginnt montags (UTC)', () => {
    expect(weekOf(MON)).toBe('2026-12-14')
    expect(weekOf(MON + 6 * DAY)).toBe('2026-12-14')
    expect(weekOf(MON + 7 * DAY)).toBe('2026-12-21')
    expect(weekOf(MON - 1 * DAY)).toBe('2026-12-07')
  })
  it('drei verschiedene Aufträge, fest pro Spieler und Woche', () => {
    const a = weeklyFor('u1', '2026-12-14')
    expect(a).toHaveLength(3)
    expect(new Set(a.map((q) => q.key)).size).toBe(3)
    expect(weeklyFor('u1', '2026-12-14')).toEqual(a)
  })
  it('Zähler laufen über Tageswechsel weiter und setzen sich zur neuen Woche zurück', () => {
    let d = bumpDaily(null, MON, 'builds', 3)
    d = bumpDaily(d, MON + DAY, 'builds', 2)
    expect(d.counts.builds).toBe(2)
    expect(d.wcounts?.builds).toBe(5)
    d = bumpDaily(d, MON + 7 * DAY, 'builds', 1)
    expect(d.wcounts?.builds).toBe(1)
  })
  it('einlösen erst bei erfülltem Ziel, Truhe erst nach allen drei', () => {
    const q = weeklyFor('u1', weekOf(MON))
    let d = dailyState(null, MON)
    expect(canClaimWeekly('u1', d, q[0].id)).toBe('notDone')
    d = bumpDaily(d, MON, q[0].key, q[0].goal)
    expect(canClaimWeekly('u1', d, q[0].id)).toBeNull()
    expect(canClaimWeekly('u1', d, WEEKLY_BONUS)).toBe('notDone')
    d.wclaimed = q.map((x) => x.id)
    expect(canClaimWeekly('u1', d, WEEKLY_BONUS)).toBeNull()
    expect(canClaimWeekly('u1', d, q[0].id)).toBe('claimed')
  })
})

describe('Tagesserie-Vorschau', () => {
  it('nächster Tag zählt weiter, Lücke halbiert, Bonus gedeckelt', () => {
    expect(nextLoginStreak(null, MON)).toBe(1)
    expect(nextLoginStreak({ day: '2026-12-14', count: 4 }, MON)).toBe(5)
    expect(nextLoginStreak({ day: '2026-12-13', count: 4 }, MON)).toBe(5)
    expect(nextLoginStreak({ day: '2026-12-10', count: 8 }, MON)).toBe(4)
    expect(loginStreakBonus(20)).toEqual({ chronit: 10, erz: 5000 })
  })
})
