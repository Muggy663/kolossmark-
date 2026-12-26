// Als App installieren (PWA): Android/Chrome liefert ein Installations-Ereignis, iPhone/iPad nur den Weg über „Teilen“.
// Auf dem iPhone sind Web-Benachrichtigungen erst in der installierten App möglich.
import { computed, ref } from 'vue'

interface InstallEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }
const evt = ref<InstallEvent | null>(null)
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); evt.value = e as InstallEvent })
  window.addEventListener('appinstalled', () => { evt.value = null })
}
const nav = typeof navigator !== 'undefined' ? navigator : null
export const isStandalone = typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || (nav as Navigator & { standalone?: boolean } | null)?.standalone === true)
// iPadOS meldet sich als Mac, hat aber Touch
export const isIOS = !!nav && (/iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1))
export const isPhone = () => typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches ?? false) && Math.min(window.innerWidth, window.innerHeight) <= 760
/** Kann man hier installieren? (Android: Ereignis liegt vor; iPhone: Safari außerhalb der App) */
export const canInstall = computed(() => !isStandalone && (!!evt.value || isIOS))
export const installMode = computed<'prompt' | 'ios' | null>(() => isStandalone ? null : evt.value ? 'prompt' : isIOS ? 'ios' : null)
/** Zeigt den Installationsdialog des Browsers. Gibt true zurück, wenn installiert wurde. */
export async function promptInstall(): Promise<boolean> {
  const e = evt.value
  if (!e) return false
  await e.prompt()
  const r = await e.userChoice.catch(() => ({ outcome: 'dismissed' as const }))
  evt.value = null
  return r.outcome === 'accepted'
}
