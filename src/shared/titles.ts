// Ehrentitel: rein kosmetisch. Man verdient sie durch Taten und trägt einen davon sichtbar auf der Karte.
import type { QuestContext } from './quests'
import { TECH_BUILDINGS } from './economy'
import { WINTER_YEAR, WINTER_STAT, WINTER_GOALS } from './winter'
import { WIPE_TITLE_STAT } from './wipe'
import { TITLES_Q7 } from './content103q7'
import { TITLES_R7 } from './content104r7'

export interface TitleDef { id: string; name: string; desc: string; progress: (c: QuestContext) => [number, number] }
const n = (v: number | undefined, goal: number): [number, number] => [Math.min(v ?? 0, goal), goal]
const geneSum = (c: QuestContext) => Object.values(c.s.genes ?? {}).reduce((a, b) => a + (b ?? 0), 0)

export const TITLES: TitleDef[] = [
  { id: 'jaeger', name: 'Jäger der Leere', desc: '25 Raubzüge gewonnen', progress: (c) => n(c.stats.raidsWon, 25) },
  { id: 'schrecken', name: 'Schrecken von Seraph', desc: '150 Raubzüge gewonnen', progress: (c) => n(c.stats.raidsWon, 150) },
  { id: 'piratenschreck', name: 'Piratenschreck', desc: '10 Piratenüberfälle abgewehrt', progress: (c) => n(c.stats.piratesRepelled, 10) },
  { id: 'schwarmbrecher', name: 'Schwarmbrecher', desc: '15 Wellen des Piraten-Mutterschiffs besiegt', progress: (c) => n(c.stats.swarmWins, 15) },
  { id: 'gigantentoeter', name: 'Gigantentöter', desc: '20 Angriffe auf Uralte', progress: (c) => n(c.stats.bossHits, 20) },
  { id: 'torgaenger', name: 'Torgänger', desc: '10 Siege in Vorrh-12', progress: (c) => n(c.stats.vorrhRaids, 10) },
  { id: 'kolonist', name: 'Kolossflüsterer', desc: '3 Kolonien gezähmt', progress: (c) => n(c.s.colonies?.length, 3) },
  { id: 'baumeister', name: 'Baumeister', desc: 'Kolossherz Stufe 10', progress: (c) => n(c.s.buildings.nervenzentrum, 10) },
  { id: 'genforscher', name: 'Genweber', desc: '60 Genstufen erforscht', progress: (c) => n(geneSum(c), 60) },
  { id: 'sternenfahrer', name: 'Sternenfahrer', desc: 'Alle sechs Technik-Gebäude errichtet', progress: (c) => n(TECH_BUILDINGS.filter((b) => (c.s.buildings[b] ?? 0) > 0).length, TECH_BUILDINGS.length) },
  { id: 'haendler', name: 'Nomadenfreund', desc: '50-mal mit den Nomaden gehandelt', progress: (c) => n(c.stats.trades, 50) },
  { id: 'spaeher', name: 'Schattenauge', desc: '50 Spionageflüge', progress: (c) => n(c.stats.scouts, 50) },
  { id: 'entdecker', name: 'Leerenwanderer', desc: '30 Expeditionen abgeschlossen', progress: (c) => n(c.stats.expeditions, 30) },
  { id: 'beschuetzer', name: 'Schild der Herde', desc: '20-mal Verbündete verstärkt', progress: (c) => n(c.stats.defends, 20) },
  { id: 'phoenix', name: 'Phönix der Leere', desc: 'Einmal wiedergeboren', progress: (c) => n(c.stats.rebirths, 1) },
  { id: 'turm25', name: 'Turmstürmer', desc: 'Etage 25 im Leerenturm bezwungen', progress: (c) => n(c.stats.towerFloor, 25) },
  { id: 'turm50', name: 'Herr des Leerenturms', desc: 'Etage 50 im Leerenturm bezwungen', progress: (c) => n(c.stats.towerFloor, 50) },
  { id: 'tiefenlaeufer', name: 'Tiefenläufer', desc: 'Die Prüfung im Riss bestanden', progress: (c) => n(c.stats.diveBest, 1) },
  { id: 'tiefenmeister', name: 'Tiefenmeister', desc: 'Tiefe 5 im Riss erreicht', progress: (c) => n(c.stats.diveBest, 5) },
  { id: 'tiefenherr', name: 'Herr der Tiefe', desc: 'Tiefe 10 im Riss erreicht', progress: (c) => n(c.stats.diveBest, 10) },
  { id: 'kriegsherr', name: 'Kriegsherr', desc: '25 Kommandanten besiegt', progress: (c) => n(c.stats.pvpWon, 25) },
  { id: 'bahnwaechter', name: 'Wächter der Bahnen', desc: '5 Angriffe unterwegs abgefangen und vernichtet', progress: (c) => n(c.stats.intercepts, 5) },
  { id: 'saisonheld', name: 'Held der Saison', desc: 'In einem Monat alle Saisonziele auf Gold gebracht', progress: (c) => n(c.stats.seasonsGold, 1) },
  { id: 'lichterwal', name: 'Lichterwal', desc: `${WINTER_GOALS[2]} Winterlichter im Sternenwinter ${WINTER_YEAR}/${String(WINTER_YEAR + 1).slice(2)} gefangen`, progress: (c) => n(c.stats[WINTER_STAT], WINTER_GOALS[2]) },
  { id: 'tiefengefaehrte', name: 'Tiefengefährte', desc: '10-mal als Echo im Tauchgang der Herde mitgekämpft', progress: (c) => n(c.stats.diveAssists, 10) },
]
TITLES.push({ id: 'pionier', name: 'Pionier', desc: 'Beim Wipe zum neuen Zeitalter dabei (31.12.2026)', progress: (c) => n(c.stats[WIPE_TITLE_STAT], 1) })
TITLES.push(...TITLES_Q7)
TITLES.push(...TITLES_R7)
export const TITLE_BY_ID = new Map(TITLES.map((t) => [t.id, t]))
export const titleEarned = (t: TitleDef, c: QuestContext) => { const [a, b] = t.progress(c); return a >= b }
