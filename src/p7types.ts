// Antworttypen der p7-Funktionen (Herdenduell, Freunde)
import type { DuelPhase, DuelResult } from './shared/p7war'
import type { Activity } from './shared/p7friends'

export type P7DuelStatus =
  | { ok: true; inHerd: false }
  | {
    ok: true; inHerd: true; isLeader: boolean; herdId: string; cool: number; wins: number; title: string | null
    last: { vs: string; r: string; at: number } | null; eligible: string | null; chronit: { win: number; other: number }
    duel: null | {
      id: string; phase: DuelPhase; side: 'a' | 'b'; aName: string; bName: string; aTag: string; bTag: string
      options: number[]; respondBy: number; start: number | null; end: number | null; result: DuelResult | null
      score: { a: number; b: number; mine: number } | null
    }
  }

export interface P7Friends {
  ok: true; code: string; giftsLeft: number; giftMax: number; gift: { erz: number; kristall: number; plasma: number }
  friends: { uid: string; name: string; since: number; activity: Activity; gifted: boolean }[]
  incoming: { uid: string; name: string; at: number }[]
  outgoing: { uid: string; name: string; at: number }[]
  receivedToday: string[]
}
