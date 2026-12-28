// Töne für die neuen Minispiele (Paket p10): kleine WebAudio-Klänge, folgen dem Ton-Schalter aus sound.ts.
import { soundOn } from './sound'
let ctx: AudioContext | null = null
function ac(): AudioContext | null {
  if (!soundOn.value) return null
  try {
    if (!ctx) ctx = new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
    return ctx
  } catch { return null }
}
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)
/** Weicher Walgesang-Ton: Dreieckswelle mit leichtem Gleiten und langem Ausklang. */
export function playNote(midi: number, dur = 0.55, vol = 0.16) {
  const c = ac(); if (!c) return
  const t = c.currentTime
  const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter()
  o.type = 'triangle'
  o.frequency.setValueAtTime(mtof(midi) * 0.985, t)
  o.frequency.exponentialRampToValueAtTime(mtof(midi), t + 0.06)
  f.type = 'lowpass'; f.frequency.value = 1800
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.03)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(f); f.connect(g); g.connect(c.destination)
  o.start(t); o.stop(t + dur + 0.05)
}
/** Dumpfer Ton für einen Fehlgriff. */
export function playMiss() {
  const c = ac(); if (!c) return
  const t = c.currentTime
  const o = c.createOscillator(), g = c.createGain()
  o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.18)
  g.gain.setValueAtTime(0.12, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
  o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.22)
}
