// Ereignis „Piratenschwarm“: Ein Mutterschiff der Leerenpiraten zieht durchs System.
// Freiwillig: Wer angreift, kämpft gegen immer stärkere Wellen und erhält je Sieg eine Belohnung.
import type { Colossus } from './world'
import type { Army } from './combat'
import type { Resources } from './economy'
import { dayOf } from './daily'

export const SWARM_ID = 'mutterschiff'
export const SWARM_COLOSSUS: Colossus = {
  id: SWARM_ID, name: 'Piraten-Mutterschiff', owner: '',
  baseRadius: 820, wobble: 140, wobblePeriodH: 9, periodH: -60, phase: 4.1, size: 26, hue: 315,
}
export const SWARM_MAX_WAVES = 8

/** Fortschritt eines Spielers im laufenden Schwarm (Stand je Ereignistag). */
export interface SwarmProgress { day: string; wins: number }
export const swarmWins = (p: SwarmProgress | null | undefined, now: number) => (p && p.day === dayOf(now) ? p.wins : 0)

/** Abwehr der Welle `wave` (0 = erste). Jede Welle ist gut 60 % stärker. */
export function swarmArmy(wave: number): Army {
  const f = Math.pow(1.6, wave)
  return {
    jaeger: Math.round(18 * f),
    wespe: Math.round(6 * f),
    lanze: Math.round(3 * f),
    ...(wave >= 2 ? { rochen: Math.round(2 * f / 2) } : {}),
    ...(wave >= 4 ? { leviathan: Math.max(1, Math.round(f / 8)) } : {}),
  }
}

/** Belohnung für den Sieg über Welle `wave`. */
export function swarmReward(wave: number): { res: Resources; perlen: number; chronit: number; urkern: number } {
  const f = Math.pow(1.6, wave)
  return {
    res: { erz: Math.round(4000 * f), kristall: Math.round(2800 * f), plasma: Math.round(1200 * f) },
    perlen: 1 + wave,
    chronit: 3 + wave * 2,
    urkern: wave === 4 || wave === 7 ? 1 : 0,
  }
}
