// v0.104 r8: Render-Schleife nur laufen lassen, solange Element sichtbar und Tab im Vordergrund ist.
// start()/stop() muessen idempotent sein. Gibt eine Aufraeum-Funktion zurueck.
export function watchLoop(el: Element | null, start: () => void, stop: () => void): () => void {
  let onScreen = true
  let running = true
  const sync = () => {
    const want = onScreen && !document.hidden
    if (want === running) return
    running = want
    if (want) start(); else stop()
  }
  const io = el && typeof IntersectionObserver !== 'undefined'
    ? new IntersectionObserver((en) => { onScreen = en.some((x) => x.isIntersecting); sync() })
    : null
  if (el) io?.observe(el)
  document.addEventListener('visibilitychange', sync)
  return () => { io?.disconnect(); document.removeEventListener('visibilitychange', sync) }
}
