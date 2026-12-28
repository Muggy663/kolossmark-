import { describe, it, expect } from 'vitest'
import {
  colonyBreedMult, colonyStorageBonus, colonyTradeMult, colonySonarMult, colonyModuleBlock, colonyOutput, cleanColonyName, COLONY_MODULE_KEYS, type Colony,
} from './colonies'
import { capacity, storeCap, newPlayerState } from './economy'
import { colonyFreeSlots, colonyWhere, colonyEmpireEffects, colonyEmpireCapped, COLONY_EMPIRE_KEYS, COLONY_PRODUCER_KEYS } from './k1colony'
import { generateSystem, WORLD_SEED } from './world'

const col = (modules: Colony['modules'] = {}, level = 5): Colony => ({ id: 'w1', name: 'Test', level, tier: 1, tamedAt: 0, modules })

describe('Kolonie-Gebäude (k1)', () => {
  it('ohne neue Gebäude bleiben alle Faktoren neutral', () => {
    const l = [col({ erzader: 2 })]
    expect(colonyBreedMult(l)).toBe(1)
    expect(colonyStorageBonus(l)).toBe(0)
    expect(colonyTradeMult(l)).toBe(1)
    expect(colonySonarMult(l)).toBe(1)
    expect(colonyBreedMult(undefined)).toBe(1)
  })
  it('alte Module liefern unverändert dieselbe Förderung', () => {
    expect(colonyOutput({ level: 3, tier: 1, modules: { erzader: 2 } }).erz).toBe(Math.round(260 * 3 * Math.pow(1.12, 3) * 1.25 * 1.5))
  })
  it('Brutstation: −2 % je Stufe, höchstens −15 %', () => {
    expect(colonyBreedMult([col({ brutstation: 3 })])).toBeCloseTo(0.94)
    expect(colonyBreedMult([col({ brutstation: 5 }), col({ brutstation: 5 })])).toBeCloseTo(0.85)
  })
  it('Speicherkammer: +1.000 je Stufe, summiert über Kolonien', () => {
    expect(colonyStorageBonus([col({ speicherkammer: 2 }), col({ speicherkammer: 1 })])).toBe(3000)
    const s = newPlayerState(0)
    expect(storeCap(s)).toBe(capacity(s.buildings.lager))
    s.colonies = [col({ speicherkammer: 2 })]
    expect(storeCap(s)).toBe(capacity(s.buildings.lager) + 2000)
  })
  it('Handelsposten und Sonarboje haben Obergrenzen', () => {
    expect(colonyTradeMult([col({ handelsposten: 4 })])).toBeCloseTo(1.04)
    expect(colonyTradeMult([col({ handelsposten: 5 }), col({ handelsposten: 5 }), col({ handelsposten: 5 })])).toBeCloseTo(1.1)
    expect(colonySonarMult([col({ sonarboje: 5 })])).toBeCloseTo(1.2)
    expect(colonySonarMult([col({ sonarboje: 5 }), col({ sonarboje: 5 }), col({ sonarboje: 5 })])).toBeCloseTo(1.4)
  })
  it('Bauplätze sind an die Kolonie-Stufe gekoppelt, auch mit neuen Gebäuden', () => {
    const c = col({ brutstation: 2, speicherkammer: 1 }, 3)
    expect(colonyFreeSlots(c)).toBe(0)
    expect(colonyModuleBlock(c, 'handelsposten')).toMatch(/Bauplätze/)
    expect(colonyModuleBlock(col({ brutstation: 2 }, 3), 'handelsposten')).toBeNull()
    expect(colonyModuleBlock(col({ brutstation: 5 }, 8), 'brutstation')).toMatch(/Höchststufe/)
  })
  it('sieben Gebäude: drei Förderer, vier Reichs-Gebäude', () => {
    expect(COLONY_MODULE_KEYS).toHaveLength(7)
    expect(COLONY_PRODUCER_KEYS).toEqual(['erzader', 'kristallgarten', 'plasmaquelle'])
    expect(COLONY_EMPIRE_KEYS).toEqual(['brutstation', 'speicherkammer', 'handelsposten', 'sonarboje'])
  })
  it('Anzeige-Helfer', () => {
    const e = colonyEmpireEffects([col({ brutstation: 3, handelsposten: 2 })])
    expect(e.breedPct).toBe(6)
    expect(e.tradePct).toBe(2)
    expect(colonyEmpireCapped([col({ brutstation: 8 })], 'brutstation')).toBe(true)
    expect(colonyEmpireCapped([col({ brutstation: 2 })], 'brutstation')).toBe(false)
  })
  it('Bahn: Position für bekannten Koloss, null für unbekannten', () => {
    const w = generateSystem(WORLD_SEED).colossi[0]
    const p = colonyWhere(w.id, Date.now())
    expect(p && Number.isFinite(p.x)).toBe(true)
    expect(colonyWhere('gibtsnicht', 0)).toBeNull()
  })
  it('Umbenennen: Länge und Links', () => {
    expect(cleanColonyName('  Perlenbucht ')).toBe('Perlenbucht')
    expect(cleanColonyName('A')).toBeNull()
    expect(cleanColonyName('x'.repeat(25))).toBeNull()
    expect(cleanColonyName('besuch www.x.de')).toBeNull()
    expect(cleanColonyName(5)).toBeNull()
    expect(cleanColonyName('a<b>c')).toBe('a b c')
  })
})
