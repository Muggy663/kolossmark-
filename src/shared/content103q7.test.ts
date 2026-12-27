import { describe, it, expect } from 'vitest'
import {
  extraEventAt, extraEventOfDay, extraBreedMult, extraSplitterMult, extraCargoMult, TITLES_Q7, CAREERS_Q7, MONTH_THEMES_2027,
  monthTheme, LORE_Q7, loreOfDay, tickerLinesQ7, STREAK_MILESTONES, streakReady, TRADER_POOL, traderOffers, traderOfferById, traderApply, zeichenLogCount,
} from './content103q7'
import { eventAt, eventBreedMult, eventSplitterMult, eventRaidCargoMult } from './events'
import { TITLE_BY_ID } from './titles'
import { CAREER_BY_ID } from './careers'
import { dailyFor, dailyState, bumpDaily } from './daily'
import { emptyStats, type QuestContext } from './quests'

const DAY = 86_400_000
describe('q7: Zusatzereignisse', () => {
  it('Mittwoch wechselt, Freitag Nebelflut, sonst nichts; Grundplan bleibt', () => {
    const wed = Date.UTC(2026, 11, 9, 12), fri = Date.UTC(2026, 11, 11, 12)
    const keys = [wed, wed + 7 * DAY].map((t) => extraEventAt(t)?.key)
    expect(new Set(keys).size).toBe(2)
    expect(keys.sort()).toEqual(['kometenschauer', 'walzug'])
    expect(extraEventAt(fri)?.key).toBe('nebelflut')
    expect(extraEventOfDay(Math.floor(Date.UTC(2026, 11, 8) / DAY))).toBeNull()
    expect(eventAt(wed)).toBeNull()
    expect(eventBreedMult(fri)).toBe(0.85)
    expect(extraBreedMult(wed)).toBe(1)
    const kom = [wed, wed + 7 * DAY].find((t) => extraEventAt(t)?.key === 'kometenschauer')!
    const wal = [wed, wed + 7 * DAY].find((t) => extraEventAt(t)?.key === 'walzug')!
    expect(eventSplitterMult(kom)).toBe(2); expect(extraSplitterMult(wal)).toBe(1)
    expect(eventRaidCargoMult(wal)).toBe(1.25); expect(extraCargoMult(kom)).toBe(1)
    expect(eventRaidCargoMult(Date.UTC(2026, 11, 12, 12))).toBe(1.5)
  })
})
describe('q7: Titel und Karrieren', () => {
  const ctx = (stats: Record<string, number>): QuestContext => ({ s: { buildings: {}, genes: {}, ships: {}, defense: {} } as never, stats: { ...emptyStats(), ...stats } as never, inHerd: false })
  it('Titel sind eingehängt, eindeutig und erreichbar', () => {
    for (const t of TITLES_Q7) expect(TITLE_BY_ID.get(t.id)).toBe(t)
    expect(TITLES_Q7.find((t) => t.id === 'rissveteran')!.progress(ctx({ divesWon: 30 }))).toEqual([25, 25])
    expect(TITLES_Q7.find((t) => t.id === 'treuer')!.progress(ctx({}))).toEqual([0, 30])
  })
  it('Karrieren wachsen streng und sind eingehängt', () => {
    for (const c of CAREERS_Q7) {
      expect(CAREER_BY_ID.get(c.id)).toBe(c)
      for (let i = 1; i < 30; i++) expect(c.target(i), c.id).toBeGreaterThan(c.target(i - 1))
    }
    expect(CAREER_BY_ID.get('songs')!.value(ctx({ songs: 7 }))).toBe(7)
  })
})
describe('q7: Tagesmission Tauchgänge', () => {
  it('lässt sich zählen und kommt im Pool vor', () => {
    expect(bumpDaily(null, 1e12, 'dives', 2).counts.dives).toBe(2)
    let seen = false
    for (let i = 0; i < 400 && !seen; i++) seen = dailyFor('u' + i, '2027-01-05').some((d) => d.key === 'dives')
    expect(seen).toBe(true)
    expect(dailyState(null, 1e12).counts).toEqual({})
  })
})
describe('q7: Ticker, Meilensteine, Händler', () => {
  it('Monatsthemen und Lore', () => {
    expect(MONTH_THEMES_2027).toHaveLength(12)
    expect(monthTheme(Date.UTC(2027, 0, 5))?.name).toBe('Sternenwacht')
    expect(monthTheme(Date.UTC(2026, 5, 5))).toBeNull()
    expect(LORE_Q7.length).toBeGreaterThanOrEqual(25)
    expect(new Set(LORE_Q7).size).toBe(LORE_Q7.length)
    expect(loreOfDay(0)).toBe(LORE_Q7[0])
    expect(tickerLinesQ7(Date.UTC(2027, 0, 6, 12)).length).toBe(3)
  })
  it('Serien-Meilensteine sind einmalig', () => {
    expect(STREAK_MILESTONES.map((m) => m.days)).toEqual([...STREAK_MILESTONES.map((m) => m.days)].sort((a, b) => a - b))
    expect(streakReady(14, []).map((m) => m.days)).toEqual([7, 14])
    expect(streakReady(14, [7]).map((m) => m.days)).toEqual([14])
    expect(streakReady(3, [])).toEqual([])
  })
  it('Händlerangebote: drei verschiedene, fairer Kurs, Kauf prüft Lager', () => {
    for (let w = 0; w < 20; w++) { const o = traderOffers(w * 7 * DAY); expect(new Set(o.map((x) => x.id)).size).toBe(3) }
    for (const o of TRADER_POOL) {
      const give = (o.give.erz ?? 0) + (o.give.kristall ?? 0) + (o.give.plasma ?? 0)
      const get = (o.get.erz ?? 0) + (o.get.kristall ?? 0) + (o.get.plasma ?? 0)
      if (!o.get.chronit) { expect(get).toBeGreaterThanOrEqual(give); expect(get).toBeLessThanOrEqual(give * 1.15) }
    }
    const t = Date.UTC(2027, 0, 6)
    const o = traderOffers(t)[0]
    expect(traderOfferById(t, o.id)).toBe(o)
    expect(traderOfferById(t, 'x')).toBeNull()
    expect(traderApply({ erz: 0, kristall: 0, plasma: 0 }, o)).toBeNull()
    const r = traderApply({ erz: 99999, kristall: 99999, plasma: 99999 }, o)!
    expect(r.res.erz + r.res.kristall + r.res.plasma).not.toBe(3 * 99999 - 1)
  })
  it('Sammelbuch zählt verschiedene Zeichen', () => {
    expect(zeichenLogCount({ stirn_0: 3, herz_4: 1, flanke_1: 0 })).toBe(2)
    expect(zeichenLogCount(null)).toBe(0)
  })
})
