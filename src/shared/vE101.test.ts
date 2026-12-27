import { describe, it, expect } from 'vitest'
import { newPlayerState, sonarRange, warpSpeed, tractorCargo } from './economy'
import { baseFleetMults } from './fleetMults'
import { fleetSpeedMult, hullMult, attackMult, shieldMult, cargoMult } from './genome'
import { equipSpeed, equipHull, equipAttack, equipCargo } from './equipment'
import { relicSpeed, relicHull } from './relics'
import { berufungAttack } from './berufung'
import { liveDamagers } from './boss'
import { liveContribs } from './rally'
import { SONG_KEYS, songEffectParts, songEffectText } from './song'
import { FRAGMENT_CHANCE, swapCost, RELIC_PIECES } from './relics'
import { reinforceTarget } from './herdAlerts'
import { requirementList, buildingTarget, geneTarget, isGeneKey, type ReqKey } from './requirements'

describe('v0.101 Server- und Spiellogik (Paket vE)', () => {
  it('Flottenwerte: gemeinsame Formel für Einzelflotte und Sammelangriff', () => {
    const s = newPlayerState(0)
    s.buildings.warpkern = 3; s.buildings.traktor = 2
    const m = baseFleetMults(s, { droneOnly: false, berufung: 'klingenwal' })
    expect(m.speed).toBeCloseTo(fleetSpeedMult(s.genes, false) * relicSpeed(s.relics) * equipSpeed(s.equipment) * warpSpeed(3), 10)
    expect(m.hull).toBeCloseTo(hullMult(s.genes) * relicHull(s.relics) * equipHull(s.equipment), 10)
    expect(m.attack).toBeCloseTo(attackMult(s.genes) * equipAttack(s.equipment) * berufungAttack('klingenwal'), 10)
    expect(m.shield).toBeCloseTo(shieldMult(s.genes), 10)
    expect(m.cargo).toBeCloseTo(cargoMult(s.genes) * equipCargo(s.equipment) * tractorCargo(2), 10)
    expect(m.attack).toBeGreaterThan(baseFleetMults(s, { droneOnly: false }).attack)
  })
  it('Beute für gelöschte Konten wird übersprungen (Boss, Sammelpunkt)', () => {
    const gone = new Set(['geist'])
    expect(liveDamagers({ a: 10, geist: 5, b: 1 }, gone)).toEqual([['a', 10], ['b', 1]])
    expect(liveDamagers({ a: 10 }, new Set())).toEqual([['a', 10]])
    expect(liveContribs({ a: { n: 1 }, geist: { n: 2 } }, gone)).toEqual({ a: { n: 1 } })
  })
  it('Liedtexte: Muster mit Platzhaltern, alter deutscher Text bleibt gleich', () => {
    for (const k of SONG_KEYS) {
      const { tpl, params } = songEffectParts(k, 3)
      expect(tpl).toMatch(/\{0\}/)
      expect(params.every((p) => Number.isFinite(p))).toBe(true)
      expect(songEffectText(k, 3)).not.toMatch(/\{\d+\}/)
      expect(songEffectText(k, 3)).toBe(tpl.replace(/\{(\d+)\}/g, (_m, i: string) => String(params[Number(i)])))
    }
    expect(songEffectText('wirr', 1)).toMatch(/^Angreifer −\d+ % Angriffskraft · \d+ h$/)
  })
  it('Sonar deckt das verdoppelte System: Stufe 5 reicht bis zum Innenreich, Stufe 10 weit ins Außenreich', () => {
    expect(sonarRange(0)).toBe(0)
    expect(sonarRange(1)).toBe(390)
    expect(sonarRange(5)).toBeGreaterThanOrEqual(900)
    expect(sonarRange(10)).toBeGreaterThanOrEqual(1500)
    for (let l = 1; l < 15; l++) expect(sonarRange(l + 1)).toBeGreaterThan(sonarRange(l))
  })
  it('Relikt-Tempo: Chancen +30 %, Tausch billiger (Simulation test-output/relikte/sim.cjs: ~9 Monate gelegentlich, ~2,5 Monate aktiv)', () => {
    expect(FRAGMENT_CHANCE.raid).toBe(0.08)
    expect(FRAGMENT_CHANCE.expedition).toBe(0.11)
    expect(FRAGMENT_CHANCE.minigame).toBe(0.08)
    expect(Math.max(...Object.values(FRAGMENT_CHANCE))).toBeLessThanOrEqual(0.3)
    expect(swapCost(1)).toBe(4)
    expect(swapCost(RELIC_PIECES)).toBe(8)
  })
  it('Herden-Alarm: Ziel der Verstärkung ist der Außenposten, bei alten Alarmen der Besitzer', () => {
    expect(reinforceTarget({ victim: 'U1', target: 'op:U1:b3' })).toBe('op:U1:b3')
    expect(reinforceTarget({ victim: 'U1' })).toBe('U1')
  })
  it('Voraussetzungen Kolossherz 5 bis 8: keine Ausreißer mehr (Simulation der Abhängigkeitshülle)', () => {
    const closure = (n: number) => {
      const need = new Map<ReqKey, number>([['nervenzentrum', n]])
      const todo: [ReqKey, number][] = [['nervenzentrum', n]]
      while (todo.length) {
        const [k, lv] = todo.pop()!
        for (let l = 1; l <= lv; l++) {
          for (const r of requirementList(isGeneKey(k) ? geneTarget(k, l) : buildingTarget(k, l))) {
            if (r.level > (need.get(r.key) ?? 0)) { need.set(r.key, r.level); todo.push([r.key, r.level]) }
          }
        }
      }
      return need
    }
    const sum = (n: number) => [...closure(n).values()].reduce((a, b) => a + b, 0)
    for (let n = 5; n <= 8; n++) expect(sum(n) - sum(n - 1)).toBeLessThanOrEqual(10)
    expect(sum(8)).toBeLessThanOrEqual(46)
    // Stufe 4 des Genlabors und des Lagers verlangen nicht mehr so hohe Nebenbauten
    expect(closure(8).get('kristallsieb') ?? 0).toBeLessThanOrEqual(6)
    expect(closure(6).get('erzbohrer') ?? 0).toBeLessThanOrEqual(5)
  })
})
