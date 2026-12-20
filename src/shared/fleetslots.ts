// Flottenslots: Grundsätzlich fahren höchstens 5 Flotten gleichzeitig. Zusätzliche Slots kauft man mit Chronit, jeder gilt 24 Stunden.
// Spionageflüge (nur Späherdrohnen) belegen keinen Slot.
export const BASE_FLEETS = 5
export const FLEET_SLOT_COST = 20
export const FLEET_SLOT_HOURS = 24
/** Wie viele zusätzliche Slots gleichzeitig laufen dürfen. */
export const FLEET_SLOT_MAX = 5
const HOUR = 3_600_000
/** Noch laufende Zusatz-Slots (jeder Eintrag ist der Ablaufzeitpunkt). */
export const activeSlots = (list: number[] | null | undefined, now: number) => (list ?? []).filter((t) => t > now).sort((a, b) => a - b)
export const maxFleets = (list: number[] | null | undefined, now: number) => BASE_FLEETS + activeSlots(list, now).length
/** Belegt diese Flotte einen Flottenslot? Spionageflüge nicht. */
export const usesSlot = (f: { mission?: string }) => f.mission !== 'scout'
export type SlotError = 'max' | 'chronit'
/** Kauft einen Slot: bezahlt Chronit und hängt den Ablaufzeitpunkt an. Abgelaufene Einträge fallen weg. */
export function buyFleetSlot(list: number[] | null | undefined, chronit: number, now: number): { list: number[]; chronit: number } | SlotError {
  const live = activeSlots(list, now)
  if (live.length >= FLEET_SLOT_MAX) return 'max'
  if (chronit < FLEET_SLOT_COST) return 'chronit'
  return { list: [...live, now + FLEET_SLOT_HOURS * HOUR], chronit: chronit - FLEET_SLOT_COST }
}
