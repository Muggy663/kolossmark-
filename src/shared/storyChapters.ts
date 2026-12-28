// Die Geschichte von Seraph-7 in 30 Kapiteln. Reine Daten und Bedingungen, damit Client und Server dasselbe prüfen.
// Kapitel 1–7 sind die bisherigen Missionen (Einweisung e1–e10, Story s1–s31), mit unveränderten IDs und Belohnungen.
// Kapitel 8–30 sind neu (IDs c08_1 … c30_6). Alle Bedingungen kommen aus dem Spielstand und den vorhandenen Zählern.
import type { Quest, QuestContext } from './quests'
import type { BuildingKey, Resources } from './economy'
import type { ShipKey } from './units'
import { repLevel, type FactionKey } from './factions'
import { relicLevel, RELIC_KEYS } from './relics'
import { LEGACY_FRAME, EXTRA_ECHOES } from './storyCast'
import { colonySlots } from './colonies'

export const DAY_MS = 86_400_000
export const CHAPTER_COUNT = 30

export interface ChoiceOption { key: string; label: string; text: string; bonus: Partial<Resources> & { chronit?: number } }
export interface ChapterChoice { question: string; options: ChoiceOption[] }
export interface ChapterEcho { from: number; key: string; text: string }
export interface ChapterDef {
  no: number
  title: string
  /** Mindestdauer in Tagen: Das nächste Kapitel beginnt frühestens so viele Tage nach dem Beginn dieses Kapitels. */
  days: number
  intro: string
  epilogue: string
  /** Zusatzabsatz nach Anfang bzw. Ende (verbindet die alten Kapitel mit dem großen Bogen). */
  introExtra?: string
  epilogueExtra?: string
  /** Quest-IDs in Reihenfolge; die letzte ist das Finale. */
  ids: string[]
  choice?: ChapterChoice
  /** Zusatzsätze am Anfang, je nachdem, wie du dich früher entschieden hast. */
  echoes?: ChapterEcho[]
  /** Ehrentitel, den das Finale freischaltet. */
  honor?: string
}

// ───── Bedingungen ─────
type Cond = (c: QuestContext) => [number, number]
const cap = (v: number, n: number): [number, number] => [Math.min(v, n), n]
const bu = (k: BuildingKey, n: number): Cond => (c) => cap(c.s.buildings[k] ?? 0, n)
const st = (k: 'raidsWon' | 'pvpWon' | 'bossHits' | 'scouts' | 'expeditions' | 'trades' | 'piratesRepelled' | 'donated' | 'defends' | 'swarmWins' | 'towerFloor' | 'divesWon' | 'diveBest' | 'weeklyPoints' | 'diveAssists' | 'seasonsGold' | 'intercepts' | 'songs', n: number): Cond =>
  (c) => cap((c.stats[k] as number | undefined) ?? 0, n)
const wild = (n: number): Cond => (c) => cap(c.wild ?? 0, n)
const sum = (o: Record<string, number | undefined> | undefined) => Object.values(o ?? {}).reduce<number>((a, b) => a + (b ?? 0), 0)
const genesAll = (n: number): Cond => (c) => cap(sum(c.s.genes as Record<string, number>), n)
const TECH_GENES = ['warpfeld', 'phaser', 'schildharmonik', 'replikatormatrix', 'traktorfokus', 'transwarp']
const techGenes = (n: number): Cond => (c) => cap(TECH_GENES.reduce((a, k) => a + ((c.s.genes as Record<string, number>)[k] ?? 0), 0), n)
const relics = (n: number): Cond => (c) => cap(RELIC_KEYS.filter((k) => (c.s.relics ?? []).includes(k)).length, n)
const relicsAt = (lv: number, n: number): Cond => (c) => cap(RELIC_KEYS.filter((k) => relicLevel(c.s.relics, k) >= lv).length, n)
const colonyLv = (lv: number): Cond => (c) => cap(Math.max(0, ...(c.s.colonies ?? []).map((x) => x.level)), lv)
const outposts = (n: number): Cond => (c) => cap((c.s.outposts ?? []).length, n)
const outpostLv = (n: number): Cond => (c) => cap((c.s.outposts ?? []).reduce((a, o) => a + o.level, 0), n)
const rep = (f: FactionKey, lv: number): Cond => (c) => cap(repLevel(c.s.rep?.[f]), lv)
const equip = (n: number): Cond => (c) => cap(sum(c.s.equipment), n)
const ship = (k: ShipKey, n: number): Cond => (c) => cap(c.s.ships[k] ?? 0, n)
const goods = (k: 'splitter' | 'perlen', n: number): Cond => (c) => cap(c.s.goods?.[k] ?? 0, n)
const defense = (k: 'stachel' | 'nessel', n: number): Cond => (c) => cap(c.s.defense[k] ?? 0, n)
/** In einer Herde zählt der Herdenwert, als Einzelgänger ein gleichwertiges Ersatzziel. */
const herdOr = (a: Cond, b: Cond): Cond => (c) => (c.inHerd ? a(c) : b(c))
/** Kolonien: n besitzen, oder (wenn das Kolossherz weniger Plätze trägt) alle Plätze besetzen und zusammen `altLevels` Stufen erreichen. */
const colonyGoal = (n: number, altLevels: number): Cond => (c) => {
  const list = c.s.colonies ?? [], have = list.length
  if (have >= n) return [n, n]
  const slots = colonySlots(c.s.buildings.nervenzentrum)
  if (slots >= 1 && slots < n && have >= slots && list.reduce((a, x) => a + x.level, 0) >= altLevels) return [n, n]
  return [have, n]
}
/** Angriffe abfangen geht nur bei Angriffen auf dich oder deine Herde. Ersatzziel für alle: insgesamt `alt` abgewehrte Piratenüberfälle. */
const interceptOr = (n: number, alt: number): Cond => (c) => {
  const a = c.stats.intercepts ?? 0, b = c.stats.piratesRepelled ?? 0
  return a / n >= b / alt ? cap(a, n) : cap(b, alt)
}

// ───── Wegweiser (Zielknopf im Tracker) ─────
interface Nav { target?: string; hint?: string }
const BAU = (name: string): Nav => ({ target: '[data-tab=bau]', hint: `Tab 🏗 Bauen → ${name}` })
const MAP: Nav = { target: '.wrap > canvas', hint: 'Auf der Karte das Ziel antippen' }
const NAV = {
  werft: { target: '[data-tab=werft]', hint: 'Tab 🚀 Werft' } as Nav,
  ausruestung: { target: '[data-tab=werft]', hint: 'Tab 🚀 Werft → Ausrüstung' } as Nav,
  genom: { target: '[data-tab=genom]', hint: 'Tab 🧬 Genom' } as Nav,
  gesang: { target: '[data-tab=genom]', hint: 'Tab 🧬 Genom → Kolossgesang' } as Nav,
  flotten: { target: '[data-tab=flotten]', hint: 'Tab ✈ Flotten → Expedition' } as Nav,
  handel: { target: '[data-tab=handel]', hint: 'Tab ⚖ Handel' } as Nav,
  herde: { target: '[data-tab=herde]', hint: 'Tab 🐋 Herde' } as Nav,
  turm: { target: '.tb.towerbtn', hint: 'Menü → Leerenturm' } as Nav,
  tor: { target: '.tb.gate', hint: 'Oben „Vorrh-12“ öffnen' } as Nav,
  spaehen: { target: '.wrap > canvas', hint: 'Koloss anklicken → 🛰 Spionieren' } as Nav,
  uralte: { target: '.wrap > canvas', hint: 'Uralte auf der Karte antippen' } as Nav,
  wal: { target: '.wrap > canvas', hint: 'Karte → Jagd-Knopf, nächstes Ziel folgen' } as Nav,
  pvp: { target: '.wrap > canvas', hint: 'Andere Kommandanten auf der Karte antippen' } as Nav,
  tauchen: { hint: 'Menü → Tauchgänge' } as Nav,
}

// ───── Belohnungen ─────
const round = (x: number, step: number) => Math.round(x / step) * step
const scale = (no: number) => Math.pow(1.065, no - 8)
const missionReward = (no: number): Quest['reward'] => {
  const s = scale(no)
  return { erz: round(60000 * s, 1000), kristall: round(45000 * s, 1000), plasma: round(22000 * s, 1000), chronit: 25 + (no - 8) }
}
const finaleReward = (no: number): Quest['reward'] => {
  const s = scale(no) * 3
  return { erz: round(60000 * s, 1000), kristall: round(45000 * s, 1000), plasma: round(22000 * s, 1000), chronit: 100 + 6 * (no - 8), ...(no % 5 === 0 ? { ships: { lanze: 10 * (no / 5) } } : {}) }
}

// ───── Missionen bauen ─────
interface Mi { title: string; desc: string; lore: string; cond: Cond; nav?: Nav }
const mi = (title: string, desc: string, lore: string, cond: Cond, nav?: Nav): Mi => ({ title, desc, lore, cond, nav })
interface NewChapter extends Omit<ChapterDef, 'ids'> { missions: Mi[] }
const idOf = (no: number, i: number) => `c${String(no).padStart(2, '0')}_${i + 1}`
const chapterLabel = (no: number, title: string) => 'Kapitel ' + no + ' · ' + title

const NEW: NewChapter[] = [
  { no: 8, title: 'Nachhall', days: 5,
    intro: 'Der Riss ist still. Doch der Gesang deines Kolosses klingt tiefer als früher, als höre ihm jemand zu. Älteste Maren Tauk ruft dich in den Kreis der Herden.',
    epilogue: 'Drei Töne, dann Stille, dann wieder drei. Tamsin schreibt sie auf und wird blass. Es ist kein Wal. Es ist ein Rufzeichen, und es kommt von jenseits von Vorrh-12.',
    missions: [
      mi('Der Kreis ruft', 'Baue das Kolossherz auf Stufe 10 aus.', 'Maren Tauk: „Wer den Riss gesehen hat, gehört in den Rat. Aber im Rat zählt Gewicht, Kind. Wachse.“', bu('nervenzentrum', 10), BAU('Kolossherz')),
      mi('Ein tieferer Ton', 'Stimme insgesamt 5 Kolossgesänge an.', 'Seit dem Riss klingt dein Gesang anders. Maren will wissen, ob jemand zurücksingt.', st('songs', 5), NAV.gesang),
      mi('Neuer Hafen', 'Baue den Schwarmhangar auf Stufe 3 aus.', 'Brak Dunn: „Mehr Rumpf, mehr Platz. Mehr Platz, mehr Ärger. Ich liebe es.“', bu('hangar', 3), BAU('Schwarmhangar')),
      mi('Weiße Flecken', 'Schließe insgesamt 60 Expeditionen ab.', 'Tamsin Oru hat die Sternkarte ausgebreitet und tippt auf die leeren Ränder: „Hier singt etwas. Ich will wissen, was.“', st('expeditions', 60), NAV.flotten),
      mi('Das Echo antwortet', 'Besiege einen Wal der Stufe 18.', 'Die großen Wale ziehen unruhig. Wer ihre Bahn kreuzt, hört, was sie hören.', wild(18), NAV.wal),
    ] },
  { no: 9, title: 'Das Rufzeichen', days: 5,
    intro: 'Die Töne wiederholen sich alle elf Stunden. Im Logbuch des Wracks gibt es einen Eintrag dafür, den bisher niemand lesen konnte.',
    epilogue: 'Im Wrack erwacht ein Kristall. Eine müde Frauenstimme sagt: „Hier spricht Kommandantin Iria Calvane. Wenn Sie das hören, hat die Zweite Flotte unser Signal gefunden und verstärkt. Sie kommen, um zu ernten.“',
    missions: [
      mi('Alte Formeln', 'Erforsche insgesamt 20 Stufen Sternenfahrer-Technik.', 'Das Logbuch ist verschlüsselt. Dein Genlabor muss erst die Schlüssel wachsen lassen.', techGenes(20), NAV.genom),
      mi('Spuren im Schleier', 'Führe insgesamt 100 Spionageflüge durch.', 'Kira Vell: „Ich fliege hin, ich gucke, ich fliege weg. Einfach.“ Sie meint es nie einfach.', st('scouts', 100), NAV.spaehen),
      mi('Das Gedächtnis hört mit', 'Bezwinge Etage 80 im Leerenturm.', 'Die Echos im Turm wiederholen die drei Töne. Je höher du steigst, desto klarer werden sie.', st('towerFloor', 80), NAV.turm),
      mi('Panzer für den Weg', 'Bringe die Flottenausrüstung auf insgesamt 12 Modulstufen.', 'Saia Lume: „Wer durchs Tor will, nimmt Panzer mit. Ich nehme zwei Lagen.“', equip(12), NAV.ausruestung),
      mi('Wer schweigt, wird gehört', 'Greife die Uralten insgesamt 60-mal an.', 'Die Uralten kennen das Rufzeichen. Wer sie oft genug verwundet, versteht ihr Schweigen.', st('bossHits', 60), NAV.uralte),
    ] },
  { no: 10, title: 'Das Gesetz der Nomaden', days: 6, honor: 'Freund von Helion',
    intro: 'Du brauchst Wissen über die Zweite Flotte, und Wissen hat nur an einem Ort einen Preis: Basar Helion. Marktmeister Orlo Dren empfängt dich mit beiden Händen.',
    epilogue: 'Das Dossier ist dünn und kalt. Es nennt Orte, Zeiten und Namen: Die Zweite Flotte schickt seit Jahren Späher durch Vorrh. Ein Name auf der Liste der Zuträger ist durchgestrichen. Du erkennst die Handschrift nicht. Noch nicht.',
    missions: [
      mi('Ein guter Kurs', 'Handle insgesamt 80-mal mit den Nomaden.', 'Orlo Dren: „Ich tausche alles. Nur Zeit nicht, die verkauft mir keiner.“', st('trades', 80), NAV.handel),
      mi('Zwei Posten', 'Betreibe zwei Außenposten in den Gürteln.', 'Orlo hört gern, wo du Posten hast. Er fragt eine Spur zu oft danach.', outposts(2), { target: '.wrap > canvas', hint: 'Außenposten an einem Gürtel bauen' }),
      mi('Der Schatz der Herde', 'In einer Herde: Spende insgesamt 200.000 Rohstoffe an den Herdenschatz. Als Einzelgänger: Handle 150-mal mit den Nomaden.', 'Maren Tauk: „Wer bei Fremden kauft, zahlt auch zu Hause. So hält man eine Herde.“', herdOr(st('donated', 200000), st('trades', 150)), NAV.herde),
      mi('Freund von Helion', 'Erreiche beim Ruf der Nomaden die Stufe „Geschätzt“.', 'Die Nomaden merken sich, wer fair tauscht. Orlo merkt sich mehr.', rep('nomaden', 2), NAV.handel),
      mi('Das Dossier', 'Besitze 3 gezähmte Kolonien. Reichen die Plätze nicht: Besetze alle freien Plätze und bringe die Kolonien zusammen auf Stufe 9.', 'Orlo Dren: „Wer drei Kolosse an der Leine hält, dem zeige ich die Akte. Für alle anderen gibt es sie nicht.“', colonyGoal(3, 9), BAU('Kolonien')),
    ] },
  { no: 11, title: 'Piratenzoll', days: 6,
    intro: 'Auf allen Bändern läuft ein plumper, lauter Funkspruch: Kapitänin Rhosa Zahn lädt dich zum Gespräch. Ihr Mutterschiff hängt am Rand deiner Bahn wie ein Messer am Gürtel.',
    epilogue: 'Zahn lehnt an der Reling und sieht dich lange an. „Die Zweite Flotte war in meinem Revier. Sie nahmen nichts. Sie zählten nur. Wer zählt, plant zu ernten.“ Dann grinst sie. „Du schuldest mir einen Gefallen. Ich dir auch.“',
    missions: [
      mi('Vierzig Mal', 'Wehre insgesamt 40 Piratenüberfälle ab.', 'Zahn: „Vierzig Mal. Meine Leute reden schon von dir. Nicht nett.“', st('piratesRepelled', 40), NAV.flotten),
      mi('Fangen spielen', 'Fange 5 Angriffe unterwegs ab. Oder: Wehre insgesamt 50 Piratenüberfälle ab.', 'Kira Vell: „Abfangen ist wie Fangen spielen, nur mit Rumpf.“', interceptOr(5, 50), NAV.flotten),
      mi('Sturmzone', 'Besiege einen Wal der Stufe 22.', 'Jenseits des Tores werden die Wale schneller und die Funkstille länger.', wild(22), NAV.wal),
      mi('Das Mutterschiff', 'Besiege insgesamt 10 Wellen des Piraten-Mutterschiffs.', 'Zahn: „Wenn du mit mir reden willst, schlag erst meine Flotte. Ich rede nur mit Siegern.“', st('swarmWins', 10), NAV.flotten),
      mi('Zahns Probe', 'Besiege insgesamt 5 andere Kommandanten.', 'Zahn will wissen, ob du auch gegen Menschen deine Ruhe behältst.', st('pvpWon', 5), NAV.pvp),
    ] },
  { no: 12, title: 'Der Preis des Lichts', days: 7,
    intro: 'Orlo und Maren wollen dasselbe von dir: das Dossier. Orlo will es verkaufen, Maren will es der Herde zeigen. Beide halten es für ihr Eigentum.',
    epilogue: 'Das Dossier ist fort, und mit ihm eine Frage, die du noch nicht gestellt hast: Wer zahlt Orlo Dren so gut, dass er lächelt, während er wartet?',
    choice: {
      question: 'Wem gibst du das Dossier?',
      options: [
        { key: 'a', label: 'Der Herde', text: 'Maren liest es laut vor dem Kreis. Die Herden rüsten sich. Orlo erfährt es noch am selben Abend.', bonus: { chronit: 25 } },
        { key: 'b', label: 'Orlo Dren', text: 'Orlo verspricht, es sicher zu verwahren, und bietet dir die Hälfte jedes Fundes. Er lächelt, als er es nimmt.', bonus: { erz: 50000, kristall: 40000, plasma: 20000 } },
      ],
    },
    missions: [
      mi('Das Erbe der Fahrer', 'Erreiche beim Ruf der Sternenfahrer die Stufe „Geschätzt“.', 'Iria Calvanes Logbuch öffnet sich schneller, wenn du ihre Technik ehrst.', rep('sternenfahrer', 2), BAU('Warpkern')),
      mi('Der Chor wächst', 'Stimme insgesamt 20 Kolossgesänge an.', 'Maren: „Ein Lied, das viele singen, kann niemand stehlen.“', st('songs', 20), NAV.gesang),
      mi('Strophen der Woche', 'Sammle beim Wochenwal insgesamt 4.000 Punkte.', 'Jede Woche kehrt der Wal mit einer Strophe zurück. Tamsin sammelt sie wie andere Münzen.', st('weeklyPoints', 4000), { hint: 'Wochenwal-Knopf oben in der Leiste' }),
      mi('Gewicht im Rat', 'Baue das Kolossherz auf Stufe 11 aus.', 'Der Rat hört nur auf den, der schwer genug ist, den Boden zu spüren.', bu('nervenzentrum', 11), BAU('Kolossherz')),
      mi('Ein Ohr im Subraum', 'Baue das Subraum-Relais auf Stufe 6 aus.', 'Orlos Funk läuft über den Subraum. Wer lauschen will, braucht ein besseres Relais als er.', bu('subraum', 6), BAU('Subraum-Relais')),
    ] },
  { no: 13, title: 'Verrat in Helion', days: 7,
    intro: 'Die Herde wird nachts angegriffen. Die Angreifer kennen Bahnen, Wachwechsel und Ruhezeiten. Nur drei Orte im System kennen sie alle. Einer davon ist Helion.',
    epilogue: 'Die Handschrift im Dossier ist Orlos. Er hat die Bahnen der Herde an einen Späher der Zweiten Flotte verkauft, und er hat es jahrelang getan. Als du in Helion ankommst, sind seine Stände leer und das Pult kalt.',
    echoes: [
      { from: 12, key: 'a', text: 'Du hast Orlo misstraut. Er hat es dir nicht verziehen.' },
      { from: 12, key: 'b', text: 'Du hast Orlo vertraut. Das macht es schlimmer.' },
    ],
    missions: [
      mi('Dornen im Rücken', 'Besitze 100 Stacheltürme.', 'Saia Lume: „Wenn sie kommen wollen, sollen sie sich dabei wehtun.“', defense('stachel', 100), NAV.werft),
      mi('Schulter an Schulter', 'In einer Herde: Schicke 10-mal Verstärkung zu Verbündeten. Als Einzelgänger: Fange 10 Angriffe unterwegs ab oder wehre insgesamt 65 Piratenüberfälle ab.', 'Wer nachts angegriffen wird, braucht jemanden, der wach ist.', herdOr(st('defends', 10), interceptOr(10, 65)), NAV.herde),
      mi('Wer zahlt ihn?', 'Führe insgesamt 200 Spionageflüge durch.', 'Kira Vell: „Ich will nicht wissen, wer ihn bezahlt. Ich will wissen, wohin das Geld fließt.“', st('scouts', 200), NAV.spaehen),
      mi('Söldner', 'Besiege insgesamt 10 andere Kommandanten.', 'Die Angreifer flogen unter fremden Farben. Orlo hat Söldner angeheuert.', st('pvpWon', 10), NAV.pvp),
      mi('Der leere Stand', 'Gewinne insgesamt 400 Raubzüge.', 'Brak Dunn: „Die Welt dreht sich weiter. Wir auch. Jagen wir, was wir brauchen.“', st('raidsWon', 400), NAV.wal),
    ] },
  { no: 14, title: 'Aschenwind', days: 7,
    intro: 'Helion brennt nicht, es raucht nur. Orlos Stände stehen leer. Die Nomaden schweigen, und ihr Schweigen ist lauter als Geschrei.',
    epilogue: 'Die Nomaden von Quill und Ekkor schließen Basar Helion aus ihrem Bund und wählen dich zur Schiedsrichterin ihrer Streitfälle. Zahn kommt unaufgefordert vorbei: „Orlo fliegt jetzt unter einer Flagge, die ich kenne. Sie hat ein Netz im Wappen.“',
    missions: [
      mi('Mauern', 'Baue das Deflektorgitter auf Stufe 6 aus.', 'Brak Dunn: „Er wusste, wo unser Lager liegt. Also bauen wir Mauern.“', bu('deflektor', 6), BAU('Deflektorgitter')),
      mi('Fester Stand', 'Bringe deine Außenposten auf zusammen 15 Stufen.', 'Wo Orlo Händler war, sollen jetzt deine Posten stehen.', outpostLv(15), { target: '.wrap > canvas', hint: 'Außenposten an einem Gürtel ausbauen' }),
      mi('Neue Wege', 'Schließe insgesamt 150 Expeditionen ab.', 'Tamsin zeichnet Routen, die kein Nomade kennt, und streicht jede, die über Helion führt.', st('expeditions', 150), NAV.flotten),
      mi('Gewachsene Beute', 'Bringe eine Kolonie auf Stufe 8.', 'Eine Kolonie, die wächst, ist ein Dorf. Und Dörfer vergisst man nicht so leicht.', colonyLv(8), BAU('Kolonien')),
      mi('Neue Verträge', 'Erreiche beim Ruf der Nomaden die Stufe „Verbündet“.', 'Die Nomaden handeln wieder mit dir. Nicht aus Freundschaft, aus Berechnung. Das hält länger.', rep('nomaden', 3), NAV.handel),
    ] },
  { no: 15, title: 'Zwei Lieder', days: 8, honor: 'Brückenbauer',
    intro: 'Zwei Stimmen in einem Kopf. Iria Calvanes Kristall bietet dir Pläne für ein Schiff, das die Zweite Flotte aufhält. Maren bietet dir das Lied, das die Herden zusammenhält. Beides zugleich geht nicht, sagen beide.',
    epilogue: 'Zwei Wege, ein Ziel. Du hast gewählt, und das System hat es gehört.',
    choice: {
      question: 'Worauf setzt du gegen die Zweite Flotte?',
      options: [
        { key: 'a', label: 'Auf die Technik', text: 'Iria schickt dir Pläne für Sternenfahrer-Schilde. Maren schweigt eine Weile, dann nickt sie: „Wenn es hilft.“', bonus: { plasma: 120000, chronit: 20 } },
        { key: 'b', label: 'Auf das Lied', text: 'Die Herden singen zusammen, zum ersten Mal seit dem Riss. Iria bleibt still, aber der Kristall glimmt weiter.', bonus: { chronit: 40 } },
      ],
    },
    missions: [
      mi('Der Kern', 'Baue den Warpkern auf Stufe 9 aus.', 'Iria Calvane: „Mein Schiff flog mit einem Kern, der mehr war als Metall. Baue ihn, aber hör ihm zu.“', bu('warpkern', 9), BAU('Warpkern')),
      mi('Der Chor', 'Stimme insgesamt 40 Kolossgesänge an.', 'Marens Lied braucht viele Münder. Deines ist einer davon.', st('songs', 40), NAV.gesang),
      mi('Fragmente der Ahnen', 'Besitze 2 vollständige Relikte.', 'Beide Wege führen über die Relikte. Die Ahnen haben für beide Gesten etwas hinterlassen.', relics(2), { hint: 'Fragmente bei Raubzügen, Expeditionen und im Minispiel sammeln' }),
      mi('Gerüstet für zwei Wege', 'Bringe die Flottenausrüstung auf insgesamt 20 Modulstufen.', 'Saia Lume: „Ob Lied oder Kern: Schilde schaden nie.“', equip(20), NAV.ausruestung),
      mi('Der Ruf des Turms', 'Bezwinge Etage 100 im Leerenturm.', 'Auf Etage 100 hört der Turm auf zu fragen und beginnt zu antworten.', st('towerFloor', 100), NAV.turm),
    ] },
  { no: 16, title: 'Ysmere', days: 8,
    intro: 'Hinter Vorrh wartet zuerst das Eis: Ysmere, der blaue Riese, und der Kristallsturz Ilth, ein Gürtel aus fallendem Glas. Tamsin hat dort die dritte Note des Rufzeichens verortet.',
    epilogue: 'Die Gletscher von Ysmere sind Verse. Wer sie antaut, hört, was die Uralten einst den Sternenfahrern sagten: „Geht. Nehmt nichts mit.“ Die Sternenfahrer nahmen trotzdem etwas.',
    missions: [
      mi('Mehr Gewicht', 'Baue das Kolossherz auf Stufe 12 aus.', 'Ysmeres Schwerkraft zieht an allem, was zu leicht ist.', bu('nervenzentrum', 12), BAU('Kolossherz')),
      mi('Drei Fäden', 'Betreibe drei Außenposten in den Gürteln.', 'Ein Posten am Kristallsturz Ilth bringt Kristall in Mengen. Wenn man ihn hält.', outposts(3), { target: '.wrap > canvas', hint: 'Außenposten an einem Gürtel bauen' }),
      mi('Perlen im Eis', 'Besitze 10 Leerenperlen.', 'Zahn behauptet, Perlen seien nichts als Kinderkram. Sie sammelt trotzdem drei Beutel davon.', goods('perlen', 10), { hint: 'Piratenwracks plündern, Expeditionen' }),
      mi('Der Abstieg', 'Erreiche im Riss die Tiefe 16.', 'Der Riss und Ysmere singen in derselben Tonart. Saia hält das für keinen Zufall.', st('diveBest', 16), NAV.tauchen),
      mi('Gläserne Wale', 'Besiege einen Wal der Stufe 26.', 'Am Eisrand ziehen Wale, deren Haut wie Glas klingt. Sie jagen nicht, sie verteidigen.', wild(26), NAV.wal),
    ] },
  { no: 17, title: 'Kaldrun', days: 9,
    intro: 'Weit draußen glüht Kaldrun, die Schmiedewelt. Im Plasmawirbel Orrun baut Zahns Flotte, und was sie baut, ist größer als alles, was sie bisher fuhr.',
    epilogue: 'Zahn zeigt dir die Schmiede und eine Zeichnung: „Die Zweite Flotte baut an einem Netz. Es heißt Sichel. Ich habe die Pläne. Frag nicht, woher.“ Du fragst nicht.',
    missions: [
      mi('Der lange Aufstieg', 'Bezwinge Etage 110 im Leerenturm.', 'Der Turm wird heißer, je höher du kommst. Kaldrun scheint durch die Fenster.', st('towerFloor', 110), NAV.turm),
      mi('Brecher', 'Besitze 3 Leviathan-Brecher.', 'Zahn: „Ein Brecher ist ein Argument. Drei sind ein Gespräch.“', ship('leviathan', 3), NAV.werft),
      mi('Netzwächter', 'Fange 15 Angriffe unterwegs ab. Oder: Wehre insgesamt 80 Piratenüberfälle ab.', 'Kira Vell: „Das Netz hängt noch nicht, aber seine Fäden sind schon da.“', interceptOr(15, 80), NAV.flotten),
      mi('Schmiedeglut', 'Besiege einen Wal der Stufe 28.', 'Um Kaldrun ziehen Wale, die Erz im Maul tragen und Feuer in den Flossen.', wild(28), NAV.wal),
      mi('Schwarm im Orrun', 'Besiege insgesamt 25 Wellen des Piraten-Mutterschiffs.', 'Zahn will sehen, ob du ihren Bauch genauso gut kennst wie ihre Fäuste.', st('swarmWins', 25), NAV.flotten),
    ] },
  { no: 18, title: 'Die Ernte', days: 9,
    intro: 'Iria Calvanes Kristall hat gewartet. Jetzt, wo du Ysmere und Kaldrun gesehen hast, spielt er die letzte Datei ab: das Protokoll der Ernte.',
    epilogue: 'Die Zweite Flotte erntet kein Erz. Sie erntet Gesang. Jeder Uralte, der verstummt, macht ihre Schiffe schneller. Vhaal schläft, weil er schweigt, und er schweigt, weil er sonst gefunden wird.',
    missions: [
      mi('Tiefer als je zuvor', 'Erreiche im Riss die Tiefe 18.', 'Iria Calvane: „Fangen Sie unten an. Alles Wichtige liegt unten.“', st('diveBest', 18), NAV.tauchen),
      mi('Drei Relikte', 'Besitze 3 vollständige Relikte.', 'Die Relikte sind Teile des alten Liedes. Je mehr du hast, desto mehr verstehst du vom Protokoll.', relics(3), { hint: 'Fragmente bei Raubzügen, Expeditionen und im Minispiel sammeln' }),
      mi('Das Lied der Vielen', 'Stimme insgesamt 60 Kolossgesänge an.', 'Tamsin Oru: „Es ist wie Atmen. Es funktioniert nur, wenn man nicht nachdenkt.“', st('songs', 60), NAV.gesang),
      mi('Augen überall', 'Führe insgesamt 350 Spionageflüge durch.', 'Wer die Sichel finden will, muss sie sehen, bevor sie ihn sieht.', st('scouts', 350), NAV.spaehen),
      mi('Gegen die Stille', 'Greife die Uralten insgesamt 130-mal an.', 'Du wirst sie nicht schlagen, nur wecken. Vielleicht ist das schon alles.', st('bossHits', 130), NAV.uralte),
    ] },
  { no: 19, title: 'Hael Verrans Schweigen', days: 10,
    intro: 'Hael Verran, der älteste der Ältesten, hat dir das Fliegen beigebracht. Seit der Ernte fragt er nichts mehr. Er weicht Marens Blick aus und geht nachts allein zu den Frachtbuchten.',
    epilogue: 'Verran gesteht nichts. Er stellt einen Antrag: „Beruft den Rat ein. Dann sollen sie entscheiden.“ Seine Hände zittern nicht. Das ist das Beunruhigendste.',
    missions: [
      mi('Fester Grund', 'Bringe deine Außenposten auf zusammen 25 Stufen.', 'Verran lehrte dich: Wer Boden hat, kann dem Sturm trotzen.', outpostLv(25), { target: '.wrap > canvas', hint: 'Außenposten an einem Gürtel ausbauen' }),
      mi('Das Genom spricht', 'Erforsche insgesamt 200 Genstufen.', 'In deinen Genen steht, was Verran dir sagen wollte, und nicht konnte.', genesAll(200), NAV.genom),
      mi('Dichter Klang', 'Bringe 2 Relikte auf Stufe 3.', 'Relikte, die du nährst, singen lauter. Verran verstummt bei ihrem Klang.', relicsAt(3, 2), { hint: 'Relikte aufwerten (Menü → Relikte)' }),
      mi('Die Frachter der Nacht', 'Fange 20 Angriffe unterwegs ab. Oder: Wehre insgesamt 95 Piratenüberfälle ab.', 'Brak Dunn: „Seine Frachter fliegen nachts. Wer sie fangen will, muss abfangen.“', interceptOr(20, 95), NAV.flotten),
      mi('Der Rest des Schweigens', 'Besiege insgesamt 20 andere Kommandanten.', 'Nicht alle, die Verran deckt, tragen Wal-Flaggen. Ein paar tragen fremde.', st('pvpWon', 20), NAV.pvp),
    ] },
  { no: 20, title: 'Das Gericht der Herden', days: 10, honor: 'Richter der Herden',
    intro: 'Die Herden tagen. Verran steht in der Mitte des Kreises. Maren sieht dich an: „Du hast den Riss gesehen. Wenn jemand über ihn urteilen darf, dann du.“',
    epilogue: 'Verran hat den Riss damals nicht gefunden, er hat ihn mit Kor’thal verschlossen. Als Preis versprach er dem Sternfresser das Schweigen der Herden. Er hielt es zu gut. Das ist sein ganzes Verbrechen.',
    echoes: [{ from: 15, key: 'a', text: 'Irias Pläne liegen offen auf dem Tisch des Rates. Mehr als eine Stimme will sie nutzen.' }, { from: 15, key: 'b', text: 'Die Herden singen. Selbst die Skeptiker stimmen leise mit ein.' }],
    choice: {
      question: 'Wie urteilst du über Hael Verran?',
      options: [
        { key: 'a', label: 'Gnade', text: 'Verran bleibt Ältester, doch ohne Stimme. Er wird jeden Morgen den Frachtbuchten fernbleiben, die er verbarg.', bonus: { chronit: 40 } },
        { key: 'b', label: 'Wahrheit', text: 'Alles wird öffentlich: der Pakt, das Schweigen, der Preis. Die Herden sind wütend, aber sie sind es gemeinsam.', bonus: { erz: 150000, kristall: 110000, plasma: 55000 } },
      ],
    },
    missions: [
      mi('Gewicht der Wahrheit', 'Baue das Kolossherz auf Stufe 13 aus.', 'Im Kreis sprechen nur die, die schwer genug sind, nicht davongetragen zu werden.', bu('nervenzentrum', 13), BAU('Kolossherz')),
      mi('Gemeinsame Kasse', 'In einer Herde: Spende insgesamt 1.000.000 Rohstoffe an den Herdenschatz. Als Einzelgänger: Handle 250-mal mit den Nomaden.', 'Wer richtet, soll auch für die Herde zahlen. Gerechtigkeit ist teuer.', herdOr(st('donated', 1000000), st('trades', 250)), NAV.herde),
      mi('Vier Dörfer', 'Besitze 4 gezähmte Kolonien. Reichen die Plätze nicht: Besetze alle freien Plätze und bringe die Kolonien zusammen auf Stufe 20.', 'Vier Kolonien, vier Zeugen. Sie haben nichts gesehen, aber sie hören zu.', colonyGoal(4, 20), BAU('Kolonien')),
      mi('Der Wal der Zeugen', 'Besiege einen Wal der Stufe 30.', 'Maren Tauk: „Beweise sind gut. Beweise mit Panzer sind besser.“', wild(30), NAV.wal),
      mi('Urteil im Turm', 'Bezwinge Etage 120 im Leerenturm.', 'Der Turm vergisst keinen Namen. Auch nicht den von Hael Verran.', st('towerFloor', 120), NAV.turm),
    ] },
  { no: 21, title: 'Der Schlafende', days: 10,
    intro: 'Mit Verrans Geständnis kennt ihr den Ort: Vhaal, der älteste der Uralten, schläft am Grund des Systems. Wer ihn weckt, weckt zugleich die Ernte.',
    epilogue: 'Vhaal öffnet ein Auge, so groß wie ein Mond. „Ihr nennt uns Uralte. Wir sind nur die, die geblieben sind.“ Dann erklärt er, was Kor’thal in Wahrheit ist: kein Sternfresser, sondern ein Stöpsel im Riss.',
    missions: [
      mi('Tiefe 20', 'Erreiche im Riss die Tiefe 20.', 'Saia Lume: „Unter Tiefe zwanzig wird es leise. So leise, dass man seinen eigenen Puls hört.“', st('diveBest', 20), NAV.tauchen),
      mi('Zwei Monate Gold', 'Bringe in 2 Monaten alle Saisonziele auf Gold.', 'Die Gezeiten der Saison sind der Atem der Uralten. Vhaal atmet langsam.', st('seasonsGold', 2), { hint: 'Missionen → Saison' }),
      mi('Strophen ohne Ende', 'Sammle beim Wochenwal insgesamt 15.000 Punkte.', 'Der Wochenwal singt Vhaals Strophen, ohne zu wissen, wessen Lied er trägt.', st('weeklyPoints', 15000), { hint: 'Wochenwal-Knopf oben in der Leiste' }),
      mi('Tausend Siege', 'Gewinne insgesamt 1.000 Raubzüge.', 'Brak Dunn: „Tausend. Ich habe mitgezählt, weil niemand sonst es tut.“', st('raidsWon', 1000), NAV.wal),
      mi('Der älteste Wal', 'Besiege einen Wal der Stufe 32.', 'Hinter dem Schlafenden ziehen Wale, die so alt sind wie sein Traum.', wild(32), NAV.wal),
    ] },
  { no: 22, title: 'Kor’thals Hunger', days: 11,
    intro: 'Kor’thal, der Sternfresser, ist kein Räuber. Sein Hunger hält den Riss geschlossen, und der Riss hungert zurück. Beide fressen aneinander, seit Jahrhunderten.',
    epilogue: 'Kor’thal spricht nicht mit Worten. Er singt dir einen Takt vor, den du kennst: den Takt deines eigenen Herzens. „Ich bin ein Stöpsel“, sagt Vhaal später. „Aber auch Stöpsel werden müde.“',
    missions: [
      mi('Schwere Last', 'Bezwinge Etage 125 im Leerenturm.', 'Der Turm trägt die Last der Erinnerung. Kor’thal trägt noch mehr.', st('towerFloor', 125), NAV.turm),
      mi('Neue Stufen', 'Erforsche insgesamt 250 Genstufen.', 'Dein Genom muss lernen, einen Hunger zu ertragen, der nicht deiner ist.', genesAll(250), NAV.genom),
      mi('Echo im Riss', 'In einer Herde: Kämpfe 25-mal als Echo im Tauchgang eines Herdenmitglieds mit. Als Einzelgänger: Gewinne 40 Tauchgänge.', 'Wer den Riss gemeinsam betritt, kommt gemeinsam wieder heraus.', herdOr(st('diveAssists', 25), st('divesWon', 40)), NAV.tauchen),
      mi('Vier Stimmen', 'Besitze 4 vollständige Relikte.', 'Vier Teile des Liedes. Das fünfte hat Kor’thal gegessen.', relics(4), { hint: 'Fragmente bei Raubzügen, Expeditionen und im Minispiel sammeln' }),
      mi('Der Sternfresser', 'Greife die Uralten insgesamt 150-mal an.', 'Wer den Hunger sehen will, muss ihn berühren. Kor’thal lässt es zu, einmal.', st('bossHits', 150), NAV.uralte),
    ] },
  { no: 23, title: 'Nachtsaum', days: 12,
    intro: 'Dreihundert Lichter am Rand des Systems. Die Zweite Flotte hat Nachtsaum erreicht und wartet. Die Herden rufen zur Sammlung.',
    epilogue: 'Admiral Teodor Karn sendet eine Nachricht, höflich und gleichgültig: „Wir ernten, was verstummt. Wehrt euch nicht, es dauert nur eine Generation.“ Maren Tauk schickt die Antwort, ohne zu fragen: eine Salve.',
    missions: [
      mi('Aufmarsch', 'Besiege insgesamt 35 andere Kommandanten.', 'Wer nach Nachtsaum fliegt, muss wissen, wie ein Kommandant kämpft. Übe.', st('pvpWon', 35), NAV.pvp),
      mi('Rüstung', 'Bringe die Flottenausrüstung auf insgesamt 30 Modulstufen.', 'Saia Lume: „Lagen. Mehr Lagen. Und eine Lage Dornen darüber.“', equip(30), NAV.ausruestung),
      mi('Sechs Brecher', 'Besitze 6 Leviathan-Brecher.', 'Zahn: „Sechs Brecher machen aus einem Gespräch eine Debatte.“', ship('leviathan', 6), NAV.werft),
      mi('Abfangjäger', 'Fange 30 Angriffe unterwegs ab. Oder: Wehre insgesamt 120 Piratenüberfälle ab.', 'Die Späher der Flotte fliegen unter Tarnung. Kira Vell mag Tarnung. Sie mag Wegfliegen mehr.', interceptOr(30, 120), NAV.flotten),
      mi('Der Turm der 135', 'Bezwinge Etage 135 im Leerenturm.', 'Das Echo im Turm zählt Schiffe. Es zählt zu viele.', st('towerFloor', 135), NAV.turm),
    ] },
  { no: 24, title: 'Die Eisenzeit der Herden', days: 12,
    intro: 'Die Herden bauen. Jeder Koloss bekommt Panzer, jede Werft Nachtschichten. Kein Fest, kein Gesang: Es ist Eisenzeit.',
    epilogue: 'Am Ende ist die Herde ein Schiff. Maren Tauk steht auf dem Rücken deines Kolosses und sieht die Lichter am Nachtsaum zählen: „Wir sind nicht bereit. Wir sind aber bei weitem besser, als sie denken.“',
    missions: [
      mi('Das Herz der Eisenzeit', 'Baue das Kolossherz auf Stufe 14 aus.', 'Ein Herz, das schwer genug ist, trägt auch eine ganze Herde.', bu('nervenzentrum', 14), BAU('Kolossherz')),
      mi('Der letzte Schild', 'Baue das Deflektorgitter auf Stufe 8 aus.', 'Maren Tauk: „Es gibt keinen besseren Schild. Er muss nur auch halten.“', bu('deflektor', 8), BAU('Deflektorgitter')),
      mi('Volle Kraft', 'Baue den Warpkern auf Stufe 12 aus.', 'Der Kern summt, als hätte er auf diesen Tag gewartet. Vielleicht hat er das.', bu('warpkern', 12), BAU('Warpkern')),
      mi('Schwarm der Schwärme', 'Baue den Schwarmhangar auf Stufe 8 aus.', 'Brak Dunn: „Für Leviathane braucht es Höhlen, nicht Hangars. Der Fels macht’s.“', bu('hangar', 8), BAU('Schwarmhangar')),
      mi('Der Preis der Eisenzeit', 'In einer Herde: Spende insgesamt 5.000.000 Rohstoffe an den Herdenschatz. Als Einzelgänger: Handle 400-mal mit den Nomaden.', 'Alles kostet. Am Ende zahlt die Herde. Gemeinsam ist es leichter.', herdOr(st('donated', 5000000), st('trades', 400)), NAV.herde),
    ] },
  { no: 25, title: 'Der Schwur der Piraten', days: 12, honor: 'Schwurbruder von Nachtsaum',
    intro: 'Zahn verlässt ihr Revier und fliegt zu dir. Ihre Mannschaft zählt zweihundert Mund, keiner davon ist höflich. Sie will mit dir schwören, nicht für dich.',
    epilogue: 'Zahn legt die Hand auf deinen Panzer. „Ich schwöre nicht oft. Wenn ich es tue, bleibt der Schwur.“ Hinter ihr heben zweihundert Piraten die Fäuste. Es klingt wie ein Gewitter.',
    missions: [
      mi('Wellen brechen', 'Besiege insgesamt 50 Wellen des Piraten-Mutterschiffs.', 'Zahn lässt dich ihre Flotte wieder und wieder schlagen, bis sie sicher ist, dass du nicht aufgibst.', st('swarmWins', 50), NAV.flotten),
      mi('Hundert Überfälle', 'Wehre insgesamt 100 Piratenüberfälle ab.', 'Zahn: „Hundert. Das hat noch keiner geschafft, und das ist meine Beleidigung gegen dich.“', st('piratesRepelled', 100), NAV.flotten),
      mi('Plasmawirbel', 'Besiege einen Wal der Stufe 36.', 'In Orruns Wirbel treiben Wale, die so schnell sind, dass sie ihre eigenen Schatten verlieren.', wild(36), NAV.wal),
      mi('Fünf Lieder', 'Besitze alle 5 Relikte.', 'Die fünf Relikte klingen zusammen wie ein Orchester ohne Dirigent. Maren hört nicht auf, sich zu wundern.', relics(5), { hint: 'Fragmente bei Raubzügen, Expeditionen und im Minispiel sammeln' }),
      mi('Ruf der Piraten', 'Bringe 3 Relikte auf Stufe 4.', 'Zahn will einen Schwur auf etwas, das Bestand hat. Relikte bestehen.', relicsAt(4, 3), { hint: 'Relikte aufwerten (Menü → Relikte)' }),
    ] },
  { no: 26, title: 'Die Wiege', days: 13,
    intro: 'Ganz unten im Riss, tiefer als alle Tauchgänge, liegt die Wiege: der Ort, an dem die Uralten geboren werden. Ysra bewacht sie. Du hast nun das Gewicht, sie zu betreten.',
    epilogue: 'In der Wiege ruhen keine Eier. Es ruhen Lieder, Hunderte, in Kristall gefroren. Ysra: „Jeder Koloss, der je gesungen hat, liegt hier. Auch deiner.“',
    missions: [
      mi('Die Wiege ruft', 'Erreiche im Riss die Tiefe 22.', 'Ysra: „Du hörst, was ich höre. Gut. Steig weiter.“', st('diveBest', 22), NAV.tauchen),
      mi('Festes Netz', 'Bringe deine Außenposten auf zusammen 30 Stufen.', 'Alle drei Posten voll ausgebaut: Das System trägt dich.', outpostLv(30), { target: '.wrap > canvas', hint: 'Außenposten an einem Gürtel ausbauen' }),
      mi('Dorf der Zwölf', 'Bringe eine Kolonie auf Stufe 12.', 'Eine Kolonie auf voller Stufe ist ein eigener kleiner Koloss, mit eigener Stimme.', colonyLv(12), BAU('Kolonien')),
      mi('Das volle Genom', 'Erforsche insgesamt 300 Genstufen.', 'Dein Genom ist beinahe vollständig. Was jetzt fehlt, ist nur das, was nicht erforscht werden kann.', genesAll(300), NAV.genom),
      mi('Wächter der Wiege', 'Greife die Uralten insgesamt 180-mal an.', 'Ysra prüft dich ein letztes Mal. Sie schlägt härter, als du dachtest.', st('bossHits', 180), NAV.uralte),
    ] },
  { no: 27, title: 'Der Pakt', days: 14,
    intro: 'In der Wiege wartet eine Entscheidung. Kor’thal ist müde. Du kannst ihn befreien und den Riss wieder öffnen, oder ihn halten lassen und ihn weitertragen lassen, was keiner tragen sollte.',
    epilogue: 'Der Pakt ist besiegelt. Die Wiege schweigt. Und in der Ferne, am Nachtsaum, bewegt sich die Zweite Flotte.',
    echoes: [{ from: 20, key: 'a', text: 'Verran kommt unaufgefordert und sagt nur: „Gnade ist ein Geschenk. Verschwende es nicht.“' }, { from: 20, key: 'b', text: 'Verran kommt nicht. Aber in den Herden liegt ein Schweigen, das aus Achtung besteht.' }],
    choice: {
      question: 'Was geschieht mit Kor’thal?',
      options: [
        { key: 'a', label: 'Befreien', text: 'Du löst den Pakt. Kor’thal atmet aus, zum ersten Mal seit Jahrhunderten. Der Riss öffnet sich, aber die Wiege singt.', bonus: { erz: 200000, kristall: 150000, plasma: 75000 } },
        { key: 'b', label: 'Halten', text: 'Du bittest Kor’thal zu bleiben. Er antwortet mit einem Ton, der Zustimmung sein könnte. Der Riss bleibt geschlossen. Vorerst.', bonus: { chronit: 60 } },
      ],
    },
    missions: [
      mi('Vier Monate Atem', 'Bringe in 4 Monaten alle Saisonziele auf Gold.', 'Kor’thal atmet im Takt der Gezeiten. Wer mit ihm verhandelt, atmet mit.', st('seasonsGold', 4), { hint: 'Missionen → Saison' }),
      mi('Der Turm der 150', 'Bezwinge Etage 150 im Leerenturm.', 'Der Turm stellt dir eine letzte Frage: Wer bist du, wenn niemand zusieht?', st('towerFloor', 150), NAV.turm),
      mi('Der lange Takt', 'Sammle beim Wochenwal insgesamt 30.000 Punkte.', 'Der Wochenwal singt jetzt die Strophe, die zu Kor’thals Takt gehört.', st('weeklyPoints', 30000), { hint: 'Wochenwal-Knopf oben in der Leiste' }),
      mi('Der Schwur der Herde', 'Greife die Uralten insgesamt 200-mal an.', 'Selbst im Pakt bleibt der Respekt: Wer verhandeln will, muss zeigen, dass er zuschlagen kann.', st('bossHits', 200), NAV.uralte),
      mi('Der Chor der Hundertfünfzig', 'Stimme insgesamt 150 Kolossgesänge an.', 'Der Pakt wird nicht gesprochen, er wird gesungen. Hundertfünfzig Mal.', st('songs', 150), NAV.gesang),
    ] },
  { no: 28, title: 'Die Ernteflotte', days: 16,
    intro: 'Die Zweite Flotte setzt sich in Bewegung. Admiral Karn will den Riss, und er will ihn vor dem Winter. Die Herden warten am Tor. Es gibt kein Zurück mehr.',
    epilogue: 'Das erste Netz reißt. Karns Flaggschiff dreht ab. Er ist nicht besiegt, nur überrascht. Das nächste Mal wird er nicht überrascht sein.',
    echoes: [{ from: 27, key: 'a', text: 'Kor’thal ist frei. Die Flotte spürt es und beschleunigt.' }, { from: 27, key: 'b', text: 'Kor’thal hält. Die Flotte spürt es und wird vorsichtig.' }],
    missions: [
      mi('Sechzehnhundert', 'Gewinne insgesamt 1.600 Raubzüge.', 'Brak Dunn: „Sechzehnhundert Siege. Nehmt es als Trost: Es ist nur der Anfang.“', st('raidsWon', 1600), NAV.wal),
      mi('Auf dem Eis', 'Besiege einen Wal der Stufe 38.', 'Hinter Kaldrun liegen Wale, die selbst die Piraten meiden. Du nicht.', wild(38), NAV.wal),
      mi('Ausgefranst', 'Fange 40 Angriffe unterwegs ab. Oder: Wehre insgesamt 150 Piratenüberfälle ab.', 'Kira Vell: „Jede abgefangene Sonde ist ein Loch im Netz.“', interceptOr(40, 150), NAV.flotten),
      mi('Siebzig Wellen', 'Besiege insgesamt 70 Wellen des Piraten-Mutterschiffs.', 'Zahns Mannschaft kämpft an deiner Seite. Du hast es dir verdient.', st('swarmWins', 70), NAV.flotten),
      mi('Die Sichel bricht', 'Greife die Uralten insgesamt 250-mal an.', 'Die Uralten kämpfen mit. Sie sind schwer zu steuern, aber noch schwerer zu schlagen.', st('bossHits', 250), NAV.uralte),
    ] },
  { no: 29, title: 'Das letzte Lied', days: 18,
    intro: 'Karn kommt wieder, diesmal mit allem. Die Herden brauchen ein Lied, das die Ernte bricht. Dazu müssen alle Relikte zusammenklingen und alle Strophen gesammelt sein.',
    epilogue: 'Das Lied ist gesungen. Die Zweite Flotte steht still, wie vor einer Wand aus Klang. Admiral Karn öffnet den Funk. Er sagt nichts. Er hört nur zu.',
    missions: [
      mi('Das Gewicht der Ahnen', 'Bringe 3 Relikte auf Stufe 5.', 'Auf Stufe fünf klingen die Relikte, als wären sie nie verstummt.', relicsAt(5, 3), { hint: 'Relikte aufwerten (Menü → Relikte)' }),
      mi('Die tiefste Strophe', 'Erreiche im Riss die Tiefe 25.', 'Tamsin Oru: „Die tiefste Strophe steht ganz unten. Wer sie singen will, muss sie erst hören.“', st('diveBest', 25), NAV.tauchen),
      mi('Sternenhunderte', 'Sammle beim Wochenwal insgesamt 50.000 Punkte.', 'Der Wochenwal singt den Refrain. Er braucht dich, um ihn zu beenden.', st('weeklyPoints', 50000), { hint: 'Wochenwal-Knopf oben in der Leiste' }),
      mi('Handel mit der Zeit', 'Handle insgesamt 500-mal mit den Nomaden.', 'Ein Lied wie dieses kostet. Die Nomaden haben es immer gewusst.', st('trades', 500), NAV.handel),
      mi('Der Wal am Rand', 'Besiege einen Wal der Stufe 40.', 'Ganz am Rand der Welt wartet ein Wal, der nur auf dich gewartet hat.', wild(40), NAV.wal),
    ] },
  { no: 30, title: 'Der neue Uralte', days: 0, honor: 'Uralter von Seraph-7',
    intro: 'Alles, was du in dreißig Kapiteln gelernt hast, läuft auf einen Ton zu. Ysra, Vhaal und Kor’thal treten zur Seite. Der Platz in der Mitte ist frei.',
    epilogue: 'Du singst. Der Ton hallt durch Seraph-7, durch den Riss, durch Vorrh und über Nachtsaum hinaus. Die Zweite Flotte dreht bei. Dein Koloss ist kein Erbe mehr. Er ist Uralter. Und irgendwo, weit hinter dem Rand, hört jemand den nächsten Ton.',
    echoes: [{ from: 27, key: 'a', text: 'Kor’thal ist frei und singt mit. Es ist der wärmste Bass, den du je gehört hast.' }, { from: 27, key: 'b', text: 'Kor’thal hält den Riss und singt mit. Es ist der treueste Bass, den du je gehört hast.' }],
    missions: [
      mi('Das letzte Gewicht', 'Baue das Kolossherz auf Stufe 15 aus.', 'Maren Tauk: „Ein Uralter muss tragen können. Auch sich selbst.“', bu('nervenzentrum', 15), BAU('Kolossherz')),
      mi('Der Turm der 160', 'Bezwinge Etage 160 im Leerenturm.', 'Der Turm lässt dich passieren. Nicht, weil du es verdienst. Weil er dich schon kennt.', st('towerFloor', 160), NAV.turm),
      mi('Der Grund aller Tiefen', 'Erreiche im Riss die Tiefe 26.', 'Ganz unten, hinter der Wiege, liegt der Anfang. Ysra hat ihn dir offengelassen.', st('diveBest', 26), NAV.tauchen),
      mi('Vollendetes Genom', 'Erforsche insgesamt 340 Genstufen.', 'Dein Genom trägt jetzt jede Note. Sie klingen zusammen.', genesAll(340), NAV.genom),
      mi('Die Rüstung der Uralten', 'Bringe die Flottenausrüstung auf insgesamt 40 Modulstufen.', 'Saia Lume: „Das ist alles. Mehr Panzer gibt es nicht. Ich habe nachgesehen.“', equip(40), NAV.ausruestung),
      mi('Der letzte Gesang', 'Greife die Uralten insgesamt 300-mal an.', 'Vhaal, Ysra und Kor’thal lassen sich ein letztes Mal herausfordern. Dann hören sie dir zu.', st('bossHits', 300), NAV.uralte),
    ] },
]

/** Alle neuen Story-Missionen (Kapitel 8–30) in Reihenfolge. */
export const NEW_STORY_QUESTS: Quest[] = NEW.flatMap((ch) => ch.missions.map((m, i): Quest => ({
  id: idOf(ch.no, i), chain: 'story', chapter: chapterLabel(ch.no, ch.title), title: m.title, desc: m.desc, lore: m.lore,
  ...(m.nav?.hint ? { hint: m.nav.hint } : {}), ...(m.nav?.target ? { target: m.nav.target } : {}),
  progress: m.cond,
  reward: i === ch.missions.length - 1 ? finaleReward(ch.no) : missionReward(ch.no),
})))

// ───── Kapitel 1–7 (bisherige Missionen) ─────
const LEGACY: ChapterDef[] = [
  { no: 1, title: 'Erwachen', days: 0,
    intro: 'Du schlüpfst als junger Koloss in einem System, das viel größer ist als dein Hunger. Die ersten Handgriffe lernst du von der Brut selbst.',
    epilogue: 'Dein Koloss steht. Die Brut atmet. Maren Tauk nickt dir zu: „Jetzt beginnt die eigentliche Reise.“',
    ids: ['e1', 'e2', 'e3', 'e4', 'e6', 'e5', 'e10', 'e7', 'e8', 'e9'] },
  { no: 2, title: 'Die Leere ruft', days: 2,
    intro: 'Seraph-7 ist größer, als deine Brut weiß. Aus der äußeren Leere dringen Signale. Älteste Maren Tauk schickt dich los: Augen auf, Ohren offen.',
    epilogue: 'Du hast die Brutmutter gespürt, ihre Wunde im Takt. Maren sagt nur: „Nun weißt du, wie groß die Welt ist. Und wie klein wir darin sind.“',
    ids: ['s1', 's2', 's3', 's4', 's5', 's6', 's7'] },
  { no: 3, title: 'Gleichklang', days: 3,
    intro: 'Wale ziehen allein oder in Herden. Maren Tauk fragt, wie du es halten willst. Der Gleichklang der Herde kostet Freiheit und schenkt Schutz.',
    epilogue: 'Dein Koloss ist ein Leviathan. Die Herden verneigen sich nicht, aber sie hören zu.',
    ids: ['s8', 's9', 's10', 's11', 's12'] },
  { no: 4, title: 'Das Wrack der Sternenfahrer', days: 3,
    intro: 'Im Kristallschleier treibt ein Schiff, das keiner gebaut hat. Brak Dunn nennt es einen Sack voller Probleme. Tamsin Oru nennt es eine Karte.',
    epilogue: 'Die Holokammer läuft. Die letzte Datei im Logbuch endet mit einem Satz, den Tamsin zweimal liest: „Kommt nicht nach Hause. Sie warten dort.“',
    ids: ['s13', 's14', 's15', 's16', 's17', 's18'] },
  { no: 5, title: 'Jenseits des Tores', days: 3,
    intro: 'Am Rand von Seraph-7 kreisen drei Lichtringe ins Nichts. Das Logbuch nennt das Ziel: Vorrh-12. Ein starker Warpkern kann das Tor öffnen.',
    epilogue: 'Dein erster Posten steht hinter dem Tor. Die Wale von Vorrh-12 sehen herüber, als wüssten sie, dass das System größer ist, als irgendwer sagt.',
    ids: ['s19', 's20', 's21'] },
  { no: 6, title: 'Der Riss', days: 4,
    intro: 'Deine Wale spüren etwas in der Leere: einen Riss, hinter dem die Tiefe wartet. Saia Lume sagt, er atme. Kira Vell sagt, er lache. Beide haben recht.',
    epilogue: 'Du bist zurückgekehrt aus dem Riss. Die Brut kennt dich nun anders: nicht mehr als Wal, sondern als Tauchführer.',
    ids: ['s22', 's23', 's24'] },
  { no: 7, title: 'Erbe der Uralten', days: 10,
    intro: 'Seit dem Riss träumt dein Koloss von einer Zeit vor den Sternen. Die Uralten haben ihn gehört. Vhaal, Ysra und Kor’thal sprechen von einem Erbe, und sie sprechen von dir.',
    epilogue: 'Ysra tritt zur Seite. „Das Erbe war nie das Geschenk“, sagt sie. „Es ist die Frage.“ Du schweigst. Dann hörst du das Rufzeichen zum ersten Mal.',
    ids: ['s26', 's27', 's28', 's29', 's30', 's31', 's25'], honor: 'Erbe von Seraph' },
]

const BASE: ChapterDef[] = [
  ...LEGACY,
  ...NEW.map(({ missions, ...ch }, i): ChapterDef => ({ ...ch, ids: missions.map((_, j) => idOf(NEW[i].no, j)) })),
]
/** Kapitel mit Rahmentexten (1–7) und den zusätzlichen Echos früherer Entscheidungen. */
export const CHAPTERS: ChapterDef[] = BASE.map((c) => {
  const fr = LEGACY_FRAME[c.no]
  const extra = EXTRA_ECHOES.filter((e) => e.chapter === c.no).map((e): ChapterEcho => ({ from: e.from, key: e.key, text: e.text }))
  return { ...c, ...(fr ? { introExtra: fr.intro, epilogueExtra: fr.epilogue } : {}), ...(extra.length ? { echoes: [...(c.echoes ?? []), ...extra] } : {}) }
})
export const CHAPTER_BY_NO = new Map(CHAPTERS.map((c) => [c.no, c]))
const NO_OF_ID = new Map<string, number>(CHAPTERS.flatMap((c) => c.ids.map((id) => [id, c.no] as [string, number])))
export const chapterNoOf = (id: string): number | null => NO_OF_ID.get(id) ?? null
export const chapterOfId = (id: string): ChapterDef | null => { const n = NO_OF_ID.get(id); return n ? CHAPTER_BY_NO.get(n) ?? null : null }
export const isFinaleId = (id: string): boolean => { const c = chapterOfId(id); return !!c && c.ids[c.ids.length - 1] === id }
export const finaleIdOf = (ch: ChapterDef) => ch.ids[ch.ids.length - 1]
/** Ab diesem Kapitel gilt die Zeitschranke ohne Ausnahme (frühere Kapitel hatten sie nicht, ihre Spieler bleiben unberührt). */
export const FIRST_GATED_CHAPTER = 8

/** Ehrentitel aus Kapitelfinalen: Der Titel ist verdient, sobald das Finale abgeholt ist. */
export const STORY_TITLES = CHAPTERS.filter((c) => c.honor).map((c) => ({ id: `story${c.no}`, name: c.honor!, chapter: c.no, finale: finaleIdOf(c) }))
export const STORY_TITLE_BY_ID = new Map(STORY_TITLES.map((t) => [t.id, t]))

/** Ab wann darf Kapitel `no` begonnen werden? 0 = jederzeit. */
export const chapterOpensAt = (no: number, storyStart: Record<string, number> | null | undefined): number => storyStart?.[no] ?? 0
/** Startzeit des Folgekapitels, wenn Kapitel `no` jetzt abgeschlossen wird. Ohne bekannte Startzeit (ältere Spielstände) gibt es keine Wartezeit. */
export function nextChapterStart(no: number, storyStart: Record<string, number> | null | undefined, now: number): number {
  const st = storyStart?.[no]
  const days = CHAPTER_BY_NO.get(no)?.days ?? 0
  return st ? Math.max(now, st + days * DAY_MS) : now
}
/** Text des Kapitelanfangs samt den Sätzen, die von früheren Entscheidungen abhängen. */
export function introWithEchoes(ch: ChapterDef, choices: Record<string, string> | null | undefined): string[] {
  return [ch.intro, ...(ch.introExtra ? [ch.introExtra] : []), ...(ch.echoes ?? []).filter((e) => choices?.[e.from] === e.key).map((e) => e.text)]
}
/** Text der gewählten Option eines Kapitels (oder null). */
export function chosenOption(ch: ChapterDef, choices: Record<string, string> | null | undefined): ChoiceOption | null {
  const k = choices?.[ch.no]
  return ch.choice?.options.find((o) => o.key === k) ?? null
}
