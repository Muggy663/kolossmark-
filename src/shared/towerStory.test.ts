import { describe, it, expect } from 'vitest'
import { towerChapter, towerFragment, towerFragments, chapterIndex, nextFragmentFloor, towerTheme } from './towerStory'

describe('Leerenturm-Geschichte', () => {
  it('Kapitel umfassen je 10 Etagen und haben Titel und Text', () => {
    expect(chapterIndex(1)).toBe(0); expect(chapterIndex(10)).toBe(0); expect(chapterIndex(11)).toBe(1)
    for (const f of [1, 10, 11, 55, 100, 101, 250, 999]) {
      const c = towerChapter(f)
      expect(c.title.length).toBeGreaterThan(2); expect(c.parts.length).toBeGreaterThan(0)
      expect(f).toBeGreaterThanOrEqual(c.from); expect(f).toBeLessThanOrEqual(c.to)
    }
  })
  it('Fragmente gibt es nur auf jeder 5. Etage, auch weit oben', () => {
    expect(towerFragment(4)).toBeNull(); expect(towerFragment(0)).toBeNull()
    for (const f of [5, 100, 105, 500, 1235]) expect(towerFragment(f)!.parts.every((p) => p.length > 10)).toBe(true)
    expect(towerFragment(250)).toEqual(towerFragment(250))
  })
  it('freigeschaltet ist alles bis zur höchsten Etage, neueste zuerst', () => {
    expect(towerFragments(4)).toEqual([])
    expect(towerFragments(68).map((f) => f.floor).slice(0, 3)).toEqual([65, 60, 55])
    expect(towerFragments(68)).toHaveLength(13)
    expect(nextFragmentFloor(68)).toBe(70); expect(nextFragmentFloor(70)).toBe(75)
  })
  it('jenseits der handgeschriebenen Teile wechseln Kapitel und Fragmente', () => {
    const titles = new Set(Array.from({ length: 12 }, (_, i) => towerChapter(101 + i * 10).title))
    expect(titles.size).toBe(12)
    const texts = new Set(Array.from({ length: 40 }, (_, i) => towerFragment(105 + i * 5)!.parts.join(' ')))
    expect(texts.size).toBeGreaterThan(25)
    expect(towerTheme(1)).not.toEqual(towerTheme(11))
  })
})
