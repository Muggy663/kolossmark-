// Rivalen: computergesteuerte Kolosse in der Rangliste, klar als KI markiert.
// Reine Berechnung aus der Uhrzeit (keine Serverdaten, keine Kosten). Sie zählen nicht für Belohnungen,
// Stärkeschutz, Saison oder Wochenwal und tauchen nur in der Ranglisten-Ansicht auf.
// Jeder Rivale wächst über einen Zyklus von `days` Tagen bis `cap` Punkte und wird danach wiedergeboren.
// So stehen immer einige Rivalen in Reichweite von Einsteigern, andere weit vorn.
import type { RankPlayer } from './ranking'

export type RivalStyle = 'raider' | 'builder' | 'breeder'
export interface Rival { id: string; name: string; colossus: string; style: RivalStyle; days: number; cap: number; phase: number }

export const RIVALS: Rival[] = [
  { id: 'kalb', name: 'Nima Sol', colossus: 'Sternenkalb', style: 'builder', days: 14, cap: 400, phase: 0.35 },
  { id: 'tiefe', name: 'Mira Esk', colossus: 'Tiefenläufer', style: 'raider', days: 21, cap: 1500, phase: 0.6 },
  { id: 'salz', name: 'Brannoc', colossus: 'Salzsänger', style: 'breeder', days: 30, cap: 4000, phase: 0.2 },
  { id: 'glut', name: 'Ysolde Varn', colossus: 'Glutrücken', style: 'raider', days: 35, cap: 8000, phase: 0.75 },
  { id: 'nebel', name: 'Kaito Rann', colossus: 'Nebelhorn', style: 'builder', days: 45, cap: 15000, phase: 0.5 },
  { id: 'eisen', name: 'Holt Severin', colossus: 'Eisenflosse', style: 'breeder', days: 50, cap: 22000, phase: 0.1 },
  { id: 'perl', name: 'Oru Tamsin', colossus: 'Perlmutter', style: 'builder', days: 60, cap: 32000, phase: 0.85 },
  { id: 'asche', name: 'Vela Korr', colossus: 'Aschenzahn', style: 'raider', days: 70, cap: 45000, phase: 0.45 },
]
export const RIVAL_PREFIX = 'rival:'
export const isRival = (uid: string) => uid.startsWith(RIVAL_PREFIX)
const DAY = 86_400_000
/** Anteile Bau/Gene/Armee je Spielweise. */
const SPLIT: Record<RivalStyle, [number, number, number]> = { builder: [0.62, 0.18, 0.2], breeder: [0.3, 0.35, 0.35], raider: [0.28, 0.12, 0.6] }

/** Fortschritt im aktuellen Zyklus (0 … 1). */
export function rivalCycle(r: Rival, now: number): number {
  const x = now / (r.days * DAY) + r.phase
  return x - Math.floor(x)
}
/** Punkte eines Rivalen zum Zeitpunkt now: schneller Start, dann gleichmäßiges Wachstum. */
export function rivalScore(r: Rival, now: number): number {
  const x = rivalCycle(r, now)
  return Math.max(1, Math.round(r.cap * (0.03 + 0.97 * Math.pow(x, 1.6))))
}
export function rivalRow(r: Rival, now: number): RankPlayer {
  const score = rivalScore(r, now)
  const [b, g] = SPLIT[r.style]
  const build = Math.round(score * b), genes = Math.round(score * g)
  return {
    uid: RIVAL_PREFIX + r.id, name: r.name, colossus: r.colossus, herdTag: null,
    score, build, genes, army: score - build - genes,
    raids: Math.round(Math.sqrt(score) * (r.style === 'raider' ? 1.4 : 0.5)),
  }
}
export const rivalRows = (now: number) => RIVALS.map((r) => rivalRow(r, now))

/** Echte Spieler und Rivalen zusammen, nach Punkten sortiert. */
export function withRivals(players: RankPlayer[], now: number): RankPlayer[] {
  return [...players, ...rivalRows(now)].sort((a, b) => b.score - a.score)
}
/** Punktemarken, die im Ereignis-Ticker gemeldet werden. */
export const RIVAL_MILESTONES = [250, 1000, 2500, 5000, 10000, 20000, 30000, 40000]
/** Anteil im Zyklus (0 … 1), an dem ein Rivale s Punkte erreicht, oder null, wenn er sie nie erreicht. */
function cycleXFor(r: Rival, s: number): number | null {
  const q = (s / r.cap - 0.03) / 0.97
  return q <= 0 || q > 1 ? null : Math.pow(q, 1 / 1.6)
}
export interface RivalEvent { kind: 'milestone' | 'reborn' | 'passed'; rival: Rival; at: number; score?: number }
/**
 * Ereignisse der Rivalen in den letzten windowMs (neueste zuerst): Punktemarke erreicht, wiedergeboren
 * und – wenn myScore gegeben ist – „hat dich überholt“ (Zeitpunkt, an dem der Rivale deine heutigen Punkte erreichte).
 */
export function rivalEvents(now: number, windowMs: number, myScore?: number | null): RivalEvent[] {
  const out: RivalEvent[] = []
  for (const r of RIVALS) {
    const len = r.days * DAY
    const start = now - rivalCycle(r, now) * len
    for (const cs of [start, start - len]) {
      const inWin = (at: number) => at <= now && at > now - windowMs
      if (inWin(cs)) out.push({ kind: 'reborn', rival: r, at: cs })
      for (const m of RIVAL_MILESTONES) { const x = cycleXFor(r, m); if (x !== null && inWin(cs + x * len)) out.push({ kind: 'milestone', rival: r, at: cs + x * len, score: m }) }
      if (myScore != null && myScore > 0) { const x = cycleXFor(r, myScore); if (x !== null && inWin(cs + x * len) && rivalScore(r, now) > myScore) out.push({ kind: 'passed', rival: r, at: cs + x * len }) }
    }
  }
  return out.sort((a, b) => b.at - a.at)
}
/** Rivalen, die der Spieler zwischen zwei Punkteständen überholt hat (für die Erfolgsmeldung). */
export function rivalsPassed(before: number, after: number, now: number): RankPlayer[] {
  return after > before ? rivalRows(now).filter((r) => r.score > before && r.score <= after) : []
}
/** Der nächste Rivale vor dem Spieler (für „Noch X Punkte bis …“). */
export function nextRival(myScore: number, now: number): RankPlayer | null {
  return rivalRows(now).filter((r) => r.score > myScore).sort((a, b) => a.score - b.score)[0] ?? null
}
