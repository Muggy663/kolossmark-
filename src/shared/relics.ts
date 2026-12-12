// Relikte: Puzzles aus 6 Fragmenten. Fragmente findet man bei Raubzügen, Expeditionen und im Minispiel,
// doppelte tauscht man auf dem Spielermarkt. Ein vollständiges Relikt gibt dem eigenen Koloss einen dauerhaften Bonus.
import { hashSeed } from './combat'

export type RelicKey = 'gesang' | 'sternkarte' | 'urpanzer' | 'zeitkristall' | 'brutsamen'
export interface RelicDef { key: RelicKey; name: string; icon: string; lore: string; bonus: string; pieces: string[] }
export const RELIC_PIECES = 6
export const RELICS: Record<RelicKey, RelicDef> = {
  gesang: { key: 'gesang', name: 'Gesang der Ahnen', icon: '🎶', lore: 'Ein Lied, das die ersten Kolosse sangen. Wer es kennt, wächst schneller.', bonus: '+6 % Produktion',
    pieces: ['Erste Strophe', 'Zweite Strophe', 'Refrain', 'Tiefer Ton', 'Hoher Ton', 'Schlussakkord'] },
  sternkarte: { key: 'sternkarte', name: 'Uralte Sternkarte', icon: '🗺', lore: 'Strömungen, die keine Flotte je kartiert hat.', bonus: '+10 % Flottentempo',
    pieces: ['Nordrand', 'Südrand', 'Ostflügel', 'Westflügel', 'Zentrum', 'Legende'] },
  urpanzer: { key: 'urpanzer', name: 'Urpanzer', icon: '🛡', lore: 'Schuppen eines Kolosses aus der Zeit vor den Sternen.', bonus: '+10 % Hülle aller Einheiten',
    pieces: ['Rückenschuppe', 'Bauchschuppe', 'Flossenplatte', 'Kopfschild', 'Schwanzring', 'Kernplatte'] },
  zeitkristall: { key: 'zeitkristall', name: 'Zeitkristall', icon: '⏳', lore: 'In ihm läuft die Zeit ein wenig schneller.', bonus: '−10 % Bauzeit',
    pieces: ['Splitter α', 'Splitter β', 'Splitter γ', 'Splitter δ', 'Splitter ε', 'Herzsplitter'] },
  brutsamen: { key: 'brutsamen', name: 'Brutsamen', icon: '🥚', lore: 'Der Same, aus dem einst ganze Schwärme schlüpften.', bonus: '−10 % Zuchtzeit',
    pieces: ['Hülle', 'Dotter', 'Keim', 'Ader', 'Schale', 'Funke'] },
}
export const RELIC_KEYS = Object.keys(RELICS) as RelicKey[]
export type FragmentKey = `frag:${RelicKey}:${number}`
export const fragKey = (r: RelicKey, n: number) => `frag:${r}:${n}` as FragmentKey
export function parseFrag(k: string): { relic: RelicKey; n: number } | null {
  const m = /^frag:([a-z]+):([1-6])$/.exec(k)
  return m && (RELIC_KEYS as string[]).includes(m[1]) ? { relic: m[1] as RelicKey, n: Number(m[2]) } : null
}
export const fragName = (k: string) => { const p = parseFrag(k); return p ? `${RELICS[p.relic].icon} ${RELICS[p.relic].pieces[p.n - 1]}` : k }

/** Zufälliges Fragment aus einem Seed. Das 6. Teil jedes Relikts ist seltener (halbe Chance). */
export function rollFragment(seed: string, chance: number): FragmentKey | null {
  const h = hashSeed(seed + ':frag')
  if ((h % 1000) / 1000 >= chance) return null
  const relic = RELIC_KEYS[(h >>> 10) % RELIC_KEYS.length]
  const r = ((h >>> 16) % 11)       // 0..10: Teile 1–5 je 2/11, Teil 6 nur 1/11
  return fragKey(relic, r >= 10 ? 6 : Math.floor(r / 2) + 1)
}
export const hasAllPieces = (frags: Record<string, number> | undefined, r: RelicKey) =>
  Array.from({ length: RELIC_PIECES }, (_, i) => (frags?.[fragKey(r, i + 1)] ?? 0) > 0).every(Boolean)

// Boni
const has = (relics: string[] | undefined, r: RelicKey) => !!relics?.includes(r)
export const relicProd = (r?: string[]) => has(r, 'gesang') ? 1.06 : 1
export const relicSpeed = (r?: string[]) => has(r, 'sternkarte') ? 1.1 : 1
export const relicHull = (r?: string[]) => has(r, 'urpanzer') ? 1.1 : 1
export const relicBuild = (r?: string[]) => has(r, 'zeitkristall') ? 0.9 : 1
export const relicBreed = (r?: string[]) => has(r, 'brutsamen') ? 0.9 : 1
