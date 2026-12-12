import { describe, it, expect } from 'vitest'
import { resonanceFactor, alliesInRange, roleOf, RESONANCE_PER_ALLY, RESONANCE_MAX_ALLIES, HERD_TAG_RE,
  herdProjectCost, herdBreedMult, herdSpeedMult, herdDailyChronit, HERD_PROJECT_KEYS } from './herds'
import { orderUnits } from './economy'
import { produce, newPlayerState } from './economy'
import { generateSystem, makePlayerColossus, HOUR, WORLD_SEED } from './world'

const T0 = Date.UTC(2025, 0, 1)
const { belts } = generateSystem(WORLD_SEED)
const me = makePlayerColossus(0, 'me', 'Ich', 'Ich')
const twin = (id: string) => ({ ...me, id })            // gleiche Bahn = immer in Reichweite
const far = { ...makePlayerColossus(1, 'far', 'Fern', 'Fern'), baseRadius: me.baseRadius + 2000 }

describe('Schwarmresonanz', () => {
  it('ohne Verbündete kein Bonus', () => {
    expect(resonanceFactor(me, [], T0)).toBe(1)
    expect(resonanceFactor(me, [far], T0)).toBe(1)
  })

  it('+5 % pro Verbündetem in Reichweite, gedeckelt', () => {
    expect(resonanceFactor(me, [twin('a')], T0)).toBeCloseTo(1 + RESONANCE_PER_ALLY)
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map(twin)
    expect(resonanceFactor(me, many, T0)).toBeCloseTo(1 + RESONANCE_PER_ALLY * RESONANCE_MAX_ALLIES)
  })

  it('der eigene Koloss zählt nicht als Verbündeter', () => {
    expect(alliesInRange(me, [me], T0)).toHaveLength(0)
  })

  it('Produktion steigt mit Verbündeten in der Nähe', () => {
    const s = newPlayerState(T0)
    const alone = produce(s, me, belts, T0, T0 + HOUR)
    const herd = produce(s, me, belts, T0, T0 + HOUR, [twin('a'), twin('b')])
    expect(herd.erz / alone.erz).toBeCloseTo(1 + 2 * RESONANCE_PER_ALLY, 5)
  })
})

describe('Herdenregeln', () => {
  it('Ränge', () => {
    const h = { leader: 'L', officers: ['O'] }
    expect(roleOf(h, 'L')).toBe('leader')
    expect(roleOf(h, 'O')).toBe('officer')
    expect(roleOf(h, 'X')).toBe('member')
  })

  it('Kürzel-Format', () => {
    expect(HERD_TAG_RE.test('NOVA')).toBe(true)
    expect(HERD_TAG_RE.test('N')).toBe(false)
    expect(HERD_TAG_RE.test('nova')).toBe(false)
    expect(HERD_TAG_RE.test('TOOLONG')).toBe(false)
  })
})

describe('Herdenprojekte', () => {
  it('Kosten steigen mit jeder Stufe', () => {
    for (const k of HERD_PROJECT_KEYS) {
      const a = herdProjectCost(k, 0), b = herdProjectCost(k, 1)
      expect(b.erz).toBeGreaterThan(a.erz)
      expect(b.kristall).toBeGreaterThan(a.kristall)
    }
  })
  it('Wirkungen ohne Herde neutral', () => {
    expect(herdBreedMult(null)).toBe(1)
    expect(herdSpeedMult(undefined)).toBe(1)
    expect(herdDailyChronit({})).toBe(0)
  })
  it('Brutverbund verkürzt die Zuchtzeit', () => {
    const s = newPlayerState(T0)
    s.buildings.werft = 1
    s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }
    const a = orderUnits(s, 'jaeger', 1, T0)
    const b = orderUnits(s, 'jaeger', 1, T0, herdBreedMult({ brutverbund: 5 }))
    if (typeof a === 'string' || typeof b === 'string') throw new Error('Zucht fehlgeschlagen')
    expect(b.unitQueue[0].unitMs).toBe(Math.round(a.unitQueue[0].unitMs * 0.8))
    expect(herdSpeedMult({ leitstrahl: 2 })).toBeCloseTo(1.08)
  })
})