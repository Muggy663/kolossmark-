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

/** Fragment-Chancen je Quelle. Ein vollständiger Satz aus fünf Relikten soll aktive Spieler rund zweieinhalb Monate kosten (Gelegenheitsspieler etwa neun Monate; v0.101: Chancen +30 %, Tausch 4/8) (Simulation: test-output/relikte/sim.cjs). */
export const FRAGMENT_CHANCE = { raid: 0.08, swarm: 0.25, expedition: 0.11, elite: 0.3, minigame: 0.08 } as const
/** Das erste Fragment ist im Minispiel sicher (damit man das System früh kennenlernt). */
export const firstFragmentSure = (fragments: Record<string, number> | undefined, relics: string[] | undefined, seen?: boolean) =>
  !seen && !(relics?.length) && !Object.values(fragments ?? {}).some((c) => c > 0)
/** Zufälliges Fragment aus einem Seed. Das 6. Teil jedes Relikts ist viel seltener (ein Viertel der Chance der anderen Teile). */
export function rollFragment(seed: string, chance: number): FragmentKey | null {
  const h = hashSeed(seed + ':frag')
  if ((h % 1000) / 1000 >= chance) return null
  const relic = RELIC_KEYS[(h >>> 10) % RELIC_KEYS.length]
  const r = ((h >>> 16) % 21)       // 0..20: Teile 1–5 je 4/21, Teil 6 nur 1/21
  return fragKey(relic, r >= 20 ? 6 : Math.floor(r / 4) + 1)
}
export const hasAllPieces = (frags: Record<string, number> | undefined, r: RelicKey) =>
  Array.from({ length: RELIC_PIECES }, (_, i) => (frags?.[fragKey(r, i + 1)] ?? 0) > 0).every(Boolean)

// ───── Tausch: doppelte Fragmente gegen ein fehlendes Teil ─────
/** Preis in doppelten Fragmenten (das seltene 6. Teil kostet mehr). */
export const swapCost = (n: number) => n === RELIC_PIECES ? 8 : 4
/** Wie viele Stücke eines Fragments übrig sind: alles über dem ersten, bei vollendeten Relikten alles. */
function spareOf(k: string, c: number, relics: string[] | undefined) {
  const p = parseFrag(k)
  if (!p || c <= 0) return 0
  return relics?.includes(p.relic) ? c : c - 1
}
export function spareFragments(frags: Record<string, number> | undefined, relics: string[] | undefined) {
  return Object.entries(frags ?? {}).reduce((a, [k, c]) => a + spareOf(k, c, relics), 0)
}
export type SwapError = 'unknown' | 'owned' | 'have' | 'poor'
/** Prüft den Tausch und liefert die neuen Fragmente (bezahlt wird immer vom häufigsten übrigen Teil). */
export function swapFragment(frags: Record<string, number> | undefined, relics: string[] | undefined, want: string):
  { error: SwapError } | { fragments: Record<string, number>; paid: Record<string, number> } {
  const p = parseFrag(want)
  if (!p) return { error: 'unknown' }
  if (relics?.includes(p.relic)) return { error: 'owned' }
  const f = { ...(frags ?? {}) }
  if ((f[want] ?? 0) > 0) return { error: 'have' }
  let cost = swapCost(p.n)
  if (spareFragments(f, relics) < cost) return { error: 'poor' }
  const paid: Record<string, number> = {}
  while (cost > 0) {
    const [k] = Object.entries(f).map(([k2, c]) => [k2, spareOf(k2, c, relics)] as const)
      .filter(([, s]) => s > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]
    f[k] -= 1; paid[k] = (paid[k] ?? 0) + 1; cost--
  }
  f[want] = 1
  return { fragments: f, paid }
}

// ───── Relikt-Stufen: vollendete Relikte lassen sich mit doppelten Fragmenten desselben Relikts verbessern ─────
// Datenmodell: Die Stufe steckt als zusätzlicher Eintrag "lv:<relikt>:<stufe>" im bisherigen Feld relics (string[]).
// Alte Spielstände und Code, der nur relics.includes('gesang') prüft, funktionieren unverändert. Stufe 1 = kein Eintrag.
export const RELIC_MAX_LEVEL = 5
/** Kosten (doppelte Fragmente dieses Relikts), um auf Stufe 2, 3, 4, 5 zu steigen. */
export const RELIC_LEVEL_COSTS = [6, 12, 20, 30] as const
/** Jede Stufe über 1 erhöht den Bonus um 20 % des Grundbonus (Stufe 5 = 1,8-facher Bonus). */
export const RELIC_LEVEL_STEP = 0.2
export const relicLevelMult = (level: number) => 1 + RELIC_LEVEL_STEP * (Math.max(1, Math.min(RELIC_MAX_LEVEL, level)) - 1)
export const relicLevel = (relics: string[] | undefined, r: RelicKey) => {
  if (!relics?.includes(r)) return 0
  const m = relics.find((x) => x.startsWith(`lv:${r}:`))
  const n = m ? Number(m.slice(m.lastIndexOf(':') + 1)) : 1
  return Number.isInteger(n) ? Math.max(1, Math.min(RELIC_MAX_LEVEL, n)) : 1
}
/** Kosten für die nächste Stufe (null, wenn schon auf der höchsten). */
export const nextLevelCost = (level: number) => level >= 1 && level < RELIC_MAX_LEVEL ? RELIC_LEVEL_COSTS[level - 1] : null
/** Doppelte Fragmente eines vollendeten Relikts (alle Stücke zählen). */
export const relicSpares = (frags: Record<string, number> | undefined, r: RelicKey) =>
  Array.from({ length: RELIC_PIECES }, (_, i) => Math.max(0, frags?.[fragKey(r, i + 1)] ?? 0)).reduce((a, b) => a + b, 0)
export type UpgradeError = 'unknown' | 'missing' | 'max' | 'poor'
/** Prüft die Verbesserung und liefert neue Fragmente und neue Reliktliste (bezahlt wird vom häufigsten Teil). */
export function upgradeRelic(frags: Record<string, number> | undefined, relics: string[] | undefined, key: string):
  { error: UpgradeError } | { fragments: Record<string, number>; relics: string[]; level: number; paid: number } {
  if (!(RELIC_KEYS as string[]).includes(key)) return { error: 'unknown' }
  const r = key as RelicKey
  const lv = relicLevel(relics, r)
  if (lv < 1) return { error: 'missing' }
  const cost = nextLevelCost(lv)
  if (cost == null) return { error: 'max' }
  if (relicSpares(frags, r) < cost) return { error: 'poor' }
  const f = { ...(frags ?? {}) }
  for (let c = 0; c < cost; c++) {
    const k = Array.from({ length: RELIC_PIECES }, (_, i) => fragKey(r, i + 1)).sort((a, b) => (f[b] ?? 0) - (f[a] ?? 0) || a.localeCompare(b))[0]
    f[k] -= 1
  }
  const rest = (relics ?? []).filter((x) => !x.startsWith(`lv:${r}:`))
  return { fragments: f, relics: [...rest, `lv:${r}:${lv + 1}`], level: lv + 1, paid: cost }
}
// Boni (Grundbonus × Stufenfaktor)
const has = (relics: string[] | undefined, r: RelicKey) => !!relics?.includes(r)
const mult = (relics: string[] | undefined, r: RelicKey) => relicLevelMult(relicLevel(relics, r))
export const relicProd = (r?: string[]) => has(r, 'gesang') ? 1 + 0.06 * mult(r, 'gesang') : 1
export const relicSpeed = (r?: string[]) => has(r, 'sternkarte') ? 1 + 0.1 * mult(r, 'sternkarte') : 1
export const relicHull = (r?: string[]) => has(r, 'urpanzer') ? 1 + 0.1 * mult(r, 'urpanzer') : 1
export const relicBuild = (r?: string[]) => has(r, 'zeitkristall') ? 1 - 0.1 * mult(r, 'zeitkristall') : 1
export const relicBreed = (r?: string[]) => has(r, 'brutsamen') ? 1 - 0.1 * mult(r, 'brutsamen') : 1
/** Bonus eines Relikts auf einer Stufe in Prozent (z. B. 10,8 für Stufe 2 des Gesangs). */
export const BASE_BONUS_PCT: Record<RelicKey, number> = { gesang: 6, sternkarte: 10, urpanzer: 10, zeitkristall: 10, brutsamen: 10 }
export const relicBonusPct = (r: RelicKey, level: number) => Math.round(BASE_BONUS_PCT[r] * relicLevelMult(level) * 10) / 10
