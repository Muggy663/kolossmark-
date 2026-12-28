import { describe, it, expect } from 'vitest'
import { enemyOf, walKeyOfLevel, kindOfKey, ENEMY_MODEL_KEYS, RISS_KEYS, enemyColor, BOSS_MODEL } from './k3enemy'
import { parseEnemyManifest, buildEnemyModel } from '../k3models'
import { BOSS_IDS } from './boss'
import { FOES } from './dungeon'
import { WILD_LEVELS } from './wild'

const base = { attackerName: 'Muggy', defenderName: 'Gegner' }

describe('k3 Gegner → Modell', () => {
  it('Wale nach Stufe', () => {
    expect(walKeyOfLevel(1)).toBe('wal-s'); expect(walKeyOfLevel(3)).toBe('wal-s')
    expect(walKeyOfLevel(4)).toBe('wal-m'); expect(walKeyOfLevel(9)).toBe('wal-m')
    expect(walKeyOfLevel(10)).toBe('wal-l')
    expect(enemyOf({ ...base, targetKind: 'wild', wild: { level: 5, repeat: 0, soft: false } })).toEqual({ key: 'wal-m', side: 'd' })
    for (const L of WILD_LEVELS) expect(['wal-s', 'wal-m', 'wal-l']).toContain(walKeyOfLevel(L))
  })
  it('jeder Uralte hat ein eigenes Modell', () => {
    const keys = BOSS_IDS.map((id) => enemyOf({ ...base, targetKind: 'boss', target: id })?.key)
    expect(new Set(keys).size).toBe(BOSS_IDS.length)
    expect(enemyOf({ ...base, targetKind: 'boss', target: 'v-hueter' })?.key).toBe('torhueter')
    for (const id of BOSS_IDS) expect(BOSS_MODEL[id]).toBeTruthy()
  })
  it('Piraten und Mutterschiff mit Seite', () => {
    expect(enemyOf({ attackerName: 'Muggy', defenderName: 'Piraten-Mutterschiff · Welle 2', targetKind: 'boss', boss: { damage: 0, healthAfter: 0, swarm: true } })).toEqual({ key: 'mutterschiff', side: 'd' })
    expect(enemyOf({ attackerName: 'Muggy', defenderName: 'Piraten (unterwegs zu X)', targetKind: 'fleet' })).toEqual({ key: 'piraten', side: 'd' })
    expect(enemyOf({ attackerName: 'Leerenpiraten', defenderName: 'Muggy', targetKind: 'player' })).toEqual({ key: 'piraten', side: 'a' })
  })
  it('Turm-Echo, Riss, Spielerflotte', () => {
    expect(enemyOf({ ...base, targetKind: 'void' })?.key).toBe('echo')
    expect(enemyOf({ ...base, targetKind: 'player' })).toBeNull()
    expect(enemyOf({ ...base, targetKind: 'fleet' })).toBeNull()
    const f = Object.values(FOES)[0].key
    expect(enemyOf({ ...base, targetKind: 'player' }, f)).toEqual({ key: `riss-${f}`, side: 'd' })
    expect(enemyOf({ ...base, targetKind: 'player' }, 'gibtsnicht')).toBeNull()
  })
  it('Schlüssel: eindeutig, vollständig, mit Farbe und Art', () => {
    expect(new Set(ENEMY_MODEL_KEYS).size).toBe(ENEMY_MODEL_KEYS.length)
    expect(RISS_KEYS.length).toBe(Object.keys(FOES).length)
    for (const k of ['wal-s', 'wal-m', 'wal-l', 'brutmutter', 'urkoloss', 'sternfresser', 'torhueter', 'piraten', 'mutterschiff', 'echo']) expect(ENEMY_MODEL_KEYS).toContain(k)
    for (const k of ENEMY_MODEL_KEYS) { expect(enemyColor(k)).toMatch(/^#[0-9a-f]{6}$/i); expect(kindOfKey(k)).toBeTruthy() }
    expect(kindOfKey('riss-giftkessel')).toBe('riss')
  })
  it('Manifest von k6 in mehreren Formen lesbar', () => {
    expect(parseEnemyManifest({ 'wal-s': '/models/enemies/wal-s.glb', quatsch: 'x' })).toEqual({ 'wal-s': '/models/enemies/wal-s.glb' })
    expect(parseEnemyManifest({ models: { echo: 'models/enemies/echo.glb' } })).toEqual({ echo: 'models/enemies/echo.glb' })
    expect(parseEnemyManifest(['urkoloss', { key: 'echo', file: 'x/y.glb' }])).toEqual({ urkoloss: 'models/enemies/urkoloss.glb', echo: 'x/y.glb' })
    expect(parseEnemyManifest(null)).toEqual({})
  })
  it('jedes Modell lässt sich bauen und animieren (ausführlich und einfach)', () => {
    const body = { rx: 40, ry: 23, rz: 20, cy: -27.6 }
    for (const key of ENEMY_MODEL_KEYS) for (const simple of [false, true]) {
      const m = buildEnemyModel(key, { simple, still: false, body })
      let n = 0; m.group.traverse(() => { n++ }); expect(n).toBeGreaterThan(3)
      m.anim(1234, true); m.anim(2000, false)
    }
    const full = buildEnemyModel('wal-l', { simple: false, still: false, body }), lite = buildEnemyModel('wal-l', { simple: true, still: true, body })
    const cnt = (g: { traverse: (f: () => void) => void }) => { let n = 0; g.traverse(() => { n++ }); return n }; expect(cnt(lite.group)).toBeLessThan(cnt(full.group))
  })
})
