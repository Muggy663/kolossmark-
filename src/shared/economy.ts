// Wirtschaftsregeln. Wird identisch im Client (Anzeige) und in Cloud Functions (Autorität) genutzt.
import { colossusPos, HOUR, type Belt, type Colossus } from './world'
import { alliesInRange, resonanceFactor, RESONANCE_RANGE } from './herds'
import {
  emptyGenes, geneCost, geneTime, geneCap, GENES, productionMult, breedMult, rangeBonus, stormResist, buildGeneMult, geneUnlocked, resGeneMult,
  type Genes, type GeneKey, type ResearchQueue,
} from './genome'
import { inStorm, stormFactors } from './storm'
import { planetFactors } from './planets'
import { colonyTotal, colonyStorageBonus, colonyBreedMult, type Colony } from './colonies'
import { outpostOutput, outpostCapStock, hasOutpost, OUTPOST_BELT_BONUS, type Outpost } from './outposts'
import { relicProd, relicBuild, relicBreed } from './relics'
import { emptyGoods, type Goods } from './frontier'
import { CLOAK_PRODUCTION } from './protection'
import { sternResearchMult, type Reputation } from './factions'
import { rebirthMult } from './evolution'
import { herzMarken } from './herzgate'
import { specProd, type SpecState } from './p9branch'
import { requirementList, requirementsMet, buildingTarget, geneTarget, unitTarget } from './requirements'
import {
  UNITS, MAX_ORDER, MAX_ORDERS, unitTime, emptyShips, emptyDefense, SHIP_KEYS,
  type Ships, type Defense, type UnitKey, type UnitOrder, type ShipKey, type DefenseKey,
} from './units'

export type ResourceKey = 'erz' | 'kristall' | 'plasma'
export type Resources = Record<ResourceKey, number>
export const RESOURCE_KEYS: ResourceKey[] = ['erz', 'kristall', 'plasma']

export type BuildingKey = 'erzbohrer' | 'kristallsieb' | 'plasmazapfer' | 'lager' | 'nervenzentrum' | 'werft' | 'genlabor' | 'heilnest' | 'sonar'
  | 'replikator' | 'traktor' | 'warpkern' | 'subraum' | 'deflektor' | 'holokammer' | 'hangar' | 'tresor'

export interface BuildingDef {
  name: string
  desc: string
  baseCost: Resources
  costFactor: number
  produces?: ResourceKey
  baseProdPerH?: number
  /** Höchststufe (sonst nur durch das Kolossherz begrenzt). */
  maxLevel?: number
}

/** Spielgeschwindigkeit des Servers. 1 = normal. */
export const WORLD_SPEED = 4

export const BUILDINGS: Record<BuildingKey, BuildingDef> = {
  erzbohrer: {
    name: 'Erzbohrer', desc: 'Bohrt Erz aus Asteroiden, die der Koloss streift.',
    baseCost: { erz: 55, kristall: 24, plasma: 0 }, costFactor: 1.5, produces: 'erz', baseProdPerH: 30,
  },
  kristallsieb: {
    name: 'Kristallsieb', desc: 'Filtert Kristallstaub aus dem All.',
    baseCost: { erz: 40, kristall: 26, plasma: 0 }, costFactor: 1.6, produces: 'kristall', baseProdPerH: 20,
  },
  plasmazapfer: {
    name: 'Plasmazapfer', desc: 'Zapft Plasma aus dem Kreislauf des Kolosses.',
    baseCost: { erz: 180, kristall: 110, plasma: 0 }, costFactor: 1.5, produces: 'plasma', baseProdPerH: 10,
  },
  lager: {
    name: 'Frachtgewölbe', desc: 'Erhöht die Lagerkapazität für alle Rohstoffe.',
    baseCost: { erz: 650, kristall: 380, plasma: 0 }, costFactor: 2,
  },
  nervenzentrum: {
    name: 'Kolossherz', desc: 'Das Hauptgebäude. Bestimmt den Rang deines Kolosses, wie hoch andere Gebäude wachsen dürfen und schaltet neue Gebäude frei. Jede Stufe verkürzt alle Bauzeiten um 10 %.',
    baseCost: { erz: 340, kristall: 260, plasma: 200 }, costFactor: 2,
  },
  werft: {
    name: 'Brutwerft', desc: 'Züchtet Schiffe und Türme. Höhere Stufen schalten stärkere Einheiten frei und beschleunigen die Zucht.',
    baseCost: { erz: 340, kristall: 280, plasma: 140 }, costFactor: 2,
  },
  genlabor: {
    name: 'Genlabor', desc: 'Entschlüsselt das Genom des Kolosses. Jede Stufe erlaubt zwei weitere Genstufen und forscht schneller.',
    baseCost: { erz: 300, kristall: 400, plasma: 150 }, costFactor: 2,
  },
  heilnest: {
    name: 'Heilnest', desc: 'Reparaturschwärme flicken nach einem Kampf um deinen Koloss einen Teil der zerstörten Schiffe. Jede Stufe +8 % (höchstens 60 %).',
    baseCost: { erz: 700, kristall: 550, plasma: 300 }, costFactor: 1.8,
  },
  sonar: {
    name: 'Sonar', desc: 'Ein Echoorgan im Schädel des Kolosses. Zeigt fremde Flotten in der Umgebung auf der Karte – auch, wenn sie gar nicht zu dir wollen. Jede Stufe vergrößert die Reichweite.',
    baseCost: { erz: 500, kristall: 800, plasma: 200 }, costFactor: 1.7,
  },
  tresor: {
    name: 'Tresorkammer', desc: 'Gepanzerte Kammern tief im Leib des Kolosses. Was darin liegt, findet kein Plünderer: Jede Stufe sichert mehr von jedem Rohstoff. Das Deflektorgitter schützt zusätzlich einen Teil vom Rest.',
    baseCost: { erz: 420, kristall: 300, plasma: 60 }, costFactor: 1.8,
  },
  hangar: {
    name: 'Schwarmhangar', desc: 'Höhlen im Leib des Kolosses, in denen deine Schiffe ruhen. Jede Stufe schafft mehr Liegeplätze – große Schiffe brauchen mehr Platz als kleine. Türme brauchen keinen.',
    baseCost: { erz: 250, kristall: 200, plasma: 40 }, costFactor: 1.6,
  },
  // ── Sternenfahrer-Technik: aus dem Wrack eines verschollenen Forschungsschiffs geborgen ──
  replikator: {
    name: 'Replikator', desc: 'Zerlegt Rohstoffe in Energie und setzt sie als anderen Rohstoff wieder zusammen – direkt an Bord, ohne Nomaden. Jede Stufe verbessert den Kurs.',
    baseCost: { erz: 500, kristall: 1300, plasma: 300 }, costFactor: 1.8, maxLevel: 9,
  },
  traktor: {
    name: 'Traktorstrahl', desc: 'Ein Strahlemitter am Bug zieht Beute in die Laderäume. Jede Stufe +6 % Ladekapazität aller Flotten.',
    baseCost: { erz: 900, kristall: 1100, plasma: 500 }, costFactor: 1.8, maxLevel: 15,
  },
  warpkern: {
    name: 'Warpkern', desc: 'Ein pulsierender Materie-Antimaterie-Kern. Jede Stufe +5 % Flottentempo – frisst aber viel Plasma.',
    baseCost: { erz: 800, kristall: 900, plasma: 1400 }, costFactor: 1.8, maxLevel: 15,
  },
  subraum: {
    name: 'Subraum-Relais', desc: 'Lauscht dem Subraum nach Wissen fremder Völker. Jede Stufe −5 % Forschungszeit.',
    baseCost: { erz: 700, kristall: 1500, plasma: 600 }, costFactor: 1.8, maxLevel: 12,
  },
  deflektor: {
    name: 'Deflektorgitter', desc: 'Ein Energieschirm um die Frachtgewölbe. Jede Stufe schützt 5 % deiner Vorräte vor Plünderung (höchstens 40 %).',
    baseCost: { erz: 1200, kristall: 1400, plasma: 700 }, costFactor: 1.8, maxLevel: 8,
  },
  holokammer: {
    name: 'Holokammer', desc: 'Simulierte Schlachten trainieren die Brut, bevor sie schlüpft. Jede Stufe −4 % Zuchtzeit.',
    baseCost: { erz: 1500, kristall: 1800, plasma: 900 }, costFactor: 1.8, maxLevel: 12,
  },
}

export const BUILDING_KEYS = Object.keys(BUILDINGS) as BuildingKey[]

/** Im passenden Asteroidengürtel produziert ein Gebäude so viel mehr. */
export const BELT_BONUS = 3

export interface BuildQueue { building: BuildingKey; level: number; finishAt: number; startAt?: number; /** Für das Kolossherz bezahlte Tiefenmarken (werden beim Abbruch erstattet). */ marken?: number }

export interface PlayerState {
  res: Resources
  buildings: Record<BuildingKey, number>
  queue: BuildQueue | null
  /** Zweiter Bauplatz (mit Chronit freigeschaltet bis slot2Until). */
  queue2?: BuildQueue | null
  /** Wartende Bauaufträge (bereits bezahlt, starten nacheinander auf Bauplatz 1). */
  buildQueue?: { building: BuildingKey; level: number; surcharge: number }[]
  slot2Until?: number
  /** Nachtliste (v0.105 p9): vorgemerkte Ausbauten, die automatisch starten, sobald der Bauplatz frei ist und die Rohstoffe reichen (bezahlt wird erst beim Start). */
  nightPlan?: BuildingKey[]
  /** Forschungszweig im Genlabor (v0.105 p9): Händlerin oder Kriegerin. */
  spec?: SpecState
  ships: Ships
  defense: Defense
  unitQueue: UnitOrder[]
  genes: Genes
  research: ResearchQueue | null
  /** Zweiter Forschungsplatz (mit Chronit freigeschaltet bis lab2Until). */
  research2?: ResearchQueue | null
  lab2Until?: number
  /** Gezähmte Kolosse (liefern Rohstoffe). */
  colonies?: Colony[]
  /** Außenposten in den Gürteln (liefern den Gürtel-Rohstoff, verstärken den Gürtelbonus). */
  outposts?: Outpost[]
  /** Vollständige Relikte (dauerhafte Boni) und gesammelte Fragmente. */
  relics?: string[]
  /** Flotten-Ausrüstung (Modulstufen). */
  equipment?: Partial<Record<string, number>>
  fragments?: Record<string, number>
  /** Ruf bei den Fraktionen (Punkte). */
  rep?: Reputation
  goods: Goods
  chronit: number
  /** Seit wann der Tarnnebel aktiv ist (Produktion gedrosselt). */
  cloakedSince?: number | null
  /** Aufholhilfe für Neulinge: erhöhte Produktion bis zu diesem Zeitpunkt. */
  boostUntil?: number
  /** Anzahl Wiedergeburten (dauerhafter Produktionsbonus). */
  rebirths?: number
  /** Tiefenmarken aus dem Riss (nötig für den Ausbau des Kolossherzens ab Stufe 8). */
  marken?: number
  lastUpdate: number
}

export function newPlayerState(now: number): PlayerState {
  return {
    res: { erz: 500, kristall: 300, plasma: 100 },
    buildings: { erzbohrer: 1, kristallsieb: 1, plasmazapfer: 0, lager: 0, nervenzentrum: 1, werft: 0, genlabor: 0, heilnest: 0, sonar: 0, replikator: 0, traktor: 0, warpkern: 0, subraum: 0, deflektor: 0, holokammer: 0, hangar: 0, tresor: 0 },
    queue: null,
    ships: emptyShips(),
    defense: emptyDefense(),
    unitQueue: [],
    genes: emptyGenes(),
    research: null,
    goods: emptyGoods(),
    chronit: START_CHRONIT,
    boostUntil: now + NEWBIE_BOOST_MS,
    lastUpdate: now,
  }
}
/** Aufholhilfe: Neue Kolosse produzieren in der ersten Woche 50 % mehr. */
export const NEWBIE_BOOST_MS = 7 * 24 * HOUR
export const NEWBIE_BOOST = 1.5

/**
 * Kopiert nur die Spielfelder. Funktioniert auch mit Vue-Proxies (structuredClone nicht)
 * und ergänzt Felder, die ältere Spielstände noch nicht haben.
 */
export function cloneState(s: PlayerState): PlayerState {
  const fresh = newPlayerState(s.lastUpdate)
  return {
    res: { erz: s.res.erz, kristall: s.res.kristall, plasma: s.res.plasma },
    buildings: { ...fresh.buildings, ...s.buildings },
    queue: s.queue ? { building: s.queue.building, level: s.queue.level, finishAt: s.queue.finishAt, ...(s.queue.startAt ? { startAt: s.queue.startAt } : {}), ...(s.queue.marken ? { marken: s.queue.marken } : {}) } : null,
    ...(s.marken != null ? { marken: s.marken } : {}),
    queue2: s.queue2 ? { building: s.queue2.building, level: s.queue2.level, finishAt: s.queue2.finishAt, ...(s.queue2.startAt ? { startAt: s.queue2.startAt } : {}), ...(s.queue2.marken ? { marken: s.queue2.marken } : {}) } : null,
    slot2Until: s.slot2Until ?? 0,
    ...(s.nightPlan?.length ? { nightPlan: [...s.nightPlan] } : {}),
    ...(s.spec ? { spec: { ...s.spec } } : {}),
    buildQueue: (s.buildQueue ?? []).map((q) => ({ building: q.building, level: q.level, surcharge: q.surcharge })),
    ships: { ...fresh.ships, ...(s.ships ?? {}) },
    defense: { ...fresh.defense, ...(s.defense ?? {}) },
    unitQueue: (s.unitQueue ?? []).map((o) => ({ key: o.key, count: o.count, unitMs: o.unitMs, startAt: o.startAt })),
    genes: { ...fresh.genes, ...(s.genes ?? {}) },
    research: s.research ? { gene: s.research.gene, level: s.research.level, finishAt: s.research.finishAt, ...(s.research.startAt ? { startAt: s.research.startAt } : {}) } : null,
    research2: s.research2 ? { gene: s.research2.gene, level: s.research2.level, finishAt: s.research2.finishAt, ...(s.research2.startAt ? { startAt: s.research2.startAt } : {}) } : null,
    lab2Until: s.lab2Until ?? 0,
    relics: [...(s.relics ?? [])],
    equipment: { ...(s.equipment ?? {}) },
    fragments: { ...(s.fragments ?? {}) },
    rep: { ...(s.rep ?? {}) },
    colonies: (s.colonies ?? []).map((c) => ({ id: c.id, name: c.name, level: c.level, tier: c.tier, tamedAt: c.tamedAt, ...(c.modules ? { modules: { ...c.modules } } : {}) })),
    outposts: (s.outposts ?? []).map((o) => ({ belt: o.belt, level: o.level, builtAt: o.builtAt, ...(o.stock ? { stock: o.stock } : {}) })),
    goods: { ...fresh.goods, ...(s.goods ?? {}) },
    chronit: s.chronit ?? START_CHRONIT,
    cloakedSince: s.cloakedSince ?? null,
    boostUntil: s.boostUntil ?? 0,
    rebirths: s.rebirths ?? 0,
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
export function buildTime(b: BuildingKey, level: number, nervenzentrum: number, genes?: Partial<Genes>): number {
  const c = cost(b, level)
  const hours = (c.erz + c.kristall) / 2500 / (1 + nervenzentrum * 0.1) / WORLD_SPEED * buildGeneMult(genes)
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
  // Ganze Texte je Rohstoff, damit die Übersetzung sie als Muster findet
  if (d.produces) { const v = n(buildingOutput(b, level)); return d.produces === 'erz' ? `+${v} Erz/h` : d.produces === 'kristall' ? `+${v} Kristall/h` : `+${v} Plasma/h` }
  switch (b) {
    case 'lager': return `Lager ${n(capacity(level))}`
    case 'tresor': return level ? `${n(vaultSafe(level))} je Rohstoff sicher` : 'nichts gesichert'
    case 'nervenzentrum': return `Bauzeit −${Math.round((1 - 1 / (1 + level * 0.1)) * 100)} % · Grenze ${level * 3 + 2}`
    case 'werft': return level ? `Zucht ${level + 1}× so schnell` : 'keine Zucht'
    case 'genlabor': return level ? `Gene bis Stufe ${level * 2}` : 'keine Forschung'
    case 'sonar': return level ? `Reichweite ${sonarRange(level)}` : 'kein Sonar'
    case 'heilnest': return level ? `repariert ${Math.round(Math.min(0.6, 0.08 * level) * 100)} % der Schiffsverluste` : 'keine Reparatur'
    case 'hangar': return `${n(hangarCapacity(level))} Liegeplätze`
    case 'replikator': return level ? `Kurs ${Math.round(replicatorRate(level) * 100)} %` : 'kein Replikator'
    case 'traktor': return `+${level * 6} % Ladung`
    case 'warpkern': return `+${level * 5} % Flottentempo`
    case 'subraum': return `−${Math.round((1 - relayResearch(level)) * 100)} % Forschungszeit`
    case 'deflektor': return `${Math.round(deflectorShare(level) * 100)} % der Vorräte geschützt`
    case 'holokammer': return `−${Math.round((1 - holoBreed(level)) * 100)} % Zuchtzeit`
    default: return ''
  }
}

/** Verdunstungsrate des Überschusses über dem Lager (pro Stunde). */
export const OVERLOAD_DECAY = 0.03
export function isOverloaded(s: PlayerState) {
  const cap = storeCap(s)
  return RESOURCE_KEYS.some((k) => s.res[k] > cap * 1.001)
}

export function capacity(lagerLevel: number, extra = 0): number {
  return Math.round(5000 * Math.pow(1.8, lagerLevel)) + extra
}
/** Lagerkapazität eines Spielstands inklusive Speicherkammern der Kolonien (ohne Kolonie-Gebäude = capacity). */
export const storeCap = (s: Pick<PlayerState, 'buildings' | 'colonies'>): number => capacity(s.buildings.lager, colonyStorageBonus(s.colonies))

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
  state: PlayerState, c: Colossus, belts: Belt[], from: number, to: number, allies: Colossus[] = [], herdMult = 1,
): Resources {
  const base = baseProduction(state.buildings)
  const genes = state.genes ?? emptyGenes()
  const gene = productionMult(genes) * relicProd(state.relics) * rebirthMult(state.rebirths) * (state.cloakedSince ? CLOAK_PRODUCTION : 1) * specProd(state.spec)
  const range = RESONANCE_RANGE + rangeBonus(genes)
  const resist = stormResist(genes)
  const gained: Resources = { erz: 0, kristall: 0, plasma: 0 }
  // Außenposten sammeln Vorrat und liefern ihn beim Durchzug durch ihren Gürtel (Arbeitskopie, am Ende zurückgeschrieben)
  const ops = (state.outposts ?? []).map((o) => ({ ...o }))
  for (let t = from; t < to; t += SAMPLE) {
    const dtH = (Math.min(SAMPLE, to - t)) / HOUR
    const f = productionFactors(c, belts, t, allies, range, resist)
    const boost = t < (state.boostUntil ?? 0) ? NEWBIE_BOOST : 1
    const supply = outpostSupply(state, f.belt)
    for (const k of RESOURCE_KEYS) gained[k] += base[k] * dtH * gene * f[k] * herdMult * resGeneMult(genes, k) * boost * (f.belt?.resource === k ? supply : 1)
    for (const o of ops) {
      const b = belts.find((x) => x.id === o.belt)
      if (!b) continue
      o.stock = Math.min(outpostCapStock(b.resource, o.level), (o.stock ?? 0) + outpostOutput(b.resource, o.level) * dtH)
      if (f.belt?.id === b.id) { gained[b.resource] += o.stock; o.stock = 0 }
    }
  }
  if (state.outposts) state.outposts = ops
  // Kolonien liefern unabhängig vom Ort (im Tarnnebel gedrosselt)
  const col = colonyTotal(state.colonies)
  const colF = (Math.max(0, to - from) / HOUR) * (state.cloakedSince ? CLOAK_PRODUCTION : 1)
  for (const k of RESOURCE_KEYS) gained[k] += col[k] * colF
  return gained
}
/** Versorgung: eigener Außenposten im aktuellen Gürtel hebt den Gürtelbonus von ×3 auf ×4. */
export const outpostSupply = (state: Pick<PlayerState, 'outposts'>, belt: Belt | null) => belt && hasOutpost(state.outposts, belt.id) ? OUTPOST_BELT_BONUS / BELT_BONUS : 1

/** Alle ortsabhängigen Faktoren (Gürtel, Resonanz, Sturm) zum Zeitpunkt t. */
export function productionFactors(
  c: Colossus, belts: Belt[], t: number, allies: Colossus[], range = RESONANCE_RANGE, resist = 0,
): Resources & { storm: boolean; belt: Belt | null; reso: number; planet: Resources } {
  const belt = beltAt(c, belts, t)
  const reso = resonanceFactor(c, allies, t, range)
  // Neulingsschutz schirmt auch vor dem Leerensturm ab (die ersten Tage sollen nicht bestraft werden)
  const storm = inStorm(colossusPos(c, t), t) && !((c.protectedUntil ?? 0) > t)
  const sf = storm ? stormFactors(resist, allies.length ? alliesInRange(c, allies, t, range).length : 0) : { erz: 1, kristall: 1, plasma: 1 }
  const planet = planetFactors(c, t)
  const out = { storm, belt, reso, planet, erz: 0, kristall: 0, plasma: 0 }
  for (const k of RESOURCE_KEYS) out[k] = reso * sf[k] * planet[k] * (belt?.resource === k ? BELT_BONUS : 1)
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
export function resolve(state: PlayerState, c: Colossus, belts: Belt[], now: number, allies: Colossus[] = [], herdMult = 1): PlayerState {
  const s = cloneState(state)
  const step = (until: number) => {
    if (until <= s.lastUpdate) return
    const g = produce(s, c, belts, s.lastUpdate, until, allies, herdMult)
    const cap = storeCap(s)
    const dtH = (until - s.lastUpdate) / HOUR
    for (const k of RESOURCE_KEYS) {
      if (s.res[k] < cap) s.res[k] = Math.min(cap, s.res[k] + g[k])
      // Überladung: der Überschuss über dem Lager verdunstet langsam
      else if (s.res[k] > cap) s.res[k] = cap + (s.res[k] - cap) * Math.exp(-OVERLOAD_DECAY * dtH)
    }
    s.lastUpdate = until
  }
  // Fertige Bauten und Forschungen in zeitlicher Reihenfolge anwenden.
  // Als Schleife, weil ein fertiger Bau den nächsten Auftrag aus der Warteschlange startet.
  let nightTried = false
  for (let guard = 0; guard < 50; guard++) {
    const cand: { at: number; apply: () => void }[] = []
    if (s.queue && s.queue.finishAt <= now) {
      const q = s.queue
      cand.push({ at: q.finishAt, apply: () => { s.buildings[q.building] = q.level; s.queue = null; startNextQueued(s, q.finishAt); if (!s.queue) startNight(s, q.finishAt) } })
    }
    if (s.queue2 && s.queue2.finishAt <= now) {
      const q = s.queue2
      cand.push({ at: q.finishAt, apply: () => { s.buildings[q.building] = q.level; s.queue2 = null } })
    }
    if (s.research && s.research.finishAt <= now) {
      const r = s.research
      cand.push({ at: r.finishAt, apply: () => { s.genes[r.gene] = r.level; s.research = null } })
    }
    if (s.research2 && s.research2.finishAt <= now) {
      const r = s.research2
      cand.push({ at: r.finishAt, apply: () => { s.genes[r.gene] = r.level; s.research2 = null } })
    }
    // Nachtliste: Bauplatz frei und erster Eintrag leistbar (Zeitpunkt aus der Produktion bis `now` geschätzt)
    if (!s.queue && s.nightPlan?.length && !nightTried) {
      const at = nightReadyAt(s, c, belts, now, allies, herdMult)
      if (at != null) cand.push({ at, apply: () => { nightTried = true; startNight(s, at) } })
    }
    if (!cand.length) break
    const ev = cand.sort((a, b) => a.at - b.at)[0]
    step(ev.at); ev.apply()
  }  step(now)
  if (!s.queue && s.nightPlan?.length) startNight(s, now)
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
  return b === 'nervenzentrum' ? 30 : Math.min(BUILDINGS[b].maxLevel ?? Infinity, herz * 3 + 2)
}
/** Benötigte Kolossherz-Stufe, um ein Gebäude zu errichten. */
/** Voraussetzungen (Gebäude und Gene) für eine Gebäudestufe. Die Tabelle steht in requirements.ts. */
export function buildingRequirements(b: BuildingKey, level: number) {
  return requirementList(buildingTarget(b, level))
}
/** Erste fehlende Voraussetzung oder null. */
export function missingRequirement(s: Pick<PlayerState, 'buildings' | 'genes'>, b: BuildingKey, level: number) {
  return requirementsMet(s, buildingTarget(b, level)).missing[0] ?? null
}
export const BUILDING_UNLOCK: Partial<Record<BuildingKey, number>> = { genlabor: 2, heilnest: 3, sonar: 2, replikator: 3, traktor: 4, warpkern: 4, subraum: 5, deflektor: 5, holokammer: 6, tresor: 2 }
/** Gebäude der Sternenfahrer-Technik (eigene Reihe in der Stadtansicht). */
export const TECH_BUILDINGS: BuildingKey[] = ['replikator', 'traktor', 'warpkern', 'subraum', 'deflektor', 'holokammer']
// Effekte der Technik-Gebäude
export const warpSpeed = (lv = 0) => 1 + 0.05 * (lv || 0)
export const tractorCargo = (lv = 0) => 1 + 0.06 * (lv || 0)
export const relayResearch = (lv = 0) => Math.pow(0.95, lv || 0)
export const holoBreed = (lv = 0) => Math.pow(0.96, lv || 0)
export const deflectorShare = (lv = 0) => Math.min(0.4, 0.05 * (lv || 0))
/** Tresorkammer: so viel von jedem Rohstoff ist sicher (ein Fünftel eines gleich hohen Frachtgewölbes). */
export const vaultSafe = (lv = 0) => (lv || 0) > 0 ? Math.round(1000 * Math.pow(1.8, lv)) : 0
/** Plünderbarer Teil der Vorräte: Die Tresorkammer sichert eine feste Menge, das Deflektorgitter einen Anteil vom Rest. */
export function lootableRes(res: Resources, b: Partial<Record<BuildingKey, number>>): Resources {
  const safe = vaultSafe(b.tresor), keep = 1 - deflectorShare(b.deflektor)
  return { erz: Math.max(0, res.erz - safe) * keep, kristall: Math.max(0, res.kristall - safe) * keep, plasma: Math.max(0, res.plasma - safe) * keep }
}
/** Wert der Rohstoffe für den Replikator (wie bei den Nomaden: Kristall 1,6 · Plasma 3 Erz). */
export const REPLICATOR_VALUE: Resources = { erz: 1, kristall: 1.6, plasma: 3 }
/** Anteil des Werts, der beim Umwandeln ankommt (Stufe 1: 62 %, höchstens 78 % – darüber entstünde mit Nomaden-Tageskursen eine Gewinnschleife). */
export const REPLICATOR_MAX_RATE = 0.78
export const replicatorRate = (lv: number, genes?: Partial<Genes>) => lv > 0 ? Math.min(REPLICATOR_MAX_RATE, 0.6 + 0.02 * lv + 0.01 * (genes?.replikatormatrix ?? 0)) : 0
export function replicatorQuote(lv: number, genes: Partial<Genes> | undefined, from: ResourceKey, to: ResourceKey, amount: number) {
  if (from === to || amount <= 0) return 0
  return Math.floor((amount * REPLICATOR_VALUE[from] / REPLICATOR_VALUE[to]) * replicatorRate(lv, genes))
}
/** Höchstens so viel Rohstoff je Umwandlung (Stufe × 5.000). */
export const replicatorMax = (lv: number) => lv * 5000
export type ReplicateError = 'level' | 'amount' | 'resources' | 'same'
export function replicate(s: PlayerState, from: ResourceKey, to: ResourceKey, amount: number): PlayerState | ReplicateError {
  const lv = s.buildings.replikator ?? 0
  if (!lv) return 'level'
  if (from === to) return 'same'
  if (!Number.isInteger(amount) || amount < 1 || amount > replicatorMax(lv)) return 'amount'
  if (s.res[from] < amount) return 'resources'
  const got = replicatorQuote(lv, s.genes, from, to, amount)
  if (got < 1) return 'amount'
  const n = cloneState(s)
  n.res[from] -= amount
  n.res[to] += got
  return n
}

/** Anteil zerstörter Verteidigungsschiffe, den das Heilnest nach dem Kampf repariert. */
/** Sonar-Reichweite in Karteneinheiten. */
export const sonarRange = (lv: number) => lv > 0 ? 260 + lv * 130 : 0
export const heilnestShare = (lv: number) => Math.min(0.6, 0.08 * (lv || 0))
/** Reparierte Schiffe: Anteil der Verluste, abgerundet. */
export function repairedShips(before: Partial<Ships>, after: Partial<Ships>, lv: number): Partial<Ships> {
  const share = heilnestShare(lv)
  const out: Partial<Ships> = {}
  if (share <= 0) return out
  for (const k of SHIP_KEYS) {
    const n = Math.floor(Math.max(0, (before[k] ?? 0) - (after[k] ?? 0)) * share)
    if (n > 0) out[k] = n
  }
  return out
}

export type BuildError = 'busy' | 'resources' | 'unknown' | 'cap' | 'locked' | 'req' | 'marken'

/** Startet einen Ausbau. Erwartet einen bereits auf `now` aufgelösten Zustand. */
export function startBuild(s: PlayerState, b: BuildingKey, now: number, markenGate = false): PlayerState | BuildError {
  if (!BUILDINGS[b]) return 'unknown'
  // Zweiter Bauplatz: nur wenn freigeschaltet und nicht dasselbe Gebäude
  const useSlot2 = !!s.queue && hasSlot2(s, now)
  if (s.queue && (!useSlot2 || s.queue2)) return 'busy'
  if (s.queue?.building === b || s.queue2?.building === b || (s.buildQueue ?? []).some((q) => q.building === b)) return 'busy'
  const level = s.buildings[b] + 1
  if (s.buildings.nervenzentrum < (BUILDING_UNLOCK[b] ?? 0)) return 'locked'
  if (level > buildingCap(b, s.buildings.nervenzentrum)) return 'cap'
  if (missingRequirement(s, b, level)) return 'req'
  const c = cost(b, level)
  if (RESOURCE_KEYS.some((k) => s.res[k] < c[k])) return 'resources'
  const needM = markenGate && b === 'nervenzentrum' ? herzMarken(level) : 0
  if ((s.marken ?? 0) < needM) return 'marken'
  const n = cloneState(s)
  for (const k of RESOURCE_KEYS) n.res[k] -= c[k]
  if (needM > 0) n.marken = (n.marken ?? 0) - needM
  const q = { ...(needM > 0 ? { marken: needM } : {}), building: b, level, startAt: now, finishAt: now + Math.round(buildTime(b, level, s.buildings.nervenzentrum, s.genes) * relicBuild(s.relics)) }
  if (useSlot2) n.queue2 = q; else n.queue = q
  return n
}

// ───────── Bauwarteschlange ─────────
/** Höchstens so viele wartende Aufträge. */
export const BUILD_QUEUE_MAX = 3
/** Aufschlag auf die Baukosten je Platz in der Warteschlange (1. +15 %, 2. +30 %, 3. +50 %). */
export const QUEUE_SURCHARGE = [0.15, 0.3, 0.5]
/** Nächste Stufe eines Gebäudes unter Berücksichtigung laufender und wartender Aufträge. */
export function plannedLevel(s: PlayerState, b: BuildingKey) {
  let lv = s.buildings[b]
  if (s.queue?.building === b) lv = Math.max(lv, s.queue.level)
  if (s.queue2?.building === b) lv = Math.max(lv, s.queue2.level)
  for (const q of s.buildQueue ?? []) if (q.building === b) lv = Math.max(lv, q.level)
  return lv + 1
}
/** Kosten eines Warteschlangen-Auftrags inklusive Aufschlag. */
export function queuedCost(s: PlayerState, b: BuildingKey) {
  const lv = plannedLevel(s, b)
  const pos = (s.buildQueue ?? []).length
  const sur = QUEUE_SURCHARGE[Math.min(pos, QUEUE_SURCHARGE.length - 1)]
  const c = cost(b, lv)
  return { level: lv, surcharge: sur, cost: { erz: Math.round(c.erz * (1 + sur)), kristall: Math.round(c.kristall * (1 + sur)), plasma: Math.round(c.plasma * (1 + sur)) } }
}
export type QueueError = 'busyfree' | 'full' | 'cap' | 'locked' | 'resources' | 'unknown' | 'req' | 'marken'
/** Auftrag hinten anhängen (nur wenn der Bauplatz belegt ist). Kosten inkl. Aufschlag werden sofort bezahlt. */
export function enqueueBuild(s: PlayerState, b: BuildingKey, markenGate = false): PlayerState | QueueError {
  if (!BUILDINGS[b]) return 'unknown'
  if (!s.queue) return 'busyfree'
  // Das Kolossherz kostet ab Stufe 8 Tiefenmarken und lässt sich deshalb nicht einreihen
  if (markenGate && b === 'nervenzentrum' && herzMarken(plannedLevel(s, b)) > 0) return 'marken'
  if ((s.buildQueue ?? []).length >= BUILD_QUEUE_MAX) return 'full'
  if (s.buildings.nervenzentrum < (BUILDING_UNLOCK[b] ?? 0)) return 'locked'
  const q = queuedCost(s, b)
  if (q.level > buildingCap(b, s.buildings.nervenzentrum)) return 'cap'
  if (missingRequirement(s, b, q.level)) return 'req'
  if (RESOURCE_KEYS.some((k) => s.res[k] < q.cost[k])) return 'resources'
  const n = cloneState(s)
  for (const k of RESOURCE_KEYS) n.res[k] -= q.cost[k]
  n.buildQueue = [...(n.buildQueue ?? []), { building: b, level: q.level, surcharge: q.surcharge }]
  return n
}
/** Wartenden Auftrag streichen: volle Erstattung inklusive Aufschlag (er hatte ja noch nicht begonnen). */
export function dequeueBuild(s: PlayerState, i: number): PlayerState | 'none' {
  const q = (s.buildQueue ?? [])[i]
  if (!q) return 'none'
  const n = cloneState(s)
  // Spätere Aufträge desselben Gebäudes bauen auf diesem auf – sie fallen mit weg
  const drop = n.buildQueue!.filter((x, j) => j === i || (j > i && x.building === q.building))
  for (const d of drop) { const c = cost(d.building, d.level); for (const k of RESOURCE_KEYS) n.res[k] += Math.round(c[k] * (1 + d.surcharge)) }
  n.buildQueue = n.buildQueue!.filter((x) => !drop.includes(x))
  return n
}
/** Nächsten wartenden Auftrag auf Bauplatz 1 starten (wird beim Fertigwerden aufgerufen). */
function startNextQueued(s: PlayerState, at: number) {
  const next = (s.buildQueue ?? [])[0]
  if (!next) return
  s.buildQueue = s.buildQueue!.slice(1)
  const dur = Math.round(buildTime(next.building, next.level, s.buildings.nervenzentrum, s.genes) * relicBuild(s.relics))
  s.queue = { building: next.building, level: next.level, startAt: at, finishAt: at + dur }
}

/** Nachtliste: höchstens so viele vorgemerkte Ausbauten. */
export const NIGHT_PLAN_MAX = 3
/**
 * Startet den ersten Eintrag der Nachtliste auf Bauplatz 1 (nur wenn er frei ist). Bezahlt wird jetzt, einmal.
 * Fehlen nur Rohstoffe, bleibt der Eintrag stehen; ist er dauerhaft unmöglich (Stufe/Voraussetzung/Marken), fällt er weg und der nächste kommt dran.
 */
export function startNight(s: PlayerState, at: number): boolean {
  while (!s.queue && s.nightPlan?.length) {
    const b = s.nightPlan[0]
    const r = startBuild(s, b, at, true)
    if (r === 'resources' || r === 'busy') return false
    if (typeof r === 'string') { s.nightPlan = s.nightPlan.slice(1); continue }
    s.res = r.res; s.queue = r.queue; s.queue2 = r.queue2; s.marken = r.marken
    s.nightPlan = s.nightPlan.slice(1)
    return true
  }
  return false
}
/** Geschätzter Zeitpunkt, ab dem der erste Nachtlisten-Eintrag leistbar ist (höchstens `now`), sonst null. */
function nightReadyAt(s: PlayerState, c: Colossus, belts: Belt[], now: number, allies: Colossus[], herdMult: number): number | null {
  const b = s.nightPlan?.[0]
  if (!b || !BUILDINGS[b]) return s.lastUpdate
  const need = cost(b, s.buildings[b] + 1)
  if (RESOURCE_KEYS.every((k) => s.res[k] >= need[k])) return s.lastUpdate
  if (now <= s.lastUpdate) return null
  const g = produce(cloneState(s), c, belts, s.lastUpdate, now, allies, herdMult)
  const cap = storeCap(s)
  let frac = 0
  for (const k of RESOURCE_KEYS) {
    const d = need[k] - s.res[k]
    if (d <= 0) continue
    if (need[k] > cap || g[k] <= 0 || g[k] < d) return null
    frac = Math.max(frac, d / g[k])
  }
  return Math.min(now, Math.ceil(s.lastUpdate + frac * (now - s.lastUpdate)))
}
// ───────── Zweiter Bauplatz ─────────
export const SLOT2_COST = 30
export const SLOT2_HOURS = 24
export const hasSlot2 = (s: Pick<PlayerState, 'slot2Until'>, now: number) => (s.slot2Until ?? 0) > now
/** Zweiten Bauplatz für 24 h freischalten oder verlängern. */
export function buySlot2(s: PlayerState, now: number): PlayerState | 'chronit' {
  if ((s.chronit ?? 0) < SLOT2_COST) return 'chronit'
  const n = cloneState(s)
  n.chronit -= SLOT2_COST
  n.slot2Until = Math.max(now, s.slot2Until ?? 0) + SLOT2_HOURS * HOUR
  return n
}
// Zweiter Forschungsplatz (gleiches Prinzip)
export const LAB2_COST = 35
export const hasLab2 = (s: Pick<PlayerState, 'lab2Until'>, now: number) => (s.lab2Until ?? 0) > now
export function buyLab2(s: PlayerState, now: number): PlayerState | 'chronit' {
  if ((s.chronit ?? 0) < LAB2_COST) return 'chronit'
  const n = cloneState(s)
  n.chronit -= LAB2_COST
  n.lab2Until = Math.max(now, s.lab2Until ?? 0) + SLOT2_HOURS * HOUR
  return n
}
// ───────── Chronit: Beschleunigen, Abbrechen ─────────
export const CHRONIT_MINUTES = 5
export const START_CHRONIT = 40
/** Chronit-Preis, um `ms` Restzeit zu überspringen (1 Chronit je angefangene 5 Minuten). */
export const chronitCost = (ms: number) => Math.max(1, Math.ceil(ms / (CHRONIT_MINUTES * 60_000)))

/** Restzeit der aktuellen Zucht (erster Auftrag). */
export function unitOrderRemaining(s: PlayerState, i: number, now: number) {
  const o = s.unitQueue[i]
  return o ? Math.max(0, o.startAt + o.count * o.unitMs - now) : 0
}

/** Startzeiten der Aufträge nach einer Änderung neu verketten. */
function rechain(s: PlayerState, now: number) {
  // Der erste Auftrag läuft weiter bzw. startet jetzt, alle weiteren schließen lückenlos an
  if (s.unitQueue[0] && s.unitQueue[0].startAt > now) s.unitQueue[0].startAt = now
  for (let i = 1; i < s.unitQueue.length; i++) {
    const p = s.unitQueue[i - 1]
    s.unitQueue[i].startAt = Math.max(now, p.startAt + p.count * p.unitMs)
  }
}

export type CancelError = 'none'
/** Höchste Erstattung beim Abbrechen (sofortiges Abbrechen kostet 5 %). */
export const MAX_REFUND = 0.95

/** Anteil der Restzeit (0..1) → Erstattungsquote. */
const refundOf = (remaining: number, total: number) => Math.min(MAX_REFUND, Math.max(0, total > 0 ? remaining / total : 0))

/** Erstattungsquote, falls jetzt abgebrochen wird. */
export function refundShare(s: PlayerState, kind: SpeedKind, index: number, now: number): number {
  const bq = kind === 'build' ? s.queue : kind === 'build2' ? s.queue2 : null
  if (bq) {
    const q = bq
    const total = q.startAt ? q.finishAt - q.startAt : buildTime(q.building, q.level, s.buildings.nervenzentrum, s.genes)
    return refundOf(q.finishAt - now, total)
  }
  const rq = kind === 'research' ? s.research : kind === 'research2' ? s.research2 : null
  if (rq) {
    const r = rq
    const total = r.startAt ? r.finishAt - r.startAt : geneTime(r.gene, r.level, Math.max(1, s.buildings.genlabor), WORLD_SPEED) * relayResearch(s.buildings.subraum)
    return refundOf(r.finishAt - now, total)
  }
  if (kind === 'units' && s.unitQueue[index]) {
    const o = s.unitQueue[index]
    return refundOf(unitOrderRemaining(s, index, now), o.count * o.unitMs)
  }
  return 0
}

const scaled = (c: Resources, f: number): Resources =>
  ({ erz: Math.floor(c.erz * f), kristall: Math.floor(c.kristall * f), plasma: Math.floor(c.plasma * f) })

export function cancelBuild(s: PlayerState, now: number, slot2 = false): PlayerState | CancelError {
  const q = slot2 ? s.queue2 : s.queue
  if (!q) return 'none'
  const n = cloneState(s)
  const back = scaled(cost(q.building, q.level), refundShare(s, slot2 ? 'build2' : 'build', 0, now))
  for (const k of RESOURCE_KEYS) n.res[k] += back[k]
  if (q.marken) n.marken = (n.marken ?? 0) + q.marken
  if (slot2) n.queue2 = null; else { n.queue = null; startNextQueued(n, now) }
  return n
}

export function cancelResearch(s: PlayerState, now: number, slot2 = false): PlayerState | CancelError {
  const r = slot2 ? s.research2 : s.research
  if (!r) return 'none'
  const n = cloneState(s)
  const back = scaled(geneCost(r.gene, r.level), refundShare(s, slot2 ? 'research2' : 'research', 0, now))
  for (const k of RESOURCE_KEYS) n.res[k] += back[k]
  if (slot2) n.research2 = null; else n.research = null
  return n
}

/** Bricht einen Zuchtauftrag ab. Erstattet wird anteilig nach Restzeit. */
export function cancelUnits(s: PlayerState, i: number, now: number): PlayerState | CancelError {
  const o = s.unitQueue[i]
  if (!o) return 'none'
  const n = cloneState(s)
  const total = UNITS[o.key].cost
  const back = scaled({ erz: total.erz * o.count, kristall: total.kristall * o.count, plasma: total.plasma * o.count }, refundShare(s, 'units', i, now))
  for (const k of RESOURCE_KEYS) n.res[k] += back[k]
  n.unitQueue.splice(i, 1)
  rechain(n, now)
  return n
}
export type SpeedKind = 'build' | 'build2' | 'research' | 'research2' | 'units'
export type SpeedError = 'none' | 'chronit'

// Kostenlos sofort fertig, wenn nur noch wenig Restzeit übrig ist: nur Bau und Forschung, nicht die Zucht
// (Zuchtaufträge ließen sich sonst in viele kleine Teile zerlegen). Einsteiger bis Kolossherz 2 großzügiger,
// damit die Einweisung nicht an Wartezeiten von 5 bis 10 Minuten hängt.
export const FREE_FINISH_MS = 3 * 60_000
export const FREE_FINISH_NEW_MS = 10 * 60_000
export const FREE_FINISH_NEW_HERZ = 2
export const freeFinishMs = (s: Pick<PlayerState, 'buildings'>) => (s.buildings.nervenzentrum ?? 1) <= FREE_FINISH_NEW_HERZ ? FREE_FINISH_NEW_MS : FREE_FINISH_MS
/** Restzeit des Auftrags (ms) oder null, wenn dort nichts läuft. */
function speedRemaining(s: PlayerState, kind: SpeedKind, now: number): number | null {
  const q = kind === 'build' ? s.queue : kind === 'build2' ? s.queue2 : kind === 'research' ? s.research : kind === 'research2' ? s.research2 : null
  if (kind === 'units') return s.unitQueue[0] ? unitOrderRemaining(s, 0, now) : null
  return q ? Math.max(0, q.finishAt - now) : null
}
/** Läuft dort etwas, das gerade kostenlos fertiggestellt werden kann? */
export function speedFree(s: PlayerState, kind: SpeedKind, now: number): boolean {
  const rem = speedRemaining(s, kind, now)
  return rem !== null && kind !== 'units' && rem <= freeFinishMs(s)
}
/** Preis für sofortiges Fertigstellen (0 = nichts läuft oder kostenlos, siehe speedFree). */
export function speedCost(s: PlayerState, kind: SpeedKind, now: number): number {
  const rem = speedRemaining(s, kind, now)
  if (rem === null || speedFree(s, kind, now)) return 0
  return chronitCost(rem)
}

/** Stellt Bau, Forschung oder den ersten Zuchtauftrag sofort fertig. Danach `resolve` aufrufen. */
export function speedUp(s: PlayerState, kind: SpeedKind, now: number): PlayerState | SpeedError {
  if (speedRemaining(s, kind, now) === null) return 'none'
  const price = speedCost(s, kind, now)
  if ((s.chronit ?? 0) < price) return 'chronit'
  const n = cloneState(s)
  n.chronit -= price
  if (kind === 'build') n.queue!.finishAt = now
  else if (kind === 'build2') n.queue2!.finishAt = now
  else if (kind === 'research') n.research!.finishAt = now
  else if (kind === 'research2') n.research2!.finishAt = now
  else {
    const o = n.unitQueue[0]
    o.startAt = now - o.count * o.unitMs
    let prevEnd = now
    for (let i = 1; i < n.unitQueue.length; i++) {
      n.unitQueue[i].startAt = prevEnd
      prevEnd += n.unitQueue[i].count * n.unitQueue[i].unitMs
    }
  }
  return n
}

// ───────── Schwarmhangar: Liegeplätze für Schiffe ─────────
/** Platzbedarf eines Schiffs (nach Größe, Jäger = 1). */
export const shipSpace = (k: ShipKey) => { const c = UNITS[k].cost; return Math.max(1, Math.round((c.erz + c.kristall + c.plasma) / 400)) }
/** Liegeplätze bei Hangarstufe `lv` (ohne Hangar 300). */
export const hangarCapacity = (lv = 0) => Math.round(300 * Math.pow(1.55, lv || 0))
/** Belegte Plätze: daheim, unterwegs und in der Zucht. */
export function hangarUsed(s: Pick<PlayerState, 'ships' | 'unitQueue'>, away?: Partial<Ships>) {
  let used = 0
  for (const k of SHIP_KEYS) used += ((s.ships[k] ?? 0) + (away?.[k] ?? 0)) * shipSpace(k)
  for (const o of s.unitQueue) if (UNITS[o.key].kind === 'ship') used += o.count * shipSpace(o.key as ShipKey)
  return used
}
export type UnitError = 'unknown' | 'count' | 'werft' | 'gene' | 'req' | 'resources' | 'queue' | 'hangar'

/**
 * Gibt einen Zuchtauftrag in Auftrag. Erwartet einen bereits auf `now` aufgelösten Zustand.
 * `herdMult`: Zuchtzeit-Faktor aus Herdenprojekten (1 = keiner).
 */
export function orderUnits(s: PlayerState, key: UnitKey, count: number, now: number, herdMult = 1, away?: Partial<Ships>): PlayerState | UnitError {
  const d = UNITS[key]
  if (!d) return 'unknown'
  if (!Number.isInteger(count) || count < 1 || count > MAX_ORDER) return 'count'
  if (s.buildings.werft < d.werft) return 'werft'
  if (d.gene && (s.genes[d.gene.key as GeneKey] ?? 0) < d.gene.level) return 'gene'
  if (!requirementsMet(s, unitTarget(key)).ok) return 'req'
  if (s.unitQueue.length >= MAX_ORDERS) return 'queue'
  if (d.kind === 'ship' && hangarUsed(s, away) + count * shipSpace(key as ShipKey) > hangarCapacity(s.buildings.hangar)) return 'hangar'
  if (RESOURCE_KEYS.some((k) => s.res[k] < d.cost[k] * count)) return 'resources'
  const n = cloneState(s)
  for (const k of RESOURCE_KEYS) n.res[k] -= d.cost[k] * count
  const last = n.unitQueue[n.unitQueue.length - 1]
  const startAt = last ? Math.max(now, last.startAt + last.count * last.unitMs) : now
  n.unitQueue.push({ key, count, unitMs: Math.max(1000, Math.round(unitTime(key, s.buildings.werft, WORLD_SPEED) * breedMult(s.genes) * herdMult * relicBreed(s.relics) * holoBreed(s.buildings.holokammer) * colonyBreedMult(s.colonies))), startAt })
  return n
}

export type ResearchError = 'unknown' | 'busy' | 'lab' | 'max' | 'resources' | 'req'

/** Startet eine Genforschung. Erwartet einen bereits auf `now` aufgelösten Zustand. */
export function startResearch(s: PlayerState, g: GeneKey, now: number): PlayerState | ResearchError {
  if (!GENES[g]) return 'unknown'
  const useLab2 = !!s.research && hasLab2(s, now)
  if (s.research && (!useLab2 || s.research2)) return 'busy'
  if (s.research?.gene === g || s.research2?.gene === g) return 'busy'
  if (s.buildings.genlabor < 1) return 'lab'
  if (!geneUnlocked(g, s.genes)) return 'req'
  const level = (s.genes[g] ?? 0) + 1
  if (level > geneCap(g, s.buildings.genlabor)) return 'max'
  if (!requirementsMet(s, geneTarget(g, level)).ok) return 'req'
  const c = geneCost(g, level)
  if (RESOURCE_KEYS.some((k) => s.res[k] < c[k])) return 'resources'
  const n = cloneState(s)
  for (const k of RESOURCE_KEYS) n.res[k] -= c[k]
  const rq = { gene: g, level, startAt: now, finishAt: now + Math.round(geneTime(g, level, s.buildings.genlabor, WORLD_SPEED) * relayResearch(s.buildings.subraum) * (GENES[g].branch === 'technik' ? sternResearchMult(s.rep) : 1)) }
  if (useLab2) n.research2 = rq; else n.research = rq
  return n
}
