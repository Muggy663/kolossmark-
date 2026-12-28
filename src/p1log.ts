// v0.105 p1: lokales Akku-Protokoll. Alles bleibt im Speicher dieses Tabs: kein Senden, kein Speichern, kein Tracking.
// Pro Minute ein Messpunkt (Bilder/s, Takte/min, Akkustand); die letzten 60 Punkte bleiben erhalten.
import { ticksPerMinute } from './r8tick'
export interface LogSample {
  /** Zeitstempel (ms) */
  at: number
  /** Gezeichnete Bilder pro Sekunde, Mittel ueber die letzte Messspanne */
  fps: number
  /** Takte pro Minute */
  tpm: number
  /** Akkustand 0..1 oder null, wenn die Battery API fehlt */
  battery: number | null
  charging: boolean | null
}
export const LOG_MAX = 60
/** Haengt einen Punkt an und kuerzt auf die letzten max Punkte (rein, fuer Tests). */
export function pushSample(list: LogSample[], s: LogSample, max = LOG_MAX): LogSample[] {
  const out = list.concat(s)
  return out.length > max ? out.slice(out.length - max) : out
}
/** Bilder pro Sekunde aus Zaehler und Spanne in ms. */
export function fpsOf(frames: number, spanMs: number): number {
  return spanMs > 0 ? Math.round((frames * 10_000) / spanMs) / 10 : 0
}
/** Akkuverbrauch in Prozentpunkten pro Stunde ueber die Punkte (null, wenn zu wenig Daten oder geladen wurde). */
export function drainPerHour(list: LogSample[]): number | null {
  const pts = list.filter((s) => s.battery != null)
  if (pts.length < 2) return null
  const a = pts[0]; const b = pts[pts.length - 1]
  if (pts.some((s) => s.charging)) return null
  const h = (b.at - a.at) / 3_600_000
  if (h < 0.05) return null
  return Math.round((((a.battery as number) - (b.battery as number)) * 100 / h) * 10) / 10
}
let samples: LogSample[] = []
let frames = 0
let lastMark = typeof performance !== 'undefined' ? performance.now() : 0
const startedAt = Date.now()
let timer = 0
let bat: { level: number; charging: boolean } | null = null
const listeners = new Set<() => void>()
/** Ein gezeichnetes Bild melden (Render-Schleifen). */
export function logFrame() { frames++ }
export function sessionMs(): number { return Date.now() - startedAt }
export function getSamples(): LogSample[] { return samples }
/** Aktuelle Momentaufnahme, ohne den Zaehler zurueckzusetzen. */
export function liveSample(): LogSample {
  const span = performance.now() - lastMark
  return { at: Date.now(), fps: fpsOf(frames, span), tpm: ticksPerMinute(), battery: bat ? bat.level : null, charging: bat ? bat.charging : null }
}
export function onLog(fn: () => void): () => void { listeners.add(fn); return () => { listeners.delete(fn) } }
function mark() {
  if (document.hidden) { frames = 0; lastMark = performance.now(); return }
  samples = pushSample(samples, liveSample())
  frames = 0; lastMark = performance.now()
  listeners.forEach((f) => f())
}
/** Wird aus dem Takt aufgerufen (App.vue). Startet beim ersten Aufruf den Minutenzaehler. */
export function logTick() {
  if (timer || typeof window === 'undefined') return
  timer = window.setInterval(mark, 60_000)
  try {
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean }> }
    nav.getBattery?.().then((b) => { bat = b as { level: number; charging: boolean } }).catch(() => { /* nicht unterstuetzt */ })
  } catch { /* nicht unterstuetzt */ }
}