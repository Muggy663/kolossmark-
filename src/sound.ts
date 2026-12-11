// Synthetische Klänge (WebAudio) – keine Audiodateien, keine Lizenzfragen.
import { ref } from 'vue'

export const soundOn = ref(localStorage.getItem('km-sound') !== '0')
export const ambientOn = ref(localStorage.getItem('km-ambient') === '1')

let ctx: AudioContext | null = null
let master: GainNode | null = null
function ac() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain(); master.gain.value = 0.35; master.connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
  return ctx
}

function tone(freq: number, dur: number, opts: { type?: OscillatorType; at?: number; vol?: number; to?: number; attack?: number } = {}) {
  const c = ac(), t = c.currentTime + (opts.at ?? 0)
  const o = c.createOscillator(), g = c.createGain()
  o.type = opts.type ?? 'sine'
  o.frequency.setValueAtTime(freq, t)
  if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur)
  const v = opts.vol ?? 0.3
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(v, t + (opts.attack ?? 0.01))
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g); g.connect(master!)
  o.start(t); o.stop(t + dur + 0.05)
}

function noise(dur: number, vol = 0.2, at = 0, lp = 1200) {
  const c = ac(), t = c.currentTime + at
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length)
  const s = c.createBufferSource(); s.buffer = buf
  const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp
  const g = c.createGain(); g.gain.value = vol
  s.connect(f); f.connect(g); g.connect(master!)
  s.start(t)
}

export type Sfx = 'click' | 'build' | 'done' | 'reward' | 'alarm' | 'launch' | 'trade' | 'error'

export function sfx(kind: Sfx) {
  if (!soundOn.value) return
  try {
    switch (kind) {
      case 'click': tone(880, 0.06, { type: 'triangle', vol: 0.12 }); break
      case 'build': tone(220, 0.35, { type: 'sawtooth', to: 660, vol: 0.12 }); noise(0.25, 0.08, 0.05, 2500); break
      case 'done': [523, 659, 784].forEach((f, i) => tone(f, 0.4, { type: 'triangle', at: i * 0.08, vol: 0.18 })); break
      case 'reward': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.6, { type: 'sine', at: i * 0.07, vol: 0.2 })); tone(2093, 0.9, { at: 0.35, vol: 0.06 }); break
      case 'alarm': for (let i = 0; i < 3; i++) tone(440, 0.18, { type: 'square', at: i * 0.28, to: 330, vol: 0.12 }); break
      case 'launch': tone(140, 0.7, { type: 'sawtooth', to: 900, vol: 0.1, attack: 0.1 }); noise(0.6, 0.1, 0, 900); break
      case 'trade': tone(1200, 0.08, { type: 'triangle', vol: 0.15 }); tone(1600, 0.12, { type: 'triangle', at: 0.07, vol: 0.15 }); break
      case 'error': tone(200, 0.2, { type: 'square', to: 150, vol: 0.1 }); break
    }
  } catch { /* Audio nicht verfügbar */ }
}

// Ambient: tiefer, langsam atmender Klangteppich ("Gesang der Kolosse")
let amb: { stop: () => void } | null = null
export function setAmbient(on: boolean) {
  ambientOn.value = on
  localStorage.setItem('km-ambient', on ? '1' : '0')
  if (!on) { amb?.stop(); amb = null; return }
  if (amb) return
  const c = ac()
  const out = c.createGain(); out.gain.value = 0; out.connect(master!)
  out.gain.linearRampToValueAtTime(0.25, c.currentTime + 4)
  const oscs = [55, 82.4, 110, 164.8].map((f, i) => {
    const o = c.createOscillator(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f
    const g = c.createGain(); g.gain.value = 0.12 / (i + 1)
    const lfo = c.createOscillator(); lfo.frequency.value = 0.05 + i * 0.03
    const lg = c.createGain(); lg.gain.value = 0.06 / (i + 1)
    lfo.connect(lg); lg.connect(g.gain)
    o.connect(g); g.connect(out); o.start(); lfo.start()
    return [o, lfo]
  })
  // gelegentlicher Walgesang
  const song = window.setInterval(() => {
    if (!ambientOn.value) return
    const base = 180 + Math.random() * 120
    tone(base, 2.8, { type: 'sine', to: base * (0.6 + Math.random() * 0.8), vol: 0.05, attack: 0.8 })
  }, 9000)
  amb = {
    stop: () => {
      out.gain.linearRampToValueAtTime(0, c.currentTime + 1.5)
      setTimeout(() => oscs.flat().forEach((o) => o.stop()), 1600)
      clearInterval(song)
    },
  }
}

export function toggleSound() {
  soundOn.value = !soundOn.value
  localStorage.setItem('km-sound', soundOn.value ? '1' : '0')
  if (!soundOn.value) setAmbient(false)
  else sfx('click')
}
