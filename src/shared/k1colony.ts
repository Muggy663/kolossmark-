// Kolonie-Fenster (k1): Anzeige-Helfer für Übersicht, Bahn und Gebäudewirkung.
import { generateSystem, colossusPos, WORLD_SEED, SYSTEM_INNER, type Colossus } from './world'
import { VORRH_COLOSSI, isVorrhId } from './vorrh'
import {
  COLONY_MODULE_KEYS, COLONY_MODULES, COLONY_MODULE_MAX, colonyModuleSum, colonyBreedMult, colonyStorageBonus, colonyTradeMult, colonySonarMult,
  colonyOutput, colonyModuleLevels, type Colony, type ColonyModuleKey,
} from './colonies'

/** Förder-Gebäude (wirken auf die eigene Kolonie) und Reichs-Gebäude (wirken auf Zucht, Lager, Handel, Sonar). */
export const COLONY_PRODUCER_KEYS: ColonyModuleKey[] = COLONY_MODULE_KEYS.filter((k) => !!COLONY_MODULES[k].res)
export const COLONY_EMPIRE_KEYS: ColonyModuleKey[] = COLONY_MODULE_KEYS.filter((k) => !COLONY_MODULES[k].res)

let wildCache: Map<string, Colossus> | null = null
const wildMap = () => (wildCache ??= new Map([...generateSystem(WORLD_SEED).colossi, ...VORRH_COLOSSI].map((c) => [c.id, c])))

/** Aktuelle Position und Gebiet der Kolonie auf ihrer Bahn (null, wenn der Koloss unbekannt ist). */
export function colonyWhere(id: string, now: number): { x: number; y: number; area: 'inner' | 'outer' | 'vorrh' } | null {
  const w = wildMap().get(id)
  if (!w) return null
  const p = colossusPos(w, now)
  if (isVorrhId(id)) return { x: p.x, y: p.y, area: 'vorrh' }
  return { x: p.x, y: p.y, area: Math.hypot(p.x, p.y) < SYSTEM_INNER ? 'inner' : 'outer' }
}
export const AREA_LABEL: Record<'inner' | 'outer' | 'vorrh', string> = { inner: 'Innerer Ring', outer: 'Äußerer Ring', vorrh: 'Vorrh-12' }

/** Freie Bauplätze einer Kolonie. */
export const colonyFreeSlots = (c: Pick<Colony, 'level' | 'modules'>) => Math.max(0, c.level - colonyModuleSum(c))

/** Wirkung eines Reichs-Gebäudes als Prozentwert/Zahl über alle Kolonien (für die Anzeige). */
export function colonyEmpireEffects(list: Colony[] | null | undefined) {
  return {
    breedPct: Math.round((1 - colonyBreedMult(list)) * 100),
    storage: colonyStorageBonus(list),
    tradePct: Math.round((colonyTradeMult(list) - 1) * 100),
    sonarPct: Math.round((colonySonarMult(list) - 1) * 100),
  }
}
/** Kurzer Wirkungstext für die aktuelle Stufe eines Gebäudes (leer bei Stufe 0). */
export function colonyModuleNow(list: Colony[] | null | undefined, c: Colony, k: ColonyModuleKey): string {
  const lv = c.modules?.[k] ?? 0
  if (!lv) return ''
  const m = COLONY_MODULES[k]
  if (m.res) return `+${lv * 25} % ${m.res === 'erz' ? 'Erz' : m.res === 'kristall' ? 'Kristall' : 'Plasma'}`
  const e = colonyEmpireEffects(list)
  if (k === 'brutstation') return `Reich: −${e.breedPct} % Zuchtzeit`
  if (k === 'speicherkammer') return `Reich: +${e.storage} Lager`
  if (k === 'handelsposten') return `Reich: +${e.tradePct} % Tausch`
  return `Reich: +${e.sonarPct} % Sonar`
}
/** Ob ein Reichs-Gebäude seine Obergrenze schon erreicht hat (weitere Stufen bringen dann nichts mehr). */
export function colonyEmpireCapped(list: Colony[] | null | undefined, k: ColonyModuleKey): boolean {
  const n = colonyModuleLevels(list, k)
  return (k === 'brutstation' && n * 0.02 >= 0.15) || (k === 'handelsposten' && n * 0.01 >= 0.1) || (k === 'sonarboje' && n * 0.04 >= 0.4)
}
export { COLONY_MODULE_MAX, colonyOutput }
