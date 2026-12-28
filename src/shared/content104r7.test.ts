import { describe, it, expect } from 'vitest'
import { RIFT_EVENTS_R7, TITLES_R7, CAREERS_R7, TRADER_R7, DAILY_TITLES_R7, TOWER_FLAVOR_R7, TOWER_GUARDIAN_FLAVOR_R7 } from './content104r7'
import { RIFT_EVENTS, eventFor, applyEvent, makeSlot } from './dungeon'
import { TITLES, TITLE_BY_ID, titleEarned } from './titles'
import { CAREERS, CAREER_BY_ID, careerReward } from './careers'
import { TRADER_POOL, traderOffers } from './content103q7'
import { dailyFor, weeklyFor } from './daily'
import { TOWER_RULES, floorFlavor, floorRule } from './tower'
import { emptyStats, type QuestContext } from './quests'
import { newPlayerState } from './economy'

const DAY = 86_400_000
const ctx = (stats: Record<string, number>): QuestContext => ({ s: { buildings: {}, genes: {}, ships: {}, defense: {} } as never, stats: { ...emptyStats(), ...stats } as never, inHerd: false })

describe('r7: Begegnungen im Riss', () => {
  it('sind eingehängt, eindeutig und haben zwei Antworten', () => {
    for (const e of RIFT_EVENTS_R7) { expect(RIFT_EVENTS).toContain(e); expect(e.options).toHaveLength(2); expect(e.options.map((o) => o.key)).toEqual(['a', 'b']) }
    expect(new Set(RIFT_EVENTS.map((e) => e.key)).size).toBe(RIFT_EVENTS.length)
    expect(RIFT_EVENTS_R7.length).toBe(8)
  })
  it('Belohnungen im Rahmen der bestehenden Ereignisse', () => {
    for (const e of RIFT_EVENTS_R7) {
      const [a, b] = e.options.map((o) => o.fx)
      expect(a.heal, e.key).toBeGreaterThan(0); expect(a.heal!, e.key).toBeLessThanOrEqual(0.2)
      expect(a.hullCost ?? 0).toBe(0); expect(a.foeHp).toBeUndefined(); expect(a.foeAtk).toBeUndefined(); expect(a.recharge).toBeUndefined()
      // Antwort b ist nie gratis: sie kostet Hülle (höchstens 20 %) und bringt höchstens 20 % Abzug beim Gegner
      expect(b.hullCost!, e.key).toBeGreaterThan(0); expect(b.hullCost!, e.key).toBeLessThanOrEqual(0.2)
      expect(b.heal).toBeUndefined()
      for (const f of [b.foeHp, b.foeAtk]) if (f !== undefined) { expect(f).toBeGreaterThanOrEqual(0.8); expect(f).toBeLessThan(1) }
      expect(Boolean(b.recharge || b.foeHp || b.foeAtk), e.key).toBe(true)
      for (const o of e.options) {
        const p = [makeSlot('a', 'A', 'waechter'), makeSlot('b', 'B', 'heiler')].map((s) => ({ ...s, hull: 2 }))
        expect(applyEvent(p, { name: 'x', lore: '', hp: 1000, atk: 100, mech: [] }, [], o).slots.every((s) => s.hull >= 1)).toBe(true)
      }
    }
  })
  it('jedes Ereignis kann ausgewählt werden', () => {
    const seen = new Set(Array.from({ length: 2000 }, (_, i) => eventFor(1_700_000_000_000 + i * 1000, 1).key))
    for (const e of RIFT_EVENTS_R7) expect(seen.has(e.key), e.key).toBe(true)
  })
})

describe('r7: Titel und Karrieren', () => {
  it('Titel sind eingehängt, eindeutig und erreichbar', () => {
    expect(TITLES_R7.length).toBeGreaterThanOrEqual(10)
    expect(new Set(TITLES.map((t) => t.id)).size).toBe(TITLES.length)
    expect(new Set(TITLES.map((t) => t.name)).size).toBe(TITLES.length)
    for (const t of TITLES_R7) {
      expect(TITLE_BY_ID.get(t.id)).toBe(t)
      const [, goal] = t.progress(ctx({}))
      expect(goal, t.id).toBeGreaterThan(0)
      expect(titleEarned(t, ctx({})), t.id).toBe(false)
    }
    const big = ctx({ raidsWon: 1e6, pvpWon: 1e6, expeditions: 1e6, trades: 1e6, donated: 1e9, swarmWins: 1e6, scouts: 1e6, diveBest: 99, towerFloor: 999, weeklyPoints: 1e9, bossHits: 1e6, diveAssists: 1e6 })
    for (const t of TITLES_R7) expect(titleEarned(t, big), t.id).toBe(true)
  })
  it('Karrieren wachsen streng, zahlen im Rahmen und sind eingehängt', () => {
    expect(new Set(CAREERS.map((c) => c.id)).size).toBe(CAREERS.length)
    const s = newPlayerState(0)
    for (const c of CAREERS_R7) {
      expect(CAREER_BY_ID.get(c.id)).toBe(c)
      for (let i = 1; i < 30; i++) expect(c.target(i), c.id).toBeGreaterThan(c.target(i - 1))
      expect(c.value(ctx({}))).toBe(0)
      const ref = CAREER_BY_ID.get('raids')!
      expect(careerReward(s, c, 3)).toEqual(careerReward(s, ref, 3))
    }
    expect(CAREER_BY_ID.get('swarm')!.value(ctx({ swarmWins: 4 }))).toBe(4)
    expect(CAREER_BY_ID.get('vorrh')!.value(ctx({ vorrhRaids: 6 }))).toBe(6)
    expect(CAREER_BY_ID.get('pirates')!.value(ctx({ piratesRepelled: 2 }))).toBe(2)
  })
})

describe('r7: Händler', () => {
  it('Angebote sind eindeutig, fair und eingehängt', () => {
    expect(new Set(TRADER_POOL.map((o) => o.id)).size).toBe(TRADER_POOL.length)
    for (const o of TRADER_R7) {
      expect(TRADER_POOL).toContain(o)
      const give = (o.give.erz ?? 0) + (o.give.kristall ?? 0) + (o.give.plasma ?? 0)
      const get = (o.get.erz ?? 0) + (o.get.kristall ?? 0) + (o.get.plasma ?? 0)
      if (o.get.chronit) expect(give).toBe(35000)
      else { expect(get).toBeGreaterThanOrEqual(give); expect(get).toBeLessThanOrEqual(give * 1.15) }
    }
    for (let w = 0; w < 40; w++) expect(new Set(traderOffers(w * 7 * DAY).map((x) => x.id)).size).toBe(3)
  })
})

describe('r7: Tagesmissionen und Turm', () => {
  it('Titel-Varianten sind eindeutig je Mission und erscheinen', () => {
    const seen = new Set<string>()
    for (let i = 0; i < 3000; i++) for (const d of dailyFor('u' + i, '2027-02-03')) { seen.add(d.title); expect(d.title.length).toBeGreaterThan(0) }
    for (const [key, list] of Object.entries(DAILY_TITLES_R7)) for (const t of list!) expect(seen.has(t), key + ': ' + t).toBe(true)
    const all = Object.values(DAILY_TITLES_R7).flat() as string[]
    expect(new Set(all).size).toBe(all.length)
    expect(weeklyFor('u', '2027-02-01')).toHaveLength(3)
  })
  it('Turm-Flavor: für jede Etage eine feste Zeile, jede Regel hat mehrere', () => {
    for (const id of Object.keys(TOWER_RULES)) { const l = TOWER_FLAVOR_R7[id as keyof typeof TOWER_FLAVOR_R7]; expect(l.length, id).toBeGreaterThanOrEqual(3); expect(new Set(l).size).toBe(l.length) }
    expect(new Set(TOWER_GUARDIAN_FLAVOR_R7).size).toBe(TOWER_GUARDIAN_FLAVOR_R7.length)
    const used = new Set<string>()
    for (let f = 1; f <= 300; f++) {
      const t = floorFlavor(f)
      expect(t).toBe(floorFlavor(f))
      expect(t.length).toBeGreaterThan(10)
      used.add(t)
      if (f % 5 === 0) expect(TOWER_GUARDIAN_FLAVOR_R7).toContain(t)
      else expect(TOWER_FLAVOR_R7[floorRule(f).id]).toContain(t)
    }
    expect(used.size).toBeGreaterThan(20)
  })
})
