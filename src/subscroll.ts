// Unterpunkt-Wechsel (Bauen, Genom, Werft) ohne Sprung: Die Leiste, die angetippt wurde, bleibt an derselben
// Bildschirmstelle, auch wenn die Liste darunter plötzlich viel kürzer oder länger ist (v0.101).
import { nextTick } from 'vue'

/** Führt `change` aus und hält danach `anchor` (die angetippte Leiste) an der gleichen Stelle im scrollenden Basisfenster. */
export async function keepAnchor(anchor: Element | null, change: () => void) {
  const root = anchor?.closest('aside.base') as HTMLElement | null
  if (!anchor || !root) { change(); return }
  const y0 = anchor.getBoundingClientRect().top
  change()
  await nextTick()
  const dy = anchor.getBoundingClientRect().top - y0
  // sofort, nicht weich: weiches Scrollen kämpft auf dem Handy mit dem Schwung des Fingers
  if (Math.abs(dy) > 1) root.scrollTop += dy
}
