import { describe, it, expect } from 'vitest'
import { emptyShips } from './units'
import { newPlayerState } from './economy'
import {
  chanceWords, lossWords, estimateOutlook, recommendFraction, scaleShips, cargoTopUp, tameMissing,
  sortFleets, groupFleets, fleetGroup, recallEta, lootCarried, reportTotals, matchesResult, type FleetLike,
} from './r2fleet'

const genes = newPlayerState(0).genes
const F = (id: string, o: Partial<FleetLike> = {}): FleetLike => ({ id, status: 'outbound', mission: 'attack', nextAt: 1000, launchAt: 0, ships: { jaeger: 1 }, ...o })

describe('Kampfvorschau in Worten', () => {
  it('ordnet Chancen in Stufen ein', () => {
    expect(chanceWords(1).tone).toBe('great')
    expect(chanceWords(0.8).tone).toBe('good')
    expect(chanceWords(0.5).tone).toBe('open')
    expect(chanceWords(0.3).tone).toBe('risky')
    expect(chanceWords(0.05).tone).toBe('hopeless')
  })
  it('beschreibt Verluste', () => {
    expect(lossWords(0)).toBe('kaum Verluste')
    expect(lossWords(0.1)).toBe('geringe Verluste')
    expect(lossWords(0.3)).toBe('spürbare Verluste')
    expect(lossWords(0.6)).toBe('hohe Verluste')
    expect(lossWords(0.9)).toBe('fast die ganze Flotte verloren')
  })
  it('liefert ohne Flotte oder ohne Abwehr feste Werte', () => {
    expect(estimateOutlook(emptyShips(), genes, { stachel: 5 })).toEqual({ chance: 0, lossShare: 0, lostShips: 0 })
    expect(estimateOutlook({ ...emptyShips(), jaeger: 10 }, genes, {})).toEqual({ chance: 1, lossShare: 0, lostShips: 0 })
  })
  it('große Übermacht gewinnt mit wenig Verlust, Unterlegenheit verliert viel', () => {
    const strong = estimateOutlook({ ...emptyShips(), jaeger: 400 }, genes, { jaeger: 5 })
    expect(strong.chance).toBeGreaterThan(0.9)
    expect(strong.lossShare).toBeLessThan(0.1)
    const weak = estimateOutlook({ ...emptyShips(), jaeger: 5 }, genes, { jaeger: 400 })
    expect(weak.chance).toBeLessThan(0.1)
    expect(weak.lossShare).toBeGreaterThan(0.8)
    expect(weak.lostShips).toBeGreaterThan(3)
  })
  it('Kennzahlen bleiben im gültigen Bereich', () => {
    const o = estimateOutlook({ ...emptyShips(), jaeger: 30 }, genes, { jaeger: 30 })
    expect(o.chance).toBeGreaterThanOrEqual(0); expect(o.chance).toBeLessThanOrEqual(1)
    expect(o.lossShare).toBeGreaterThanOrEqual(0); expect(o.lossShare).toBeLessThanOrEqual(1)
  })
})

describe('Schnellwahl', () => {
  it('findet den kleinsten ausreichenden Anteil', () => {
    expect(recommendFraction((f) => f, 0.5)).toEqual({ share: 0.5, chance: 0.5, reached: true })
    expect(recommendFraction((f) => f * 0.5, 0.8)).toEqual({ share: 1, chance: 0.5, reached: false })
  })
  it('rundet Anteile auf und deckelt beim Bestand', () => {
    const have = { ...emptyShips(), jaeger: 7, wespe: 0 }
    expect(scaleShips(have, ['jaeger', 'wespe'], 0.1)).toEqual({ jaeger: 1, wespe: 0 })
    expect(scaleShips(have, ['jaeger'], 1)).toEqual({ jaeger: 7 })
    expect(scaleShips(have, ['jaeger'], 0)).toEqual({ jaeger: 0 })
  })
  it('ergänzt Laderaum erst mit Frachtern, dann Tragwalen', () => {
    const have = { ...emptyShips(), jaeger: 10, frachter: 2, tragwal: 3 }
    const a = cargoTopUp(have, { jaeger: 10 }, 3000)
    expect(a.frachter).toBeGreaterThanOrEqual(1)
    expect(a.tragwal ?? 0).toBeGreaterThanOrEqual(0)
    const b = cargoTopUp(have, { jaeger: 10 }, 20000)
    expect(b.frachter).toBe(2)
    expect(b.tragwal).toBe(3)
    expect(cargoTopUp(have, { jaeger: 10 }, 0)).toEqual({ jaeger: 10 })
  })
})

describe('Zähmen', () => {
  const cost = { res: { erz: 100, kristall: 50, plasma: 20 }, splitter: 8, perlen: 3 }
  it('nennt fehlende Posten', () => {
    expect(tameMissing({ res: { erz: 100, kristall: 50, plasma: 20 }, goods: { splitter: 8, perlen: 3 } }, cost)).toEqual([])
    expect(tameMissing({ res: { erz: 60, kristall: 50, plasma: 0 }, goods: { splitter: 5, perlen: 3 } }, cost))
      .toEqual([{ key: 'erz', need: 40 }, { key: 'plasma', need: 20 }, { key: 'splitter', need: 3 }])
  })
})

describe('Flottenliste', () => {
  const list = [
    F('a', { nextAt: 500, mission: 'scout', ships: { spaeher: 3 } }),
    F('b', { nextAt: 300, status: 'returning', ships: { jaeger: 5 } }),
    F('c', { nextAt: 900, ships: { jaeger: 50 } }),
    F('d', { nextAt: 100, status: 'stationed', mission: 'defend', ships: { jaeger: 2 } }),
  ]
  it('ordnet Aufträge Gruppen zu', () => {
    expect(fleetGroup(list[0])).toBe('scout')
    expect(fleetGroup(list[1])).toBe('returning')
    expect(fleetGroup(list[3])).toBe('stationed')
    expect(fleetGroup(F('x', { mission: undefined }))).toBe('attack')
    expect(fleetGroup(F('x', { mission: 'expedition' }))).toBe('expedition')
  })
  it('sortiert nach Ankunft mit Stationierten am Ende, ohne die Liste zu verändern', () => {
    expect(sortFleets(list, 'arrival').map((f) => f.id)).toEqual(['b', 'a', 'c', 'd'])
    expect(list.map((f) => f.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('sortiert nach Auftrag und Größe', () => {
    expect(sortFleets(list, 'mission').map((f) => f.id)).toEqual(['c', 'a', 'b', 'd'])
    expect(sortFleets(list, 'size').map((f) => f.id)).toEqual(['c', 'b', 'a', 'd'])
  })
  it('gruppiert in fester Reihenfolge ohne leere Gruppen', () => {
    expect(groupFleets(list).map((g) => g.key)).toEqual(['attack', 'scout', 'returning', 'stationed'])
  })
  it('schätzt die Heimkehr nach dem Umkehren', () => {
    expect(recallEta(F('x', { launchAt: 1000 }), 4000)).toBe(7000)
    expect(recallEta(F('x', { status: 'returning' }), 4000)).toBeNull()
    expect(recallEta(F('x', { launchAt: 9000 }), 4000)).toBe(4000)
  })
  it('summiert die heimkehrende Beute', () => {
    const l = [F('a', { status: 'returning', loot: { erz: 10, kristall: 5, plasma: 1 } }), F('b', { loot: { erz: 99, kristall: 0, plasma: 0 } }), F('c', { status: 'returning', loot: null })]
    expect(lootCarried(l)).toBe(16)
  })
})

describe('Berichte', () => {
  it('summiert Kämpfe', () => {
    const t = reportTotals([
      { cls: 'win', loot: 100, lost: 5, foeLost: 20 },
      { cls: 'loss', loot: 0, lost: 30, foeLost: 4 },
      { cls: 'win', loot: 50, lost: 1, foeLost: 9 },
    ])
    expect(t).toEqual({ battles: 3, win: 2, loss: 1, draw: 0, loot: 150, lost: 36, foeLost: 33 })
  })
  it('filtert nach Ergebnis', () => {
    expect(matchesResult('any', null)).toBe(true)
    expect(matchesResult('win', 'win')).toBe(true)
    expect(matchesResult('win', 'loss')).toBe(false)
    expect(matchesResult('loss', null)).toBe(false)
  })
})
