import { describe, it, expect } from 'vitest'
import { QUESTS, QUEST_BY_ID, STORY, TUTORIAL, canClaim, currentStory, emptyStats, isDone, type QuestContext } from './quests'
import { newPlayerState } from './economy'
import {
  CHAPTERS, CHAPTER_COUNT, CHAPTER_BY_NO, chapterNoOf, isFinaleId, nextChapterStart, DAY_MS, STORY_TITLES, introWithEchoes, finaleIdOf,
} from './storyChapters'
import { currentChapter, chapterDone, chapterState, migration, waitMs } from './story'

const ctx = (over: Partial<QuestContext> = {}): QuestContext => ({ s: newPlayerState(0), stats: emptyStats(), inHerd: false, ...over })
const tut = TUTORIAL.map((q) => q.id)
const legacyIds = (to: string) => { const ids = STORY.map((q) => q.id); return ids.slice(0, ids.indexOf(to) + 1) }

describe('Kapitelstruktur', () => {
  it('hat 30 Kapitel mit fortlaufenden Nummern', () => {
    expect(CHAPTERS.length).toBe(CHAPTER_COUNT)
    CHAPTERS.forEach((c, i) => expect(c.no).toBe(i + 1))
  })
  it('jede Mission gehört zu genau einem Kapitel, jede Kapitel-ID ist eine echte Mission', () => {
    const seen = new Set<string>()
    for (const c of CHAPTERS) for (const id of c.ids) { expect(QUEST_BY_ID.has(id)).toBe(true); expect(seen.has(id)).toBe(false); seen.add(id) }
    for (const q of QUESTS.filter((x) => x.chain === 'story' || x.chain === 'einweisung')) expect(seen.has(q.id)).toBe(true)
  })
  it('Kapitel 1–7 behalten die alten IDs in alter Reihenfolge', () => {
    expect(CHAPTER_BY_NO.get(1)!.ids).toEqual(tut)
    expect(CHAPTERS.slice(1, 7).flatMap((c) => c.ids)).toEqual(STORY.map((q) => q.id).slice(0, 31))
  })
  it('neue Kapitel haben 5 bis 6 Missionen, Texte, Epilog und ein Finale mit größerer Belohnung', () => {
    for (const c of CHAPTERS.filter((x) => x.no >= 8)) {
      expect(c.ids.length).toBeGreaterThanOrEqual(5); expect(c.ids.length).toBeLessThanOrEqual(6)
      expect(c.intro.length).toBeGreaterThan(60); expect(c.epilogue.length).toBeGreaterThan(40)
      const rs = c.ids.map((id) => QUEST_BY_ID.get(id)!)
      for (const q of rs) { expect(q.lore?.length ?? 0).toBeGreaterThan(20); expect(q.desc.length).toBeGreaterThan(10) }
      expect(rs[rs.length - 1].reward.erz!).toBeGreaterThan(rs[0].reward.erz! * 2)
    }
  })
  it('alle neuen Missionen sind auf einem frischen Spielstand offen, aber nicht erfüllt', () => {
    for (const q of QUESTS.filter((x) => x.id.startsWith('c'))) { const [a, b] = q.progress(ctx()); expect(b).toBeGreaterThan(0); expect(a).toBeLessThan(b); expect(isDone(q, ctx())).toBe(false) }
  })
  it('Entscheidungen haben zwei Optionen mit Bonus', () => {
    const withChoice = CHAPTERS.filter((c) => c.choice)
    expect(withChoice.map((c) => c.no)).toEqual([12, 15, 20, 27])
    for (const c of withChoice) { expect(c.choice!.options.length).toBe(2); for (const o of c.choice!.options) expect(Object.keys(o.bonus).length).toBeGreaterThan(0) }
  })
  it('Ehrentitel hängen an Kapitelfinalen', () => {
    expect(STORY_TITLES.map((t) => t.chapter)).toEqual([7, 10, 15, 20, 25, 30])
    for (const t of STORY_TITLES) expect(isFinaleId(t.finale)).toBe(true)
  })
})

describe('Tempo', () => {
  it('die Mindestdauer wächst über die Kapitel und füllt Monate', () => {
    const days = CHAPTERS.map((c) => c.days)
    expect(days[1]).toBeLessThanOrEqual(4)
    expect(Math.max(...days)).toBeGreaterThanOrEqual(14)
    expect(days.slice(7, 29).every((d, i, a) => i === 0 || d >= a[i - 1])).toBe(true)
    expect(days.reduce((a, b) => a + b, 0)).toBeGreaterThan(200)
  })
  it('das Folgekapitel beginnt frühestens nach der Mindestdauer, ohne bekannte Startzeit sofort', () => {
    const t0 = 1_000_000
    expect(nextChapterStart(9, { 9: t0 }, t0 + DAY_MS)).toBe(t0 + CHAPTER_BY_NO.get(9)!.days * DAY_MS)
    expect(nextChapterStart(9, { 9: t0 }, t0 + 30 * DAY_MS)).toBe(t0 + 30 * DAY_MS)
    expect(nextChapterStart(9, null, t0)).toBe(t0)
  })
  it('vor der Startzeit ist keine Mission des Kapitels einlösbar', () => {
    const claimed = [...tut, ...legacyIds('s25')]
    const s = newPlayerState(0); s.buildings.nervenzentrum = 10
    const c = ctx({ s, now: 1000, storyStart: { 8: 5000 } })
    expect(currentStory(claimed)?.id).toBe('c08_1')
    expect(canClaim('c08_1', claimed, c)).toBe('wait')
    expect(canClaim('c08_1', claimed, { ...c, now: 5000 })).toBeNull()
    expect(waitMs(8, { 8: 5000 }, 1000)).toBe(4000)
  })
  it('das Finale mit Entscheidung braucht die Wahl', () => {
    const ch = CHAPTER_BY_NO.get(12)!
    const claimed = [...tut, ...legacyIds('s25'), ...CHAPTERS.filter((c) => c.no >= 8 && c.no < 12).flatMap((c) => c.ids), ...ch.ids.slice(0, -1)]
    const s = newPlayerState(0); s.buildings.subraum = 6
    const fin = finaleIdOf(ch)
    expect(canClaim(fin, claimed, ctx({ s }))).toBe('choice')
    expect(canClaim(fin, claimed, ctx({ s, choices: { 12: 'a' } }))).toBeNull()
    expect(canClaim(fin, claimed, ctx({ s, choices: { 12: 'x' } }))).toBe('choice')
  })
  it('Texte hängen von früheren Entscheidungen ab', () => {
    const ch = CHAPTER_BY_NO.get(13)!
    expect(introWithEchoes(ch, null).length).toBe(1)
    expect(introWithEchoes(ch, { 12: 'a' }).length).toBe(2)
    expect(introWithEchoes(ch, { 12: 'a' })[1]).not.toBe(introWithEchoes(ch, { 12: 'b' })[1])
  })
})

describe('Übernahme alter Spielstände', () => {
  it('wer alles alte erledigt hat, steht in Kapitel 8 und verliert nichts', () => {
    const claimed = [...tut, ...legacyIds('s25')]
    const m = migration(claimed)
    expect(m.done).toEqual([1, 2, 3, 4, 5, 6, 7]); expect(m.current).toBe(8)
    expect(chapterDone(CHAPTER_BY_NO.get(7)!, claimed)).toBe(true)
    // bereits eingelöste IDs sind weiterhin nicht noch einmal einlösbar
    expect(canClaim('s25', claimed, ctx())).toBe('claimed')
    // ohne gespeicherte Startzeit gibt es keine Wartezeit
    const s = newPlayerState(0); s.buildings.nervenzentrum = 10
    expect(canClaim('c08_1', claimed, ctx({ s, now: 123 }))).toBeNull()
  })
  it('wer mitten in Kapitel 3 steht, bleibt dort', () => {
    const claimed = [...tut, ...legacyIds('s9')]
    expect(currentChapter(claimed)?.no).toBe(3)
    expect(currentStory(claimed)?.id).toBe('s10')
  })
  it('Einweisung läuft als Kapitel 1', () => {
    expect(currentChapter(tut.slice(0, 3))?.no).toBe(1)
    expect(chapterNoOf('e9')).toBe(1)
    expect(chapterState(CHAPTER_BY_NO.get(2)!, tut.slice(0, 3), null, 0)).toBe('locked')
    expect(chapterState(CHAPTER_BY_NO.get(2)!, tut, null, 0)).toBe('current')
    expect(chapterState(CHAPTER_BY_NO.get(2)!, tut, { 2: 99 }, 0)).toBe('waiting')
  })
})
