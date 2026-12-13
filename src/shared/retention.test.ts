import { describe, expect, it } from 'vitest'
import { welcomeGift, WELCOME_MAX_DAYS } from './welcome'
import { TITLES, titleEarned } from './titles'
import { newPlayerState } from './economy'
import { emptyStats } from './quests'

const DAY = 86_400_000
describe('Willkommen zurück', () => {
  it('erst ab drei Tagen, gedeckelt', () => {
    expect(welcomeGift(2.9 * DAY, 5)).toBeNull()
    const g = welcomeGift(4 * DAY, 5)!
    expect(g.days).toBe(4)
    expect(g.chronit).toBe(16)
    expect(welcomeGift(60 * DAY, 5)!.erz).toBe(welcomeGift(WELCOME_MAX_DAYS * DAY, 5)!.erz)
    expect(welcomeGift(4 * DAY, 10)!.erz).toBeGreaterThan(g.erz)
  })
})
describe('Ehrentitel', () => {
  it('eindeutige IDs und Fortschritt aus dem Spielstand', () => {
    expect(new Set(TITLES.map((t) => t.id)).size).toBe(TITLES.length)
    const c = { s: newPlayerState(0), stats: emptyStats(), inHerd: false }
    const jaeger = TITLES.find((t) => t.id === 'jaeger')!
    expect(titleEarned(jaeger, c)).toBe(false)
    c.stats.raidsWon = 25
    expect(titleEarned(jaeger, c)).toBe(true)
  })
})
