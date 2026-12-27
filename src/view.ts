// Hauptansicht: Stadt (Rücken des Kolosses), Sonnensystem (Sternenkarte) oder Galaxie.
import { ref, watch } from 'vue'
import type { BuildingKey } from './shared/economy'

export type MainView = 'stadt' | 'system' | 'galaxie'
const KEY = 'km-view'
const saved = (() => { try { return localStorage.getItem(KEY) as MainView | null } catch { return null } })()
export const mainView = ref<MainView>(saved === 'system' || saved === 'galaxie' ? saved : 'stadt')
watch(mainView, (v) => { try { localStorage.setItem(KEY, v) } catch { /* privat */ } })

/** Bauwerke der Stadt, die keine Gebäude sind. */
export type Landmark = 'turm' | 'dock' | 'basar'
/** Namensschild in der Stadtansicht (Bildschirmkoordinaten). */
export interface CityTag {
  id: string
  x: number
  y: number
  b?: BuildingKey
  lm?: Landmark
  level: number
  /** Ausbau läuft (0..1 Fortschritt) */
  progress?: number
  /** Raum noch verschlossen: nötige Kolossherz-Stufe */
  locked?: number
  /** Ausbau jetzt möglich (genug Rohstoffe, Bauplatz frei) */
  up?: boolean
  /** Weit herausgezoomt: nur Stufen-Plakette */
  mini?: boolean
}
