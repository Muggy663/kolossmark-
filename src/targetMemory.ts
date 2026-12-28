// Merkliste (Lesezeichen), zuletzt gewählte Ziele und die zuletzt je Ziel gesendete Flotte. Nur im Browser (localStorage), keine Server-Daten.
import { ref } from 'vue'

export interface TargetRef { id: string; name: string }
const FAV_KEY = 'km-fav-targets'
const REC_KEY = 'km-recent-targets'
const LAST_PREFIX = 'km-last-fleet-at-'
const FAV_MAX = 12
const REC_MAX = 6

function read(key: string): TargetRef[] {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '[]')
    return Array.isArray(raw) ? raw.filter((x) => x && typeof x.id === 'string' && typeof x.name === 'string').slice(0, 20) : []
  } catch { return [] }
}
function write(key: string, v: TargetRef[]) { try { localStorage.setItem(key, JSON.stringify(v)) } catch { /* Speicher voll: egal */ } }

export const favTargets = ref<TargetRef[]>(read(FAV_KEY))
export const recentTargets = ref<TargetRef[]>(read(REC_KEY))

export const isFav = (id: string) => favTargets.value.some((x) => x.id === id)
/** Ziel merken oder wieder entfernen. Gibt zurück, ob es jetzt gemerkt ist. */
export function toggleFav(id: string, name: string): boolean {
  if (isFav(id)) { favTargets.value = favTargets.value.filter((x) => x.id !== id); write(FAV_KEY, favTargets.value); return false }
  favTargets.value = [{ id, name }, ...favTargets.value].slice(0, FAV_MAX)
  write(FAV_KEY, favTargets.value)
  return true
}
/** Ziel als zuletzt benutzt vermerken (neuestes zuerst, ohne Doppelte). */
export function pushRecent(id: string, name: string) {
  if (!id) return
  recentTargets.value = [{ id, name }, ...recentTargets.value.filter((x) => x.id !== id)].slice(0, REC_MAX)
  write(REC_KEY, recentTargets.value)
}
/** Bitte an die Sternenkarte: dieses Ziel anfliegen und auswählen (z. B. „Nochmal angreifen“ im Bericht). `n` zählt hoch, damit dasselbe Ziel erneut auslöst. */
export const focusRequest = ref<{ id: string; n: number } | null>(null)
let focusN = 0
export function requestFocus(id: string) { if (id) focusRequest.value = { id, n: ++focusN } }
/** Zuletzt gegen genau dieses Ziel gesendete Flotte (für „Nochmal wie gegen dieses Ziel“). */
export function lastFleetAt(id: string): Record<string, number> | null {
  try { const r = localStorage.getItem(LAST_PREFIX + id); return r ? JSON.parse(r) : null } catch { return null }
}
export function saveLastFleetAt(id: string, ships: Record<string, number>) {
  try { localStorage.setItem(LAST_PREFIX + id, JSON.stringify(ships)) } catch { /* Speicher voll: egal */ }
}
