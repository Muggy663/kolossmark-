// Inhalte v0.103 (Paket q7): Zusatzereignisse, Ehrentitel, Karrieren, Monatsthemen 2027, Lore, Serien-Meilensteine, Sternenfahrer-Händler.
// Reine Regeln ohne Server; die Belohnungen zahlt functions/src/content103q7.ts.
import type { QuestContext } from './quests'
import type { Career } from './careers'
import type { TitleDef } from './titles'
import type { Resources } from './economy'
import { TRADER_R7 } from './content104r7'

const DAY = 86_400_000
/* ---------- Zusatzereignisse (Mittwoch und Freitag, zusätzlich zu src/shared/events.ts) ---------- */
export type ExtraEventKey = 'kometenschauer' | 'walzug' | 'nebelflut'
export interface ExtraEventDef { key: ExtraEventKey; name: string; icon: string; desc: string }
export const EXTRA_EVENTS: Record<ExtraEventKey, ExtraEventDef> = {
  kometenschauer: { key: 'kometenschauer', name: 'Kometenschauer', icon: '☄', desc: 'Ein Kometenschwarm streift das System: Siege über wilde Kolosse bringen doppelt so viele Sternensplitter.' },
  walzug: { key: 'walzug', name: 'Walzug', icon: '🐋', desc: 'Die wilden Wale ziehen in Herden vorbei: Raubzüge gegen sie bringen 25 % mehr Beute.' },
  nebelflut: { key: 'nebelflut', name: 'Nebelflut', icon: '🌫', desc: 'Dichter Nebel wallt durchs System und beruhigt die Brutstätten: Zucht von Schiffen und Türmen 15 % schneller.' },
}
export interface ExtraActiveEvent extends ExtraEventDef { startsAt: number; endsAt: number }
const weekNo = (day: number) => Math.floor((day + 3) / 7)
/** Zusatzereignis am Tag (UTC): Mittwoch abwechselnd Kometenschauer und Walzug, Freitag Nebelflut. */
export function extraEventOfDay(day: number): ExtraEventKey | null {
  const wd = new Date(day * DAY).getUTCDay()
  if (wd === 3) return weekNo(day) % 2 === 0 ? 'kometenschauer' : 'walzug'
  if (wd === 5) return 'nebelflut'
  return null
}
export function extraEventAt(t: number): ExtraActiveEvent | null {
  const day = Math.floor(t / DAY), key = extraEventOfDay(day)
  return key ? { ...EXTRA_EVENTS[key], startsAt: day * DAY, endsAt: (day + 1) * DAY } : null
}
export const extraBreedMult = (t: number) => extraEventAt(t)?.key === 'nebelflut' ? 0.85 : 1
export const extraSplitterMult = (t: number) => extraEventAt(t)?.key === 'kometenschauer' ? 2 : 1
export const extraCargoMult = (t: number) => extraEventAt(t)?.key === 'walzug' ? 1.25 : 1

/* ---------- Ehrentitel (alle an vorhandene Statistiken gebunden) ---------- */
type Stats = Record<string, number | undefined>
const st = (c: QuestContext) => c.stats as unknown as Stats
const n = (v: number | undefined, goal: number): [number, number] => [Math.min(v ?? 0, goal), goal]
export const TITLES_Q7: TitleDef[] = [
  { id: 'kolossbarde', name: 'Kolossbarde', desc: '25 Kolossgesänge angestimmt', progress: (c) => n(st(c).songs, 25) },
  { id: 'rissveteran', name: 'Rissveteran', desc: '25 Tauchgänge gewonnen', progress: (c) => n(st(c).divesWon, 25) },
  { id: 'tiefenfuerst', name: 'Tiefenfürst', desc: 'Tiefe 15 im Riss erreicht', progress: (c) => n(st(c).diveBest, 15) },
  { id: 'wochenwalbezwinger', name: 'Wochenwal-Bezwinger', desc: '5.000 Punkte gegen den Wochenwal gesammelt', progress: (c) => n(st(c).weeklyPoints, 5000) },
  { id: 'turm75', name: 'Turmfürst', desc: 'Etage 75 im Leerenturm bezwungen', progress: (c) => n(st(c).towerFloor, 75) },
  { id: 'abfangmeister', name: 'Abfangmeister', desc: '25 Angriffe unterwegs abgefangen', progress: (c) => n(st(c).intercepts, 25) },
  { id: 'herdenbollwerk', name: 'Bollwerk der Herde', desc: '100-mal Verbündete verstärkt', progress: (c) => n(st(c).defends, 100) },
  { id: 'treuer', name: 'Treuer Begleiter', desc: 'Eine Anmeldeserie von 30 Tagen erreicht und den Meilenstein geholt', progress: (c) => n(st(c).streakBest, 30) },
  { id: 'sternenhaendler', name: 'Freund der Sternenfahrer', desc: '10 Angebote des Sternenfahrer-Händlers angenommen', progress: (c) => n(st(c).traderBuys, 10) },
]

/* ---------- Karrieren ---------- */
const nice = (x: number) => { if (x < 100) return Math.round(x); const p = Math.pow(10, Math.floor(Math.log10(x)) - 2); return Math.round(x / p) * p }
const geo = (base: number, growth: number) => (t: number) => nice(base * Math.pow(growth, t))
export const CAREERS_Q7: Career[] = [
  { id: 'songs', name: 'Kolossgesang', icon: '🎵', unit: 'Lieder', desc: 'Stimme Kolossgesänge an.', target: geo(5, 2), value: (c) => st(c).songs ?? 0 },
  { id: 'defends', name: 'Schildbruder', icon: '🛡', unit: 'Verstärkungen', desc: 'Verstärke bedrohte Verbündete.', target: geo(5, 2.2), value: (c) => st(c).defends ?? 0 },
  { id: 'divesWon', name: 'Taucher', icon: '🤿', unit: 'Tauchgänge', desc: 'Gewinne Tauchgänge im Riss.', target: geo(3, 2), value: (c) => st(c).divesWon ?? 0, marken: true },
  { id: 'intercepts', name: 'Abfangjäger', icon: '🎯', unit: 'Abfangungen', desc: 'Fange Angriffe unterwegs ab.', target: geo(2, 2.4), value: (c) => st(c).intercepts ?? 0 },
  { id: 'echo', name: 'Echo der Herde', icon: '🔔', unit: 'Echos', desc: 'Kämpfe als Echo im Tauchgang eines Herdenmitglieds mit.', target: geo(3, 2.2), value: (c) => st(c).diveAssists ?? 0 },
  { id: 'rallies', name: 'Sammelangriffe', icon: '📯', unit: 'Angriffe', desc: 'Fliege Sammelangriffe mit deiner Herde.', target: geo(2, 2.2), value: (c) => st(c).rallies ?? 0 },
  { id: 'relicUps', name: 'Reliktschmied', icon: '🔮', unit: 'Stufen', desc: 'Werte Relikte auf.', target: geo(2, 2), value: (c) => st(c).relicUps ?? 0 },
  { id: 'helps', name: 'Helfende Hand', icon: '🤲', unit: 'Hilfen', desc: 'Hilf Herdenmitgliedern beim Beschleunigen.', target: geo(10, 2.2), value: (c) => st(c).helps ?? 0 },
]

/* ---------- Monatsthemen 2027 (für die Anzeige im Ticker) ---------- */
export const MONTH_THEMES_2027: { name: string; line: string }[] = [
  { name: 'Sternenwacht', line: 'Januar: Die Herden halten Wacht. Verstärkungen, Sammelangriffe und Tauchgänge zählen.' },
  { name: 'Frostjagd', line: 'Februar: Die wilden Wale ziehen im Eisnebel. Gute Zeit für Raubzüge.' },
  { name: 'Erwachen', line: 'März: Die Brutstätten erwachen. Wer jetzt baut und züchtet, ist im Vorteil.' },
  { name: 'Lichtregen', line: 'April: Kometen streifen das System. Sternensplitter sind reichlich.' },
  { name: 'Handelsmond', line: 'Mai: Die Nomaden und Sternenfahrer bieten ihre besten Waren an.' },
  { name: 'Tiefenzeit', line: 'Juni: Der Riss öffnet sich weit. Tauchgänge lohnen sich.' },
  { name: 'Hochsommer-Wal', line: 'Juli: Der Wochenwal ist unruhig. Sammle Punkte mit der Herde.' },
  { name: 'Reliktglut', line: 'August: Alte Relikte glühen auf. Zeit für Aufwertungen.' },
  { name: 'Herbstzug', line: 'September: Die Wale ziehen in Herden. Walzug und Beutezug locken.' },
  { name: 'Nebelmond', line: 'Oktober: Nebel über Seraph. Späher und Abfangjäger haben freie Bahn.' },
  { name: 'Uraltenzeit', line: 'November: Die Uralten regen sich. Gigantenjagd steht an.' },
  { name: 'Sternenwinter', line: 'Dezember: Der Sternenwinter naht. Sammelt Winterlichter.' },
]
export function monthTheme(t: number): { name: string; line: string } | null {
  const d = new Date(t)
  return d.getUTCFullYear() === 2027 ? MONTH_THEMES_2027[d.getUTCMonth()] : null
}

/* ---------- Lore für den Ticker ---------- */
export const LORE_Q7: string[] = [
  'Die ersten Kolosse sollen aus dem Sternenstaub des Risses geschlüpft sein.',
  'Alte Sternenfahrer erzählen, dass jeder Wal beim Schlafen ein eigenes Lied summt.',
  'Wer lange in den Riss blickt, hört manchmal sein eigenes Echo antworten.',
  'Die Nomaden handeln nie bei Vollmond. Niemand weiß, warum.',
  'Ein Komet, der zweimal vorbeizieht, bringt Glück, sagen die Brutmeister.',
  'Tiefenmarken sollen aus den Schuppen sehr alter Wale gegossen sein.',
  'Im Nebel vor Seraph kreuzt ein Schiff ohne Besatzung. Es winkt manchmal.',
  'Die Uralten schlafen nicht. Sie warten.',
  'Ein Kolossherz schlägt nur halb so schnell wie ein Menschenherz, aber doppelt so laut.',
  'Wer drei Wale zähmt, hört nachts leises Summen im Gebälk des Stalls.',
  'Die Leerenperlen funkeln heller, wenn man sie nicht zählt.',
  'Piraten fürchten nur eines: einen Wal mit schlechter Laune.',
  'Das Echo im Tauchgang trägt immer die Stimme eines Freundes.',
  'Sternenfahrer reisen mit leichtem Gepäck und schwerem Humor.',
  'Man sagt, im Leerenturm wächst jede Nacht eine Stufe dazu.',
  'Walzeichen sind Narben der Zeit. Je seltener, desto älter.',
  'Eine Herde ist nur so stark wie ihre müdeste Wache.',
  'Der Wochenwal merkt sich jeden, der ihn verschont hat.',
  'Chronit riecht nach Regen, wenn man es in der Hand hält.',
  'Zwischen den Sternen ist es nie ganz still. Der Wind der Wale reicht weit.',
  'Wer ein Lied lernt, muss es dreimal singen, bevor es dem Wal gefällt.',
  'Die Sternenwacht zählt jeden Neujahrsmorgen die Herden durch.',
  'Hinter dem Nebel liegt ein Strand, an dem Wale ausruhen. Findet ihn niemand, bleibt er sicher.',
  'Der Händler der Sternenfahrer lächelt nie, aber er rechnet immer fair.',
  'Kometenstaub im Kristall macht die Brut besonders ruhig.',
  'Ein Wal, der rückwärts schwimmt, kündigt Sturm an.',
  'Manche Kommandanten reden mit ihren Türmen. Die Türme hören zu.',
  'Das erste Licht des Jahres fällt immer auf den höchsten Rücken.',
  'Wer ein Relikt aufwertet, flüstert dabei einen Wunsch hinein.',
  'Nach dem Nebel kommt der Walzug. Nach dem Walzug kommt das Fest.',
]
/** Eine Lore-Zeile pro Tag (deterministisch). */
export const loreOfDay = (t: number): string => LORE_Q7[Math.floor(t / DAY) % LORE_Q7.length]
/** Alle Ticker-Zeilen dieses Pakets für den Zeitpunkt t (Zusatzereignis, Monatsthema, Lore). */
export function tickerLinesQ7(t: number, tr: (s: string) => string = (s) => s): string[] {
  const out: string[] = []
  const e = extraEventAt(t)
  if (e) out.push(e.icon + ' ' + tr(e.name) + ': ' + tr(e.desc))
  const m = monthTheme(t)
  if (m) out.push('📅 ' + tr(m.line))
  out.push('📜 ' + tr(loreOfDay(t)))
  return out
}

/* ---------- Anmeldeserie: Meilensteine (einmalig) ---------- */
export interface StreakMilestone { days: number; chronit: number; erz: number; kristall: number }
export const STREAK_MILESTONES: StreakMilestone[] = [
  { days: 7, chronit: 10, erz: 3000, kristall: 2000 },
  { days: 14, chronit: 15, erz: 6000, kristall: 4000 },
  { days: 30, chronit: 30, erz: 12000, kristall: 8000 },
  { days: 60, chronit: 45, erz: 20000, kristall: 14000 },
  { days: 100, chronit: 70, erz: 30000, kristall: 20000 },
  { days: 180, chronit: 100, erz: 45000, kristall: 30000 },
  { days: 365, chronit: 200, erz: 80000, kristall: 55000 },
]
/** Meilensteine, die bei Serie `streak` bereit sind und noch nicht geholt wurden. */
export const streakReady = (streak: number, claimed: number[] | null | undefined) =>
  STREAK_MILESTONES.filter((m) => streak >= m.days && !(claimed ?? []).includes(m.days))

/* ---------- Sternenfahrer-Händler: wöchentlich drei faire Angebote, eines pro Woche annehmbar ---------- */
export interface TraderOffer { id: string; give: Partial<Resources>; get: Partial<Resources> & { chronit?: number }; text: string }
export const TRADER_POOL: TraderOffer[] = [
  { id: 'e2k', give: { erz: 10000 }, get: { kristall: 11000 }, text: 'Erz gegen Kristall' },
  { id: 'e2p', give: { erz: 10000 }, get: { plasma: 11000 }, text: 'Erz gegen Plasma' },
  { id: 'k2e', give: { kristall: 10000 }, get: { erz: 11000 }, text: 'Kristall gegen Erz' },
  { id: 'k2p', give: { kristall: 10000 }, get: { plasma: 11000 }, text: 'Kristall gegen Plasma' },
  { id: 'p2e', give: { plasma: 10000 }, get: { erz: 11000 }, text: 'Plasma gegen Erz' },
  { id: 'p2k', give: { plasma: 10000 }, get: { kristall: 11000 }, text: 'Plasma gegen Kristall' },
  { id: 'e2c', give: { erz: 20000, kristall: 15000 }, get: { chronit: 6 }, text: 'Rohstoffe gegen Chronit' },
  { id: 'k2c', give: { kristall: 20000, plasma: 15000 }, get: { chronit: 6 }, text: 'Rohstoffe gegen Chronit' },
]
export const traderWeekNo = (t: number) => Math.floor((Math.floor(t / DAY) + 3) / 7)
export const TRADER_WEEK_ID = (t: number) => `h${traderWeekNo(t)}`
TRADER_POOL.push(...TRADER_R7)
/** Drei verschiedene Angebote der Woche (deterministisch, für alle gleich). */
export function traderOffers(t: number): TraderOffer[] {
  const w = traderWeekNo(t), len = TRADER_POOL.length
  return [0, 1, 2].map((i) => TRADER_POOL[(w * 3 + i) % len])
}
export const traderOfferById = (t: number, id: unknown) => traderOffers(t).find((o) => o.id === id) ?? null

/* ---------- Walzeichen-Sammelbuch: 3 Plätze × 5 Seltenheiten ---------- */
export const ZEICHEN_LOG_TOTAL = 15
export const zeichenLogKey = (slot: string, rarity: number) => `${slot}_${rarity}`
/** Zahl der verschiedenen gefundenen Zeichen (aus dem Sammelbuch des Spielerdokuments). */
export const zeichenLogCount = (log: Record<string, number> | null | undefined) => Object.values(log ?? {}).filter((v) => (v ?? 0) > 0).length
/** Händler-Kauf: zieht den Preis ab und liefert Gewinn. null, wenn das Lager den Preis nicht hergibt. */
export function traderApply(res: Resources, o: TraderOffer): { res: Resources; chronit: number } | null {
  const out: Resources = { ...res }
  for (const k of ['erz', 'kristall', 'plasma'] as const) {
    const need = o.give[k] ?? 0
    if (out[k] < need) return null
    out[k] -= need
  }
  for (const k of ['erz', 'kristall', 'plasma'] as const) out[k] += o.get[k] ?? 0
  return { res: out, chronit: o.get.chronit ?? 0 }
}
