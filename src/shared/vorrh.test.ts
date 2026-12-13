import { describe, expect, it } from 'vitest'
import { VORRH_COLOSSI, GATE_SERAPH, GATE_VORRH, JUMP_MS, isVorrhId, planGateFlight, planGateReturn, vorrhFleetPos } from './vorrh'
import { fleetPos, wildDefense, wildResources, planFlight } from './missions'
import { armyValue, BOSSES, SERAPH_BOSS_COLOSSI } from './boss'
import { generateSystem, WORLD_SEED, colossusPos, dist, HOUR } from './world'

const sys = generateSystem(WORLD_SEED)
const home = sys.colossi[0]
const T0 = Date.UTC(2026, 11, 14, 12)

describe('Vorrh-12', () => {
  it('eigene IDs und stärkere, reichere Kolosse', () => {
    expect(VORRH_COLOSSI.length).toBeGreaterThan(6)
    for (const c of VORRH_COLOSSI) expect(isVorrhId(c.id)).toBe(true)
    for (const c of sys.colossi) expect(isVorrhId(c.id)).toBe(false)
    const avg = (l: typeof VORRH_COLOSSI) => l.reduce((a, c) => a + armyValue(wildDefense(c)), 0) / l.length
    expect(avg(VORRH_COLOSSI)).toBeGreaterThan(avg(sys.colossi) * 3)
    expect(wildResources(VORRH_COLOSSI[0], 0, 100 * HOUR).erz).toBeGreaterThan(wildResources(sys.colossi[0], 0, 100 * HOUR).erz)
  })
  it('Flug durchs Tor: erst zum Tor, Sprung, dann Abfangkurs', () => {
    const p = planGateFlight(home, VORRH_COLOSSI[0], { jaeger: 10 }, T0)!
    expect(p).not.toBeNull()
    expect(p.gateAt - T0).toBeCloseTo((dist(colossusPos(home, T0), GATE_SERAPH) / p.speed) * HOUR, -3)
    expect(p.exitAt - p.gateAt).toBe(JUMP_MS)
    expect(p.arriveAt).toBeGreaterThan(p.exitAt)
    expect(dist(p.point, colossusPos(VORRH_COLOSSI[0], p.arriveAt))).toBeLessThan(1)
    // ohne Tor wäre das Ziel in fremden Koordinaten – direkte Planung ergibt etwas anderes
    expect(planFlight(home, VORRH_COLOSSI[0], { jaeger: 10 }, T0)?.arriveAt).not.toBe(p.arriveAt)
  })
  it('Torhüter lebt in Vorrh-12 und ist der stärkste Uralte', () => {
    const h = BOSSES['v-hueter']
    expect(isVorrhId(h.id)).toBe(true)
    expect(SERAPH_BOSS_COLOSSI.some((c) => c.id === h.id)).toBe(false)
    expect(planGateFlight(home, h.colossus, { lanze: 10 }, T0)).not.toBeNull()
    expect(armyValue(h.army)).toBeGreaterThan(armyValue(BOSSES.sternfresser.army))
  })
  it('Rückflug durchs Tor zum eigenen Koloss', () => {
    const r = planGateReturn(GATE_VORRH, home, 300, T0)
    expect(r.returnGateAt).toBe(T0 + JUMP_MS)
    expect(r.returnAt).toBeGreaterThan(r.returnGateAt)
  })
  it('Anzeige: in Seraph-7 nur bis zum Tor, in Vorrh-12 ab dem Austritt', () => {
    const p = planGateFlight(home, VORRH_COLOSSI[1], { jaeger: 10 }, T0)!
    const f = { launchAt: T0, arriveAt: p.arriveAt, returnAt: null, point: p.point, status: 'outbound', system: 'vorrh', gateAt: p.gateAt, exitAt: p.exitAt }
    expect(fleetPos(f, home, T0 + 1000).hidden).toBeFalsy()
    expect(fleetPos(f, home, p.gateAt + 1000).hidden).toBe(true)
    expect(vorrhFleetPos(f, p.gateAt + 1000)).toBeNull()
    const v = vorrhFleetPos(f, p.exitAt)!
    expect(dist(v.pos, GATE_VORRH)).toBeLessThan(1)
  })
})
