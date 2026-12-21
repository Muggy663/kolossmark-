// Walzeichen: Beute aus dem Riss. Drei Plätze am Wal (Stirnplatte, Flankenzeichen, Herzkristall), je Platz ein Zeichen.
// Sie wirken nur in Tauchgängen (PvP und Raubzüge bleiben unberührt) und sind kontogebunden.
// Ein Fund ersetzt das Zeichen am Platz nur, wenn er seltener ist. Sonst wird er zu Tiefenmarken eingeschmolzen.
import { hashSeed } from './combat'

export type ZeichenSlot = 'stirn' | 'flanke' | 'herz'
export interface Zeichen { slot: ZeichenSlot; rarity: number; pct: number }
export type ZeichenSet = Partial<Record<ZeichenSlot, Zeichen>>
export const ZEICHEN_SLOTS: ZeichenSlot[] = ['stirn', 'flanke', 'herz']
export const SLOT_NAME: Record<ZeichenSlot, string> = { stirn: 'Stirnplatte', flanke: 'Flankenzeichen', herz: 'Herzkristall' }
export const SLOT_EFFECT: Record<ZeichenSlot, string> = { stirn: 'Angriff', flanke: 'Hülle', herz: 'Angriff und Hülle (je halb)' }
/** Seltenheit: Name, Farbe, Bonus in Prozent. */
export const RARITY = [
  { name: 'Grau', color: '#b8c0d8', pct: 2 },
  { name: 'Grün', color: '#7dffb0', pct: 4 },
  { name: 'Blau', color: '#6ab8ff', pct: 6 },
  { name: 'Lila', color: '#c08cff', pct: 9 },
  { name: 'Orange', color: '#ffb36a', pct: 12 },
]
/** Tiefenmarken für ein eingeschmolzenes Zeichen. */
export const ZEICHEN_SCRAP = [2, 4, 6, 10, 15]
/** Grundchance auf einen Fund nach einem Sieg, Pech-Schutz je Lauf ohne Fund. */
export const ZEICHEN_CHANCE = 0.45
export const ZEICHEN_PITY = 0.15

export const zeichenName = (z: Zeichen) => `${RARITY[z.rarity]?.name ?? ''} ${SLOT_NAME[z.slot]}`
/** Kampfwerte im Riss aus den angelegten Zeichen. */
export function zeichenMods(z: ZeichenSet | null | undefined): { hull: number; atk: number } {
  const p = (s: ZeichenSlot) => (z?.[s]?.pct ?? 0) / 100
  return { atk: 1 + p('stirn') + p('herz') / 2, hull: 1 + p('flanke') + p('herz') / 2 }
}
const rnd = (seed: string, i: number) => hashSeed(`${seed}:${i}`) / 4294967296
/** Fund nach einem gewonnenen Tauchgang (deterministisch aus dem Startwert). Tiefer = häufiger und seltener. */
export function rollZeichen(seed: string, depth: number, pity: number): Zeichen | null {
  const chance = Math.min(1, ZEICHEN_CHANCE + ZEICHEN_PITY * Math.max(0, pity) + 0.02 * Math.max(0, depth - 1))
  if (rnd(seed, 1) >= chance) return null
  const u = Math.pow(rnd(seed, 2), 1 / (1 + 0.15 * Math.max(0, depth - 1)))
  const rarity = u < 0.5 ? 0 : u < 0.8 ? 1 : u < 0.94 ? 2 : u < 0.99 ? 3 : 4
  const slot = ZEICHEN_SLOTS[Math.min(2, Math.floor(rnd(seed, 3) * 3))]
  return { slot, rarity, pct: RARITY[rarity].pct }
}
/** Ist der Fund besser als das angelegte Zeichen? */
export const zeichenBetter = (found: Zeichen, cur: Zeichen | null | undefined) => !cur || found.rarity > cur.rarity
