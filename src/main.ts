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
initWindowFx()
import { initPwa } from './pwa'
initPwa()
import { captureInvite } from './invite'
captureInvite()
// iPhone ignoriert user-scalable=no: Pinch-Gesten der Seite selbst abfangen. Karten und Stadt bekommen
// ihre Touch-Ereignisse vorher und zoomen weiter mit eigener Logik.
const stopZoom = (e: Event) => e.preventDefault()
document.addEventListener('gesturestart', stopZoom, { passive: false })
document.addEventListener('gesturechange', stopZoom, { passive: false })
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
import { initI18n, t, tr } from './i18n'
const app = createApp(App)
app.config.globalProperties.$t = t
app.config.globalProperties.$tr = tr
// Wörterbuch vor dem ersten Rendern laden (bei Deutsch sofort fertig)
initI18n().finally(() => app.mount('#app'))
