// Stadt bei Nacht (v0.105, Paket p2): Nachtfaktor aus der echten Ortszeit des Spielers.
// 0 = Tag, 1 = tiefe Nacht. Volle Nacht von 20 bis 6 Uhr, Dämmerung als weicher Übergang davor und danach.
import { ref } from 'vue'
import { perfLevel } from './prefs'

/** Dämmerung dauert 1,5 Stunden: abends 18:30–20:00, morgens 6:00–7:30. */
export const DUSK_START = 18.5
export const NIGHT_START = 20
export const NIGHT_END = 6
export const DAWN_END = 7.5

const smooth = (x: number) => { const k = Math.min(1, Math.max(0, x)); return k * k * (3 - 2 * k) }

/** Nachtfaktor 0..1 für eine Uhrzeit in Stunden (0 ≤ h < 24, Bruchteile = Minuten). */
export function nightFactorAt(hours: number): number {
  const h = ((hours % 24) + 24) % 24
  if (h >= NIGHT_START || h < NIGHT_END) return 1
  if (h >= NIGHT_END && h < DAWN_END) return 1 - smooth((h - NIGHT_END) / (DAWN_END - NIGHT_END))
  if (h >= DUSK_START) return smooth((h - DUSK_START) / (NIGHT_START - DUSK_START))
  return 0
}

/** Nachtfaktor für ein Datum (lokale Zeit des Geräts). */
export function nightFactor(d: Date = new Date()): number {
  return nightFactorAt(d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600)
}

/** Zusatzlichter (warme Lichtpunkte) nur, wenn die Leistung nicht auf „sparsam“ steht. */
export function extraLightsAllowed(level: string = perfLevel.value): boolean { return level !== 'sparsam' }

/** Aktueller Nachtfaktor als Ref, minütlich aktualisiert (für CSS in der 2D-Stadt). Läuft nur, solange jemand ihn nutzt. */
export const night = ref(nightFactor())
let timer = 0, users = 0
export function useNight(): () => void {
  if (users++ === 0 && typeof window !== 'undefined') timer = window.setInterval(() => { night.value = nightFactor() }, 60_000)
  night.value = nightFactor()
  let done = false
  return () => { if (done) return; done = true; if (--users === 0) { clearInterval(timer); timer = 0 } }
}
