import { startAppCheck } from './firebase'
// Spielteile laden erst nach dem Login (App.vue, defineAsyncComponent), damit die Startseite schneller erscheint.
// preloadGame() holt die wichtigsten im Hintergrund, sobald die Startseite steht (Bilder geladen, Leerlauf),
// damit der Wechsel ins Spiel nicht wartet. Ab v0.99 startet hier auch App Check (reCAPTCHA) für neue Besucher.
let started = false
export function preloadGame() {
  if (started) return
  started = true
  const load = () => {
    startAppCheck()
    void import('./components/StarMap.vue').catch(() => {})
    void import('./components/BasePanel.vue').catch(() => {})
    void import('./components/CityView.vue').catch(() => {})
    void import('./components/MissionTracker.vue').catch(() => {})
    void import('./components/AttackPanel.vue').catch(() => {})
  }
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
  const idle = () => { if (w.requestIdleCallback) w.requestIdleCallback(load, { timeout: 3000 }); else setTimeout(load, 800) }
  if (document.readyState === 'complete') idle()
  else window.addEventListener('load', idle, { once: true })
}
