// Paket k2: kleiner Helfer für Knöpfe, die einen Server-Aufruf auslösen (Sperre, Fehlertext, Erfolgsmeldung).
import { ref } from 'vue'
import { failMsg } from './firebase'
import { toast } from './toast'

export function useK2Run() {
  const busy = ref(false)
  const error = ref('')
  async function run(fn: () => Promise<unknown>, ok = ''): Promise<boolean> {
    if (busy.value) return false
    error.value = ''; busy.value = true
    try { await fn(); if (ok) toast(ok, '', 'success', 3000); return true } catch (e) { error.value = failMsg(e); return false } finally { busy.value = false }
  }
  return { busy, error, run }
}

/** Zufällige Anfrage-Kennung (macht ein doppeltes Absenden unschädlich). */
export function newReqId(): string {
  const a = new Uint8Array(9)
  try { crypto.getRandomValues(a) } catch { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256) }
  return Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 24)
}
