import { createApp } from 'vue'
import App from './App.vue'
import './style.css'
import { initPwa } from './pwa'
initPwa()
// iPhone ignoriert user-scalable=no: Pinch-Gesten der Seite selbst abfangen. Karten und Stadt bekommen
// ihre Touch-Ereignisse vorher und zoomen weiter mit eigener Logik.
const stopZoom = (e: Event) => e.preventDefault()
document.addEventListener('gesturestart', stopZoom, { passive: false })
document.addEventListener('gesturechange', stopZoom, { passive: false })
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
createApp(App).mount('#app')
