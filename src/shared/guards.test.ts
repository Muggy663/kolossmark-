import { describe, it, expect } from 'vitest'
import { isDocId, cleanText, TtlCache, slidingWindow, pruneWindows, shouldRecomputeRankings, RANKINGS_MAX_AGE_MS } from './guards'

describe('Eingabe-Schutz', () => {
  it('Dokument-IDs: nur sichere Zeichen', () => {
    for (const ok of ['abc123', 'wild16', 'fl-x_Y', 'a:b', 'AbCdEfGhIjKlMnOpQrSt']) expect(isDocId(ok)).toBe(true)
    for (const bad of ['', '.', '..', 'a/b', '../x', ' a', 'a b', 'x'.repeat(129), '__x__/y', ':a']) expect(isDocId(bad)).toBe(false)
    expect(isDocId(5)).toBe(false); expect(isDocId(null)).toBe(false); expect(isDocId({})).toBe(false)
  })
  it('cleanText entfernt Steuer- und Richtungszeichen und kürzt', () => {
    expect(cleanText('a\u0000b\u202Ec  d', 50)).toBe('abc d')
    expect(cleanText('x\n\n\n\n\ny', 50)).toBe('x\n\ny')
    expect(cleanText('  hallo  ', 3)).toBe('hal')
    expect(cleanText(undefined, 5)).toBe('')
    expect(cleanText('Grüße ÄÖÜ ß 🌠', 50)).toBe('Grüße ÄÖÜ ß 🌠')
  })
})

describe('TtlCache', () => {
  it('liefert Treffer bis zum Ablauf, danach nichts', () => {
    const c = new TtlCache<number>(1000)
    c.set('a', 1, 0)
    expect(c.get('a', 999)).toBe(1)
    expect(c.get('a', 1000)).toBeUndefined()
    expect(c.size).toBe(0)
  })
  it('bleibt unter der Obergrenze', () => {
    const c = new TtlCache<number>(10_000, 5)
    for (let i = 0; i < 50; i++) c.set('k' + i, i, i)
    expect(c.size).toBeLessThanOrEqual(5)
    expect(c.get('k49', 50)).toBe(49)
  })
})

describe('Aufruf-Bremse', () => {
  it('erlaubt bis zum Limit und bremst danach', () => {
    let l: number[] | undefined
    let last = true
    for (let i = 0; i < 41; i++) { const r = slidingWindow(l, 1000 + i, 10_000, 40); l = r.list; last = r.ok }
    expect(last).toBe(false)
    expect(slidingWindow(l, 20_000, 10_000, 40).ok).toBe(true)   // Fenster ist vorbei
  })
  it('pruneWindows räumt stille Spieler ab, aber erst über der Grenze', () => {
    const m = new Map<string, number[]>()
    for (let i = 0; i < 10; i++) m.set('u' + i, [0])
    pruneWindows(m, 100_000, 10_000, 20)
    expect(m.size).toBe(10)
    pruneWindows(m, 100_000, 10_000, 5)
    expect(m.size).toBe(0)
    m.set('aktiv', [99_999]); for (let i = 0; i < 9; i++) m.set('alt' + i, [0])
    pruneWindows(m, 100_000, 10_000, 5)
    expect([...m.keys()]).toEqual(['aktiv'])
  })
})

describe('Ranglisten-Neuberechnung', () => {
  const now = 10 * 3_600_000
  it('rechnet bei Aktivität, nie berechnet oder zu alt', () => {
    expect(shouldRecomputeRankings(null, now, false)).toBe(true)
    expect(shouldRecomputeRankings(now - 60_000, now, true)).toBe(true)
    expect(shouldRecomputeRankings(now - RANKINGS_MAX_AGE_MS, now, false)).toBe(true)
    expect(shouldRecomputeRankings(now + 5_000, now, false)).toBe(true)   // Uhr-Sprung
  })
  it('überspringt, wenn nichts los ist und das Ergebnis frisch ist', () => {
    expect(shouldRecomputeRankings(now - 60_000, now, false)).toBe(false)
  })
})
