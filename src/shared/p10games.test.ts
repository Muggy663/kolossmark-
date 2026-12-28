import { describe, it, expect } from 'vitest'
import {
  rng, hashSeed, daySeed, roundSeed, p10Cap, p10Check, P10_KEYS, P10_PERFECT, isP10, P10_SESSION_MAX_MS,
  rhythmChart, rhythmSong, rhythmScore, rhythmMaxRaw, judge, MELODIES, RHYTHM_NOTES, chartEnd, P10_SECONDS,
  makePuzzle, dailyPuzzles, checkEdge, isSolved, hintEdge, puzzleScore, sternScore, segCross,
  fogSchedule, fogScore, FOG_SECONDS,
  newSalvage, tapSalvage, groupAt, hasMove, salvageScore, SALV_MOVES, SALV_MIN, SALV_W, SALV_H, type SalvState,
} from './p10games'
import { SONG_KEYS } from './song'
import { MINIGAME_MAX_SCORE, MINIGAMES, gameOfDay, minigameReward } from './minigame'

describe('p10: Seeds', () => {
  it('rng ist deterministisch und liegt in [0,1)', () => {
    const a = rng(42), b = rng(42)
    for (let i = 0; i < 50; i++) { const x = a(); expect(x).toBe(b()); expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThan(1) }
    expect(rng(1)()).not.toBe(rng(2)())
  })
  it('Tages-Seed ist pro Tag stabil und wechselt', () => {
    expect(daySeed('2026-12-01')).toBe(daySeed('2026-12-01'))
    expect(daySeed('2026-12-01')).not.toBe(daySeed('2026-12-02'))
    expect(hashSeed('a')).not.toBe(hashSeed('b'))
  })
  it('Rundenseed: Sternbild täglich, sonst Zufall vom Server', () => {
    expect(roundSeed('sternraetsel', '2026-12-01', 0.3)).toBe(daySeed('2026-12-01'))
    expect(roundSeed('nebelfahrt', '2026-12-01', 0.3)).not.toBe(roundSeed('nebelfahrt', '2026-12-01', 0.6))
    expect(roundSeed('bergung', 'x', 0.999999)).toBeLessThan(2 ** 31)
  })
  it('Schlüssel', () => { expect(P10_KEYS.every(isP10)).toBe(true); expect(isP10('splitterjagd')).toBe(false); expect(isP10(5)).toBe(false) })
})

describe('p10: Plausibilität', () => {
  it('Höchstpunkte wachsen mit der Laufzeit und überschreiten nie 50', () => {
    for (const g of P10_KEYS) {
      expect(p10Cap(g, 0)).toBeLessThanOrEqual(2)
      expect(p10Cap(g, 5000)).toBeLessThanOrEqual(p10Cap(g, 20_000))
      expect(p10Cap(g, 600_000)).toBe(P10_PERFECT)
      expect(p10Cap(g, NaN)).toBeLessThanOrEqual(2)
    }
  })
  it('Eine echte Bestrunde ist plausibel, eine Sofortmeldung nicht', () => {
    for (const g of P10_KEYS) {
      // Gesamtdauer einer Runde plus 4 s Countdown und Netz
      expect(p10Check(g, P10_PERFECT, (P10_SECONDS[g] + 4) * 1000)).toBe('ok')
      expect(p10Check(g, 40, 3000)).toBe('tooFast')
      expect(p10Check(g, 0, 100)).toBe('ok')
    }
  })
  it('Abgelaufene Runde und kaputte Zeit', () => {
    expect(p10Check('bergung', 5, P10_SESSION_MAX_MS + 1)).toBe('expired')
    expect(p10Check('bergung', 5, -1)).toBe('expired')
    expect(p10Check('bergung', 5, NaN)).toBe('expired')
  })
  it('Belohnung bleibt gedeckelt: 50 Punkte zahlen wie 45', () => {
    const prod = { erz: 600, kristall: 300, plasma: 60 }
    expect(minigameReward(P10_PERFECT, prod)).toEqual(minigameReward(MINIGAME_MAX_SCORE, prod))
  })
})

describe('p10: Walgesang', () => {
  it('Melodien sind vollständig', () => {
    for (const k of SONG_KEYS) { expect(MELODIES[k].offs.length).toBe(MELODIES[k].beats.length); expect(MELODIES[k].beats.every((b) => b >= 1)).toBe(true) }
  })
  it('Chart: gleicher Seed gleich, Takt ≥ 0,5 s, Dauer passt zur Rundenzeit', () => {
    for (const k of SONG_KEYS) for (let seed = 0; seed < 60; seed++) {
      const c = rhythmChart(k, seed)
      expect(c.length).toBe(RHYTHM_NOTES)
      expect(rhythmChart(k, seed)).toEqual(c)
      for (let i = 1; i < c.length; i++) expect(c[i].t - c[i - 1].t).toBeGreaterThan(0.5)
      expect(chartEnd(c)).toBeLessThan(P10_SECONDS.walgesang + 6)
      expect(chartEnd(c)).toBeGreaterThan(P10_SECONDS.walgesang - 12)
      expect(c.every((n) => [0, 1, 2].includes(n.lane))).toBe(true)
    }
    expect(SONG_KEYS).toContain(rhythmSong(123456))
  })
  it('Alle drei Bahnen kommen vor', () => {
    for (const k of SONG_KEYS) expect(new Set(rhythmChart(k, 1).map((n) => n.lane)).size).toBe(3)
  })
  it('Urteil und Punkte', () => {
    expect(judge(0)).toBe('perfect'); expect(judge(-70)).toBe('perfect'); expect(judge(120)).toBe('good'); expect(judge(200)).toBeNull()
    const n = RHYTHM_NOTES
    expect(rhythmScore(n, 0, n, n)).toBe(P10_PERFECT)
    expect(rhythmScore(0, 0, 0, n)).toBe(0)
    expect(rhythmScore(n * 5, 0, 999, n)).toBe(P10_PERFECT)
    expect(rhythmScore(0, n, n, n)).toBeLessThan(rhythmScore(n, 0, n, n))
    expect(rhythmScore(-5, -5, -5, n)).toBe(0)
    expect(rhythmMaxRaw(40)).toBe(85)
  })
})

describe('p10: Sternbild-Rätsel', () => {
  it('Rätsel sind lösbar (Musterlösung erfüllt die Regeln) und deterministisch', () => {
    for (let seed = 1; seed <= 150; seed++) for (const k of [5, 6, 7]) {
      const pz = makePuzzle(seed, k)
      expect(pz.stars.length).toBe(k)
      expect(isSolved(pz, pz.solution)).toBe(true)
      // Musterlösung selbst ist kreuzungsfrei: jede Linie darf der Reihe nach dazu
      const built: [number, number][] = []
      for (const [a, b] of pz.solution) { expect(checkEdge(pz, built, a, b)).toBe('ok'); built.push([a, b]) }
      expect(makePuzzle(seed, k)).toEqual(pz)
    }
  })
  it('Tagesrätsel: drei Rätsel, gleiche Größe wie vorgesehen', () => {
    const d = dailyPuzzles(daySeed('2026-12-24'))
    expect(d.map((p) => p.stars.length)).toEqual([5, 6, 7])
    expect(dailyPuzzles(daySeed('2026-12-24'))).toEqual(d)
  })
  it('Kreuzung, Doppelte, Überzahl und Selbstlinie werden erkannt', () => {
    expect(segCross({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 1 }, { x: 1, y: 0 })).toBe(true)
    expect(segCross({ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 0 })).toBe(false)
    const pz = { stars: [{ x: 0.1, y: 0.1 }, { x: 0.9, y: 0.9 }, { x: 0.1, y: 0.9 }, { x: 0.9, y: 0.1 }], need: [1, 1, 1, 1], solution: [[0, 1], [2, 3]] as [number, number][] }
    expect(checkEdge(pz, [[0, 1]], 2, 3)).toBe('cross')
    expect(checkEdge(pz, [[0, 1]], 0, 1)).toBe('dup')
    expect(checkEdge(pz, [[0, 1]], 0, 2)).toBe('over')
    expect(checkEdge(pz, [], 1, 1)).toBe('self')
    expect(checkEdge(pz, [], 0, 2)).toBe('ok')
  })
  it('Hinweis zeigt eine fehlende Linie der Lösung, nach vollständiger Lösung keine', () => {
    const pz = makePuzzle(7, 6)
    const h = hintEdge(pz, [])
    expect(h).not.toBeNull()
    expect(hintEdge(pz, pz.solution)).toBeNull()
    expect(hintEdge(pz, pz.solution.slice(1))).toEqual(pz.solution[0])
  })
  it('Unvollständig oder unverbunden ist nicht gelöst', () => {
    const pz = makePuzzle(3, 5)
    expect(isSolved(pz, pz.solution.slice(1))).toBe(false)
    expect(isSolved(pz, [])).toBe(false)
  })
  it('Punkte: Zeitbonus, Hinweisabzug, Obergrenze', () => {
    expect(puzzleScore(10_000, 0)).toBe(16)
    expect(puzzleScore(90_000, 0)).toBe(12)
    expect(puzzleScore(10_000, 2)).toBe(12)
    expect(puzzleScore(10_000, 99)).toBe(4)
    expect(sternScore([{ ms: 1, hints: 0 }, { ms: 1, hints: 0 }, { ms: 1, hints: 0 }])).toBe(48)
    expect(sternScore(new Array(10).fill({ ms: 1, hints: 0 }))).toBe(P10_PERFECT)
    expect(sternScore([])).toBe(0)
  })
})

describe('p10: Nebelfahrt', () => {
  it('Ablauf ist deterministisch, geordnet und im Zeitrahmen', () => {
    const a = fogSchedule(99)
    expect(fogSchedule(99)).toEqual(a)
    expect(fogSchedule(100)).not.toEqual(a)
    for (let i = 1; i < a.length; i++) expect(a[i].t).toBeGreaterThan(a[i - 1].t)
    expect(a[a.length - 1].t).toBeLessThan(FOG_SECONDS)
    expect(a.every((o) => o.x >= 0.1 && o.x <= 0.9)).toBe(true)
  })
  it('Es gibt genug Lichter für 50 Punkte und Trümmer', () => {
    for (let seed = 1; seed < 40; seed++) {
      const s = fogSchedule(seed)
      expect(s.filter((o) => o.kind === 'light').length).toBeGreaterThanOrEqual(7)
      expect(s.some((o) => o.kind === 'debris')).toBe(true)
      expect(s.some((o) => o.kind === 'fog')).toBe(true)
    }
  })
  it('Punkte', () => {
    expect(fogScore(45, 7)).toBe(P10_PERFECT)
    expect(fogScore(45, 0)).toBe(36)
    expect(fogScore(0, 0)).toBe(0)
    expect(fogScore(1000, 1000)).toBe(P10_PERFECT)
    expect(fogScore(-3, -3)).toBe(0)
  })
})

describe('p10: Bergung', () => {
  it('Start hat immer einen Zug, ist deterministisch', () => {
    for (let seed = 1; seed < 100; seed++) { const s = newSalvage(seed); expect(hasMove(s.grid)).toBe(true); expect(s.grid.length).toBe(SALV_W * SALV_H); expect(newSalvage(seed)).toEqual(s) }
  })
  it('Zwei gleiche Teile reichen nicht (mindestens drei)', () => {
    const grid = [1, 1, 2, 3, 2, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3, 2, 3]
    expect(groupAt(grid, 0).length).toBe(2)
    expect(tapSalvage({ grid, moves: 5, raw: 0, delivered: 0, draws: 0, seed: 1 }, 0).ok).toBe(false)
    expect(SALV_MIN).toBe(3)
  })
  it('Einzelteil tippen ist kein Zug', () => {
    const s: SalvState = { grid: [1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1, 2, 1], moves: 5, raw: 0, delivered: 0, draws: 0, seed: 1 }
    const r = tapSalvage(s, 0)
    expect(r.ok).toBe(false)
    expect(r.state.moves).toBe(5)
  })
  it('Gruppe verschmilzt zur nächsten Stufe, Feld bleibt voll, Zug wird gezählt', () => {
    let s = newSalvage(5)
    for (let n = 0; n < 40 && s.moves > 0; n++) {
      const i = s.grid.findIndex((_, k) => groupAt(s.grid, k).length >= SALV_MIN || s.grid[k] === 4)
      if (i < 0) break
      const before = s.moves
      const r = tapSalvage(s, i)
      expect(r.ok).toBe(true)
      expect(r.state.moves).toBe(before - 1)
      expect(r.state.grid.every((t) => t >= 1 && t <= 4)).toBe(true)
      s = r.state
    }
    expect(s.raw).toBeGreaterThan(0)
  })
  it('Bauteil einbauen gibt Punkte', () => {
    const grid = new Array(25).fill(1); grid[12] = 4
    const r = tapSalvage({ grid, moves: 3, raw: 0, delivered: 0, draws: 0, seed: 9 }, 12)
    expect(r.kind).toBe('deliver'); expect(r.gained).toBe(6); expect(r.state.delivered).toBe(1)
  })
  it('Nach dem letzten Zug geht nichts mehr', () => {
    const s = newSalvage(3); s.moves = 0
    expect(tapSalvage(s, 0).ok).toBe(false)
  })
  // Einfacher Spieler: größte Gruppe zuerst
  function bot(seed: number, pick: 'greedy' | 'first') {
    let s = newSalvage(seed)
    while (s.moves > 0) {
      let best = -1, bs = 0
      for (let i = 0; i < s.grid.length; i++) {
        const sz = s.grid[i] === 4 ? 9 : groupAt(s.grid, i).length
        const val = sz < SALV_MIN && s.grid[i] !== 4 ? 0 : pick === 'greedy' ? sz * (s.grid[i] + 1) : 1
        if (val > bs) { bs = val; best = i; if (pick === 'first') break }
      }
      if (best < 0) break
      s = tapSalvage(s, best).state
    }
    return salvageScore(s.raw)
  }
  it('Punkte-Balance: gierige Spielweise ist gut, aber unter 50; Obergrenze greift', () => {
    let sum = 0, mx = 0
    const N = 120
    for (let seed = 1; seed <= N; seed++) { const v = bot(seed, 'greedy'); sum += v; mx = Math.max(mx, v); expect(v).toBeLessThanOrEqual(P10_PERFECT) }
    const avg = sum / N
    expect(avg).toBeGreaterThan(20)
    expect(avg).toBeLessThan(40)
    expect(mx).toBeLessThanOrEqual(P10_PERFECT)
    expect(SALV_MOVES).toBe(20)
    expect(SALV_H).toBe(5)
  })
  it('Gedankenloses Tippen ergibt weniger als gezieltes', () => {
    let a = 0, b = 0
    for (let seed = 1; seed <= 60; seed++) { a += bot(seed, 'greedy'); b += bot(seed, 'first') }
    expect(a).toBeGreaterThan(b)
    expect(salvageScore(-5)).toBe(0)
    expect(salvageScore(1e9)).toBe(P10_PERFECT)
  })
})

describe('p10: Rotation', () => {
  it('Jeden Tag ein anderes Spiel, alle kommen vor, vier neue dabei', () => {
    const n = MINIGAMES.length
    expect(n).toBe(19)
    const seen = new Set<string>()
    for (let d = 0; d < n; d++) {
      const day = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10)
      const prev = new Date(Date.UTC(2026, 11, d)).toISOString().slice(0, 10)
      seen.add(gameOfDay(day).key)
      if (d) expect(gameOfDay(day).key).not.toBe(gameOfDay(prev).key)
    }
    expect(seen.size).toBe(n)
    for (const k of P10_KEYS) expect(seen.has(k)).toBe(true)
  })
  it('Neue Spiele sind über den Zyklus verteilt (nie zwei neue direkt hintereinander)', () => {
    const keys = MINIGAMES.map((m) => m.key)
    for (let i = 0; i < keys.length; i++) expect(isP10(keys[i]) && isP10(keys[(i + 1) % keys.length])).toBe(false)
  })
})
