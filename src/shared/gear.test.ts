import { describe, expect, it } from 'vitest'
import {
  ACTIVE_DAY, DROPS, GEAR_SLOTS, INV_MAX, LV_CAP, TIER_MAX, bumpGearDay, canAfford, dayCount, dayFactor, enhanceCost, forgeCost, gearBonus, gearPct, levelCap, rollDrop, salvageValue, setBonusPct, simulatePacing,
  type GearItem, type Worn,
} from './gear'
import { heroMult, respecCost, activeCount, recruitedCount } from './heroes'

const lcg = (seed: number) => { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 } }
const full = (tier: number, lv: number): Worn => Object.fromEntries(GEAR_SLOTS.map((s, i) => [s, { id: `x${i}`, slot: s, tier, lv } satisfies GearItem])) as Worn

describe('Ausrüstung: Werte', () => {
  it('höhere Seltenheit ist nie schwächer als die volle Stufe der vorigen', () => {
    for (let t = 0; t < TIER_MAX; t++) expect(gearPct({ tier: t + 1, lv: LV_CAP[t] })).toBeGreaterThanOrEqual(gearPct({ tier: t, lv: LV_CAP[t] }))
  })
  it('Satzbonus steigt mit Seltenheit und Vollständigkeit', () => {
    expect(setBonusPct(undefined)).toBe(0)
    expect(setBonusPct(full(1, 0))).toBe(0)
    expect(setBonusPct(full(2, 0))).toBe(3)
    expect(setBonusPct(full(5, 0))).toBe(8)
    const three: Worn = { kompass: { id: 'a', slot: 'kompass', tier: 2, lv: 0 }, harpune: { id: 'b', slot: 'harpune', tier: 2, lv: 0 }, siegel: { id: 'c', slot: 'siegel', tier: 3, lv: 0 } }
    expect(setBonusPct(three)).toBe(2)
  })
  it('Siegel stärkt den Hauptwert des Kommandanten', () => {
    const w: Worn = { siegel: { id: 'a', slot: 'siegel', tier: 3, lv: 0 } }
    expect(gearBonus(w, 'cargo', 'cargo')).toBeGreaterThan(0)
    expect(gearBonus(w, 'cargo', 'attack')).toBe(0)
  })
  it('volles Rot bleibt in einem vertretbaren Rahmen', () => {
    const w = full(5, LV_CAP[5])
    for (const s of ['attack', 'speed', 'cargo', 'hull'] as const) expect(gearBonus(w, 'attack', s)).toBeLessThan(0.7)
  })
  it('heroMult nutzt die Ausrüstung und bleibt ohne sie unverändert', () => {
    const base = heroMult('ass', { xp: 0 }, 'attack')
    expect(heroMult('ass', { xp: 0, gear: undefined }, 'attack')).toBe(base)
    expect(heroMult('ass', { xp: 0, gear: full(3, 10) }, 'attack')).toBeGreaterThan(base)
    expect(heroMult('ass', 5, 'attack')).toBe(heroMult('ass', { xp: 5 }, 'attack'))
  })
})

describe('Ausrüstung: Kosten', () => {
  it('Verstärken endet an der Höchststufe, dann kann geschmiedet werden', () => {
    for (let t = 0; t <= TIER_MAX; t++) {
      expect(enhanceCost({ tier: t, lv: levelCap(t) })).toBeNull()
      expect(enhanceCost({ tier: t, lv: 0 })).not.toBeNull()
      if (t < TIER_MAX) { expect(forgeCost({ tier: t, lv: levelCap(t) })).not.toBeNull(); expect(forgeCost({ tier: t, lv: 0 })).toBeNull() } else expect(forgeCost({ tier: t, lv: levelCap(t) })).toBeNull()
    }
  })
  it('Kosten wachsen mit Stufe und Seltenheit', () => {
    expect(enhanceCost({ tier: 0, lv: 9 })!.schrott).toBeGreaterThan(enhanceCost({ tier: 0, lv: 0 })!.schrott)
    expect(enhanceCost({ tier: 4, lv: 40 })!.schrott).toBeGreaterThan(enhanceCost({ tier: 1, lv: 10 })!.schrott)
    expect(forgeCost({ tier: 4, lv: 50 })!.essenz).toBeGreaterThan(forgeCost({ tier: 2, lv: 30 })!.essenz)
  })
  it('canAfford prüft jedes Material', () => {
    expect(canAfford({ schrott: 10, kern: 0 }, { schrott: 5, kern: 1, essenz: 0, prisma: 0 })).toBe(false)
    expect(canAfford({ schrott: 10, kern: 1 }, { schrott: 5, kern: 1, essenz: 0, prisma: 0 })).toBe(true)
    expect(canAfford({}, null)).toBe(true)
  })
  it('Zerlegen gibt etwas, aber weniger als hineingeflossen ist', () => {
    const a = salvageValue({ tier: 0, lv: 0 }), b = salvageValue({ tier: 2, lv: 20 })
    expect(a.schrott).toBeGreaterThan(0)
    expect(b.schrott).toBeGreaterThan(a.schrott)
    expect(b.essenz).toBeGreaterThan(0)
  })
})

describe('Ausrüstung: Beute', () => {
  it('ist bei gleichem Zufall gleich und enthält immer Schrott', () => {
    const a = rollDrop('raid', 0.5, lcg(7)), b = rollDrop('raid', 0.5, lcg(7))
    expect(a).toEqual(b)
    expect(a.mats.schrott).toBeGreaterThan(0)
  })
  it('Tagesabschlag sinkt stufenweise', () => {
    expect(dayFactor(0)).toBe(1)
    expect(dayFactor(8)).toBeLessThan(1)
    expect(dayFactor(30)).toBeLessThan(dayFactor(14))
    expect(dayFactor(1000)).toBeGreaterThan(0)
  })
  it('Zähler zählt nur am selben Tag weiter', () => {
    expect(dayCount(undefined, 'a')).toBe(0)
    const d = bumpGearDay({ day: { d: 'a', n: 3 } }, 'a')
    expect(d.n).toBe(4)
    expect(bumpGearDay({ day: { d: 'a', n: 3 } }, 'b').n).toBe(1)
  })
  it('Stücke fallen nur bis Blau, nie Lila oder höher', () => {
    const rng = lcg(11)
    for (let i = 0; i < 3000; i++) for (const p of rollDrop('dive', 1, rng).pieces) expect(p.tier).toBeLessThanOrEqual(2)
  })
  it('seltene Quellen liefern mehr Essenz als Splitterjagd', () => {
    const rng = lcg(3)
    const avg = (src: 'dive' | 'minigame') => { let n = 0; for (let i = 0; i < 4000; i++) n += rollDrop(src, 0, rng).mats.essenz ?? 0; return n / 4000 }
    expect(avg('dive')).toBeGreaterThan(avg('minigame') * 5)
  })
  it('Lagerplatz ist begrenzt', () => { expect(INV_MAX).toBeGreaterThanOrEqual(24); expect(Object.keys(DROPS).length).toBe(8) })
})

describe('Ausrüstung: Tempo (Simulation)', () => {
  const median = (o: Parameters<typeof simulatePacing>[1], k: 'gold' | 'red') => { const r = Array.from({ length: 9 }, (_, i) => simulatePacing(lcg(100 + i), o)[k]).sort((a, b) => a - b); return r[4] }
  it('aktive Spieler (6 Funde am Tag, Tauchgang alle 4 Tage, Wochenmission): Gold in Monaten, Rot in rund einem Jahr', () => {
    const o = { events: ACTIVE_DAY, dive: 4, weekly: 7 }
    const gold = median(o, 'gold'), red = median(o, 'red')
    expect(gold).toBeGreaterThan(70); expect(gold).toBeLessThan(160)
    expect(red).toBeGreaterThan(280); expect(red).toBeLessThan(520)
  })
  it('alle sechs Plätze sind nach wenigen Wochen belegt', () => {
    expect(simulatePacing(lcg(5), { dive: 4, weekly: 7 }).first).toBeLessThan(40)
  })
  it('Kommandanten zählen', () => {
    expect(activeCount({ ass: { xp: 0 }, navi: { xp: 0, bench: true } })).toBe(1)
    expect(recruitedCount({ ass: { xp: 0 }, navi: { xp: 0, bench: true } })).toBe(2)
    expect(respecCost(10).splitter).toBeGreaterThan(respecCost(1).splitter)
  })
})
