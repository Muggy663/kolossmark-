import { describe, it, expect } from 'vitest'
import { STORY, TUTORIAL, currentStory, canClaim, QUEST_BY_ID, emptyStats, type QuestContext } from './quests'
import { newPlayerState } from './economy'

const ctx = (over: Partial<QuestContext['stats']> = {}, herz = 1): QuestContext => {
  const s = newPlayerState(0)
  s.buildings.nervenzentrum = herz
  return { s, stats: { ...emptyStats(), ...over }, inHerd: false }
}
const before = (id: string) => [...TUTORIAL.map((q) => q.id), ...STORY.slice(0, STORY.findIndex((q) => q.id === id)).map((q) => q.id)]

describe('Kapitel 7 · Erbe der Uralten', () => {
  it('folgt auf Kapitel 6 und endet mit der Tiefe 10 im Riss', () => {
    const ids = STORY.map((q) => q.id)
    expect(ids.slice(ids.indexOf('s24'), ids.indexOf('s24') + 8)).toEqual(['s24', 's26', 's27', 's28', 's29', 's30', 's31', 's25'])
    expect(ids[ids.indexOf('s25') + 1]).toBe('c08_1')
    for (const id of ['s26', 's27', 's28', 's29', 's30', 's31', 's25']) expect(QUEST_BY_ID.get(id)!.chapter).toBe('Kapitel 7 · Erbe der Uralten')
  })
  it('die erste Mission kommt direkt nach „Tiefer hinab“ und braucht Kolossherz 9', () => {
    const claimed = before('s26')
    expect(currentStory(claimed)?.id).toBe('s26')
    expect(canClaim('s26', claimed, ctx({}, 8))).toBe('notDone')
    expect(canClaim('s26', claimed, ctx({}, 9))).toBeNull()
  })
  it('das Finale ist erst nach allen anderen Missionen des Kapitels einlösbar', () => {
    const deep = ctx({ diveBest: 10 })
    expect(canClaim('s25', before('s31'), deep)).toBe('locked')
    expect(canClaim('s25', before('s25'), deep)).toBeNull()
  })
})
