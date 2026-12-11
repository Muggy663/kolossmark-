import { reactive } from 'vue'
import { sfx } from './sound'

export interface Toast { id: number; title: string; text?: string; kind: 'success' | 'info' | 'warn' | 'epic' }

export const toasts = reactive<Toast[]>([])
let nextId = 1

export function toast(title: string, text = '', kind: Toast['kind'] = 'info', ms = 4500) {
  const t: Toast = { id: nextId++, title, text, kind }
  toasts.push(t)
  if (toasts.length > 4) toasts.shift()
  sfx(kind === 'epic' ? 'reward' : kind === 'warn' ? 'alarm' : kind === 'success' ? 'done' : 'click')
  setTimeout(() => {
    const i = toasts.findIndex((x) => x.id === t.id)
    if (i >= 0) toasts.splice(i, 1)
  }, ms)
}
