import { describe, it, expect } from 'vitest'
import { summarize, viewerSide } from './battleSummary'

const battle = {
  attackerStart: { jaeger: 1233, frachter: 10 }, attackerEnd: { jaeger: 1111, frachter: 10 },
  defenderStart: { jaeger: 400, stachel: 20 }, defenderEnd: { jaeger: 100, stachel: 5 }, defenderRebuilt: { stachel: 10 },
}
const base = { battle, attackerName: 'Muggy', defenderName: 'Wal (Kraal)', repaired: { jaeger: 90 } }

describe('Verlustaufstellung', () => {
  it('Angreifer: 1233 vorher, 122 verloren, 1111 übrig', () => {
    const s = summarize(base, 'Muggy')
    const j = s.me.rows.find((r) => r.key === 'jaeger')!
    expect(s.iAttacked).toBe(true)
    expect(j).toMatchObject({ before: 1233, lost: 122, back: 0, left: 1111 })
    expect(s.me.lost).toBe(122); expect(s.me.before).toBe(1243); expect(s.me.left).toBe(1121)
  })
  it('Verteidiger: Heilnest repariert Schiffe, Türme werden wieder aufgebaut', () => {
    const s = summarize(base, 'Kraal')
    expect(s.iAttacked).toBe(false)
    expect(s.me.rows.find((r) => r.key === 'jaeger')).toMatchObject({ before: 400, lost: 210, back: 90, left: 190 })
    expect(s.me.rows.find((r) => r.key === 'stachel')).toMatchObject({ before: 20, lost: 5, back: 10, left: 15 })
  })
  it('Herdenangriff: eigener Anteil statt der ganzen Flotte', () => {
    const r = { ...base, attackerName: 'Anführer', joint: [{ name: 'Anführer', before: { jaeger: 800 }, after: { jaeger: 700 } }, { name: 'Muggy', before: { jaeger: 433 }, after: { jaeger: 411 } }] }
    expect(summarize(r, 'Muggy').me.rows[0]).toMatchObject({ before: 433, lost: 22, left: 411 })
  })
  it('Unbekannter Betrachter sieht den Angreifer als „eigene“ Seite ohne Markierung', () => {
    const s = summarize(base, '')
    expect(viewerSide(base, '').known).toBe(false)
    expect(s.me.mine).toBe(false); expect(s.me.attacker).toBe(true)
  })
  it('Verlust wird nie negativ', () => {
    const s = summarize({ ...base, battle: { ...battle, attackerEnd: { jaeger: 1300, frachter: 10 } } }, 'Muggy')
    expect(s.me.rows[0].lost).toBe(0)
  })
})
