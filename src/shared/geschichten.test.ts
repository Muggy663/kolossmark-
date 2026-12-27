import { describe, it, expect } from 'vitest'
import { CHAPTERS, CHAPTER_BY_NO, introWithEchoes } from './storyChapters'
import { QUEST_BY_ID } from './quests'
import { MISSION_TALK, missionTalk } from './storyTalk'
import { LOGBOOK, LEGACY_FRAME, EXTRA_ECHOES, CAST, castEntriesFor, castKnown } from './storyCast'
import { reachedChapter } from './story'
import { towerChapter, towerFragment, TOWER_THEMES } from './towerStory'
import { FOES, FOE_ORDER, ZONES, RIFT_EVENTS } from './dungeon'
import { SONGS, SONG_KEYS, lastSungLine } from './song'

const balanced = (s: string) => {
  let d = 0
  for (const ch of s) { if (ch === '{') d++; if (ch === '}') d--; if (d < 0) return false }
  return d === 0 && !s.includes('undefined') && !s.includes('[object')
}
const good = (s: unknown) => typeof s === 'string' && s.trim().length > 8 && s === s.trim() && balanced(s)

describe('Geschichten: Dialoge und Logbuch', () => {
  it('jede Mission der Kapitel 8–30 hat eine Zeile für „läuft“ und „erfüllt“', () => {
    for (const ch of CHAPTERS.filter((c) => c.no >= 8)) for (const id of ch.ids) {
      const t = MISSION_TALK[id]
      expect(t, id).toBeTruthy()
      expect(t.who.length, id).toBeGreaterThan(3)
      expect(good(t.active), id + ' active').toBe(true); expect(good(t.done), id + ' done').toBe(true)
      expect(t.active).not.toBe(t.done)
    }
  })
  it('es gibt keine Dialoge zu unbekannten Missionen', () => {
    for (const id of Object.keys(MISSION_TALK)) expect(QUEST_BY_ID.has(id), id).toBe(true)
    expect(Object.keys(MISSION_TALK)).toHaveLength(CHAPTERS.filter((c) => c.no >= 8).reduce((a, c) => a + c.ids.length, 0))
    expect(missionTalk('c08_1', false)!.line).not.toBe(missionTalk('c08_1', true)!.line)
    expect(missionTalk('s1', true)).toBeNull()
  })
  it('jedes der 30 Kapitel hat einen Logbucheintrag, Tage steigen', () => {
    let last = 0
    for (let no = 1; no <= 30; no++) { const e = LOGBOOK[no]; expect(good(e?.text), 'log ' + no).toBe(true); expect(e.day).toBeGreaterThan(last); last = e.day }
  })
  it('Kapitel 1–7 haben Rahmentexte, die in den Kapiteln ankommen', () => {
    for (let no = 1; no <= 7; no++) {
      expect(good(LEGACY_FRAME[no].intro)).toBe(true); expect(good(LEGACY_FRAME[no].epilogue)).toBe(true)
      const ch = CHAPTER_BY_NO.get(no)!
      expect(ch.introExtra).toBe(LEGACY_FRAME[no].intro); expect(introWithEchoes(ch, null)).toHaveLength(2)
    }
    expect(CHAPTER_BY_NO.get(8)!.introExtra).toBeUndefined()
  })
  it('alle Kapiteltexte sind gefüllt und Platzhalter sind ausgeglichen', () => {
    for (const ch of CHAPTERS) {
      for (const s of [ch.title, ch.intro, ch.epilogue, ...(ch.echoes ?? []).map((e) => e.text)]) expect(good(s) || s.length > 2 && balanced(s), `${ch.no}: ${s}`).toBe(true)
    }
  })
  it('jede Entscheidung hat in späteren Kapiteln mindestens 3 zusätzliche Echos je Variante', () => {
    for (const from of [12, 15, 20, 27]) for (const key of ['a', 'b']) {
      const mine = EXTRA_ECHOES.filter((e) => e.from === from && e.key === key)
      expect(mine.length, `${from}${key}`).toBeGreaterThanOrEqual(3)
      for (const e of mine) { expect(e.chapter).toBeGreaterThan(from); expect(good(e.text)).toBe(true) }
    }
    const ch = CHAPTER_BY_NO.get(29)!
    expect(introWithEchoes(ch, { 27: 'a', 20: 'a' }).length).toBeGreaterThan(introWithEchoes(ch, null).length)
    expect(introWithEchoes(ch, { 27: 'a' })[1]).not.toBe(introWithEchoes(ch, { 27: 'b' })[1])
  })
})

describe('Geschichten: Figuren', () => {
  it('jede Figur hat 3–5 Einträge, die zu Kapiteln passen und aufsteigen', () => {
    expect(CAST.length).toBeGreaterThanOrEqual(10)
    expect(new Set(CAST.map((c) => c.id)).size).toBe(CAST.length)
    for (const c of CAST) {
      expect(c.entries.length, c.id).toBeGreaterThanOrEqual(3); expect(c.entries.length, c.id).toBeLessThanOrEqual(5)
      expect(good(c.bio) && c.name.length > 2 && c.role.length > 2 && /^#[0-9a-f]{6}$/i.test(c.color)).toBe(true)
      let last = 0
      for (const e of c.entries) { expect(e.chapter).toBeGreaterThanOrEqual(c.from); expect(e.chapter).toBeLessThanOrEqual(30); expect(e.chapter).toBeGreaterThanOrEqual(last); last = e.chapter; expect(good(e.text) && e.title.length > 2).toBe(true) }
    }
  })
  it('Einträge schalten mit dem Kapitel frei', () => {
    const maren = CAST.find((c) => c.id === 'maren')!
    expect(castEntriesFor(maren, 2)).toHaveLength(0); expect(castEntriesFor(maren, 30)).toHaveLength(maren.entries.length)
    expect(castKnown(CAST.find((c) => c.id === 'karn')!, 10)).toBe(false)
    expect(reachedChapter([])).toBe(1)
  })
})

describe('Geschichten: Turm, Tauchgänge, Lieder', () => {
  it('Turmkapitel 12–16 knüpfen an die Hauptgeschichte an', () => {
    const want: [number, string][] = [[115, 'Kaldrun'], [125, 'Verran'], [135, 'Nachtsaum'], [145, 'Kor’thal'], [155, 'Kor’thal']]
    for (const [floor, word] of want) { const c = towerChapter(floor); expect(c.parts.join(' ') + towerFragment(Math.ceil(floor / 5) * 5)!.parts.join(' '), String(floor)).toContain(word) }
    expect(towerFragment(160)!.parts[0]).toContain('Stimme')
  })
  it('jenseits der Handtexte gibt es deutlich mehr Abwechslung (mehr als dreimal so viele Bausteine)', () => {
    const frags = new Set(Array.from({ length: 200 }, (_, i) => towerFragment(170 + i * 5)!.parts.join('|')))
    expect(frags.size).toBeGreaterThan(150)
    const parts = new Set(Array.from({ length: 200 }, (_, i) => towerFragment(170 + i * 5)!.parts[0]))
    expect(parts.size).toBe(24)
    const secs = new Set(Array.from({ length: 200 }, (_, i) => towerFragment(170 + i * 5)!.parts[1]))
    expect(secs.size).toBe(24)
    const titles = new Set(Array.from({ length: 36 }, (_, i) => towerChapter(171 + i * 10).title))
    expect(titles.size).toBe(36)
    const intros = new Set(Array.from({ length: 120 }, (_, i) => towerChapter(171 + i * 10).parts[0]))
    expect(intros.size).toBe(18)
    for (let f = 5; f <= 400; f += 5) for (const p of towerFragment(f)!.parts) expect(good(p), String(f)).toBe(true)
    expect(TOWER_THEMES.length).toBeGreaterThan(0)
  })
  it('jeder Gegner hat 2–3 Zeilen Hintergrund, jede Zone eine Einleitung, Ereignisse nennen die Welt', () => {
    for (const n of FOE_ORDER) { const f = FOES[n]; expect(f.lore.length, n).toBeGreaterThanOrEqual(2); expect(f.lore.length, n).toBeLessThanOrEqual(3); for (const l of f.lore) expect(good(l), n).toBe(true) }
    for (const z of ZONES) expect(good(z.intro), z.key).toBe(true)
    for (const e of RIFT_EVENTS) expect(good(e.text) && e.text.length > 60).toBe(true)
  })
  it('jedes Lied hat eine zweite Strophe und je Stand der Geschichte eine „zuletzt gesungen“-Zeile', () => {
    for (const k of SONG_KEYS) {
      const d = SONGS[k]
      expect(d.verse2).toHaveLength(2); for (const l of d.verse2) expect(good(l)).toBe(true)
      expect(d.verse2).not.toEqual(d.verse)
      expect(d.lastSung[0].from).toBe(1)
      for (const e of d.lastSung) expect(good(e.text)).toBe(true)
      expect(lastSungLine(k, 1)).toBe(d.lastSung[0].text)
      expect(lastSungLine(k, 30)).toBe(d.lastSung[d.lastSung.length - 1].text)
      expect(lastSungLine(k, 30)).not.toBe(lastSungLine(k, 1))
    }
  })
})
