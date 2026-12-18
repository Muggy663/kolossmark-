import { describe, it, expect } from 'vitest'
import { PRUEFUNG, PRUEFUNG_H, PRUEFUNG_M, DIVES, usedBefore, makeSlot, playDive, playAct, recover, autopilot, powerMult, heavyShare, NPC_FOR, ROLES, BERUFUNG_ROLE, CARDS, buildPruefungParty, type Role, type Slot } from './dungeon'
import type { BerufungKey } from './berufung'
const party = (b: BerufungKey, pm: number): Slot[] => ROLES.map((r) => r === BERUFUNG_ROLE[b] ? makeSlot('me', 'Ich', r, { pm, berufung: b }) : makeSlot(NPC_FOR[r].id, NPC_FOR[r].name, r, { pm: Math.min(1.6, Math.max(0.85, pm)), npc: true }))
const dumb = (slots: Slot[]) => [0, 1, 2].map(() => Object.fromEntries(slots.map((s) => [s.id, { card: CARDS[s.role][0].key, ability: false }])))
describe('Tauchgang-Engine', () => {
  it('ist deterministisch', () => {
    const a = playDive(PRUEFUNG, party('bollwerk', 1)), b = playDive(PRUEFUNG, party('bollwerk', 1))
    expect(JSON.stringify(a)).toBe(JSON.stringify(b))
  })
  it('jede Berufung schafft mit dem Autopiloten bei passender Stärke die Prüfung', () => {
    for (const b of ['bollwerk', 'quellwal', 'klingenwal', 'seher'] as const) expect(playDive(PRUEFUNG, party(b, 1)).won).toBe(true)
  })
  it('stärkere Flotte hilft, ohne die Prüfung trivial zu machen', () => {
    const rounds = (pm: number) => playDive(PRUEFUNG, party('klingenwal', pm)).acts.reduce((s, a) => s + a.rounds, 0)
    expect(rounds(1.4)).toBeLessThan(rounds(1))
    expect(playDive(PRUEFUNG, party('klingenwal', 0.85), dumb(party('klingenwal', 0.85))).won).toBe(false)
  })
  it('auch ein schwacher Wal schafft die Prüfung mit dem Autopiloten', () => {
    for (const b of ['bollwerk', 'quellwal', 'klingenwal', 'seher'] as const) expect(playDive(PRUEFUNG, party(b, 0.85)).won).toBe(true)
  })
  it('die schweren Stufen verlangen eine stärkere Flotte und bauen aufeinander auf', () => {
    expect(PRUEFUNG_H.needs).toBe('pruefung'); expect(PRUEFUNG_M.needs).toBe('pruefung_h')
    expect(PRUEFUNG.acts.length).toBeLessThan(PRUEFUNG_H.acts.length); expect(PRUEFUNG_H.acts.length).toBeLessThan(PRUEFUNG_M.acts.length)
    for (const b of ['bollwerk', 'quellwal', 'klingenwal', 'seher'] as const) {
      expect(playDive(PRUEFUNG_H, party(b, 1)).won).toBe(false)
      expect(playDive(PRUEFUNG_H, party(b, 1.5)).won).toBe(true)
      expect(playDive(PRUEFUNG_M, party(b, 1.2)).won).toBe(false)
    }
    expect(Object.keys(DIVES)).toHaveLength(3)
  })
  it('bei langen Tauchgängen laden sich die Fähigkeiten wieder auf', () => {
    expect(usedBefore(PRUEFUNG, 2, ['seher'])).toEqual(['seher'])
    expect(usedBefore(PRUEFUNG_H, 3, ['seher'])).toEqual([])
    expect(usedBefore(PRUEFUNG_H, 1, ['seher'])).toEqual(['seher'])
  })
  it('gutes Spiel schlägt planloses Spiel', () => {
    const p = party('seher', 0.9)
    const good = playDive(PRUEFUNG, p), bad = playDive(PRUEFUNG, p, dumb(p))
    expect(good.acts.length).toBeGreaterThanOrEqual(bad.acts.length)
    expect(!bad.won || good.won).toBe(true)
  })
  it('die Panzerphase schwächt leichte Angriffe, der Sonar-Puls hebt sie auf', () => {
    const act = PRUEFUNG.acts[1]
    const light = party('klingenwal', 1).map((s) => ({ ...s, heavy: 0 }))
    const ord = (ab: boolean) => Object.fromEntries(light.map((s) => [s.id, { card: s.role === 'seher' ? 'stoerfeld' : CARDS[s.role][0].key, ability: ab && s.role === 'seher' }]))
    const without = playAct(light, act, ord(false)), withSonar = playAct(light, act, ord(true))
    expect(withSonar.rounds).toBeLessThan(without.rounds)
    expect(withSonar.used).toContain('seher')
  })
  it('Fähigkeiten gibt es nur einmal pro Tauchgang', () => {
    const p = party('seher', 1)
    const r = playAct(p, PRUEFUNG.acts[1], Object.fromEntries(p.map((s) => [s.id, { card: CARDS[s.role][0].key, ability: true }])), ['seher'])
    expect(r.used).not.toContain('seher')
  })
  it('zwischen den Akten erholt sich die Gruppe', () => {
    const s = makeSlot('a', 'A', 'schaden'); s.hull = 100
    const d = makeSlot('b', 'B', 'heiler'); d.hull = 0; d.alive = false
    const [x, y] = recover([s, d])
    expect(x.hull).toBe(Math.round(100 + s.maxHull * 0.3)); expect(y.alive).toBe(true); expect(y.hull).toBe(Math.round(d.maxHull * 0.25))
  })
  it('der Autopilot wählt gültige Karten', () => {
    for (const r of ROLES) for (const [i, act] of PRUEFUNG.acts.entries()) expect(CARDS[r].map((c) => c.key)).toContain(autopilot(r as Role, act, i).card)
  })
  it('die Gruppe der Prüfung hat jede Rolle genau einmal und der Spieler die seiner Berufung', () => {
    const p = buildPruefungParty({ uid: 'u', name: 'U', berufung: 'quellwal', ships: { jaeger: 100 }, herz: 4 })
    expect(p.map((s) => s.role).sort()).toEqual([...ROLES].sort())
    expect(p.find((s) => s.id === 'u')!.role).toBe('heiler')
    expect(p.filter((s) => s.npc)).toHaveLength(3)
  })
  it('Flottenstärke ist begrenzt', () => {
    expect(powerMult({}, 4)).toBe(0.85)
    expect(powerMult({ leviathan: 1000 }, 4)).toBe(2)
    expect(heavyShare({ jaeger: 10 })).toBe(0)
    expect(heavyShare({ leviathan: 1 })).toBe(1)
  })
})
