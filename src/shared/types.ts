// Gemeinsame Dokumenttypen für Client-Anzeige.
import type { Vec } from './world'
import type { Resources } from './economy'
import type { Ships } from './units'
import type { BattleResult } from './combat'

export interface Fleet {
  id: string
  owner: string
  ownerName: string
  target: string
  targetKind: 'player' | 'wild' | 'boss'
  targetName: string
  ships: Ships
  speed: number
  launchAt: number
  arriveAt: number
  point: Vec
  status: 'outbound' | 'returning'
  returnAt: number | null
  loot: Resources | null
  nextAt: number
  reportId: string | null
}

export interface Report {
  id: string
  participants: string[]
  createdAt: number
  attackerName: string
  defenderName: string
  targetKind: 'player' | 'wild' | 'boss'
  battle: BattleResult
  loot: Resources
  boss?: { damage: number; healthAfter: number; killed?: boolean; reward?: Resources; share?: number } | null
}
