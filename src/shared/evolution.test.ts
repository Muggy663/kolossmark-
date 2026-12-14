import { describe, expect, it } from 'vitest'
import { evolutionOf, formLabel, rebirthMult } from './evolution'
import { produce, newPlayerState } from './economy'
import { generateSystem, makePlayerColossus, WORLD_SEED, HOUR } from './world'

describe('Koloss-Evolution', () => {
  it('Gestalt nach dem stärksten Zweig', () => {
    expect(evolutionOf({}).form).toBe('jung')
    expect(evolutionOf({ panzerhaut: 3, klingenkiefer: 3 })).toEqual({ form: 'kampf', stage: 1 })
    expect(evolutionOf({ stoffwechsel: 20 }).form).toBe('bergbau')
    expect(evolutionOf({ stoffwechsel: 20 }).stage).toBe(2)
    expect(formLabel('kampf', 3)).toBe('Dornenkoloss III')
  })
  it('Wiedergeburt erhöht die Produktion dauerhaft (höchstens +50 %)', () => {
    expect(rebirthMult(0)).toBe(1)
    expect(rebirthMult(2)).toBeCloseTo(1.2)
    expect(rebirthMult(99)).toBe(1.5)
    const c = makePlayerColossus(0, 'x', 'X', 'X'), b = generateSystem(WORLD_SEED).belts
    const s = { ...newPlayerState(0), boostUntil: 0 }
    expect(produce({ ...s, rebirths: 1 }, c, b, 0, HOUR).erz / produce(s, c, b, 0, HOUR).erz).toBeCloseTo(1.1, 2)
  })
})
