// Akku sparen: gemeinsame Bildraten-Bremse, Sparmodus (manuell oder automatisch bei schwachem Akku) und Aufloesungs-Grenzen.
// Alle Render-Schleifen fragen makeGate() ab: Bei Ruhe (keine Eingabe) wird seltener gezeichnet, im Hintergrund gar nicht.
import { ref, computed, watch } from 'vue'

const KEY = 'km-saver'
function readManual(): boolean | null {
  try { const v = localStorage.getItem(KEY); return v === '1' ? true : v === '0' ? false : null } catch { return null }
}
const manual = ref<boolean | null>(readManual())
const batteryLow = ref(false)
/** Sparmodus aktiv? Handeingabe gewinnt, sonst entscheidet der Akkustand (unter 20 % und nicht am Ladekabel). */
export const saver = computed(() => manual.value ?? batteryLow.value)
export function setSaver(on: boolean) {
  manual.value = on
  try { localStorage.setItem(KEY, on ? '1' : '0') } catch { /* Speicher gesperrt */ }
}

/** Touch-Geraet (Handy/Tablet): hier gelten schaerfere Grenzen und kein Weichzeichner. */
export const isTouch = typeof window !== 'undefined' && !!window.matchMedia?.('(hover: none) and (pointer: coarse)').matches

let lastInput = typeof performance !== 'undefined' ? performance.now() : 0
/** Meldet, dass der Spieler gerade etwas tut (Kamerafahrten usw. zeichnen dann wieder mit voller Rate). */
export function wake() { lastInput = performance.now() }
/** Millisekunden seit der letzten Eingabe (v0.104 r8: fuer die Taktrate). */
export function idleMs(): number { return performance.now() - lastInput }

/** Kleinster Abstand zwischen zwei gezeichneten Bildern in ms (0 = voll, Infinity = gar nicht zeichnen). */
export function frameInterval(now: number): number {
  if (typeof document !== 'undefined' && document.hidden) return Infinity
  const idle = now - lastInput
  if (saver.value) return idle < 2000 ? 50 : 66
  if (idle < 2000) return 0
  return idle < 15000 ? 33 : 50
}
/** Bremse fuer eine Render-Schleife: if (!gate(now)) { raf = requestAnimationFrame(frame); return } */
export function makeGate(cap = Infinity) {
  let last = 0
  return (now: number): boolean => {
    let iv = frameInterval(now)
    if (iv === Infinity) return false
    if (!saver.value) iv = Math.min(iv, cap) // cap: Szenen mit Handlung (Turm) nie unter ca. 30 Bilder/s
    if (iv > 0 && now - last < iv - 4) return false
    last = now
    return true
  }
}

/** Pixelverhaeltnis fuer WebGL: Handy hoechstens 1.5, Sparmodus 1. */
export function dprCap(max = 2): number {
  const d = window.devicePixelRatio || 1
  if (saver.value) return 1
  return Math.min(d, isTouch ? Math.min(max, 1.5) : max)
}
/** Kantenglaettung nur am Rechner ohne Sparmodus. */
export function aaOk(): boolean { return !isTouch && !saver.value }
/** Schatten nur am Rechner ohne Sparmodus. */
export function shadowsOk(): boolean { return !isTouch && !saver.value }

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
