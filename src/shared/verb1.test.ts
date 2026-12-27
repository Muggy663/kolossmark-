import { describe, it, expect } from 'vitest'
import { rallyCounts, RALLY_GOAL_MIN_SHIPS } from './rally'
import { bossTierOf, herdBossTier, HERD_BOSS_IDS, bossKey, BOSSES } from './boss'
import { herdScore } from './ranking'
import { shouldRemindLate, COMEBACK_LATE_FROM, COMEBACK_LATE_UNTIL } from './comeback'
import { welcomeGift, WELCOME_MAX_DAYS } from './welcome'
import { SEASON_POOL, seasonSnapOf } from './season'
import { goalAdd, goalDone, GOAL_POINTS, GOAL_RES_DAYS } from './herds'
const DAY = 86_400_000
const now = 1_800_000_000_000

describe('Sammelangriff: Mindestgröße für Ziele', () => {
  it('ein Schiff zählt nicht, ab der Grenze schon', () => {
    expect(rallyCounts({ jaeger: 1 })).toBe(false)
    expect(rallyCounts({ jaeger: RALLY_GOAL_MIN_SHIPS - 1 })).toBe(false)
    expect(rallyCounts({ jaeger: 4, lanze: RALLY_GOAL_MIN_SHIPS - 4 })).toBe(true)
    expect(rallyCounts(null)).toBe(false)
  })
  it('Wochenziel der Herde bleibt mit Mindestbeitrag erreichbar', () => {
    let g = goalAdd(null, 'w1', 'a', 0)
    for (const u of ['a', 'b']) for (let i = 0; i < 4; i++) g = goalAdd(g, 'w1', u, GOAL_POINTS.rally)
    expect(g.pts).toBe(64)
    expect(goalDone(g, 'w1', 2)).toBe(true)
    expect(GOAL_RES_DAYS).toBeGreaterThan(0)
  })
})

describe('Herdenwertung nach Uralten-Stufen', () => {
  it('Stufen zählen: erlegt = Stufe + 1', () => {
    expect(bossTierOf(null)).toBe(0)
    expect(bossTierOf({ generation: 0, killedAt: null })).toBe(0)
    expect(bossTierOf({ generation: 0, killedAt: 5 })).toBe(1)
    expect(bossTierOf({ generation: 4, killedAt: null })).toBe(4)
    expect(herdBossTier([{ generation: 2, killedAt: 1 }, { generation: 1, killedAt: null }, undefined])).toBe(4)
  })
  it('nur Herden-Uralte haben eine Leiter je Herde', () => {
    expect(HERD_BOSS_IDS).not.toContain('brutmutter')
    for (const id of HERD_BOSS_IDS) { expect(BOSSES[id].herdOnly).toBe(true); expect(bossKey(id, 'h1', 'u1')).toBe('h-h1') }
  })
  it('Wertung nimmt das Größere aus Erlegungen und Stufen', () => {
    expect(herdScore(500, 0, 3)).toBe(800)
    expect(herdScore(500, 5, 3)).toBe(1000)
    expect(herdScore(500, 0, 0)).toBe(500)
  })
})

describe('Späte Rückkehr-Erinnerung', () => {
  const p = (idle: number, extra = {}) => ({ sessionAt: now - idle, tokens: 1, ...extra })
  it('nur zwischen 5 und 6 Tagen und einmal je Abwesenheit', () => {
    expect(shouldRemindLate(p(COMEBACK_LATE_FROM - 1), now)).toBe(false)
    expect(shouldRemindLate(p(COMEBACK_LATE_FROM + 1), now)).toBe(true)
    expect(shouldRemindLate(p(COMEBACK_LATE_UNTIL), now)).toBe(false)
    expect(shouldRemindLate(p(COMEBACK_LATE_FROM + 5, { remindedLateAt: now - 1000 }), now)).toBe(false)
    expect(shouldRemindLate(p(COMEBACK_LATE_FROM + 5, { remindedLateAt: now - 100 * DAY }), now)).toBe(true)
  })
  it('nicht ohne Erlaubnis, im Winterschlaf oder Tarnnebel', () => {
    expect(shouldRemindLate(p(COMEBACK_LATE_FROM + 5, { tokens: 0 }), now)).toBe(false)
    expect(shouldRemindLate(p(COMEBACK_LATE_FROM + 5, { dormant: 'sleep' }), now)).toBe(false)
    expect(shouldRemindLate(p(COMEBACK_LATE_FROM + 5, { cloaked: true }), now)).toBe(false)
  })
})

describe('Willkommensgeschenk nach langer Pause', () => {
  it('wächst bis 14 Tage, danach gedeckelt', () => {
    expect(WELCOME_MAX_DAYS).toBe(14)
    const a = welcomeGift(10 * DAY, 5)!, b = welcomeGift(14 * DAY, 5)!
    expect(b.erz).toBeGreaterThan(a.erz)
    expect(b.chronit).toBe(56)
    expect(welcomeGift(90 * DAY, 5)!.erz).toBe(b.erz)
  })
})

describe('Saisonziele zu neuen Funktionen', () => {
  const stats = SEASON_POOL.flatMap((d) => d.goals.map((x) => x.stat))
  it('Sammelangriffe, Relikt-Stufen und Herdenhilfe sind Ziele', () => {
    for (const s of ['rallies', 'relicUps', 'helps']) expect(stats).toContain(s)
  })
  it('Startstand enthält die neuen Zähler', () => {
    const snap = seasonSnapOf('s2027-01', { rallies: 3, relicUps: 1, helps: 40 } as never)
    expect(snap.stats.rallies).toBe(3)
    expect(snap.stats.relicUps).toBe(1)
    expect(snap.stats.helps).toBe(40)
  })
  it('jede Monatsliste hat eindeutige Ziel-IDs', () => {
    for (const d of SEASON_POOL) expect(new Set(d.goals.map((x) => x.id)).size).toBe(d.goals.length)
  })
})
