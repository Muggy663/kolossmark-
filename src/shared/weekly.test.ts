import { describe, it, expect } from 'vitest'
import { weeklyDef, weeklyArmy, weeklyPoints, weeklyTriesLeft, weeklyTop, weeklyPrize, weeklyColossus, WEEKLY, WEEKLY_TRIES } from './weekly'
import { weekId } from './sternenruf'
import { armyValue } from './boss'
import { simulate } from './combat'

const MON = Date.UTC(2026, 11, 14, 12)   // Montag
const WEEK = 7 * 86_400_000

describe('Wochenwal', () => {
  it('wechselt jede Woche den Wal und bleibt innerhalb der Woche gleich', () => {
    expect(weeklyDef(MON).key).toBe(weeklyDef(MON + 5 * 86_400_000).key)
    const keys = new Set([0, 1, 2, 3].map((i) => weeklyDef(MON + i * WEEK).key))
    expect(keys.size).toBe(WEEKLY.length)
    expect(weeklyColossus(MON).name).toBe(weeklyDef(MON).name)
  })
  it('Abwehr wächst mit dem Kolossherz', () => {
    expect(armyValue(weeklyArmy(MON, 10))).toBeGreaterThan(armyValue(weeklyArmy(MON, 3)) * 5)
  })
  it('Punkte = zerstörter Anteil in Prozent', () => {
    expect(weeklyPoints({ stachel: 10 }, { stachel: 10 })).toBe(0)
    expect(weeklyPoints({ stachel: 10 }, { stachel: 5 })).toBe(50)
    expect(weeklyPoints({ stachel: 10 }, {})).toBe(100)
    // Glatter Sieg: bis zu 50 Zusatzpunkte, je nach verbliebenen eigenen Schiffen
    expect(weeklyPoints({ stachel: 10 }, {}, { jaeger: 10 }, { jaeger: 10 })).toBe(150)
    expect(weeklyPoints({ stachel: 10 }, {}, { jaeger: 10 }, { jaeger: 5 })).toBe(125)
    expect(weeklyPoints({ stachel: 10 }, { stachel: 5 }, { jaeger: 10 }, { jaeger: 10 })).toBe(50)
  })
  it('drei Kämpfe pro Tag, neuer Tag oder neue Woche setzt zurück', () => {
    const w = weekId(MON)
    expect(weeklyTriesLeft(null, w, 'd1')).toBe(WEEKLY_TRIES)
    expect(weeklyTriesLeft({ week: w, day: 'd1', tries: 2, best: 0, total: 0 }, w, 'd1')).toBe(1)
    expect(weeklyTriesLeft({ week: w, day: 'd1', tries: 3, best: 0, total: 0 }, w, 'd2')).toBe(WEEKLY_TRIES)
    expect(weeklyTriesLeft({ week: 'w1', day: 'd1', tries: 3, best: 0, total: 0 }, w, 'd1')).toBe(WEEKLY_TRIES)
  })
  it('Rangliste und Preise', () => {
    const top = weeklyTop({ key: 'panzer', points: { a: 50, b: 300, c: 120 }, names: { a: 'A', b: 'B', c: 'C' } })
    expect(top.map((x) => x.name)).toEqual(['B', 'C', 'A'])
    expect(weeklyPrize(0, 300)).toBe(30)
    expect(weeklyPrize(5, 150)).toBe(5)
    expect(weeklyPrize(5, 50)).toBe(0)
    expect(weeklyPrize(0, 0)).toBe(0)
  })
  it('ein mittlerer Kampf mit Herz-passender Flotte zerstört einen Teil der Abwehr', () => {
    const b = simulate({ jaeger: 60, lanze: 15 }, weeklyArmy(MON, 4), 1, weeklyDef(MON).mods)
    const p = weeklyPoints(b.defenderStart, b.defenderEnd)
    expect(p).toBeGreaterThan(0)
  })
})
