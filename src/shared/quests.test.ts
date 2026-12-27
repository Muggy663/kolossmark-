import { describe, it, expect } from 'vitest'
import { QUESTS, QUEST_BY_ID, TUTORIAL, tutorialDone, canClaim, currentTutorial, currentStory, emptyStats, isDone, rewardText } from './quests'
import { newPlayerState, buildingEffect, buildingOutput, buildingCap, kolossTier, startBuild } from './economy'

const ctx = () => ({ s: newPlayerState(0), stats: emptyStats(), inHerd: false })

describe('Missionen', () => {
  it('IDs sind eindeutig, Einweisung hat 10 Schritte', () => {
    expect(new Set(QUESTS.map((q) => q.id)).size).toBe(QUESTS.length)
    expect(TUTORIAL).toHaveLength(10)
  })

  it('Einweisung der Reihe nach', () => {
    const c = ctx()
    expect(currentTutorial([])?.id).toBe('e1')
    expect(canClaim('e1', [], c)).toBe('notDone')
    c.s.buildings.erzbohrer = 2
    expect(canClaim('e1', [], c)).toBeNull()
    c.s.buildings.kristallsieb = 2
    expect(canClaim('e2', [], c)).toBe('locked')
    expect(canClaim('e2', ['e1'], c)).toBeNull()
    expect(canClaim('e1', ['e1'], c)).toBe('claimed')
  })

  it('erster Raubzug direkt nach der Brutwerft, Einweisung erst mit allen Schritten fertig', () => {
    const ids = TUTORIAL.map((q) => q.id)
    expect(ids.indexOf('e6')).toBe(ids.indexOf('e4') + 1)
    expect(QUEST_BY_ID.get('e4')!.reward.ships?.jaeger).toBeGreaterThanOrEqual(8)
    expect(tutorialDone(['e1', 'e2', 'e3', 'e4', 'e6', 'e5', 'e10'])).toBe(false)
    expect(tutorialDone(ids)).toBe(true)
    expect(tutorialDone(null)).toBe(false)
  })

  it('freie Missionen erst nach der Einweisung', () => {
    const c = ctx()
    c.s.buildings.erzbohrer = 5
    expect(canClaim('f_erz5', [], c)).toBe('locked')
    expect(canClaim('f_erz5', TUTORIAL.map((q) => q.id), c)).toBeNull()
    expect(canClaim('gibtsnicht', [], c)).toBe('unknown')
  })

  it('Statistik und Herde zählen', () => {
    const c = ctx()
    const raid = QUESTS.find((q) => q.id === 'e6')!
    expect(isDone(raid, c)).toBe(false)
    c.stats.raidsWon = 1
    expect(isDone(raid, c)).toBe(true)
    c.inHerd = true
    expect(isDone(QUESTS.find((q) => q.id === 'e9')!, c)).toBe(true)
    c.inHerd = false
    expect(isDone(QUESTS.find((q) => q.id === 'e9')!, c)).toBe(false)
    c.stats.raidsWon = 3
    expect(isDone(QUESTS.find((q) => q.id === 'e9')!, c)).toBe(true)
  })

  it('Belohnungstext', () => {
    expect(rewardText({ erz: 1500, ships: { jaeger: 5 } })).toBe('1.500 Erz · 5× Schwarmjäger')
  })
})

describe('Gebäudeeffekte', () => {
  it('Produktion steigt mit der Stufe und wird angezeigt', () => {
    expect(buildingOutput('erzbohrer', 4)).toBeGreaterThan(buildingOutput('erzbohrer', 3))
    expect(buildingEffect('erzbohrer', 3)).toMatch(/^\+\d.* Erz\/h$/)
    expect(buildingEffect('lager', 1)).toBe('Lager 9.000')
    expect(buildingEffect('nervenzentrum', 2)).toBe('Bauzeit −17 % · Grenze 8')
  })
})

describe('Kolossherz', () => {
  it('begrenzt Gebäude und schaltet frei', () => {
    const s = newPlayerState(0)
    s.res = { erz: 1e9, kristall: 1e9, plasma: 1e9 }
    s.buildings.erzbohrer = buildingCap('erzbohrer', 1)
    expect(startBuild(s, 'erzbohrer', 0)).toBe('cap')
    expect(startBuild(s, 'genlabor', 0)).toBe('locked')
    s.buildings.nervenzentrum = 2; s.buildings.lager = 2; s.genes.tiefbohrung = 1
    expect(typeof startBuild(s, 'erzbohrer', 0)).toBe('object')
    expect(startBuild(s, 'genlabor', 0)).toBe('req')
    s.buildings.plasmazapfer = 1
    expect(typeof startBuild(s, 'genlabor', 0)).toBe('object')
  })
  it('Ränge', () => {
    expect(kolossTier(1).name).toBe('Jungtier')
    expect(kolossTier(5).name).toBe('Leviathan')
    expect(kolossTier(4).next?.name).toBe('Leviathan')
    expect(kolossTier(20).next).toBeNull()
  })
})

describe('Story', () => {
  it('erst nach der Einweisung, der Reihe nach', () => {
    const c = ctx()
    c.s.ships.spaeher = 5
    expect(canClaim('s1', [], c)).toBe('locked')
    const tut = TUTORIAL.map((q) => q.id)
    expect(currentStory(tut)?.id).toBe('s1')
    expect(canClaim('s1', tut, c)).toBeNull()
    c.stats.expeditions = 1
    expect(canClaim('s3', tut, c)).toBe('locked')
  })
  it('Wal-Missionen zählen die höchste besiegte Stufe', () => {
    const c = { ...ctx(), wild: 5 }
    const w = (id: string) => QUEST_BY_ID.get(id)!.progress(c)
    expect(w('f_wild3')).toEqual([3, 3])
    expect(w('f_wild5')).toEqual([5, 5])
    expect(w('f_wild9')).toEqual([5, 9])
    expect(QUEST_BY_ID.get('f_wild20')!.progress({ ...ctx() })).toEqual([0, 20])
  })
})
