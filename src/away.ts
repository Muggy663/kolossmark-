// Schiffe, die gerade unterwegs sind (eigene Flotten). Wird in App.vue gepflegt.
import { ref } from 'vue'
import { t } from './i18n'
import { SHIP_KEYS, emptyShips, type Ships } from './shared/units'
import type { Fleet } from './shared/types'
import type { HerdProjects } from './shared/herds'

/** Ausgebaute Projekte der eigenen Herde (für Vorschauen von Zuchtzeit und Flugtempo). */
export const herdProjects = ref<HerdProjects>({})

export const shipsAway = ref<Ships>(emptyShips())

export function setAwayFrom(fleets: Fleet[]) {
  const s: Ships = emptyShips()
  for (const f of fleets) for (const k of SHIP_KEYS) s[k] += f.ships[k] ?? 0
  shipsAway.value = s
}

/** Anteil `p` vom Gesamtbestand eines Schiffstyps, höchstens so viele, wie daheim sind. */
export function shareOfTotal(home: number, k: keyof Ships, p: number) {
  if (p >= 1) return home
  return Math.min(home, Math.floor((home + (shipsAway.value[k] ?? 0)) * p))
}
/** Text „(gesamt X)“, wenn Schiffe unterwegs sind, sonst leer. */
export function totalHint(home: number, k: keyof Ships) {
  const a = shipsAway.value[k] ?? 0
  return a > 0 ? t(`(gesamt ${home + a})`) : ''
}
