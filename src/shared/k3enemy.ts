// v0.106 k3: Zuordnung Gegner -> 3D-Modellschlüssel für die Kampfwiederholung (rein, ohne Three.js, testbar).
// Schlüssel-Schema mit Paket k6 (Blender): wal-s, wal-m, wal-l, brutmutter, urkoloss, sternfresser, torhueter,
// piraten, mutterschiff, riss-<gegnerKey>, echo. Modelldateien: public/models/enemies/<key>.glb + manifest.json.
import { FOES } from './dungeon'
import type { Report } from './types'

export type EnemyKind = 'wal' | 'uralt' | 'pirat' | 'riss' | 'turm'
export const WAL_KEYS = ['wal-s', 'wal-m', 'wal-l'] as const
export const BOSS_MODEL: Record<string, string> = { brutmutter: 'brutmutter', urkoloss: 'urkoloss', sternfresser: 'sternfresser', 'v-hueter': 'torhueter' }
export const RISS_KEYS: string[] = Object.values(FOES).map((f) => `riss-${f.key}`)
/** Alle Modellschlüssel (Reihenfolge stabil). */
export const ENEMY_MODEL_KEYS: string[] = [...WAL_KEYS, 'brutmutter', 'urkoloss', 'sternfresser', 'torhueter', 'piraten', 'mutterschiff', ...RISS_KEYS, 'echo']

/** Wal nach Stufe: klein bis Stufe 3, mittel bis 9, groß darüber (wie die Bestiarium-Texte). */
export const walKeyOfLevel = (level: number): string => level <= 3 ? 'wal-s' : level <= 9 ? 'wal-m' : 'wal-l'
export const kindOfKey = (key: string): EnemyKind =>
  key.startsWith('wal-') ? 'wal' : key.startsWith('riss-') ? 'riss' : key === 'echo' ? 'turm' : key === 'piraten' || key === 'mutterschiff' ? 'pirat' : 'uralt'

/** Gegnerfarbe je Modell (Leuchtpunkte, Augen, Adern). */
export const ENEMY_COLOR: Record<string, string> = {
  'wal-s': '#7fe3ff', 'wal-m': '#7fb4ff', 'wal-l': '#b08cff',
  brutmutter: '#ff9a5a', urkoloss: '#ffd070', sternfresser: '#ff5a8a', torhueter: '#8affc8',
  piraten: '#ff7a5a', mutterschiff: '#ff5a5a', echo: '#9fffd0',
}
const RISS_COLOR = '#c08aff'
export const enemyColor = (key: string): string => ENEMY_COLOR[key] ?? RISS_COLOR

export interface EnemyPick { key: string; side: 'a' | 'd' }
type ReportLike = Pick<Report, 'targetKind' | 'defenderName' | 'attackerName'> & Partial<Pick<Report, 'wild' | 'boss' | 'target' | 'pirates'>>
const isPirates = (n?: string) => !!n && /^(leeren)?piraten/i.test(n.trim())
/**
 * Welcher Gegner steht im Bericht, und auf welcher Seite? null = Spielerflotte oder fremder Koloss (Schiffsmodelle genügen).
 * `foe` erlaubt einen Riss-Gegner von außen (Schlüssel aus FOES, z. B. „brutwaechter“).
 */
export function enemyOf(r: ReportLike, foe?: string): EnemyPick | null {
  if (foe) { const k = `riss-${foe}`; if (RISS_KEYS.includes(k)) return { key: k, side: 'd' } }
  if (r.boss?.swarm || /mutterschiff/i.test(r.defenderName ?? '')) return { key: 'mutterschiff', side: 'd' }
  if (isPirates(r.attackerName)) return { key: 'piraten', side: 'a' }
  if (r.pirates || isPirates(r.defenderName)) return { key: 'piraten', side: 'd' }
  if (r.targetKind === 'boss') return { key: BOSS_MODEL[r.target ?? ''] ?? 'urkoloss', side: 'd' }
  if (r.targetKind === 'weekly') return { key: 'wal-l', side: 'd' }
  if (r.targetKind === 'wild') return { key: walKeyOfLevel(r.wild?.level ?? 1), side: 'd' }
  if (r.targetKind === 'void') return { key: 'echo', side: 'd' }
  return null
}
