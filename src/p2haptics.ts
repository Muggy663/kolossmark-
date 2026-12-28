// Vibration (v0.105, Paket p2): kurze Muster bei fertigem Bau, eingehendem Angriff und Belohnung.
// Abschaltbar über `vibrateOn` (src/prefs.ts). Geräte ohne Vibration (iPhone) ignorieren den Aufruf still.
import { vibrateOn } from './prefs'

export type HapticKind = 'build' | 'attack' | 'reward'
export const HAPTIC_PATTERNS: Record<HapticKind, number[]> = {
  build: [40, 40, 40],
  attack: [220, 90, 220, 90, 380],
  reward: [30, 40, 30, 40, 90],
}

/** Ordnet eine Toast-Meldung (deutscher Originaltext, vor der Übersetzung) einem Muster zu. */
export function hapticForToast(kind: 'success' | 'info' | 'warn' | 'epic', title: string, text = ''): HapticKind | null {
  if (kind === 'epic') return /Ausbau abgeschlossen|fertig/i.test(title + ' ' + text) ? 'build' : 'reward'
  if (kind === 'warn') return /Angriff|angegriffen|Alarm/i.test(title) && !/Sammelangriff/i.test(title) ? 'attack' : null
  if (kind === 'success') return /^\W*Fertig\b/i.test(title) ? 'build' : null
  return null
}

/** Vibriert, wenn erlaubt. Gibt zurück, ob der Aufruf abgesetzt wurde. */
export function haptic(kind: HapticKind, enabled: boolean = vibrateOn.value): boolean {
  if (!enabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false
  try { return navigator.vibrate(HAPTIC_PATTERNS[kind]) } catch { return false }
}
