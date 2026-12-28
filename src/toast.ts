import { reactive } from 'vue'
import { sfx } from './sound'
import { t as tl } from './i18n'
import { haptic, hapticForToast } from './p2haptics'
export interface Toast { id: number; title: string; text?: string; kind: 'success' | 'info' | 'warn' | 'epic' }
export const toasts = reactive<Toast[]>([])
let nextId = 1
const timers = new Map<number, number>()
/** Hinweis sofort entfernen (Tippen auf die Meldung). */
export function dismissToast(id: number) {
  const i = toasts.findIndex((x) => x.id === id)
  if (i >= 0) toasts.splice(i, 1)
  const tm = timers.get(id)
  if (tm) { clearTimeout(tm); timers.delete(id) }
}
export function toast(title: string, text = '', kind: Toast['kind'] = 'info', ms = 4500) {
  const t: Toast = { id: nextId++, title: tl(title), text: tl(text), kind }
  // Gleiche Meldung nicht doppelt stapeln (z. B. bei schnellem Doppeltippen): die alte durch die neue ersetzen
  const dup = toasts.find((x) => x.title === t.title && (x.text ?? '') === (t.text ?? '') && x.kind === t.kind)
  if (dup) dismissToast(dup.id)
  toasts.push(t)
  if (toasts.length > 4) dismissToast(toasts[0].id)
  sfx(kind === 'epic' ? 'reward' : kind === 'warn' ? 'alarm' : kind === 'success' ? 'done' : 'click')
  const hk = hapticForToast(kind, title, text)
  if (hk) haptic(hk)
  timers.set(t.id, window.setTimeout(() => dismissToast(t.id), ms))
}
