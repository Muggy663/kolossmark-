import { describe, it, expect, beforeEach } from 'vitest'
import { tickDelay, countTick, ticksPerMinute, resetTicks } from './r8tick'

describe('tickDelay', () => {
  it('versteckt: anhalten', () => {
    expect(tickDelay({ hidden: true, saver: false, idleMs: 0 })).toBe(Infinity)
    expect(tickDelay({ hidden: true, saver: true, idleMs: 999999 })).toBe(Infinity)
  })
  it('normal: jede Sekunde, auch im Leerlauf (Countdowns bleiben genau)', () => {
    expect(tickDelay({ hidden: false, saver: false, idleMs: 0 })).toBe(1000)
    expect(tickDelay({ hidden: false, saver: false, idleMs: 600_000 })).toBe(1000)
  })
  it('Sparmodus: 2 s, nach 3 Minuten Ruhe 5 s', () => {
    expect(tickDelay({ hidden: false, saver: true, idleMs: 1000 })).toBe(2000)
    expect(tickDelay({ hidden: false, saver: true, idleMs: 180_001 })).toBe(5000)
  })
})

describe('Taktzaehler', () => {
  beforeEach(() => resetTicks())
  it('zaehlt nur die letzte Minute', () => {
    countTick(1000); countTick(30_000); countTick(70_000)
    expect(ticksPerMinute(70_000)).toBe(2)
    expect(ticksPerMinute(200_000)).toBe(0)
  })
})
