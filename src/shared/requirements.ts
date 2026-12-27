// Abhängigkeiten im Technologiebaum: Gebäudestufen, Gene und Einheiten setzen andere Gebäude und Gene voraus.
// Eine einzige deklarative Tabelle. Jede Regel heißt: [ab Zielstufe, benötigtes Gebäude oder Gen, benötigte Stufe].
// Gilt für mehrere Regeln derselben Voraussetzung, zählt die höchste anwendbare Stufe.
// Nur neue Ausbauten werden geprüft: Bereits Gebautes und Erforschtes bleibt immer stehen.
import { BUILDINGS, BUILDING_KEYS, type BuildingKey } from './economy'
import { GENES, type GeneKey, type Genes } from './genome'
import { UNITS, type UnitKey } from './units'

export type ReqKey = BuildingKey | GeneKey
type Rule = [from: number, key: ReqKey, level: number]
type Rules = Rule[]

/** Gebäude: Regeln je Zielstufe. */
export const BUILDING_RULES: Record<BuildingKey, Rules> = {
  erzbohrer: [[4, 'lager', 1], [5, 'lager', 2], [5, 'tiefbohrung', 1], [7, 'lager', 3], [8, 'kristallsieb', 5], [10, 'tiefbohrung', 2], [12, 'lager', 5], [12, 'werft', 4],
    [15, 'tiefbohrung', 4], [15, 'lager', 7], [18, 'asteroidenmagen', 1], [18, 'plasmazapfer', 10], [20, 'lager', 9], [20, 'genlabor', 8],
    [25, 'asteroidenmagen', 4], [25, 'hangar', 8], [25, 'lager', 12], [30, 'tiefbohrung', 8]],
  kristallsieb: [[5, 'lager', 2], [7, 'lager', 3], [8, 'erzbohrer', 6], [10, 'kristallsinn', 1], [12, 'lager', 5], [12, 'genlabor', 4],
    [15, 'kristallsinn', 3], [15, 'lager', 7], [15, 'sonar', 3], [18, 'subraum', 2], [20, 'lager', 9], [20, 'erzbohrer', 15], [25, 'kristallsinn', 6], [25, 'subraum', 5]],
  plasmazapfer: [[1, 'kristallsieb', 2], [4, 'erzbohrer', 4], [6, 'lager', 2], [8, 'plasmaader', 1], [8, 'genlabor', 3], [10, 'lager', 4],
    [12, 'plasmaader', 3], [12, 'erzbohrer', 10], [15, 'lager', 6], [15, 'genlabor', 6], [18, 'plasmaader', 5], [20, 'lager', 8], [20, 'subraum', 3],
    [25, 'plasmaader', 8], [25, 'warpkern', 5]],
  lager: [[2, 'kristallsieb', 2], [3, 'erzbohrer', 4], [4, 'erzbohrer', 5], [4, 'kristallsieb', 4], [6, 'plasmazapfer', 3], [6, 'frachtmagen', 1],
    [8, 'plasmazapfer', 6], [8, 'kristallsieb', 8], [10, 'frachtmagen', 3], [10, 'genlabor', 5], [12, 'plasmazapfer', 10], [12, 'hangar', 6],
    [14, 'erzbohrer', 12], [16, 'frachtmagen', 6], [16, 'subraum', 2]],
  nervenzentrum: [[3, 'erzbohrer', 3], [3, 'kristallsieb', 3], [4, 'lager', 2], [4, 'plasmazapfer', 2], [4, 'werft', 1], [5, 'lager', 3], [5, 'genlabor', 2], [5, 'werft', 2],
    [6, 'lager', 4], [6, 'plasmazapfer', 4], [6, 'genlabor', 3], [6, 'stoffwechsel', 2], [7, 'werft', 3], [7, 'lager', 5], [7, 'kristallsieb', 6],
    [8, 'genlabor', 4], [8, 'hangar', 2], [8, 'lager', 6], [8, 'baugedaechtnis', 2], [9, 'werft', 5], [9, 'sonar', 2], [9, 'tresor', 2],
    [10, 'genlabor', 5], [10, 'lager', 8], [10, 'plasmazapfer', 7], [10, 'baugedaechtnis', 4], [11, 'werft', 6], [11, 'erzbohrer', 10],
    [12, 'genlabor', 6], [12, 'lager', 9], [12, 'hangar', 5], [12, 'subraum', 3], [13, 'werft', 7], [13, 'heilnest', 4], [13, 'sonar', 4],
    [14, 'genlabor', 7], [14, 'lager', 10], [15, 'subraum', 4], [15, 'deflektor', 2], [16, 'werft', 8], [16, 'erzbohrer', 14],
    [18, 'genlabor', 8], [18, 'lager', 12], [20, 'werft', 10], [20, 'subraum', 6], [24, 'genlabor', 10], [24, 'werft', 12]],
  werft: [[1, 'erzbohrer', 2], [2, 'kristallsieb', 2], [3, 'lager', 1], [3, 'plasmazapfer', 2], [4, 'genlabor', 2], [4, 'lager', 2], [5, 'hangar', 2], [5, 'baugedaechtnis', 1],
    [6, 'plasmazapfer', 6], [6, 'genlabor', 3], [6, 'brutinstinkt', 2], [7, 'hangar', 4], [7, 'lager', 4], [8, 'hangar', 5], [8, 'warpkern', 3], [8, 'brutinstinkt', 4],
    [9, 'genlabor', 6], [9, 'holokammer', 2], [10, 'hangar', 7], [10, 'warpkern', 5], [10, 'holokammer', 4], [12, 'hangar', 9], [12, 'holokammer', 6], [12, 'brutkammern', 3],
    [15, 'hangar', 12], [15, 'warpkern', 8], [15, 'holokammer', 9], [15, 'genlabor', 10]],
  genlabor: [[1, 'plasmazapfer', 1], [2, 'kristallsieb', 3], [3, 'plasmazapfer', 3], [3, 'lager', 2], [4, 'kristallsieb', 6], [4, 'lager', 3],
    [5, 'lager', 4], [5, 'plasmazapfer', 5], [5, 'stoffwechsel', 2], [6, 'werft', 3], [6, 'sonar', 2], [7, 'stoffwechsel', 4], [7, 'lager', 5],
    [8, 'plasmazapfer', 8], [8, 'subraum', 2], [9, 'werft', 5], [9, 'lager', 6], [10, 'subraum', 4], [10, 'stoffwechsel', 6], [10, 'werft', 6],
    [12, 'subraum', 6], [12, 'lager', 8], [12, 'werft', 8], [15, 'subraum', 9], [15, 'werft', 10], [15, 'lager', 10]],
  heilnest: [[1, 'werft', 3], [1, 'genlabor', 1], [2, 'plasmazapfer', 4], [3, 'schildgewebe', 1], [4, 'genlabor', 4], [4, 'hangar', 3],
    [5, 'schildgewebe', 3], [5, 'tresor', 2], [6, 'genlabor', 6], [6, 'werft', 6], [6, 'schildgewebe', 5], [8, 'holokammer', 2], [8, 'wiederaufbau', 2],
    [10, 'werft', 9], [10, 'subraum', 4]],
  sonar: [[1, 'genlabor', 1], [2, 'kristallsieb', 3], [3, 'kristallsieb', 6], [3, 'spaehsinn', 1], [4, 'genlabor', 3], [4, 'spaehsinn', 2],
    [5, 'lager', 4], [5, 'schwarmsinn', 1], [6, 'genlabor', 5], [6, 'spaehsinn', 4], [8, 'subraum', 3], [8, 'schwarmsinn', 3],
    [10, 'subraum', 5], [10, 'spaehsinn', 7], [10, 'genlabor', 8], [12, 'warpkern', 6], [12, 'subraum', 7]],
  tresor: [[1, 'lager', 1], [1, 'kristallsieb', 3], [3, 'werft', 1], [5, 'plasmazapfer', 4], [6, 'werft', 3], [8, 'genlabor', 5], [8, 'hangar', 4],
    [10, 'werft', 6], [10, 'deflektor', 1], [12, 'werft', 8], [12, 'deflektor', 3],
    // Der Tresor wächst mit dem Frachtgewölbe: Stufe n braucht Lager n−2.
    [3, 'lager', 1], [4, 'lager', 2], [5, 'lager', 3], [6, 'lager', 4], [7, 'lager', 5], [8, 'lager', 6], [9, 'lager', 7], [10, 'lager', 8], [11, 'lager', 9], [12, 'lager', 10],
    [13, 'lager', 11], [14, 'lager', 12], [15, 'lager', 13]],
  hangar: [[1, 'werft', 1], [2, 'lager', 1], [3, 'lager', 2], [3, 'plasmazapfer', 2], [4, 'werft', 2], [4, 'lager', 2], [6, 'lager', 3], [6, 'werft', 3],
    [8, 'werft', 4], [8, 'lager', 5], [10, 'werft', 5], [10, 'lager', 6], [10, 'frachtmagen', 2], [12, 'werft', 6], [12, 'genlabor', 5],
    [14, 'werft', 7], [14, 'lager', 8], [16, 'werft', 8], [16, 'traktor', 3], [20, 'werft', 10], [20, 'holokammer', 4]],
  replikator: [[1, 'kristallsieb', 5], [1, 'genlabor', 2], [2, 'plasmazapfer', 4], [3, 'lager', 3], [3, 'warpfeld', 1], [5, 'plasmazapfer', 6], [5, 'replikatormatrix', 1],
    [7, 'replikatormatrix', 3], [7, 'genlabor', 6], [9, 'replikatormatrix', 5], [9, 'subraum', 3]],
  traktor: [[1, 'lager', 3], [1, 'werft', 3], [3, 'frachtmagen', 2], [5, 'replikator', 3], [5, 'traktorfokus', 1], [7, 'frachtmagen', 4], [7, 'hangar', 6],
    [9, 'replikator', 5], [9, 'traktorfokus', 3], [11, 'lager', 9], [11, 'frachtmagen', 7], [13, 'replikator', 7], [13, 'traktorfokus', 5],
    [15, 'hangar', 12], [15, 'replikator', 9], [15, 'traktorfokus', 7]],
  warpkern: [[1, 'plasmazapfer', 5], [1, 'werft', 3], [2, 'genlabor', 3], [3, 'warpfeld', 1], [4, 'lager', 4], [5, 'subraum', 3], [5, 'warpfeld', 2],
    [7, 'plasmazapfer', 8], [7, 'sternenstrom', 3], [9, 'subraum', 5], [9, 'warpfeld', 4], [9, 'sonar', 5],
    [11, 'plasmazapfer', 12], [11, 'transwarp', 1], [13, 'subraum', 7], [13, 'transwarp', 3], [15, 'subraum', 9], [15, 'transwarp', 5]],
  subraum: [[1, 'sonar', 2], [1, 'genlabor', 3], [2, 'kristallsieb', 8], [3, 'schwarmsinn', 2], [4, 'lager', 5], [5, 'warpkern', 4], [5, 'spaehsinn', 3],
    [7, 'warpkern', 6], [7, 'sonar', 5], [9, 'warpkern', 8], [9, 'genlabor', 8], [11, 'warpkern', 10], [11, 'sonar', 8]],
  deflektor: [[1, 'lager', 4], [1, 'warpkern', 2], [2, 'tresor', 3], [2, 'schildharmonik', 1], [3, 'tresor', 4], [4, 'heilnest', 3], [5, 'sonar', 4], [5, 'schildharmonik', 3],
    [6, 'tresor', 6], [6, 'warpkern', 6], [8, 'schildharmonik', 5], [8, 'tresor', 8], [8, 'heilnest', 6]],
  holokammer: [[1, 'werft', 4], [1, 'subraum', 2], [2, 'hangar', 5], [2, 'brutinstinkt', 3], [3, 'genlabor', 6], [4, 'hangar', 6], [5, 'heilnest', 4], [5, 'brutkammern', 1],
    [7, 'werft', 8], [7, 'brutkammern', 3], [9, 'warpkern', 7], [9, 'brutkammern', 5], [11, 'werft', 10], [11, 'phaser', 3], [12, 'werft', 12]],
}

/** Gene: Regeln je Zielstufe (zusätzlich zur Vorstufe im Forschungsbaum, die `GENES[g].requires` liefert). */
export const GENE_RULES: Record<GeneKey, Rules> = {
  stoffwechsel: [[1, 'genlabor', 1], [3, 'erzbohrer', 3], [5, 'lager', 3], [5, 'kristallsieb', 4], [7, 'genlabor', 4], [7, 'plasmazapfer', 5], [10, 'lager', 5], [10, 'erzbohrer', 8],
    [13, 'plasmazapfer', 9], [13, 'lager', 7], [16, 'lager', 9], [16, 'subraum', 2], [19, 'lager', 11], [19, 'subraum', 4]],
  tiefbohrung: [[1, 'erzbohrer', 4], [3, 'lager', 2], [5, 'erzbohrer', 6], [5, 'genlabor', 3], [8, 'erzbohrer', 9], [8, 'lager', 4], [11, 'erzbohrer', 12], [11, 'lager', 6], [14, 'erzbohrer', 16], [14, 'lager', 8]],
  kristallsinn: [[1, 'kristallsieb', 4], [3, 'lager', 2], [5, 'kristallsieb', 6], [5, 'genlabor', 3], [8, 'kristallsieb', 9], [8, 'lager', 4], [11, 'kristallsieb', 12], [11, 'lager', 6], [14, 'kristallsieb', 16], [14, 'lager', 8]],
  plasmaader: [[1, 'plasmazapfer', 3], [3, 'lager', 2], [5, 'plasmazapfer', 6], [5, 'genlabor', 3], [8, 'plasmazapfer', 9], [8, 'lager', 4], [11, 'plasmazapfer', 12], [11, 'lager', 6], [14, 'plasmazapfer', 16], [14, 'lager', 8]],
  asteroidenmagen: [[1, 'erzbohrer', 8], [1, 'kristallsieb', 6], [4, 'lager', 5], [4, 'genlabor', 4], [7, 'erzbohrer', 12], [7, 'lager', 7], [10, 'erzbohrer', 16], [10, 'subraum', 3], [13, 'erzbohrer', 20], [13, 'subraum', 5]],
  baugedaechtnis: [[1, 'genlabor', 1], [3, 'lager', 2], [5, 'genlabor', 3], [5, 'werft', 2], [7, 'nervenzentrum', 5], [7, 'lager', 5], [9, 'nervenzentrum', 8], [9, 'genlabor', 6]],
  brutinstinkt: [[1, 'werft', 2], [3, 'werft', 3], [5, 'werft', 4], [5, 'genlabor', 3], [7, 'werft', 6], [7, 'hangar', 4], [9, 'werft', 8], [9, 'holokammer', 1],
    [11, 'werft', 10], [11, 'holokammer', 4], [13, 'werft', 12], [13, 'holokammer', 7]],
  brutkammern: [[1, 'werft', 6], [1, 'hangar', 4], [4, 'werft', 8], [4, 'holokammer', 2], [7, 'werft', 10], [7, 'holokammer', 5], [10, 'werft', 12], [10, 'holokammer', 8], [13, 'werft', 14], [13, 'holokammer', 10]],
  frachtmagen: [[1, 'lager', 2], [3, 'lager', 4], [3, 'plasmazapfer', 4], [5, 'lager', 6], [5, 'genlabor', 3], [7, 'lager', 8], [7, 'hangar', 6], [9, 'lager', 10], [9, 'traktor', 2]],
  panzerhaut: [[3, 'werft', 2], [5, 'werft', 3], [5, 'genlabor', 3], [7, 'werft', 5], [9, 'werft', 7], [9, 'genlabor', 5], [9, 'heilnest', 2], [12, 'werft', 9], [12, 'heilnest', 5], [14, 'werft', 11], [14, 'heilnest', 7]],
  klingenkiefer: [[1, 'werft', 2], [3, 'werft', 3], [5, 'werft', 4], [5, 'genlabor', 3], [8, 'werft', 6], [8, 'plasmazapfer', 8], [11, 'werft', 8], [11, 'genlabor', 6], [14, 'werft', 10], [14, 'genlabor', 8]],
  schildgewebe: [[1, 'werft', 2], [3, 'werft', 3], [4, 'heilnest', 1], [6, 'genlabor', 4], [6, 'heilnest', 2], [9, 'werft', 6], [9, 'heilnest', 4], [12, 'werft', 9], [12, 'heilnest', 6]],
  titanpanzer: [[1, 'werft', 5], [1, 'heilnest', 2], [4, 'werft', 7], [4, 'genlabor', 5], [7, 'werft', 9], [7, 'heilnest', 5], [10, 'werft', 11], [10, 'heilnest', 7], [13, 'werft', 13], [13, 'heilnest', 9]],
  sternenstrom: [[3, 'kristallsieb', 4], [5, 'genlabor', 3], [5, 'sonar', 1], [7, 'genlabor', 4], [7, 'sonar', 3], [10, 'sonar', 5], [10, 'warpkern', 2], [13, 'sonar', 7], [13, 'warpkern', 5]],
  spaehsinn: [[1, 'sonar', 1], [3, 'sonar', 2], [5, 'sonar', 4], [5, 'genlabor', 3], [8, 'sonar', 6], [8, 'subraum', 1], [10, 'subraum', 3]],
  schwarmsinn: [[1, 'sonar', 1], [3, 'sonar', 3], [3, 'genlabor', 3], [5, 'sonar', 5], [5, 'nervenzentrum', 4], [8, 'sonar', 7], [8, 'nervenzentrum', 6]],
  sturmhaut: [[1, 'lager', 3], [3, 'tresor', 2], [3, 'sonar', 3], [5, 'tresor', 4], [5, 'deflektor', 1], [7, 'tresor', 6], [7, 'deflektor', 2]],
  sternensegel: [[1, 'warpkern', 1], [1, 'werft', 4], [4, 'warpkern', 3], [4, 'sonar', 4], [7, 'warpkern', 6], [7, 'subraum', 4], [10, 'warpkern', 9], [10, 'subraum', 6], [13, 'warpkern', 12], [13, 'subraum', 8]],
  warpfeld: [[1, 'genlabor', 3], [1, 'sonar', 1], [1, 'plasmazapfer', 5], [3, 'warpkern', 1], [5, 'warpkern', 3], [5, 'subraum', 1], [7, 'warpkern', 5], [7, 'subraum', 3],
    [10, 'warpkern', 8], [10, 'subraum', 5], [13, 'warpkern', 11], [13, 'subraum', 7]],
  phaser: [[1, 'werft', 4], [1, 'genlabor', 4], [4, 'werft', 6], [4, 'warpkern', 2], [7, 'werft', 8], [7, 'warpkern', 5], [10, 'werft', 10], [10, 'warpkern', 8], [13, 'werft', 12], [13, 'warpkern', 11]],
  schildharmonik: [[1, 'heilnest', 1], [1, 'genlabor', 4], [4, 'deflektor', 1], [4, 'heilnest', 3], [7, 'deflektor', 3], [7, 'heilnest', 5], [10, 'deflektor', 5], [10, 'heilnest', 7], [13, 'deflektor', 7], [13, 'heilnest', 9]],
  replikatormatrix: [[1, 'replikator', 1], [3, 'replikator', 3], [3, 'genlabor', 4], [5, 'replikator', 5], [5, 'subraum', 2], [7, 'replikator', 7], [7, 'subraum', 4], [9, 'replikator', 9], [9, 'subraum', 6]],
  traktorfokus: [[1, 'traktor', 1], [3, 'traktor', 3], [3, 'replikator', 3], [5, 'traktor', 5], [5, 'frachtmagen', 4], [7, 'traktor', 7], [7, 'frachtmagen', 6], [9, 'traktor', 9], [9, 'frachtmagen', 8]],
  transwarp: [[1, 'warpkern', 5], [1, 'subraum', 3], [4, 'warpkern', 8], [4, 'sonar', 6], [7, 'warpkern', 10], [7, 'subraum', 6], [10, 'warpkern', 12], [10, 'subraum', 8], [13, 'warpkern', 14], [13, 'subraum', 10]],
  bollwerk: [[1, 'werft', 1], [3, 'werft', 3], [3, 'genlabor', 2], [5, 'werft', 4], [5, 'genlabor', 3], [7, 'werft', 6], [7, 'genlabor', 4], [7, 'tresor', 2], [9, 'werft', 8], [9, 'tresor', 4], [12, 'werft', 10], [12, 'tresor', 6]],
  stachelgift: [[1, 'werft', 2], [3, 'werft', 3], [5, 'werft', 5], [5, 'plasmazapfer', 6], [8, 'werft', 7], [8, 'plasmazapfer', 9], [11, 'werft', 9], [11, 'plasmazapfer', 12], [14, 'werft', 11], [14, 'plasmazapfer', 15]],
  wiederaufbau: [[1, 'werft', 3], [1, 'heilnest', 1], [3, 'heilnest', 2], [3, 'tresor', 2], [5, 'heilnest', 4], [5, 'werft', 6], [7, 'heilnest', 6], [7, 'werft', 8], [9, 'heilnest', 8], [9, 'werft', 10]],
  festung: [[1, 'werft', 5], [1, 'tresor', 3], [4, 'werft', 7], [4, 'tresor', 5], [7, 'werft', 9], [7, 'tresor', 7], [7, 'deflektor', 2], [10, 'werft', 11], [10, 'tresor', 9], [10, 'deflektor', 4],
    [13, 'werft', 13], [13, 'tresor', 11], [13, 'deflektor', 6]],
}

/** Einheiten: zusätzlich zur Werftstufe und zum Gen aus `UNITS` (Brutwerft-Stufe und Gen stehen dort). */
export const UNIT_RULES: Partial<Record<UnitKey, [ReqKey, number][]>> = {
  wespe: [['plasmazapfer', 2]],
  lanze: [['plasmazapfer', 3], ['panzerhaut', 1]],
  rochen: [['hangar', 2], ['plasmazapfer', 5]],
  tragwal: [['hangar', 4], ['frachtmagen', 2]],
  leviathan: [['hangar', 8], ['heilnest', 3], ['klingenkiefer', 4], ['warpkern', 2]],
  nessel: [['lager', 2]],
  membran: [['lager', 3], ['schildgewebe', 1]],
  plasmawerfer: [['plasmazapfer', 5], ['bollwerk', 1]],
  sporenkanone: [['bollwerk', 3], ['plasmazapfer', 8], ['stachelgift', 2]],
}

export type ReqTarget =
  | { kind: 'building'; key: BuildingKey; level: number }
  | { kind: 'gene'; key: GeneKey; level: number }
  | { kind: 'unit'; key: UnitKey }

export interface Req { key: ReqKey; level: number }
export interface ReqCheck extends Req {
  kind: 'building' | 'gene'
  name: string
  have: number
  ok: boolean
}
export interface ReqState { buildings: Partial<Record<BuildingKey, number>>; genes: Partial<Genes> }

export const isGeneKey = (k: string): k is GeneKey => k in GENES

function collect(rules: Rules, level: number, into: Map<ReqKey, number>) {
  for (const [from, key, lv] of rules) if (level >= from && lv > (into.get(key) ?? 0)) into.set(key, lv)
}

/** Alle Voraussetzungen eines Ziels (ohne die schon vorhandenen Grundregeln wie Kolossherz-Stufe oder Genlabor-Grenze). */
export function requirementList(t: ReqTarget): Req[] {
  const m = new Map<ReqKey, number>()
  if (t.kind === 'building') collect(BUILDING_RULES[t.key] ?? [], t.level, m)
  else if (t.kind === 'gene') {
    const tree = GENES[t.key]?.requires
    if (tree) m.set(tree.gene, tree.level)
    collect(GENE_RULES[t.key] ?? [], t.level, m)
    // Eine Voraussetzung auf sich selbst ist keine (z. B. Tresor-Regeln).
    m.delete(t.key)
  } else for (const [key, level] of UNIT_RULES[t.key] ?? []) m.set(key, level)
  if (t.kind === 'building') m.delete(t.key)
  return [...m].map(([key, level]) => ({ key, level })).sort((a, b) => Number(isGeneKey(a.key)) - Number(isGeneKey(b.key)))
}

export const reqName = (key: ReqKey): string => isGeneKey(key) ? GENES[key].name : BUILDINGS[key].name
const have = (s: ReqState, key: ReqKey) => (isGeneKey(key) ? s.genes[key] : s.buildings[key]) ?? 0

/** Prüft ein Ziel. `missing` enthält nur die fehlenden Voraussetzungen, `all` alle (für die Anzeige). */
export function requirementsMet(state: ReqState, t: ReqTarget): { ok: boolean; missing: ReqCheck[]; all: ReqCheck[] } {
  const all: ReqCheck[] = requirementList(t).map((r) => {
    const h = have(state, r.key)
    return { ...r, kind: isGeneKey(r.key) ? 'gene' : 'building', name: reqName(r.key), have: h, ok: h >= r.level }
  })
  const missing = all.filter((r) => !r.ok)
  return { ok: missing.length === 0, missing, all }
}

/** Erster Schritt des Wegs zum Ziel (oder null, wenn nichts fehlt). Für Hinweise wie „Als Nächstes: Lager 2“. */
export const nextStep = (state: ReqState, t: ReqTarget): ChainStep | null => requirementChain(state, t)[0] ?? null
/** Kurzer Text für einen Schritt: „Lagerhalle 1 → 3“. */
export const stepText = (s: Pick<ChainStep, 'name' | 'from' | 'to'>) => `${s.name} ${s.from} → ${s.to}`
/** Lesbarer Text für Fehlermeldungen: „Frachtgewölbe Stufe 3, Tiefbohrung Stufe 1“. */
export const missingText = (missing: Pick<ReqCheck, 'name' | 'level'>[]) => missing.map((m) => `${m.name} Stufe ${m.level}`).join(', ')

/** Deutsche Meldung für den Server. */
export function requirementMessage(what: string, missing: Pick<ReqCheck, 'name' | 'level'>[]) {
  return `Voraussetzung fehlt für ${what}: ${missingText(missing)}.`
}

export const buildingTarget = (key: BuildingKey, level: number): ReqTarget => ({ kind: 'building', key, level })
export const geneTarget = (key: GeneKey, level: number): ReqTarget => ({ kind: 'gene', key, level })
/** Ein Schritt auf dem Weg zum Ziel: `key` von Stufe `from` auf `to` bringen. */
export interface ChainStep { kind: 'building' | 'gene'; key: ReqKey; name: string; from: number; to: number }
/**
 * „Weg zum Ziel“: die vollständige Kette aller fehlenden Voraussetzungen, rekursiv und in der Reihenfolge, in der man sie abarbeitet
 * (zuerst der erste Eintrag). Stufe für Stufe simuliert, damit gegenseitige Abhängigkeiten (Lager 2 ↔ Erzbohrer 4) sauber aufgehen.
 * Das Ziel selbst steht nicht in der Liste. Grundregeln wie Kolossherz-Grenze oder Genlabor-Grenze sind nicht enthalten.
 */
export function requirementChain(state: ReqState, t: ReqTarget, maxSteps = 200): ChainStep[] {
  const sim: ReqState = { buildings: { ...state.buildings }, genes: { ...state.genes } }
  const steps: ChainStep[] = []
  const busy = new Set<string>()
  const lvl = (k: ReqKey) => have(sim, k)
  const set = (k: ReqKey, v: number) => { if (isGeneKey(k)) sim.genes[k] = v; else sim.buildings[k] = v }
  const direct = (tt: ReqTarget): Req[] => {
    const l = requirementList(tt)
    if (tt.kind === 'unit') {
      const u = UNITS[tt.key]
      if (u?.werft > 0) l.push({ key: 'werft', level: u.werft })
      if (u?.gene && isGeneKey(u.gene.key)) l.push({ key: u.gene.key, level: u.gene.level })
    }
    return l
  }
  const plan = (key: ReqKey, level: number, depth: number) => {
    if (lvl(key) >= level || steps.length >= maxSteps || depth > 30) return
    const id = `${key}:${level}`
    if (busy.has(id)) return
    busy.add(id)
    for (let lv = lvl(key) + 1; lv <= level; lv++) {
      for (const r of requirementList(isGeneKey(key) ? geneTarget(key, lv) : buildingTarget(key, lv))) plan(r.key, r.level, depth + 1)
      if (lvl(key) >= lv) continue
      const from = lvl(key)
      set(key, lv)
      const last = steps[steps.length - 1]
      if (last && last.key === key) last.to = lv
      else steps.push({ kind: isGeneKey(key) ? 'gene' : 'building', key, name: reqName(key), from, to: lv })
    }
    busy.delete(id)
  }
  for (const r of direct(t)) plan(r.key, r.level, 0)
  return steps
}
export const unitTarget = (key: UnitKey): ReqTarget => ({ kind: 'unit', key })

/** Anzahl aller Regeln (für Tests und Statistik). */
export const ruleCount = () => BUILDING_KEYS.reduce((n, b) => n + BUILDING_RULES[b].length, 0)
  + Object.values(GENE_RULES).reduce((n, r) => n + r.length, 0)
  + Object.values(UNIT_RULES).reduce((n, r) => n + (r?.length ?? 0), 0)
