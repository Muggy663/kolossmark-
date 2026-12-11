import { describe, it, expect } from 'vitest'
import { dailyFor, dailyState, bumpDaily, canClaimDaily, dailyReward, dayOf, nextReset, DAILY_BONUS } from './daily'
import { playerScore } from './ranking'
import { newPlayerState } from './economy'

const T = Date.UTC(2025, 5, 1, 12)

describe('Tagesmissionen', () => {
  it('drei verschiedene, stabil pro Spieler und Tag, wechseln täglich', () => {
    const a = dailyFor('u1', '2025-06-01')
    expect(a).toHaveLength(3)
    expect(new Set(a.map((d) => d.id)).size).toBe(3)
    expect(dailyFor('u1', '2025-06-01')).toEqual(a)
    const days = new Set(Array.from({ length: 10 }, (_, i) => dailyFor('u1', `2025-06-${10 + i}`).map((d) => d.id).join()))
    expect(days.size).toBeGreaterThan(1)
  })

  it('Zähler setzen sich am neuen Tag zurück', () => {
    const d = bumpDaily(null, T, 'builds', 2)
    expect(dailyState(d, T).counts.builds).toBe(2)
    expect(dailyState(d, T + 24 * 3600_000).counts.builds).toBeUndefined()
    expect(nextReset(T) - T).toBe(12 * 3600_000)
    expect(dayOf(T)).toBe('2025-06-01')
  })

  it('Einlösen nur wenn erfüllt, Truhe nach allen dreien', () => {
    const list = dailyFor('u1', dayOf(T))
    let d = dailyState(null, T)
    expect(canClaimDaily('u1', d, list[0].id)).toBe('notDone')
    for (const q of list) d = bumpDaily(d, T, q.key, q.goal)
    expect(canClaimDaily('u1', d, list[0].id)).toBeNull()
    expect(canClaimDaily('u1', d, DAILY_BONUS)).toBe('notDone')
    d.claimed.push(...list.map((q) => q.id))
    expect(canClaimDaily('u1', d, DAILY_BONUS)).toBeNull()
    expect(canClaimDaily('u1', d, list[0].id)).toBe('claimed')
    expect(canClaimDaily('u1', d, 'd_quatsch')).toBe('unknown')
  })

  it('Belohnung wächst mit dem Ausbau, Truhe ist größer', () => {
    const s = newPlayerState(0)
    const big = newPlayerState(0); big.buildings.erzbohrer = 10
    expect(dailyReward(big).erz).toBeGreaterThan(dailyReward(s).erz)
    expect(dailyReward(s, true).erz).toBeGreaterThan(dailyReward(s).erz)
  })
})

describe('Rangliste', () => {
  it('Punkte steigen mit Gebäuden, Genen und Armee', () => {
    const s = newPlayerState(0)
    const base = playerScore(s).total
    s.buildings.erzbohrer = 8; s.genes.stoffwechsel = 3; s.ships.lanze = 50
    const p = playerScore(s)
    expect(p.total).toBeGreaterThan(base)
    expect(p.build).toBeGreaterThan(0); expect(p.genes).toBeGreaterThan(0); expect(p.army).toBeGreaterThan(0)
  })
})
