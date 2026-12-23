// Sternenwinter in der Oberfläche. Nur im Entwicklungsserver lässt er sich vorab zeigen (localStorage km-winter = 1),
// damit der Design-Check Chip, Sternschnuppen und Wintermissionen auch außerhalb des Zeitraums sieht. Live gilt nur das Datum.
import { winterAt, type WinterState } from './shared/winter'
const preview = (): boolean => { try { return import.meta.env.DEV && localStorage.getItem('km-winter') === '1' } catch { return false } }
export function winterShown(t: number): WinterState {
  const w = winterAt(t)
  return !w.active && preview() ? { ...w, active: true, startsAt: t - 3_600_000, endsAt: t + 10 * 86_400_000 } : w
}
