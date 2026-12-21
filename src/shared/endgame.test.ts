import { describe, expect, it } from 'vitest'
import {
  seasonId, seasonEndAt, seasonStartAt, prevSeasonId, seasonDef, seasonSnapOf, seasonProgress, seasonClaimable, seasonTarget, seasonReward, seasonAllGold, seasonTop, seasonPrize,
  SEASON_POOL, SEASON_MIN_HERZ, SEASON_SCALE,
} from './season'
import { rollZeichen, zeichenMods, zeichenBetter, RARITY } from './walzeichen'
import { afterburnerCost, afterburnerAllowed, AFTERBURNER_MIN } from './afterburner'
import { catchUpFor, CATCHUP_EVERY_DAYS } from './welcome'
import { buildPruefungParty, allyMarkenShare } from './dungeon'
import { newPlayerState } from './economy'

const T = Date.UTC(2027, 0, 15, 12)
describe('Saison', () => {
  it('Monate in Berliner Winterzeit, Vormonat und Ende', () => {
    expect(seasonId(T)).toBe('s2027-01')
    expect(seasonId(Date.UTC(2026, 11, 31, 23, 30))).toBe('s2027-01')   // 00:30 Uhr in Berlin
    expect(seasonEndAt(T)).toBe(Date.UTC(2027, 1, 1) - 3_600_000)
    expect(seasonStartAt(T)).toBe(Date.UTC(2027, 0, 1) - 3_600_000)
    expect(prevSeasonId(T)).toBe('s2026-12')
    expect(prevSeasonId(Date.UTC(2027, 0, 1, 1, 15))).toBe('s2026-12')   // Abrechnung am Ersten 02:15 Berlin
  })
  it('jeder Monat hat ein Thema mit fünf Zielen in drei steigenden Stufen', () => {
    const names = new Set<string>()
    for (let m = 0; m < 6; m++) { const id = seasonId(Date.UTC(2027, m, 10)); const d = seasonDef(id); names.add(d.name); expect(d.goals).toHaveLength(5); for (const g of d.goals) expect(g.targets[0] < g.targets[1] && g.targets[1] < g.targets[2]).toBe(true) }
    expect(names.size).toBe(SEASON_POOL.length)
  })
  it('zählt nur, was seit dem Monatsstart dazukam, und löst Stufe für Stufe ein', () => {
    const id = seasonId(T)
    const goal = seasonDef(id).goals[0]
    const snap = seasonSnapOf(id, { [goal.stat]: 40 } as never)
    const stats = { [goal.stat]: 40 + goal.targets[0] } as never
    expect(seasonProgress(goal, stats, snap, id)).toBe(goal.targets[0])
    expect(seasonClaimable(id, goal.id, SEASON_MIN_HERZ - 1, stats, snap, {})).toBe('herz')
    expect(seasonClaimable(id, goal.id, 10, stats, null, {})).toBe('start')
    expect(seasonClaimable(id, goal.id, 10, stats, { ...snap, id: 's1999-01' }, {})).toBe('start')
    expect(seasonClaimable(id, 'gibtsnicht', 10, stats, snap, {})).toBe('unknown')
    expect(seasonClaimable(id, goal.id, 10, stats, snap, {})).toBe(0)
    expect(seasonClaimable(id, goal.id, 10, stats, snap, { [id]: { [goal.id]: 1 } })).toBe('notDone')
    expect(seasonClaimable(id, goal.id, 10, stats, snap, { [id]: { [goal.id]: 3 } })).toBe('done')
  })
  it('Monatsfaktor hebt die Ziele, Belohnung wächst je Stufe, Gold in allem wird erkannt', () => {
    const id = seasonId(T), g = seasonDef(id).goals[0]
    SEASON_SCALE[id] = 1.5
    expect(seasonTarget(id, g, 0)).toBe(Math.round(g.targets[0] * 1.5))
    delete SEASON_SCALE[id]
    const s = newPlayerState(0)
    const [r0, r2] = [seasonReward(s, 0), seasonReward(s, 2)]
    expect(r2.chronit).toBeGreaterThan(r0.chronit)
    expect(r2.res.erz).toBe(r0.res.erz * 4)
    expect(r2.points).toBe(3)
    expect(seasonAllGold(id, { [id]: Object.fromEntries(seasonDef(id).goals.map((x) => [x.id, 3])) })).toBe(true)
    expect(seasonAllGold(id, { [id]: { [g.id]: 3 } })).toBe(false)
  })
  it('Wertung und Preise', () => {
    const top = seasonTop({ points: { a: 5, b: 9, c: 1 }, names: { a: 'A', b: 'B', c: 'C' } }, 2)
    expect(top.map((t) => t.uid)).toEqual(['b', 'a'])
    expect(seasonPrize(0, 9)).toBe(60)
    expect(seasonPrize(3, 9)).toBe(0)
    expect(seasonPrize(0, 0)).toBe(0)
  })
})

describe('Walzeichen', () => {
  it('Funde sind deterministisch, tief öfter und seltener, mit Pech-Schutz', () => {
    expect(rollZeichen('x', 3, 0)).toEqual(rollZeichen('x', 3, 0))
    const runs = (depth: number, pity = 0) => Array.from({ length: 400 }, (_, i) => rollZeichen(`s${i}`, depth, pity))
    const flat = runs(1), deep = runs(15)
    const hits = (l: ReturnType<typeof runs>) => l.filter(Boolean).length
    const rare = (l: ReturnType<typeof runs>) => l.filter((z) => z && z.rarity >= 2).length
    expect(hits(deep)).toBeGreaterThan(hits(flat))
    expect(rare(deep)).toBeGreaterThan(rare(flat))
    expect(hits(runs(1, 4))).toBe(400)   // nach vier Läufen ohne Fund sicher
  })
  it('wirken auf Angriff und Hülle, nur ein selteneres ersetzt', () => {
    const m = zeichenMods({ stirn: { slot: 'stirn', rarity: 4, pct: 12 }, herz: { slot: 'herz', rarity: 1, pct: 4 } })
    expect(m.atk).toBeCloseTo(1.14)
    expect(m.hull).toBeCloseTo(1.02)
    expect(zeichenMods(null)).toEqual({ atk: 1, hull: 1 })
    expect(zeichenBetter({ slot: 'stirn', rarity: 2, pct: RARITY[2].pct }, { slot: 'stirn', rarity: 2, pct: 6 })).toBe(false)
    expect(zeichenBetter({ slot: 'stirn', rarity: 3, pct: RARITY[3].pct }, { slot: 'stirn', rarity: 2, pct: 6 })).toBe(true)
  })
  it('stärken den eigenen Platz im Riss', () => {
    const base = { uid: 'me', name: 'Ich', berufung: 'klingenwal' as const, ships: { jaeger: 500 }, herz: 6 }
    const a = buildPruefungParty(base).find((s) => s.id === 'me')!
    const b = buildPruefungParty({ ...base, zeichen: { stirn: { slot: 'stirn', rarity: 4, pct: 12 } } }).find((s) => s.id === 'me')!
    expect(b.atk / a.atk).toBeCloseTo(1.12, 1)
  })
})

describe('Tauchen mit der Herde', () => {
  const me = { uid: 'me', name: 'Ich', berufung: 'klingenwal' as const, ships: { jaeger: 500 }, herz: 6 }
  it('das Echo ersetzt den Kommandanten seiner Rolle', () => {
    const p = buildPruefungParty(me, { uid: 'ally', name: 'Freund', berufung: 'bollwerk', ships: { lanze: 200 }, herz: 5 })
    expect(p).toHaveLength(4)
    expect(p.filter((s) => !s.npc).map((s) => s.id).sort()).toEqual(['ally', 'me'])
    expect(p.find((s) => s.id === 'ally')?.role).toBe('waechter')
  })
  it('bei gleicher Rolle bleibt es bei den Kommandanten', () => {
    const p = buildPruefungParty(me, { uid: 'ally', name: 'Freund', berufung: 'klingenwal', ships: { lanze: 200 }, herz: 5 })
    expect(p.some((s) => s.id === 'ally')).toBe(false)
    expect(p.filter((s) => s.npc)).toHaveLength(3)
  })
  it('Anteil der Marken', () => { expect(allyMarkenShare(28)).toBe(14); expect(allyMarkenShare(1)).toBe(1) })
})

describe('Plasma-Nachbrenner und Rückenwind', () => {
  it('Nachbrenner kostet Plasma nach Flottenwert, nicht für Expeditionen', () => {
    expect(afterburnerCost({ jaeger: 1 })).toBe(AFTERBURNER_MIN)
    expect(afterburnerCost({ leviathan: 100 })).toBeGreaterThan(afterburnerCost({ leviathan: 10 }))
    expect(afterburnerAllowed('expedition')).toBe(false)
    expect(afterburnerAllowed('attack')).toBe(true)
  })
  it('Rückenwind nur für festhängende kleine Kolosse, höchstens alle 14 Tage', () => {
    const now = Date.UTC(2027, 0, 20)
    expect(catchUpFor({ herz: 3, boostUntil: 0, catchUpAt: 0, shipCount: 0 }, now)?.ships?.jaeger).toBe(20)
    expect(catchUpFor({ herz: 3, boostUntil: 0, catchUpAt: 0, shipCount: 500 }, now)?.ships).toBeNull()
    expect(catchUpFor({ herz: 5, boostUntil: 0, catchUpAt: 0, shipCount: 0 }, now)).toBeNull()
    expect(catchUpFor({ herz: 3, boostUntil: now + 1000, catchUpAt: 0, shipCount: 0 }, now)).toBeNull()
    expect(catchUpFor({ herz: 3, boostUntil: 0, catchUpAt: now - (CATCHUP_EVERY_DAYS - 1) * 86_400_000, shipCount: 0 }, now)).toBeNull()
    expect(catchUpFor({ herz: 3, boostUntil: 0, catchUpAt: now - (CATCHUP_EVERY_DAYS + 1) * 86_400_000, shipCount: 0 }, now)).not.toBeNull()
  })
})
