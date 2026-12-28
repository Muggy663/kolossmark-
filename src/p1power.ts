// v0.105 p1: reine Entscheidungslogik fuer Akku und Leistung (ohne Browser-Zugriff, daher testbar).
// Benutzt von powerSaver.ts, App.vue (Takt, Abos), den Render-Schleifen und dem Standbild der 3D-Szenen.
import type { PerfLevel } from './prefs'

export interface PerfProfile {
  /** Sparmodus erzwungen (nur 'sparsam') */
  forceSaver: boolean
  /** Sparmodus durch niedrigen Akku darf nicht anspringen ('hoch') */
  ignoreBattery: boolean
  /** Hoechstes Pixelverhaeltnis fuer WebGL (ohne Sparmodus) */
  dprMax: number
  /** Auch am Handy so hoch (hoch) oder Handy-Grenze 1.5 */
  dprOnTouch: boolean
  /** Kantenglaettung/Schatten auch am Handy */
  aaOnTouch: boolean
  /** Keine Drosselung bei Ruhe */
  fullRate: boolean
  /** 3D-Standbild nach dem ersten Rendern erlaubt */
  freezeScenes: boolean
}

export function perfProfile(level: PerfLevel): PerfProfile {
  if (level === 'hoch') return { forceSaver: false, ignoreBattery: true, dprMax: 2, dprOnTouch: true, aaOnTouch: true, fullRate: true, freezeScenes: false }
  if (level === 'sparsam') return { forceSaver: true, ignoreBattery: false, dprMax: 1, dprOnTouch: false, aaOnTouch: false, fullRate: false, freezeScenes: true }
  return { forceSaver: false, ignoreBattery: false, dprMax: 2, dprOnTouch: false, aaOnTouch: false, fullRate: false, freezeScenes: true }
}

/** Sparmodus aus Leistungsstufe, Handschalter (true/false/null = automatisch) und Akku. */
export function resolveSaver(level: PerfLevel, manual: boolean | null, batteryLow: boolean): boolean {
  if (level === 'sparsam') return true
  if (level === 'hoch') return manual === true
  return manual ?? batteryLow
}

/** Pixelverhaeltnis fuer WebGL. */
export function resolveDpr(level: PerfLevel, saver: boolean, device: number, touch: boolean, max = 2): number {
  if (saver) return 1
  const p = perfProfile(level)
  const cap = touch && !p.dprOnTouch ? Math.min(max, 1.5) : Math.max(max, p.dprMax)
  return Math.min(device || 1, cap)
}

export function resolveAa(level: PerfLevel, saver: boolean, touch: boolean): boolean {
  return !saver && (!touch || perfProfile(level).aaOnTouch)
}

/** Kleinster Abstand zwischen Bildern in ms (siehe powerSaver.frameInterval). */
export function resolveFrameInterval(level: PerfLevel, saver: boolean, hidden: boolean, idleMs: number): number {
  if (hidden) return Infinity
  if (saver) return idleMs < 2000 ? 50 : 66
  if (perfProfile(level).fullRate || idleMs < 2000) return 0
  return idleMs < 15000 ? 33 : 50
}

/** Abstand des langsamen Takts (slowNow) in ms. */
export function slowTickInterval(saver: boolean, idleMs: number): number {
  if (saver || idleMs > 180_000) return 30_000
  return 15_000
}
export function slowTickDue(nowMs: number, lastSlow: number, saver: boolean, idleMs: number): boolean {
  return nowMs - lastSlow >= slowTickInterval(saver, idleMs) - 250
}

/**
 * Firestore-Abos bei verstecktem Tab pausieren?
 * Nach 3 min nur, wenn Push aktiv ist (Angriffswarnung kommt dann per Push); ohne Push erst nach 10 min.
 */
export const SUB_PAUSE_PUSH_MS = 3 * 60_000
export const SUB_PAUSE_ANY_MS = 10 * 60_000
export function shouldPauseSubs(hiddenMs: number, pushActive: boolean): boolean {
  if (hiddenMs >= SUB_PAUSE_ANY_MS) return true
  return pushActive && hiddenMs >= SUB_PAUSE_PUSH_MS
}
/** Wann (ab Verstecken, in ms) soll die naechste Pruefung laufen? */
export function nextPauseCheckIn(pushActive: boolean): number {
  return pushActive ? SUB_PAUSE_PUSH_MS : SUB_PAUSE_ANY_MS
}

export interface RedrawState {
  /** Kamera/Zoom/Auswahl/Daten haben sich seit dem letzten Bild geaendert */
  dirty: boolean
  /** Flotten unterwegs, Zeitraffer, Kameraflug usw. */
  animating: boolean
  /** Ms seit der letzten Eingabe */
  idleMs: number
  /** Ms seit dem letzten gezeichneten Bild */
  sinceLastDraw: number
  lessMotion: boolean
  /** Stufe "hoch" ruht nie */
  fullRate: boolean
}
/** Ab so viel Ruhe (ms ohne Eingabe) darf eine unveraenderte Szene in den Ruhemodus. */
export const REST_AFTER_MS = 20_000
/** Abstand der Lebenszeichen im Ruhemodus (Funkeln, Umlaufbahnen). */
export function restInterval(lessMotion: boolean): number { return lessMotion ? 2000 : 1000 }
/**
 * Muss jetzt gezeichnet werden? Ruhende Szene (nichts geaendert, nichts bewegt, 20 s ohne Eingabe) zeichnet nur
 * ein Lebenszeichen pro Sekunde (bei "weniger Bewegung" alle 2 s), damit Bahnen und Uhrzeit weiterwandern.
 */
export function needsRedraw(s: RedrawState): boolean {
  if (s.fullRate || s.dirty || s.animating || s.idleMs < REST_AFTER_MS) return true
  return s.sinceLastDraw >= restInterval(s.lessMotion) - 4
}
/** 3D-Standbild nach dem ersten vollstaendigen Rendern: nur wenn Stufe es erlaubt und die Szene nicht animiert werden muss. */
export function shouldFreezeScene(level: PerfLevel, framesRendered: number, interacting: boolean): boolean {
  return perfProfile(level).freezeScenes && framesRendered >= 3 && !interacting
}
