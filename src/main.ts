import { createApp } from 'vue'
import App from './App.vue'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/space-grotesk/latin-500.css'
import '@fontsource/space-grotesk/latin-600.css'
import '@fontsource/space-grotesk/latin-700.css'
import './style.css'
import { initLegalHash } from './legal'
initLegalHash()
import { initWindowFx } from './windowfx'
// Fenster-Feinschliff ist rein optisch: erst im Leerlauf starten (schnellerer erster Start)
{
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
  if (w.requestIdleCallback) w.requestIdleCallback(() => initWindowFx(), { timeout: 2500 }); else setTimeout(initWindowFx, 600)
}
import { initPwa } from './pwa'
initPwa()
import { initPowerSaver } from './powerSaver'
initPowerSaver()
import { applyPrefClasses } from './prefs'
applyPrefClasses()
import { initSheetSwipe } from './p2gestures'
initSheetSwipe()
import { initOneHand } from './p2onehand'
initOneHand()
import { initFpsOverlay } from './r8fps'
initFpsOverlay()
import { captureInvite } from './invite'
captureInvite()
// iPhone ignoriert user-scalable=no: Pinch-Gesten der Seite selbst abfangen. Karten und Stadt bekommen
// ihre Touch-Ereignisse vorher und zoomen weiter mit eigener Logik.
const stopZoom = (e: Event) => e.preventDefault()
document.addEventListener('gesturestart', stopZoom, { passive: false })
document.addEventListener('gesturechange', stopZoom, { passive: false })
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
import { initI18n, t, tr } from './i18n'
import { toast } from './toast'
const app = createApp(App)
app.config.globalProperties.$t = t
app.config.globalProperties.$tr = tr
// Fehlerauffang: freundliche Meldung statt stiller Weissbildschirm. Hoechstens eine Meldung pro Minute, Details nur in der Konsole.
let lastCrashToast = 0
function crash(e: unknown) {
  console.error('[Kolossmark]', e)
  if (Date.now() - lastCrashToast < 60_000) return
  lastCrashToast = Date.now()
  toast('Da ist etwas schiefgelaufen', 'Falls etwas hakt: Seite neu laden. Hilft das nicht, melde es bitte unter Feedback & Ideen.', 'warn', 8000)
}
app.config.errorHandler = (e) => crash(e)
window.addEventListener('unhandledrejection', (ev) => { if (!/network|offline|Failed to fetch|unavailable|cancel/i.test(String((ev.reason as Error | undefined)?.message ?? ev.reason))) crash(ev.reason) })
// Verbindung weg und wieder da: kurze Hinweise (Firestore holt sich den Stand danach selbst)
let wasOffline = false
window.addEventListener('offline', () => { wasOffline = true; toast('Keine Verbindung', 'Du bist offline. Sobald das Netz zurück ist, geht es automatisch weiter.', 'warn', 5000) })
window.addEventListener('online', () => { if (wasOffline) { wasOffline = false; toast('Wieder online', '', 'success', 2500) } })
// Wörterbuch vor dem ersten Rendern laden (bei Deutsch sofort fertig)
initI18n().finally(() => app.mount('#app'))
