// Paket r2 (v0.104): reine Hilfen für Zielfenster, Flottenliste und Berichte. Keine Server-Logik, nur Anzeige und Vorschau.
import { UNITS, SHIP_KEYS, type Ships, type ShipKey } from './units'
import { simulate, type Army } from './combat'
import { genesMods, strikeForce } from './frontier'
import type { PlayerState } from './economy'

// ───── Kampfvorschau in Worten ─────
export type Tone = 'great' | 'good' | 'open' | 'risky' | 'hopeless'
/** Siegchance (0 … 1) als kurzer Satz mit Tonlage für die Farbe. */
export function chanceWords(c: number): { tone: Tone; text: string } {
  if (c >= 0.9) return { tone: 'great', text: 'Sehr sicherer Sieg' }
  if (c >= 0.75) return { tone: 'good', text: 'Gute Chancen' }
  if (c >= 0.5) return { tone: 'open', text: 'Knapp, aber machbar' }
  if (c >= 0.15) return { tone: 'risky', text: 'Riskant' }
  return { tone: 'hopeless', text: 'Aussichtslos' }
}
/** Verlustanteil (Wert der verlorenen Schiffe an der Flotte, 0 … 1) in Worten. */
export function lossWords(share: number): string {
  if (share < 0.05) return 'kaum Verluste'
  if (share < 0.2) return 'geringe Verluste'
  if (share < 0.45) return 'spürbare Verluste'
  if (share < 0.75) return 'hohe Verluste'
  return 'fast die ganze Flotte verloren'
}
export interface Outlook { chance: number; lossShare: number; lostShips: number }
const valueOf = (k: ShipKey) => UNITS[k].cost.erz + UNITS[k].cost.kristall + UNITS[k].cost.plasma
/** Siegchance und erwartete Verluste der Flotte aus einigen Probekämpfen (gleiche Modifikatoren wie `estimateWin`). */
export function estimateOutlook(
  att: Partial<Ships>, attGenes: PlayerState['genes'] | undefined, defender: Army, defGenes?: PlayerState['genes'],
  defMult: number | { hull: number; attack: number; shield?: number } = 1, runs = 10,
): Outlook {
  const army = strikeForce(att)
  const startV = SHIP_KEYS.reduce((a, k) => a + (army[k] ?? 0) * valueOf(k), 0)
  if (!startV) return { chance: 0, lossShare: 0, lostShips: 0 }
  if (!Object.values(defender).some((n) => (n ?? 0) > 0)) return { chance: 1, lossShare: 0, lostShips: 0 }
  const m = genesMods(attGenes, defGenes)
  const x = typeof defMult === 'number' ? { hull: defMult, attack: defMult, shield: 1 } : { shield: 1, ...defMult }
  const mods = { ...m, defenderHull: m.defenderHull * x.hull, defenderAttack: m.defenderAttack * x.attack, defenderShield: m.defenderShield * x.shield }
  let wins = 0, lostV = 0, lostN = 0
  for (let i = 0; i < runs; i++) {
    const r = simulate(army, defender, 7919 * (i + 1), mods)
    if (r.winner === 'attacker') wins++
    for (const k of SHIP_KEYS) {
      const lost = Math.max(0, (r.attackerStart[k] ?? 0) - (r.attackerEnd[k] ?? 0))
      lostV += lost * valueOf(k); lostN += lost
    }
  }
  return { chance: wins / runs, lossShare: Math.min(1, lostV / runs / startV), lostShips: Math.round(lostN / runs) }
}

// ───── Schnellwahl ─────
/** Kleinster Anteil (in Zehnteln), dessen Chance das Ziel erreicht. Ohne Treffer: alles und `reached: false`. */
export function recommendFraction(chanceAt: (f: number) => number, target = 0.8, steps = 10): { share: number; chance: number; reached: boolean } {
  let c = 0
  for (let i = 1; i <= steps; i++) {
    c = chanceAt(i / steps)
    if (c >= target) return { share: i / steps, chance: c, reached: true }
  }
  return { share: 1, chance: c, reached: false }
}
/** Anteil `f` der verfügbaren Schiffe der genannten Sorten (aufgerundet, damit kleine Anteile nicht auf 0 fallen). */
export function scaleShips(have: Ships, keys: readonly ShipKey[], f: number): Partial<Record<ShipKey, number>> {
  const out: Partial<Record<ShipKey, number>> = {}
  for (const k of keys) { const n = have[k] ?? 0; out[k] = n > 0 && f > 0 ? Math.min(n, Math.ceil(n * f)) : 0 }
  return out
}
/** Ergänzt Frachter (dann Tragwale), bis der Laderaum die erwartete Beute fasst. Schon gewählte Schiffe bleiben. */
export function cargoTopUp(have: Ships, picked: Partial<Record<ShipKey, number>>, loot: number): Partial<Record<ShipKey, number>> {
  const out = { ...picked }
  let cap = SHIP_KEYS.reduce((a, k) => a + (out[k] ?? 0) * (UNITS[k].cargo ?? 0), 0)
  for (const k of ['frachter', 'tragwal'] as ShipKey[]) {
    const per = UNITS[k].cargo ?? 0
    if (cap >= loot || !per) continue
    const free = (have[k] ?? 0) - (out[k] ?? 0)
    const add = Math.min(free, Math.ceil((loot - cap) / per))
    if (add > 0) { out[k] = (out[k] ?? 0) + add; cap += add * per }
  }
  return out
}

// ───── Zähmen ─────
export interface TameCost { res: { erz: number; kristall: number; plasma: number }; splitter: number; perlen: number }
export interface TameWallet { res: { erz: number; kristall: number; plasma: number }; goods: { splitter: number; perlen: number } }
/** Was für das Zähmen noch fehlt, als Liste „Menge Name“ (leer = bezahlbar). */
export function tameMissing(w: TameWallet, c: TameCost): { key: string; need: number }[] {
  const out: { key: string; need: number }[] = []
  for (const k of ['erz', 'kristall', 'plasma'] as const) if (w.res[k] < c.res[k]) out.push({ key: k, need: Math.ceil(c.res[k] - w.res[k]) })
  if (w.goods.splitter < c.splitter) out.push({ key: 'splitter', need: c.splitter - w.goods.splitter })
  if (w.goods.perlen < c.perlen) out.push({ key: 'perlen', need: c.perlen - w.goods.perlen })
  return out
}

// ───── Flottenliste ─────
export type FleetSort = 'arrival' | 'mission' | 'size'
export interface FleetLike { id: string; status: 'outbound' | 'returning' | 'stationed'; mission?: string; nextAt: number; launchAt: number; ships: Partial<Record<string, number>>; loot?: { erz: number; kristall: number; plasma: number } | null }
export type FleetGroup = 'attack' | 'scout' | 'expedition' | 'defend' | 'returning' | 'stationed'
export const GROUP_ORDER: FleetGroup[] = ['attack', 'defend', 'expedition', 'scout', 'returning', 'stationed']
export const GROUP_LABEL: Record<FleetGroup, string> = { attack: 'Angriffe', defend: 'Verstärkung', expedition: 'Expeditionen', scout: 'Spionage', returning: 'Auf dem Heimweg', stationed: 'Stationiert' }
export function fleetGroup(f: Pick<FleetLike, 'status' | 'mission'>): FleetGroup {
  if (f.status === 'returning') return 'returning'
  if (f.status === 'stationed') return 'stationed'
  return f.mission === 'scout' ? 'scout' : f.mission === 'expedition' ? 'expedition' : f.mission === 'defend' ? 'defend' : 'attack'
}
export const shipsIn = (f: Pick<FleetLike, 'ships'>) => Object.values(f.ships).reduce<number>((a, n) => a + (n ?? 0), 0)
/** Sortierte Kopie: nach nächster Ankunft, nach Auftrag (dann Ankunft) oder nach Größe. Stationierte (ohne Ende) stehen bei „Ankunft“ hinten. */
export function sortFleets<T extends FleetLike>(list: T[], mode: FleetSort): T[] {
  const arr = [...list]
  const t = (f: T) => f.status === 'stationed' ? Number.MAX_SAFE_INTEGER : f.nextAt
  if (mode === 'size') return arr.sort((a, b) => shipsIn(b) - shipsIn(a) || t(a) - t(b))
  if (mode === 'mission') return arr.sort((a, b) => GROUP_ORDER.indexOf(fleetGroup(a)) - GROUP_ORDER.indexOf(fleetGroup(b)) || t(a) - t(b))
  return arr.sort((a, b) => t(a) - t(b))
}
/** Gruppen in fester Reihenfolge, leere entfallen. */
export function groupFleets<T extends FleetLike>(list: T[]): { key: FleetGroup; items: T[] }[] {
  return GROUP_ORDER.map((key) => ({ key, items: list.filter((f) => fleetGroup(f) === key) })).filter((g) => g.items.length)
}
/** Wann eine umkehrende Flotte etwa wieder daheim wäre (gleicher Weg zurück). null, wenn sie nicht unterwegs ist. */
export function recallEta(f: Pick<FleetLike, 'status' | 'launchAt'>, now: number): number | null {
  if (f.status !== 'outbound') return null
  return now + Math.max(0, now - f.launchAt)
}
/** Gesamte Beute (Erz + Kristall + Plasma), die Flotten gerade heimbringen. */
export function lootCarried(list: Pick<FleetLike, 'loot' | 'status'>[]): number {
  return list.reduce((a, f) => a + (f.status === 'returning' && f.loot ? f.loot.erz + f.loot.kristall + f.loot.plasma : 0), 0)
}

// ───── Berichte ─────
export type ResultClass = 'win' | 'loss' | 'draw'
export type ResultFilter = 'any' | ResultClass
export const matchesResult = (f: ResultFilter, c: ResultClass | null) => f === 'any' || c === f
export interface BattleRow { cls: ResultClass; loot: number; lost: number; foeLost: number }
/** Zusammenfassung der Kämpfe: Beute, eigene Verluste und Verluste der Gegner. */
export function reportTotals(rows: BattleRow[]) {
  const t = { battles: rows.length, win: 0, loss: 0, draw: 0, loot: 0, lost: 0, foeLost: 0 }
  for (const r of rows) { t[r.cls]++; t.loot += r.loot; t.lost += r.lost; t.foeLost += r.foeLost }
  return t
}
