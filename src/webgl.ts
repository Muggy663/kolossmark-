// Prüft, ob der Browser 3D (WebGL) kann, und zeigt sonst einmal pro Sitzung einen Hinweis.
import { ref } from 'vue'
import { toast } from './toast'

let cached: boolean | null = null
export const webglFailed = ref(false)

export function webglOk(): boolean {
  if (cached !== null) return cached
  try {
    const c = document.createElement('canvas')
    cached = !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch { cached = false }
  if (!cached) webglFailed.value = true
  return cached
}

/** Hinweis, wie man 3D aktiviert (nur einmal pro Sitzung). */
export function notify3dFailed() {
  webglFailed.value = true
  if (sessionStorage.getItem('km-3d-hint')) return
  sessionStorage.setItem('km-3d-hint', '1')
  const ios = /iPhone|iPad/.test(navigator.userAgent)
  toast('🧊 3D ist in deinem Browser ausgeschaltet',
    ios
      ? 'Kolossmark zeigt 2D. Auf dem iPhone: Einstellungen → Safari → Erweitert → Funktionen → „WebGL“ einschalten, dann neu laden.'
      : 'Kolossmark zeigt 2D. In Chrome/Edge: 1) Einstellungen → System → „Grafikbeschleunigung verwenden“ an. 2) Steht unter chrome://gpu bei WebGL „Disabled“, ist deine Grafikkarte gesperrt: chrome://flags → „Override software rendering list“ aktivieren. 3) Browser neu starten. Alternativ Firefox testen oder den Grafiktreiber aktualisieren.',
    'warn', 14000)
}
