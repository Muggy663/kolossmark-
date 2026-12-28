// Versteckte Hürden der Story, je Mission strukturiert (v0.104 r4).
// Eine Mission kann ein Ziel verlangen, das erst mit einer Kolossherz-Stufe, einem Gebäude, einem Tauchgang-Fortschritt usw. möglich wird.
// Hier steht je Mission, WELCHE Hürde das sein kann. Die Auswertung (ist sie gerade zu, und was sagt man dem Spieler?) steht in storyBlock.ts.
import type { BuildingKey } from './economy'
import type { FactionKey } from './factions'

export type Gate =
  /** Gebäude auf Stufe `level` bringen: Freischaltung, Kolossherz-Grenze, Voraussetzungen, Tiefenmarken (Kolossherz ab Stufe 8). */
  | { k: 'build'; key: BuildingKey; level: number }
  /** Funktion, die ein Mindest-Kolossherz braucht. */
  | { k: 'feature'; what: 'song' | 'weekly' | 'season' | 'berufung' }
  /** Eine Kolonie im Sprungtor-System zähmen: Kolonieplatz, freier Platz, Zähmen. */
  | { k: 'vorrhColony' }
  /** n Kolonien besitzen (mit Ersatzziel `altLevels` bei zu wenig Plätzen). */
  | { k: 'colonies'; n: number; altLevels: number }
  /** Kolonie auf Stufe `lv`: braucht mindestens den ersten Kolonieplatz. */
  | { k: 'colonyLv'; lv: number }
  /** n Außenposten betreiben. */
  | { k: 'outposts'; n: number }
  /** Außenposten auf zusammen `total` Stufen. */
  | { k: 'outpostLv'; total: number }
  /** Sprungtor nach Vorrh-12 (Warpkern 3, Kolossherz 3). */
  | { k: 'vorrh' }
  /** Wal der Stufe `level` besiegen (ab Stufe 10 hinter dem Tor). */
  | { k: 'wild'; level: number }
  /** Tauchgang: Kolossherz 4, Berufung, nur eine Tiefe nach der anderen. */
  | { k: 'dive'; depth: number }
  /** Uralte angreifen: Brutmutter ab Kolossherz 2, die anderen nur mit Herde. */
  | { k: 'boss'; n: number }
  /** Wellen des Piraten-Mutterschiffs: nur montags, höchstens 8 je Montag. */
  | { k: 'swarm'; n: number }
  /** Flottenausrüstung: Modulstufe braucht Brutwerft und Gen. */
  | { k: 'equip'; n: number }
  /** Ruf bei einer Fraktion. */
  | { k: 'rep'; f: FactionKey; lv: number }
  /** Monate mit Saison-Gold. */
  | { k: 'season'; n: number }
  /** Vollständige Relikte. */
  | { k: 'relics'; n: number }
  /** Leerenperlen. */
  | { k: 'perlen'; n: number }
  /** Sternenfahrer-Technik erforschen. */
  | { k: 'tech'; n: number }
  /** Leviathan-Brecher züchten. */
  | { k: 'leviathan'; n: number }

const B = (key: BuildingKey, level: number): Gate => ({ k: 'build', key, level })
const song: Gate = { k: 'feature', what: 'song' }
const weekly: Gate = { k: 'feature', what: 'weekly' }

/** Mission-ID → Hürden. Fehlt eine Mission, hat sie keine versteckte Hürde (oder nur die der Einweisung). */
export const STORY_GATES: Record<string, Gate[]> = {
  // Kapitel 2 bis 7
  s7: [{ k: 'boss', n: 1 }],
  s9: [B('heilnest', 1)],
  s12: [B('nervenzentrum', 5)],
  s13: [B('replikator', 1)],
  s14: [{ k: 'tech', n: 2 }],
  s15: [B('warpkern', 1)],
  s16: [B('traktor', 1)],
  s17: [B('subraum', 1)],
  s18: [B('holokammer', 1)],
  s19: [B('warpkern', 3)],
  s20: [{ k: 'vorrh' }],
  s21: [{ k: 'vorrhColony' }],
  s22: [{ k: 'feature', what: 'berufung' }],
  s23: [{ k: 'dive', depth: 1 }],
  s24: [{ k: 'dive', depth: 5 }],
  s26: [B('nervenzentrum', 9)],
  s28: [{ k: 'boss', n: 40 }],
  s29: [{ k: 'wild', level: 16 }],
  s30: [weekly],
  s31: [{ k: 'feature', what: 'season' }, { k: 'season', n: 1 }],
  s25: [{ k: 'dive', depth: 10 }],
  // Kapitel 8 bis 30
  c08_1: [B('nervenzentrum', 10)],
  c08_2: [song],
  c08_3: [B('hangar', 3)],
  c08_5: [{ k: 'wild', level: 18 }],
  c09_1: [{ k: 'tech', n: 20 }],
  c09_4: [{ k: 'equip', n: 12 }],
  c09_5: [{ k: 'boss', n: 60 }],
  c10_2: [{ k: 'outposts', n: 2 }],
  c10_4: [{ k: 'rep', f: 'nomaden', lv: 2 }],
  c10_5: [{ k: 'colonies', n: 3, altLevels: 9 }],
  c11_3: [{ k: 'wild', level: 22 }],
  c11_4: [{ k: 'swarm', n: 10 }],
  c12_1: [{ k: 'rep', f: 'sternenfahrer', lv: 2 }],
  c12_2: [song],
  c12_3: [weekly],
  c12_4: [B('nervenzentrum', 11)],
  c12_5: [B('subraum', 6)],
  c14_1: [B('deflektor', 6)],
  c14_2: [{ k: 'outpostLv', total: 15 }],
  c14_4: [{ k: 'colonyLv', lv: 8 }],
  c14_5: [{ k: 'rep', f: 'nomaden', lv: 3 }],
  c15_1: [B('warpkern', 9)],
  c15_2: [song],
  c15_3: [{ k: 'relics', n: 2 }],
  c15_4: [{ k: 'equip', n: 20 }],
  c16_1: [B('nervenzentrum', 12)],
  c16_2: [{ k: 'outposts', n: 3 }],
  c16_3: [{ k: 'perlen', n: 10 }],
  c16_4: [{ k: 'dive', depth: 16 }],
  c16_5: [{ k: 'wild', level: 26 }],
  c17_2: [{ k: 'leviathan', n: 3 }],
  c17_4: [{ k: 'wild', level: 28 }],
  c17_5: [{ k: 'swarm', n: 25 }],
  c18_1: [{ k: 'dive', depth: 18 }],
  c18_2: [{ k: 'relics', n: 3 }],
  c18_3: [song],
  c18_5: [{ k: 'boss', n: 130 }],
  c19_1: [{ k: 'outpostLv', total: 25 }],
  c19_3: [{ k: 'relics', n: 2 }],
  c20_1: [B('nervenzentrum', 13)],
  c20_3: [{ k: 'colonies', n: 4, altLevels: 20 }],
  c20_4: [{ k: 'wild', level: 30 }],
  c21_1: [{ k: 'dive', depth: 20 }],
  c21_2: [{ k: 'feature', what: 'season' }, { k: 'season', n: 2 }],
  c21_3: [weekly],
  c21_5: [{ k: 'wild', level: 32 }],
  c22_3: [{ k: 'dive', depth: 1 }],
  c22_4: [{ k: 'relics', n: 4 }],
  c22_5: [{ k: 'boss', n: 150 }],
  c23_2: [{ k: 'equip', n: 30 }],
  c23_3: [{ k: 'leviathan', n: 6 }],
  c24_1: [B('nervenzentrum', 14)],
  c24_2: [B('deflektor', 8)],
  c24_3: [B('warpkern', 12)],
  c24_4: [B('hangar', 8)],
  c25_1: [{ k: 'swarm', n: 50 }],
  c25_3: [{ k: 'wild', level: 36 }],
  c25_4: [{ k: 'relics', n: 5 }],
  c25_5: [{ k: 'relics', n: 3 }],
  c26_1: [{ k: 'dive', depth: 22 }],
  c26_2: [{ k: 'outpostLv', total: 30 }],
  c26_3: [{ k: 'colonyLv', lv: 12 }],
  c26_5: [{ k: 'boss', n: 180 }],
  c27_1: [{ k: 'feature', what: 'season' }, { k: 'season', n: 4 }],
  c27_3: [weekly],
  c27_4: [{ k: 'boss', n: 200 }],
  c27_5: [song],
  c28_2: [{ k: 'wild', level: 38 }],
  c28_4: [{ k: 'swarm', n: 70 }],
  c28_5: [{ k: 'boss', n: 250 }],
  c29_1: [{ k: 'relics', n: 3 }],
  c29_2: [{ k: 'dive', depth: 25 }],
  c29_3: [weekly],
  c29_5: [{ k: 'wild', level: 40 }],
  c30_1: [B('nervenzentrum', 15)],
  c30_3: [{ k: 'dive', depth: 26 }],
  c30_5: [{ k: 'equip', n: 40 }],
  c30_6: [{ k: 'boss', n: 300 }],
}
