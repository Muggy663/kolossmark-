import { describe, it, expect } from 'vitest'
import { BUILDING_KEYS, newPlayerState, type BuildingKey } from './economy'
import { GENE_KEYS, type GeneKey } from './genome'
import { UNITS, UNIT_KEYS } from './units'
import { buildingTarget, geneTarget, unitTarget, requirementChain, requirementsMet, isGeneKey, type ReqState, type ReqTarget } from './requirements'

const fresh = (): ReqState => { const s = newPlayerState(0); return { buildings: { ...s.buildings }, genes: { ...s.genes } } }

/** Spielt die Kette nach: Jeder Schritt muss zu seiner Zeit erlaubt sein, am Ende muss das Ziel frei sein. */
function replay(state: ReqState, target: ReqTarget) {
  const chain = requirementChain(state, target)
  const s: ReqState = { buildings: { ...state.buildings }, genes: { ...state.genes } }
  for (const step of chain) {
    const cur = (isGeneKey(step.key) ? s.genes[step.key] : s.buildings[step.key]) ?? 0
    expect(cur, `${step.key} startet bei ${cur}`).toBe(step.from)
    // Jede einzelne Stufe des Schritts braucht ihre Voraussetzungen schon erfüllt
    for (let lv = step.from + 1; lv <= step.to; lv++) {
      const t = step.kind === 'gene' ? geneTarget(step.key as GeneKey, lv) : buildingTarget(step.key as BuildingKey, lv)
      const m = requirementsMet(s, t)
      // innerhalb eines zusammengefassten Schritts darf nur die eigene Vorstufe fehlen
      const foreign = m.missing.filter((x) => x.key !== step.key)
      expect(foreign.map((x) => `${x.key}${x.level}`), `${step.key} Stufe ${lv}`).toEqual([])
      if (isGeneKey(step.key)) s.genes[step.key] = lv; else s.buildings[step.key] = lv
    }
  }
  return { chain, final: requirementsMet(s, target) }
}

describe('Weg zum Ziel', () => {
  it('ist leer, wenn nichts fehlt', () => {
    const s = fresh()
    expect(requirementChain(s, buildingTarget('erzbohrer', 1))).toEqual([])
    s.buildings.werft = 1
    expect(requirementChain(s, unitTarget('jaeger'))).toEqual([])
  })
  it('löst eine einfache Kette in der richtigen Reihenfolge auf', () => {
    const s = fresh()
    const { chain, final } = replay(s, buildingTarget('plasmazapfer', 1))
    expect(chain.length).toBeGreaterThan(0)
    expect(final.ok).toBe(true)
  })
  it('enthält tiefe Ketten über Gebäude und Gene', () => {
    const s = fresh()
    const { chain, final } = replay(s, buildingTarget('warpkern', 5))
    expect(final.ok).toBe(true)
    expect(chain.some((c) => c.kind === 'gene')).toBe(true)
    expect(chain.some((c) => c.kind === 'building')).toBe(true)
  })
  it('fasst aufeinanderfolgende Stufen desselben Eintrags zusammen', () => {
    const { chain } = replay(fresh(), buildingTarget('erzbohrer', 12))
    for (let i = 1; i < chain.length; i++) expect(chain[i].key === chain[i - 1].key).toBe(false)
  })
  it('lässt Vorhandenes weg', () => {
    const s = fresh()
    const all = requirementChain(s, buildingTarget('lager', 6))
    s.buildings.plasmazapfer = 3
    s.buildings.kristallsieb = 8
    s.buildings.erzbohrer = 5
    const less = requirementChain(s, buildingTarget('lager', 6))
    expect(less.length).toBeLessThanOrEqual(all.length)
    expect(less.some((c) => c.key === 'erzbohrer' && c.to <= 5)).toBe(false)
  })
  it('beachtet Brutwerft und Gen einer Einheit', () => {
    const s = fresh()
    const k = UNIT_KEYS.find((u) => UNITS[u].gene && UNITS[u].werft >= 3)!
    const { chain, final } = replay(s, unitTarget(k))
    expect(chain.some((c) => c.key === 'werft')).toBe(true)
    expect(chain.some((c) => c.kind === 'gene')).toBe(true)
    expect(final.ok).toBe(true)
  })
  it('jedes Gebäude und jedes Gen ist aus dem Nichts auflösbar (Zielstufe mittel)', () => {
    for (const b of BUILDING_KEYS) {
      for (const lv of [3, 8, 15]) {
        const { final } = replay(fresh(), buildingTarget(b, lv))
        expect(final.ok, `${b} ${lv}`).toBe(true)
      }
    }
    for (const g of GENE_KEYS) {
      const { final } = replay(fresh(), geneTarget(g, 5))
      expect(final.ok, `Gen ${g}`).toBe(true)
    }
  })
  it('bricht Ketten nicht endlos ab (Obergrenze)', () => {
    const chain = requirementChain(fresh(), buildingTarget('nervenzentrum', 24), 10)
    expect(chain.length).toBeLessThanOrEqual(10)
  })
})

describe('Weg zum Ziel: Hilfen', () => {
  it('nextStep liefert den ersten Schritt oder null', async () => {
    const { nextStep, stepText } = await import('./requirements')
    const s = fresh()
    const chain = requirementChain(s, buildingTarget('warpkern', 5))
    expect(nextStep(s, buildingTarget('warpkern', 5))).toEqual(chain[0])
    s.buildings.erzbohrer = 1
    expect(nextStep(s, buildingTarget('erzbohrer', 1))).toBeNull()
    expect(stepText({ name: 'Lagerhalle', from: 1, to: 3 })).toBe('Lagerhalle 1 \u2192 3')
  })
})