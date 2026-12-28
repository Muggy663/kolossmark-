// v0.105 Paket p5: Nebenwege (Questreihen der Nebenfiguren), Saisonkapitel (Frühling, Sommer) und Folgen früherer Entscheidungen.
// Reine Daten und Bedingungen aus vorhandenen Statistiken und Spielständen, damit der Server (claimQuest) sie selbst prüfen kann.
import type { Quest, QuestContext } from './quests'
import type { Resources } from './economy'
import { repLevel } from './factions'

type Cond = (c: QuestContext) => [number, number]
const cap = (v: number, n: number): [number, number] => [Math.min(v, n), n]
type StatKey = 'raidsWon' | 'bossHits' | 'scouts' | 'expeditions' | 'trades' | 'piratesRepelled' | 'swarmWins' | 'songs' | 'weeklyPoints'
const st = (k: StatKey, n: number): Cond => (c) => cap((c.stats[k] as number | undefined) ?? 0, n)
const goods = (k: 'splitter' | 'perlen', n: number): Cond => (c) => cap(c.s.goods?.[k] ?? 0, n)
const outposts = (n: number): Cond => (c) => cap((c.s.outposts ?? []).length, n)
const equip = (n: number): Cond => (c) => cap(Object.values(c.s.equipment ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0), n)
const repOf = (f: 'sternenfahrer' | 'nomaden', lv: number): Cond => (c) => cap(repLevel(c.s.rep?.[f]), lv)

// ───── Nebenwege ─────
export interface SideSeries { id: string; who: string; role: string; /** Porträt unter /img/cast/ (falls vorhanden) */ cast?: string; color: string }
export const SIDE_SERIES: SideSeries[] = [
  { id: 'haendlerin', who: 'Händlerin Sora Venn', role: 'Händlerin der Sternenfahrer', color: '#7fe3ff' },
  { id: 'walsaenger', who: 'Walsänger Ohm', role: 'Alter Sänger der Herden', color: '#c9b6ff' },
  { id: 'kira', who: 'Kira Vell', role: 'Späherin', cast: 'kira', color: '#ff9ad5' },
  { id: 'brak', who: 'Brak Dunn', role: 'Bergung und Trümmer', cast: 'brak', color: '#ffd76a' },
  { id: 'zahn', who: 'Rhosa Zahn', role: 'Piratenführerin', color: '#ff8a8a' },
]
const m = (n: number, k: number) => Math.round(n * k / 100) * 100

interface Step { title: string; desc: string; lore: string; say: string; cond: Cond; hint?: string }
const SERIES_STEPS: Record<string, Step[]> = {
  haendlerin: [
    { title: 'Erste Waren', desc: 'Handle dreimal mit den Nomaden.', lore: 'Sora Venn klappt ihre Kiste auf. Zwischen Sternenfahrer-Teilen und Nomadenkram liegt alles, was ein Koloss nie braucht und trotzdem will.', say: 'Zeig mir, dass du feilschen kannst. Dreimal, dann reden wir.', cond: st('trades', 3), hint: 'Tab ⚖ Handel' },
    { title: 'Splitter für die Karawane', desc: 'Besitze 10 Sternensplitter.', lore: 'Die Karawane der Händlerin fliegt nur mit Splittern im Laderaum. Sie verrät nicht, warum.', say: 'Splitter sind meine Währung. Bring zehn, und ich vergesse deinen Kurs von eben.', cond: goods('splitter', 10), hint: 'Wilde Kolosse besiegen oder Expeditionen' },
    { title: 'Stammkunde', desc: 'Handle insgesamt 20-mal mit den Nomaden.', lore: 'Wer zwanzigmal kommt, wird beim einundzwanzigsten Mal begrüßt. Sora zählt mit.', say: 'Zwanzig Geschäfte. Du bist jetzt kein Gast mehr, du bist ein Problem für meine Konkurrenz.', cond: st('trades', 20), hint: 'Tab ⚖ Handel' },
    { title: 'Freund der Sternenfahrer', desc: 'Erreiche beim Ruf der Sternenfahrer die Stufe „Geschätzt“.', lore: 'Iria Calvanes Leute vertrauen nur Händlern, die ihre Technik ehren. Sora legt ein gutes Wort für dich ein.', say: 'Die Fahrer reden über dich. Gut. Lass sie weiterreden.', cond: repOf('sternenfahrer', 2), hint: 'Ruf durch Missionen und Technik der Sternenfahrer' },
  ],
  walsaenger: [
    { title: 'Der erste Ton', desc: 'Stimme einen Kolossgesang an.', lore: 'Ohm sitzt am Rand der Herde und summt, was die Wale vor ihm gesummt haben. Er wartet, bis du einstimmst.', say: 'Sing. Es muss nicht schön sein, es muss nur dein Ton sein.', cond: st('songs', 1), hint: 'Tab 🧬 Genom → Kolossgesang' },
    { title: 'Strophen sammeln', desc: 'Stimme insgesamt 5 Kolossgesänge an.', lore: 'Ein Lied hat Strophen. Ohm kennt vierhundert und hat die meisten vergessen.', say: 'Fünf Strophen. Dann hörst du, wie sich dein Koloss anhört, wenn er lauscht.', cond: st('songs', 5), hint: 'Tab 🧬 Genom → Kolossgesang' },
    { title: 'Perlen im Lied', desc: 'Besitze 5 Leerenperlen.', lore: 'Alte Sänger legen Perlen unter die Zunge, damit der Ton länger trägt. Sagt Ohm. Niemand hat es je überprüft.', say: 'Fünf Perlen, mein Kind. Für den Klang. Und weil sie schön sind.', cond: goods('perlen', 5), hint: 'Perlen gibt es beim Piraten-Mutterschiff' },
    { title: 'Wal im Wochentakt', desc: 'Sammle beim Wochenwal insgesamt 200 Punkte.', lore: 'Jede Woche kommt ein Wal und singt eine Strophe. Ohm hat jede gehört und widerspricht keiner.', say: 'Der Wal singt, wir antworten. So geht das seit Anbeginn.', cond: st('weeklyPoints', 200), hint: 'Wochenwal-Knopf oben in der Leiste' },
  ],
  kira: [
    { title: 'Augen auf', desc: 'Führe insgesamt 8 Spionageflüge durch.', lore: 'Kira Vell lehnt an der Werft und schält einen Apfel mit dem Messer. „Wer nicht hinschaut, sieht nichts.“', say: 'Acht Flüge. Fang klein an, groß wird es von selbst.', cond: st('scouts', 8), hint: 'Koloss anklicken → 🛰 Spionieren' },
    { title: 'Weit hinaus', desc: 'Schließe insgesamt 8 Expeditionen ab.', lore: 'Kira zeichnet Routen auf Servietten. Keine davon führt zweimal an derselben Stelle vorbei.', say: 'Nimm die Route, die niemand nimmt. Da liegt das Gute.', cond: st('expeditions', 8), hint: 'Tab ✈ Flotten → Expedition' },
    { title: 'Netz der Späher', desc: 'Führe insgesamt 25 Spionageflüge durch.', lore: 'Kira hat ein Netz aus Drohnen, das niemand sieht. Jetzt flicht sie dich mit hinein.', say: 'Fünfundzwanzig. Dann bist du Teil von dem, was ich weiß.', cond: st('scouts', 25), hint: 'Koloss anklicken → 🛰 Spionieren' },
    { title: 'Schatten der Piraten', desc: 'Wehre insgesamt 5 Piratenüberfälle ab.', lore: 'Kira kennt jede Route der Piraten, weil sie sie einmal selbst geflogen ist. Das erzählt sie nicht gern.', say: 'Fünf Überfälle abwehren? Ich zeige dir, wo sie das nächste Mal herkommen.', cond: st('piratesRepelled', 5), hint: 'Flotten → „Wann kommen Piraten?“' },
  ],
  brak: [
    { title: 'Wracksuche', desc: 'Schließe insgesamt 3 Expeditionen ab.', lore: 'Brak Dunn klopft auf einen Rumpf, der seit Jahren im Dock hängt. „Der hier war mal ein Schiff. Jetzt ist er mein Lager.“', say: 'Flieg raus, bring Schrott. Ich mach was draus.', cond: st('expeditions', 3), hint: 'Tab ✈ Flotten → Expedition' },
    { title: 'Splitterlager', desc: 'Besitze 20 Sternensplitter.', lore: 'Aus Splittern baut Brak Verstärkungen, die kein Handbuch kennt.', say: 'Zwanzig Splitter. Dafür bekommst du Panzer, die halten.', cond: goods('splitter', 20), hint: 'Wilde Kolosse besiegen oder Expeditionen' },
    { title: 'Ein Posten im Gürtel', desc: 'Betreibe einen Außenposten in den Gürteln.', lore: 'Wo Trümmer treiben, will Brak einen Haken in den Fels schlagen. „Dann wächst mir das Zeug nach.“', say: 'Bau mir einen Posten. Ich schicke ein paar Leute mit Schaufeln.', cond: outposts(1), hint: 'Außenposten an einem Gürtel bauen' },
    { title: 'Panzerplatten', desc: 'Bringe die Flottenausrüstung auf insgesamt 6 Modulstufen.', lore: 'Brak legt dir Platten auf den Tisch, jede mit einem Kratzer. „Die hat schon mal was überlebt.“', say: 'Sechs Lagen. Wenn es kracht, bin ich der Erste, der sagt: Hab ich doch gesagt.', cond: equip(6), hint: 'Tab 🚀 Werft → Ausrüstung' },
  ],
  zahn: [
    { title: 'Probe auf der Brücke', desc: 'Wehre 2 Piratenüberfälle ab.', lore: 'Rhosa Zahn mustert dich. „Ich rede nicht mit Leuten, die noch nie geblutet haben.“', say: 'Zwei Überfälle. Schlag sie, dann rede ich.', cond: st('piratesRepelled', 2), hint: 'Flotten → ☠ Piraten herausfordern' },
    { title: 'Das Mutterschiff', desc: 'Besiege eine Welle des Piraten-Mutterschiffs.', lore: 'Zahns Flaggschiff kreist montags. Wer es besiegt, bekommt einen Nasenstüber und einen Platz am Tisch.', say: 'Montags ist mein Tag. Komm vorbei, wenn du dich traust.', cond: st('swarmWins', 1), hint: 'Mutterschiff-Angriff (montags)' },
    { title: 'Vierzig Raubzüge', desc: 'Gewinne insgesamt 40 Raubzüge.', lore: 'Zahn zählt Raubzüge wie andere Narben. Sie will sehen, ob deine Zahl wächst.', say: 'Vierzig. Die Meisten hören bei zwölf auf.', cond: st('raidsWon', 40), hint: 'Wilde Kolosse jagen' },
    { title: 'Zahns Respekt', desc: 'Besiege insgesamt 6 Wellen des Piraten-Mutterschiffs.', lore: 'Wer sechs Wellen schlägt und nicht prahlt, bekommt von Zahn einen Handschlag. Selten.', say: 'Sechs Wellen. Du gehörst nicht zu uns, aber du bist uns lieber als die da draußen.', cond: st('swarmWins', 6), hint: 'Mutterschiff-Angriff (montags)' },
  ],
}
function sideReward(i: number, last: boolean): Quest['reward'] {
  const k = Math.pow(1.7, i)
  const r: Quest['reward'] = { erz: m(2400 * k, 100), kristall: m(1800 * k, 100), plasma: m(700 * k, 100), chronit: last ? 12 : 5 + i * 2 }
  return r
}
export const sideId = (series: string, i: number) => `n_${series}_${i + 1}`
export const SIDE_QUESTS: Quest[] = SIDE_SERIES.flatMap((s) => SERIES_STEPS[s.id].map((step, i, arr): Quest => ({
  id: sideId(s.id, i), chain: 'frei', title: step.title, desc: step.desc, lore: step.lore, ...(step.hint ? { hint: step.hint } : {}),
  progress: step.cond, reward: sideReward(i, i === arr.length - 1),
  side: { series: s.id, who: s.who, say: step.say, ...(i > 0 ? { after: sideId(s.id, i - 1) } : {}) },
})))

// ───── Saisonkapitel ─────
export type SeasonKind = 'fruehling' | 'sommer'
/** Jahr der Frühlingsblüte im Nebel (20.3. bis 5.4.) und des Sommerschwarms (21.6. bis 5.7.). Für das nächste Jahr anheben. */
export const SPRING_YEAR = 2027
export const SUMMER_YEAR = 2027
export const SPRING_STAT = `spring${SPRING_YEAR}` as const
export const SUMMER_STAT = `summer${SUMMER_YEAR}` as const
export const SEASON_GOALS = [5, 15, 30] as const
/** So viele Blüten bzw. Funken gibt es je Tat (wie beim Sternenwinter). */
export const SEASON_GAIN = { raid: 1, harvest: 1, pirates: 2 } as const
/** Deutsche Sommerzeit (UTC+2) ab 28.3.: Frühling beginnt noch in Winterzeit (UTC+1). */
export function seasonWindow(kind: SeasonKind) {
  return kind === 'fruehling'
    ? { startsAt: Date.UTC(SPRING_YEAR, 2, 19, 23), endsAt: Date.UTC(SPRING_YEAR, 3, 5, 22) }
    : { startsAt: Date.UTC(SUMMER_YEAR, 5, 20, 22), endsAt: Date.UTC(SUMMER_YEAR, 6, 5, 22) }
}
export const seasonOpen = (kind: SeasonKind, t: number): boolean => { const w = seasonWindow(kind); return t >= w.startsAt && t < w.endsAt }
export const seasonStat = (kind: SeasonKind) => kind === 'fruehling' ? SPRING_STAT : SUMMER_STAT
/** Statistik-Schlüssel, die zum Zeitpunkt t mitzählen (Server). */
export function seasonStatKeysAt(t: number): string[] {
  return (['fruehling', 'sommer'] as SeasonKind[]).filter((k) => seasonOpen(k, t)).map(seasonStat)
}
export const SEASON_INFO: Record<SeasonKind, { name: string; unit: string; blurb: string; who: string }> = {
  fruehling: { name: 'Frühlingsblüte im Nebel', unit: 'Nebelblüten', who: 'Tamsin Oru', blurb: 'Im Kristallschleier blühen zwei Wochen lang Nebelblüten. Wer Wale besiegt, Felder erntet oder Piraten abwehrt, pflückt sie.' },
  sommer: { name: 'Sommerschwarm', unit: 'Schwarmfunken', who: 'Brak Dunn', blurb: 'Im Hochsommer zieht ein leuchtender Schwarm durch Seraph-7. Wer Wale besiegt, Felder erntet oder Piraten abwehrt, fängt Funken.' },
}
const SEASON_STEPS: Record<SeasonKind, { title: string; lore: string; say: string }[]> = {
  fruehling: [
    { title: 'Erste Nebelblüten', lore: 'Tamsin Oru hält eine Blüte ins Licht. Sie leuchtet blass, als hätte sie noch nicht beschlossen, was sie sein will.', say: 'Es blüht. Mitten im Nebel. Das ist kein Zufall.' },
    { title: 'Blütenfeld', lore: 'Wo ein Koloss fällt, wächst ein Feld. Tamsin zeichnet jede Blüte in ihr Logbuch.', say: 'Fünfzehn Blüten. Der Nebel wird bunt.' },
    { title: 'Blütenwal', lore: 'Dreißig Blüten, und dein Koloss duftet nach Frühling. Selbst die Uralten drehen sich um.', say: 'Dreißig. Du hast den Nebel zum Blühen gebracht.' },
  ],
  sommer: [
    { title: 'Erste Funken', lore: 'Brak Dunn hält die Hand in die Luft. Winzige Lichter tanzen darüber und verschwinden, wenn man sie fassen will.', say: 'Funken, Kind. Der Sommer fängt an zu brennen.' },
    { title: 'Funkenstrom', lore: 'Der Schwarm wird dichter. Brak sammelt in einem Glas, was er fangen kann, und prahlt damit.', say: 'Fünfzehn Funken. Ich brauche größere Gläser.' },
    { title: 'Schwarmkönig', lore: 'Dreißig Funken, und der Schwarm folgt deinem Koloss wie einem Leuchtturm.', say: 'Dreißig. Du bist der Schwarmkönig dieses Sommers.' },
  ],
}
const SEASON_REWARD: Quest['reward'][] = [
  { erz: 8000, kristall: 6000, plasma: 3000, chronit: 15 },
  { erz: 20000, kristall: 15000, plasma: 8000, chronit: 30 },
  { erz: 40000, kristall: 30000, plasma: 15000, chronit: 60 },
]
export const seasonQuestId = (kind: SeasonKind, i: number) => `f_${seasonStat(kind)}_${i + 1}`
export const SEASON_QUESTS: Quest[] = (['fruehling', 'sommer'] as SeasonKind[]).flatMap((kind) => SEASON_STEPS[kind].map((s, i): Quest => {
  const goal = SEASON_GOALS[i], key = seasonStat(kind), info = SEASON_INFO[kind]
  return {
    id: seasonQuestId(kind, i), chain: 'frei', season: kind, title: s.title, lore: s.lore,
    desc: `Fange in der ${info.name} ${goal} ${info.unit}.`, hint: 'Wilde Wale besiegen, Felder einsammeln oder Piraten abwehren',
    progress: (c) => [Math.min((c.stats as unknown as Record<string, number | undefined>)[key] ?? 0, goal), goal], reward: { ...SEASON_REWARD[i] },
    side: { series: kind, who: info.who, say: s.say },
  }
}))
export const seasonOfQuest = (q: Quest): SeasonKind | null => q.season ?? null

// ───── Folgen früherer Entscheidungen ─────
export interface Consequence { from: number; key: string; chapter: number; text: string; bonus: Partial<Resources> & { chronit?: number } }
/** Kleine, faire Zusatzbelohnung am Finale des Folgekapitels. Beide Wege sind etwa gleich viel wert. */
export const CONSEQUENCES: Consequence[] = [
  { from: 12, key: 'a', chapter: 19, text: 'Die Herden danken dir die Offenheit mit einer Sammlung: ein paar Chronit-Splitter im Finale.', bonus: { chronit: 8 } },
  { from: 12, key: 'b', chapter: 19, text: 'Orlos Hälfte kommt doch an, wenn auch nur ein Bruchteil: etwas Erz und Kristall im Finale.', bonus: { erz: 30000, kristall: 20000 } },
  { from: 15, key: 'a', chapter: 22, text: 'Irias Schilde laden sich an Kor’thal auf: zusätzliches Plasma im Finale.', bonus: { plasma: 40000 } },
  { from: 15, key: 'b', chapter: 22, text: 'Das Lied der Herden hallt nach: ein wenig Chronit im Finale.', bonus: { chronit: 12 } },
  { from: 20, key: 'a', chapter: 25, text: 'Zahn belohnt Gnade mit einer Handvoll Zeit: Chronit im Finale.', bonus: { chronit: 10 } },
  { from: 20, key: 'b', chapter: 25, text: 'Zahn belohnt Härte mit Beute aus ihrem Frachtraum: Erz und Kristall im Finale.', bonus: { erz: 40000, kristall: 30000 } },
  { from: 27, key: 'a', chapter: 30, text: 'Kor’thals Wärme schenkt dir Kristall und Plasma im Finale.', bonus: { kristall: 60000, plasma: 30000 } },
  { from: 27, key: 'b', chapter: 30, text: 'Kor’thals Treue schenkt dir Chronit im Finale.', bonus: { chronit: 20 } },
]
/** Bonus am Finale von Kapitel `chapter`, abhängig von den früheren Entscheidungen. */
export function consequenceBonus(chapter: number, choices: Record<string, string> | null | undefined): Partial<Resources> & { chronit?: number } {
  const out: Partial<Resources> & { chronit?: number } = {}
  for (const c of CONSEQUENCES) {
    if (c.chapter !== chapter || choices?.[c.from] !== c.key) continue
    for (const [k, v] of Object.entries(c.bonus) as [keyof Resources | 'chronit', number][]) out[k] = (out[k] ?? 0) + v
  }
  return out
}
export const consequencesOf = (from: number, key: string): Consequence[] => CONSEQUENCES.filter((c) => c.from === from && c.key === key)

// ───── Sichtbarkeit (Missionsfenster) ─────
/** Nebenweg-Mission sichtbar: die Reihe läuft der Reihe nach, nur die aktuelle und erledigte Schritte erscheinen. Saisonmissionen nur im Zeitraum (oder wenn sie einlösbar sind). */
export function sideVisible(q: Quest, claimed: string[], done: boolean, now: number): boolean {
  if (!q.side) return false
  if (q.season) return seasonOpen(q.season, now) || claimed.includes(q.id) || done
  if (claimed.includes(q.id)) return true
  return !q.side.after || claimed.includes(q.side.after)
}
export const SIDE_BY_SERIES = (id: string) => [...SIDE_QUESTS, ...SEASON_QUESTS].filter((q) => q.side?.series === id)

// ───── Gruppe „Nebenwege“ im Missionsfenster ─────
export interface SideGroup { id: string; who: string; role: string; color: string; cast?: string; done: number; total: number; current: Quest | null; season: boolean }
/** Eine Zeile je Reihe: aktuelle Aufgabe (erste offene, sichtbare). Saisonreihen nur im Zeitraum oder solange etwas einlösbar ist. */
export function sideGroups(claimed: string[], ctx: QuestContext, now: number): SideGroup[] {
  const out: SideGroup[] = []
  const mk = (id: string, who: string, role: string, color: string, qs: Quest[], season: boolean, cast?: string) => {
    const done = qs.filter((q) => claimed.includes(q.id)).length
    const current = qs.find((q) => !claimed.includes(q.id) && sideVisible(q, claimed, q.progress(ctx)[0] >= q.progress(ctx)[1], now)) ?? null
    if (season ? current : done < qs.length || done > 0) out.push({ id, who, role, color, cast, done, total: qs.length, current, season })
  }
  for (const s of SIDE_SERIES) mk(s.id, s.who, s.role, s.color, SIDE_BY_SERIES(s.id), false, s.cast)
  for (const k of ['fruehling', 'sommer'] as SeasonKind[]) mk(k, SEASON_INFO[k].who, SEASON_INFO[k].name, k === 'fruehling' ? '#8affc1' : '#ffd76a', SIDE_BY_SERIES(k), true)
  return out.filter((g) => g.current || g.done > 0)
}