import { describe, it, expect } from 'vitest'
import { FOES, foeOf, foesSeen, foeFirstDepth, zoneOf, ZONES, RIFT_EVENTS, eventFor, eventOption, applyEvent, foeIntent, lossTip, forecast, MECH_TIP, FX_NAME, diveDef, diveActCount, diveMarken, usedBefore, makeSlot, playDive, playAct, recover, autopilot, powerMult, heavyShare, NPC_FOR, ROLES, BERUFUNG_ROLE, CARDS, buildPruefungParty, type Role, type Slot } from './dungeon'
import { herzMarken, herzGateOn, HERZ_MARKEN_FROM, DIVE_PUBLIC } from './herzgate'
import type { BerufungKey } from './berufung'
const party = (b: BerufungKey, pm: number): Slot[] => ROLES.map((r) => r === BERUFUNG_ROLE[b] ? makeSlot('me', 'Ich', r, { pm, berufung: b }) : makeSlot(NPC_FOR[r].id, NPC_FOR[r].name, r, { pm: Math.min(2.4, Math.max(0.85, pm * 0.85)), npc: true }))
const dumb = (slots: Slot[], n: number) => Array.from({ length: n }, () => Object.fromEntries(slots.map((s) => [s.id, { card: CARDS[s.role][0].key, ability: false }])))
const BER: BerufungKey[] = ['bollwerk', 'quellwal', 'klingenwal', 'seher']
describe('Tauchgang-Engine', () => {
  it('ist deterministisch', () => {
    const a = playDive(diveDef(2, 1), party('bollwerk', 1)), b = playDive(diveDef(2, 1), party('bollwerk', 1))
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
  it('die Prüfung (Tiefe 1) schafft der Autopilot bei jeder Stärke und mit jeder Berufung', () => {
    for (const pm of [0.85, 1, 1.5, 2, 3]) for (const b of BER) expect(playDive(diveDef(1, pm), party(b, pm)).won).toBe(true)
  })
  it('es gibt eine Tiefe, die niemand mit dem Autopiloten schafft, egal wie stark die Flotte ist', () => {
    for (const pm of [0.85, 1.5, 3]) for (const b of BER) expect(playDive(diveDef(14, pm), party(b, pm)).won).toBe(false)
  })
  it('der Gegner wächst mit der Spielerstärke mit, aber schwächer als sie selbst (Stärke lohnt sich)', () => {
    const hp = (pm: number) => diveDef(5, pm).acts[0].hp
    expect(hp(2)).toBeGreaterThan(hp(1)); expect(hp(2) / hp(1)).toBeLessThan(2)
  })
  it('Tiefen werden länger, schwerer und reicher', () => {
    expect(diveActCount(1)).toBe(3); expect(diveActCount(3)).toBe(4); expect(diveActCount(99)).toBe(8)
    expect(diveDef(6, 1).acts[0].hp).toBeGreaterThan(diveDef(2, 1).acts[0].hp)
    expect(diveMarken(10)).toBeGreaterThan(diveMarken(2))
    expect(diveDef(1, 1).reward.titel).toBe('Tiefenläufer'); expect(diveDef(5, 1).reward.titel).toBe('Tiefenmeister'); expect(diveDef(2, 1).reward.titel).toBeNull()
  })
  it('gutes Spiel schlägt planloses Spiel in den mittleren Tiefen', () => {
    const p = party('klingenwal', 1.2), def = diveDef(5, 1.2)
    const good = playDive(def, p), bad = playDive(def, p, dumb(p, def.acts.length))
    expect(good.reachedAct).toBeGreaterThanOrEqual(bad.reachedAct)
    expect(bad.won).toBe(false)
  })
  it('die Panzerphase schwächt leichte Angriffe, der Sonar-Puls hebt sie auf', () => {
    const act = diveDef(1, 1).acts[1]
    const light = party('klingenwal', 1).map((s) => ({ ...s, heavy: 0 }))
    const ord = (ab: boolean) => Object.fromEntries(light.map((s) => [s.id, { card: s.role === 'seher' ? 'stoerfeld' : CARDS[s.role][0].key, ability: ab && s.role === 'seher' }]))
    const without = playAct(light, act, ord(false)), withSonar = playAct(light, act, ord(true))
    expect(withSonar.rounds).toBeLessThan(without.rounds)
    expect(withSonar.used).toContain('seher')
  })
  it('Fähigkeiten gibt es nur einmal pro Aufladung', () => {
    const p = party('seher', 1)
    const r = playAct(p, diveDef(1, 1).acts[1], Object.fromEntries(p.map((s) => [s.id, { card: CARDS[s.role][0].key, ability: true }])), ['seher'])
    expect(r.used).not.toContain('seher')
    expect(usedBefore({ recharge: 3 }, 3, ['seher'])).toEqual([]); expect(usedBefore({ recharge: 3 }, 2, ['seher'])).toEqual(['seher'])
  })
  it('zwischen den Akten erholt sich die Gruppe', () => {
    const s = makeSlot('a', 'A', 'schaden'); s.hull = 100
    const d = makeSlot('b', 'B', 'heiler'); d.hull = 0; d.alive = false
    const [x, y] = recover([s, d])
    expect(x.hull).toBe(Math.round(100 + s.maxHull * 0.3)); expect(y.alive).toBe(true); expect(y.hull).toBe(Math.round(d.maxHull * 0.25))
  })
  it('der Autopilot wählt gültige Karten', () => {
    const def = diveDef(9, 2)
    for (const r of ROLES) for (const [i, a] of def.acts.entries()) expect(CARDS[r].map((c) => c.key)).toContain(autopilot(r as Role, a, i).card)
  })
  it('die Gruppe hat jede Rolle genau einmal und der Spieler die seiner Berufung', () => {
    const p = buildPruefungParty({ uid: 'u', name: 'U', berufung: 'quellwal', ships: { jaeger: 100 }, herz: 4 })
    expect(p.map((s) => s.role).sort()).toEqual([...ROLES].sort())
    expect(p.find((s) => s.id === 'u')!.role).toBe('heiler')
    expect(p.filter((s) => s.npc)).toHaveLength(3)
  })
  it('Flottenstärke ist begrenzt', () => {
    expect(powerMult({}, 4)).toBe(0.85); expect(powerMult({ leviathan: 100000 }, 4)).toBe(3)
    expect(heavyShare({ jaeger: 10 })).toBe(0); expect(heavyShare({ leviathan: 1 })).toBe(1)
  })
})
describe('Kolossherz und Tiefenmarken', () => {
  it('kostet erst ab Stufe 8 und wächst steil', () => {
    expect(herzMarken(HERZ_MARKEN_FROM - 1)).toBe(0)
    expect(herzMarken(8)).toBeGreaterThan(0)
    for (let l = 9; l < 40; l++) expect(herzMarken(l)).toBeGreaterThan(herzMarken(l - 1))
    expect(herzMarken(30)).toBeGreaterThan(5 * herzMarken(12))
  })
  // Seit der Freigabe (DIVE_PUBLIC) gilt die Sperre für alle Konten
  it('gilt öffentlich für alle, vorher nur für Testkonten', () => { expect(herzGateOn(true)).toBe(true); expect(herzGateOn(false)).toBe(DIVE_PUBLIC); expect(herzGateOn(undefined)).toBe(DIVE_PUBLIC) })
})
