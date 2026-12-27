// Benachrichtigungen: lokal (Tab im Hintergrund) und Push über Firebase Cloud Messaging (App geschlossen).
// iPhone: Benachrichtigungen gibt es nur, wenn Kolossmark über „Teilen → Zum Home-Bildschirm“ installiert ist (iOS 16.4+).
import { ref } from 'vue'
import { getMessaging, getToken, isSupported } from 'firebase/messaging'
import { app, api } from './firebase'
import { t } from './i18n'

/** Öffentlicher Web-Push-Schlüssel (Firebase-Konsole → Projekteinstellungen → Cloud Messaging → Web-Push-Zertifikate). */
const VAPID_KEY = import.meta.env.VITE_VAPID_KEY ?? ''

export const notifySupported = typeof window !== 'undefined' && 'Notification' in window && 'serviceWorker' in navigator
export const notifyOn = ref(notifySupported && Notification.permission === 'granted' && localStorage.getItem('km-notify') !== '0')
export const isStandalone = typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true)
export const isIOS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod/.test(navigator.userAgent)

let reg: ServiceWorkerRegistration | null = null
export async function registerSW() {
  if (!('serviceWorker' in navigator)) return
  try { reg = await navigator.serviceWorker.register('/sw.js') } catch { /* z. B. Emulator ohne HTTPS */ }
}

/** Benachrichtigungen einschalten: Erlaubnis holen, Push-Token beim Server hinterlegen. */
export async function enableNotifications(): Promise<string> {
  if (!notifySupported) return isIOS && !isStandalone
    ? t('Auf dem iPhone: Kolossmark über „Teilen → Zum Home-Bildschirm“ installieren und dort öffnen.')
    : t('Dieser Browser unterstützt keine Benachrichtigungen.')
  const p = await Notification.requestPermission()
  if (p !== 'granted') return t('Benachrichtigungen wurden nicht erlaubt.')
  notifyOn.value = true
  localStorage.setItem('km-notify', '1')
  if (!reg) await registerSW()
  if (VAPID_KEY && reg && await isSupported()) {
    try {
      const token = await getToken(getMessaging(app), { vapidKey: VAPID_KEY, serviceWorkerRegistration: reg })
      if (token) await api.registerPush({ token })
    } catch { /* Push nicht verfügbar – lokale Meldungen gehen trotzdem */ }
  }
  return ''
}
export function disableNotifications() {
  notifyOn.value = false
  localStorage.setItem('km-notify', '0')
}

// Einstellung je Art (nur auf diesem Gerät): Bauten und Zucht, Flotten, Angriffe
export type NotifyType = 'build' | 'fleet' | 'attack'
const PREF_KEY = 'km-notify-types'
const loadPrefs = (): Record<NotifyType, boolean> => {
  const base = { build: true, fleet: true, attack: true }
  try { const o = JSON.parse(localStorage.getItem(PREF_KEY) ?? '{}') as Partial<Record<NotifyType, boolean>>; return { build: o.build !== false, fleet: o.fleet !== false, attack: o.attack !== false } } catch { return base }
}
export const notifyPrefs = ref(loadPrefs())
export function setNotifyType(k: NotifyType, on: boolean) {
  notifyPrefs.value = { ...notifyPrefs.value, [k]: on }
  try { localStorage.setItem(PREF_KEY, JSON.stringify(notifyPrefs.value)) } catch { /* privat */ }
}
export const notifyTypeOf = (tag: string): NotifyType => tag.startsWith('attack') ? 'attack' : tag.startsWith('fleet') ? 'fleet' : 'build'
const notifyTypeOn = (k: NotifyType) => notifyPrefs.value[k]
/** Lokale Meldung, nur wenn der Tab gerade nicht sichtbar ist. */
export function localNotify(title: string, body: string, tag?: string) {
  if (!notifyOn.value || !document.hidden || Notification.permission !== 'granted') return
  if (tag && !notifyTypeOn(notifyTypeOf(tag))) return
  const opts: NotificationOptions = { body, icon: '/icon-192.png', badge: '/badge.png', tag }
  if (reg) void reg.showNotification(title, opts)
  else try { new Notification(title, opts) } catch { /* iOS ohne Service Worker */ }
}

// ── Zeitgesteuerte Meldungen (Bau fertig, Flotte zurück …) ──
export interface Upcoming { at: number; title: string; body: string; tag: string }
const timers = new Map<string, number>()
/** Plant Meldungen neu. Bekannte Ereignisse behalten ihren Timer. */
export function scheduleUpcoming(list: Upcoming[], now: number, serverOffset = 0) {
  const keep = new Set<string>()
  for (const u of list) {
    const key = `${u.tag}:${u.at}`
    keep.add(key)
    if (timers.has(key) || u.at <= now) continue
    const delay = Math.min(u.at - now + 1500, 2 ** 31 - 1)
    timers.set(key, window.setTimeout(() => { timers.delete(key); localNotify(u.title, u.body, u.tag) }, delay - serverOffset * 0))
  }
  for (const [key, id] of timers) if (!keep.has(key)) { clearTimeout(id); timers.delete(key) }
}
