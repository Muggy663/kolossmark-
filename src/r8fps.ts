// v0.104 r8: Entwickler-Overlay, nur mit ?fps=1 in der URL. Zeigt Bilder/s und Takte/min. Sendet und speichert nichts.
import { ticksPerMinute } from './r8tick'

export function initFpsOverlay() {
  if (typeof window === 'undefined' || !/[?&]fps=1\b/.test(location.search)) return
  const el = document.createElement('div')
  el.setAttribute('style', 'position:fixed;left:6px;bottom:6px;z-index:99999;padding:3px 7px;border-radius:8px;background:rgba(0,0,0,.65);color:#7dffb0;font:11px/1.3 monospace;pointer-events:none;white-space:pre')
  document.body.appendChild(el)
  let frames = 0
  let last = performance.now()
  const loop = (t: number) => {
    frames++
    if (t - last >= 1000) {
      const fps = Math.round((frames * 1000) / (t - last))
      el.textContent = `${fps} fps\nTakt ${ticksPerMinute()}/min`
      frames = 0; last = t
    }
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
}
