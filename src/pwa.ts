// Installierbare Web-App: Service Worker beim Start registrieren und den Installations-Dialog merken.
import { ref } from 'vue'

interface InstallPrompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }
let deferred: InstallPrompt | null = null
/** Kann direkt installiert werden (Chrome/Edge/Android). */
export const canInstall = ref(false)
/** Läuft bereits als installierte App. */
export const installed = ref(typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true))
/** iPhone/iPad: Installation nur über „Teilen → Zum Home-Bildschirm“. */
export const isIos = typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent)

export function initPwa() {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e as InstallPrompt; canInstall.value = true })
  window.addEventListener('appinstalled', () => { installed.value = true; canInstall.value = false; deferred = null })
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {}) })
  }
}
export async function installApp(): Promise<boolean> {
  if (!deferred) return false
  await deferred.prompt()
  const r = await deferred.userChoice
  deferred = null; canInstall.value = false
  return r.outcome === 'accepted'
}
