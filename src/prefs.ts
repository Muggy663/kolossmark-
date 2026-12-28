// Gemeinsame Geräte-Einstellungen (v0.105). Nur lokal im Browser gespeichert, nichts geht an den Server.
// Alle Pakete lesen hier; die Oberfläche dafür baut das Einstellungsfenster (SettingsModal105.vue).
import { ref, watch, type Ref } from 'vue'

export type PerfLevel = 'hoch' | 'ausgewogen' | 'sparsam'

function read<T>(key: string, def: T): T {
  try { const s = localStorage.getItem(key); if (s == null) return def; return JSON.parse(s) as T } catch { return def }
}
function pref<T>(key: string, def: T): Ref<T> {
  const r = ref(read(key, def)) as Ref<T>
  watch(r, (v) => { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* privater Modus */ } })
  return r
}

/** Leistung: hoch = volle Bildrate und Effekte, ausgewogen = Standard, sparsam = wie Akku-Sparmodus. */
export const perfLevel = pref<PerfLevel>('km-perf', 'ausgewogen')
/** Vibration bei fertigem Bau, Angriff und Belohnung (nur wo das Gerät es kann). */
export const vibrateOn = pref<boolean>('km-vibrate', true)
/** Eine-Hand-Modus: Fenster docken unten an, wichtige Knöpfe im Daumenbereich. */
export const oneHand = pref<boolean>('km-onehand', false)
/** Größere Schrift. */
export const bigText = pref<boolean>('km-bigtext', false)
/** Höherer Kontrast. */
export const highContrast = pref<boolean>('km-contrast', false)
/** Weniger Bewegung (startet mit der Systemeinstellung „Bewegung reduzieren“). */
export const lessMotion = pref<boolean>('km-lessmotion', typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
/** Sprachausgabe der Figuren. */
export const voiceOn = pref<boolean>('km-voice', true)
/** Sprechtempo 0.7 … 1.3 */
export const voiceRate = pref<number>('km-voice-rate', 1)
/** Lautstärke 0 … 1 */
export const voiceVolume = pref<number>('km-voice-vol', 0.9)
/** Figur beim Sprechen einblenden: '3d' (leicht räumlich), '2d' (flaches Porträt) oder 'aus'. */
export const speakerStyle = pref<'3d' | '2d' | 'aus'>('km-speaker', '3d')

/** Klassen auf <html> setzen, damit CSS reagieren kann (km-bigtext, km-contrast, km-lessmotion, km-onehand, km-perf-<stufe>). */
export function applyPrefClasses() {
  if (typeof document === 'undefined') return
  const h = document.documentElement
  const set = () => {
    h.classList.toggle('km-bigtext', bigText.value)
    h.classList.toggle('km-contrast', highContrast.value)
    h.classList.toggle('km-lessmotion', lessMotion.value)
    h.classList.toggle('km-onehand', oneHand.value)
    for (const p of ['hoch', 'ausgewogen', 'sparsam']) h.classList.toggle('km-perf-' + p, perfLevel.value === p)
  }
  set()
  watch([bigText, highContrast, lessMotion, oneHand, perfLevel], set)
}
