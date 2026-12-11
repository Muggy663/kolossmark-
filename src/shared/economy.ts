// Wirtschaftsregeln. Wird identisch im Client (Anzeige) und in Cloud Functions (Autorität) genutzt.
import { colossusPos, HOUR, type Belt, type Colossus } from './world'
import { alliesInRange, resonanceFactor, RESONANCE_RANGE } from './herds'
import {
  emptyGenes, geneCost, geneTime, geneCap, GENES, productionMult, breedMult, rangeBonus, stormResist,
  type Genes, type GeneKey, type ResearchQueue,
} from './genome'
import { inStorm, stormFactors } from './storm'
import { emptyGoods, type Goods } from './frontier'
import {
  UNITS, MAX_ORDER, MAX_ORDERS, unitTime, emptyShips, emptyDefense,
  type Ships, type Defense, type UnitKey, type UnitOrder, type ShipKey, type DefenseKey,
} from './units'

export type ResourceKey = 'erz' | 'kristall' | 'plasma'
export type Resources = Record<ResourceKey, number>
export const RESOURCE_KEYS: ResourceKey[] = ['erz', 'kristall', 'plasma']

export type BuildingKey = 'erzbohrer' | 'kristallsieb' | 'plasmazapfer' | 'lager' | 'nervenzentrum' | 'werft' | 'genlabor'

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
    name: 'Kolossherz', desc: 'Das Hauptgebäude. Bestimmt den Rang deines Kolosses, wie hoch andere Gebäude wachsen dürfen und schaltet neue Gebäude frei. Jede Stufe verkürzt alle Bauzeiten um 10 %.',
    baseCost: { erz: 400, kristall: 120, plasma: 200 }, costFactor: 2,
  },
  werft: {
    name: 'Brutwerft', desc: 'Züchtet Schiffe und Türme. Höhere Stufen schalten stärkere Einheiten frei und beschleunigen die Zucht.',
    baseCost: { erz: 400, kristall: 200, plasma: 100 }, costFactor: 2,
  },
  genlabor: {
    name: 'Genlabor', desc: 'Entschlüsselt das Genom des Kolosses. Jede Stufe erlaubt zwei weitere Genstufen und forscht schneller.',
    baseCost: { erz: 300, kristall: 400, plasma: 150 }, costFactor: 2,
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
  ships: Ships
  defense: Defense
  unitQueue: UnitOrder[]
  genes: Genes
  research: ResearchQueue | null
  goods: Goods
  lastUpdate: number
}

export function newPlayerState(now: number): PlayerState {
  return {
    res: { erz: 500, kristall: 300, plasma: 100 },
    buildings: { erzbohrer: 1, kristallsieb: 1, plasmazapfer: 0, lager: 0, nervenzentrum: 1, werft: 0, genlabor: 0 },
    queue: null,
    ships: emptyShips(),
    defense: emptyDefense(),
    unitQueue: [],
    genes: emptyGenes(),
    research: null,
    goods: emptyGoods(),
    lastUpdate: now,
  }
}

/**
 * Kopiert nur die Spielfelder. Funktioniert auch mit Vue-Proxies (structuredClone nicht)
 * und ergänzt Felder, die ältere Spielstände noch nicht haben.
 */
export function cloneState(s: PlayerState): PlayerState {
  const fresh = newPlayerState(s.lastUpdate)
  return {
    res: { erz: s.res.erz, kristall: s.res.kristall, plasma: s.res.plasma },
    buildings: { ...fresh.buildings, ...s.buildings },
    queue: s.queue ? { building: s.queue.building, level: s.queue.level, finishAt: s.queue.finishAt } : null,
    ships: { ...fresh.ships, ...(s.ships ?? {}) },
    defense: { ...fresh.defense, ...(s.defense ?? {}) },
    unitQueue: (s.unitQueue ?? []).map((o) => ({ key: o.key, count: o.count, unitMs: o.unitMs, startAt: o.startAt })),
    genes: { ...fresh.genes, ...(s.genes ?? {}) },
    research: s.research ? { gene: s.research.gene, level: s.research.level, finishAt: s.research.finishAt } : null,
    goods: { ...fresh.goods, ...(s.goods ?? {}) },
    lastUpdate: s.lastUpdate,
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

/** Eigene Produktion eines Gebäudes pro Stunde (ohne Grundproduktion und Boni). */
export function buildingOutput(b: BuildingKey, level: number): number {
  const d = BUILDINGS[b]
  if (!d.produces || level <= 0) return 0
  return d.baseProdPerH! * level * Math.pow(1.1, level) * WORLD_SPEED
}

/** Lesbarer Effekt einer Gebäudestufe, z. B. „+192 Erz/h“. */
export function buildingEffect(b: BuildingKey, level: number): string {
  const d = BUILDINGS[b]
  const n = (x: number) => Math.round(x).toLocaleString('de-DE')
  if (d.produces) return `+${n(buildingOutput(b, level))} ${d.produces[0].toUpperCase() + d.produces.slice(1)}/h`
  switch (b) {
    case 'lager': return `Lager ${n(capacity(level))}`
    case 'nervenzentrum': return `Bauzeit −${Math.round((1 - 1 / (1 + level * 0.1)) * 100)} % · Grenze ${level * 3 + 2}`
    case 'werft': return level ? `Zucht ${level + 1}× so schnell` : 'keine Zucht'
    case 'genlabor': return level ? `Gene bis Stufe ${level * 2}` : 'keine Forschung'
    default: return ''
  }
}

export function capacity(lagerLevel: number): number {
  return Math.round(5000 * Math.pow(1.8, lagerLevel))
}

/** Grundproduktion pro Stunde (ohne Gürtelbonus). */
export function baseProduction(buildings: Record<BuildingKey, number>): Resources {
  const out: Resources = { erz: 15, kristall: 8, plasma: 0 }
  for (const k of BUILDING_KEYS) {
    const d = BUILDINGS[k]
    const lvl = buildings[k] ?? 0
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

const SAMPLE = 5 * 60_000

/**
 * Rechnet die Produktion von `from` bis `to`. Die Route des Kolosses wird in
 * 5-Minuten-Schritten abgetastet, damit Gürtelbonus deterministisch gilt.
 */
export function produce(
  state: PlayerState, c: Colossus, belts: Belt[], from: number, to: number, allies: Colossus[] = [],
): Resources {
  const base = baseProduction(state.buildings)
  const genes = state.genes ?? emptyGenes()
  const gene = productionMult(genes)
  const range = RESONANCE_RANGE + rangeBonus(genes)
  const resist = stormResist(genes)
  const gained: Resources = { erz: 0, kristall: 0, plasma: 0 }
  for (let t = from; t < to; t += SAMPLE) {
    const dtH = (Math.min(SAMPLE, to - t)) / HOUR
    const f = productionFactors(c, belts, t, allies, range, resist)
    for (const k of RESOURCE_KEYS) gained[k] += base[k] * dtH * gene * f[k]
  }
  return gained
}

/** Alle ortsabhängigen Faktoren (Gürtel, Resonanz, Sturm) zum Zeitpunkt t. */
export function productionFactors(
  c: Colossus, belts: Belt[], t: number, allies: Colossus[], range = RESONANCE_RANGE, resist = 0,
): Resources & { storm: boolean; belt: Belt | null; reso: number } {
  const belt = beltAt(c, belts, t)
  const reso = resonanceFactor(c, allies, t, range)
  const storm = inStorm(colossusPos(c, t), t)
  const sf = storm ? stormFactors(resist, allies.length ? alliesInRange(c, allies, t, range).length : 0) : { erz: 1, kristall: 1, plasma: 1 }
  const out = { storm, belt, reso, erz: 0, kristall: 0, plasma: 0 }
  for (const k of RESOURCE_KEYS) out[k] = reso * sf[k] * (belt?.resource === k ? BELT_BONUS : 1)
  return out
}

/** Fertige Einheiten aus der Zuchtschleife übernehmen (verändert `s`). */
function resolveUnits(s: PlayerState, now: number) {
  while (s.unitQueue.length) {
    const o = s.unitQueue[0]
    const done = Math.min(o.count, Math.max(0, Math.floor((now - o.startAt) / o.unitMs)))
    if (done > 0) addUnits(s, o.key, done)
    if (done === o.count) {
      const end = o.startAt + o.count * o.unitMs
      s.unitQueue.shift()
      if (s.unitQueue[0]) s.unitQueue[0].startAt = Math.max(s.unitQueue[0].startAt, end)
    } else {
      o.count -= done
      o.startAt += done * o.unitMs
      break
    }
  }
}

function addUnits(s: PlayerState, key: UnitKey, n: number) {
  if (UNITS[key].kind === 'ship') s.ships[key as ShipKey] += n
  else s.defense[key as DefenseKey] += n
}

/**
 * Bringt den Spielstand auf `now`: Produktion bis zum Bauende, Gebäude fertigstellen,
 * danach Produktion mit neuer Stufe, Einheiten aus der Zucht übernehmen.
 * Gibt einen neuen Zustand zurück.
 */
export function resolve(state: PlayerState, c: Colossus, belts: Belt[], now: number, allies: Colossus[] = []): PlayerState {
  const s = cloneState(state)
  const step = (until: number) => {
    if (until <= s.lastUpdate) return
    const g = produce(s, c, belts, s.lastUpdate, until, allies)
    const cap = capacity(s.buildings.lager)
    for (const k of RESOURCE_KEYS) {
      if (s.res[k] < cap) s.res[k] = Math.min(cap, s.res[k] + g[k])
    }
    s.lastUpdate = until
  }
  // Fertige Bauten und Forschungen in zeitlicher Reihenfolge anwenden
  const events: { at: number; apply: () => void }[] = []
  if (s.queue && s.queue.finishAt <= now) {
    const q = s.queue
    events.push({ at: q.finishAt, apply: () => { s.buildings[q.building] = q.level; s.queue = null } })
  }
  if (s.research && s.research.finishAt <= now) {
    const r = s.research
    events.push({ at: r.finishAt, apply: () => { s.genes[r.gene] = r.level; s.research = null } })
  }
  for (const e of events.sort((a, b) => a.at - b.at)) { step(e.at); e.apply() }
  step(now)
  resolveUnits(s, now)
  return s
}

// ───────── Kolossherz: Rang, Ausbaugrenzen, Freischaltungen ─────────
export const KOLOSS_TIERS = [
  { level: 1, name: 'Jungtier', icon: '🐣' },
  { level: 3, name: 'Wanderer', icon: '🐋' },
  { level: 5, name: 'Leviathan', icon: '🌊' },
  { level: 8, name: 'Titan', icon: '⛰' },
  { level: 12, name: 'Uralter', icon: '🌌' },
  { level: 16, name: 'Sternengott', icon: '✨' },
]
export function kolossTier(herz: number) {
  let t = KOLOSS_TIERS[0]
  for (const x of KOLOSS_TIERS) if (herz >= x.level) t = x
  const next = KOLOSS_TIERS.find((x) => x.level > herz) ?? null
  return { ...t, next }
}
/** Höchste Stufe eines Gebäudes bei gegebener Kolossherz-Stufe. */
export function buildingCap(b: BuildingKey, herz: number): number {
  return b === 'nervenzentrum' ? 30 : herz * 3 + 2
}
/** Benötigte Kolossherz-Stufe, um ein Gebäude zu errichten. */
export const BUILDING_UNLOCK: Partial<Record<BuildingKey, number>> = { genlabor: 2 }

export type BuildError = 'busy' | 'resources' | 'unknown' | 'cap' | 'locked'

/** Startet einen Ausbau. Erwartet einen bereits auf `now` aufgelösten Zustand. */
export function startBuild(s: PlayerState, b: BuildingKey, now: number): PlayerState | BuildError {
  if (!BUILDINGS[b]) return 'unknown'
  if (s.queue) return 'busy'
  const level = s.buildings[b] + 1
  if (s.buildings.nervenzentrum < (BUILDING_UNLOCK[b] ?? 0)) return 'locked'
  if (level > buildingCap(b, s.buildings.nervenzentrum)) return 'cap'
  const c = cost(b, level)
  if (RESOURCE_KEYS.some((k) => s.res[k] < c[k])) return 'resources'
  const n = cloneState(s)
  for (const k of RESOURCE_KEYS) n.res[k] -= c[k]
  n.queue = { building: b, level, finishAt: now + buildTime(b, level, s.buildings.nervenzentrum) }
  return n
}

export type UnitError = 'unknown' | 'count' | 'werft' | 'resources' | 'queue'

/** Gibt einen Zuchtauftrag in Auftrag. Erwartet einen bereits auf `now` aufgelösten Zustand. */
export function orderUnits(s: PlayerState, key: UnitKey, count: number, now: number): PlayerState | UnitError {
  const d = UNITS[key]
  if (!d) return 'unknown'
  if (!Number.isInteger(count) || count < 1 || count > MAX_ORDER) return 'count'
  if (s.buildings.werft < d.werft) return 'werft'
  if (s.unitQueue.length >= MAX_ORDERS) return 'queue'
  if (RESOURCE_KEYS.some((k) => s.res[k] < d.cost[k] * count)) return 'resources'
  const n = cloneState(s)
  for (const k of RESOURCE_KEYS) n.res[k] -= d.cost[k] * count
  const last = n.unitQueue[n.unitQueue.length - 1]
  const startAt = last ? Math.max(now, last.startAt + last.count * last.unitMs) : now
  n.unitQueue.push({ key, count, unitMs: Math.max(1000, Math.round(unitTime(key, s.buildings.werft, WORLD_SPEED) * breedMult(s.genes))), startAt })
  return n
}

export type ResearchError = 'unknown' | 'busy' | 'lab' | 'max' | 'resources'

/** Startet eine Genforschung. Erwartet einen bereits auf 
ow aufgelösten Zustand. */
export function startResearch(s: PlayerState, g: GeneKey, now: number): PlayerState | ResearchError {
  if (!GENES[g]) return 'unknown'
  if (s.research) return 'busy'
  if (s.buildings.genlabor < 1) return 'lab'
  const level = (s.genes[g] ?? 0) + 1
  if (level > geneCap(g, s.buildings.genlabor)) return 'max'
  const c = geneCost(g, level)
  if (RESOURCE_KEYS.some((k) => s.res[k] < c[k])) return 'resources'
  const n = cloneState(s)
  for (const k of RESOURCE_KEYS) n.res[k] -= c[k]
  n.research = { gene: g, level, finishAt: now + geneTime(g, level, s.buildings.genlabor, WORLD_SPEED) }
  return n
}
