import { describe, it, expect } from 'vitest'
import {
  boundedKey, strictInt, hasOwnKey, weekKey, seasonKey, nameLookup, cleanEmail, uniqueStrings, hasAnyAmount,
  logId, redactForLog, logErr, mapInChunks, CLAIM_CALL_LIMITS,
} from './harden104r6'
import { callLimit, CALL_LIMITS } from './harden103'

describe('boundedKey', () => {
  it('nimmt kurze Texte', () => expect(boundedKey('erzbohrer')).toBe('erzbohrer'))
  it('lehnt Nicht-Texte, Überlanges und Steuerzeichen ab', () => {
    expect(boundedKey(5)).toBe('')
    expect(boundedKey(null)).toBe('')
    expect(boundedKey(['a'])).toBe('')
    expect(boundedKey('x'.repeat(101))).toBe('')
    expect(boundedKey('a\nb')).toBe('')
    expect(boundedKey('x'.repeat(101), 200)).toHaveLength(101)
  })
})

describe('strictInt', () => {
  it('nimmt ganze Zahlen im Bereich', () => {
    expect(strictInt(3, 0, 5)).toBe(3)
    expect(strictInt('4', 0, 5)).toBe(4)
    expect(strictInt('-2', -5, 5)).toBe(-2)
    expect(strictInt(0, 0, 5)).toBe(0)
  })
  it('lehnt NaN, Infinity, Dezimalzahlen und Ränder ab', () => {
    for (const bad of [NaN, Infinity, -Infinity, 1.5, '1.5', '', ' ', '1e3', '0x10', null, undefined, true, [5], {}, 6, -1]) expect(strictInt(bad, 0, 5)).toBeNull()
  })
  it('lehnt zu lange Ziffernfolgen ab', () => expect(strictInt('9'.repeat(30), 0, Number.MAX_SAFE_INTEGER)).toBeNull())
})

describe('hasOwnKey', () => {
  it('ignoriert geerbte Schlüssel', () => {
    const o = { a: 1 }
    expect(hasOwnKey(o, 'a')).toBe(true)
    expect(hasOwnKey(o, 'constructor')).toBe(false)
    expect(hasOwnKey(o, 'toString')).toBe(false)
    expect(hasOwnKey(o, '__proto__')).toBe(false)
  })
})

describe('weekKey / seasonKey', () => {
  it('prüft die Form', () => {
    expect(weekKey('w12')).toBe('w12')
    expect(weekKey('w123456')).toBeNull()
    expect(weekKey('12')).toBeNull()
    expect(weekKey(12)).toBeNull()
    expect(seasonKey('s2027-01')).toBe('s2027-01')
    expect(seasonKey('s2027-13')).toBeNull()
    expect(seasonKey('s2027-00')).toBeNull()
    expect(seasonKey('s27-01')).toBeNull()
  })
})

describe('nameLookup', () => {
  it('macht klein und kürzt Leerraum', () => expect(nameLookup('  Nova7 ')).toBe('nova7'))
  it('lehnt Pfade, Kürze und Nicht-Texte ab', () => {
    expect(nameLookup('a/b/c')).toBeNull()
    expect(nameLookup('ab')).toBeNull()
    expect(nameLookup(12345)).toBeNull()
    expect(nameLookup('x'.repeat(61))).toBeNull()
    expect(nameLookup('Käpt’n')).toBeNull()
  })
  it('nimmt Umlaute', () => expect(nameLookup('Müller')).toBe('müller'))
})

describe('cleanEmail', () => {
  it('normalisiert', () => expect(cleanEmail(' A@B.de ')).toBe('a@b.de'))
  it('lehnt Unsinn ab', () => {
    for (const bad of ['', 'a', 'a@b', '@b.de', 'a b@c.de', 5, null, 'a@'.padEnd(400, 'b') + '.de']) expect(cleanEmail(bad)).toBeNull()
  })
})

describe('uniqueStrings', () => {
  it('entfernt Doppelte, Nicht-Texte und begrenzt die Zahl', () => {
    expect(uniqueStrings(['a', 'a', 5, 'b', null, 'c'], 2)).toEqual(['a', 'b'])
    expect(uniqueStrings('abc', 5)).toEqual([])
    expect(uniqueStrings(['x'.repeat(200), 'ok'], 5)).toEqual(['ok'])
  })
})

describe('hasAnyAmount', () => {
  it('erkennt leere Gutschriften', () => {
    expect(hasAnyAmount({ erz: 0, chronit: 0 })).toBe(false)
    expect(hasAnyAmount({ erz: 0, chronit: 1 })).toBe(true)
  })
})

describe('Logs', () => {
  it('logId ist stabil, kurz und verrät die Kennung nicht', () => {
    const uid = 'NwcHfK0a7cNyz32SHxva54WHNLC2'
    expect(logId(uid)).toBe(logId(uid))
    expect(logId(uid)).not.toBe(logId(uid + 'x'))
    expect(logId(uid)).toMatch(/^u[0-9a-f]{8}$/)
    expect(logId(uid)).not.toContain(uid.slice(0, 6))
  })
  it('redactForLog entfernt Adressen, Kennungen und Pfade', () => {
    const t = redactForLog('Fehler bei max.muster@mail.de für players/NwcHfK0a7cNyz32SHxva54WHNLC2 und NwcHfK0a7cNyz32SHxva54WHNLC2')
    expect(t).not.toContain('max.muster')
    expect(t).not.toContain('NwcHfK0a7c')
    expect(t).toContain('players/[id]')
    expect(t).toContain('[mail]')
  })
  it('logErr kürzt und bereinigt', () => {
    const s = logErr({ code: 'not-found', message: 'No document to update: projects/kolossmark/databases/(default)/documents/players/abc123 für x@y.de ' + 'z'.repeat(1000) })
    expect(s.startsWith('not-found: ')).toBe(true)
    expect(s).not.toContain('x@y.de')
    expect(s.length).toBeLessThan(400)
    expect(logErr(undefined)).toBe('Fehler: ')
    expect(logErr('Boom')).toBe('Fehler: Boom')
  })
})

describe('mapInChunks', () => {
  it('behält die Reihenfolge und begrenzt die Gleichzeitigkeit', async () => {
    let running = 0, peak = 0
    const out = await mapInChunks([1, 2, 3, 4, 5], 2, async (n) => { running++; peak = Math.max(peak, running); await new Promise((r) => setTimeout(r, 2)); running--; return n * 2 })
    expect(out).toEqual([2, 4, 6, 8, 10])
    expect(peak).toBeLessThanOrEqual(2)
  })
  it('kommt mit leerer Liste und Größe 0 zurecht', async () => {
    expect(await mapInChunks([], 5, async (x) => x)).toEqual([])
    expect(await mapInChunks([1, 2], 0, async (x) => x)).toEqual([1, 2])
  })
})

describe('Aufruf-Grenzen', () => {
  it('gelten über callLimit und liegen unter der allgemeinen Grenze', () => {
    for (const [k, v] of Object.entries(CLAIM_CALL_LIMITS)) {
      expect(callLimit(k)).toBe(v)
      expect(v).toBeLessThan(40)
      expect(k).toBe(k.toLowerCase())
    }
    expect(CALL_LIMITS.towerfight).toBe(8)
  })
})
