// Wischgesten (v0.105, Paket p2): Reiter wechseln und Fenster nach unten wegwischen.
// Die Erkennung ist eine reine Funktion (testbar), die Anbindung an den Browser steht darunter.
import { lessMotion } from './prefs'

export type SwipeDir = 'left' | 'right' | 'up' | 'down'
export interface SwipeOpts {
  /** Mindestweg in Pixeln (waagerecht). */
  minX?: number
  /** Mindestweg in Pixeln (senkrecht). */
  minY?: number
  /** Höchstens so viele Grad neben der Achse. */
  maxAngle?: number
  /** Höchstdauer in Millisekunden. */
  maxMs?: number
}
export const SWIPE_DEFAULTS = { minX: 60, minY: 90, maxAngle: 28, maxMs: 800 } as const

/** Richtung einer Wischbewegung oder null, wenn sie zu kurz, zu langsam oder zu schräg ist. */
export function classifySwipe(dx: number, dy: number, ms: number, o: SwipeOpts = {}): SwipeDir | null {
  const { minX, minY, maxAngle, maxMs } = { ...SWIPE_DEFAULTS, ...o }
  if (!(ms >= 0) || ms > maxMs) return null
  const ax = Math.abs(dx), ay = Math.abs(dy)
  if (ax === 0 && ay === 0) return null
  const deg = (a: number, b: number) => (Math.atan2(a, b) * 180) / Math.PI // Abweichung von der Hauptachse
  if (ax >= ay) {
    if (ax < minX || deg(ay, ax) > maxAngle) return null
    return dx < 0 ? 'left' : 'right'
  }
  if (ay < minY || deg(ax, ay) > maxAngle) return null
  return dy < 0 ? 'up' : 'down'
}

/** Nächster oder vorheriger Reiter (nicht über die Enden hinaus). Wischen nach links = weiter. */
export function neighbourTab<T>(list: readonly T[], current: T, dir: 'left' | 'right'): T | null {
  const i = list.indexOf(current)
  if (i < 0) return null
  const j = dir === 'left' ? i + 1 : i - 1
  return j >= 0 && j < list.length ? list[j] : null
}

const NO_SWIPE = 'input,textarea,select,canvas,[contenteditable],[data-noswipe],input[type=range]'
/** Liegt der Startpunkt in etwas, das selbst waagerecht scrollt (Listen, Karten) oder Gesten braucht? */
export function startsInHScroller(start: Element | null, stopAt: Element): boolean {
  for (let e: Element | null = start; e && e !== stopAt.parentElement; e = e.parentElement) {
    if (e.matches?.(NO_SWIPE)) return true
    if (!(e instanceof HTMLElement)) continue
    if (e.scrollWidth > e.clientWidth + 2) {
      const ox = getComputedStyle(e).overflowX
      if (ox === 'auto' || ox === 'scroll') return true
    }
  }
  return false
}

interface Track { x: number; y: number; t: number; target: Element | null }
function trackOf(e: TouchEvent): Track | null {
  if (e.touches.length !== 1) return null
  const p = e.touches[0]
  return { x: p.clientX, y: p.clientY, t: Date.now(), target: e.target as Element | null }
}

/** Links/rechts wischen im Element ruft onSwipe auf. Löst nicht aus beim Scrollen waagerechter Listen. */
export function attachHSwipe(root: HTMLElement, onSwipe: (dir: 'left' | 'right') => void): () => void {
  let s: Track | null = null
  const down = (e: TouchEvent) => { s = trackOf(e); if (s && startsInHScroller(s.target, root)) s = null }
  const up = (e: TouchEvent) => {
    if (!s || e.changedTouches.length !== 1) { s = null; return }
    const p = e.changedTouches[0]
    const d = classifySwipe(p.clientX - s.x, p.clientY - s.y, Date.now() - s.t)
    s = null
    if (d === 'left' || d === 'right') onSwipe(d)
  }
  const cancel = () => { s = null }
  root.addEventListener('touchstart', down, { passive: true })
  root.addEventListener('touchend', up, { passive: true })
  root.addEventListener('touchcancel', cancel, { passive: true })
  return () => { root.removeEventListener('touchstart', down); root.removeEventListener('touchend', up); root.removeEventListener('touchcancel', cancel) }
}

/** Nur der Kopfbereich eines Fensters (oberste Pixel) zählt als Griff. */
export const SHEET_GRIP_HEIGHT = 72
export function inGrip(startY: number, topY: number, height = SHEET_GRIP_HEIGHT): boolean {
  return startY >= topY && startY - topY <= height
}

/** Nach unten wischen vom Kopf eines Fensters (nur wenn der Inhalt ganz oben steht). onClose bekommt true bei Erfolg. */
export function attachSheetSwipe(root: HTMLElement, getTop: () => { top: number; scrollTop: number }, onClose: () => void, follow?: HTMLElement): () => void {
  let s: Track | null = null
  let dragging = false
  const reset = () => { if (follow) { follow.style.transition = ''; follow.style.transform = '' } dragging = false }
  const down = (e: TouchEvent) => {
    s = trackOf(e)
    if (!s) return
    const g = getTop()
    if (g.scrollTop > 0 || !inGrip(s.y, g.top)) s = null
  }
  const move = (e: TouchEvent) => {
    if (!s || !follow || lessMotion.value || e.touches.length !== 1) return
    const dy = e.touches[0].clientY - s.y, dx = e.touches[0].clientX - s.x
    if (dy > 12 && Math.abs(dx) < dy) { dragging = true; follow.style.transition = 'none'; follow.style.transform = `translateY(${Math.min(dy, 220)}px)` }
  }
  const up = (e: TouchEvent) => {
    const t = s; s = null
    const was = dragging
    if (was) reset()
    if (!t || e.changedTouches.length !== 1) return
    const p = e.changedTouches[0]
    if (classifySwipe(p.clientX - t.x, p.clientY - t.y, Date.now() - t.t) === 'down') onClose()
  }
  const cancel = () => { s = null; if (dragging) reset() }
  root.addEventListener('touchstart', down, { passive: true })
  root.addEventListener('touchmove', move, { passive: true })
  root.addEventListener('touchend', up, { passive: true })
  root.addEventListener('touchcancel', cancel, { passive: true })
  return () => { root.removeEventListener('touchstart', down); root.removeEventListener('touchmove', move); root.removeEventListener('touchend', up); root.removeEventListener('touchcancel', cancel) }
}

// Fenster der Seite (gleiche Auswahl wie src/windowfx.ts). Selektoren ohne Leerzeichen, damit der i18n-Extraktor sie nicht für Texte hält.
const MODALS = '.overlay>.modal,.acc-back>.acc,.legal-back>.legal'
const CLOSE_BTN = ':scope>:is(.x,.close):first-child,:scope>header>.x'
let installed = false
/** Einmal beim Start: Wischen nach unten schließt jedes Modalfenster über dessen eigenen Schließen-Knopf. */
export function initSheetSwipe() {
  if (installed || typeof document === 'undefined') return
  installed = true
  let modal: HTMLElement | null = null
  let s: Track | null = null
  let dragging = false
  const clear = () => { if (modal) { modal.style.transition = ''; modal.style.transform = '' } dragging = false }
  document.addEventListener('touchstart', (e) => {
    s = trackOf(e); modal = null
    if (!s) return
    const m = s.target?.closest?.(MODALS) as HTMLElement | null
    if (!m || m.classList.contains('dive') || m.classList.contains('tower')) { s = null; return }
    const sc = m.classList.contains('legal') ? (m.querySelector('article') as HTMLElement | null) : m
    if ((sc?.scrollTop ?? 0) > 0 || !inGrip(s.y, m.getBoundingClientRect().top)) { s = null; return }
    modal = m
  }, { passive: true })
  document.addEventListener('touchmove', (e) => {
    if (!s || !modal || lessMotion.value || e.touches.length !== 1) return
    const dy = e.touches[0].clientY - s.y, dx = e.touches[0].clientX - s.x
    if (dy > 12 && Math.abs(dx) < dy) { dragging = true; modal.style.transition = 'none'; modal.style.transform = `translateY(${Math.min(dy, 240)}px)` }
  }, { passive: true })
  document.addEventListener('touchend', (e) => {
    const t = s, m = modal; s = null; modal = null
    if (dragging && m) { m.style.transition = ''; m.style.transform = ''; dragging = false }
    if (!t || !m || e.changedTouches.length !== 1) return
    const p = e.changedTouches[0]
    if (classifySwipe(p.clientX - t.x, p.clientY - t.y, Date.now() - t.t) !== 'down') return
    (m.querySelector(CLOSE_BTN) as HTMLElement | null)?.click()
  }, { passive: true })
  document.addEventListener('touchcancel', () => { s = null; modal = null; clear() }, { passive: true })
}
