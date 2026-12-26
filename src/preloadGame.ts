// Spielteile laden erst nach dem Login (App.vue, defineAsyncComponent), damit die Startseite schneller erscheint.
// preloadGame() holt die wichtigsten im Hintergrund, sobald die Startseite steht, damit der Wechsel ins Spiel nicht wartet.
let started = false
export function preloadGame() {
  if (started) return
  started = true
  const load = () => {
    void import('./components/StarMap.vue').catch(() => {})
    void import('./components/BasePanel.vue').catch(() => {})
    void import('./components/CityView.vue').catch(() => {})
    void import('./components/MissionTracker.vue').catch(() => {})
    void import('./components/AttackPanel.vue').catch(() => {})
  }
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
  if (w.requestIdleCallback) w.requestIdleCallback(load, { timeout: 4000 })
  else setTimeout(load, 1500)
}
