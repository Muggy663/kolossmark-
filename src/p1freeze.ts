// v0.105 p1: 3D-Standbild. Eine fertig gerenderte, ruhende 3D-Szene wird als Bild gezeigt und die Render-Schleife gestoppt,
// bis der Nutzer die Szene anfasst (Zeiger, Touch, Rad). Nicht in der Leistungsstufe "hoch".
// Alle refreshMs wird kurz neu gerendert, damit Uhr-abhaengige Dinge (Fortschrittsringe, Tag/Nacht) nicht ewig stehen.
import { perfLevel } from './prefs'
import { shouldFreezeScene } from './p1power'
import { isTouch } from './powerSaver'

export interface Freezer {
  /** Direkt NACH renderer.render() im selben Bild aufrufen (zaehlt Bilder, macht ggf. das Standbild). */
  onFrame(): void
  /** Aufwecken (Nutzer fasst an, Daten haben sich geaendert). */
  thaw(): void
  isFrozen(): boolean
  dispose(): void
}
export interface FreezerOpts {
  host: HTMLElement
  canvas: HTMLCanvasElement
  /** Render-Schleife wieder anwerfen (idempotent). */
  resume: () => void
  /** Render-Schleife stoppen (idempotent). */
  pause: () => void
  /** Ruhe in ms ohne Anfassen bis zum Standbild */
  afterMs?: number
  /** Auffrischung des Standbilds */
  refreshMs?: number
  /** Zusatzbedingung, z. B. kein Sturm */
  enabled?: () => boolean
}

export function createFreezer(o: FreezerOpts): Freezer {
  const afterMs = o.afterMs ?? 8000
  const refreshMs = o.refreshMs ?? 20_000
  let frames = 0
  let lastTouch = performance.now()
  let img: HTMLImageElement | null = null
  let frozen = false
  let timer = 0
  const dropImg = () => { img?.remove(); img = null }
  const arm = () => { window.clearTimeout(timer); timer = window.setTimeout(refresh, refreshMs) }
  const refresh = () => {
    // Kurz wieder rendern; onFrame legt danach ein frisches Standbild an (altes bleibt bis dahin stehen)
    if (!frozen) return
    frozen = false; frames = 0
    o.resume()
  }
  const touch = () => thaw()
  function thaw() {
    lastTouch = performance.now(); frames = 0
    window.clearTimeout(timer)
    if (!frozen && !img) return
    frozen = false; dropImg(); o.resume()
  }
  function onFrame() {
    if (frozen) return
    frames++
    // v0.106.1: Auf Handys/Tablets kein Standbild (Bildtausch flackerte, JPEG ohne Transparenz zeigte kurz schwarze Flächen)
    if (isTouch || !(o.enabled?.() ?? true)) { frames = 0; return }
    const interacting = performance.now() - lastTouch < afterMs
    if (!shouldFreezeScene(perfLevel.value, frames, interacting)) return
    try {
      const url = o.canvas.toDataURL('image/png')
      if (url.length < 200) return // leeres Bild: nicht einfrieren
      const next = new Image()
      next.src = url
      next.alt = ''
      next.setAttribute('aria-hidden', 'true')
      next.setAttribute('style', 'position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none;display:block')
      if (getComputedStyle(o.host).position === 'static') o.host.style.position = 'relative'
      const host = o.host
      const place = () => { if (!frozen) return; host.appendChild(next); dropImg(); img = next }
      if (typeof next.decode === 'function') next.decode().then(place, () => { /* nicht dekodierbar: Leinwand bleibt stehen */ })
      else place()
    } catch { return /* Bild nicht lesbar: weiter normal zeichnen */ }
    frozen = true
    o.pause()
    arm()
  }
  const evs = ['pointerdown', 'pointermove', 'touchstart', 'wheel'] as const
  for (const e of evs) o.host.addEventListener(e, touch, { passive: true })
  return {
    onFrame, thaw,
    isFrozen: () => frozen,
    dispose() {
      window.clearTimeout(timer)
      for (const e of evs) o.host.removeEventListener(e, touch)
      dropImg(); frozen = false
    },
  }
}
