import { describe, it, expect } from 'vitest'
import { newPlayerState, resolve, startResearch, orderUnits, produce, productionFactors, WORLD_SPEED } from './economy'
import { GENE_KEYS, geneCost, geneTime, productionMult, hullMult, breedMult, speedMult } from './genome'
import { stormAt, nextStorm, inStorm, stormFactors, STORM_PERIOD, STORM_DURATION, STORM_MALUS } from './storm'
import { bossArmy, freshBoss, effectiveBoss, armyValue, bossHealth, BOSS_RESPAWN_MS, BOSSES, BOSS_IDS, bossReward, bossDocId } from './boss'
import { simulate } from './combat'
import { unitTime } from './units'
import { generateSystem, makePlayerColossus, colossusPos, HOUR, WORLD_SEED } from './world'

const T0 = Date.UTC(2025, 0, 1)
const { belts } = generateSystem(WORLD_SEED)
const col = makePlayerColossus(0, 'u1', 'Test', 'Test')
const rich = () => {
  const s = newPlayerState(T0)
  s.res = { erz: 1e7, kristall: 1e7, plasma: 1e7 }
  return s
}

describe('Genom', () => {
  it('braucht ein Genlabor, Stufe begrenzt durch Laborstufe', () => {
    const s = rich()
    expect(startResearch(s, 'stoffwechsel', T0)).toBe('lab')
    s.buildings.genlabor = 1; s.buildings.erzbohrer = 3
    s.genes.stoffwechsel = 2
    expect(startResearch(s, 'stoffwechsel', T0)).toBe('max')
    s.buildings.genlabor = 2
    expect(typeof startResearch(s, 'stoffwechsel', T0)).toBe('object')
  })

  it('nur eine Forschung gleichzeitig, Abschluss erhöht die Stufe', () => {
    const s = rich(); s.buildings.genlabor = 3
    const r = startResearch(s, 'panzerhaut', T0) as ReturnType<typeof newPlayerState>
    expect(r.research?.level).toBe(1)
    expect(r.res.erz).toBe(1e7 - geneCost('panzerhaut', 1).erz)
    expect(startResearch(r, 'stoffwechsel', T0)).toBe('busy')
    const done = resolve(r, col, belts, r.research!.finishAt + 1)
    expect(done.genes.panzerhaut).toBe(1)
    expect(done.research).toBeNull()
  })

  it('Stoffwechsel steigert die Produktion', () => {
    const a = newPlayerState(T0)
    const b = newPlayerState(T0); b.genes.stoffwechsel = 5
    const pa = produce(a, col, belts, T0, T0 + HOUR), pb = produce(b, col, belts, T0, T0 + HOUR)
    expect(pb.erz / pa.erz).toBeCloseTo(productionMult(b.genes), 5)
  })

  it('Brutinstinkt verkürzt die Zucht', () => {
    const s = rich(); s.buildings.werft = 1; s.genes.brutinstinkt = 5
    const r = orderUnits(s, 'jaeger', 1, T0) as ReturnType<typeof newPlayerState>
    expect(r.unitQueue[0].unitMs).toBeCloseTo(unitTime('jaeger', 1, WORLD_SPEED) * breedMult(s.genes), -2)
  })

  it('Panzerhaut stärkt im Kampf', () => {
    const plain = simulate({ jaeger: 60 }, { stachel: 60 }, 5)
    const armored = simulate({ jaeger: 60 }, { stachel: 60 }, 5, { attackerHull: hullMult({ panzerhaut: 10 }) })
    expect((armored.attackerEnd.jaeger ?? 0)).toBeGreaterThan(plain.attackerEnd.jaeger ?? 0)
  })

  it('Gen-Effekte und Kosten sind plausibel', () => {
    expect(speedMult({ sternenstrom: 5 })).toBeCloseTo(1.4)
    for (const g of GENE_KEYS) {
      expect(geneCost(g, 2).erz).toBeGreaterThan(geneCost(g, 1).erz)
      expect(geneTime(g, 1, 3, WORLD_SPEED)).toBeLessThan(geneTime(g, 1, 1, WORLD_SPEED))
    }
  })
})

describe('Leerensturm', () => {
  it('ist deterministisch und tobt einmal pro Periode', () => {
    expect(stormAt(T0)).toEqual(stormAt(T0))
    let active = 0
    for (let t = T0; t < T0 + STORM_PERIOD; t += 60_000) if (stormAt(t).active) active++
    expect(active).toBeCloseTo(STORM_DURATION / 60_000, -1)
  })

  it('nextStorm liegt in der Zukunft oder läuft gerade', () => {
    for (let t = T0; t < T0 + 3 * STORM_PERIOD; t += 17 * 60_000) {
      const s = nextStorm(t)
      expect(s.endsAt).toBeGreaterThan(t)
    }
  })

  it('Herde schirmt ab, Sturmhaut schützt, Plasma steigt', () => {
    const alone = stormFactors(0, 0)
    expect(alone.erz).toBeCloseTo(1 - STORM_MALUS)
    expect(alone.plasma).toBeGreaterThan(1)
    expect(stormFactors(0, 4).erz).toBeCloseTo(1)
    expect(stormFactors(1, 0).erz).toBeCloseTo(1)
    expect(stormFactors(0, 2).erz).toBeGreaterThan(alone.erz)
  })

  it('wirkt sich auf die Produktion aus, wenn der Koloss im Sturm ist', () => {
    let hit = -1
    for (let t = T0; t < T0 + 30 * STORM_PERIOD && hit < 0; t += 5 * 60_000) if (inStorm(colossusPos(col, t), t)) hit = t
    expect(hit).toBeGreaterThan(0)
    const f = productionFactors(col, belts, hit, [])
    expect(f.storm).toBe(true)
    expect(f.plasma).toBeGreaterThan(1)
  })
})

describe('Urkoloss', () => {
  it('stärker in jeder Generation', () => {
    expect(armyValue(bossArmy(1))).toBeGreaterThan(armyValue(bossArmy(0)))
  })

  it('Lebensanzeige und Wiedererwachen', () => {
    const b = freshBoss(0)
    expect(bossHealth(b)).toBe(1)
    const dead = { ...b, defense: {}, killedAt: T0, respawnAt: T0 + BOSS_RESPAWN_MS }
    expect(bossHealth(dead)).toBe(0)
    expect(effectiveBoss(dead, T0 + 1).killedAt).toBe(T0)
    const reborn = effectiveBoss(dead, T0 + BOSS_RESPAWN_MS + 1)
    expect(reborn.generation).toBe(1)
    expect(reborn.killedAt).toBeNull()
  })

  it('ein einzelner starker Angriff reicht nicht', () => {
    const r = simulate({ lanze: 300 }, bossArmy(0), 4, { noRebuild: true })
    expect(armyValue(r.defenderEnd)).toBeGreaterThan(armyValue(bossArmy(0)) * 0.5)
  })

  it('Verteidigung regeneriert nicht', () => {
    const r = simulate({ lanze: 300 }, bossArmy(0), 9, { noRebuild: true })
    expect(Object.keys(r.defenderRebuilt)).toHaveLength(0)
    expect(armyValue(r.defenderEnd)).toBeLessThan(armyValue(bossArmy(0)))
  })
})

describe('Heilnest', () => {
  it('repariert einen Anteil der Verluste, gedeckelt bei 60 %', async () => {
    const { repairedShips, heilnestShare, newPlayerState, startBuild } = await import('./economy')
    expect(heilnestShare(0)).toBe(0)
    expect(heilnestShare(3)).toBeCloseTo(0.24)
    expect(heilnestShare(20)).toBe(0.6)
    expect(repairedShips({ jaeger: 100, lanze: 10 }, { jaeger: 50, lanze: 10 }, 5)).toEqual({ jaeger: 20 })
    expect(repairedShips({ jaeger: 100 }, {}, 0)).toEqual({})
    const s = newPlayerState(0)
    s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }
    expect(startBuild(s, 'heilnest', 0)).toBe('locked')
    s.buildings.nervenzentrum = 3
    expect(startBuild(s, 'heilnest', 0)).toBe('req')
    s.buildings.werft = 3; s.buildings.genlabor = 1
    expect(typeof startBuild(s, 'heilnest', 0)).toBe('object')
  })
})

describe('Systemereignisse', () => {
  it('folgen dem Wochenplan und fassen das Wochenende zusammen', async () => {
    const { eventAt, nextEvent, eventBreedMult, eventSplitterMult, eventRaidCargoMult } = await import('./events')
    const tue = Date.UTC(2026, 11, 8, 12), wed = Date.UTC(2026, 11, 9, 12), sat = Date.UTC(2026, 11, 12, 12)
    expect(eventAt(tue)?.key).toBe('brutzeit')
    expect(eventBreedMult(tue)).toBe(0.75)
    expect(eventAt(wed)).toBeNull()
    expect(nextEvent(wed)?.key).toBe('splitterregen')
    expect(eventSplitterMult(Date.UTC(2026, 11, 10, 3))).toBe(2)
    const we = eventAt(sat)!
    expect(we.key).toBe('beutezug')
    expect(we.endsAt - we.startsAt).toBe(2 * 86_400_000)
    expect(eventRaidCargoMult(sat)).toBe(1.5)
    expect(nextEvent(sat)?.key).toBe('piratenschwarm')
  })
})

describe('Tiefe: Klassen, Membran, Bauplatz, Planeten, Minispiel', () => {
  it('Klassenfaktoren wirken im Kampf', async () => {
    const { damageVs } = await import('./combat')
    expect(damageVs('rochen', 'stachel')).toBe(45 * 3)
    expect(damageVs('rochen', 'jaeger')).toBe(45 * 0.5)
    expect(damageVs('nessel', 'jaeger')).toBe(27)
    expect(damageVs('jaeger', 'stachel', 1.12)).toBeCloseTo(13.44)
  })
  it('Schildmembran macht die Abwehr spürbar stärker', () => {
    const atk = { jaeger: 60 }
    const plain = simulate(atk, { stachel: 40 }, 5)
    const withMem = simulate(atk, { stachel: 40, membran: 5 }, 5)
    const left = (r: ReturnType<typeof simulate>) => r.defenderEnd.stachel ?? 0
    expect(left(withMem)).toBeGreaterThanOrEqual(left(plain))
  })
  it('Zweiter Bauplatz mit Chronit', async () => {
    const { buySlot2, startBuild, SLOT2_COST } = await import('./economy')
    const s = newPlayerState(0)
    s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }; s.chronit = SLOT2_COST
    const a = startBuild(s, 'erzbohrer', 0)
    if (typeof a === 'string') throw new Error(a)
    expect(startBuild(a, 'kristallsieb', 0)).toBe('busy')
    const b = buySlot2(a, 0)
    if (b === 'chronit') throw new Error('chronit')
    expect(b.chronit).toBe(0)
    expect(startBuild(b, 'erzbohrer', 0)).toBe('busy')
    const c = startBuild(b, 'kristallsieb', 0)
    if (typeof c === 'string') throw new Error(c)
    expect(c.queue2?.building).toBe('kristallsieb')
    const done = resolve(c, makePlayerColossus(0, 'x', 'X', 'X'), generateSystem(WORLD_SEED).belts, 10 * HOUR)
    expect(done.buildings.kristallsieb).toBe(2)
    expect(done.buildings.erzbohrer).toBe(2)
  })
  it('Gene schalten Einheiten frei', () => {
    const s = newPlayerState(0)
    s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }; s.buildings.werft = 3
    expect(orderUnits(s, 'rochen', 1, 0)).toBe('gene')
    s.genes.klingenkiefer = 2
    expect(orderUnits(s, 'rochen', 1, 0)).toBe('req')
    s.buildings.hangar = 2; s.buildings.plasmazapfer = 5
    expect(typeof orderUnits(s, 'rochen', 1, 0)).toBe('object')
  })
  it('Minispiel-Belohnung ist gedeckelt', async () => {
    const { minigameReward, MINIGAME_MAX_SCORE } = await import('./minigame')
    const a = minigameReward(MINIGAME_MAX_SCORE, { erz: 600, kristall: 300, plasma: 60 })
    const b = minigameReward(9999, { erz: 600, kristall: 300, plasma: 60 })
    expect(b.res.erz).toBe(a.res.erz)
    expect(a.res.erz).toBe(MINIGAME_MAX_SCORE * 25)
    expect(minigameReward(10, { erz: 6000, kristall: 0, plasma: 0 }).res.erz).toBe(1000)
  })
  it('Planeten haben Besonderheiten', async () => {
    const { PLANETS, traitOf } = await import('./planets')
    expect(PLANETS.length).toBeGreaterThan(2)
    expect(PLANETS.every((p) => !!traitOf(p))).toBe(true)
  })
})

describe('Kolonien, Markt, Forschungsplatz', () => {
  it('Kolonien liefern Rohstoffe und Slots hängen am Kolossherz', async () => {
    const { colonySlots, colonyOutput } = await import('./colonies')
    expect(colonySlots(7)).toBe(0); expect(colonySlots(8)).toBe(1); expect(colonySlots(11)).toBe(2); expect(colonySlots(18)).toBe(4)
    const s = newPlayerState(0)
    s.colonies = [{ id: 'w', name: 'W', level: 2, tier: 1, tamedAt: 0 }]
    const c = makePlayerColossus(0, 'x', 'X', 'X')
    const withCol = produce(s, c, generateSystem(WORLD_SEED).belts, 0, HOUR)
    const without = produce({ ...s, colonies: [] }, c, generateSystem(WORLD_SEED).belts, 0, HOUR)
    expect(withCol.erz - without.erz).toBeCloseTo(colonyOutput({ level: 2, tier: 1 }).erz, 0)
  })
  it('Kolonie-Gebäude steigern die Produktion und sind begrenzt', async () => {
    const { colonyOutput, colonyModuleBlock } = await import('./colonies')
    const base = colonyOutput({ level: 3, tier: 0 })
    const boosted = colonyOutput({ level: 3, tier: 0, modules: { erzader: 2 } })
    expect(boosted.erz).toBe(Math.round(base.erz * 1.5))
    expect(boosted.kristall).toBe(base.kristall)
    expect(colonyModuleBlock({ level: 3, modules: { erzader: 2 } }, 'plasmaquelle')).toBeNull()
    expect(colonyModuleBlock({ level: 3, modules: { erzader: 2, plasmaquelle: 1 } }, 'kristallgarten')).toMatch('Bauplätze')
    expect(colonyModuleBlock({ level: 12, modules: { erzader: 5 } }, 'erzader')).toMatch('Höchst')
  })
  it('Markt lehnt Verschenken ab', async () => {
    const { offerValid } = await import('./market')
    expect(offerValid({ key: 'erz', amount: 1000 }, { key: 'kristall', amount: 600 })).toBe(true)
    expect(offerValid({ key: 'kristall', amount: 100000 }, { key: 'erz', amount: 1 })).toBe(false)
    expect(offerValid({ key: 'erz', amount: 1 }, { key: 'urkern', amount: 5 })).toBe(false)
    expect(offerValid({ key: 'erz', amount: 100 }, { key: 'erz', amount: 100 })).toBe(false)
  })
  it('Zweiter Forschungsplatz', async () => {
    const { buyLab2, LAB2_COST } = await import('./economy')
    const s = newPlayerState(0)
    s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }; s.buildings.genlabor = 2; s.chronit = LAB2_COST
    const a = startResearch(s, 'stoffwechsel', 0)
    if (typeof a === 'string') throw new Error(a)
    expect(startResearch(a, 'panzerhaut', 0)).toBe('busy')
    const b = buyLab2(a, 0)
    if (b === 'chronit') throw new Error('chronit')
    const c = startResearch(b, 'panzerhaut', 0)
    if (typeof c === 'string') throw new Error(c)
    expect(c.research2?.gene).toBe('panzerhaut')
  })
})

describe('v0.15: Relikte, Auktionen, Mutterschiff, Minispiele', () => {
  it('Fragmente: Zufall deterministisch, 6. Teil seltener', async () => {
    const { rollFragment, parseFrag, hasAllPieces, fragKey } = await import('./relics')
    expect(rollFragment('abc', 1)).toBe(rollFragment('abc', 1))
    expect(rollFragment('abc', 0)).toBeNull()
    let six = 0, n = 0
    for (let i = 0; i < 2000; i++) { const f = rollFragment('s' + i, 1); if (f) { n++; if (parseFrag(f)!.n === 6) six++ } }
    expect(six / n).toBeLessThan(0.14)
    const frags: Record<string, number> = {}
    for (let i = 1; i <= 6; i++) frags[fragKey('gesang', i)] = 1
    expect(hasAllPieces(frags, 'gesang')).toBe(true)
    expect(hasAllPieces(frags, 'urpanzer')).toBe(false)
  })
  it('Auktion: Mindestgebot steigt um 5 %', async () => {
    const { nextMinBid, offerValid, isMarketKey } = await import('./market')
    expect(nextMinBid({ auction: { minBid: 100, bid: null } })).toBe(100)
    expect(nextMinBid({ auction: { minBid: 100, bid: { uid: 'x', name: 'X', amount: 200 } } })).toBe(211)
    expect(isMarketKey('frag:gesang:3')).toBe(true)
    expect(isMarketKey('frag:quatsch:3')).toBe(false)
    expect(offerValid({ key: 'frag:gesang:1', amount: 1 }, { key: 'erz', amount: 3000 })).toBe(true)
  })
  it('Mutterschiff produziert in den Herdenschatz', async () => {
    const { motherPending, motherOutput } = await import('./herds')
    expect(motherPending({ level: 2, lastCollect: 0 }, 3_600_000).erz).toBe(motherOutput(2).erz)
    expect(motherPending(null, 1e9).erz).toBe(0)
    expect(motherPending({ level: 1, lastCollect: 0 }, 1e12).erz).toBe(motherOutput(1).erz * 72)
  })
  it('Jeden Tag ein anderes Minispiel, alle 19 kommen vor', async () => {
    const { gameOfDay, MINIGAMES } = await import('./minigame')
    expect(MINIGAMES.length).toBe(19)
    const seen = new Set<string>()
    for (let d = 0; d < 19; d++) {
      const day = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10)
      seen.add(gameOfDay(day).key)
      if (d) expect(gameOfDay(day).key).not.toBe(gameOfDay(new Date(Date.UTC(2026, 11, d)).toISOString().slice(0, 10)).key)
    }
    expect(seen.size).toBe(19)
  })
})

describe('Ausrüstung', () => {
  it('Module wirken und kosten Güter', async () => {
    const { equipHull, equipSpeed, moduleCost, moduleWerft } = await import('./equipment')
    expect(equipHull({ panzer: 4 })).toBeCloseTo(1.2)
    expect(equipSpeed({})).toBe(1)
    expect(moduleCost(1).splitter).toBe(1)
    expect(moduleCost(3).perlen).toBe(1)
    expect(moduleWerft(1)).toBe(2)
  })
})

describe('Forschungsbaum und Bauwarteschlange', () => {
  it('Gene brauchen ihre Vorstufe', () => {
    const s = newPlayerState(0)
    s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }; s.buildings.genlabor = 3
    expect(startResearch(s, 'tiefbohrung', 0)).toBe('req')
    s.genes.stoffwechsel = 2
    expect(startResearch(s, 'tiefbohrung', 0)).toBe('req') // Erzbohrer 4 fehlt
    s.buildings.erzbohrer = 4
    expect(typeof startResearch(s, 'tiefbohrung', 0)).toBe('object')
  })
  it('Warteschlange: Aufschlag steigt, Aufträge starten nacheinander', async () => {
    const { enqueueBuild, startBuild, queuedCost, cost: costOf } = await import('./economy')
    const s = newPlayerState(0)
    s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }; s.buildings.nervenzentrum = 3
    expect(enqueueBuild(s, 'erzbohrer')).toBe('busyfree')
    const a = startBuild(s, 'erzbohrer', 0); if (typeof a === 'string') throw new Error(a)
    expect(queuedCost(a, 'erzbohrer').level).toBe(3)
    expect(queuedCost(a, 'kristallsieb').cost.erz).toBe(Math.round(costOf('kristallsieb', 2).erz * 1.15))
    const b = enqueueBuild(a, 'erzbohrer'); if (typeof b === 'string') throw new Error(b)
    const c = enqueueBuild(b, 'kristallsieb'); if (typeof c === 'string') throw new Error(c)
    expect(c.buildQueue?.map((q) => q.surcharge)).toEqual([0.15, 0.3])
    const done = resolve(c, makePlayerColossus(0, 'x', 'X', 'X'), generateSystem(WORLD_SEED).belts, 48 * HOUR)
    expect(done.buildings.erzbohrer).toBe(3)
    expect(done.buildings.kristallsieb).toBe(2)
    expect(done.buildQueue?.length).toBe(0)
  })
})

describe('mehrere Urkolosse', () => {
  it('Größenordnung Brutmutter < Vhaal < Sternfresser', () => {
    const v = BOSS_IDS.map((id) => [id, armyValue(bossArmy(0, id))] as const)
    const m = Object.fromEntries(v)
    expect(m.brutmutter).toBeLessThan(m.urkoloss)
    expect(m.urkoloss).toBeLessThan(m.sternfresser)
    expect(bossReward(0, 'brutmutter').erz).toBeLessThan(bossReward(0, 'sternfresser').erz)
  })
  it('Brutmutter allein, die großen nur mit Herde', () => {
    expect(BOSSES.brutmutter.herdOnly).toBe(false)
    expect(BOSSES.urkoloss.herdOnly).toBe(true)
    expect(BOSSES.sternfresser.minHerz).toBeGreaterThan(BOSSES.urkoloss.minHerz)
  })
  it('Vhaal behält sein altes Dokument', () => {
    expect(bossDocId('urkoloss')).toBe('state')
    expect(bossDocId('brutmutter')).toBe('brutmutter')
  })
  it('Wiedererwachen nach eigener Ruhezeit', () => {
    const b = { ...freshBoss(0, 'brutmutter'), defense: {}, killedAt: T0, respawnAt: T0 + BOSSES.brutmutter.respawnMs }
    const r = effectiveBoss(b, T0 + BOSSES.brutmutter.respawnMs + 1, 'brutmutter')
    expect(r.generation).toBe(1)
    expect(armyValue(r.defense)).toBe(armyValue(bossArmy(1, 'brutmutter')))
  })
})
