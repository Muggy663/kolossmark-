// Wochenwal: jede Woche ein anderer großer Wal mit eigener Regel. Jeder Kommandant kämpft allein,
// die Abwehr wächst mit dem eigenen Kolossherz. Gewertet wird, wie viel Prozent der Abwehr man zerstört,
// damit kleine und große Kolosse fair gegeneinander antreten. Die Wochenwertung endet montags 00:00 MEZ.
import type { Colossus } from './world'
import type { Army, BattleMods } from './combat'
import { armyValue } from './boss'
import { weekIndex, weekId, weekEndAt } from './sternenruf'

export const WEEKLY_ID = 'wochenwal'
/** Kämpfe pro Tag. */
export const WEEKLY_TRIES = 3
export const WEEKLY_MIN_HERZ = 3
/** Anteil der verlorenen Schiffe, den die Strömung zurückträgt (der Kampf soll nicht ruinieren). */
export const WEEKLY_SAVE = 0.5
/** Beute je Kampf: Anteil des zerstörten Abwehrwerts. */
export const WEEKLY_LOOT = 0.4
/** Chronit am Wochenende: Platz 1 bis 3, danach alle mit genug Punkten. */
export const WEEKLY_PRIZES = [30, 20, 12]
export const WEEKLY_TAIL_PRIZE = 5
export const WEEKLY_TAIL_MIN = 100

export type WeeklyKey = 'panzer' | 'dornen' | 'glut' | 'spiegel'
export interface WeeklyDef { key: WeeklyKey; name: string; rule: string; tip: string; hue: number; army: Army; mods: BattleMods }
export const WEEKLY: WeeklyDef[] = [
  { key: 'panzer', name: 'Panzerwal Grath', hue: 30, rule: 'Seine Türme tragen doppelte Panzer, schießen aber schwächer.', tip: 'Viel Feuerkraft mitbringen, Verluste bleiben klein.',
    army: { stachel: 18, plasmawerfer: 5, membran: 2 }, mods: { defenderTowerHull: 2, defenderAttack: 0.7 } },
  { key: 'dornen', name: 'Dornenwal Syrr', hue: 140, rule: 'Nesselwälder zerfetzen leichte Schiffe.', tip: 'Kreuzer und Flaggschiffe sind im Vorteil, Jäger leiden.',
    army: { nessel: 24, stachel: 12, plasmawerfer: 2 }, mods: {} },
  { key: 'glut', name: 'Glutwal Ember', hue: 8, rule: 'Er schlägt hart zu, hält aber wenig aus.', tip: 'Schnell und mit vielen Schiffen angreifen.',
    army: { stachel: 22, plasmawerfer: 6, sporenkanone: 1 }, mods: { defenderAttack: 1.6, defenderHull: 0.75 } },
  { key: 'spiegel', name: 'Spiegelwal Aun', hue: 190, rule: 'Spiegelschilde lassen kleine Schüsse abprallen.', tip: 'Schwere Waffen wie Lanzen und Flaggschiffe nehmen.',
    army: { stachel: 18, plasmawerfer: 4, membran: 4 }, mods: { defenderShield: 2.2 } },
]
const mod = (n: number, m: number) => ((n % m) + m) % m
export const weeklyDef = (t: number) => WEEKLY[mod(weekIndex(t), WEEKLY.length)]
export const weeklyDefOf = (key: string) => WEEKLY.find((w) => w.key === key) ?? WEEKLY[0]
export { weekId as weeklyWeek, weekEndAt as weeklyEndAt }

/** Der Wal der Woche als Koloss auf der Karte (Bahn wechselt jede Woche). */
export const weeklyColossus = (t: number) => weeklyColossusW(weekIndex(t))
export function weeklyColossusW(w: number): Colossus {
  const d = WEEKLY[mod(w, WEEKLY.length)]
  return { id: WEEKLY_ID, name: d.name, owner: '', baseRadius: 620 + mod(w * 97, 200), wobble: 70, wobblePeriodH: 20, periodH: 260, phase: mod(w * 1.7, 6.283), size: 30, hue: d.hue }
}
/** Abwehr für einen Angreifer mit diesem Kolossherz. */
export function weeklyArmy(t: number, herz: number): Army {
  const f = Math.pow(1.3, Math.max(0, herz - 1))
  const a: Army = {}
  for (const [k, n] of Object.entries(weeklyDef(t).army)) a[k as keyof Army] = Math.max(1, Math.round((n ?? 0) * f))
  return a
}
/** Höchster Zusatz für einen glatten Sieg mit wenig Verlusten. */
export const WEEKLY_CLEAN_BONUS = 50
/**
 * Punkte eines Kampfs: zerstörter Anteil der Abwehr in Prozent (0 bis 100).
 * Wer die Abwehr ganz vernichtet, bekommt bis zu 50 Zusatzpunkte, je weniger eigene Schiffe verloren gingen.
 */
export function weeklyPoints(start: Army, end: Army, attStart?: Army, attEnd?: Army): number {
  const v = armyValue(start)
  if (!v) return 0
  const left = armyValue(end)
  const base = Math.round((Math.max(0, v - left) / v) * 100)
  if (left > 0 || !attStart || !attEnd) return base
  const a = armyValue(attStart)
  return base + (a ? Math.round(WEEKLY_CLEAN_BONUS * Math.min(1, armyValue(attEnd) / a)) : 0)
}
export function weeklyLoot(start: Army, end: Army) {
  const v = Math.max(0, armyValue(start) - armyValue(end)) * WEEKLY_LOOT
  return { erz: Math.round(v * 0.5), kristall: Math.round(v * 0.33), plasma: Math.round(v * 0.17) }
}
/** Kampfstand des Spielers (im Spielerdokument). */
export interface WeeklyMine { week: string; day: string; tries: number; best: number; total: number }
export function weeklyTriesLeft(m: WeeklyMine | null | undefined, week: string, day: string) {
  return !m || m.week !== week || m.day !== day ? WEEKLY_TRIES : Math.max(0, WEEKLY_TRIES - m.tries)
}
/** Öffentliche Wochenwertung (world/{id}/weekly/{week}). */
export interface WeeklyDoc { key: WeeklyKey; points: Record<string, number>; names: Record<string, string>; paid?: boolean }
export function weeklyTop(d: WeeklyDoc | null | undefined, n = 10) {
  if (!d) return []
  // Bei Punktgleichstand entscheidet der Name (A–Z), dann die Kennung: Die Reihenfolge (und damit der Preis) ist nachvollziehbar und überall gleich
  return Object.entries(d.points ?? {}).sort((a, b) => b[1] - a[1] || (d.names?.[a[0]] ?? '').localeCompare(d.names?.[b[0]] ?? '', 'de') || (a[0] < b[0] ? -1 : 1)).slice(0, n).map(([uid, p]) => ({ uid, name: d.names?.[uid] ?? '?', points: p }))
}
/** Chronit für einen Platz (0-basiert) mit dieser Punktzahl. */
export function weeklyPrize(place: number, points: number) {
  if (points <= 0) return 0
  if (place < WEEKLY_PRIZES.length) return WEEKLY_PRIZES[place]
  return points >= WEEKLY_TAIL_MIN ? WEEKLY_TAIL_PRIZE : 0
}
