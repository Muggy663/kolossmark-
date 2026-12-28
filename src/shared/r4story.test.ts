// v0.104 r4: versteckte Hürden der Story, Ersatzziele und Sprungziele.
import { describe, it, expect } from 'vitest'
import { QUESTS, QUEST_BY_ID, STORY, isDone, emptyStats, type QuestContext, type PlayerStats } from './quests'
import { newPlayerState, BUILDINGS, BUILDING_KEYS, type PlayerState } from './economy'
import { GENES, GENE_KEYS } from './genome'
import { MODULE_KEYS, MODULE_MAX } from './equipment'
import { RELIC_KEYS } from './relics'
import { colonySlots } from './colonies'
import { outpostSlots, outpostCap } from './outposts'
import { STORY_GATES } from './r4gates'
import { storyBlockFor, buildBlock } from './storyBlock'
import { herzMarken } from './herzgate'
import { navForQuest } from '../questNav'

const mk = (herz: number, over: Partial<PlayerState> = {}, ctx: Partial<QuestContext> = {}): QuestContext => {
  const s = newPlayerState(0)
  s.buildings.nervenzentrum = herz
  Object.assign(s, over)
  return { s, stats: emptyStats(), inHerd: false, ...ctx }
}
const col = (id: string, level: number) => ({ id, name: id, level, tier: 1, tamedAt: 0 })

/** Höchster erreichbarer Stand: alles auf Maximum, vier Kolonien, drei Außenposten. */
function maxCtx(inHerd: boolean): QuestContext {
  const c = mk(30, {}, { inHerd, berufung: 'klingenwal', wild: 40 })
  const s = c.s
  for (const k of BUILDING_KEYS) s.buildings[k] = BUILDINGS[k].maxLevel ?? 30
  s.buildings.nervenzentrum = 30
  for (const k of GENE_KEYS) (s.genes as Record<string, number>)[k] = GENES[k].maxLevel
  s.equipment = Object.fromEntries(MODULE_KEYS.map((k) => [k, MODULE_MAX]))
  s.relics = [...RELIC_KEYS, ...RELIC_KEYS.map((k) => `lv:${k}:5`)]
  s.colonies = [1, 2, 3, 4].map((i) => col(i === 1 ? 'v-1' : 'c' + i, 12))
  s.outposts = ['b0', 'b1', 'b2'].map((belt) => ({ belt, level: 10, builtAt: 0 }))
  for (const k of Object.keys(s.ships)) (s.ships as Record<string, number>)[k] = 50
  s.defense.stachel = 500
  s.goods = { splitter: 100, perlen: 100 } as PlayerState['goods']
  s.rep = { nomaden: 9999, piraten: 9999, sternenfahrer: 9999 } as PlayerState['rep']
  const big = 100_000_000
  const stats = emptyStats() as PlayerStats & Record<string, number>
  for (const k of ['raidsWon', 'pvpWon', 'bossHits', 'battles', 'scouts', 'expeditions', 'trades', 'piratesRepelled', 'donated', 'defends', 'swarmWins', 'towerFloor', 'divesWon', 'diveBest', 'weeklyPoints', 'diveAssists', 'seasonsGold', 'intercepts', 'songs', 'vorrhRaids']) stats[k] = big
  return { ...c, stats }
}

describe('Tabelle der Hürden', () => {
  it('nennt nur echte Story-Missionen', () => {
    for (const id of Object.keys(STORY_GATES)) { const q = QUEST_BY_ID.get(id); expect(q, id).toBeTruthy(); expect(q!.chain).toBe('story') }
  })
  it('Gebäude-Hürden passen zur Bedingung der Mission (Stufe erreicht = erfüllt, eine darunter = offen)', () => {
    for (const [id, gates] of Object.entries(STORY_GATES)) {
      for (const g of gates) {
        if (g.k !== 'build') continue
        const q = QUEST_BY_ID.get(id)!
        const have = mk(30); have.s.buildings[g.key] = g.level
        const less = mk(30); less.s.buildings[g.key] = g.level - 1
        expect(isDone(q, have), id).toBe(true)
        expect(isDone(q, less), id).toBe(false)
      }
    }
  })
  it('jede Missionsbeschreibung „Baue … auf Stufe N“ hat eine Gebäude-Hürde mit derselben Stufe', () => {
    for (const q of STORY.filter((x) => /auf Stufe \d+ aus/.test(x.desc))) {
      const lv = Number(q.desc.match(/auf Stufe (\d+) aus/)![1])
      const gate = (STORY_GATES[q.id] ?? []).find((g) => g.k === 'build')
      expect(gate && gate.k === 'build' ? gate.level : null, q.id).toBe(lv)
    }
  })
  it('jede Mission „Errichte/Baue ein …“ (Stufe 1) mit Gebäudenamen hat eine Gebäude-Hürde', () => {
    for (const q of STORY.filter((x) => /^(Errichte|Baue) (ein|einen|eine) /.test(x.desc))) {
      expect((STORY_GATES[q.id] ?? []).some((g) => g.k === 'build'), q.id).toBe(true)
    }
  })
})

describe('Jede Story-Mission ist erreichbar', () => {
  for (const herd of [true, false]) {
    it(herd ? 'mit Herde' : 'als Einzelgänger', () => {
      const c = maxCtx(herd)
      for (const q of STORY) expect(isDone(q, c), q.id + ' ' + q.title).toBe(true)
    })
  }
  it('Kolonieziele übersteigen nie die Plätze des höchsten Kolossherzens', () => {
    expect(colonySlots(30)).toBe(4)
    const needs = STORY.map((q) => q.desc.match(/Besitze (\d+) gezähmte Kolonien/)).filter(Boolean).map((m) => Number(m![1]))
    for (const n of needs) expect(n).toBeLessThanOrEqual(colonySlots(30))
  })
  it('Außenpostenziele passen zu Plätzen und Höchststufe', () => {
    expect(outpostSlots(30) * outpostCap(30)).toBeGreaterThanOrEqual(30)
  })
})

describe('Ersatzziele', () => {
  const q = (id: string) => QUEST_BY_ID.get(id)!
  it('Das Dossier: Kolossherz 10 trägt eine Kolonie, ersatzweise alle Plätze besetzen und Stufe 9', () => {
    const ok = mk(11, { colonies: [col('a', 5), col('b', 4)] })
    expect(colonySlots(11)).toBe(2)
    expect(isDone(q('c10_5'), ok)).toBe(true)
    expect(isDone(q('c10_5'), mk(11, { colonies: [col('a', 5), col('b', 3)] }))).toBe(false)
    expect(isDone(q('c10_5'), mk(11, { colonies: [col('a', 5)] }))).toBe(false)
    expect(isDone(q('c10_5'), mk(14, { colonies: [col('a', 1), col('b', 1), col('c', 1)] }))).toBe(true)
  })
  it('Vier Dörfer: ersatzweise alle Plätze besetzen und zusammen Stufe 20', () => {
    expect(isDone(q('c20_3'), mk(13, { colonies: [col('a', 10), col('b', 10)] }))).toBe(true)
    expect(isDone(q('c20_3'), mk(13, { colonies: [col('a', 10), col('b', 9)] }))).toBe(false)
    expect(isDone(q('c20_3'), mk(18, { colonies: [1, 2, 3, 4].map((i) => col('x' + i, 1)) }))).toBe(true)
  })
  it('Abfangen: ersatzweise Piratenüberfälle abwehren, auch ohne Herde', () => {
    const c = mk(10)
    expect(isDone(q('c11_2'), c)).toBe(false)
    expect(isDone(q('c11_2'), { ...c, stats: { ...emptyStats(), intercepts: 5 } })).toBe(true)
    expect(isDone(q('c11_2'), { ...c, stats: { ...emptyStats(), piratesRepelled: 50 } })).toBe(true)
    expect(isDone(q('c11_2'), { ...c, stats: { ...emptyStats(), piratesRepelled: 49 } })).toBe(false)
    expect(isDone(q('c13_2'), { ...c, stats: { ...emptyStats(), piratesRepelled: 65 } })).toBe(true)
    const [cur, max] = q('c17_3').progress({ ...c, stats: { ...emptyStats(), intercepts: 3, piratesRepelled: 10 } })
    expect([cur, max]).toEqual([3, 15])
  })
})

describe('Hürden werden erkannt', () => {
  it('dritte Kolonie: Hinweis mit Ersatzziel', () => {
    const b = storyBlockFor(q('c10_5'), mk(11, { colonies: [col('a', 2)] }))
    expect(b?.herz).toBe(14)
    expect(b?.text).toContain('Stufe 9')
    expect(b?.nav?.tab).toBe('bau')
    expect(storyBlockFor(q('c10_5'), mk(14))).toBeNull()
  })
  it('Außenposten: zwei Posten erst ab Kolossherz 9', () => {
    expect(storyBlockFor(q('c10_2'), mk(8))?.herz).toBe(9)
    expect(storyBlockFor(q('c10_2'), mk(9))).toBeNull()
  })
  it('Außenposten-Stufen: Kolossherz 11 reicht nicht für 30 Stufen', () => {
    const b = storyBlockFor(q('c26_2'), mk(11))
    expect(b?.herz).toBe(12)
    expect(storyBlockFor(q('c26_2'), mk(12))).toBeNull()
  })
  it('Kolossherz-Ausbau: Tiefenmarken fehlen', () => {
    const c = mk(9, { marken: 3 })
    // Voraussetzungen erfüllen, damit die Marken die erste Hürde sind
    for (const k of BUILDING_KEYS) c.s.buildings[k] = 30
    c.s.buildings.nervenzentrum = 9
    for (const k of GENE_KEYS) (c.s.genes as Record<string, number>)[k] = GENES[k].maxLevel
    const b = buildBlock(c.s, 'nervenzentrum', 10)
    expect(b?.text).toContain(String(herzMarken(10)))
    expect(b?.nav?.dive).toBe(true)
    c.s.marken = 99999
    expect(buildBlock(c.s, 'nervenzentrum', 10)).toBeNull()
  })
  it('Gebäude: Freischaltung und fehlende Voraussetzung', () => {
    const b = storyBlockFor(q('s13'), mk(2))
    expect(b?.herz).toBe(3)
    const r = storyBlockFor(q('s17'), mk(5))
    expect(r?.text).toContain('fehlt zuerst')
    expect(r?.nav?.tab === 'bau' || r?.nav?.tab === 'genom').toBe(true)
  })
  it('Kolonie im Sprungtor-System: Platz belegt', () => {
    const b = storyBlockFor(q('s21'), mk(8, { colonies: [col('s-1', 2)] }))
    expect(b?.text).toContain('belegt')
    expect(storyBlockFor(q('s21'), mk(7))?.herz).toBe(8)
    expect(storyBlockFor(q('s21'), mk(8))).toBeNull()
    expect(storyBlockFor(q('s21'), mk(8, { colonies: [col('v-1', 2)] }))).toBeNull()
  })
  it('Sprungtor: Warpkern 3 nötig, auch für Wale ab Stufe 10', () => {
    expect(storyBlockFor(q('s29'), mk(5))).not.toBeNull()
    expect(storyBlockFor(q('c11_3'), mk(30))?.text).toBeTruthy()
    const c = mk(30); c.s.buildings.warpkern = 3
    expect(storyBlockFor(q('s29'), c)).toBeNull()
  })
  it('Tauchgang: Berufung und eine Tiefe nach der anderen', () => {
    expect(storyBlockFor(q('s24'), mk(3))?.herz).toBe(4)
    expect(storyBlockFor(q('s24'), mk(5))?.nav?.tab).toBe('genom')
    const c = mk(5, {}, { berufung: 'seher' })
    expect(storyBlockFor(q('s24'), c)?.text).toContain('Tiefe für Tiefe')
    expect(storyBlockFor(q('s24'), { ...c, stats: { ...emptyStats(), diveBest: 4 } })).toBeNull()
  })
  it('Funktionen mit Mindest-Kolossherz', () => {
    expect(storyBlockFor(q('c08_2'), mk(4))?.herz).toBe(5)
    expect(storyBlockFor(q('c08_2'), mk(5))).toBeNull()
    expect(storyBlockFor(q('c12_3'), mk(2))?.herz).toBe(3)
    expect(storyBlockFor(q('c21_2'), mk(7))?.herz).toBe(8)
    expect(storyBlockFor(q('c21_2'), mk(8))?.text).toContain('Monat')
  })
  it('Piraten-Mutterschiff: nur montags', () => {
    const b = storyBlockFor(q('c11_4'), { ...mk(10), stats: { ...emptyStats(), swarmWins: 2 } })
    expect(b?.text).toContain('montags')
    expect(b?.text).toContain('8 Wellen')
    expect(storyBlockFor(q('c11_4'), { ...mk(10), stats: { ...emptyStats(), swarmWins: 10 } })).toBeNull()
  })
  it('Uralte: Einzelgänger sehen den Hinweis auf die Brutmutter', () => {
    expect(storyBlockFor(q('c18_5'), mk(10))?.text).toContain('Brutmutter')
    expect(storyBlockFor(q('c18_5'), mk(10, {}, { inHerd: true }))).toBeNull()
  })
  it('Leviathan: fehlende Voraussetzungen', () => {
    const b = storyBlockFor(q('c17_2'), mk(10))
    expect(b?.text).toContain('Leviathan')
    expect(b?.nav?.tab).toBe('werft')
  })
  it('Ruf: sagt, wie er wächst', () => {
    expect(storyBlockFor(q('c10_4'), mk(10))?.text).toContain('Handel')
    expect(storyBlockFor(q('c12_1'), mk(10))?.text).toContain('Technik')
  })
})

describe('Sprungziele', () => {
  it('fast jede Story-Mission führt irgendwohin', () => {
    const none = STORY.filter((x) => !navForQuest(x)).map((x) => x.id)
    // Nur Missionen ohne eigenen Ort (Sammelziele, Saison, Relikte) bleiben ohne Sprung
    expect(none).toEqual(NO_NAV)
  })
  it('Tauchgänge öffnen den Riss', () => {
    for (const id of ['s23', 's24', 's25', 'c16_4', 'c30_3']) expect(navForQuest(QUEST_BY_ID.get(id)!)?.dive, id).toBe(true)
  })
  it('Kolonie-Missionen führen in den Tab Bauen', () => {
    for (const id of ['c10_5', 'c14_4', 'c20_3', 'c26_3']) expect(navForQuest(QUEST_BY_ID.get(id)!), id).toEqual({ tab: 'bau' })
  })
  it('Turm, Tor, Werft und Genom bleiben wie gehabt', () => {
    expect(navForQuest(QUEST_BY_ID.get('s27')!)).toEqual({ tower: true })
    expect(navForQuest(QUEST_BY_ID.get('s20')!)).toEqual({ gate: true })
    expect(navForQuest(QUEST_BY_ID.get('c09_4')!)).toEqual({ tab: 'werft' })
    expect(navForQuest(QUEST_BY_ID.get('c08_2')!)).toEqual({ tab: 'genom' })
  })
})
const q = (id: string) => QUEST_BY_ID.get(id)!
const NO_NAV = ['c19_3', 'c21_2', 'c25_5', 'c27_1', 'c29_1']
void QUESTS
