import { describe, it, expect } from 'vitest'
import { shouldReload } from './updateRule'
describe('Selbst-Aktualisierung', () => {
  it('lädt nur bei anderer Build-Nummer neu', () => {
    expect(shouldReload('a', 'a', null, false)).toBe(false)
    expect(shouldReload('a', undefined, null, false)).toBe(false)
    expect(shouldReload('a', 'b', null, false)).toBe(true)
  })
  it('wartet, wenn gerade etwas Wichtiges läuft', () => { expect(shouldReload('a', 'b', null, true)).toBe(false) })
  it('lädt nie zweimal für dieselbe Nummer (keine Schleife)', () => { expect(shouldReload('a', 'b', 'b', false)).toBe(false) })
})
