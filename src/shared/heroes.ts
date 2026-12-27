// Kommandanten: vier Helden, die je eine Flotte begleiten. Sie sammeln Erfahrung auf Einsätzen (nie für Chronit)
// und verstärken mit jeder Stufe einen Wert ihrer Flotte. Freigeschaltet ab Kolossherz 5, weitere Plätze später.
import { RESOURCE_KEYS, type Resources } from './economy'
import { gearBonus, type Worn } from './gear'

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
export const isActiveHero = (h: HeroState | undefined) => !!h && !h.bench
export const isHeroKey = (k: unknown): k is HeroKey => typeof k === 'string' && (HERO_KEYS as string[]).includes(k)
/** Erfahrung und gewählte Fähigkeiten (je Stufe 3, 6, 9 eine von zwei: 0 oder 1). */
export type HeroState = { xp: number; perks?: number[]; gear?: Worn; bench?: boolean; respecAt?: number }
export type Heroes = Partial<Record<HeroKey, HeroState>>

/** Stufen, auf denen man eine Fähigkeit wählt. */
export const PERK_LEVELS = [3, 6, 9]
export interface Perk { name: string; stat: HeroStat; val: number }
const pk = (name: string, stat: HeroStat, val: number): Perk => ({ name, stat, val })
export const PERKS: Record<HeroKey, [Perk, Perk][]> = {
  ass: [[pk('Erstschlag', 'attack', 0.05), pk('Ausweichrolle', 'hull', 0.05)], [pk('Nachbrenner', 'speed', 0.08), pk('Zielsucher', 'attack', 0.05)], [pk('Asse hoch', 'attack', 0.08), pk('Beutejägerin', 'cargo', 0.1)]],
  navi: [[pk('Abkürzung', 'speed', 0.08), pk('Ruhige Bahn', 'cargo', 0.08)], [pk('Strömungsreiterin', 'speed', 0.08), pk('Ausweichkurs', 'hull', 0.05)], [pk('Sternenpfad', 'speed', 0.1), pk('Flankenangriff', 'attack', 0.05)]],
  quarti: [[pk('Stauraum', 'cargo', 0.1), pk('Leichtes Gepäck', 'speed', 0.06)], [pk('Doppelboden', 'cargo', 0.1), pk('Verstärkte Kisten', 'hull', 0.05)], [pk('Großhändler', 'cargo', 0.15), pk('Söldnerkontakte', 'attack', 0.05)]],
  schild: [[pk('Schildwall', 'hull', 0.05), pk('Gegenschlag', 'attack', 0.04)], [pk('Heilende Hände', 'hull', 0.05), pk('Leichte Panzer', 'speed', 0.06)], [pk('Bollwerk', 'hull', 0.08), pk('Frachtschild', 'cargo', 0.1)]],
}
export const STAT_LABEL: Record<HeroStat, string> = { attack: 'Angriff', speed: 'Tempo', cargo: 'Laderaum', hull: 'Hülle' }
export const perkText = (p: Perk) => `+${Math.round(p.val * 100)} % ${STAT_LABEL[p.stat]}`
/** Nächste offene Wahl (Index der Stufe) oder -1. */
export function openPerk(h: HeroState | undefined): number {
  if (!h) return -1
  const lv = heroLevel(h.xp)
  return PERK_LEVELS.findIndex((l, i) => lv >= l && h.perks?.[i] !== 0 && h.perks?.[i] !== 1)
}

/** Logbuch: ein Kapitel der Geschichte je erreichter Stufe. */
export const LOGBOOK: Record<HeroKey, { lv: number; title: string; text: string }[]> = {
  ass: [
    { lv: 1, title: 'Das Rennen von Varek', text: 'Kira gewann ihr erstes Rennen mit einem geliehenen Jäger und einem gebrochenen Flügel. Seitdem fliegt sie lieber ohne Netz.' },
    { lv: 4, title: 'Die Lücke', text: 'Über Krym sah sie, was keiner sah: Zwischen zwei Stacheltürmen blieb eine halbe Sekunde frei. Eine halbe Sekunde reicht ihr.' },
    { lv: 7, title: 'Narben', text: 'Ein Pirat schoss ihr den Helm vom Kopf. Sie hob ihn auf, putzte ihn und flog zurück, um sich zu bedanken.' },
    { lv: 10, title: 'Legende', text: 'In den Bars von Helion erzählt man sich, Kira Vell habe einmal einen Uralten zum Blinzeln gebracht. Sie widerspricht nicht.' },
  ],
  navi: [
    { lv: 1, title: 'Musik der Leere', text: 'Als Kind lag Tamsin nachts im Rumpf und hörte die Strömungen an der Haut des Wals entlangsingen. Sie hat die Melodien aufgeschrieben.' },
    { lv: 4, title: 'Der falsche Weg', text: 'Ihre Karte zeigte einen Pfad durch den Leerensturm. Alle lachten. Sie kam zwei Stunden früher an.' },
    { lv: 7, title: 'Das Tor', text: 'Am Sprungtor hörte sie zum ersten Mal ein Lied, das nicht aus Seraph-7 kam. Seitdem zeichnet sie Karten von Vorrh-12.' },
    { lv: 10, title: 'Sternenpfad', text: 'Die Ältesten fragen jetzt Tamsin, wohin die Herde ziehen soll. Sie antwortet mit einer Melodie.' },
  ],
  quarti: [
    { lv: 1, title: 'Der Händlersohn', text: 'Brak wuchs zwischen Kisten auf dem Basar von Helion auf. Er kann einen Laderaum ausmessen, indem er hineinpfeift.' },
    { lv: 4, title: 'Der doppelte Boden', text: 'Nach einem Raubzug fanden die Piraten nichts. Brak hatte die Beute in den Polstern versteckt, in den Rohren und in seinem Bart.' },
    { lv: 7, title: 'Schulden', text: 'Halb Ekkor schuldet Brak einen Gefallen. Die andere Hälfte weiß es nur noch nicht.' },
    { lv: 10, title: 'Großhändler', text: 'Die Nomaden haben Brak einen eigenen Stand angeboten. Er lehnte ab: Auf dem Rücken eines Wals sei der Ausblick besser.' },
  ],
  schild: [
    { lv: 1, title: 'Das Heilnest', text: 'Saia wurde in einem Heilnest gefunden, zwischen Schwärmen, die zerbrochene Schiffe flickten. Sie hat nie gelernt, etwas aufzugeben.' },
    { lv: 4, title: 'Der Schildwall', text: 'Als die Lanzen der Piraten kamen, legte sie ihre Schiffe wie Schuppen übereinander. Keines brach.' },
    { lv: 7, title: 'Das Versprechen', text: 'Sie hat jedem Piloten versprochen, ihn heimzubringen. Bisher hat sie ihr Wort gehalten.' },
    { lv: 10, title: 'Bollwerk', text: 'Wenn Saia Lume fliegt, singen die Kolosse leiser. Man sagt, sie hören ihr zu.' },
  ],
}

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
export function heroMult(key: HeroKey | null | undefined, h: HeroState | number | undefined, stat: HeroStat): number {
  if (!key) return 1
  const st: HeroState = typeof h === 'number' ? { xp: h } : h ?? { xp: 0 }
  let m = (HEROES[key].stat === stat ? 1 + HEROES[key].per * heroLevel(st.xp) : 1) * (1 + gearBonus(st.gear, HEROES[key].stat, stat))
  // Gewählte Fähigkeiten (nur, wenn die Stufe erreicht ist)
  const lv = heroLevel(st.xp)
  PERK_LEVELS.forEach((l, i) => { const c = st.perks?.[i]; if (lv >= l && (c === 0 || c === 1)) { const p = PERKS[key][i][c]; if (p.stat === stat) m *= 1 + p.val } })
  return m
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

// ---- Wechseln und Neuverteilen -----------------------------------------------------------------------------------
/** Pause nach jedem Wechsel (Einsetzen oder Auswechseln), damit nicht ständig getauscht wird. */
export const HERO_SWAP_COOLDOWN_MS = 6 * 3600_000
/** Pause, bevor ein Kommandant seine Fähigkeiten erneut neu verteilen darf. */
export const RESPEC_COOLDOWN_MS = 3 * 86400_000
/** Kosten, die Fähigkeiten eines Kommandanten neu zu wählen: wächst mit seiner Stufe, kein Chronit. */
export function respecCost(lv: number): { res: Resources; splitter: number } {
  return { res: { erz: 3000 * lv, kristall: 2200 * lv, plasma: 1200 * lv }, splitter: 2 + lv }
}
/** Wie viele Kommandanten schon angeworben sind (auch ausgewechselte). */
export const recruitedCount = (h: Heroes) => HERO_KEYS.filter((k) => h[k]).length
export const activeCount = (h: Heroes) => HERO_KEYS.filter((k) => isActiveHero(h[k])).length