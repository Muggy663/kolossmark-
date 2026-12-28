import { describe, it, expect } from 'vitest'
import { simulate, formationOf, FORMATION_FX, type Army } from './combat'
import { bossPhase, bossWeakness, bossMods, BOSS_WEAK_SHIPS, BOSS_WEAK_MULT, estimateOutlook8, chancePercent, lossRangeText, scoutAccuracy, fuzzRange, fuzzArmy, rangeText, dailyPuzzle, playPuzzle, lineOf, PUZZLE_MAX_LOSS } from './p8battle'
import { emptyShips } from './units'

const A: Army = { jaeger: 40, lanze: 12 }
const D: Army = { stachel: 30, nessel: 10, plasmawerfer: 6 }
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

describe('Formationen', () => {
  it('ohne Wahl und „ausgewogen“ ist das Ergebnis identisch zu vorher', () => {
    for (const seed of [1, 7, 99, 12345]) {
      const base = simulate(A, D, seed)
      expect(same(simulate(A, D, seed, { attackerFormation: 'ausgewogen', defenderFormation: 'ausgewogen' }), base)).toBe(true)
    }
  })
  it('unbekannte Werte fallen auf „ausgewogen“ zurück', () => {
    expect(formationOf('quatsch')).toBe('ausgewogen')
    expect(formationOf(undefined)).toBe('ausgewogen')
    expect(formationOf('keil')).toBe('keil')
  })
  it('Wirkung liegt im Rahmen von 10 bis 15 %', () => {
    for (const f of Object.values(FORMATION_FX)) {
      expect(Math.abs(f.attack - 1)).toBeLessThanOrEqual(0.15)
      expect(Math.abs(f.hull - 1)).toBeLessThanOrEqual(0.15)
    }
  })
  it('ist deterministisch', () => {
    expect(same(simulate(A, D, 5, { attackerFormation: 'keil' }), simulate(A, D, 5, { attackerFormation: 'keil' }))).toBe(true)
  })
  it('Keil richtet im Mittel mehr Schaden an, Schildwall verliert weniger Schiffe', () => {
    const A2: Army = { jaeger: 150, lanze: 50 }
    const BIG: Army = { stachel: 250, nessel: 80, plasmawerfer: 60 }
    let dmgK = 0, dmgB = 0, lossS = 0, lossB = 0
    const left = (r: ReturnType<typeof simulate>) => Object.values(r.defenderEnd).reduce((a, n) => a + (n ?? 0), 0)
    const mine = (r: ReturnType<typeof simulate>) => Object.values(r.attackerEnd).reduce((a, n) => a + (n ?? 0), 0)
    for (let s = 1; s <= 30; s++) {
      dmgK += 390 - left(simulate(A2, BIG, s, { attackerFormation: 'keil', noRebuild: true }))
      dmgB += 390 - left(simulate(A2, BIG, s, { noRebuild: true }))
      lossS += 52 - mine(simulate(A, D, s, { attackerFormation: 'schildwall' }))
      lossB += 52 - mine(simulate(A, D, s))
    }
    expect(dmgK).toBeGreaterThan(dmgB)
    expect(lossS).toBeLessThan(lossB)
  })
  it('Formation des Verteidigers wirkt ebenfalls', () => {
    const mine = (r: ReturnType<typeof simulate>) => Object.values(r.attackerEnd).reduce((a, n) => a + (n ?? 0), 0)
    let a = 0, b = 0
    for (let s = 1; s <= 30; s++) { a += mine(simulate(A, D, s, { defenderFormation: 'keil' })); b += mine(simulate(A, D, s)) }
    expect(a).toBeLessThan(b)
  })
  it('Linien: schwere Schiffe vorne, Frachter hinten', () => {
    expect(lineOf('leviathan')).toBe('vorne')
    expect(lineOf('jaeger')).toBe('mitte')
    expect(lineOf('frachter')).toBe('hinten')
  })
})

describe('Uralte: Phasen und Schwäche', () => {
  it('drei Phasen bei 66 % und 33 %', () => {
    expect(bossPhase('urkoloss', 1).phase).toBe(1)
    expect(bossPhase('urkoloss', 0.67).phase).toBe(1)
    expect(bossPhase('urkoloss', 0.66).phase).toBe(2)
    expect(bossPhase('urkoloss', 0.34).phase).toBe(2)
    expect(bossPhase('urkoloss', 0.33).phase).toBe(3)
    expect(bossPhase('urkoloss', 0).phase).toBe(3)
  })
  it('Phase 1 ändert nichts, spätere Phasen werden stärker', () => {
    const p1 = bossPhase('sternfresser', 1), p2 = bossPhase('sternfresser', 0.5), p3 = bossPhase('sternfresser', 0.1)
    expect(p1.attack).toBe(1); expect(p1.hull).toBe(1)
    expect(p2.attack).toBeGreaterThan(p1.attack); expect(p3.attack).toBeGreaterThan(p2.attack)
    expect(p3.hull).toBeGreaterThan(p2.hull)
  })
  it('die Brutmutter hat nur zwei Phasen', () => {
    expect(bossPhase('brutmutter', 0.6).phase).toBe(1)
    expect(bossPhase('brutmutter', 0.4).phase).toBe(2)
    expect(bossPhase('brutmutter', 0.01).phase).toBe(2)
  })
  it('Schwäche wechselt wöchentlich, ist je Woche fest und eine Kampfschiffart', () => {
    const W = 7 * 24 * 3_600_000, t0 = Date.UTC(2026, 0, 5)
    expect(bossWeakness('urkoloss', t0)).toBe(bossWeakness('urkoloss', t0 + 3_600_000))
    const seen = new Set<string>()
    for (let i = 0; i < 40; i++) { const w = bossWeakness('urkoloss', t0 + i * W); seen.add(w); expect(BOSS_WEAK_SHIPS).toContain(w) }
    expect(seen.size).toBeGreaterThanOrEqual(3)
  })
  it('Bossmodifikatoren: +20 % für die Schwächeart, Phase für die Abwehr', () => {
    const m = bossMods('urkoloss', 0.2, Date.UTC(2026, 3, 1))
    expect(m.attackerKindAttack[m.weak]).toBe(BOSS_WEAK_MULT)
    expect(m.defenderAttack).toBe(m.phase.attack)
  })
  it('Schwächeart macht mehr Schaden, Rest bleibt gleich', () => {
    const base = simulate({ lanze: 20 }, { stachel: 40 }, 3, { noRebuild: true })
    const weak = simulate({ lanze: 20 }, { stachel: 40 }, 3, { noRebuild: true, attackerKindAttack: { lanze: 1.2 } })
    const other = simulate({ lanze: 20 }, { stachel: 40 }, 3, { noRebuild: true, attackerKindAttack: { jaeger: 1.2 } })
    expect(same(other, base)).toBe(true)
    const n = (r: typeof base) => Object.values(r.defenderEnd).reduce((a, b) => a + (b ?? 0), 0)
    expect(n(weak)).toBeLessThanOrEqual(n(base))
  })
})

describe('Kampfvorschau', () => {
  it('Prozent: Ränder nur bei eindeutigem Ergebnis', () => {
    expect(chancePercent(0, 12)).toBe(0)
    expect(chancePercent(12, 12)).toBe(100)
    expect(chancePercent(1, 100)).toBe(1)
    expect(chancePercent(99, 100)).toBe(99)
    expect(chancePercent(11, 12)).toBe(92)
  })
  it('liefert Prozent, Verlustspanne und Beute, mit festem Seed immer gleich', () => {
    const ships = { ...emptyShips(), jaeger: 60, lanze: 15, frachter: 20 }
    const o1 = estimateOutlook8(ships, undefined, D, undefined, { res: { erz: 50000, kristall: 30000, plasma: 10000 } })
    const o2 = estimateOutlook8(ships, undefined, D, undefined, { res: { erz: 50000, kristall: 30000, plasma: 10000 } })
    expect(same(o1, o2)).toBe(true)
    expect(o1.percent).toBeGreaterThanOrEqual(0); expect(o1.percent).toBeLessThanOrEqual(100)
    expect(o1.lossLow).toBeLessThanOrEqual(o1.lossHigh)
    if (o1.chance > 0) expect(o1.loot).toBeGreaterThan(0)
  })
  it('ohne Schiffe 0 %, ohne Gegner 100 %', () => {
    expect(estimateOutlook8(emptyShips(), undefined, D).percent).toBe(0)
    expect(estimateOutlook8({ ...emptyShips(), jaeger: 5 }, undefined, {}).percent).toBe(100)
  })
  it('Formation ändert die Vorschau', () => {
    const ships = { ...emptyShips(), jaeger: 30, lanze: 8 }
    const a = estimateOutlook8(ships, undefined, D, undefined, { formation: 'ausgewogen' })
    const b = estimateOutlook8(ships, undefined, D, undefined, { formation: 'schildwall' })
    expect(a.lossShare).not.toBe(b.lossShare)
  })
  it('Rechenzeit klein', () => {
    const ships = { ...emptyShips(), jaeger: 800, lanze: 300 }
    const t = Date.now()
    estimateOutlook8(ships, undefined, { stachel: 900, plasmawerfer: 300, membran: 100 })
    expect(Date.now() - t).toBeLessThan(4000)
  })
  it('Verlusttext', () => {
    expect(lossRangeText(0.01, 0.03)).toBe('< 5 %')
    expect(lossRangeText(0.12, 0.35)).toBe('12–35 %')
  })
})

describe('Spähbericht mit Unsicherheit', () => {
  it('sehr viele Späher: exakt', () => {
    expect(scoutAccuracy(30, 5).exact).toBe(true)
    expect(scoutAccuracy(8, 0).exact).toBe(true)
  })
  it('weniger Späher: breitere Spannen', () => {
    expect(scoutAccuracy(16, 5).band).toBe(0.1)
    expect(scoutAccuracy(9, 5).band).toBe(0.2)
    expect(scoutAccuracy(6, 5).band).toBe(0.35)
  })
  it('die wahre Zahl liegt immer in der Spanne', () => {
    for (const n of [1, 3, 9, 25, 140, 999, 5000]) for (const band of [0.1, 0.2, 0.35]) for (const u of [0, 0.3, 0.5, 1]) {
      const [a, b] = fuzzRange(n, band, u)
      expect(a).toBeLessThanOrEqual(n); expect(b).toBeGreaterThanOrEqual(n)
    }
  })
  it('140 Lanzen bei ±20 % ergibt eine gerundete Spanne in der Größe von „120–160“', () => {
    const [a, b] = fuzzRange(140, 0.2, 0.5)
    expect(a % 20).toBe(0); expect(b % 20).toBe(0)
    expect(a).toBeGreaterThanOrEqual(80); expect(b).toBeLessThanOrEqual(200)
  })
  it('exakt: Armee unverändert, ohne Spannen', () => {
    const r = fuzzArmy({ lanze: 140 }, { exact: true, band: 0 }, 'x')
    expect(r.army).toEqual({ lanze: 140 }); expect(r.ranges).toEqual({})
  })
  it('unscharf: gleiche Eingabe gibt gleichen Bericht, Mitte liegt in der Spanne', () => {
    const a = fuzzArmy({ lanze: 140, jaeger: 33 }, { exact: false, band: 0.2 }, 'f1')
    const b = fuzzArmy({ lanze: 140, jaeger: 33 }, { exact: false, band: 0.2 }, 'f1')
    expect(a).toEqual(b)
    for (const k of ['lanze', 'jaeger'] as const) {
      expect(a.army[k]).toBeGreaterThanOrEqual(a.ranges[k][0]); expect(a.army[k]).toBeLessThanOrEqual(a.ranges[k][1])
    }
    expect(rangeText([120, 160])).toBe('ca. 120–160')
  })
})

describe('Tagesrätsel', () => {
  const days = Array.from({ length: 60 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10))
  it('ist je Tag fest', () => {
    expect(same(dailyPuzzle('2026-05-05'), dailyPuzzle('2026-05-05'))).toBe(true)
    expect(same(dailyPuzzle('2026-05-05'), dailyPuzzle('2026-05-06'))).toBe(false)
  })
  it('ist an jedem Tag lösbar, und die Lösung stimmt mit der Prüfung überein', () => {
    for (const d of days) {
      const p = dailyPuzzle(d)
      expect(p.solutions.length).toBeGreaterThan(0)
      for (const s of p.solutions) { const r = playPuzzle(p, s); expect(r.won).toBe(true); expect(r.lossShare).toBeLessThanOrEqual(PUZZLE_MAX_LOSS) }
    }
  })
  it('ist nicht an jedem Tag mit jeder Formation lösbar (die Wahl zählt)', () => {
    const some = days.map((d) => dailyPuzzle(d)).filter((p) => p.solutions.length < 3).length
    expect(some).toBeGreaterThan(0)
  })
  it('falsche Formation löst nicht, unbekannte Eingabe zählt als ausgewogen', () => {
    const p = days.map((d) => dailyPuzzle(d)).find((x) => x.solutions.length < 3)!
    const bad = (['ausgewogen', 'keil', 'schildwall'] as const).find((f) => !p.solutions.includes(f))!
    expect(playPuzzle(p, bad).ok).toBe(false)
    expect(playPuzzle(p, formationOf('x')).ok).toBe(playPuzzle(p, 'ausgewogen').ok)
  })
})
