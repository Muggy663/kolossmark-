import { describe, it, expect } from 'vitest'
import { QUESTS, TUTORIAL, canClaim, currentTutorial, emptyStats, isDone, rewardText } from './quests'
import { newPlayerState, buildingEffect, buildingOutput } from './economy'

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
    expect(buildingEffect('nervenzentrum', 2)).toBe('Bauzeit −17 %')
  })
})
