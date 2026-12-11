// Wirtschaftsregeln. Wird identisch im Client (Anzeige) und in Cloud Functions (Autorität) genutzt.
import { colossusPos, HOUR, type Belt, type Colossus } from './world'

export type ResourceKey = 'erz' | 'kristall' | 'plasma'
export type Resources = Record<ResourceKey, number>
export const RESOURCE_KEYS: ResourceKey[] = ['erz', 'kristall', 'plasma']

export type BuildingKey = 'erzbohrer' | 'kristallsieb' | 'plasmazapfer' | 'lager' | 'nervenzentrum'

export interface BuildingDef {
  name: string
  desc: string
  baseCost: Resources
  costFactor: number
  produces?: ResourceKey
  baseProdPerH?: number
}

/** Spielgeschwindigkeit des Servers. 1 = normal. */
export const WORLD_SPEED = 4

export const BUILDINGS: Record<BuildingKey, BuildingDef> = {
  erzbohrer: {
    name: 'Erzbohrer', desc: 'Bohrt Erz aus Asteroiden, die der Koloss streift.',
    baseCost: { erz: 60, kristall: 15, plasma: 0 }, costFactor: 1.5, produces: 'erz', baseProdPerH: 30,
  },
  kristallsieb: {
    name: 'Kristallsieb', desc: 'Filtert Kristallstaub aus dem All.',
    baseCost: { erz: 48, kristall: 24, plasma: 0 }, costFactor: 1.6, produces: 'kristall', baseProdPerH: 20,
  },
  plasmazapfer: {
    name: 'Plasmazapfer', desc: 'Zapft Plasma aus dem Kreislauf des Kolosses.',
    baseCost: { erz: 225, kristall: 75, plasma: 0 }, costFactor: 1.5, produces: 'plasma', baseProdPerH: 10,
  },
  lager: {
    name: 'Frachtgewölbe', desc: 'Erhöht die Lagerkapazität für alle Rohstoffe.',
    baseCost: { erz: 1000, kristall: 0, plasma: 0 }, costFactor: 2, 
  },
  nervenzentrum: {
    name: 'Nervenzentrum', desc: 'Steuert den Koloss. Jede Stufe verkürzt alle Bauzeiten um 10 %.',
    baseCost: { erz: 400, kristall: 120, plasma: 200 }, costFactor: 2,
  },
}

export const BUILDING_KEYS = Object.keys(BUILDINGS) as BuildingKey[]

/** Im passenden Asteroidengürtel produziert ein Gebäude so viel mehr. */
export const BELT_BONUS = 3

export interface BuildQueue { building: BuildingKey; level: number; finishAt: number }

export interface PlayerState {
  res: Resources
  buildings: Record<BuildingKey, number>
  queue: BuildQueue | null
  lastUpdate: number
}

export function newPlayerState(now: number): PlayerState {
  return {
    res: { erz: 500, kristall: 300, plasma: 100 },
    buildings: { erzbohrer: 1, kristallsieb: 1, plasmazapfer: 0, lager: 0, nervenzentrum: 1 },
    queue: null,
    lastUpdate: now,
  }
}

export function cost(b: BuildingKey, level: number): Resources {
  const d = BUILDINGS[b]
  const f = Math.pow(d.costFactor, level - 1)
  return {
    erz: Math.floor(d.baseCost.erz * f),
    kristall: Math.floor(d.baseCost.kristall * f),
    plasma: Math.floor(d.baseCost.plasma * f),
  }
}

/** Bauzeit in Millisekunden. */
export function buildTime(b: BuildingKey, level: number, nervenzentrum: number): number {
  const c = cost(b, level)
  const hours = (c.erz + c.kristall) / 2500 / (1 + nervenzentrum * 0.1) / WORLD_SPEED
  return Math.max(10_000, Math.round(hours * HOUR))
}

export function capacity(lagerLevel: number): number {
  return Math.round(5000 * Math.pow(1.8, lagerLevel))
}

/** Grundproduktion pro Stunde (ohne Gürtelbonus). */
export function baseProduction(buildings: Record<BuildingKey, number>): Resources {
  const out: Resources = { erz: 15, kristall: 8, plasma: 0 }
  for (const k of BUILDING_KEYS) {
    const d = BUILDINGS[k]
    const lvl = buildings[k]
    if (d.produces && lvl > 0) out[d.produces] += d.baseProdPerH! * lvl * Math.pow(1.1, lvl)
  }
  for (const k of RESOURCE_KEYS) out[k] *= WORLD_SPEED
  return out
}

export function beltAt(c: Colossus, belts: Belt[], t: number): Belt | null {
  const p = colossusPos(c, t)
  const r = Math.hypot(p.x, p.y)
  return belts.find((b) => r >= b.inner && r <= b.outer) ?? null
}

/** Kopiert nur die Spielfelder. Funktioniert auch mit Vue-Proxies (structuredClone nicht). */
export function cloneState(s: PlayerState): PlayerState {
  return {
    res: { erz: s.res.erz, kristall: s.res.kristall, plasma: s.res.plasma },
    buildings: { ...s.buildings },
    queue: s.queue ? { building: s.queue.building, level: s.queue.level, finishAt: s.queue.finishAt } : null,
    lastUpdate: s.lastUpdate,
  }
}

const SAMPLE = 5 * 60_000

/**
 * Rechnet die Produktion von `from` bis `to`. Die Route des Kolosses wird in
 * 5-Minuten-Schritten abgetastet, damit Gürtelbonus deterministisch gilt.
 */
export function produce(state: PlayerState, c: Colossus, belts: Belt[], from: number, to: number): Resources {
  const base = baseProduction(state.buildings)
  const gained: Resources = { erz: 0, kristall: 0, plasma: 0 }
  for (let t = from; t < to; t += SAMPLE) {
    const dtH = (Math.min(SAMPLE, to - t)) / HOUR
    const belt = beltAt(c, belts, t)
    for (const k of RESOURCE_KEYS) gained[k] += base[k] * dtH * (belt?.resource === k ? BELT_BONUS : 1)
  }
  return gained
}

/**
 * Bringt den Spielstand auf `now`: Produktion bis zum Bauende, Gebäude fertigstellen,
 * danach Produktion mit neuer Stufe. Gibt einen neuen Zustand zurück.
 */
export function resolve(state: PlayerState, c: Colossus, belts: Belt[], now: number): PlayerState {
  const s = cloneState(state)
  const step = (until: number) => {
    if (until <= s.lastUpdate) return
    const g = produce(s, c, belts, s.lastUpdate, until)
    const cap = capacity(s.buildings.lager)
    for (const k of RESOURCE_KEYS) {
      if (s.res[k] < cap) s.res[k] = Math.min(cap, s.res[k] + g[k])
    }
    s.lastUpdate = until
  }
  if (s.queue && s.queue.finishAt <= now) {
    step(s.queue.finishAt)
    s.buildings[s.queue.building] = s.queue.level
    s.queue = null
  }
  step(now)
  return s
}

export type BuildError = 'busy' | 'resources' | 'unknown'

/** Startet einen Ausbau. Erwartet einen bereits auf `now` aufgelösten Zustand. */
export function startBuild(s: PlayerState, b: BuildingKey, now: number): PlayerState | BuildError {
  if (!BUILDINGS[b]) return 'unknown'
  if (s.queue) return 'busy'
  const level = s.buildings[b] + 1
  const c = cost(b, level)
  if (RESOURCE_KEYS.some((k) => s.res[k] < c[k])) return 'resources'
  const n = cloneState(s)
  for (const k of RESOURCE_KEYS) n.res[k] -= c[k]
  n.queue = { building: b, level, finishAt: now + buildTime(b, level, s.buildings.nervenzentrum) }
  return n
}
