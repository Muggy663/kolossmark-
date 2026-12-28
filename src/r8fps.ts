// v0.104 r8: Entwickler-Overlay, nur mit ?fps=1 in der URL. Zeigt Bilder/s und Takte/min. Sendet und speichert nichts.
import { ticksPerMinute } from './r8tick'

export function initFpsOverlay() {
  if (typeof window === 'undefined' || !/[?&]fps=1\b/.test(location.search)) return
  const el = document.createElement('div')
  el.setAttribute('style', 'position:fixed;left:6px;bottom:6px;z-index:99999;padding:3px 7px;border-radius:8px;background:rgba(0,0,0,.65);color:#7dffb0;font:11px/1.3 monospace;pointer-events:none;white-space:pre')
  document.body.appendChild(el)
  // v0.105 p1: Knopf "Protokoll" oeffnet das lokale Akku-Protokoll als schwebendes Feld
  const btn = document.createElement('button')
  btn.textContent = 'Protokoll'
  btn.setAttribute('style', 'position:fixed;left:6px;bottom:44px;z-index:99999;padding:3px 8px;border-radius:8px;border:1px solid #7dffb0;background:rgba(0,0,0,.75);color:#7dffb0;font:11px monospace;cursor:pointer')
  let panel: HTMLElement | null = null
  let unmount: (() => void) | null = null
  btn.addEventListener('click', async () => {
    if (panel) { unmount?.(); panel.remove(); panel = null; unmount = null; return }
    const [{ createApp }, { default: P1PowerLog }] = await Promise.all([import('vue'), import('./components/P1PowerLog.vue')])
    panel = document.createElement('div')
    panel.setAttribute('style', 'position:fixed;left:6px;bottom:72px;z-index:99999;width:min(280px,90vw);padding:10px;border-radius:12px;background:rgba(8,11,28,.92);color:#e8ecff;border:1px solid rgba(255,255,255,.15)')
    document.body.appendChild(panel)
    const app = createApp(P1PowerLog)
    app.mount(panel)
    unmount = () => app.unmount()
  })
  document.body.appendChild(btn)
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
