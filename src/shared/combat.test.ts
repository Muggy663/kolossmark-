import { describe, it, expect } from 'vitest'
import { simulate, plunder, hashSeed, MAX_ROUNDS, RETREAT_AT } from './combat'
import { newPlayerState, orderUnits, resolve, cloneState } from './economy'
import { unitTime, fleetSpeed, fleetCargo, UNITS, FLIGHT_MULT } from './units'
import { wildDefense, wildResources, planFlight, planReturn } from './missions'
import { wildLevel } from './colonies'
import { generateSystem, makePlayerColossus, colossusPos, dist, HOUR, WORLD_SEED } from './world'

const T0 = Date.UTC(2025, 0, 1)
const { belts, colossi: wilds } = generateSystem(WORLD_SEED)
const home = makePlayerColossus(0, 'u1', 'Heim', 'Tester')

describe('Kampf', () => {
  it('ist deterministisch', () => {
    const a = simulate({ jaeger: 50 }, { stachel: 30 }, 42)
    const b = simulate({ jaeger: 50 }, { stachel: 30 }, 42)
    expect(a).toEqual(b)
  })

  it('Übermacht gewinnt, Unterzahl verliert', () => {
    expect(simulate({ lanze: 50 }, { stachel: 10 }, 1).winner).toBe('attacker')
    expect(simulate({ jaeger: 2 }, { plasmawerfer: 20 }, 1).winner).toBe('defender')
  })

  it('dauert höchstens 8 Runden, ohne Unentschieden', () => {
    const r = simulate({ frachter: 100 }, { membran: 100 }, 7)
    expect(r.rounds.length).toBeLessThanOrEqual(MAX_ROUNDS)
    expect(r.winner).toBe('defender')
    expect(r.points).toBe(true)
  })

  it('Angreifer mit 70 % Verlust dreht ab und verliert', () => {
    let retreats = 0
    for (let seed = 1; seed < 30; seed++) {
      const r = simulate({ jaeger: 60 }, { stachel: 60, plasmawerfer: 8 }, seed)
      if (!r.retreat) continue
      retreats++
      expect(r.winner).toBe('defender')
      expect(Object.values(r.attackerEnd).some((n) => (n ?? 0) > 0)).toBe(true)
      // Rückzug beendet den Kampf vor der letzten Runde oder genau dann
      expect(r.rounds.length).toBeLessThanOrEqual(MAX_ROUNDS)
    }
    expect(retreats).toBeGreaterThan(0)
    expect(RETREAT_AT).toBe(0.3)
  })

  it('zähe Kämpfe entscheidet die verbliebene Kampfkraft', () => {
    for (let seed = 1; seed < 40; seed++) {
      const r = simulate({ lanze: 30, jaeger: 200 }, { stachel: 60, membran: 20, plasmawerfer: 10 }, seed)
      expect(r.winner).not.toBe('draw')
    }
  })

  it('Verlorene Türme bauen sich zu etwa 70 % wieder auf, Schiffe nicht', () => {
    const r = simulate({ lanze: 200 }, { stachel: 200, jaeger: 50 }, 3)
    expect(r.defenderEnd.stachel ?? 0).toBe(0)
    expect(r.defenderRebuilt.stachel).toBeGreaterThan(110)
    expect(r.defenderRebuilt.stachel).toBeLessThan(170)
    expect(r.defenderRebuilt.jaeger).toBeUndefined()
  })

  it('Beute: max. 50 %, durch Laderaum begrenzt', () => {
    expect(plunder({ erz: 1000, kristall: 1000, plasma: 1000 }, 100000)).toEqual({ erz: 500, kristall: 500, plasma: 500 })
    const l = plunder({ erz: 10000, kristall: 100, plasma: 0 }, 3000)
    expect(l.erz + l.kristall + l.plasma).toBeLessThanOrEqual(3000)
    expect(l.kristall).toBe(50)
    expect(l.erz).toBeGreaterThan(2900)
  })

  it('hashSeed ist stabil', () => {
    expect(hashSeed('abc')).toBe(hashSeed('abc'))
    expect(hashSeed('abc')).not.toBe(hashSeed('abd'))
  })
})

describe('Zucht', () => {
  const rich = () => {
    const s = newPlayerState(T0)
    s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }
    s.buildings.werft = 1
    return s
  }

  it('braucht passende Werftstufe', () => {
    const s = rich()
    expect(orderUnits(s, 'lanze', 1, T0)).toBe('werft')
    s.buildings.werft = 0
    expect(orderUnits(s, 'jaeger', 1, T0)).toBe('werft')
  })

  it('prüft Anzahl und Rohstoffe', () => {
    expect(orderUnits(rich(), 'jaeger', 0, T0)).toBe('count')
    expect(orderUnits(rich(), 'jaeger', 1.5, T0)).toBe('count')
    expect(orderUnits(rich(), 'jaeger', 501, T0)).toBe('count')
    const poor = rich(); poor.res = { erz: 0, kristall: 0, plasma: 0 }
    expect(orderUnits(poor, 'jaeger', 1, T0)).toBe('resources')
  })

  it('liefert Einheiten nach und nach, Aufträge laufen nacheinander', () => {
    let s = rich()
    s = orderUnits(s, 'jaeger', 10, T0) as typeof s
    s = orderUnits(s, 'stachel', 4, T0) as typeof s
    const tj = unitTime('jaeger', 1, 4), ts = unitTime('stachel', 1, 4)
    const mid = resolve(s, home, belts, T0 + tj * 3 + 1)
    expect(mid.ships.jaeger).toBe(3)
    expect(mid.unitQueue[0].count).toBe(7)
    const end = resolve(s, home, belts, T0 + tj * 10 + ts * 4 + 1)
    expect(end.ships.jaeger).toBe(10)
    expect(end.defense.stachel).toBe(4)
    expect(end.unitQueue).toHaveLength(0)
  })

  it('max. 5 Aufträge', () => {
    let s = rich()
    for (let i = 0; i < 5; i++) s = orderUnits(s, 'jaeger', 1, T0) as typeof s
    expect(orderUnits(s, 'jaeger', 1, T0)).toBe('queue')
  })

  it('alte Spielstände ohne Einheitenfelder werden ergänzt', () => {
    const old = { res: { erz: 1, kristall: 1, plasma: 1 }, buildings: { erzbohrer: 2 }, queue: null, lastUpdate: T0 }
    const s = cloneState(old as never)
    expect(s.ships.jaeger).toBe(0)
    expect(s.buildings.werft).toBe(0)
    expect(s.buildings.erzbohrer).toBe(2)
    expect(s.unitQueue).toEqual([])
  })
})

describe('Missionen', () => {
  it('Flottentempo = langsamstes Schiff, Laderaum summiert', () => {
    expect(fleetSpeed({ jaeger: 5, lanze: 1 })).toBe(UNITS.lanze.speed! * FLIGHT_MULT)
    expect(fleetSpeed({})).toBe(0)
    expect(fleetCargo({ frachter: 2, jaeger: 1 })).toBe(3050)
  })

  it('Hin- und Rückflug treffen das bewegte Ziel', () => {
    const target = wilds[2]
    const plan = planFlight(home, target, { jaeger: 1 }, T0)!
    expect(plan).not.toBeNull()
    expect(dist(plan.point, colossusPos(target, plan.arriveAt))).toBeLessThan(1)
    const back = planReturn(plan.point, home, plan.speed, plan.arriveAt)
    expect(back).toBeGreaterThan(plan.arriveAt)
    const flown = (plan.speed * (back - plan.arriveAt)) / HOUR
    expect(Math.abs(flown - dist(plan.point, colossusPos(home, back)))).toBeLessThan(1)
  })

  it('wilde Kolosse: feste Verteidigung, nachwachsende Beute', () => {
    for (const w of wilds) expect(wildDefense(w)).toEqual(wildDefense(w))
    const w = wilds[0]
    const a = wildResources(w, T0, T0 + HOUR).erz
    const b = wildResources(w, T0, T0 + 2 * HOUR).erz
    expect(b).toBeGreaterThan(a)
    // Beute wächst mit der Stufe: Stufe 1 rund 3.500, Stufe 9 rund 118.000 Erz
    const top = [...wilds].sort((p, q) => q.size - p.size)[0], low = [...wilds].sort((p, q) => p.size - q.size)[0]
    expect(wildResources(low, 0, T0).erz).toBeLessThanOrEqual(5000)
    expect(wildResources(top, 0, T0).erz).toBeGreaterThan(wildResources(low, 0, T0).erz * 10)
    // Stufe 9 im Außenreich trägt +25 % (OUTER_LOOT): rund 148.000. Die Grenze war 130.000, als es nur das Innenreich gab.
    expect(wildResources(top, 0, T0).erz).toBeLessThanOrEqual(130000 * 1.25)
  })

  it('kleinster wilder Koloss ist mit ~20 Jägern besiegbar', () => {
    const weakest = [...wilds].sort((a, b) => a.size - b.size)[0]
    const r = simulate({ jaeger: 25 }, wildDefense(weakest), 1)
    expect(r.winner).toBe('attacker')
  })
})

describe('Wal-Stufen', () => {
  it('Stufe steigt mit der Größe, Verteidigung und Beute wachsen mit', () => {
    const list = [...wilds].sort((a, b) => a.size - b.size)
    let lastArmy = 0
    for (const c of list) {
      const lv = wildLevel(c)
      expect(lv).toBeGreaterThanOrEqual(1); expect(lv).toBeLessThanOrEqual(10)
      const val = (wildDefense(c).stachel ?? 0)
      expect(val).toBeGreaterThanOrEqual(4 * Math.pow(2, lv - 1))
      lastArmy = val
    }
    expect(lastArmy).toBeGreaterThan(wildDefense(list[0]).stachel ?? 0)
    expect(wildLevel(list[list.length - 1])).toBeGreaterThan(wildLevel(list[0]))
  })
  it('der stärkste Seraph-Wal braucht deutlich mehr als 25 Jäger', () => {
    const top = [...wilds].sort((a, b) => b.size - a.size)[0]
    expect(simulate({ jaeger: 25 }, wildDefense(top), 1).winner).toBe('defender')
  })
})
