// Rangliste einmal laden und 5 min zwischenspeichern (spart Lesezugriffe, z. B. für den Stärkeschutz-Hinweis).
import { doc, getDoc } from 'firebase/firestore'
import { db } from './firebase'
import { WORLD_ID } from './shared/world'
import type { Rankings } from './shared/ranking'

let cache: { at: number; data: Rankings | null } | null = null
let pending: Promise<Rankings | null> | null = null
export async function cachedRankings(): Promise<Rankings | null> {
  if (cache && Date.now() - cache.at < 5 * 60_000) return cache.data
  // Gleichzeitige Aufrufe teilen sich eine einzige Leseanfrage
  if (!pending) {
    pending = getDoc(doc(db, 'world', WORLD_ID, 'meta', 'rankings'))
      .then((snap) => { cache = { at: Date.now(), data: snap.exists() ? (snap.data() as Rankings) : null }; return cache.data })
      .finally(() => { pending = null })
  }
  return pending
}
