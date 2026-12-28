// Grenzland: Sondergüter, Nomadenhandel, Expeditionen, Spionage und Piraten.
import { rng, colossusPos, dist, HOUR, type Colossus, type Vec, type Station } from './world'
import { hashSeed, winChance, type Army } from './combat'
import { UNITS, SHIP_KEYS, emptyShips, type Ships } from './units'
import type { PlayerState, Resources } from './economy'
import { towerHullMult, towerAttackMult, hullMult, attackMult, shieldMult } from './genome'

// ───────── Sondergüter ─────────
export type GoodKey = 'splitter' | 'perlen' | 'urkern'
export type Goods = Record<GoodKey, number>
export const GOOD_KEYS: GoodKey[] = ['splitter', 'perlen', 'urkern']
export const emptyGoods = (): Goods => ({ splitter: 0, perlen: 0, urkern: 0 })
export const GOODS: Record<GoodKey, { name: string; icon: string; desc: string }> = {
  splitter: { name: 'Sternensplitter', icon: '✴', desc: 'Kristallisierte Sternenmaterie aus wilden Kolossen.' },
  perlen: { name: 'Leerenperlen', icon: '🔮', desc: 'Begehrte Beute aus Piratenwracks und der tiefen Leere.' },
  urkern: { name: 'Urkern', icon: '🔥', desc: 'Glühendes Herzgewebe des Urkolosses. Extrem selten.' },
}

// ───────── Nomadenhandel ─────────
export type TradeKey = 'erz' | 'kristall' | 'plasma' | GoodKey
export const TRADE_KEYS: TradeKey[] = ['erz', 'kristall', 'plasma', 'splitter', 'perlen', 'urkern']
/** Grundwert in Erz-Einheiten. */
const BASE_VALUE: Record<TradeKey, number> = { erz: 1, kristall: 1.6, plasma: 3, splitter: 450, perlen: 1100, urkern: 4000 }
export const TRADE_FEE = 0.15
export const BAZAAR_RANGE = 280

/** Höchste Abweichung einer Station vom Tageskurs. Jeder Tausch verliert mindestens 5 % (Faktor 0,95 in tradeQuote),
 * daher muss der Kursunterschied zweier Stationen unter 1/0,95 bleiben, sonst bringt Kaufen hier und Verkaufen dort Gewinn. */
export const STATION_SPREAD = 0.025
/** Kursfaktor einer Ware an einer Station für den Tag: Tageskurs (0,75–1,25, für alle Stationen gleich) mal Stationsabweichung (±2,5 %). */
export function stationFactor(stationId: string, key: TradeKey, day: string): number {
  if (key === 'erz') return 1
  const dayF = 0.75 + rng(hashSeed(`kurs:${key}:${day}`))() * 0.5
  return dayF * (1 - STATION_SPREAD + rng(hashSeed(`${stationId}:${key}:${day}`))() * 2 * STATION_SPREAD)
}
export function tradeValue(stationId: string, key: TradeKey, day: string) {
  return BASE_VALUE[key] * stationFactor(stationId, key, day)
}
/** Wie viel man für `amount` von `from` bekommt. Am Basar (in Reichweite) entfällt die Gebühr. */
export function tradeQuote(stationId: string, from: TradeKey, to: TradeKey, amount: number, day: string, atBazaar: boolean): number {
  if (from === to || amount <= 0) return 0
  const gross = (amount * tradeValue(stationId, from, day)) / tradeValue(stationId, to, day)
  // Sondergüter kauft man nur in ganzen Stück
  const net = gross * (atBazaar ? 1 : 1 - TRADE_FEE) * 0.95
  return GOOD_KEYS.includes(to as GoodKey) ? Math.floor(net) : Math.floor(net)
}
/** Umkehrung von tradeQuote: kleinster Einsatz (1..max), der mindestens `want` Einheiten bringt. `got` muss mit dem Server-Tausch identisch und nicht fallend sein.
 * Gibt null zur?ck, wenn selbst der gr??te Einsatz nicht reicht. */
export function tradeNeed(want: number, got: (amount: number) => number, max = 10_000_000): number | null {
  if (!Number.isFinite(want) || want < 1) return null
  if (got(max) < want) return null
  let lo = 1, hi = max
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2)
    if (got(mid) >= want) hi = mid; else lo = mid + 1
  }
  return lo
}
export function nearestStation(c: Colossus, stations: Station[], t: number) {
  const p = colossusPos(c, t)
  return stations.map((s) => ({ s, d: dist(p, s.pos) })).sort((a, b) => a.d - b.d)[0]
}

// ───────── Spionage ─────────
export interface ScoutIntel {
  level: 0 | 1 | 2 | 3
  res?: Resources
  /** Höchstens plünderbar (nach Tresorkammer, Deflektorgitter und der 50-%-Grenze). */
  loot?: Resources
  goods?: Partial<Goods>
  army?: Army
  /** p8: Bei zu wenigen Spähern sind die Zahlen in `army` die Mitte dieser gerundeten Spannen [von, bis]. */
  armyRange?: Record<string, [number, number]>
  /** p8: Breite der Unschärfe (0,1 / 0,2 / 0,35); fehlt bei exakten Berichten. */
  fuzz?: number
  buildings?: Record<string, number>
  genes?: Record<string, number>
  winChance?: number | null
}

/** Stufe der Aufklärung: mehr Drohnen als die Abwehr-Drohnen des Ziels = mehr Infos. */
export function scoutLevel(sent: number, targetScouts: number): 0 | 1 | 2 | 3 {
  if (targetScouts >= sent * 2) return 0
  if (sent >= targetScouts * 2 + 6) return 3
  if (sent >= targetScouts + 3) return 2
  return 1
}

export function armyOfState(s: PlayerState): Army {
  const a: Army = {}
  for (const k of SHIP_KEYS) if (s.ships[k]) a[k] = s.ships[k]
  for (const [k, n] of Object.entries(s.defense)) if (n) a[k as keyof Army] = n
  return a
}

/** Kampfschiffe ohne Späher (für Siegchancen). */
export function strikeForce(ships: Partial<Ships>): Army {
  const a: Army = {}
  for (const k of SHIP_KEYS) if (k !== 'spaeher' && (ships[k] ?? 0) > 0) a[k] = ships[k]
  return a
}

export function estimateWin(attShips: Partial<Ships>, attGenes: PlayerState['genes'] | undefined, defender: Army, defGenes?: PlayerState['genes'], defMult: number | { hull: number; attack: number; shield?: number } = 1) {
  const m = genesMods(attGenes, defGenes)
  // defMult: zusätzliche Wucht der Verteidigung (Wal-Ringe, Elite-Wale)
  const x = typeof defMult === 'number' ? { hull: defMult, attack: defMult, shield: 1 } : { shield: 1, ...defMult }
  if (x.hull === 1 && x.attack === 1 && x.shield === 1) return winChance(strikeForce(attShips), defender, m)
  return winChance(strikeForce(attShips), defender, { ...m, defenderHull: m.defenderHull * x.hull, defenderAttack: m.defenderAttack * x.attack, defenderShield: m.defenderShield * x.shield })
}
/** Kampfmodifikatoren beider Seiten aus dem Genom. */
export function genesMods(att?: Partial<PlayerState['genes']>, def?: Partial<PlayerState['genes']>) {
  return {
    attackerHull: hullMult(att ?? {}), defenderHull: hullMult(def ?? {}),
    attackerAttack: attackMult(att ?? {}), defenderAttack: attackMult(def ?? {}),
    attackerShield: shieldMult(att ?? {}), defenderShield: shieldMult(def ?? {}),
    defenderTowerHull: towerHullMult(def ?? {}), defenderTowerAttack: towerAttackMult(def ?? {}),
  }
}

// ───────── Expeditionen ─────────
export const EXPEDITION_HOURS = [1, 2, 4, 8]
export type ExpeditionOutcome =
  | { kind: 'res'; res: Resources }
  | { kind: 'goods'; goods: Partial<Goods> }
  | { kind: 'ships'; ships: Partial<Ships> }
  | { kind: 'nothing' }
  | { kind: 'pirates'; lostShare: number }
  | { kind: 'delay'; extraH: number }
  | { kind: 'void' }

export const OUTCOME_TEXT: Record<ExpeditionOutcome['kind'], string> = {
  res: 'Die Flotte fand ein treibendes Asteroidenfeld voller Rohstoffe.',
  goods: 'In einem zerfallenen Kolossskelett lagen kostbare Fundstücke.',
  ships: 'Ein verwaister Brutschwarm schloss sich deiner Flotte an.',
  nothing: 'Nur Stille und Sternenstaub. Die Leere gab nichts preis.',
  pirates: 'Leerenpiraten lauerten im Nebel! Die Flotte entkam mit Verlusten.',
  delay: 'Ein Gravitationsstrudel hielt die Flotte fest. Sie kehrt verspätet heim.',
  void: 'Die Flotte verschwand in einem Riss der Leere. Kein Signal mehr.',
}

/** Ergebnis einer Expedition (deterministisch aus Flotten-ID). Längere Reisen = höhere Funde. */
export function expeditionOutcome(seed: string, ships: Partial<Ships>, hours: number): ExpeditionOutcome {
  const r = rng(hashSeed(seed))
  const roll = r()
  const cargo = SHIP_KEYS.reduce((a, k) => a + (ships[k] ?? 0) * UNITS[k].cargo!, 0)
  const size = SHIP_KEYS.reduce((a, k) => a + (ships[k] ?? 0), 0)
  const f = Math.sqrt(hours)
  if (roll < 0.34) {
    const total = Math.min(cargo, (2000 + r() * 6000) * f * (1 + size / 40))
    return { kind: 'res', res: { erz: Math.floor(total * 0.5), kristall: Math.floor(total * 0.35), plasma: Math.floor(total * 0.15) } }
  }
  if (roll < 0.52) {
    const g: Partial<Goods> = { splitter: 1 + Math.floor(r() * 3 * f) }
    if (r() < 0.35 * f) g.perlen = 1 + Math.floor(r() * f)
    if (r() < 0.04 * hours) g.urkern = 1
    return { kind: 'goods', goods: g }
  }
  if (roll < 0.62) return { kind: 'ships', ships: { jaeger: Math.ceil((3 + r() * 10) * f), ...(r() < 0.3 ? { frachter: Math.ceil(r() * 3) } : {}) } }
  if (roll < 0.76) return { kind: 'nothing' }
  if (roll < 0.88) return { kind: 'pirates', lostShare: 0.2 + r() * 0.3 }
  if (roll < 0.975) return { kind: 'delay', extraH: Math.max(1, Math.round(hours * (0.5 + r()))) }
  return { kind: 'void' }
}

/** Zielpunkt einer Expedition in der äußeren Leere. */
/** Wie weit eine Expedition vom Startpunkt aus nach außen fliegt (Karteneinheiten). */
export const EXPEDITION_DISTANCE = 350
/**
 * Zielpunkt einer Expedition: vom Koloss aus radial nach außen in die Leere,
 * immer etwa gleich weit, damit die Flugzeit vorher abschätzbar ist.
 */
export function expeditionPoint(seed: string, from: Vec = { x: 1, y: 0 }): Vec {
  const r = rng(hashSeed(seed + ':p'))
  const a = Math.atan2(from.y, from.x) + (r() - 0.5) * 0.6
  const d = EXPEDITION_DISTANCE * (0.92 + r() * 0.16)
  return { x: from.x + Math.cos(a) * d, y: from.y + Math.sin(a) * d }
}
/** Geschätzte Flugzeit einer Strecke (ms) bei Tempo in Einheiten/Stunde. */
export const expeditionLegMs = (speed: number) => Math.round((EXPEDITION_DISTANCE / Math.max(1, speed)) * 3_600_000)

// ───────── Piraten ─────────
export const PIRATE_OWNER = 'npc:piraten'
export const PIRATE_COOLDOWN = 20 * HOUR

/** Piratenflotte passend zur Stärke des Ziels (ca. 55–90 % seines Kampfwerts). */
export function pirateFleet(seed: string, targetValue: number): Ships {
  const r = rng(hashSeed(seed))
  const value = Math.max(6000, targetValue * (0.55 + r() * 0.35))
  const lanze = Math.floor((value * 0.4) / 1470)
  const jaeger = Math.max(8, Math.floor((value * 0.4) / 400))
  const wespe = value > 20000 ? Math.floor((value * 0.2) / 850) : 0
  return { ...emptyShips(), jaeger, lanze, wespe, frachter: Math.ceil(jaeger / 10) }
}
