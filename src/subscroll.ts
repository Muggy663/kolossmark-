// Unterpunkt-Wechsel (Bauen, Genom, Werft) ohne Sprung: Die Leiste, die angetippt wurde, bleibt an derselben
// Bildschirmstelle, auch wenn die Liste darunter plötzlich viel kürzer oder länger ist (v0.101).
import { nextTick } from 'vue'

/** Führt `change` aus und hält danach `anchor` (die angetippte Leiste) an der gleichen Stelle im scrollenden Basisfenster. */
export async function keepAnchor(anchor: Element | null, change: () => void) {
  const root = anchor?.closest('aside.base') as HTMLElement | null
  if (!anchor || !root) {
    // Ohne Basisfenster (z. B. Seite scrollt selbst): die Leiste an der Stelle halten, indem die Seite mitscrollt
    const y = anchor?.getBoundingClientRect().top
    change()
    if (anchor && y !== undefined) { await nextTick(); const d = anchor.getBoundingClientRect().top - y; if (Number.isFinite(d) && Math.abs(d) > 1) window.scrollBy(0, d) }
    return
  }
  const y0 = anchor.getBoundingClientRect().top
  change()
  await nextTick()
  const dy = anchor.getBoundingClientRect().top - y0
  // sofort, nicht weich: weiches Scrollen kämpft auf dem Handy mit dem Schwung des Fingers
  if (Number.isFinite(dy) && Math.abs(dy) > 1) root.scrollTop += dy
}
