// Verlustaufstellung eines Kampfes aus Sicht des Betrachters: vorher, verloren, übrig, dazu Reparatur und Wiederaufbau.
import { UNIT_KEYS, DEFENSE_KEYS, type UnitKey } from './units'
import type { BattleResult } from './combat'

type Counts = Partial<Record<string, number>>
export interface LossRow { key: UnitKey; before: number; lost: number; back: number; left: number }
export interface SideSummary { name: string; mine: boolean; attacker: boolean; rows: LossRow[]; before: number; lost: number; back: number; left: number }
export interface SummaryInput {
  battle: Pick<BattleResult, 'attackerStart' | 'attackerEnd' | 'defenderStart' | 'defenderEnd' | 'defenderRebuilt'>
  attackerName: string
  defenderName: string
  repaired?: Counts
  /** Herdenangriff: Anteil jedes Teilnehmers. Verstärkungen auf der Verteidigerseite genauso. */
  joint?: { name: string; before: Counts; after: Counts }[]
  allies?: { name: string; before: Counts; after: Counts }[]
}

/** Auf welcher Seite stand der Betrachter? Unbekannt zählt als Angreifer (reine Zuschauersicht). */
export function viewerSide(r: SummaryInput, myName: string): { attacker: boolean; known: boolean } {
  if (!myName) return { attacker: true, known: false }
  if (r.attackerName === myName || r.joint?.some((j) => j.name === myName)) return { attacker: true, known: true }
  if (r.defenderName.includes(`(${myName})`) || r.allies?.some((a) => a.name === myName)) return { attacker: false, known: true }
  return { attacker: true, known: false }
}

function side(r: SummaryInput, attacker: boolean, mine: boolean, myName: string): SideSummary {
  const b = r.battle
  let start: Counts = attacker ? b.attackerStart : b.defenderStart
  let end: Counts = attacker ? b.attackerEnd : b.defenderEnd
  // Wer nur einen Anteil stellte (Herdenangriff, Verstärkung), sieht seinen eigenen Anteil
  const share = mine ? (attacker ? r.joint : r.allies)?.find((x) => x.name === myName) : undefined
  if (share) { start = share.before; end = share.after }
  const rows: LossRow[] = []
  for (const key of UNIT_KEYS) {
    const before = start[key] ?? 0
    if (!before) continue
    const gross = Math.max(0, before - (end[key] ?? 0))
    // Nur die Verteidiger bekommen etwas zurück: Türme werden wieder aufgebaut, Schiffe vom Heilnest repariert
    const isTower = (DEFENSE_KEYS as string[]).includes(key)
    const rec = attacker || share ? 0 : Math.min(gross, isTower ? (b.defenderRebuilt[key] ?? 0) : (r.repaired?.[key] ?? 0))
    rows.push({ key, before, lost: gross - rec, back: rec, left: before - (gross - rec) })
  }
  const sum = (f: (x: LossRow) => number) => rows.reduce((a, x) => a + f(x), 0)
  return { name: attacker ? r.attackerName : r.defenderName, mine, attacker, rows, before: sum((x) => x.before), lost: sum((x) => x.lost), back: sum((x) => x.back), left: sum((x) => x.left) }
}

/** Beide Seiten, die eigene zuerst. */
export function summarize(r: SummaryInput, myName: string) {
  const v = viewerSide(r, myName)
  return { me: side(r, v.attacker, v.known, myName), foe: side(r, !v.attacker, false, myName), iAttacked: v.attacker, known: v.known }
}
