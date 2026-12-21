import { describe, expect, it } from 'vitest'
import {
  cost, baseProduction, newPlayerState, startBuild, replicate, replicatorQuote, replicatorRate, replicatorMax,
  warpSpeed, tractorCargo, deflectorShare, vaultSafe, lootableRes, holoBreed, relayResearch, TECH_BUILDINGS, BUILDING_UNLOCK, orderUnits,
  type BuildingKey, type PlayerState,
} from './economy'
import { BRANCHES, GENES, geneUnlocked, speedMult, attackMult, cargoMult } from './genome'

/** Typischer Ausbaupfad je Kolossherz-Stufe. */
function path(H: number): Partial<Record<BuildingKey, number>> {
  return {
    nervenzentrum: H, erzbohrer: H * 2 + 1, kristallsieb: H * 2, plasmazapfer: Math.max(0, H * 2 - 2),
    lager: H, werft: H, genlabor: Math.ceil(H / 2), heilnest: Math.max(0, H - 4), sonar: Math.max(0, H - 4),
  }
}

describe('Rohstoff-Gleichgewicht', () => {
  it('Gebäude verlangen etwa so viel Erz je Kristall, wie produziert wird', () => {
    for (const H of [3, 4, 5, 6, 8]) {
      const tot = { erz: 0, kristall: 0 }
      for (const [b, L] of Object.entries(path(H)) as [BuildingKey, number][]) for (let l = 1; l <= L; l++) { const c = cost(b, l); tot.erz += c.erz; tot.kristall += c.kristall }
      const p = baseProduction({ ...newPlayerState(0).buildings, ...path(H) } as PlayerState['buildings'])
      const demand = tot.erz / tot.kristall, supply = p.erz / p.kristall
      // Früher: Bedarf 3,6 : 1 bei Produktion 1,8 : 1 → riesiger Kristallüberschuss
      expect(demand).toBeGreaterThan(supply * 0.7)
      expect(demand).toBeLessThan(supply * 1.3)
    }
  })
})

describe('Sternenfahrer-Technik', () => {
  it('Technik-Gebäude brauchen Kolossherz und Vorgänger', () => {
    const s = newPlayerState(0)
    s.res = { erz: 1e7, kristall: 1e7, plasma: 1e7 }
    expect(startBuild(s, 'replikator', 0)).toBe('locked')
    s.buildings.nervenzentrum = 3
    expect(startBuild(s, 'replikator', 0)).toBe('req')
    s.buildings.kristallsieb = 5; s.buildings.genlabor = 2
    expect(typeof startBuild(s, 'replikator', 0)).toBe('object')
    for (const b of TECH_BUILDINGS) expect(BUILDING_UNLOCK[b]).toBeGreaterThanOrEqual(3)
  })
  it('Replikator wandelt mit Verlust und Mengengrenze', () => {
    const s = newPlayerState(0)
    s.res = { erz: 0, kristall: 20000, plasma: 0 }
    expect(replicate(s, 'kristall', 'erz', 1000)).toBe('level')
    s.buildings.replikator = 2
    expect(replicate(s, 'kristall', 'kristall', 1000)).toBe('same')
    expect(replicate(s, 'kristall', 'erz', replicatorMax(2) + 1)).toBe('amount')
    const r = replicate(s, 'kristall', 'erz', 1000) as PlayerState
    expect(r.res.kristall).toBe(19000)
    expect(r.res.erz).toBe(Math.floor(1000 * 1.6 * replicatorRate(2)))
    expect(replicatorRate(50, { replikatormatrix: 10 })).toBe(0.78)
    expect(replicatorQuote(1, {}, 'erz', 'plasma', 300)).toBe(Math.floor(100 * 0.62))
  })
  it('Effekte der Gebäude', () => {
    expect(warpSpeed(4)).toBeCloseTo(1.2)
    expect(tractorCargo(5)).toBeCloseTo(1.3)
    expect(deflectorShare(20)).toBe(0.4)
    expect(holoBreed(0)).toBe(1)
    expect(relayResearch(2)).toBeCloseTo(0.9025)
    const s = newPlayerState(0)
    s.buildings.werft = 1; s.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }
    const a = orderUnits(s, 'jaeger', 1, 0) as PlayerState
    const b = orderUnits({ ...s, buildings: { ...s.buildings, holokammer: 5 } }, 'jaeger', 1, 0) as PlayerState
    expect(b.unitQueue[0].unitMs).toBeLessThan(a.unitQueue[0].unitMs)
  })
  it('Technik-Zweig im Forschungsbaum', () => {
    const br = BRANCHES.find((b) => b.key === 'technik')!
    expect(br.genes).toContain('warpfeld')
    for (const g of br.genes) expect(GENES[g].branch).toBe('technik')
    expect(geneUnlocked('phaser', {})).toBe(false)
    expect(geneUnlocked('phaser', { warpfeld: 2 })).toBe(true)
    expect(speedMult({ warpfeld: 5 })).toBeCloseTo(1.3)
    expect(attackMult({ phaser: 2 })).toBeCloseTo(1.1)
    expect(cargoMult({ traktorfokus: 5 })).toBeCloseTo(1.4)
  })
})

describe('Schwarmhangar', () => {
  it('begrenzt die Zucht von Schiffen, nicht von T�rmen', async () => {
    const { orderUnits, hangarCapacity, hangarUsed, shipSpace } = await import('./economy')
    const s = newPlayerState(0)
    s.buildings.werft = 3; s.res = { erz: 1e8, kristall: 1e8, plasma: 1e8 }
    s.ships.jaeger = hangarCapacity(0) - 2
    expect(orderUnits(s, 'jaeger', 2, 0)).not.toBe('hangar')
    expect(orderUnits(s, 'jaeger', 3, 0)).toBe('hangar')
    expect(orderUnits(s, 'jaeger', 1, 0, 1, { jaeger: 5 })).toBe('hangar')   // unterwegs z�hlt mit
    expect(typeof orderUnits(s, 'stachel', 50, 0)).toBe('object')            // T�rme brauchen keinen Platz
    expect(typeof orderUnits({ ...s, buildings: { ...s.buildings, hangar: 2 } }, 'jaeger', 100, 0)).toBe('object')
    expect(shipSpace('leviathan')).toBeGreaterThan(shipSpace('lanze'))
    expect(hangarUsed({ ships: { ...s.ships }, unitQueue: [] })).toBe(hangarCapacity(0) - 2)
  })
})

describe('Tresorkammer', () => {
  it('sichert eine feste Menge, das Deflektorgitter einen Anteil vom Rest', () => {
    expect(vaultSafe(0)).toBe(0)
    expect(vaultSafe(1)).toBe(1800)
    const r = lootableRes({ erz: 10_000, kristall: 1_000, plasma: 0 }, { tresor: 1, deflektor: 4 })
    expect(r.erz).toBeCloseTo((10_000 - 1800) * 0.8)
    expect(r.kristall).toBe(0)
    expect(r.plasma).toBe(0)
    // Ohne Tresor und Deflektor ist alles plünderbar
    expect(lootableRes({ erz: 500, kristall: 400, plasma: 300 }, {})).toEqual({ erz: 500, kristall: 400, plasma: 300 })
  })
})
