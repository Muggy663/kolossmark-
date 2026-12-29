// Akku sparen: gemeinsame Bildraten-Bremse, Sparmodus (manuell oder automatisch bei schwachem Akku) und Aufloesungs-Grenzen.
// Alle Render-Schleifen fragen makeGate() ab: Bei Ruhe (keine Eingabe) wird seltener gezeichnet, im Hintergrund gar nicht.
import { ref, computed, watch } from 'vue'
import { perfLevel, type PerfLevel } from './prefs'
import { resolveSaver, resolveDpr, resolveAa, resolveFrameInterval, perfProfile } from './p1power'

import { logFrame } from './p1log'
const KEY = 'km-saver'
function readManual(): boolean | null {
  try { const v = localStorage.getItem(KEY); return v === '1' ? true : v === '0' ? false : null } catch { return null }
}
const manual = ref<boolean | null>(readManual())
const batteryLow = ref(false)
/** Sparmodus aktiv? Handeingabe gewinnt, sonst entscheidet der Akkustand (unter 20 % und nicht am Ladekabel). */
/** v0.105 p1: Die Leistungsstufe (prefs.perfLevel) bestimmt mit: sparsam = immer an, hoch = nur per Handschalter. */
export const saver = computed(() => resolveSaver(perfLevel.value, manual.value, batteryLow.value))
export function setSaver(on: boolean) {
  manual.value = on
  try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* Speicher gesperrt */ }
  // Schalter und Stufe bleiben gleich: an = sparsam, aus = ausgewogen (hoch bleibt hoch)
  if (on) perfLevel.value = 'sparsam'; else if (perfLevel.value === 'sparsam') perfLevel.value = 'ausgewogen'
}
// Stufe von aussen geaendert (Einstellungsfenster): Handschalter nachziehen. Bei sparsam an, sonst bei Verlassen automatisch/aus.
watch(perfLevel, (lv) => {
  if (lv === 'sparsam') { if (manual.value !== true) { manual.value = true; try { localStorage.setItem(KEY, '1') } catch { /* gesperrt */ } } }
  else if (manual.value === true) { manual.value = null; try { localStorage.removeItem(KEY) } catch { /* gesperrt */ } }
}, { flush: 'sync' })
// Alter Stand: Handschalter an, Stufe noch 'ausgewogen' (vor v0.105) -> Stufe sparsam
if (manual.value === true && perfLevel.value === 'ausgewogen') perfLevel.value = 'sparsam'

/**
 * Fuer das Einstellungsfenster (Paket p12): Leistungsstufe setzen. Der Sparmodus folgt automatisch
 * (sparsam = an; ausgewogen/hoch = Handschalter wird zurueckgesetzt, bei "ausgewogen" gilt wieder die Akku-Automatik).
 */
export function setPerfLevel(level: PerfLevel) { perfLevel.value = level }
/** Touch-Geraet (Handy/Tablet): hier gelten schaerfere Grenzen und kein Weichzeichner. */
export const isTouch = typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches

let lastInput = typeof performance !== 'undefined' ? performance.now() : 0
/** Meldet, dass der Spieler gerade etwas tut (Kamerafahrten usw. zeichnen dann wieder mit voller Rate). */
export function wake() {
  lastInput = performance.now()
  // v0.106.2: Leerlauf-Pause sofort aufheben (sonst blieben frisch geöffnete Fenster bis zu 15 s im ersten Animationsbild stehen – unsichtbar)
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('akku-idle')) document.documentElement.classList.remove('akku-idle')
}
/** Millisekunden seit der letzten Eingabe (v0.104 r8: fuer die Taktrate). */
export function idleMs(): number { return performance.now() - lastInput }

/** Kleinster Abstand zwischen zwei gezeichneten Bildern in ms (0 = voll, Infinity = gar nicht zeichnen). */
export function frameInterval(now: number): number {
  return resolveFrameInterval(perfLevel.value, saver.value, typeof document !== 'undefined' && document.hidden, now - lastInput)
}
/** Bremse fuer eine Render-Schleife: if (!gate(now)) { raf = requestAnimationFrame(frame); return } */
export function makeGate(cap = Infinity, countFrames = true) {
  let last = 0
  return (now: number): boolean => {
    let iv = frameInterval(now)
    if (iv === Infinity) return false
    if (!saver.value) iv = Math.min(iv, cap) // cap: Szenen mit Handlung (Turm) nie unter ca. 30 Bilder/s
    if (iv > 0 && now - last < iv - 4) return false
    last = now
    if (countFrames) logFrame() // v0.105 p1: Akku-Protokoll (nur Zaehler im Speicher)
    return true
  }
}

/** Pixelverhaeltnis fuer WebGL: Handy hoechstens 1.5, Sparmodus 1. */
export function dprCap(max = 2): number {
  return resolveDpr(perfLevel.value, saver.value, window.devicePixelRatio || 1, isTouch, max)
}
/** Kantenglaettung: am Rechner ohne Sparmodus, in der Stufe "hoch" auch am Handy. */
export function aaOk(): boolean { return resolveAa(perfLevel.value, saver.value, isTouch) }
/** Schatten: wie Kantenglaettung. */
export function shadowsOk(): boolean { return resolveAa(perfLevel.value, saver.value, isTouch) }
/** 3D-Standbild erlaubt (nicht in der Stufe "hoch")? */
export function freezeAllowed(): boolean { return perfProfile(perfLevel.value).freezeScenes }

let started = false
/** Einmal beim Start aufrufen (main.ts / App.vue): Klassen am <html>, Eingabe-Wecker, Akku-Beobachtung. */
export function initPowerSaver() {
  if (started || typeof window === 'undefined') return
  started = true
  const root = document.documentElement
  root.classList.toggle('akku-lite', isTouch)
  watch(saver, (v) => root.classList.toggle('akku-spar', v), { immediate: true })
  // Zierbewegung per CSS pausieren: Seite im Hintergrund (akku-away) oder 3 Minuten ohne Eingabe (akku-idle)
  document.addEventListener('visibilitychange', () => root.classList.toggle('akku-away', document.hidden))
  window.setInterval(() => root.classList.toggle('akku-idle', performance.now() - lastInput > 180_000), 15_000)
  for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart', 'touchmove']) window.addEventListener(ev, wake, { passive: true, capture: true })
  try {
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener(t: string, f: () => void): void }> }
    nav.getBattery?.().then((b) => {
      const upd = () => { batteryLow.value = b.level < 0.2 && !b.charging }
      upd(); b.addEventListener('levelchange', upd); b.addEventListener('chargingchange', upd)
    }).catch(() => { /* nicht unterstuetzt */ })
  } catch { /* nicht unterstuetzt */ }
}
/** Fuer Komponenten: waehrend der Sparmodus laeuft, 2D statt 3D. */
export const forceFlat = computed(() => saver.value)
