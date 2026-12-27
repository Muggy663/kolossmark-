// Synthetische Klänge (WebAudio) – keine Audiodateien, keine Lizenzfragen.
import { ref } from 'vue'

const ls = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
export const soundOn = ref(ls('km-sound') !== '0')
export const ambientOn = ref(ls('km-ambient') === '1')
// Im Hintergrund Ton anhalten (Akku, kein Weiterspielen bei gesperrtem Handy)
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return
    if (document.hidden) void ctx.suspend().catch(() => {})
    else if (ctx.state === 'suspended') void ctx.resume().catch(() => {})
  })
}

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
      // Ausbau: heller, aufsteigender Kristallklang mit sanftem Nachhall (kein Rauschen mehr)
      case 'build': [392, 587, 784, 1175].forEach((f, i) => tone(f, 0.55 - i * 0.08, { type: 'sine', at: i * 0.06, vol: 0.14 - i * 0.02, attack: 0.02 })); tone(1568, 0.8, { type: 'triangle', at: 0.22, vol: 0.05, attack: 0.05 }); break
      case 'done': [523, 659, 784].forEach((f, i) => tone(f, 0.4, { type: 'triangle', at: i * 0.08, vol: 0.18 })); break
      case 'reward': [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.6, { type: 'sine', at: i * 0.07, vol: 0.2 })); tone(2093, 0.9, { at: 0.35, vol: 0.06 }); break
      case 'alarm': for (let i = 0; i < 3; i++) tone(440, 0.18, { type: 'square', at: i * 0.28, to: 330, vol: 0.12 }); break
      case 'launch': tone(140, 0.7, { type: 'sawtooth', to: 900, vol: 0.1, attack: 0.1 }); noise(0.6, 0.1, 0, 900); break
      case 'trade': tone(1200, 0.08, { type: 'triangle', vol: 0.15 }); tone(1600, 0.12, { type: 'triangle', at: 0.07, vol: 0.15 }); break
      case 'error': tone(200, 0.2, { type: 'square', to: 150, vol: 0.1 }); break
    }
  } catch { /* Audio nicht verfügbar */ }
}

// Ambient-Musik: langsame Akkordflächen, pentatonische Melodie mit Echo, gelegentlicher Walgesang.
// Alles in Echtzeit synthetisiert – keine Dateien, keine Lizenzfragen.
let amb: { stop: () => void } | null = null
const CHORDS = [
  [57, 60, 64, 67],   // Am7
  [53, 57, 60, 64],   // Fmaj7
  [48, 52, 55, 59],   // Cmaj7
  [55, 59, 62, 66],   // G(maj7)
]
const SCALE = [69, 72, 74, 76, 79, 81, 84]   // A-Moll-Pentatonik
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

export function setAmbient(on: boolean) {
  ambientOn.value = on
  try { localStorage.setItem('km-ambient', on ? '1' : '0') } catch { /* privat */ }
  if (!on) { amb?.stop(); amb = null; return }
  if (amb) return
  const c = ac()
  const out = c.createGain(); out.gain.value = 0
  out.gain.linearRampToValueAtTime(0.9, c.currentTime + 3)
  // Hall/Echo: Feedback-Delay mit Tiefpass
  const delay = c.createDelay(2); delay.delayTime.value = 0.42
  const fb = c.createGain(); fb.gain.value = 0.45
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2200
  delay.connect(lp); lp.connect(fb); fb.connect(delay)
  const wet = c.createGain(); wet.gain.value = 0.5
  lp.connect(wet); wet.connect(out)
  out.connect(master!)
  const timers: number[] = []
  const nodes: AudioScheduledSourceNode[] = []
  // Beendete Toene aus der Liste werfen, sonst waechst sie bei stundenlanger Musik ohne Ende
  const keep = (o: AudioScheduledSourceNode) => { nodes.push(o); o.onended = () => { const i = nodes.indexOf(o); if (i >= 0) nodes.splice(i, 1) } }

  function pad(notes: number[], dur: number) {
    const t = c.currentTime
    for (const n of notes) {
      for (const det of [-6, 6]) {
        const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(n - 12); o.detune.value = det
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 700; f.Q.value = 0.7
        const g = c.createGain(); g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(0.022, t + dur * 0.35)
        g.gain.linearRampToValueAtTime(0, t + dur * 1.05)
        o.connect(f); f.connect(g); g.connect(out); g.connect(delay)
        o.start(t); o.stop(t + dur * 1.1); keep(o)
      }
    }
  }
  function note(m: number, at: number) {
    const t = c.currentTime + at
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = mtof(m)
    const g = c.createGain(); g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.07, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.2)
    o.connect(g); g.connect(out); g.connect(delay)
    o.start(t); o.stop(t + 2.3); keep(o)
  }
  function bass(m: number, dur: number) {
    const t = c.currentTime
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = mtof(m - 24)
    const g = c.createGain(); g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.12, t + 1.5); g.gain.linearRampToValueAtTime(0, t + dur)
    o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.1); keep(o)
  }

  let step = 0
  const BAR = 8   // Sekunden pro Akkord
  const loop = () => {
    if (!ambientOn.value) return
    const chord = CHORDS[step % CHORDS.length]
    pad(chord, BAR); bass(chord[0], BAR)
    // 3–5 Melodietöne pro Takt, zufällig aus der Pentatonik
    const n = 3 + Math.floor(Math.random() * 3)
    for (let i = 0; i < n; i++) note(SCALE[Math.floor(Math.random() * SCALE.length)], 0.5 + i * (BAR / n) + Math.random() * 0.4)
    // Walgesang alle paar Takte
    if (step % 3 === 2) tone(200 + Math.random() * 120, 3.5, { type: 'sine', to: 120 + Math.random() * 160, vol: 0.06, attack: 1 })
    step++
  }
  loop()
  timers.push(window.setInterval(loop, BAR * 1000))
  amb = {
    stop: () => {
      timers.forEach(clearInterval)
      out.gain.cancelScheduledValues(c.currentTime)
      out.gain.linearRampToValueAtTime(0, c.currentTime + 1.5)
      setTimeout(() => { nodes.forEach((o) => { try { o.stop() } catch { /* schon beendet */ } }); out.disconnect() }, 1700)
    },
  }
}
export function toggleSound() {
  soundOn.value = !soundOn.value
  try { localStorage.setItem('km-sound', soundOn.value ? '1' : '0') } catch { /* privat */ }
  if (!soundOn.value) setAmbient(false)
  else sfx('click')
}
