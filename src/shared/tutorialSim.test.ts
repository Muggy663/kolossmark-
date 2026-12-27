import { describe, it, expect, vi } from 'vitest'
import { TUTORIAL, canClaim, emptyStats } from './quests'
import {
  newPlayerState, startBuild, startResearch, orderUnits, resolve, speedFree, speedUp,
  type PlayerState, type BuildingKey,
} from './economy'
import { requirementChain, buildingTarget } from './requirements'
import { generateSystem, makePlayerColossus, WORLD_SEED } from './world'
import { simulate } from './combat'
import { wildDefense } from './missions'
import { wildLevel } from './colonies'
import { geneCost } from './genome'

const { belts, colossi } = generateSystem(WORLD_SEED)
const MIN = 60_000

/** Spielt die Einweisung e1–e10 so, wie ein flotter Neuling sie spielt (ohne Chronit auszugeben). */
function playthrough() {
  const col = makePlayerColossus(0, 'sim', 'Sim', 'Sim')
  let now = 0
  let s: PlayerState = newPlayerState(now)
  const claimed: string[] = []
  const stats = emptyStats()
  const minutes: Record<string, number> = {}
  const advance = (ms: number) => { now += ms; s = resolve(s, col, belts, now) }
  const freeUp = () => {
    s = resolve(s, col, belts, now)
    for (const k of ['build', 'research'] as const) {
      if (speedFree(s, k, now)) s = resolve(speedUp(s, k, now) as PlayerState, col, belts, now)
    }
  }
  /** Wartet, bis die Aktion klappt (Rohstoffe wachsen, Bau läuft). */
  const until = (act: () => PlayerState | string) => {
    for (let i = 0; i < 4000; i++) {
      freeUp()
      const r = act()
      if (typeof r !== 'string') { s = r; return }
      if (r !== 'busy' && r !== 'resources') throw new Error('Blockiert: ' + r)
      advance(15_000)
    }
    throw new Error('Wartezeit zu lang')
  }
  const idle = () => { for (let i = 0; i < 4000 && (s.queue || s.research); i++) { freeUp(); if (s.queue || s.research) advance(15_000) } }
  const build = (key: BuildingKey, to: number) => {
    for (let g = 0; g < 60 && s.buildings[key] < to; g++) {
      const st = requirementChain(s, buildingTarget(key, to))[0]
      const b = (st?.kind === 'building' ? st.key : key) as BuildingKey
      until(() => startBuild(s, b, now))
      idle()
    }
  }
  const claim = (id: string) => {
    expect(canClaim(id, claimed, { s, stats, inHerd: false })).toBeNull()
    const q = TUTORIAL.find((x) => x.id === id)!
    for (const k of ['erz', 'kristall', 'plasma'] as const) s.res[k] += q.reward[k] ?? 0
    for (const [k, n] of Object.entries(q.reward.ships ?? {})) (s.ships as Record<string, number>)[k] += n as number
    claimed.push(id)
    minutes[id] = Math.round((now / MIN) * 10) / 10
  }
  const steps: Record<string, () => void> = {
    e1: () => build('erzbohrer', 2),
    e2: () => build('kristallsieb', 2),
    e3: () => build('plasmazapfer', 1),
    e4: () => build('werft', 1),
    e6: () => {
      // Der Neuling greift den schwächsten wilden Koloss an (Karte, 8 Schwarmjäger aus e4)
      const weakest = colossi.filter((c) => c.id.startsWith('wild')).sort((a, b) => wildLevel(a) - wildLevel(b))[0]
      const r = simulate({ jaeger: s.ships.jaeger }, wildDefense(weakest), 7)
      expect(r.winner).toBe('attacker')
      advance(6 * MIN) // Anflug und Rückkehr (grobe Schätzung)
      stats.raidsWon += 1
    },
    e5: () => {
      for (let i = 0; i < 400 && s.ships.jaeger < 15; i++) {
        const missing = 15 - s.ships.jaeger - s.unitQueue.reduce((n, o) => n + o.count, 0)
        if (missing > 0) until(() => orderUnits(s, 'jaeger', missing, now))
        if (s.ships.jaeger < 15) advance(15_000)
      }
    },
    e10: () => build('lager', 1),
    e7: () => { build('nervenzentrum', 2); build('genlabor', 1) },
    e8: () => {
      until(() => startResearch(s, 'zellwachstum' as never, now))
      idle()
    },
    e9: () => { stats.raidsWon += 2; advance(10 * MIN) },
  }
  return { steps, claim, minutes, claimed, get now() { return now }, get s() { return s }, setGene: (g: string) => g, stats, geneCost, until, idle }
}

describe('„Was jetzt?“ in der Einweisung', () => {
  it('nennt am Start den Erzbohrer, bei Mangel Fehlmengen mit Wartezeit, bei Voraussetzung das Ziel', async () => {
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {} })
    const { whatNow } = await import('../onboarding')
    const s = newPlayerState(0)
    const a = whatNow(s, { id: 'e1' }, false, 0, 'erzbohrer')
    expect(a?.kind).toBe('build')
    expect(a?.name).toBe('Erzbohrer')
    s.res = { erz: 0, kristall: 0, plasma: 0 }
    const b = whatNow(s, { id: 'e1' }, false, 0, 'erzbohrer')
    expect(b?.kind).toBe('save')
    expect(b?.missing?.length).toBeGreaterThan(0)
    expect(b?.minutes).toBeGreaterThan(0)
    expect(whatNow(s, { id: 'e6' }, false, 0, null)?.kind).toBe('raid')
    expect(whatNow(s, { id: 'e1' }, true, 0, 'erzbohrer')?.kind).toBe('claim')
    s.res = { erz: 1e5, kristall: 1e5, plasma: 1e5 }
    const g = whatNow(s, { id: 'e7' }, false, 0, 'genlabor')
    expect(g?.kind).toBe('build')
    expect(g?.via).toBeTruthy()
  })
})

describe('Einweisung e1–e10 ist der Reihe nach machbar', () => {
  it('Neuling spielt alle Schritte durch und braucht unter 2 Stunden', () => {
    const p = playthrough()
    // erstes Gen ermitteln, das ohne Vorbedingung erforscht werden kann
    const first = (() => {
      const probe = newPlayerState(0)
      probe.buildings.genlabor = 1
      probe.res = { erz: 1e6, kristall: 1e6, plasma: 1e6 }
      for (const k of Object.keys(probe.genes)) if (typeof startResearch(probe, k as never, 0) !== 'string') return k
      return null
    })()
    expect(first).not.toBeNull()
    p.steps.e8 = () => { p.until(() => startResearch(p.s, first as never, p.now)); p.idle() }
    let last = 0
    const log: string[] = []
    for (const q of TUTORIAL) {
      p.steps[q.id]()
      p.claim(q.id)
      log.push(`${q.id} ${q.title}: Minute ${p.minutes[q.id]} (+${Math.round((p.minutes[q.id] - last) * 10) / 10})`)
      last = p.minutes[q.id]
    }
    console.log('Einweisung (Minuten ab Start):\n' + log.join('\n'))
    expect(p.claimed).toHaveLength(10)
    expect(p.now / MIN).toBeLessThan(120)
  })
})
