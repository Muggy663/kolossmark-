import { describe, it, expect } from 'vitest'
import { generateSystem, makePlayerColossus, WORLD_SEED } from './world'
import { planFlight, planFirstRaid, isFirstRaid, isFastStartRaid, TUTORIAL_RAID_MAX_LEVEL, FIRST_RAID_MAX_MS } from './missions'

describe('Erster Raubzug', () => {
  const sys = generateSystem(WORLD_SEED)
  it('nur für Angriffe auf wilde Wale, solange noch keiner besiegt ist', () => {
    expect(isFirstRaid(0, true, 'attack')).toBe(true)
    expect(isFirstRaid(1, true, 'attack')).toBe(false)
    expect(isFirstRaid(0, false, 'attack')).toBe(false)
    expect(isFirstRaid(0, true, 'scout')).toBe(false)
  })
  it('während der Einweisung auch weitere Raubzüge, aber nur auf kleine Wale', () => {
    const base = { wildMax: 1, targetIsWild: true, mission: 'attack', tutorialDone: false, level: 2 }
    expect(isFastStartRaid(base)).toBe(true)
    expect(isFastStartRaid({ ...base, level: TUTORIAL_RAID_MAX_LEVEL + 1 })).toBe(false)
    expect(isFastStartRaid({ ...base, tutorialDone: true })).toBe(false)
    expect(isFastStartRaid({ ...base, wildMax: 0, tutorialDone: true, level: 5 })).toBe(true)
    expect(isFastStartRaid({ ...base, targetIsWild: false })).toBe(false)
  })
  it('kommt für neue Spieler an jeder Startposition in höchstens zwei Minuten an', () => {
    const now = Date.UTC(2026, 11, 25, 20)
    let slowest = 0
    for (let i = 0; i < 40; i++) {
      const me = makePlayerColossus(i, `p${i}`, 'Test', `p${i}`)
      for (const t of sys.colossi.slice(0, 6)) {
        const normal = planFlight(me, t, { jaeger: 8 }, now)
        const fast = planFirstRaid(me, t, { jaeger: 8 }, now)
        if (!normal) continue
        expect(fast).not.toBeNull()
        expect(fast!.arriveAt - now).toBeLessThanOrEqual(FIRST_RAID_MAX_MS + 1000)
        expect(fast!.arriveAt).toBeLessThanOrEqual(normal.arriveAt)
        slowest = Math.max(slowest, normal.arriveAt - now)
      }
    }
    // ohne die Regel dauert der Flug deutlich länger (Anlass der Änderung)
    expect(slowest).toBeGreaterThan(20 * 60_000)
  })
})
