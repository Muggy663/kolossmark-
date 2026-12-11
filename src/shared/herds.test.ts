import { describe, it, expect } from 'vitest'
import { resonanceFactor, alliesInRange, roleOf, RESONANCE_PER_ALLY, RESONANCE_MAX_ALLIES, HERD_TAG_RE } from './herds'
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
