import { describe, expect, it } from 'vitest'
import {
  BAY_MAX_HERZ, IRIA_STEPS, RETURN_MIN_MS, bayEligible, bayExpired, changelogSince, dayTwoDue, dayTwoParagraphs, herdLogSince, levelDiff,
  newReturnMark, overnightProduction, pickBay, pickMentors, returnPackFor, localDayNo,
} from './p3onboard'

const D = 86_400_000
describe('Iria-Einweisung', () => {
  it('hat zu jedem der 5 Schritte 1–2 kurze Sätze', () => {
    expect(IRIA_STEPS).toHaveLength(5)
    for (const s of IRIA_STEPS) expect(s.split(/[.!?]\s/).length).toBeLessThanOrEqual(2)
  })
})
describe('Tag-2-Brief', () => {
  const join = Date.UTC(2026, 11, 20, 22, 0)
  it('kommt am nächsten Kalendertag, auch nach wenigen Stunden', () => {
    expect(dayTwoDue(join, Date.UTC(2026, 11, 20, 23, 0), false, 0)).toBe(false)
    expect(dayTwoDue(join, Date.UTC(2026, 11, 21, 6, 0), false, 0)).toBe(true)
  })
  it('nur einmal und nicht nach Tag 3', () => {
    expect(dayTwoDue(join, join + D, true, 0)).toBe(false)
    expect(dayTwoDue(join, join + 5 * D, false, 0)).toBe(false)
    expect(dayTwoDue(undefined, join + D, false, 0)).toBe(false)
  })
  it('rechnet Kalendertage in Ortszeit', () => {
    expect(localDayNo(Date.UTC(2026, 0, 1, 23, 30), -60)).toBe(localDayNo(Date.UTC(2026, 0, 2, 0, 0), 0))
  })
  it('zählt gewachsene Gebäude', () => {
    expect(levelDiff({ erzbohrer: 1, lager: 1 }, { erzbohrer: 3, lager: 1, werft: 1 })).toEqual({ levels: 3, buildings: ['erzbohrer', 'werft'] })
    expect(levelDiff(null, { erzbohrer: 3 }).levels).toBe(0)
  })
  it('schätzt Produktion gedeckelt und schreibt Zahlen in den Text', () => {
    const b = { erzbohrer: 2, lager: 1, nervenzentrum: 1 }
    const a = overnightProduction(b, 10 * 3_600_000)
    expect(a.erz).toBeGreaterThan(0)
    expect(overnightProduction(b, 1e12).erz).toBeLessThan(1e9)
    const p = dayTwoParagraphs({ hours: 10, produced: a, levels: 2, raidsWon: 0, raidsLost: 0, defWon: 1, defLost: 0, scoutedBy: 0 }, String)
    expect(p.join(' ')).toContain('10 Stunden')
    expect(p.join(' ')).toContain('1 abgewehrt')
  })
})
describe('Rückkehrer', () => {
  it('Marke erst ab 7 Tagen Pause, je Pause genau eine', () => {
    const now = 100 * D
    expect(newReturnMark(now - 6 * D, now)).toBeNull()
    expect(newReturnMark(now - RETURN_MIN_MS, now)).toEqual({ since: now - RETURN_MIN_MS, claimed: false })
    expect(newReturnMark(undefined, now)).toBeNull()
  })
  it('Paket ist klein und gedeckelt', () => {
    const p = returnPackFor({ erzbohrer: 5, lager: 1, nervenzentrum: 3 })
    expect(p.chronit).toBe(10)
    expect(p.res.erz).toBeGreaterThanOrEqual(0)
  })
  it('Changelog seit letztem Besuch', () => {
    const log = [{ version: '2', date: '2026-12-29', items: ['a', 'b'] }, { version: '1', date: '2026-12-01', items: ['c'] }]
    expect(changelogSince(log, Date.UTC(2026, 11, 10)).map((x) => x.text)).toEqual(['a', 'b'])
    expect(changelogSince(log, Date.UTC(2026, 11, 10), 1)).toHaveLength(1)
  })
  it('Herdengeschehen seit letztem Besuch', () => {
    expect(herdLogSince([{ at: 5, text: 'x' }, { at: 20, text: 'y' }], 10).map((l) => l.text)).toEqual(['y'])
    expect(herdLogSince(undefined, 0)).toEqual([])
  })
})
describe('Mentor-Vorschläge', () => {
  const c = (uid: string, free = 3) => ({ uid, name: uid, herz: 6, free })
  it('schließt mich, Schützlinge und volle Mentoren aus', () => {
    const r = pickMentors([c('me'), c('own'), c('full', 0), c('ok1'), c('ok2')], 'me', ['own'], 3, () => 0)
    expect(r.map((x) => x.uid).sort()).toEqual(['ok1', 'ok2'])
  })
  it('liefert höchstens n', () => { expect(pickMentors([c('a'), c('b'), c('c'), c('d')], 'x', [], 3)).toHaveLength(3) })
})
describe('Neulingsbucht', () => {
  const now = 20 * D
  it('Zulassung', () => {
    expect(bayEligible({ herz: 2, joinedAt: now - D }, now)).toBeNull()
    expect(bayEligible({ herz: BAY_MAX_HERZ + 1, joinedAt: now - D }, now)).toMatch(/Kolossherz/)
    expect(bayEligible({ herz: 2, joinedAt: now - D, herdId: 'x' }, now)).toMatch(/bereits/)
    expect(bayEligible({ herz: 2, joinedAt: now - D, used: true }, now)).toMatch(/einmal/)
    expect(bayEligible({ herz: 2, joinedAt: now - 30 * D }, now)).toMatch(/ersten/)
  })
  it('Ablauf und Wahl der Bucht', () => {
    expect(bayExpired(now - 1, now)).toBe(true)
    expect(bayExpired(now + 1, now)).toBe(false)
    expect(pickBay([20, 20, null, null], 20)).toBe(3)
    expect(pickBay([20, 20], 20)).toBe(-1)
    expect(pickBay([5], 20)).toBe(1)
  })
})
