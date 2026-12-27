// Saison: das Endspiel ab Kolossherz 8. Jeden Monat ein Thema mit fünf Zielen in drei Stufen und einer Monatswertung.
// Gezählt wird, was im laufenden Monat dazukommt (Unterschied der Statistik zum Stand beim ersten Besuch im Monat).
//
// Pflege (monatlich, eine Datei):
// 1. Für einen besonderen Monat einen Eintrag in SEASONS ergänzen, z. B. 's2027-02': { ... }. Fehlt er, gilt die Rotation aus SEASON_POOL.
// 2. Ziele zu leicht oder zu schwer? SEASON_SCALE für den Monat setzen (1 = normal, 1.5 = alle Ziele 50 % höher).
// 3. Belohnungen stehen in SEASON_CHRONIT, SEASON_MARKEN und SEASON_RES (je Stufe). Monatspreise in SEASON_PRIZES.
// Messen: Die Monatswertung steht in world/seraph7/season/<monat> (Punkte je Spieler: Bronze 1, Silber 2, Gold 3).
// Wer viele Punkte in der ersten Woche hat, braucht höhere Ziele (SEASON_SCALE); wer nach drei Wochen kaum Bronze hat, niedrigere.
import type { PlayerStats } from './quests'
import type { PlayerState, Resources } from './economy'
import { dailyReward } from './daily'

export const SEASON_MIN_HERZ = 8
export type SeasonStat = 'raidsWon' | 'pvpWon' | 'bossHits' | 'swarmWins' | 'vorrhRaids' | 'expeditions' | 'scouts' | 'trades'
  | 'piratesRepelled' | 'donated' | 'defends' | 'divesWon' | 'weeklyPoints' | 'towerFloor' | 'diveBest' | 'battles'
  | 'rallies' | 'relicUps' | 'helps'
export interface SeasonGoal { id: string; stat: SeasonStat; name: string; desc: string; unit: string; targets: [number, number, number] }
export interface SeasonDef { name: string; lore: string; goals: SeasonGoal[] }

const g = (id: string, stat: SeasonStat, name: string, desc: string, unit: string, targets: [number, number, number]): SeasonGoal => ({ id, stat, name, desc, unit, targets })
/** Drei Themen im Wechsel. Jeder Monat ohne eigenen Eintrag bekommt eines davon. */
export const SEASON_POOL: SeasonDef[] = [
  { name: 'Jagdmond', lore: 'Die wilden Wale ziehen dichter als sonst. Wer jetzt jagt, wird zur Legende.', goals: [
    g('raids', 'raidsWon', 'Große Jagd', 'Gewinne Raubzüge gegen wilde Kolosse.', 'Siege', [30, 80, 160]),
    g('boss', 'bossHits', 'Gigantenhatz', 'Greife die Uralten an.', 'Angriffe', [5, 15, 30]),
    g('swarm', 'swarmWins', 'Piratenbrecher', 'Besiege Wellen des Piraten-Mutterschiffs.', 'Wellen', [2, 5, 10]),
    g('weekly', 'weeklyPoints', 'Wochenwal-Held', 'Sammle Punkte gegen den Wochenwal.', 'Punkte', [300, 800, 1600]),
    g('tower', 'towerFloor', 'Turmstürmer', 'Steige im Leerenturm höher.', 'Etagen', [2, 5, 10]),
    g('rally', 'rallies', 'Gemeinsame Jagd', 'Fliege Sammelangriffe mit deiner Herde (mindestens 10 Schiffe).', 'Sammelangriffe', [1, 3, 6]),
  ] },
  { name: 'Tiefenmond', lore: 'Der Riss ist weit offen. In der Tiefe warten Zeichen, die kein Wal je trug.', goals: [
    g('dives', 'divesWon', 'Tiefentaucher', 'Gewinne Tauchgänge im Riss.', 'Siege', [5, 15, 30]),
    g('depth', 'diveBest', 'Neue Tiefen', 'Erreiche neue Bestwerte im Riss.', 'Tiefen', [1, 3, 6]),
    g('exped', 'expeditions', 'Leerenwanderer', 'Schicke Expeditionen in die Leere.', 'Flüge', [5, 15, 30]),
    g('vorrh', 'vorrhRaids', 'Jenseits des Tores', 'Gewinne Raubzüge in Vorrh-12.', 'Siege', [5, 15, 30]),
    g('pirates', 'piratesRepelled', 'Bollwerk', 'Wehre Piratenüberfälle ab.', 'Abwehren', [3, 8, 15]),
    g('relic', 'relicUps', 'Reliktschmied', 'Verbessere deine Relikte mit doppelten Fragmenten.', 'Stufen', [1, 2, 3]),
  ] },
  { name: 'Bündnismond', lore: 'Die Herden rücken zusammen. Wer teilt, schützt und handelt, wird gefeiert.', goals: [
    g('defends', 'defends', 'Schild der Herde', 'Schicke Verstärkung zu Verbündeten.', 'Verstärkungen', [3, 8, 15]),
    g('donate', 'donated', 'Schatzhüter', 'Spende an den Herdenschatz.', 'Rohstoffe', [50_000, 200_000, 600_000]),
    g('trades', 'trades', 'Nomadenfreund', 'Handle mit den Nomaden.', 'Geschäfte', [10, 30, 60]),
    g('scouts', 'scouts', 'Schattenauge', 'Spioniere Ziele aus.', 'Flüge', [10, 30, 60]),
    g('pvp', 'pvpWon', 'Kriegsherr', 'Besiege andere Kommandanten.', 'Siege', [2, 5, 10]),
    g('help', 'helps', 'Helfende Hand', 'Verkürze mit der Herdenhilfe die Aufträge deiner Mitglieder.', 'Hilfen', [20, 60, 150]),
  ] },
]
/** Eigene Monate (überschreiben die Rotation). */
export const SEASONS: Record<string, SeasonDef> = {
  // Dezember 2026: Start am 21., der Riss ist gerade für alle offen
  's2026-12': SEASON_POOL[1],
}
/** Zielfaktor je Monat (fehlt er, gilt 1). */
export const SEASON_SCALE: Record<string, number> = {
  's2026-12': 0.5,   // nur zehn Tage übrig
}

/** Belohnung je Stufe (Bronze, Silber, Gold). Rohstoffe als Vielfaches der Tagesbelohnung, wachsen also mit dem Ausbau mit. */
export const SEASON_TIER_NAMES = ['Bronze', 'Silber', 'Gold']
export const SEASON_CHRONIT = [15, 30, 60]
export const SEASON_MARKEN = [10, 25, 50]
export const SEASON_RES = [1, 2, 4]
/** Wertungspunkte je eingelöster Stufe. Höchstens 6 je Ziel, 36 im Monat. */
export const SEASON_POINTS = [1, 2, 3]
/** Chronit für Platz 1 bis 3 der Monatswertung. */
export const SEASON_PRIZES = [60, 40, 25]

// Monate in Berliner Winterzeit (UTC+1), wie Wochen beim Sternenruf
const OFF = 3_600_000
export const seasonId = (t: number) => 's' + new Date(t + OFF).toISOString().slice(0, 7)
export function seasonEndAt(t: number) { const d = new Date(t + OFF); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - OFF }
export function seasonStartAt(t: number) { const d = new Date(t + OFF); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - OFF }
/** Vormonat (für die Abrechnung am Monatsanfang). */
export const prevSeasonId = (t: number) => seasonId(seasonStartAt(t) - 1)
export function seasonDef(id: string): SeasonDef {
  if (SEASONS[id]) return SEASONS[id]
  const [y, m] = id.slice(1).split('-').map(Number)
  const i = y * 12 + (m - 1)
  return SEASON_POOL[((i % SEASON_POOL.length) + SEASON_POOL.length) % SEASON_POOL.length]
}
export const seasonOf = (t: number) => seasonDef(seasonId(t))
export const seasonTarget = (id: string, goal: SeasonGoal, tier: number) => Math.max(1, Math.round(goal.targets[tier] * (SEASON_SCALE[id] ?? 1)))

export type SeasonSnap = { id: string; stats: Partial<Record<SeasonStat, number>> }
/** Stand zu Monatsbeginn aus der Statistik. */
export function seasonSnapOf(id: string, stats: Partial<PlayerStats> | null | undefined): SeasonSnap {
  const s: Partial<Record<SeasonStat, number>> = {}
  for (const k of statKeys()) s[k] = Number((stats as Record<string, number> | undefined)?.[k] ?? 0)
  return { id, stats: s }
}
const statKeys = (): SeasonStat[] => [...new Set(SEASON_POOL.flatMap((d) => d.goals.map((x) => x.stat)).concat(Object.values(SEASONS).flatMap((d) => d.goals.map((x) => x.stat))))]
/** Fortschritt eines Ziels im laufenden Monat. Ohne passenden Startstand: 0. */
export function seasonProgress(goal: SeasonGoal, stats: Partial<PlayerStats> | null | undefined, snap: SeasonSnap | null | undefined, id: string) {
  if (!snap || snap.id !== id) return 0
  const now = Number((stats as Record<string, number> | undefined)?.[goal.stat] ?? 0)
  return Math.max(0, now - Number(snap.stats[goal.stat] ?? 0))
}
/** Eingelöste Stufen je Ziel im Monat. */
export type SeasonGot = Record<string, Record<string, number>>
export const seasonTier = (got: SeasonGot | null | undefined, id: string, goal: string) => Math.max(0, Math.min(3, Math.floor(got?.[id]?.[goal] ?? 0)))
export interface SeasonReward { res: Resources; chronit: number; marken: number; points: number }
export function seasonReward(s: PlayerState, tier: number): SeasonReward {
  const base = dailyReward(s), f = SEASON_RES[tier] ?? 1
  return { res: { erz: Math.round(base.erz * f), kristall: Math.round(base.kristall * f), plasma: Math.round(base.plasma * f) }, chronit: SEASON_CHRONIT[tier] ?? 0, marken: SEASON_MARKEN[tier] ?? 0, points: SEASON_POINTS[tier] ?? 0 }
}
export type SeasonError = 'herz' | 'start' | 'unknown' | 'done' | 'notDone'
/** Darf diese Stufe jetzt eingelöst werden? Gibt die Stufe (0 bis 2) oder einen Fehler zurück. */
export function seasonClaimable(id: string, goalId: string, herz: number, stats: Partial<PlayerStats> | null | undefined, snap: SeasonSnap | null | undefined, got: SeasonGot | null | undefined): number | SeasonError {
  if (herz < SEASON_MIN_HERZ) return 'herz'
  const goal = seasonDef(id).goals.find((x) => x.id === goalId)
  if (!goal) return 'unknown'
  if (!snap || snap.id !== id) return 'start'
  const tier = seasonTier(got, id, goalId)
  if (tier >= 3) return 'done'
  if (seasonProgress(goal, stats, snap, id) < seasonTarget(id, goal, tier)) return 'notDone'
  return tier
}
/** Alle Ziele auf Gold? */
export const seasonAllGold = (id: string, got: SeasonGot | null | undefined) => seasonDef(id).goals.every((x) => seasonTier(got, id, x.id) >= 3)
/** Öffentliche Monatswertung (world/{id}/season/{monat}). */
export interface SeasonDoc { points: Record<string, number>; names: Record<string, string>; paid?: boolean }
export function seasonTop(d: SeasonDoc | null | undefined, n = 10) {
  if (!d) return []
  // Bei Punktgleichstand entscheidet der Name (A–Z), dann die Kennung: Die Reihenfolge (und damit der Preis) ist nachvollziehbar und überall gleich
  return Object.entries(d.points ?? {}).sort((a, b) => b[1] - a[1] || (d.names?.[a[0]] ?? '').localeCompare(d.names?.[b[0]] ?? '', 'de') || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([uid, p]) => ({ uid, name: d.names?.[uid] ?? '?', points: p }))
}
export const seasonPrize = (place: number, points: number) => (points > 0 && place < SEASON_PRIZES.length ? SEASON_PRIZES[place] : 0)
