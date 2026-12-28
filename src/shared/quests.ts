// Missionen: Die Einweisung ist eine Pflicht-Kette, danach werden freie Missionen freigeschaltet.
// Bedingungen hängen nur vom Spielstand ab, damit der Server sie beim Einlösen selbst prüfen kann.
import type { PlayerState, Resources } from './economy'
import type { Ships } from './units'
import { WINTER_YEAR, WINTER_STAT, WINTER_GOALS } from './winter'
import { NEWYEAR, newYearStart } from './newyear'
import { SIDE_QUESTS, SEASON_QUESTS, seasonOpen } from './p5side'

export interface PlayerStats {
  raidsWon: number; pvpWon: number; bossHits: number; battles: number
  scouts: number; expeditions: number; trades: number; piratesRepelled: number
  /** Summe aller Spenden an den Herdenschatz. */
  donated: number
  /** Verstärkungen zu Verbündeten geschickt. */
  defends: number
  /** Besiegte Wellen des Piraten-Mutterschiffs. */
  swarmWins: number
  /** Siege über wilde Kolosse in Vorrh-12. */
  vorrhRaids?: number
  rebirths?: number
  /** Höchste Etage im Leerenturm. */
  towerFloor?: number
  /** Gewonnene Tauchgänge. */
  divesWon?: number
  /** Tiefste bestandene Tiefe im Riss. */
  diveBest?: number
  /** Wochenwal: Punkte über alle Wochen. */
  weeklyPoints?: number
  /** Als Echo im Tauchgang eines Herdenmitglieds mitgekämpft. */
  diveAssists?: number
  /** Monate, in denen alle Saisonziele auf Gold standen. */
  seasonsGold?: number
  /** Angriffe, die man unterwegs vollständig abgefangen hat. */
  intercepts?: number
  /** Angestimmte Kolossgesänge. */
  songs?: number
  /** Sternenwinter: gefangene Winterlichter (je Winter ein eigener Schlüssel, z. B. winter2026). */
  [winter: `winter${number}`]: number | undefined
  /** Saisonkapitel (v0.105): Nebelblüten im Frühling, Schwarmfunken im Sommer (je Jahr ein Schlüssel). */
  [spring: `spring${number}`]: number | undefined
  [summer: `summer${number}`]: number | undefined
  /** Ehrentitel „Pionier“ (1 = beim Wipe zum neuen Zeitalter dabei). */
  pionier?: number
}
export const emptyStats = (): PlayerStats => ({
  raidsWon: 0, pvpWon: 0, bossHits: 0, battles: 0, scouts: 0, expeditions: 0, trades: 0, piratesRepelled: 0, donated: 0, defends: 0, swarmWins: 0,
})

export interface QuestContext {
  s: PlayerState
  stats: PlayerStats
  inHerd: boolean
  /** Höchste besiegte Wal-Stufe (Wal-Kette). */
  wild?: number
  /** Gewählte Berufung des Wals. */
  berufung?: string | null
  /** Zeitpunkt (für zeitgebundene Missionen wie das Neujahrsgeschenk; der Server setzt ihn selbst). */
  now?: number
  /** Story: Startzeit je Kapitelnummer (der Server setzt sie beim Abschluss des vorigen Kapitels). */
  storyStart?: Record<string, number> | null
  /** Story: gewählte Option je Kapitelnummer. */
  choices?: Record<string, string> | null
}

export interface Quest {
  id: string
  chain: 'einweisung' | 'story' | 'frei'
  chapter?: string            // Kapitelname (Story)
  /** Wintermission: nur während des Sternenwinters sichtbar (oder solange sie eingelöst werden kann). */
  winter?: boolean
  /** Saisonkapitel (Frühling/Sommer): nur im Zeitfenster einlösbar (p5side.ts). */
  season?: 'fruehling' | 'sommer'
  /** Nebenweg einer Figur (p5side.ts): Reihe, Sprecher, gesprochene Zeile, Vorgänger. */
  side?: { series: string; who: string; say: string; after?: string }
  /** Gehört zu den Tauchgängen: erscheint erst, wenn DIVE_PUBLIC gesetzt ist. */
  dive?: boolean
  lore?: string               // Erzähltext
  title: string
  desc: string
  hint?: string               // Tipp, wo man es macht
  target?: string             // CSS-Selektor zum Hervorheben
  /** Einweisung: Gebäude oder Einheit, auf die der Zeigepfeil zeigt (Bauliste bzw. Werft). */
  focus?: (c: QuestContext) => string | null
  progress: (c: QuestContext) => [number, number]
  reward: Partial<Resources> & { ships?: Partial<Ships>; chronit?: number }
}

const lvl = (k: keyof PlayerState['buildings'], n: number) => (c: QuestContext): [number, number] => [Math.min(c.s.buildings[k] ?? 0, n), n]
const genes = (c: QuestContext) => Object.values(c.s.genes ?? {}).reduce((a, b) => a + b, 0)
const ships = (c: QuestContext) => c.s.ships.jaeger + c.s.ships.frachter + c.s.ships.lanze + (c.s.ships.spaeher ?? 0)

import { DIVE_PUBLIC } from './herzgate'
import { NEW_STORY_QUESTS, chapterNoOf, chapterOfId, isFinaleId } from './storyChapters'
export { DIVE_PUBLIC }
export const QUESTS: Quest[] = [
  // ── Einweisung (Pflicht, der Reihe nach) ──
  { id: 'e1', chain: 'einweisung', title: 'Erwachen', desc: 'Baue den Erzbohrer auf Stufe 2 aus. Erz ist die Grundlage für fast alles.', hint: 'Tab 🏗 Bauen → Erzbohrer', target: '[data-tab=bau]', focus: () => 'erzbohrer',
    progress: lvl('erzbohrer', 2), reward: { erz: 300, kristall: 150 } },
  { id: 'e2', chain: 'einweisung', title: 'Kristallklar', desc: 'Baue das Kristallsieb auf Stufe 2 aus. Kristall brauchst du für Gene und Schiffe.', hint: 'Tab 🏗 Bauen → Kristallsieb', target: '[data-tab=bau]', focus: () => 'kristallsieb',
    progress: lvl('kristallsieb', 2), reward: { erz: 300, kristall: 250 } },
  { id: 'e3', chain: 'einweisung', title: 'Lebenssaft', desc: 'Errichte einen Plasmazapfer. Plasma treibt die Brut an.', hint: 'Tab 🏗 Bauen → Plasmazapfer', target: '[data-tab=bau]', focus: () => 'plasmazapfer',
    progress: lvl('plasmazapfer', 1), reward: { erz: 400, kristall: 200, plasma: 150 } },
  { id: 'e4', chain: 'einweisung', title: 'Die Brut', desc: 'Errichte eine Brutwerft.', hint: 'Tab 🏗 Bauen → Brutwerft', target: '[data-tab=bau]', focus: () => 'werft',
    progress: lvl('werft', 1), reward: { erz: 600, kristall: 200, ships: { jaeger: 8 } } },
  // Erster Raubzug gleich nach der Brutwerft: Neulinge erleben früh einen Kampf statt nur Bauaufträge
  { id: 'e6', chain: 'einweisung', title: 'Erster Raubzug', desc: 'Besiege einen wilden Koloss. Deine Schwarmjäger aus der Brutwerft reichen für den schwächsten.', hint: 'Systemkarte → grauen Koloss anklicken → Angriff starten', target: '.wrap > canvas',
    progress: (c) => [Math.min(c.stats.raidsWon, 1), 1], reward: { erz: 900, kristall: 500, plasma: 200 } },
  { id: 'e5', chain: 'einweisung', title: 'Schwarmgeburt', desc: 'Züchte Schwarmjäger, bis du 15 besitzt. Die Zucht läuft auch weiter, wenn du weg bist.', hint: 'Tab 🚀 Werft → Schwarmjäger züchten', target: '[data-tab=werft]', focus: () => 'jaeger',
    progress: (c) => [Math.min(c.s.ships.jaeger, 15), 15], reward: { erz: 800, kristall: 400, ships: { frachter: 2 } } },
  { id: 'e10', chain: 'einweisung', title: 'Vorräte', desc: 'Baue das Frachtgewölbe auf Stufe 1 aus. Dein Lager ist begrenzt, was darüber liegt, verdunstet langsam.', hint: 'Tab 🏗 Bauen → Frachtgewölbe', target: '[data-tab=bau]', focus: () => 'lager',
    progress: lvl('lager', 1), reward: { erz: 3000, kristall: 2000, plasma: 1000, ships: { lanze: 2 } } },
  { id: 'e7', chain: 'einweisung', title: 'Das Genom', desc: 'Baue das Kolossherz auf Stufe 2 aus und errichte ein Genlabor.', hint: 'Tab 🏗 Bauen → Kolossherz, dann Genlabor', target: '[data-tab=bau]', focus: (c) => c.s.buildings.nervenzentrum < 2 ? 'nervenzentrum' : 'genlabor',
    progress: lvl('genlabor', 1), reward: { erz: 800, kristall: 800, plasma: 300 } },
  { id: 'e8', chain: 'einweisung', title: 'Mutation', desc: 'Erforsche dein erstes Gen.', hint: 'Tab 🧬 Genom', target: '[data-tab=genom]',
    progress: (c) => [Math.min(genes(c), 1), 1], reward: { erz: 1000, kristall: 1000, plasma: 500 } },
  { id: 'e9', chain: 'einweisung', title: 'Dein Weg', desc: 'Tritt einer Herde bei – oder zieh als Einzelgänger los und gewinne 3 Raubzüge.', hint: 'Tab 🐋 Herde oder wilde Kolosse auf der Karte', target: '[data-tab=herde]',
    progress: (c) => c.inHerd ? [3, 3] : [Math.min(c.stats.raidsWon, 3), 3], reward: { erz: 1500, kristall: 1000, plasma: 500 } },

  // ── Kapitel 2: Die Leere ruft (optional, der Reihe nach) ──
  { id: 's1', chain: 'story', chapter: 'Kapitel 2 · Die Leere ruft', title: 'Augen im Dunkel', desc: 'Besitze 5 Späherdrohnen.',
    lore: 'Seltsame Signale dringen aus der äußeren Leere. Wer sehen will, braucht Augen.', hint: 'Tab 🚀 Werft → Späherdrohne', target: '[data-tab=werft]',
    progress: (c) => [Math.min(c.s.ships.spaeher ?? 0, 5), 5], reward: { erz: 1500, kristall: 2000 } },
  { id: 's2', chain: 'story', chapter: 'Kapitel 2 · Die Leere ruft', title: 'Stille Späher', desc: 'Führe einen Spionageflug durch.',
    lore: 'Kenne deinen Gegner, bevor du zuschlägst. Je mehr Drohnen, desto klarer das Bild.', hint: 'Koloss anklicken → 🛰 Spionieren', target: '.wrap > canvas',
    progress: (c) => [Math.min(c.stats.scouts, 1), 1], reward: { erz: 1300, kristall: 1000, plasma: 350 } },
  { id: 's3', chain: 'story', chapter: 'Kapitel 2 · Die Leere ruft', title: 'Jenseits der Bahnen', desc: 'Schicke eine Expedition in die Leere.',
    lore: 'Hinter dem letzten Planeten treiben Wracks, Schätze – und Gefahren.', hint: 'Tab ✈ Flotten → Expedition', target: '[data-tab=flotten]',
    progress: (c) => [Math.min(c.stats.expeditions, 1), 1], reward: { erz: 1950, kristall: 1300, plasma: 500 } },
  { id: 's4', chain: 'story', chapter: 'Kapitel 2 · Die Leere ruft', title: 'Die Nomaden', desc: 'Handle einmal mit den Nomaden an einer Station.',
    lore: 'Die Nomaden von Helion, Quill und Ekkor tauschen alles – zum richtigen Kurs.', hint: 'Tab ⚖ Handel', target: '[data-tab=handel]',
    progress: (c) => [Math.min(c.stats.trades, 1), 1], reward: { erz: 2500, kristall: 2500, plasma: 1000 } },
  { id: 's5', chain: 'story', chapter: 'Kapitel 2 · Die Leere ruft', title: 'Sammler', desc: 'Besitze 5 Sternensplitter.',
    lore: 'Splitter entstehen, wenn wilde Kolosse besiegt werden. Die Nomaden zahlen gut dafür.', hint: 'Wilde Kolosse besiegen oder Expeditionen',
    progress: (c) => [Math.min(c.s.goods?.splitter ?? 0, 5), 5], reward: { erz: 4000, kristall: 3000, plasma: 1500 } },
  { id: 's6', chain: 'story', chapter: 'Kapitel 2 · Die Leere ruft', title: 'Piratenplage', desc: 'Wehre einen Überfall der Leerenpiraten ab.',
    lore: 'Die Piraten haben dich bemerkt. Stacheltürme und Schiffe am Koloss halten sie auf.', hint: 'Türme züchten, dann Flotten → „Wann kommen Piraten?“ → ☠ Piraten herausfordern', target: '[data-tab=flotten]',
    progress: (c) => [Math.min(c.stats.piratesRepelled, 1), 1], reward: { erz: 5000, kristall: 4000, plasma: 2000, ships: { lanze: 5 } } },
  { id: 's7', chain: 'story', chapter: 'Kapitel 2 · Die Leere ruft', title: 'Das Herz des Giganten', desc: 'Greife einen der Uralten an. Die Brutmutter Ysra geht auch allein (ab Kolossherz 2).',
    lore: 'Drei Uralte ziehen durch Seraph-7. Die Brutmutter ist die kleinste – ein Einzelner kann ihr schon Wunden schlagen. Vhaal und der Sternfresser sind Sache der Herden.', hint: 'Rosa Koloss „Brutmutter Ysra“ auf der Karte antippen', target: '.wrap > canvas',
    progress: (c) => [Math.min(c.stats.bossHits, 1), 1], reward: { erz: 5600, kristall: 4200, plasma: 2100 } },

  // ── Kapitel 3: Gleichklang (optional, der Reihe nach) ──
  { id: 's8', chain: 'story', chapter: 'Kapitel 3 · Gleichklang', title: 'Gleichklang oder eigener Takt', desc: 'In einer Herde: Spende 5.000 Rohstoffe an den Herdenschatz. Als Einzelgänger: Gewinne insgesamt 8 Raubzüge.',
    lore: 'Die Leere ist größer als jeder einzelne Koloss. Die Ältesten rufen zum Gleichklang – doch manche Kolosse ziehen lieber allein.', hint: 'Tab 🐋 Herde → Herdenschatz, oder wilde Kolosse jagen', target: '[data-tab=herde]',
    progress: (c) => c.inHerd ? [Math.min(c.stats.donated ?? 0, 5000), 5000] : [Math.min(c.stats.raidsWon, 8), 8], reward: { erz: 4000, kristall: 3000, plasma: 1500 } },
  { id: 's9', chain: 'story', chapter: 'Kapitel 3 · Gleichklang', title: 'Heilende Brut', desc: 'Errichte ein Heilnest (ab Kolossherz 3).',
    lore: 'Im Rücken des Kolosses wächst eine warme Kammer. Winzige Schwärme flicken dort, was im Kampf zerbrach.', hint: 'Tab 🏗 Bauen → Heilnest', target: '[data-tab=bau]',
    progress: lvl('heilnest', 1), reward: { erz: 5000, kristall: 4000, plasma: 2000 } },
  { id: 's10', chain: 'story', chapter: 'Kapitel 3 · Gleichklang', title: 'Schattenwissen', desc: 'Führe insgesamt 5 Spionageflüge durch.',
    lore: 'Fremde Kolosse ziehen näher. Wer weiß, was sie tragen, wählt seine Kämpfe klug.', hint: 'Koloss anklicken → 🛰 Spionieren', target: '.wrap > canvas',
    progress: (c) => [Math.min(c.stats.scouts, 5), 5], reward: { erz: 5000, kristall: 5000, plasma: 2500, ships: { spaeher: 10 } } },
  { id: 's11', chain: 'story', chapter: 'Kapitel 3 · Gleichklang', title: 'Ruf der Tiefe', desc: 'Schließe insgesamt 5 Expeditionen ab.',
    lore: 'Aus der äußeren Leere kommt ein Lied, das keiner der Ältesten kennt. Jemand – oder etwas – antwortet.', hint: 'Tab ✈ Flotten → Expedition', target: '[data-tab=flotten]',
    progress: (c) => [Math.min(c.stats.expeditions, 5), 5], reward: { erz: 7000, kristall: 6000, plasma: 3000 } },
  { id: 's12', chain: 'story', chapter: 'Kapitel 3 · Gleichklang', title: 'Leviathan', desc: 'Baue das Kolossherz auf Stufe 5 aus.',
    lore: 'Dein Koloss ist kein Jungtier mehr. Seine Stimme trägt nun durch das ganze System.', hint: 'Tab 🏗 Bauen → Kolossherz', target: '[data-tab=bau]',
    progress: lvl('nervenzentrum', 5), reward: { erz: 12000, kristall: 9000, plasma: 5000, chronit: 25 } },

  // ── Kapitel 4: Das Wrack der Sternenfahrer (optional, der Reihe nach) ──
  { id: 's13', chain: 'story', chapter: 'Kapitel 4 · Das Wrack der Sternenfahrer', title: 'Erstkontakt', desc: 'Baue einen Replikator (ab Kolossherz 3).',
    lore: 'Im Kristallschleier treibt ein fremdes Schiff mit der Kennung „Forschungskreuzer“. Kein Leben an Bord – nur ein Logbuch: „Unser Auftrag: neue Welten erforschen und dort hinfliegen, wo noch niemand war.“ Die Technik in seinem Bauch ist noch intakt.',
    hint: 'Tab 🏗 Bauen → Replikator (Kristallsieb 5, Genlabor 2)', target: '[data-tab=bau]',
    progress: lvl('replikator', 1), reward: { erz: 6000, kristall: 3000, plasma: 2000 } },
  { id: 's14', chain: 'story', chapter: 'Kapitel 4 · Das Wrack der Sternenfahrer', title: 'Warpfeldtheorie', desc: 'Erforsche Warpfeldtheorie auf Stufe 2.',
    lore: 'Die Formeln im Logbuch beschreiben, wie man den Raum vor einem Schiff staucht und dahinter dehnt. Dein Genlabor versucht, sie zu verstehen.',
    hint: 'Tab 🧬 Genom → Sternenfahrer-Technik', target: '[data-tab=genom]',
    progress: (c) => [Math.min(c.s.genes.warpfeld ?? 0, 2), 2], reward: { erz: 5000, kristall: 5000, plasma: 3000 } },
  { id: 's15', chain: 'story', chapter: 'Kapitel 4 · Das Wrack der Sternenfahrer', title: 'Energie!', desc: 'Errichte einen Warpkern (ab Kolossherz 4).',
    lore: 'Das Herz des Wracks pulsiert noch – blau, gleichmäßig, hungrig nach Plasma. Mit ihm fliegen deine Schwärme schneller als je zuvor.',
    hint: 'Tab 🏗 Bauen → Warpkern (Plasmazapfer 5, Brutwerft 3)', target: '[data-tab=bau]',
    progress: lvl('warpkern', 1), reward: { erz: 6000, kristall: 6000, plasma: 6000, chronit: 15 } },
  { id: 's16', chain: 'story', chapter: 'Kapitel 4 · Das Wrack der Sternenfahrer', title: 'Traktorstrahl aktivieren', desc: 'Baue einen Traktorstrahl (ab Kolossherz 4).',
    lore: 'Ein Strahl, der Dinge festhält und heranzieht. Die Nomaden halten es für Zauberei – du hältst es für mehr Beute.',
    hint: 'Tab 🏗 Bauen → Traktorstrahl (Frachtgewölbe 3, Brutwerft 3)', target: '[data-tab=bau]',
    progress: lvl('traktor', 1), reward: { erz: 7000, kristall: 5000, plasma: 3000 } },
  { id: 's17', chain: 'story', chapter: 'Kapitel 4 · Das Wrack der Sternenfahrer', title: 'Ein Ruf aus dem Subraum', desc: 'Baue ein Subraum-Relais (ab Kolossherz 5).',
    lore: 'Zwischen den Sternen rauscht es. Wer genau hinhört, empfängt Wissen von Völkern, die längst weitergezogen sind.',
    hint: 'Tab 🏗 Bauen → Subraum-Relais (Sonar 2, Genlabor 3)', target: '[data-tab=bau]',
    progress: lvl('subraum', 1), reward: { erz: 9000, kristall: 9000, plasma: 4000 } },
  { id: 's18', chain: 'story', chapter: 'Kapitel 4 · Das Wrack der Sternenfahrer', title: 'Simulation ohne Sieg', desc: 'Errichte eine Holokammer (ab Kolossherz 6).',
    lore: 'Die letzte Datei im Logbuch: eine Übung, die man nicht gewinnen kann. Nicht um zu siegen, sondern um zu lernen, wie man verliert. Deine Brut trainiert dort, bevor sie schlüpft.',
    hint: 'Tab 🏗 Bauen → Holokammer (Brutwerft 4, Subraum-Relais 2)', target: '[data-tab=bau]',
    progress: lvl('holokammer', 1), reward: { erz: 15000, kristall: 12000, plasma: 8000, chronit: 30 } },

  // ── Kapitel 5: Jenseits des Tores (optional, der Reihe nach) ──
  { id: 's19', chain: 'story', chapter: 'Kapitel 5 · Jenseits des Tores', title: 'Das Tor erwacht', desc: 'Baue den Warpkern auf Stufe 3 aus.',
    lore: 'Am Rand von Seraph-7 kreisen drei Lichtringe ins Nichts – ein Sprungtor. Das Logbuch des Wracks nennt das Ziel: Vorrh-12. Nur ein starker Warpkern hält den Sprung aus.',
    hint: 'Tab 🏗 Bauen → Warpkern', target: '[data-tab=bau]',
    progress: lvl('warpkern', 3), reward: { erz: 15000, kristall: 12000, plasma: 12000, chronit: 20 } },
  { id: 's20', chain: 'story', chapter: 'Kapitel 5 · Jenseits des Tores', title: 'Erster Sprung', desc: 'Besiege einen wilden Koloss in Vorrh-12.',
    lore: 'Hinter dem Tor ziehen Kolosse, größer als alles in Seraph-7. Ihre Panzer sind dick, ihre Bäuche voll. Dein Koloss bleibt daheim bei seiner Herde – deine Schwärme fliegen.',
    hint: 'Oben „Vorrh-12“ öffnen → Koloss antippen → Angriff', target: '.tb.gate',
    progress: (c) => [Math.min(c.stats.vorrhRaids ?? 0, 1), 1], reward: { erz: 20000, kristall: 15000, plasma: 10000 } },
  { id: 's21', chain: 'story', chapter: 'Kapitel 5 · Jenseits des Tores', title: 'Außenposten', desc: 'Zähme einen Koloss in Vorrh-12 (dann starten Flotten auch von dort).',
    lore: 'Ein Koloss auf deiner Seite des Tores ist gut. Einer auf der anderen Seite ist besser.',
    hint: 'Vorrh-Koloss 3× besiegen → im Zielfenster zähmen',
    progress: (c) => [(c.s.colonies ?? []).some((x) => x.id.startsWith('v-')) ? 1 : 0, 1], reward: { erz: 30000, kristall: 25000, plasma: 15000, chronit: 40 } },
  // ── Kapitel 6: Der Riss (Tauchgänge, erst sichtbar mit DIVE_PUBLIC) ──
  { id: 's22', chain: 'story', dive: true, chapter: 'Kapitel 6 · Der Riss', title: 'Ein Riss im All', desc: 'Wähle ab Kolossherz 4 eine Berufung für deinen Wal.',
    lore: 'Deine Wale spüren etwas in der Leere. Ein Riss, hinter dem die Tiefe wartet. Doch jeder Wal braucht eine Rolle, bevor er eintaucht.',
    hint: 'Tab 🧬 Genom → Berufung', target: '[data-tab=genom]',
    progress: (c) => [c.berufung ? 1 : 0, 1], reward: { erz: 8000, kristall: 6000, plasma: 2500, chronit: 10 } },
  { id: 's23', chain: 'story', dive: true, chapter: 'Kapitel 6 · Der Riss', title: 'Die Prüfung', desc: 'Bestehe die Prüfung im Riss (Tiefe 1).',
    lore: 'Saia, Brak, Kira und Tamsin tauchen mit dir. Die Brut hat dich erwartet.',
    hint: 'Menü → Tauchgänge → Die Prüfung', progress: (c) => [Math.min(c.stats.diveBest ?? 0, 1), 1], reward: { erz: 12000, kristall: 9000, plasma: 4000, chronit: 20 } },
  { id: 's24', chain: 'story', dive: true, chapter: 'Kapitel 6 · Der Riss', title: 'Tiefer hinab', desc: 'Erreiche im Riss die Tiefe 5.',
    lore: 'Der Riss ist tiefer geworden. Die Brut hat dazugelernt.',
    hint: 'Menü → Tauchgänge → tiefer tauchen', progress: (c) => [Math.min(c.stats.diveBest ?? 0, 5), 5], reward: { erz: 30000, kristall: 22000, plasma: 10000, chronit: 40 } },
  // ── Kapitel 7: Erbe der Uralten (Endspiel, der Reihe nach; das Finale ist die Tiefe 10 im Riss) ──
  { id: 's26', chain: 'story', chapter: 'Kapitel 7 · Erbe der Uralten', title: 'Stimme eines Titanen', desc: 'Baue das Kolossherz auf Stufe 9 aus.',
    lore: 'Seit dem Riss träumt dein Koloss von einer Zeit vor den Sternen. Die Uralten haben ihn gehört – und sie antworten.',
    hint: 'Tab 🏗 Bauen → Kolossherz', target: '[data-tab=bau]',
    progress: lvl('nervenzentrum', 9), reward: { erz: 40000, kristall: 30000, plasma: 15000, chronit: 30 } },
  { id: 's27', chain: 'story', chapter: 'Kapitel 7 · Erbe der Uralten', title: 'Das Gedächtnis des Turms', desc: 'Bezwinge Etage 70 im Leerenturm.',
    lore: 'Die Echos im Leerenturm sind Erinnerungen. Je höher du steigst, desto älter werden sie – bis sie von Kolossen erzählen, die es nicht mehr gibt.',
    hint: 'Menü → Leerenturm', target: '.tb.towerbtn',
    progress: (c) => [Math.min(c.stats.towerFloor ?? 0, 70), 70], reward: { erz: 50000, kristall: 40000, plasma: 20000, chronit: 40 } },
  { id: 's28', chain: 'story', chapter: 'Kapitel 7 · Erbe der Uralten', title: 'Narben der Giganten', desc: 'Greife die Uralten insgesamt 40-mal an.',
    lore: 'Vhaal, Ysra und Kor’thal tragen dieselben Zeichen wie die Echos im Turm. Wer sie oft genug verwundet, kann sie lesen.',
    hint: 'Uralte auf der Karte antippen (die Brutmutter geht auch allein)', target: '.wrap > canvas',
    progress: (c) => [Math.min(c.stats.bossHits, 40), 40], reward: { erz: 60000, kristall: 45000, plasma: 25000, chronit: 40 } },
  { id: 's29', chain: 'story', chapter: 'Kapitel 7 · Erbe der Uralten', title: 'Jenseits der Kartenränder', desc: 'Besiege einen Wal der Stufe 16.',
    lore: 'Die Zeichen führen hinter das Tor. In Vorrh-12 ziehen Wale, die älter sind als Seraph-7 selbst.',
    hint: 'Vorrh-12 öffnen → Jagd-Knopf, nächstes Ziel folgen', target: '.tb.gate',
    progress: (c) => [Math.min(c.wild ?? 0, 16), 16], reward: { erz: 80000, kristall: 60000, plasma: 30000, chronit: 50 } },
  { id: 's30', chain: 'story', chapter: 'Kapitel 7 · Erbe der Uralten', title: 'Strophen der Wochenwale', desc: 'Sammle beim Wochenwal insgesamt 600 Punkte.',
    lore: 'Jede Woche taucht ein anderer Wal auf und singt eine Strophe des alten Liedes. Wer genug Strophen sammelt, versteht den Refrain.',
    hint: 'Wochenwal-Knopf oben in der Leiste (ab Kolossherz 3)',
    progress: (c) => [Math.min(c.stats.weeklyPoints ?? 0, 600), 600], reward: { erz: 70000, kristall: 55000, plasma: 30000, chronit: 50 } },
  { id: 's31', chain: 'story', chapter: 'Kapitel 7 · Erbe der Uralten', title: 'Gold der Gezeiten', desc: 'Bringe in einem Monat alle Saisonziele auf Gold.',
    lore: 'Die Gezeiten der Saison sind der Atem der Uralten. Wer einen ganzen Monat mit ihnen atmet, wird einer von ihnen.',
    hint: 'Missionen → Saison (ab Kolossherz 8)',
    progress: (c) => [Math.min(c.stats.seasonsGold ?? 0, 1), 1], reward: { erz: 100000, kristall: 80000, plasma: 40000, chronit: 60 } },
  { id: 's25', chain: 'story', dive: true, chapter: 'Kapitel 7 · Erbe der Uralten', title: 'Herr der Tiefe', desc: 'Erreiche im Riss die Tiefe 10.',
    lore: 'Ganz unten im Riss liegt, was die Uralten zurückließen: ihr Erbe. Die Brutmutter bewacht es. Wer sie bezwingt, kehrt als Legende zurück.',
    hint: 'Menü → Tauchgänge → tiefer tauchen', progress: (c) => [Math.min(c.stats.diveBest ?? 0, 10), 10], reward: { erz: 150000, kristall: 110000, plasma: 60000, chronit: 120 } },
  // ── Kapitel 8–30 (neu, siehe storyChapters.ts) ──
  ...NEW_STORY_QUESTS,
  // ── Freie Missionen (beliebige Reihenfolge, nach der Einweisung) ──
  { id: 'f_erz5', chain: 'frei', title: 'Tiefbohrung', desc: 'Erzbohrer Stufe 5.', progress: lvl('erzbohrer', 5), reward: { erz: 3000, kristall: 1000 } },
  { id: 'f_kri5', chain: 'frei', title: 'Kristallwald', desc: 'Kristallsieb Stufe 5.', progress: lvl('kristallsieb', 5), reward: { erz: 1500, kristall: 1900 } },
  { id: 'f_pla5', chain: 'frei', title: 'Plasmaquelle', desc: 'Plasmazapfer Stufe 5.', progress: lvl('plasmazapfer', 5), reward: { erz: 1900, kristall: 1150, plasma: 450 } },
  { id: 'f_ner3', chain: 'frei', title: 'Wanderer', desc: 'Kolossherz Stufe 3 (Rang Wanderer).', progress: lvl('nervenzentrum', 3), reward: { erz: 4000, kristall: 2000, plasma: 1000 } },
  { id: 'f_lag3', chain: 'frei', title: 'Hamsterbacken', desc: 'Frachtgewölbe Stufe 3.', progress: lvl('lager', 3), reward: { erz: 6000, kristall: 3000, plasma: 1000 } },
  { id: 'f_wer3', chain: 'frei', title: 'Mutterschoß', desc: 'Brutwerft Stufe 3.', progress: lvl('werft', 3), reward: { erz: 5000, kristall: 3000, plasma: 1500 } },
  { id: 'f_raid5', chain: 'frei', title: 'Jäger der Leere', desc: 'Gewinne 5 Raubzüge gegen wilde Kolosse.', progress: (c) => [Math.min(c.stats.raidsWon, 5), 5], reward: { erz: 4000, kristall: 2500, plasma: 1000 } },
  { id: 'f_raid25', chain: 'frei', title: 'Schrecken des Systems', desc: 'Gewinne 25 Raubzüge.', progress: (c) => [Math.min(c.stats.raidsWon, 25), 25], reward: { erz: 9000, kristall: 6000, plasma: 3000 } },
  { id: 'f_pvp1', chain: 'frei', title: 'Kolosskrieg', desc: 'Besiege einen anderen Kommandanten.', progress: (c) => [Math.min(c.stats.pvpWon, 1), 1], reward: { erz: 5000, kristall: 3000, plasma: 2000 } },
  { id: 'f_boss1', chain: 'frei', title: 'Gegen die Uralten', desc: 'Greife einen der Uralten an (Brutmutter, Vhaal oder Sternfresser).', progress: (c) => [Math.min(c.stats.bossHits, 1), 1], reward: { erz: 4000, kristall: 4000, plasma: 2000 } },
  { id: 'f_gen10', chain: 'frei', title: 'Neue Spezies', desc: 'Erforsche insgesamt 10 Genstufen.', progress: (c) => [Math.min(genes(c), 10), 10], reward: { erz: 10000, kristall: 8000, plasma: 4000 } },
  { id: 'f_fleet50', chain: 'frei', title: 'Armada', desc: 'Besitze 50 Schiffe.', progress: (c) => [Math.min(ships(c), 50), 50], reward: { erz: 6000, kristall: 4000, plasma: 2000 } },
  { id: 'f_herz5', chain: 'frei', title: 'Leviathan', desc: 'Kolossherz Stufe 5 (Rang Leviathan).', progress: lvl('nervenzentrum', 5), reward: { erz: 12000, kristall: 8000, plasma: 4000 } },
  { id: 'f_herz8', chain: 'frei', title: 'Titan', desc: 'Kolossherz Stufe 8 (Rang Titan).', progress: lvl('nervenzentrum', 8), reward: { erz: 28000, kristall: 21000, plasma: 11000, ships: { lanze: 20 } } },
  { id: 'f_exp10', chain: 'frei', title: 'Leerenwanderer', desc: 'Schließe 10 Expeditionen ab.', progress: (c) => [Math.min(c.stats.expeditions, 10), 10], reward: { erz: 8000, kristall: 6000, plasma: 3000 } },
  { id: 'f_pir5', chain: 'frei', title: 'Piratenschreck', desc: 'Wehre 5 Piratenüberfälle ab.', progress: (c) => [Math.min(c.stats.piratesRepelled, 5), 5], reward: { erz: 10000, kristall: 8000, plasma: 4000 } },
  { id: 'f_ally1', chain: 'frei', title: 'Schulter an Schulter', desc: 'Schicke Verstärkung zu einem Verbündeten deiner Herde.', hint: 'Verbündeten Koloss auf der Karte antippen → 🛡 Verstärkung', progress: (c) => [Math.min(c.stats.defends ?? 0, 1), 1], reward: { erz: 3000, kristall: 2000, plasma: 1000 } },
  { id: 'f_wespe10', chain: 'frei', title: 'Wespennest', desc: 'Besitze 10 Plasmawespen (Brutwerft 2).', progress: (c) => [Math.min(c.s.ships.wespe ?? 0, 10), 10], reward: { erz: 4000, kristall: 3000, plasma: 800 } },
  { id: 'f_rochen5', chain: 'frei', title: 'Bombenhagel', desc: 'Besitze 5 Stachelrochen (Brutwerft 3, Klingenkiefer 2).', progress: (c) => [Math.min(c.s.ships.rochen ?? 0, 5), 5], reward: { erz: 8000, kristall: 5000, plasma: 2000 } },
  { id: 'f_lev1', chain: 'frei', title: 'Flaggschiff', desc: 'Züchte einen Leviathan-Brecher (Brutwerft 6, Panzerhaut 4).', progress: (c) => [Math.min(c.s.ships.leviathan ?? 0, 1), 1], reward: { erz: 30000, kristall: 20000, plasma: 8000, chronit: 30 } },
  { id: 'f_rep5', chain: 'frei', title: 'Materiewandler', desc: 'Replikator Stufe 5.', progress: lvl('replikator', 5), reward: { erz: 15000, kristall: 8000, plasma: 6000 } },
  { id: 'f_warp5', chain: 'frei', title: 'Warp 5', desc: 'Warpkern Stufe 5.', progress: lvl('warpkern', 5), reward: { erz: 20000, kristall: 15000, plasma: 15000 } },
  { id: 'f_defl3', chain: 'frei', title: 'Schilde hoch', desc: 'Deflektorgitter Stufe 3 (schützt 15 % deiner Vorräte).', progress: lvl('deflektor', 3), reward: { erz: 15000, kristall: 12000, plasma: 6000 } },
  { id: 'f_tech10', chain: 'frei', title: 'Ingenieur', desc: 'Erforsche insgesamt 10 Stufen Sternenfahrer-Technik.', progress: (c) => [Math.min(['warpfeld', 'phaser', 'schildharmonik', 'replikatormatrix', 'traktorfokus', 'transwarp'].reduce((a, k) => a + ((c.s.genes as Record<string, number>)[k] ?? 0), 0), 10), 10], reward: { erz: 20000, kristall: 20000, plasma: 10000, chronit: 20 } },
  { id: 'f_vorrh10', chain: 'frei', title: 'Torwächter', desc: 'Besiege 10 wilde Kolosse in Vorrh-12.', progress: (c) => [Math.min(c.stats.vorrhRaids ?? 0, 10), 10], reward: { erz: 40000, kristall: 30000, plasma: 20000, chronit: 30 } },
  // ── Sternenwinter (24.12. bis 6.1.) ──
  { id: `f_winter${WINTER_YEAR}_1`, chain: 'frei', winter: true, title: 'Erste Winterlichter', desc: `Fange im Sternenwinter ${WINTER_GOALS[0]} Winterlichter.`, hint: 'Wilde Wale besiegen, Felder einsammeln oder Piraten abwehren', progress: (c) => [Math.min(c.stats[WINTER_STAT] ?? 0, WINTER_GOALS[0]), WINTER_GOALS[0]], reward: { erz: 8000, kristall: 6000, plasma: 3000, chronit: 15 } },
  { id: `f_winter${WINTER_YEAR}_2`, chain: 'frei', winter: true, title: 'Lichterkette', desc: `Fange im Sternenwinter ${WINTER_GOALS[1]} Winterlichter.`, hint: 'Wilde Wale besiegen, Felder einsammeln oder Piraten abwehren', progress: (c) => [Math.min(c.stats[WINTER_STAT] ?? 0, WINTER_GOALS[1]), WINTER_GOALS[1]], reward: { erz: 20000, kristall: 15000, plasma: 8000, chronit: 30 } },
  { id: `f_winter${WINTER_YEAR}_3`, chain: 'frei', winter: true, title: 'Lichterwal', desc: `Fange im Sternenwinter ${WINTER_GOALS[2]} Winterlichter. Belohnung: der Ehrentitel „Lichterwal“.`, hint: 'Wilde Wale besiegen, Felder einsammeln oder Piraten abwehren', progress: (c) => [Math.min(c.stats[WINTER_STAT] ?? 0, WINTER_GOALS[2]), WINTER_GOALS[2]], reward: { erz: 40000, kristall: 30000, plasma: 15000, chronit: 60 } },
  { id: `f_newyear${NEWYEAR}`, chain: 'frei', winter: true, title: 'Neujahrsgeschenk', desc: `Frohes neues Jahr! Ab dem 1. Januar wartet ein Geschenk der Uralten auf dich.`, hint: 'Ab 1. Januar, 0 Uhr einlösbar', progress: (c) => [c.now !== undefined && c.now >= newYearStart(NEWYEAR) ? 1 : 0, 1], reward: { erz: 20000, kristall: 15000, plasma: 8000, chronit: 27 } },
  { id: 'f_song1', chain: 'frei', title: 'Das erste Lied', desc: 'Stimme ab Kolossherz 5 einen Kolossgesang an.', hint: 'Tab 🧬 Genom → Kolossgesang', progress: (c) => [Math.min(c.stats.songs ?? 0, 1), 1], reward: { erz: 6000, kristall: 5000, plasma: 3000, chronit: 15 } },
  { id: 'f_sonar1', chain: 'frei', title: 'Lauschposten', desc: 'Errichte ein Sonar (ab Kolossherz 2).', progress: lvl('sonar', 1), reward: { erz: 2500, kristall: 3000, plasma: 800 } },
  // ── Wal-Kette: Stufen besiegen (Die Stufen 10–20 liegen in Vorrh-12) ──
  { id: 'f_wild3', chain: 'frei', title: 'Walfänger I', desc: 'Besiege einen Wal der Stufe 3.', hint: 'Karte → Jagd-Knopf, nächstes Ziel folgen', progress: (c) => [Math.min(c.wild ?? 0, 3), 3], reward: { erz: 4000, kristall: 2500, plasma: 800, chronit: 4 } },
  { id: 'f_wild5', chain: 'frei', title: 'Walfänger II', desc: 'Besiege einen Wal der Stufe 5.', hint: 'Jede Stufe schaltet die nächste frei', progress: (c) => [Math.min(c.wild ?? 0, 5), 5], reward: { erz: 12000, kristall: 7000, plasma: 2500, chronit: 8 } },
  { id: 'f_wild7', chain: 'frei', title: 'Walfänger III', desc: 'Besiege einen Wal der Stufe 7.', progress: (c) => [Math.min(c.wild ?? 0, 7), 7], reward: { erz: 40000, kristall: 25000, plasma: 9000, chronit: 12 } },
  { id: 'f_wild9', chain: 'frei', title: 'Herr der Wale', desc: 'Besiege einen Wal der Stufe 9. Damit ist Seraph-7 bezwungen.', progress: (c) => [Math.min(c.wild ?? 0, 9), 9], reward: { erz: 120000, kristall: 70000, plasma: 30000, chronit: 20 } },
  { id: 'f_wild12', chain: 'frei', title: 'Jenseits des Tores', desc: 'Besiege einen Wal der Stufe 12 in Vorrh-12.', hint: 'Sprungtor auf der Karte, Warpkern ab Stufe 3', progress: (c) => [Math.min(c.wild ?? 0, 12), 12], reward: { erz: 300000, kristall: 180000, plasma: 80000, chronit: 40 } },
  { id: 'f_wild16', chain: 'frei', title: 'Sternenjäger', desc: 'Besiege einen Wal der Stufe 16.', progress: (c) => [Math.min(c.wild ?? 0, 16), 16], reward: { erz: 250000, kristall: 140000, plasma: 70000, chronit: 150 } },
  { id: 'f_wild20', chain: 'frei', title: 'Legende der Leere', desc: 'Besiege einen Wal der Stufe 20. Danach öffnet sich der nächste Ring mit den Stufen 21 bis 40.', progress: (c) => [Math.min(c.wild ?? 0, 20), 20], reward: { erz: 600000, kristall: 360000, plasma: 180000, chronit: 400 } },
  { id: 'f_swarm3', chain: 'frei', title: 'Piratenjäger', desc: 'Besiege insgesamt 3 Wellen des Piraten-Mutterschiffs (montags).', progress: (c) => [Math.min(c.stats.swarmWins ?? 0, 3), 3], reward: { erz: 8000, kristall: 6000, plasma: 3000, chronit: 20 } },
  { id: 'f_nessel10', chain: 'frei', title: 'Nesselwald', desc: 'Besitze 10 Nesselfelder gegen Jägerschwärme.', progress: (c) => [Math.min(c.s.defense.nessel ?? 0, 10), 10], reward: { erz: 3000, kristall: 2500 } },
  { id: 'f_def20', chain: 'frei', title: 'Stachelpanzer', desc: 'Besitze 20 Stacheltürme.', progress: (c) => [Math.min(c.s.defense.stachel, 20), 20], reward: { erz: 4000, kristall: 2000 } },
  // ── Nebenwege der Figuren und Saisonkapitel (p5side.ts) ──
  ...SIDE_QUESTS,
  ...SEASON_QUESTS,
]

// Jede Mission bringt zusätzlich Chronit (Zeitwährung zum Beschleunigen)
// Einweisung: reichlich Chronit, damit man die ersten Ausbauten sofort fertigstellen kann (wer wartet, spart es)
const CHRONIT_BY_CHAIN: Record<Quest['chain'], number> = { einweisung: 15, story: 12, frei: 15 }
for (const q of QUESTS) q.reward.chronit ??= CHRONIT_BY_CHAIN[q.chain]

export const QUEST_BY_ID = new Map(QUESTS.map((q) => [q.id, q]))
export const TUTORIAL = QUESTS.filter((q) => q.chain === 'einweisung')
/** Einweisung ganz abgeschlossen (alle Schritte, nicht nur ein bestimmter: die Reihenfolge hat sich schon geändert). */
export const tutorialDone = (quests: string[] | null | undefined) => TUTORIAL.every((q) => (quests ?? []).includes(q.id))
export const STORY = QUESTS.filter((q) => q.chain === 'story' && (DIVE_PUBLIC || !q.dive))

/** Aktuelle Story-Mission (nach der Einweisung) oder null. */
export function currentStory(claimed: string[]): Quest | null {
  if (currentTutorial(claimed)) return null
  return STORY.find((q) => !claimed.includes(q.id)) ?? null
}

export function isDone(q: Quest, c: QuestContext) {
  const [cur, max] = q.progress(c)
  return cur >= max
}

/** Aktuelle Einweisungsmission oder null, wenn die Kette abgeschlossen ist. */
export function currentTutorial(claimed: string[]): Quest | null {
  return TUTORIAL.find((q) => !claimed.includes(q.id)) ?? null
}

export type ClaimError = 'unknown' | 'claimed' | 'locked' | 'notDone' | 'wait' | 'choice' | 'season'

/** Darf die Mission jetzt eingelöst werden? */
export function canClaim(id: string, claimed: string[], c: QuestContext): ClaimError | null {
  const q = QUEST_BY_ID.get(id)
  if (!q) return 'unknown'
  if (claimed.includes(id)) return 'claimed'
  const cur = currentTutorial(claimed)
  if (q.chain === 'einweisung' && cur?.id !== id) return 'locked'
  if (q.chain === 'frei' && cur) return 'locked'
  // Nebenweg: der Reihe nach. Saisonkapitel: nur im Zeitfenster.
  if (q.side?.after && !claimed.includes(q.side.after)) return 'locked'
  if (q.season && c.now !== undefined && !seasonOpen(q.season, c.now)) return 'season'
  if (q.chain === 'story' && (cur || currentStory(claimed)?.id !== id)) return 'locked'
  // Story: Das Kapitel muss begonnen haben (Zeitschranke), und Kapitelfinale mit Entscheidung braucht die Wahl
  if (q.chain === 'story') {
    const no = chapterNoOf(id), start = no ? c.storyStart?.[no] : undefined
    if (start && c.now !== undefined && c.now < start) return 'wait'
  }
  if (!isDone(q, c)) return 'notDone'
  if (q.chain === 'story' && isFinaleId(id)) {
    const ch = chapterOfId(id)
    if (ch?.choice && !ch.choice.options.some((o) => o.key === c.choices?.[ch.no])) return 'choice'
  }
  return null
}

export function rewardText(r: Quest['reward']): string {
  const parts: string[] = []
  const n = (x: number) => x.toLocaleString('de-DE')
  if (r.erz) parts.push(`${n(r.erz)} Erz`)
  if (r.kristall) parts.push(`${n(r.kristall)} Kristall`)
  if (r.plasma) parts.push(`${n(r.plasma)} Plasma`)
  const names: Record<string, string> = { jaeger: 'Schwarmjäger', frachter: 'Frachtlarve', lanze: 'Lanzenkreuzer', spaeher: 'Späherdrohne' }
  for (const [k, v] of Object.entries(r.ships ?? {})) if (v) parts.push(`${v}× ${names[k]}`)
  if (r.chronit) parts.push(`⧗ ${r.chronit} Chronit`)
  return parts.join(' · ')
}
