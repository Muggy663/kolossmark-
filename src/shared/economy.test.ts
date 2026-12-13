import { describe, it, expect } from 'vitest'
import {
  newPlayerState, resolve, startBuild, cost, buildTime, capacity, baseProduction, produce, beltAt,
  BELT_BONUS, BUILDING_KEYS, NEWBIE_BOOST,
} from './economy'
import { generateSystem, makePlayerColossus, colossusPos, intercept, dist, HOUR, WORLD_SEED } from './world'

const { belts } = generateSystem(WORLD_SEED)
const T0 = Date.UTC(2025, 0, 1)
const col = makePlayerColossus(0, 'u1', 'Testkoloss', 'Tester')

describe('Welt', () => {
  it('ist deterministisch', () => {
    expect(generateSystem(WORLD_SEED)).toEqual(generateSystem(WORLD_SEED))
    expect(makePlayerColossus(3, 'a', 'x', 'y')).toEqual(makePlayerColossus(3, 'a', 'x', 'y'))
  })

  it('Kolosse bewegen sich stetig', () => {
    const a = colossusPos(col, T0)
    const b = colossusPos(col, T0 + 60_000)
    expect(dist(a, b)).toBeGreaterThan(0)
    expect(dist(a, b)).toBeLessThan(5)
  })

  it('Abfangpunkt wird tatsächlich erreicht', () => {
    const target = generateSystem(WORLD_SEED).colossi[3]
    const from = colossusPos(col, T0)
    const hit = intercept(from, T0, 220, target)
    expect(hit).not.toBeNull()
    const travel = (220 * (hit!.time - T0)) / HOUR
    expect(Math.abs(travel - dist(from, colossusPos(target, hit!.time)))).toBeLessThan(0.5)
  })
})

describe('Wirtschaft', () => {
  it('Kosten steigen mit der Stufe', () => {
    for (const b of BUILDING_KEYS) {
      const c1 = cost(b, 2), c2 = cost(b, 3)
      expect(c2.erz + c2.kristall + c2.plasma).toBeGreaterThan(c1.erz + c1.kristall + c1.plasma)
    }
  })

  it('Bauzeit ist mindestens 10 s und sinkt mit Nervenzentrum', () => {
    expect(buildTime('erzbohrer', 1, 0)).toBeGreaterThanOrEqual(10_000)
    expect(buildTime('lager', 5, 5)).toBeLessThan(buildTime('lager', 5, 0))
  })

  it('produziert Rohstoffe über Zeit', () => {
    const s = newPlayerState(T0)
    const r = resolve(s, col, belts, T0 + HOUR)
    expect(r.res.erz).toBeGreaterThan(s.res.erz)
    expect(r.lastUpdate).toBe(T0 + HOUR)
  })

  it('Produktion ohne Gürtel entspricht Grundproduktion', () => {
    const s = { ...newPlayerState(T0), boostUntil: 0 }
    const base = baseProduction(s.buildings)
    // Zeitpunkt suchen, an dem der Koloss eine Stunde lang außerhalb jedes Gürtels ist
    let t = T0
    for (; t < T0 + 200 * HOUR; t += HOUR) {
      let free = true
      for (let x = t; x < t + HOUR; x += 5 * 60_000) if (beltAt(col, belts, x)) { free = false; break }
      if (free) break
    }
    const g = produce(s, col, belts, t, t + HOUR)
    expect(g.erz).toBeCloseTo(base.erz, 5)
  })

  it('Gürtelbonus wirkt', () => {
    const s = { ...newPlayerState(T0), boostUntil: 0 }
    const base = baseProduction(s.buildings)
    let t = T0
    while (!beltAt(col, belts, t) && t < T0 + 500 * HOUR) t += 5 * 60_000
    const b = beltAt(col, belts, t)
    expect(b).not.toBeNull()
    const g = produce(s, col, belts, t, t + 5 * 60_000)
    expect(g[b!.resource]).toBeCloseTo((base[b!.resource] * BELT_BONUS) / 12, 5)
  })

  it('Lager begrenzt Rohstoffe', () => {
    const s = newPlayerState(T0)
    const r = resolve(s, col, belts, T0 + 1000 * HOUR)
    expect(r.res.erz).toBeLessThanOrEqual(capacity(0))
  })

  it('Bauen zieht Kosten ab, blockiert Warteschlange und schließt ab', () => {
    const s = newPlayerState(T0)
    const r = startBuild(s, 'erzbohrer', T0)
    expect(typeof r).toBe('object')
    if (typeof r !== 'object') return
    const c = cost('erzbohrer', 2)
    expect(r.res.erz).toBe(s.res.erz - c.erz)
    expect(startBuild(r, 'kristallsieb', T0)).toBe('busy')
    const done = resolve(r, col, belts, r.queue!.finishAt + 1)
    expect(done.buildings.erzbohrer).toBe(2)
    expect(done.queue).toBeNull()
  })

  it('zu wenig Rohstoffe wird abgelehnt', () => {
    const s = newPlayerState(T0)
    s.res = { erz: 0, kristall: 0, plasma: 0 }
    expect(startBuild(s, 'lager', T0)).toBe('resources')
  })

  it('funktioniert mit Vue-reaktiven Objekten', async () => {
    const { reactive } = await import('vue')
    const s = reactive(newPlayerState(T0))
    expect(() => resolve(s, reactive(col), belts, T0 + HOUR)).not.toThrow()
    expect(typeof startBuild(s, 'erzbohrer', T0)).toBe('object')
  })

  it('resolve verändert den Eingabezustand nicht', () => {
    const s = newPlayerState(T0)
    const copy = structuredClone(s)
    resolve(s, col, belts, T0 + 5 * HOUR)
    expect(s).toEqual(copy)
  })
})

describe('Aufholhilfe', () => {
  it('neue Kolosse produzieren in der ersten Woche mehr', () => {
    const s = newPlayerState(T0)
    const c = makePlayerColossus(0, 'x', 'X', 'X')
    const withBoost = produce(s, c, belts, T0, T0 + HOUR)
    const without = produce({ ...s, boostUntil: 0 }, c, belts, T0, T0 + HOUR)
    expect(withBoost.erz / without.erz).toBeCloseTo(NEWBIE_BOOST, 2)
  })
})
