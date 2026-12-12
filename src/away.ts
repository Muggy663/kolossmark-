// Schiffe, die gerade unterwegs sind (eigene Flotten). Wird in App.vue gepflegt.
import { ref } from 'vue'
import { SHIP_KEYS, type Ships } from './shared/units'
import type { Fleet } from './shared/types'
import type { HerdProjects } from './shared/herds'

/** Ausgebaute Projekte der eigenen Herde (für Vorschauen von Zuchtzeit und Flugtempo). */
export const herdProjects = ref<HerdProjects>({})

export const shipsAway = ref<Ships>({ jaeger: 0, frachter: 0, lanze: 0, spaeher: 0 })

export function setAwayFrom(fleets: Fleet[]) {
  const s: Ships = { jaeger: 0, frachter: 0, lanze: 0, spaeher: 0 }
  for (const f of fleets) for (const k of SHIP_KEYS) s[k] += f.ships[k] ?? 0
  shipsAway.value = s
}

/** Text „(gesamt X)“, wenn Schiffe unterwegs sind, sonst leer. */
export function totalHint(home: number, k: keyof Ships) {
  const a = shipsAway.value[k] ?? 0
  return a > 0 ? `(gesamt ${home + a})` : ''
}
