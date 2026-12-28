// Punkte für die Rangliste: investierte Rohstoffe (Gebäude, Gene, Armee) in Tausend.
import { cost, BUILDING_KEYS, type PlayerState } from './economy'
import { geneCost, GENE_KEYS } from './genome'
import { armyValue } from './boss'

export function playerScore(s: PlayerState): { total: number; build: number; genes: number; army: number } {
  let build = 0, genes = 0
  for (const b of BUILDING_KEYS) for (let l = 1; l <= (s.buildings[b] ?? 0); l++) {
    const c = cost(b, l); build += c.erz + c.kristall + c.plasma
  }
  for (const g of GENE_KEYS) for (let l = 1; l <= (s.genes?.[g] ?? 0); l++) {
    const c = geneCost(g, l); genes += c.erz + c.kristall + c.plasma
  }
  const army = armyValue({ ...s.ships, ...s.defense })
  const k = (x: number) => Math.round(x / 1000)
  return { total: k(build + genes + army), build: k(build), genes: k(genes), army: k(army) }
}

export interface RankPlayer {
  uid: string; name: string; colossus: string; herdTag: string | null
  score: number; build: number; genes: number; army: number; raids: number
  /** Höchste Etage im Leerenturm. */
  tower?: number
}
export interface RankHerd { id: string; name: string; tag: string; members: number; score: number; bossKills: number
  /** Bezwungene Stufen auf der Leiter der Herden-Uralten (alle zusammen). */
  bossTier?: number
  /** p6: Banner der Herde (Farbe, Symbol, Muster). */
  banner?: { c: number; c2: number; i: string; p: string } }
/** Herdenwertung: Spielerwerte plus 100 Punkte je bezwungener Uralten-Stufe (ersatzweise je Erlegung bei alten Herden ohne Leiter). */
export const herdScore = (playerScores: number, bossKills: number, bossTier: number) => playerScores + Math.max(bossKills, bossTier) * 100
export interface Rankings { updatedAt: number; players: RankPlayer[]; herds: RankHerd[] }
