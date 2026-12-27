// Prüft, ob der Browser 3D (WebGL) kann, und zeigt sonst einmal pro Sitzung einen Hinweis.
import { ref } from 'vue'
import { toast } from './toast'
import { frameInterval } from './powerSaver'

let cached: boolean | null = null
export const webglFailed = ref(false)

export function webglOk(): boolean {
  if (cached !== null) return cached
  try {
    const c = document.createElement('canvas')
    const gl = c.getContext('webgl2') || c.getContext('webgl')
    cached = !!gl
    // Probe-Kontext sofort freigeben: iOS erlaubt nur wenige WebGL-Kontexte gleichzeitig
    ;(gl as WebGLRenderingContext | null)?.getExtension('WEBGL_lose_context')?.loseContext()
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

/**
 * WebGL-Kontextverlust abfangen (iOS/Handy, Standby, Speicherdruck): Das Bild wird nicht schwarz hängen bleiben.
 * Kommt der Kontext nicht binnen waitMs zurück, ruft guardContext onGiveUp auf (die Szene fällt auf 2D zurück).
 * Gibt eine Aufräumfunktion zurück.
 */
export function guardContext(canvas: HTMLCanvasElement, onGiveUp: () => void, waitMs = 6000): () => void {
  let timer = 0
  const lost = (e: Event) => { e.preventDefault(); window.clearTimeout(timer); timer = window.setTimeout(onGiveUp, waitMs) }
  const back = () => window.clearTimeout(timer)
  canvas.addEventListener('webglcontextlost', lost)
  canvas.addEventListener('webglcontextrestored', back)
  return () => { window.clearTimeout(timer); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back) }
}
/**
 * Adaptive Auflösung: Ist die Bildrate lange zu niedrig, sinkt das Pixelverhältnis schrittweise bis auf 1.
 * tick(jetzt) einmal pro gezeichnetem Bild aufrufen. Pausen (Tab im Hintergrund) zählen nicht.
 */
export function createFpsGuard(r: { getPixelRatio(): number; setPixelRatio(v: number): void }, slowMs = 36, floor = 1) {
  let prev = 0, avg = 16, slow = 0
  return function tick(now: number) {
    // Gedrosselte Bilder (Ruhe/Sparmodus) sind absichtlich langsam: nicht als Ruckeln werten
    if (frameInterval(now) > 0) { prev = 0; return }
    const dt = prev ? now - prev : 0
    prev = now
    if (dt <= 0 || dt > 250) return
    avg += (dt - avg) * 0.08
    slow = avg > slowMs ? slow + 1 : Math.max(0, slow - 2)
    if (slow > 120 && r.getPixelRatio() > floor) {
      slow = 0; avg = 16
      r.setPixelRatio(Math.max(floor, Math.round((r.getPixelRatio() - 0.25) * 4) / 4))
    }
  }
}
/** Gibt den WebGL-Kontext sofort frei (iOS hält sonst alte Kontexte bis zur Müllsammlung). */
export function releaseRenderer(r: { dispose(): void; forceContextLoss?: () => void } | null) {
  if (!r) return
  r.dispose()
  try { r.forceContextLoss?.() } catch { /* schon verloren */ }
}
