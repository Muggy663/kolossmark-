import { describe, it, expect } from 'vitest'
import {
  helpCut, HELP_CAP_MS, HELP_MIN_MS, goalAdd, goalOf, goalTarget, goalDone, donatePoints, GOAL_MEMBER_CAP, GOAL_POINTS, GOAL_PER_MEMBER,
} from './herds'
import { RALLY_HOURS, RALLY_BOSSES, rallyShipCount, rallyDue, type Rally } from './rally'
import { BOSSES } from './boss'

describe('Herdenhilfe', () => {
  it('kürzt 4 % der Gesamtdauer, mindestens 30 s, höchstens 5 min', () => {
    expect(helpCut(3_600_000, 3_000_000)).toBe(144_000)
    expect(helpCut(60_000, 50_000)).toBe(HELP_MIN_MS)
    expect(helpCut(48 * 3_600_000, 40 * 3_600_000)).toBe(HELP_CAP_MS)
  })
  it('lässt immer mindestens 10 s Restzeit', () => {
    expect(helpCut(3_600_000, 20_000)).toBe(10_000)
    expect(helpCut(3_600_000, 10_000)).toBe(0)
    expect(helpCut(3_600_000, 0)).toBe(0)
  })
})

describe('Herdenziel der Woche', () => {
  it('Zielwert wächst mit der Herdengröße, zählt aber nur 2 bis 8 Mitglieder', () => {
    expect(goalTarget(1)).toBe(2 * GOAL_PER_MEMBER)
    expect(goalTarget(4)).toBe(4 * GOAL_PER_MEMBER)
    expect(goalTarget(20)).toBe(8 * GOAL_PER_MEMBER)
  })
  it('Spendenpunkte: 1 je 2.000 Rohstoffe, höchstens 5', () => {
    expect(donatePoints(1999)).toBe(0)
    expect(donatePoints(4000)).toBe(2)
    expect(donatePoints(9_000_000)).toBe(GOAL_POINTS.donateMax)
  })
  it('Punkte je Mitglied sind gedeckelt, Summe stimmt', () => {
    let g = goalOf(null, 'w1')
    g = goalAdd(g, 'w1', 'a', 30)
    g = goalAdd(g, 'w1', 'a', 30)
    expect(g.by.a).toBe(GOAL_MEMBER_CAP)
    g = goalAdd(g, 'w1', 'b', 5)
    expect(g.pts).toBe(GOAL_MEMBER_CAP + 5)
  })
  it('eine neue Woche beginnt bei null', () => {
    const g = goalAdd(null, 'w1', 'a', 10)
    expect(goalOf(g, 'w2')).toEqual({ week: 'w2', pts: 0, by: {} })
    expect(goalAdd(g, 'w2', 'a', 3).pts).toBe(3)
  })
  it('Ziel erreicht erst bei vollem Zielwert der aktuellen Woche', () => {
    const g = { week: 'w1', pts: 50, by: { a: 25, b: 25 } }
    expect(goalDone(g, 'w1', 2)).toBe(true)
    expect(goalDone(g, 'w1', 3)).toBe(false)
    expect(goalDone(g, 'w2', 2)).toBe(false)
    expect(goalDone(null, 'w1', 2)).toBe(false)
  })
  it('Ziel ist mit 2 Mitgliedern erreichbar (je höchstens 40 Punkte)', () => {
    expect(2 * GOAL_MEMBER_CAP).toBeGreaterThanOrEqual(goalTarget(2))
  })
})

describe('Sammelangriff', () => {
  it('Sammeldauern liegen zwischen 30 min und 8 h', () => {
    expect(Math.min(...RALLY_HOURS)).toBe(0.5)
    expect(Math.max(...RALLY_HOURS)).toBe(8)
  })
  it('Uralte für den Sammelangriff haben je Herde eine Leiter (herdOnly)', () => {
    for (const b of RALLY_BOSSES) expect(BOSSES[b].herdOnly).toBe(true)
  })
  it('zählt Schiffe und erkennt abgelaufene Fenster', () => {
    const r = { status: 'open', closesAt: 1000, contrib: { a: { ships: { jaeger: 3, lanze: 2 } }, b: { ships: { lanze: 5 } } } } as unknown as Rally
    expect(rallyShipCount(r)).toBe(10)
    expect(rallyDue(r, 999)).toBe(false)
    expect(rallyDue(r, 1000)).toBe(true)
    expect(rallyDue({ ...r, status: 'launched' }, 2000)).toBe(false)
  })
})
