// Neue Version automatisch holen: Die installierte App bleibt im Hintergrund offen und lädt sonst nie neu.
// Wir fragen deshalb regelmäßig /version.json ab (wird bei jedem Build erzeugt, nie zwischengespeichert) und laden die Seite neu, sobald sich die Build-Nummer ändert.
import { toast } from './toast'
import { shouldReload } from './updateRule'
declare const __BUILD_ID__: string
export function initUpdater(isBusy: () => boolean) {
  if (typeof window === 'undefined' || import.meta.env.DEV || import.meta.env.MODE === 'emu') return
  let toasted = false
  async function check() {
    if (document.hidden || navigator.onLine === false) return   // im Hintergrund oder offline nicht fragen (Akku, Daten)
    try {
      const r = await fetch('/version.json?t=' + Date.now(), { cache: 'no-store' })
      if (!r.ok) return
      const j = (await r.json()) as { build?: string; version?: string }
      const tried = sessionStorage.getItem('km-reload-for')
      if (!j.build || j.build === __BUILD_ID__ || tried === j.build) return
      navigator.serviceWorker?.getRegistration().then((g) => g?.update()).catch(() => {})
      if (!shouldReload(__BUILD_ID__, j.build, tried, isBusy())) {
        if (!toasted) { toasted = true; toast('Neue Version', 'Sobald dein Tauchgang oder Kampf vorbei ist, lädt das Spiel neu.', 'info', 5000) }
        return
      }
      sessionStorage.setItem('km-reload-for', j.build)
      toast(`Neue Version ${j.version ?? ''}`, 'Das Spiel lädt kurz neu.', 'info', 2500)
      setTimeout(() => location.reload(), 1800)
    } catch { /* offline: später wieder */ }
  }
  setTimeout(check, 20_000)
  window.setInterval(check, 5 * 60_000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(check, 800) })
}
