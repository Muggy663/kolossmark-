// Sternenwinter in der Oberfläche. Nur im Entwicklungsserver lässt er sich vorab zeigen (localStorage km-winter = 1),
// damit der Design-Check Chip, Sternschnuppen und Wintermissionen auch außerhalb des Zeitraums sieht. Live gilt nur das Datum.
import { winterAt, type WinterState } from './shared/winter'
import { fireworksAt } from './shared/newyear'
const preview = (): boolean => { try { return import.meta.env.DEV && localStorage.getItem('km-winter') === '1' } catch { return false } }
/** Nur DEV: Lichterzahl für die Vorschau (localStorage km-winter-lights), sonst null. */
export function winterPreviewLights(): number | null {
  try { const v = import.meta.env.DEV ? localStorage.getItem('km-winter-lights') : null; return v === null ? null : Number(v) || 0 } catch { return null }
}
export function winterShown(t: number): WinterState {
  const w = winterAt(t)
  return !w.active && preview() ? { ...w, active: true, startsAt: t - 3_600_000, endsAt: t + 10 * 86_400_000 } : w
}
/** Feuerwerk-Stärke zum Zeitpunkt t. Nur DEV: localStorage km-fireworks = 0..1 erzwingt eine Stärke (Vorschau). */
export function fireworksShown(t: number): number {
  try { const v = import.meta.env.DEV ? localStorage.getItem('km-fireworks') : null; if (v !== null) return Math.max(0, Math.min(1, Number(v) || 0)) } catch { /* kein Speicher */ }
  return fireworksAt(t)
}
