// Karrieren: Mission-Reihen ohne Ende. Jede Stufe verlangt etwa das Doppelte (oder mehr) der vorigen und zahlt entsprechend mehr.
// So begleiten Missionen das ganze Spiel: am Anfang kleine Ziele, später Ziele, die auch sehr weit fortgeschrittene Spieler fordern.
import { dailyReward } from './daily'
import { armyValue } from './boss'
import type { PlayerState, Resources } from './economy'
import type { QuestContext } from './quests'
import { CAREERS_Q7 } from './content103q7'
import { CAREERS_R7 } from './content104r7'
export interface Career {
  id: string; name: string; icon: string; unit: string; desc: string
  /** Ziel der Stufe `tier` (0 = erste Stufe). */
  target: (tier: number) => number
  value: (c: QuestContext) => number
  /** Zahlt zusätzlich Tiefenmarken (Kolossherz-Ausbau ab Stufe 8). */
  marken?: boolean
}
/** Auf drei gültige Ziffern runden, damit Ziele lesbar bleiben (1.234 → 1.230). */
const nice = (x: number) => { if (x < 100) return Math.round(x); const p = Math.pow(10, Math.floor(Math.log10(x)) - 2); return Math.round(x / p) * p }
const geo = (base: number, growth: number) => (t: number) => nice(base * Math.pow(growth, t))
const sum = (o: Record<string, number | undefined> | undefined) => Object.values(o ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0)
export const CAREERS: Career[] = [
  { id: 'raids', name: 'Raubzüge', icon: '⚔', unit: 'Siege', desc: 'Gewinne Raubzüge gegen wilde Kolosse.', target: geo(10, 2.1), value: (c) => c.stats.raidsWon },
  { id: 'pvp', name: 'Kommandanten', icon: '🏴', unit: 'Siege', desc: 'Besiege andere Kommandanten.', target: geo(3, 2.3), value: (c) => c.stats.pvpWon },
  { id: 'boss', name: 'Uralte', icon: '👁', unit: 'Angriffe', desc: 'Greife die Uralten an.', target: geo(5, 2.2), value: (c) => c.stats.bossHits },
  { id: 'weekly', name: 'Wochenwal', icon: '🌊', unit: 'Punkte', desc: 'Sammle Punkte im Kampf gegen den Wochenwal.', target: geo(300, 2.2), value: (c) => c.stats.weeklyPoints ?? 0 },
  { id: 'wild', name: 'Wal-Stufe', icon: '🐋', unit: 'Stufe', desc: 'Bezwinge wilde Wale immer höherer Stufe.', target: (t) => 3 + 3 * t, value: (c) => c.wild ?? 0, marken: true },
  { id: 'tower', name: 'Leerenturm', icon: '🗼', unit: 'Etage', desc: 'Steige im Leerenturm hinauf.', target: geo(10, 1.55), value: (c) => c.stats.towerFloor ?? 0, marken: true },
  { id: 'dive', name: 'Riss-Tiefe', icon: '🌀', unit: 'Tiefe', desc: 'Tauche tiefer in den Riss.', target: (t) => ((t + 1) * (t + 2)) / 2, value: (c) => c.stats.diveBest ?? 0, marken: true },
  { id: 'herz', name: 'Kolossherz', icon: '💠', unit: 'Stufe', desc: 'Baue dein Kolossherz aus.', target: (t) => t < 3 ? [5, 8, 10][t] : 10 + 2 * (t - 2), value: (c) => c.s.buildings.nervenzentrum },
  { id: 'fleet', name: 'Flottenwert', icon: '🚀', unit: 'Wert', desc: 'Wachse mit Schiffen und Türmen (Rohstoffwert).', target: geo(40000, 3), value: (c) => armyValue({ ...c.s.ships, ...c.s.defense }) },
  { id: 'build', name: 'Bauwerke', icon: '🏗', unit: 'Stufen', desc: 'Baue deine Gebäude aus (Summe aller Stufen).', target: (t) => nice(20 + 22 * t + 4 * t * t), value: (c) => sum(c.s.buildings) },
  { id: 'genes', name: 'Genom', icon: '🧬', unit: 'Stufen', desc: 'Erforsche Gene (Summe aller Stufen).', target: (t) => nice(15 + 18 * t + 4 * t * t), value: (c) => sum(c.s.genes) },
  { id: 'exped', name: 'Expeditionen', icon: '🧭', unit: 'Flüge', desc: 'Schicke Expeditionen in die Leere.', target: geo(10, 2), value: (c) => c.stats.expeditions },
  { id: 'scout', name: 'Spionage', icon: '👀', unit: 'Flüge', desc: 'Spioniere Ziele aus.', target: geo(10, 2), value: (c) => c.stats.scouts },
  { id: 'trade', name: 'Handel', icon: '⚖', unit: 'Geschäfte', desc: 'Handle mit den Nomaden.', target: geo(20, 2), value: (c) => c.stats.trades },
  { id: 'donate', name: 'Herdenschatz', icon: '🤝', unit: 'Rohstoffe', desc: 'Spende an den Schatz deiner Herde.', target: geo(20000, 3), value: (c) => c.stats.donated },
  { id: 'rebirth', name: 'Wiedergeburt', icon: '🔥', unit: 'Mal', desc: 'Lass deinen Koloss wiedergeboren werden.', target: (t) => t + 1, value: (c) => c.stats.rebirths ?? 0, marken: true },
]
CAREERS.push(...CAREERS_Q7)
CAREERS.push(...CAREERS_R7)
export const CAREER_BY_ID = new Map(CAREERS.map((c) => [c.id, c]))
export type CareerTiers = Record<string, number>
export const careerTier = (done: CareerTiers | null | undefined, id: string) => Math.max(0, Math.floor(done?.[id] ?? 0))
export function careerProgress(c: Career, ctx: QuestContext, tier: number): [number, number] {
  return [Math.min(c.value(ctx), c.target(tier)), c.target(tier)]
}
export const careerReady = (c: Career, ctx: QuestContext, tier: number) => c.value(ctx) >= c.target(tier)
export interface CareerReward { res: Resources; chronit: number; marken: number }
/** Belohnung der Stufe: Rohstoffe wachsen mit dem Ausbau des Spielers und mit der Stufe (Faktor 1,4 je Stufe). */
export function careerReward(s: PlayerState, c: Career, tier: number): CareerReward {
  const base = dailyReward(s), f = 0.6 * Math.pow(1.4, tier)
  return {
    res: { erz: Math.round(base.erz * f), kristall: Math.round(base.kristall * f), plasma: Math.round(base.plasma * f) },
    chronit: 4 + 3 * tier,
    marken: c.marken ? 4 + 3 * tier : 0,
  }
}
export function careerRewardText(r: CareerReward): string {
  const n = (x: number) => x.toLocaleString('de-DE')
  const p = [`${n(r.res.erz)} Erz`, `${n(r.res.kristall)} Kristall`, `${n(r.res.plasma)} Plasma`, `⧗ ${r.chronit}`]
  if (r.marken) p.push(`${r.marken} Tiefenmarken`)
  return p.join(' · ')
}
