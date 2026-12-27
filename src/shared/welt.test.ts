import { describe, it, expect } from 'vitest'
import { generateSystem, makePlayerColossus, colossusPos, planetPos, WORLD_SEED, HOUR, SYSTEM_INNER, SYSTEM_RADIUS, OUTER_SPAWN_FROM, spawnsOuter, zoneOfRadius, isOuterOrbit, dist, type Colossus } from './world'
import { planFlight, planFirstRaid, wildResources, wildDefense, OUTER_LOOT, MAX_FLIGHT_H, FIRST_RAID_MAX_MS } from './missions'
import { wildLevel } from './colonies'
import { WILD_IDS, WILD_TOP_LEVEL } from './wild'
import { stormAt, inStorm, STORM_OUTER } from './storm'
import { cometAt, cometPos, nextCometAt, COMET_WIDE_FROM } from './fields'
import { PARK_RADIUS, parseParkId, parkId } from './parking'
import { beltOnOrbit, beltReachBlock, outpostBuildBlock, outpostPos } from './outposts'
import { PLANETS, traitOf } from './planets'
import { fleetSpeed } from './units'

const sys = generateSystem(WORLD_SEED)
const inner = sys.colossi.slice(0, 16), outer = sys.colossi.slice(16)
const T0 = Date.UTC(2027, 0, 5, 12)

describe('Größe des Systems: Innenreich bleibt, Außenreich kommt dazu', () => {
  it('die alten Bahnen sind unverändert (Zufallsstrom wird nicht verschoben)', () => {
    expect(inner).toHaveLength(16)
    expect(inner[0].id).toBe('wild0'); expect(inner[15].id).toBe('wild15')
    expect(inner[0].baseRadius).toBeCloseTo(335.7697924366221, 6)
    expect(inner[15].baseRadius).toBeCloseTo(630.8690641308203, 6)
    expect(inner[15].phase).toBeCloseTo(1.0283002108427104, 6)
    expect(sys.planets[0].orbitRadius).toBeCloseTo(145.5323549779132, 6)
    expect(sys.planets[5].phase).toBeCloseTo(3.5513631656506863, 6)
    expect(sys.belts.slice(0, 3).map((b) => [b.id, b.inner, b.outer])).toEqual([['b0', 300, 340], ['b1', 520, 560], ['b2', 760, 800]])
    for (const c of inner) expect(c.baseRadius + c.wobble).toBeLessThanOrEqual(SYSTEM_INNER + 20)
  })
  it('Außenreich: Planeten, Gürtel und Wale liegen innerhalb des Außenrands', () => {
    expect(sys.planets).toHaveLength(8)
    for (const p of sys.planets.slice(6)) expect(p.orbitRadius).toBeGreaterThan(SYSTEM_INNER)
    for (const p of sys.planets) expect(p.orbitRadius + 30).toBeLessThanOrEqual(SYSTEM_RADIUS)
    expect(sys.belts.map((b) => b.id)).toEqual(['b0', 'b1', 'b2', 'b3', 'b4'])
    for (const b of sys.belts.slice(3)) { expect(b.inner).toBeGreaterThan(SYSTEM_INNER); expect(b.outer).toBeLessThanOrEqual(SYSTEM_RADIUS) }
    expect(outer).toHaveLength(20)
    for (const c of outer) {
      expect(isOuterOrbit(c)).toBe(true)
      expect(c.baseRadius - c.wobble).toBeGreaterThan(SYSTEM_INNER - 200)
      expect(c.baseRadius + c.wobble).toBeLessThanOrEqual(SYSTEM_RADIUS)
    }
    // über mehrere Wochen bleiben alle Positionen im Rahmen
    for (let d = 0; d < 60; d++) for (const c of sys.colossi) expect(Math.hypot(colossusPos(c, T0 + d * 13 * HOUR).x, colossusPos(c, T0 + d * 13 * HOUR).y)).toBeLessThanOrEqual(SYSTEM_RADIUS)
    for (const p of sys.planets) { const q = planetPos(p, T0); expect(Math.hypot(q.x, q.y)).toBeLessThanOrEqual(SYSTEM_RADIUS) }
  })
  it('deterministisch und eindeutig: zweimal erzeugen gibt dasselbe, IDs doppeln sich nicht', () => {
    expect(generateSystem(WORLD_SEED)).toEqual(generateSystem(WORLD_SEED))
    const ids = sys.colossi.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(sys.planets.map((p) => p.id)).size).toBe(sys.planets.length)
    expect(new Set(sys.planets.map((p) => p.name)).size).toBe(sys.planets.length)
  })
  it('neue Planeten haben Eigenschaften, die Planetenliste folgt generateSystem', () => {
    expect(PLANETS).toHaveLength(8)
    for (const p of PLANETS) expect(traitOf(p)).not.toBeNull()
  })
})

describe('Wilde Wale im Außenreich', () => {
  it('Stufen 1 bis 9, jede mindestens zweimal; die Kette bleibt (Stufe 10 und höher gehört zu Vorrh-12)', () => {
    const lv = outer.map((c) => wildLevel(c))
    for (let l = 1; l <= 9; l++) expect(lv.filter((x) => x === l).length).toBeGreaterThanOrEqual(2)
    expect(Math.max(...lv)).toBe(9)
    expect(Math.max(...sys.colossi.map((c) => wildLevel(c)))).toBe(9)
    expect(WILD_TOP_LEVEL).toBeGreaterThanOrEqual(18)
    for (const c of outer) expect(WILD_IDS).toContain(c.id)
  })
  it('Fernbonus: außen +25 % Beute bei gleicher Verteidigung', () => {
    const o = outer.find((c) => wildLevel(c) === 5)!, i = inner.find((c) => wildLevel(c) === 5) ?? inner.find((c) => wildLevel(c) === 4)!
    const base = (c: Colossus) => wildResources({ ...c, baseRadius: 500 }, 0, 100 * HOUR).erz
    expect(wildResources(o, 0, 100 * HOUR).erz).toBeCloseTo(base(o) * OUTER_LOOT, 3)
    expect(wildResources(i, 0, 100 * HOUR).erz).toBeCloseTo(base(i), 3)
    expect(wildDefense(o)).toEqual(wildDefense({ ...o, baseRadius: 500 }))
  })
})

describe('Neue Spieler und Flugzeiten', () => {
  it('die ersten 120 Anmeldungen ziehen innen wie bisher, danach jeder zweite außen', () => {
    for (let i = 0; i < OUTER_SPAWN_FROM; i++) { const c = makePlayerColossus(i, 'u', 'n', 'o'); expect(spawnsOuter(i)).toBe(false); expect(c.baseRadius).toBeGreaterThanOrEqual(230); expect(c.baseRadius).toBeLessThanOrEqual(830) }
    let o = 0
    for (let i = OUTER_SPAWN_FROM; i < OUTER_SPAWN_FROM + 200; i++) {
      const c = makePlayerColossus(i, 'u', 'n', 'o')
      expect(makePlayerColossus(i, 'u', 'n', 'o')).toEqual(c)
      if (spawnsOuter(i)) { o++; expect(c.baseRadius).toBeGreaterThanOrEqual(1100); expect(c.baseRadius).toBeLessThanOrEqual(1800); expect(c.baseRadius + c.wobble).toBeLessThanOrEqual(SYSTEM_RADIUS) }
      else expect(c.baseRadius).toBeLessThanOrEqual(830)
    }
    expect(o).toBe(100)
  })
  it('jedes Ziel ist für jede Flotte erreichbar: unter 48 h, im Schnitt wenige Stunden', () => {
    const homes = [0, 7, 119, 121, 123, 301].map((i) => makePlayerColossus(i, `h${i}`, 'h', 'h'))
    for (const h of homes) for (const speed of [150, 220, 320]) {
      const hours: number[] = []
      for (let d = 0; d < 20; d++) {
        const now = T0 + d * 17 * HOUR
        for (const w of sys.colossi) {
          const pl = planFlight(h, w, { jaeger: 1 }, now, speed / fleetSpeed({ jaeger: 1 }))
          expect(pl).not.toBeNull()
          hours.push((pl!.arriveAt - now) / HOUR)
        }
      }
      expect(Math.max(...hours)).toBeLessThan(MAX_FLIGHT_H * 0.6)
      const avg = hours.reduce((a, b) => a + b, 0) / hours.length
      expect(avg).toBeLessThan(speed >= 320 ? 7 : speed >= 220 ? 10 : 14)
    }
  })
  it('Innenreich bleibt schnell: Flüge zwischen inneren Zielen dauern nicht länger als vorher (Werte nur von Geometrie abhängig)', () => {
    const h = makePlayerColossus(0, 'h', 'h', 'h')
    const hours = inner.map((w) => (planFlight(h, w, { jaeger: 1 }, T0, 1)!.arriveAt - T0) / HOUR)
    expect(Math.max(...hours)).toBeLessThan(6)
  })
  it('Einweisung: der erste Raubzug kommt auch aus dem Außenreich nach höchstens 2 Minuten an', () => {
    for (const i of [121, 123, 125, 301]) {
      const me = makePlayerColossus(i, `p${i}`, 'T', `p${i}`)
      const target = sys.colossi.filter((c) => wildLevel(c) === 1).sort((a, b) => dist(colossusPos(me, T0), colossusPos(a, T0)) - dist(colossusPos(me, T0), colossusPos(b, T0)))[0]
      const pl = planFirstRaid(me, target, { jaeger: 5 }, T0)!
      expect(pl).not.toBeNull()
      expect(pl.arriveAt - T0).toBeLessThanOrEqual(FIRST_RAID_MAX_MS * 1.15)
    }
  })
  it('im Außenreich liegt ein Wal der Stufe 1 in der Nähe (weniger als 1700 Einheiten) jedes Außen-Kolosses', () => {
    for (const i of [121, 123, 125, 301, 333]) {
      const me = makePlayerColossus(i, `p${i}`, 'T', `p${i}`)
      for (let d = 0; d < 10; d++) {
        const now = T0 + d * 31 * HOUR, pos = colossusPos(me, now)
        const nearest = Math.min(...sys.colossi.filter((c) => wildLevel(c) <= 2).map((c) => dist(pos, colossusPos(c, now))))
        expect(nearest).toBeLessThan(1700)
      }
    }
  })
})

describe('Sturm, Kometen, Parken, Außenposten im großen System', () => {
  it('der Sturm reicht bis zum Außenrand', () => {
    expect(STORM_OUTER).toBe(SYSTEM_RADIUS)
    let hit = false
    for (let t = T0; t < T0 + 60 * 24 * HOUR && !hit; t += 20 * 60_000) {
      const s = stormAt(t)
      if (s.active && inStorm({ x: Math.cos(s.angle) * 1700, y: Math.sin(s.angle) * 1700 }, t)) hit = true
    }
    expect(hit).toBe(true)
    expect(inStorm({ x: SYSTEM_RADIUS + 50, y: 0 }, T0)).toBe(false)
  })
  it('Kometen: alte behalten die alte Bahn, neue ziehen weiter hinaus (und bleiben parkbar)', () => {
    const old = cometAt(nextCometAt(Date.UTC(2026, 11, 10)) + HOUR)!
    expect(old.half).toBe(1100); expect(old.side).toBe(260)
    const rs = new Set<number>()
    let t = nextCometAt(COMET_WIDE_FROM)
    for (let n = 0; n < 8; n++, t = nextCometAt(t)) {
      const c = cometAt(t + HOUR)!
      expect(c.half).toBe(1700)
      expect(cometAt(t + HOUR)).toEqual(c)
      const a = cometPos(c, c.start), b = cometPos(c, c.until)
      expect(Math.hypot(a.x, a.y)).toBeLessThanOrEqual(PARK_RADIUS); expect(Math.hypot(b.x, b.y)).toBeLessThanOrEqual(PARK_RADIUS)
      const mid = cometPos(c, (c.start + c.until) / 2)
      rs.add(Math.round(Math.hypot(mid.x, mid.y)))
      // das Tempo bleibt unter dem langsamsten Schiff, damit jede Flotte den Kometen einholt
      expect(dist(a, b) / ((c.until - c.start) / HOUR)).toBeLessThan(100)
    }
    expect(Math.max(...rs)).toBeGreaterThan(SYSTEM_INNER)   // mindestens einer zieht weit draußen vorbei
    expect(Math.min(...rs)).toBeLessThan(400)
  })
  it('Parken geht im ganzen System', () => {
    expect(parseParkId(parkId({ x: 1900, y: 0 }))).toEqual({ x: 1900, y: 0 })
    expect(parseParkId(parkId({ x: 1500, y: 1500 }))).not.toBeNull()
    expect(parseParkId(parkId({ x: 3000, y: 0 }))).toBeNull()
  })
  it('Außengürtel: nur Kolosse, deren Bahn hindurchführt, dürfen dort einen Außenposten bauen; innen bleibt alles offen', () => {
    const [b0, , , b3, b4] = sys.belts
    const innerC = makePlayerColossus(0, 'i', 'i', 'i'), outerC = { ...makePlayerColossus(121, 'o', 'o', 'o'), baseRadius: 1400, wobble: 100 }
    for (const b of sys.belts.slice(0, 3)) expect(beltReachBlock(innerC, b)).toBeNull()
    expect(beltReachBlock(innerC, b3)).not.toBeNull()
    expect(beltReachBlock(outerC, b3)).toBeNull()
    expect(beltOnOrbit(outerC, b4)).toBe(false); expect(beltReachBlock(outerC, b4)).not.toBeNull()
    expect(outpostBuildBlock([], 'b3', 6, sys.belts)).toBeNull()   // die gemeinsame Prüfung kennt die neuen Gürtel
    const p = outpostPos('uid', 'b4', sys.belts)!
    expect(Math.hypot(p.x, p.y)).toBeCloseTo((b4.inner + b4.outer) / 2, 6)
    expect(b0.inner).toBe(300)
  })
  it('Zonen', () => {
    expect(zoneOfRadius(999)).toBe('inner'); expect(zoneOfRadius(1000)).toBe('outer')
  })
})
