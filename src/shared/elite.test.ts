import { describe, it, expect } from 'vitest'
import { eliteToday, ELITE, ELITE_PER_DAY } from './elite'
import { WILD_IDS } from './wild'
describe('Elite-Wale', () => {
  it('jeden Tag genau so viele, für alle gleich', () => {
    const a = eliteToday('2026-12-19', WILD_IDS), b = eliteToday('2026-12-19', [...WILD_IDS].reverse())
    expect(a.size).toBe(ELITE_PER_DAY); expect([...a.keys()].sort()).toEqual([...b.keys()].sort())
    for (const [id, r] of a) expect(b.get(id)?.id).toBe(r.id)
  })
  it('wechselt von Tag zu Tag', () => {
    const days = ['2026-12-19', '2026-12-20', '2026-12-21', '2026-12-22'].map((d) => [...eliteToday(d, WILD_IDS).keys()].join())
    expect(new Set(days).size).toBeGreaterThan(1)
  })
  it('Regeln machen den Wal stärker und die Beute größer', () => {
    for (const r of Object.values(ELITE)) { expect(r.hull * r.attack * r.shield).toBeGreaterThan(1.5); expect(r.loot).toBeGreaterThanOrEqual(2.5) }
  })
  it('es gibt genug wilde Wale', () => { expect(WILD_IDS.length).toBeGreaterThan(ELITE_PER_DAY * 2) })
})
