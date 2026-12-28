import { describe, it, expect } from 'vitest'
import { storyBlock } from './storyBlock'
import { nextColonySlotHerz, herzForColonySlot, colonySlots } from './colonies'

describe('versteckte Hürden der Story', () => {
  it('dritte Kolonie: Hinweis auf Kolossherz 14', () => {
    const b = storyBlock('Besitze 3 gezähmte Kolonien.', 12, 2, 0)
    expect(b?.herz).toBe(14)
    expect(b?.text).toContain('Kolossherz 14')
  })
  it('kein Hinweis, wenn der Platz schon offen ist oder das Ziel erfüllt', () => {
    expect(storyBlock('Besitze 3 gezähmte Kolonien.', 14, 2, 0)).toBeNull()
    expect(storyBlock('Besitze 3 gezähmte Kolonien.', 12, 3, 0)).toBeNull()
  })
  it('Außenposten: zwei Posten erst ab Kolossherz 9', () => {
    expect(storyBlock('Betreibe zwei Außenposten in den Gürteln.', 8, 1, 1)?.herz).toBe(9)
    expect(storyBlock('Betreibe zwei Außenposten in den Gürteln.', 9, 1, 1)).toBeNull()
  })
  it('Platzstufen passen zu colonySlots', () => {
    for (let n = 1; n <= 4; n++) { const h = herzForColonySlot(n)!; expect(colonySlots(h)).toBe(n); expect(colonySlots(h - 1)).toBe(n - 1) }
    expect(nextColonySlotHerz(12)).toBe(14)
    expect(nextColonySlotHerz(18)).toBeNull()
  })
})
