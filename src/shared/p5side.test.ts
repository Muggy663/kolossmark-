// v0.105 Paket p5: Nebenwege, Saisonkapitel, Entscheidungsfolgen, Bestiarium, Galerie und Rückblick.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { QUESTS, QUEST_BY_ID, canClaim, emptyStats, isDone, type QuestContext, type PlayerStats } from './quests'
import { newPlayerState } from './economy'
import {
  SIDE_SERIES, SIDE_QUESTS, SEASON_QUESTS, SEASON_GOALS, SPRING_YEAR, SUMMER_YEAR, seasonWindow, seasonOpen, seasonStatKeysAt, seasonStat,
  CONSEQUENCES, consequenceBonus, sideGroups, SIDE_BY_SERIES, sideId,
} from './p5side'
import { CHAPTER_BY_NO, CHAPTERS } from './storyChapters'
import { bestiary, beastsSeen, beastImage, weaknessOf, galleryItems, recapFor, chapterImage } from './p5lore'
import { WINTER_YEAR, winterAt } from './winter'

const T0 = Date.UTC(2027, 0, 15)   // außerhalb aller Saisonfenster
const done = () => ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'e10']
const rich = (over: Partial<PlayerStats> = {}, now = T0): QuestContext => {
  const s = newPlayerState(0)
  s.goods = { ...s.goods, splitter: 99, perlen: 99 } as never
  s.outposts = [{ id: 'x' }] as never
  s.equipment = { a: 3, b: 3, c: 3 }
  s.rep = { sternenfahrer: 1e7, nomaden: 1e7 } as never
  const stats = { ...emptyStats(), raidsWon: 99, bossHits: 99, scouts: 99, expeditions: 99, trades: 99, piratesRepelled: 99, swarmWins: 99, songs: 99, weeklyPoints: 999, ...over }
  return { s, stats, inHerd: false, now }
}
const claimedAll = () => QUESTS.filter((q) => q.chain === 'einweisung').map((q) => q.id)

describe('Nebenwege', () => {
  it('fünf Reihen mit 3 bis 5 Aufgaben', () => {
    expect(SIDE_SERIES).toHaveLength(5)
    for (const s of SIDE_SERIES) { const n = SIDE_BY_SERIES(s.id).length; expect(n).toBeGreaterThanOrEqual(3); expect(n).toBeLessThanOrEqual(5) }
  })
  it('IDs sind eindeutig, auch gegen alle anderen Missionen', () => {
    const ids = QUESTS.map((q) => q.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const q of [...SIDE_QUESTS, ...SEASON_QUESTS]) expect(QUEST_BY_ID.get(q.id)).toBe(q)
  })
  it('jede Aufgabe ist erfüllbar und hat eine Zeile zum Vorlesen', () => {
    const c = rich()
    for (const q of SIDE_QUESTS) { expect(isDone(q, c), q.id).toBe(true); expect(q.side?.say.length).toBeGreaterThan(10); expect(q.reward.erz).toBeGreaterThan(0) }
  })
  it('unerfüllte Aufgaben zeigen Fortschritt statt Fehler', () => {
    const c = { ...rich(), stats: emptyStats(), s: newPlayerState(0) }
    for (const q of SIDE_QUESTS) { const [cur, max] = q.progress(c); expect(cur).toBeLessThan(max) }
  })
  it('Belohnungen steigen, bleiben fair und sind kleiner als Story-Finale', () => {
    for (const s of SIDE_SERIES) {
      const qs = SIDE_BY_SERIES(s.id)
      for (let i = 1; i < qs.length; i++) expect(qs[i].reward.erz!).toBeGreaterThan(qs[i - 1].reward.erz!)
      expect(qs.at(-1)!.reward.chronit!).toBeLessThanOrEqual(15)
    }
  })
  it('Server-Prüfung: erst nach der Einweisung, der Reihe nach', () => {
    const c = rich()
    const first = sideId('kira', 0), second = sideId('kira', 1)
    expect(canClaim(first, [], c)).toBe('locked')
    expect(canClaim(first, claimedAll(), c)).toBeNull()
    expect(canClaim(second, claimedAll(), c)).toBe('locked')
    expect(canClaim(second, [...claimedAll(), first], c)).toBeNull()
    expect(canClaim(first, [...claimedAll(), first], c)).toBe('claimed')
    expect(canClaim(first, claimedAll(), { ...c, stats: emptyStats() })).toBe('notDone')
  })
  it('Gruppen im Missionsfenster: eine aktuelle Aufgabe je Reihe', () => {
    const c = rich(), cl = claimedAll()
    const g = sideGroups(cl, c, T0)
    expect(g.filter((x) => !x.season)).toHaveLength(5)
    for (const x of g) expect(x.current?.side?.after ?? null).toBe(x.done ? sideId(x.id, x.done - 1) : null)
    const g2 = sideGroups([...cl, sideId('kira', 0)], c, T0).find((x) => x.id === 'kira')!
    expect(g2.done).toBe(1); expect(g2.current?.id).toBe(sideId('kira', 1))
  })
})

describe('Saisonkapitel', () => {
  const inSpring = Date.UTC(SPRING_YEAR, 3, 1, 12), inSummer = Date.UTC(SUMMER_YEAR, 5, 25, 12)
  it('je Saison drei Missionen mit steigenden Zielen', () => {
    for (const k of ['fruehling', 'sommer'] as const) {
      const qs = SEASON_QUESTS.filter((q) => q.season === k)
      expect(qs).toHaveLength(3)
      qs.forEach((q, i) => { const c = rich({ [seasonStat(k)]: 0 } as never); expect(q.progress(c)[1]).toBe(SEASON_GOALS[i]) })
    }
  })
  it('Fenster: Frühling 20.3.–5.4., Sommer 21.6.–5.7.', () => {
    const f = seasonWindow('fruehling'), s = seasonWindow('sommer')
    expect(seasonOpen('fruehling', f.startsAt)).toBe(true)
    expect(seasonOpen('fruehling', f.startsAt - 1)).toBe(false)
    expect(seasonOpen('fruehling', f.endsAt - 1)).toBe(true)
    expect(seasonOpen('fruehling', f.endsAt)).toBe(false)
    expect(seasonOpen('sommer', s.startsAt)).toBe(true)
    expect(seasonOpen('sommer', s.endsAt)).toBe(false)
    expect(f.endsAt).toBeLessThan(s.startsAt)
  })
  it('Zählschlüssel nur im Zeitraum', () => {
    expect(seasonStatKeysAt(inSpring)).toEqual([seasonStat('fruehling')])
    expect(seasonStatKeysAt(inSummer)).toEqual([seasonStat('sommer')])
    expect(seasonStatKeysAt(T0)).toEqual([])
  })
  it('der Server lässt Saisonmissionen nur im Fenster zu', () => {
    const id = SEASON_QUESTS.find((q) => q.season === 'fruehling')!.id
    const mk = (now: number) => rich({ [seasonStat('fruehling')]: 99 } as never, now)
    expect(canClaim(id, claimedAll(), mk(inSpring))).toBeNull()
    expect(canClaim(id, claimedAll(), mk(T0))).toBe('season')
    expect(canClaim(id, claimedAll(), mk(Date.UTC(SPRING_YEAR, 3, 6)))).toBe('season')
  })
  it('im Sommerfenster ohne Funken ist die Mission nicht erfüllt', () => {
    const id = SEASON_QUESTS.find((q) => q.season === 'sommer')!.id
    expect(canClaim(id, claimedAll(), rich({}, inSummer))).toBe('notDone')
  })
  it('Sichtbarkeit: Saisonreihe nur im Fenster', () => {
    expect(sideGroups(claimedAll(), rich({}, T0), T0).some((g) => g.season)).toBe(false)
    expect(sideGroups(claimedAll(), rich({}, inSpring), inSpring).some((g) => g.id === 'fruehling')).toBe(true)
  })
  it('Sternenwinter bleibt aktiv und stört die neuen Fenster nicht', () => {
    expect(winterAt(Date.UTC(WINTER_YEAR, 11, 25)).active).toBe(true)
    expect(seasonStatKeysAt(Date.UTC(WINTER_YEAR, 11, 25))).toEqual([])
  })
})

describe('Entscheidungen und Folgen', () => {
  it('jede Folge gehört zu einer echten Entscheidung und einem späteren Kapitel mit Finale', () => {
    for (const c of CONSEQUENCES) {
      const from = CHAPTER_BY_NO.get(c.from)!
      expect(from.choice?.options.some((o) => o.key === c.key), `${c.from}${c.key}`).toBe(true)
      expect(c.chapter).toBeGreaterThan(c.from)
      expect(CHAPTER_BY_NO.get(c.chapter)).toBeDefined()
    }
  })
  it('beide Wege sind etwa gleich viel wert und klein', () => {
    const value = (b: Record<string, number | undefined>) => (b.erz ?? 0) / 1000 + (b.kristall ?? 0) / 1000 + (b.plasma ?? 0) / 1000 + (b.chronit ?? 0) * 5
    for (const from of [12, 15, 20, 27]) {
      const a = CONSEQUENCES.find((c) => c.from === from && c.key === 'a')!, b = CONSEQUENCES.find((c) => c.from === from && c.key === 'b')!
      const ra = value(a.bonus), rb = value(b.bonus)
      expect(Math.max(ra, rb) / Math.min(ra, rb), String(from)).toBeLessThan(1.8)
    }
  })
  it('Bonus am Folgekapitel hängt von der Wahl ab', () => {
    expect(consequenceBonus(19, { 12: 'a' }).chronit).toBe(8)
    expect(consequenceBonus(19, { 12: 'b' }).erz).toBe(30000)
    expect(consequenceBonus(19, {})).toEqual({})
    expect(consequenceBonus(19, null)).toEqual({})
    expect(consequenceBonus(3, { 12: 'a' })).toEqual({})
  })
  it('jedes Folgekapitel hat ein Finale, das den Bonus zahlt (Server)', () => {
    const src = readFileSync('functions/src/quests.ts', 'utf8')
    expect(src).toContain('consequenceBonus(chapter.no, d.storyChoices)')
    expect(CHAPTERS.every((c) => c.ids.length > 0)).toBe(true)
  })
})

describe('Bestiarium', () => {
  it('enthält Wale, Uralte, Piraten, Riss-Gegner und Turmwächter mit eindeutigen Schlüsseln', () => {
    const b = bestiary()
    expect(new Set(b.map((x) => x.key)).size).toBe(b.length)
    for (const g of ['wal', 'uralt', 'pirat', 'riss', 'turm']) expect(b.some((x) => x.group === g), g).toBe(true)
    expect(b.filter((x) => x.group === 'uralt')).toHaveLength(4)
  })
  it('Schwächen kommen aus den Einheitenwerten', () => {
    const w = weaknessOf({ stachel: 10 })!
    expect(w.cls).toBe('turm'); expect(w.pct).toBe(100); expect(w.counters).toContain('rochen')
    expect(weaknessOf({ jaeger: 5 })!.counters[0]).toBe('wespe')
    expect(weaknessOf({})).toBeNull()
    expect(weaknessOf(null)).toBeNull()
  })
  it('entdeckt wird aus Statistik und Fortschritt abgeleitet', () => {
    const none = { ...rich(), stats: emptyStats(), wild: 0 }
    expect(beastsSeen(none)).toHaveLength(0)
    const some = beastsSeen({ ...none, wild: 3, stats: { ...emptyStats(), bossHits: 1, piratesRepelled: 1, diveBest: 2, towerFloor: 5 } }).map((x) => x.key)
    expect(some).toEqual(expect.arrayContaining(['wal1', 'wal3', 'brutmutter', 'piraten', 'turmwaechter']))
    expect(some).not.toContain('wal4')
  })
  it('Bild: Manifest vor Rückfall, sonst nichts', () => {
    const b = bestiary().find((x) => x.key === 'brutmutter')!
    expect(beastImage(b, { brutmutter: '/x.webp' })).toBe('/x.webp')
    expect(beastImage(b, null)).toBe('/img/boss/brutmutter.webp')
    expect(beastImage(bestiary().find((x) => x.key === 'wal1')!, null)).toBeNull()
  })
})

describe('Galerie und Rückblick', () => {
  it('Porträts erscheinen mit dem Fortgang, Kapitelbilder nur mit Manifest', () => {
    const early = galleryItems(1, null, null), later = galleryItems(20, null, null)
    expect(later.length).toBeGreaterThan(early.length)
    expect(galleryItems(5, null, { '3': '/c3.webp', '9': '/c9.webp' }).filter((x) => x.kind === 'kapitel').map((x) => x.id)).toEqual(['kap-3'])
    const ids = later.map((x) => x.id); expect(new Set(ids).size).toBe(ids.length)
  })
  it('Uralte und Szenen brauchen Entdeckung', () => {
    const c = rich({ bossHits: 1, diveBest: 6 })
    const k = galleryItems(10, c, null).map((x) => x.kind)
    expect(k).toContain('uralt'); expect(k).toContain('szene')
    expect(galleryItems(10, { ...c, stats: emptyStats() }, null).some((x) => x.kind === 'uralt' || x.kind === 'szene')).toBe(false)
  })
  it('Rückblick: 3 bis 4 Bilder ab Kapitel 3, mit Rückfall ohne Comic', () => {
    expect(recapFor(1)).toBeNull(); expect(recapFor(2)).toBeNull(); expect(recapFor(999)).toBeNull()
    for (let no = 3; no <= 30; no++) {
      const f = recapFor(no)!
      expect(f.length, String(no)).toBeGreaterThanOrEqual(3); expect(f.length).toBeLessThanOrEqual(4)
      for (const x of f) expect(x.text.length).toBeGreaterThan(0)
    }
    expect(recapFor(5, { comic: { 4: ['/a.webp', '/b.webp', '/c.webp'] } })![1].src).toBe('/b.webp')
    expect(recapFor(5, { chapters: { 4: '/k4.webp' } })![0].src).toBe('/k4.webp')
  })
  it('Kapitelbild-Helfer', () => {
    expect(chapterImage(4, { '4': '/k.webp' })).toBe('/k.webp')
    expect(chapterImage(4, null)).toBeNull()
  })
})
