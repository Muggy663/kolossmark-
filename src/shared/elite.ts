// Elite-Wale: Jeden Tag sind einige wilde Wale „Elite“. Sie sind zäher oder wütender, zahlen dafür das Mehrfache an Beute und lassen mit höherer Chance Relikt-Fragmente fallen.
// Die Auswahl hängt nur vom Wal und vom Tag ab (kein Speicherplatz), alle Spieler sehen dieselben Elite-Wale.
import { hashSeed } from './combat'
export type EliteId = 'gepanzert' | 'rasend' | 'schildwall' | 'hortwache'
export interface EliteRule { id: EliteId; name: string; desc: string; hull: number; attack: number; shield: number; loot: number }
export const ELITE: Record<EliteId, EliteRule> = {
  gepanzert: { id: 'gepanzert', name: 'Gepanzert', desc: 'Hülle ×1,8, Angriff ×1,2', hull: 1.8, attack: 1.2, shield: 1, loot: 2.5 },
  rasend: { id: 'rasend', name: 'Rasend', desc: 'Angriff ×1,8, Hülle ×1,2', hull: 1.2, attack: 1.8, shield: 1, loot: 2.5 },
  schildwall: { id: 'schildwall', name: 'Schildwall', desc: 'Schilde ×2, Hülle ×1,3', hull: 1.3, attack: 1.1, shield: 2, loot: 3 },
  hortwache: { id: 'hortwache', name: 'Hortwächter', desc: 'Hülle und Angriff ×1,4, hütet einen großen Hort', hull: 1.4, attack: 1.4, shield: 1, loot: 4 },
}
const IDS = Object.keys(ELITE) as EliteId[]
/** So viele Wale sind pro Tag Elite (aus allen wilden Walen). */
export const ELITE_PER_DAY = 6
/** Fragment-Chance bei einem Sieg über einen Elite-Wal (sonst 6 %). */
export const ELITE_FRAGMENT_CHANCE = 0.3
/** Die Elite-Wale eines Tages (day = „2026-12-19“) und ihre Regel. */
export function eliteToday(day: string, whaleIds: string[]): Map<string, EliteRule> {
  const ranked = [...whaleIds].sort((a, b) => hashSeed(a + day) - hashSeed(b + day) || (a < b ? -1 : 1)).slice(0, ELITE_PER_DAY)
  return new Map(ranked.map((id, i) => [id, ELITE[IDS[hashSeed(id + day + 'r') % IDS.length]] ?? ELITE[IDS[i % IDS.length]]]))
}
