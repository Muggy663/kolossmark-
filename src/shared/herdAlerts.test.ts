import { describe, it, expect } from 'vitest'
import { alertSize, activeAlerts, attackerPos, interceptPlan, canInterceptInTime, canReinforceInTime, pickFastest, INTERCEPT_MARGIN_MS, REINFORCE_MARGIN_MS, type HerdAlert } from './herdAlerts'
import { emptyShips, fleetSpeed, SHIP_KEYS, UNITS } from './units'

const T0 = Date.UTC(2025, 0, 1)
const HOUR = 3_600_000
const alert = (o: Partial<HerdAlert> = {}): HerdAlert => ({
  fleetId: 'f1', victim: 'u2', victimName: 'Bea', kind: 'player', attackerName: 'Rex', size: 1,
  from: { x: 0, y: 0 }, point: { x: 100, y: 0 }, launchAt: T0, arriveAt: T0 + 2 * HOUR, interceptable: true, createdAt: T0, ...o,
})

describe('Herden-Alarm', () => {
  it('Größenklassen', () => {
    expect([0, 19, 20, 99, 100, 499, 500, 9000].map(alertSize)).toEqual([0, 0, 1, 1, 2, 2, 3, 3])
  })
  it('aktive Alarme nach Einschlag sortiert', () => {
    const list = [alert({ fleetId: 'b', arriveAt: T0 + 3 * HOUR }), alert({ fleetId: 'a', arriveAt: T0 + HOUR }), alert({ fleetId: 'old', arriveAt: T0 - 1 })]
    expect(activeAlerts(list, T0).map((a) => a.fleetId)).toEqual(['a', 'b'])
  })
  it('Flugbahn der Angreifer ist geradlinig', () => {
    const a = alert()
    expect(attackerPos(a, T0).x).toBeCloseTo(0)
    expect(attackerPos(a, T0 + HOUR).x).toBeCloseTo(50)
    expect(attackerPos(a, T0 + 5 * HOUR).x).toBeCloseTo(100)
  })
  it('Abfangen: Reserve von 20 s vor dem Einschlag', () => {
    const a = alert()
    expect(canInterceptInTime(a, a.arriveAt - INTERCEPT_MARGIN_MS)).toBe(true)
    expect(canInterceptInTime(a, a.arriveAt - INTERCEPT_MARGIN_MS + 1)).toBe(false)
    expect(canInterceptInTime(a, null)).toBe(false)
  })
  it('Verstärkung: Reserve von 10 s', () => {
    const a = alert()
    expect(canReinforceInTime(a, a.arriveAt - REINFORCE_MARGIN_MS)).toBe(true)
    expect(canReinforceInTime(a, a.arriveAt)).toBe(false)
  })
  it('Abfangplan trifft den Angreifer unterwegs; nicht abfangbare Flüge liefern null', () => {
    const a = alert()
    const p = interceptPlan(a, { x: 60, y: 40 }, T0, 100)
    expect(p).not.toBeNull()
    expect(p!.arriveAt).toBeLessThan(a.arriveAt)
    expect(interceptPlan(alert({ interceptable: false }), { x: 60, y: 40 }, T0, 100)).toBeNull()
  })
  it('Vorauswahl nimmt schnelle Kampfschiffe zuerst und lässt Späher und Frachter weg', () => {
    const avail = emptyShips()
    for (const k of SHIP_KEYS) avail[k] = 10
    const all = pickFastest(avail, () => true)
    expect(all.spaeher).toBe(0)
    for (const k of SHIP_KEYS) if ((UNITS[k].attack ?? 0) < 5) expect(all[k]).toBe(0)
    // Mindesttempo verlangt: nur Schiffe mit passendem Tempo bleiben
    const minSpeed = Math.max(...SHIP_KEYS.filter((k) => k !== 'spaeher' && (UNITS[k].attack ?? 0) >= 5).map((k) => UNITS[k].speed ?? 0)) * 2
    const fastOnly = pickFastest(avail, (s) => fleetSpeed(s) >= minSpeed)
    expect(fleetSpeed(fastOnly)).toBeGreaterThanOrEqual(minSpeed)
    expect(SHIP_KEYS.reduce((n, k) => n + fastOnly[k], 0)).toBeLessThan(SHIP_KEYS.reduce((n, k) => n + all[k], 0))
    // Auch die schnellste Art kommt zu spät: leere Auswahl
    expect(SHIP_KEYS.every((k) => pickFastest(avail, () => false)[k] === 0)).toBe(true)
  })
})
