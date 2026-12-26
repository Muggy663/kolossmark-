import { describe, expect, it } from 'vitest'
import { RIVALS, rivalScore, rivalRow, withRivals, nextRival, isRival, rivalCycle } from './rivals'

const T = Date.UTC(2026, 11, 26)
const DAY = 86_400_000

describe('Rivalen', () => {
  it('Punkte bleiben zwischen 3 % und 100 % der Obergrenze', () => {
    for (const r of RIVALS) for (let d = 0; d < 200; d += 0.5) {
      const s = rivalScore(r, T + d * DAY)
      expect(s).toBeGreaterThanOrEqual(Math.round(r.cap * 0.03))
      expect(s).toBeLessThanOrEqual(r.cap)
    }
  })
  it('wachsen innerhalb eines Zyklus und werden danach wiedergeboren', () => {
    const r = RIVALS[2]
    const start = T - rivalCycle(r, T) * r.days * DAY + 1
    expect(rivalScore(r, start + 5 * DAY)).toBeGreaterThan(rivalScore(r, start + DAY))
    expect(rivalScore(r, start + r.days * DAY + DAY)).toBeLessThan(rivalScore(r, start + (r.days - 1) * DAY))
  })
  it('Aufteilung ergibt die Gesamtpunkte, IDs sind als Rivale erkennbar', () => {
    for (const r of RIVALS) {
      const row = rivalRow(r, T)
      expect(row.build + row.genes + row.army).toBe(row.score)
      expect(isRival(row.uid)).toBe(true)
    }
    expect(isRival('NwcHfK0a7cNyz32SHxva54WHNLC2')).toBe(false)
  })
  it('mischt Rivalen nach Punkten unter echte Spieler', () => {
    const me = { uid: 'u1', name: 'A', colossus: 'B', herdTag: null, score: 50, build: 30, genes: 0, army: 20, raids: 1 }
    const list = withRivals([me], T)
    expect(list).toHaveLength(RIVALS.length + 1)
    for (let i = 1; i < list.length; i++) expect(list[i - 1].score).toBeGreaterThanOrEqual(list[i].score)
  })
  it('Einsteiger haben immer einen Rivalen in Reichweite', () => {
    for (let d = 0; d < 120; d += 1) {
      const n = nextRival(10, T + d * DAY)
      expect(n).not.toBeNull()
      expect(n!.score).toBeLessThan(2000)
    }
    expect(nextRival(10_000_000, T)).toBeNull()
  })
})
