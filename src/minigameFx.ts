// Grafik für die Minispiele: Partikel, Bildschütteln, Farbthemen je Spiel, Timer-Leiste, Combo-Anzeige und hübschere Sprites.
// Reine Zeichenfunktionen für Canvas 2D (kein Zustand außer der Partikelliste), damit sie sich leicht testen und wiederverwenden lassen.
import type { MinigameKey } from './shared/minigame'
import { t as tl } from './i18n'

export interface Theme { a: string; b: string; glow: string; star: string }
/** Jedes Spiel hat eine eigene Stimmung: Hintergrundfarben (oben/unten), Leuchtfarbe, Sternfarbe. */
export const THEMES: Record<MinigameKey, Theme> = {
  splitterjagd: { a: '#0b1240', b: '#2a1060', glow: 'rgba(110,200,255,0.30)', star: '220,235,255' },
  goldrausch: { a: '#241a06', b: '#4a2a08', glow: 'rgba(255,200,80,0.30)', star: '255,236,190' },
  quallenfang: { a: '#1a0a36', b: '#4a0f5a', glow: 'rgba(255,100,220,0.30)', star: '255,210,245' },
  farbwechsel: { a: '#0c1a3a', b: '#1a3a5a', glow: 'rgba(130,230,255,0.28)', star: '210,240,255' },
  sturmlauf: { a: '#14083a', b: '#3a0a6a', glow: 'rgba(170,110,255,0.40)', star: '230,215,255' },
  kettenreaktion: { a: '#2a0a14', b: '#4a1a1a', glow: 'rgba(255,130,90,0.30)', star: '255,225,210' },
  riesenkristalle: { a: '#0a1a2a', b: '#10304a', glow: 'rgba(150,190,255,0.30)', star: '215,230,255' },
  sternschnuppen: { a: '#05061a', b: '#10163a', glow: 'rgba(255,230,160,0.22)', star: '255,244,214' },
  schwarmsog: { a: '#060410', b: '#1c0a30', glow: 'rgba(255,170,90,0.28)', star: '230,220,255' },
  zahlenfolge: { a: '#071a2a', b: '#0a2e3a', glow: 'rgba(120,255,210,0.26)', star: '210,255,240' },
  memory: { a: '#0e1030', b: '#241a50', glow: 'rgba(160,140,255,0.30)', star: '225,220,255' },
  reaktion: { a: '#1a0a0a', b: '#3a1408', glow: 'rgba(255,200,90,0.30)', star: '255,230,200' },
  asteroiden: { a: '#0a0e20', b: '#1a1830', glow: 'rgba(127,227,255,0.22)', star: '220,232,255' },
  herzschlag: { a: '#2a0a24', b: '#4a1040', glow: 'rgba(255,120,190,0.34)', star: '255,215,240' },
  sternbild: { a: '#060a28', b: '#0e1448', glow: 'rgba(150,170,255,0.30)', star: '225,230,255' },
  walgesang: { a: '#06142a', b: '#0c2c52', glow: 'rgba(127,227,255,0.28)', star: '210,238,255' },
  sternraetsel: { a: '#070a26', b: '#1a1050', glow: 'rgba(190,160,255,0.30)', star: '230,225,255' },
  nebelfahrt: { a: '#0c1622', b: '#1c2c3c', glow: 'rgba(170,200,220,0.22)', star: '215,228,240' },
  bergung: { a: '#101620', b: '#2a2420', glow: 'rgba(255,190,110,0.24)', star: '255,236,210' },
}

/** Dieselbe Farbe, aber voll durchsichtig. Verläufe nach "transparent" (schwarz) lassen sonst dunkle Ränder und Punkte entstehen. */
export function clearOf(col: string): string {
  const m = /^rgba?\(([^)]+)\)$/.exec(col.trim())
  if (m) { const p = m[1].split(',').map((x) => x.trim()); return `rgba(${p[0]},${p[1]},${p[2]},0)` }
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(col.trim())
  if (h) { const x = h[1].length === 3 ? h[1].split('').map((c) => c + c).join('') : h[1]; return `rgba(${parseInt(x.slice(0, 2), 16)},${parseInt(x.slice(2, 4), 16)},${parseInt(x.slice(4, 6), 16)},0)` }
  return 'rgba(255,255,255,0)'
}

export interface Particle {
  x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string
  kind: 'spark' | 'ring' | 'confetti' | 'glow'; rot: number; vr: number; g: number
}

export class Fx {
  parts: Particle[] = []
  private shakeUntil = 0
  private shakeAmp = 0
  private flashUntil = 0
  private flashFrom = 0
  private flashColor = ''

  /** Funken in einer Richtung nach außen. */
  burst(x: number, y: number, color: string, n = 14, power = 170) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = power * (0.35 + Math.random() * 0.8)
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: 0, max: 0.45 + Math.random() * 0.4, size: 1.6 + Math.random() * 2.6, color, kind: 'spark', rot: 0, vr: 0, g: 260 })
    }
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0, max: 0.28, size: 26, color, kind: 'glow', rot: 0, vr: 0, g: 0 })
  }
  /** Sich ausdehnender Ring (Treffer, Perfekt-Wertung). */
  ring(x: number, y: number, color: string, size = 46) {
    this.parts.push({ x, y, vx: 0, vy: 0, life: 0, max: 0.5, size, color, kind: 'ring', rot: 0, vr: 0, g: 0 })
  }
  confetti(w: number, n = 70) {
    const cols = ['#7fe3ff', '#ffd76a', '#ff8ae0', '#7dffb0', '#c9b6ff']
    for (let i = 0; i < n; i++) {
      this.parts.push({ x: Math.random() * w, y: -10 - Math.random() * 60, vx: (Math.random() - 0.5) * 120, vy: 60 + Math.random() * 140, life: 0, max: 2.4 + Math.random() * 1.4,
        size: 4 + Math.random() * 5, color: cols[i % cols.length], kind: 'confetti', rot: Math.random() * 6, vr: (Math.random() - 0.5) * 9, g: 60 })
    }
  }
  shake(amp = 6, ms = 260) { this.shakeAmp = amp; this.shakeUntil = performance.now() + ms }
  flash(color: string, ms = 170) { this.flashColor = color; this.flashFrom = performance.now(); this.flashUntil = this.flashFrom + ms }
  /** Verschiebung des Bildes durch das Schütteln. */
  offset(t: number) {
    if (t > this.shakeUntil) return { x: 0, y: 0 }
    const k = (this.shakeUntil - t) / 260
    return { x: (Math.random() - 0.5) * this.shakeAmp * k * 2, y: (Math.random() - 0.5) * this.shakeAmp * k * 2 }
  }
  update(dt: number) {
    for (const p of this.parts) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.rot += p.vr * dt; p.vx *= p.kind === 'spark' ? 0.985 : 1 }
    this.parts = this.parts.filter((p) => p.life < p.max).slice(-400)
  }
  draw(ctx: CanvasRenderingContext2D, W: number, H: number, t: number) {
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    for (const p of this.parts) {
      const k = p.life / p.max, a = 1 - k
      if (p.kind === 'spark') { ctx.globalAlpha = a; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1 - k * 0.5), 0, Math.PI * 2); ctx.fill() }
      else if (p.kind === 'glow') {
        const r = p.size * (1 + k * 1.8), g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r)
        g.addColorStop(0, p.color); g.addColorStop(1, clearOf(p.color)); ctx.globalAlpha = a * 0.8; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill()
      } else if (p.kind === 'ring') { ctx.globalAlpha = a; ctx.strokeStyle = p.color; ctx.lineWidth = 3 * a + 0.5; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.3 + k * 1.1), 0, Math.PI * 2); ctx.stroke() }
    }
    ctx.globalCompositeOperation = 'source-over'
    for (const p of this.parts) {
      if (p.kind !== 'confetti') continue
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.globalAlpha = Math.min(1, (p.max - p.life) * 1.5)
      ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore()
    }
    ctx.restore(); ctx.globalAlpha = 1
    if (t < this.flashUntil) {
      const k = (t - this.flashFrom) / (this.flashUntil - this.flashFrom)
      ctx.globalAlpha = (1 - k) * 0.22; ctx.fillStyle = this.flashColor; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1
    }
  }
}

/** Himmel des Spiels: Farbverlauf, Leuchtfleck, Sterne mit Tiefenflug und Schweif, Vignette. */
export function drawBackdrop(ctx: CanvasRenderingContext2D, W: number, H: number, t: number, theme: Theme, stars: { x: number; y: number; z: number }[], speed: number, pulse = 0) {
  const g = ctx.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, theme.a); g.addColorStop(1, theme.b)
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  const cx = W * (0.5 + Math.sin(t / 6000) * 0.12), cy = H * (0.42 + Math.cos(t / 7000) * 0.06)
  const n = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * (0.62 + pulse * 0.06))
  n.addColorStop(0, theme.glow); n.addColorStop(1, clearOf(theme.glow)); ctx.fillStyle = n; ctx.fillRect(0, 0, W, H)
  for (const st of stars) {
    const prev = st.z
    st.z -= speed; if (st.z <= 0.02) { st.z = 1; st.x = Math.random() * 2 - 1; st.y = Math.random() * 2 - 1; continue }
    const sx = W / 2 + (st.x / st.z) * W * 0.3, sy = H / 2 + (st.y / st.z) * H * 0.3
    if (sx < 0 || sy < 0 || sx > W || sy > H) continue
    const px = W / 2 + (st.x / prev) * W * 0.3, py = H / 2 + (st.y / prev) * H * 0.3
    const a = Math.min(1, 1.2 - st.z)
    ctx.strokeStyle = `rgba(${theme.star},${a * 0.55})`; ctx.lineWidth = (1 - st.z) * 1.6 + 0.4
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(sx, sy); ctx.stroke()
    ctx.fillStyle = `rgba(${theme.star},${a})`; ctx.beginPath(); ctx.arc(sx, sy, (1 - st.z) * 1.9 + 0.3, 0, Math.PI * 2); ctx.fill()
  }
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75)
  v.addColorStop(0, 'rgba(0,0,8,0)'); v.addColorStop(1, 'rgba(0,0,8,0.55)'); ctx.fillStyle = v; ctx.fillRect(0, 0, W, H)
}

/** Dünne Zeitleiste am oberen Rand. In den letzten fünf Sekunden pulsiert sie rot. */
export function drawTimer(ctx: CanvasRenderingContext2D, W: number, frac: number, secLeft: number, t: number) {
  const h = 4, urgent = secLeft <= 5
  ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, 0, W, h)
  const g = ctx.createLinearGradient(0, 0, W, 0)
  if (urgent) { g.addColorStop(0, '#ff6a6a'); g.addColorStop(1, '#ffb36a') } else { g.addColorStop(0, '#7fe3ff'); g.addColorStop(0.6, '#a99bff'); g.addColorStop(1, '#ff9be6') }
  ctx.fillStyle = g; ctx.shadowColor = urgent ? '#ff5a5a' : '#8fb4ff'; ctx.shadowBlur = urgent ? 8 + Math.sin(t / 90) * 5 : 6
  ctx.fillRect(0, 0, W * Math.max(0, frac), h); ctx.shadowBlur = 0
}

/** Combo-Anzeige: wächst mit der Serie und leuchtet ab 8 in Gold. */
export function drawCombo(ctx: CanvasRenderingContext2D, W: number, H: number, combo: number, t: number) {
  if (combo < 3) return
  const hot = combo >= 8, s = 1 + Math.min(0.5, combo * 0.02) + Math.sin(t / 110) * 0.03
  ctx.save(); ctx.translate(W / 2, H - 38); ctx.scale(s, s)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = '800 22px "Space Grotesk", Inter, sans-serif'
  ctx.shadowColor = hot ? '#ffb020' : '#7fe3ff'; ctx.shadowBlur = hot ? 20 : 10
  ctx.fillStyle = hot ? '#ffe08a' : '#bdf4ff'
  ctx.fillText(tl(`${combo}× COMBO`), 0, 0)
  ctx.restore()
}

/** Facettierter Splitter mit Glanz und Leuchten. */
export function facetShard(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number, col: string, dark: string, t: number) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot)
  ctx.shadowColor = col; ctx.shadowBlur = 18
  const top = [0, -s * 1.35], right = [s * 0.72, -s * 0.1], bottom = [0, s * 1.35], left = [-s * 0.72, -s * 0.1], mid = [0, 0]
  const poly = (pts: number[][], fill: string) => { ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (const p of pts.slice(1)) ctx.lineTo(p[0], p[1]); ctx.closePath(); ctx.fill() }
  poly([top, right, mid], col)
  poly([top, left, mid], '#ffffff')
  poly([bottom, right, mid], dark)
  poly([bottom, left, mid], col)
  ctx.shadowBlur = 0
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(top[0], top[1]); ctx.lineTo(right[0], right[1]); ctx.lineTo(bottom[0], bottom[1]); ctx.lineTo(left[0], left[1]); ctx.closePath(); ctx.stroke()
  // funkelnder Lichtpunkt
  const tw = 0.5 + 0.5 * Math.sin(t / 160 + x)
  ctx.globalAlpha = 0.5 + tw * 0.5; ctx.fillStyle = '#fff'
  ctx.beginPath(); ctx.arc(-s * 0.2, -s * 0.55, 1.5 + tw * 1.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1
  ctx.restore()
}

/** Sich drehende Goldmünze. */
export function coin(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number) {
  const k = Math.abs(Math.cos(t / 260 + x * 0.05))
  ctx.save(); ctx.translate(x, y)
  ctx.shadowColor = '#ffd76a'; ctx.shadowBlur = 18
  const g = ctx.createLinearGradient(-s, -s, s, s); g.addColorStop(0, '#fff3b0'); g.addColorStop(0.5, '#ffd76a'); g.addColorStop(1, '#b8860b')
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, Math.max(1.5, s * k), s, 0, 0, Math.PI * 2); ctx.fill()
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(120,80,0,0.7)'; ctx.lineWidth = 1.2
  ctx.beginPath(); ctx.ellipse(0, 0, Math.max(1, s * k * 0.62), s * 0.62, 0, 0, Math.PI * 2); ctx.stroke()
  ctx.restore()
}

/** Schwebender Punktezettel: federt ein, steigt auf und blendet aus. */
export function drawPop(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, color: string, k: number) {
  const ease = k < 0.18 ? 0.6 + (k / 0.18) * 0.7 : 1.3 - Math.min(0.3, (k - 0.18) * 0.5)
  ctx.save(); ctx.translate(x, y - k * 38); ctx.scale(ease, ease)
  ctx.globalAlpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3
  ctx.font = '800 17px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(2,4,18,0.85)'; ctx.strokeText(text, 0, 0)
  ctx.shadowColor = color; ctx.shadowBlur = 10; ctx.fillStyle = color; ctx.fillText(text, 0, 0)
  ctx.restore(); ctx.globalAlpha = 1
}

/** Sterne für das Ergebnis: Schwellen sind Anteile an der Höchstpunktzahl. */
export const starsFor = (score: number, max: number) => score >= max * 0.7 ? 3 : score >= max * 0.4 ? 2 : score >= max * 0.15 ? 1 : 0
