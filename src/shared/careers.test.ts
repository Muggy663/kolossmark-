import { describe, it, expect } from 'vitest'
import { CAREERS, CAREER_BY_ID, careerReward, careerProgress, careerReady, careerTier } from './careers'
import { newPlayerState } from './economy'
import { emptyStats, type QuestContext } from './quests'
const ctx = (over: Partial<QuestContext['stats']> = {}): QuestContext => ({ s: newPlayerState(0), stats: { ...emptyStats(), ...over }, inHerd: false, wild: 0 })
describe('Karrieren', () => {
  it('jede Reihe wächst ohne Ende und mindestens strikt', () => {
    for (const c of CAREERS) for (let t = 1; t < 60; t++) expect(c.target(t), c.id + ' Stufe ' + t).toBeGreaterThan(c.target(t - 1))
  })
  it('die ersten Ziele sind klein, die späteren sehr groß', () => {
    expect(CAREER_BY_ID.get('raids')!.target(0)).toBe(10)
    expect(CAREER_BY_ID.get('raids')!.target(15)).toBeGreaterThan(500_000)
    expect(CAREER_BY_ID.get('fleet')!.target(12)).toBeGreaterThan(1e10)
    expect(CAREER_BY_ID.get('dive')!.target(10)).toBe(66)
  })
  it('Fortschritt und Bereitschaft', () => {
    const raids = CAREER_BY_ID.get('raids')!
    expect(careerReady(raids, ctx({ raidsWon: 9 }), 0)).toBe(false)
    expect(careerReady(raids, ctx({ raidsWon: 10 }), 0)).toBe(true)
    expect(careerProgress(raids, ctx({ raidsWon: 500 }), 0)).toEqual([10, 10])
    expect(careerTier({ raids: 3 }, 'raids')).toBe(3); expect(careerTier(undefined, 'raids')).toBe(0)
  })
  it('Belohnungen wachsen mit der Stufe und mit dem Ausbau', () => {
    const c = CAREER_BY_ID.get('tower')!, s = newPlayerState(0)
    expect(careerReward(s, c, 6).res.erz).toBeGreaterThan(careerReward(s, c, 0).res.erz * 5)
    expect(careerReward(s, c, 4).chronit).toBeGreaterThan(careerReward(s, c, 0).chronit)
    expect(careerReward(s, c, 2).marken).toBeGreaterThan(0); expect(careerReward(s, CAREER_BY_ID.get('raids')!, 2).marken).toBe(0)
    const big = newPlayerState(0); big.buildings.erzbohrer = 30; big.buildings.lager = 25
    expect(careerReward(big, c, 1).res.erz).toBeGreaterThan(careerReward(s, c, 1).res.erz)
  })
  it('Ids sind eindeutig', () => { expect(new Set(CAREERS.map((c) => c.id)).size).toBe(CAREERS.length) })
})
