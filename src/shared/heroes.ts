// Kommandanten: vier Helden, die je eine Flotte begleiten. Sie sammeln Erfahrung auf Einsätzen (nie für Chronit)
// und verstärken mit jeder Stufe einen Wert ihrer Flotte. Freigeschaltet ab Kolossherz 5, weitere Plätze später.
import { RESOURCE_KEYS, type Resources } from './economy'

export type HeroKey = 'ass' | 'navi' | 'quarti' | 'schild'
export type HeroStat = 'attack' | 'speed' | 'cargo' | 'hull'
export interface HeroDef { key: HeroKey; name: string; role: string; stat: HeroStat; per: number; lore: string; color: string }
export const HEROES: Record<HeroKey, HeroDef> = {
  ass: { key: 'ass', name: 'Kira Vell', role: 'Jäger-Ass', stat: 'attack', per: 0.03, color: '#ff8a6a',
    lore: 'Flog als Jugendliche Rennen durch die Asteroidengürtel von Varek. Sie sieht Lücken in jeder Abwehr.' },
  navi: { key: 'navi', name: 'Tamsin Oru', role: 'Navigatorin', stat: 'speed', per: 0.05, color: '#7fe3ff',
    lore: 'Hört die Strömungen der Leere wie Musik. Ihre Karten zeigen Wege, die es eigentlich nicht gibt.' },
  quarti: { key: 'quarti', name: 'Brak Dunn', role: 'Quartiermeister', stat: 'cargo', per: 0.06, color: '#ffd76a',
    lore: 'Ein Nomade aus Helion, der jeden Laderaum zweimal füllt. Feilscht sogar mit Piraten.' },
  schild: { key: 'schild', name: 'Saia Lume', role: 'Schildmeisterin', stat: 'hull', per: 0.03, color: '#b9a8ff',
    lore: 'Wuchs in einem Heilnest auf. Ihre Schwärme kehren heim, wo andere zerbrechen.' },
}
export const HERO_KEYS = Object.keys(HEROES) as HeroKey[]
export const isHeroKey = (k: unknown): k is HeroKey => typeof k === 'string' && (HERO_KEYS as string[]).includes(k)
export type Heroes = Partial<Record<HeroKey, { xp: number }>>

export const HERO_MAX = 10
/** Erfahrung, ab der Stufe i + 1 erreicht ist. */
export const HERO_XP = [0, 3, 8, 15, 25, 40, 60, 85, 115, 150]
export function heroLevel(xp: number): number {
  let lv = 1
  for (let i = 1; i < HERO_XP.length; i++) if (xp >= HERO_XP[i]) lv = i + 1
  return Math.min(HERO_MAX, lv)
}
/** Fortschritt zur nächsten Stufe (0 … 1), auf der Höchststufe 1. */
export function heroProgress(xp: number): number {
  const lv = heroLevel(xp)
  if (lv >= HERO_MAX) return 1
  const a = HERO_XP[lv - 1], b = HERO_XP[lv]
  return Math.max(0, Math.min(1, (xp - a) / (b - a)))
}
export const HERO_UNLOCK_HERZ = 5
/** Wie viele Kommandanten das Kolossherz trägt. */
export const heroSlots = (herz: number) => herz >= 14 ? 4 : herz >= 11 ? 3 : herz >= 8 ? 2 : herz >= HERO_UNLOCK_HERZ ? 1 : 0
/** Kosten für den nächsten Kommandanten: der erste kommt umsonst. */
export function recruitCost(owned: number): { res: Resources; splitter: number } | null {
  if (owned <= 0) return null
  const f = Math.pow(2.5, owned - 1)
  return { res: { erz: Math.round(20000 * f), kristall: Math.round(15000 * f), plasma: Math.round(8000 * f) }, splitter: 5 * owned }
}
export const canPay = (res: Resources, splitter: number, c: { res: Resources; splitter: number } | null) =>
  !c || (RESOURCE_KEYS.every((k) => res[k] >= c.res[k]) && splitter >= c.splitter)
/** Faktor, um den der Held einen Wert seiner Flotte hebt (1 für andere Werte). */
export function heroMult(key: HeroKey | null | undefined, xp: number, stat: HeroStat): number {
  if (!key || HEROES[key].stat !== stat) return 1
  return 1 + HEROES[key].per * heroLevel(xp)
}
export const heroEffect = (key: HeroKey, lv: number) => {
  const h = HEROES[key], pct = Math.round(h.per * lv * 100)
  return h.stat === 'attack' ? `+${pct} % Angriff` : h.stat === 'speed' ? `+${pct} % Tempo` : h.stat === 'cargo' ? `+${pct} % Laderaum` : `+${pct} % Hülle`
}
/** Erfahrung nach der Heimkehr: Angriffe mit Beute zählen am meisten. */
export function heroXpGain(f: { mission?: string; loot?: Resources | null }): number {
  const m = f.mission ?? 'attack'
  if (m === 'attack') return f.loot && RESOURCE_KEYS.some((k) => (f.loot![k] ?? 0) > 0) ? 3 : 2
  return 1
}
