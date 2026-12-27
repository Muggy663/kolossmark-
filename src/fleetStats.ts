// Kennzahlen einer Flotte oder Abwehr für die Oberfläche: Anzahl, Angriff, Hülle (inkl. Schild), Laderaum, Tempo.
import { UNITS, type UnitKey } from './shared/units'

export interface Stats { count: number; attack: number; hull: number; cargo: number; speed: number }

/** Langsamstes Schiff bestimmt das Tempo (Grundwert, ohne Boni). */
export function statsOf(units: Partial<Record<string, number>> | null | undefined): Stats {
  const s: Stats = { count: 0, attack: 0, hull: 0, cargo: 0, speed: 0 }
  if (!units) return s
  for (const [k, n] of Object.entries(units)) {
    const d = UNITS[k as UnitKey]
    if (!d || !n || n <= 0) continue
    s.count += n
    s.attack += n * d.attack
    s.hull += n * (d.hull + d.shield)
    s.cargo += n * (d.cargo ?? 0)
    if (d.speed) s.speed = s.speed ? Math.min(s.speed, d.speed) : d.speed
  }
  return s
}
