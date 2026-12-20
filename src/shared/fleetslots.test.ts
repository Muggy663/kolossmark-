import { describe, it, expect } from 'vitest'
import { maxFleets, buyFleetSlot, activeSlots, BASE_FLEETS, FLEET_SLOT_COST, FLEET_SLOT_MAX, FLEET_SLOT_HOURS } from './fleetslots'
const now = 1_800_000_000_000, H = 3_600_000
describe('Flottenslots', () => {
  it('ohne Zusatz-Slots gilt die Grundzahl', () => { expect(maxFleets(null, now)).toBe(BASE_FLEETS); expect(maxFleets([], now)).toBe(BASE_FLEETS) })
  it('jeder gekaufte Slot gilt 24 Stunden und kostet Chronit', () => {
    const r = buyFleetSlot([], 100, now)
    if (typeof r === 'string') throw new Error(r)
    expect(r.chronit).toBe(100 - FLEET_SLOT_COST); expect(r.list).toEqual([now + FLEET_SLOT_HOURS * H])
    expect(maxFleets(r.list, now)).toBe(BASE_FLEETS + 1); expect(maxFleets(r.list, now + 25 * H)).toBe(BASE_FLEETS)
  })
  it('Slots stapeln sich bis zum Höchstwert, abgelaufene zählen nicht mit', () => {
    let list: number[] = [], chronit = 1000
    for (let i = 0; i < FLEET_SLOT_MAX; i++) { const r = buyFleetSlot(list, chronit, now); if (typeof r === 'string') throw new Error(r); list = r.list; chronit = r.chronit }
    expect(buyFleetSlot(list, chronit, now)).toBe('max')
    expect(activeSlots([now - 1, now + H], now)).toEqual([now + H])
    const again = buyFleetSlot([now - 1, ...list], chronit, now)
    expect(again).toBe('max')
  })
  it('ohne genug Chronit geht der Kauf nicht', () => { expect(buyFleetSlot([], FLEET_SLOT_COST - 1, now)).toBe('chronit') })
})
