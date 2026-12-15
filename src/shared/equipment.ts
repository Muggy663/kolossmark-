// Ausrüstung: Module für die ganze Flotte. Bezahlt mit Rohstoffen und Sondergütern – so haben Splitter und Perlen einen festen Nutzen.
export type ModuleKey = 'panzer' | 'waffen' | 'triebwerk' | 'frachtnetz'
export interface ModuleDef { key: ModuleKey; name: string; icon: string; desc: string; per: number; effect: (lv: number) => string }
export const MODULE_MAX = 10
export const MODULES: Record<ModuleKey, ModuleDef> = {
  panzer: { key: 'panzer', name: 'Chitinplatten', icon: '🛡', desc: 'Zusätzliche Panzerplatten für alle Schiffe und Türme.', per: 0.05, effect: (l) => `+${l * 5} % Hülle` },
  waffen: { key: 'waffen', name: 'Plasmadrüsen', icon: '⚔', desc: 'Verstärkte Waffenorgane für alle Schiffe und Türme.', per: 0.05, effect: (l) => `+${l * 5} % Angriff` },
  triebwerk: { key: 'triebwerk', name: 'Strömungsflossen', icon: '🌀', desc: 'Schlankere Flossen: alle Flotten fliegen schneller.', per: 0.04, effect: (l) => `+${l * 4} % Tempo` },
  frachtnetz: { key: 'frachtnetz', name: 'Frachtnetze', icon: '🕸', desc: 'Dehnbare Netze an jedem Schiff: mehr Beute pro Flug.', per: 0.08, effect: (l) => `+${l * 8} % Laderaum` },
}
export const MODULE_KEYS = Object.keys(MODULES) as ModuleKey[]
export type Equipment = Partial<Record<ModuleKey, number>>

/** Kosten für Stufe `lv`. */
export function moduleCost(lv: number) {
  const f = Math.pow(1.7, lv - 1)
  return {
    res: { erz: Math.round(3000 * f), kristall: Math.round(2500 * f), plasma: Math.round(900 * f) },
    splitter: Math.ceil(lv / 2), perlen: Math.floor(lv / 3),
  }
}
/** Jedes Modul muss erst im Genom erforscht werden: Stufe `lv` braucht das passende Gen auf Stufe ⌈lv/2⌉. */
export const MODULE_GENE: Record<ModuleKey, 'panzerhaut' | 'klingenkiefer' | 'sternenstrom' | 'frachtmagen'> = {
  panzer: 'panzerhaut', waffen: 'klingenkiefer', triebwerk: 'sternenstrom', frachtnetz: 'frachtmagen',
}
export const moduleGeneLevel = (lv: number) => Math.ceil(lv / 2)
/** Fehlende Forschung für Stufe `lv` (oder null). */
export function moduleResearchMissing(k: ModuleKey, lv: number, genes: Partial<Record<string, number>> | undefined): { gene: string; level: number } | null {
  const need = moduleGeneLevel(lv), g = MODULE_GENE[k]
  return (genes?.[g] ?? 0) >= need ? null : { gene: g, level: need }
}
/** Benötigte Brutwerft-Stufe für Stufe `lv`. */
export const moduleWerft = (lv: number) => 1 + Math.ceil(lv / 2)
const m = (e: Equipment | undefined, k: ModuleKey) => 1 + (e?.[k] ?? 0) * MODULES[k].per
export const equipHull = (e?: Equipment) => m(e, 'panzer')
export const equipAttack = (e?: Equipment) => m(e, 'waffen')
export const equipSpeed = (e?: Equipment) => m(e, 'triebwerk')
export const equipCargo = (e?: Equipment) => m(e, 'frachtnetz')
