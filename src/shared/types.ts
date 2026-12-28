// Gemeinsame Dokumenttypen für Client-Anzeige.
import type { Vec } from './world'
import type { Resources } from './economy'
import type { Ships } from './units'
import type { BattleResult } from './combat'
import type { ExpeditionOutcome, Goods, ScoutIntel } from './frontier'

export interface Fleet {
  id: string
  owner: string
  ownerName: string
  target: string
  targetKind: 'player' | 'wild' | 'boss' | 'void' | 'swarm' | 'field' | 'outpost' | 'fleet' | 'point' | 'weekly'
  targetName: string
  ships: Ships
  speed: number
  launchAt: number
  arriveAt: number
  point: Vec
  from?: Vec
  /** Start an einer eigenen Kolonie. */
  originId?: string
  originName?: string
  /** Ziel hinter dem Sprungtor (Vorrh-12). */
  system?: 'vorrh'
  gateAt?: number
  exitAt?: number
  returnGateAt?: number
  /** stationed = Verstärkung wartet beim Verbündeten */
  status: 'outbound' | 'returning' | 'stationed'
  returnAt: number | null
  loot: Resources | null
  goods?: Partial<Goods> | null
  nextAt: number
  reportId: string | null
  mission?: 'attack' | 'scout' | 'expedition' | 'defend' | 'harvest'
  /** Begleitender Kommandant. */
  hero?: string
  /** Vom eigenen Sonar erfasster fremder Kontakt (ohne Schiffsdetails). */
  sonar?: boolean
  size?: number
  hours?: number
}

export interface Report {
  /** Kolossgesang im Kampf: Verwirrung des Verteidigers oder Lockung des Angreifers. */
  song?: 'wirr' | 'lock'
  id: string
  kind?: 'battle' | 'scout' | 'scouted' | 'expedition' | 'market' | 'blocked' | 'harvest'
  participants: string[]
  createdAt: number
  attackerName: string
  defenderName: string
  targetKind: 'player' | 'wild' | 'boss' | 'void' | 'fleet' | 'weekly'
  target?: string
  battle: BattleResult
  loot: Resources
  /** Vor Plünderung geschützt (Tresorkammer, Deflektorgitter). */
  safe?: Resources
  goods?: Partial<Goods> | null
  pirates?: boolean
  /** Kommandant, der die angreifende Flotte geführt hat. */
  hero?: string
  /** Wilder Wal: Stufe, wie oft heute schon angegriffen (Aufschlag) und ob das Tageslimit die Beute halbiert hat. */
  wild?: { level: number; repeat: number; soft: boolean; elite?: string }
  /** Erster Sieg über eine neue Stufe: einmalige Prämie. */
  firstClear?: { level: number; chronit: number; splitter: number; perlen: number }
  boss?: { damage: number; healthAfter: number; killed?: boolean; reward?: Resources; share?: number; swarm?: boolean; wave?: number; chronit?: number; weekly?: boolean; points?: number; saved?: number; phase?: number; phaseName?: string; weak?: string } | null
  /** p8: Formation des Angreifers bzw. Verteidigers (fehlt = ausgewogen) */
  formation?: string
  defFormation?: string
  /** k3: Zielwahl des Angreifers bzw. Verteidigers (fehlt = Front zuerst) */
  focus?: string
  defFocus?: string
  /** Herdenangriff: alle beteiligten Flotten mit Beuteanteil. */
  joint?: { name: string; before: Partial<Ships>; after: Partial<Ships>; loot: Resources }[]
  /** Vom Heilnest des Verteidigers reparierte Schiffe. */
  repaired?: Partial<Record<string, number>>
  /** Marktverkauf */
  give?: { key: string; amount: number }
  want?: { key: string; amount: number }
  got?: number
  /** Gefundenes Relikt-Fragment */
  fragment?: string
  /** Verbündete Verstärkungen im Kampf: Schiffe vorher/nachher. */
  allies?: { name: string; before: Partial<Record<string, number>>; after: Partial<Record<string, number>> }[]
  // Spionage
  intel?: ScoutIntel
  scouts?: number
  caught?: boolean
  // Expedition
  outcome?: ExpeditionOutcome
  text?: string
  hours?: number
}
