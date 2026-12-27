// Neujahrsfeuerwerk auf der Sternenkarte (Canvas 2D, Bildschirmkoordinaten, additiv).
// Raketen steigen mit Leuchtspur auf und zerplatzen in Funkenkugeln. Stärke 0..1 bestimmt, wie oft Raketen starten.
// Bei „weniger Bewegung“ (prefers-reduced-motion) nur vereinzelte, ruhige Lichtblüten.
type Rocket = { x: number; y: number; vx: number; vy: number; ty: number; hue: number }
type Spark = { x: number; y: number; vx: number; vy: number; life: number; age: number; hue: number; s: number }
type Flash = { x: number; y: number; age: number; hue: number; r: number }
const HUES = [45, 330, 190, 150, 270, 20]

export function createFireworks() {
  const rockets: Rocket[] = []
  const sparks: Spark[] = []
  const flashes: Flash[] = []
  const crackle: { at: number; x: number; y: number; hue: number }[] = []
  let next = 0, last = 0
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

  function burst(x: number, y: number, hue: number, small: boolean) {
    const n = Math.round((small ? 26 : 56 + Math.floor(Math.random() * 24)) * (window.innerWidth < 760 ? 0.65 : 1)), sp = small ? 0.05 : 0.11 + Math.random() * 0.05
    const ring = Math.random() < 0.3
    flashes.push({ x, y, age: 0, hue, r: small ? 26 : 70 + Math.random() * 30 })
    // Manche Kugeln knistern nach: kurz darauf zünden kleine Nachbrenner in der Nähe
    if (!small && Math.random() < 0.4) crackle.push({ at: last + 380, x, y, hue })
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.2, v = sp * (ring ? 1 : 0.35 + Math.random() * 0.65)
      sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1300 + Math.random() * 700, age: 0, hue: Math.random() < 0.2 ? 45 : hue, s: 1.6 + Math.random() * 1.4 })
    }
  }

  /** Ein Bild zeichnen. intensity 0 = aus (laufende Funken verglühen noch). */
  function draw(ctx: CanvasRenderingContext2D, w: number, h: number, now: number, intensity: number) {
    const dt = Math.min(50, last ? now - last : 16); last = now
    const calm = reduced(), cap = w < 760 ? 700 : 1400
    for (let i = crackle.length - 1; i >= 0; i--) {
      if (now < crackle[i].at) continue
      const c = crackle.splice(i, 1)[0]
      for (let j = 0; j < 3; j++) burst(c.x + (Math.random() - 0.5) * 90, c.y + (Math.random() - 0.5) * 70, (c.hue + 40 * j) % 360, true)
    }
    if (intensity > 0 && now > next && sparks.length < cap) {
      const gap = calm ? 4000 : 240 + (1 - intensity) * 5000
      next = now + gap * (0.6 + Math.random() * 0.8)
      const hue = HUES[Math.floor(Math.random() * HUES.length)]
      const x = w * (0.12 + Math.random() * 0.76), ty = h * (0.12 + Math.random() * 0.33)
      if (calm) burst(x, ty, hue, true)
      else rockets.push({ x, y: h + 10, vx: (Math.random() - 0.5) * 0.04, vy: -(0.55 + Math.random() * 0.25), ty, hue })
    }
    if (!rockets.length && !sparks.length && !flashes.length) return
    ctx.save()
    ctx.globalCompositeOperation = 'lighter'
    // Aufblitzen beim Zerplatzen: weicher Lichthof, der in 450 ms vergeht
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i]; f.age += dt
      if (f.age >= 450) { flashes.splice(i, 1); continue }
      const k = 1 - f.age / 450, g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r * (0.6 + 0.6 * (1 - k)))
      g.addColorStop(0, `hsla(${f.hue},100%,85%,${(0.55 * k).toFixed(3)})`); g.addColorStop(1, 'transparent')
      ctx.fillStyle = g; ctx.fillRect(f.x - f.r * 1.3, f.y - f.r * 1.3, f.r * 2.6, f.r * 2.6)
    }
    for (let i = rockets.length - 1; i >= 0; i--) {
      const r = rockets[i]
      r.x += r.vx * dt; r.y += r.vy * dt; r.vy += 0.00035 * dt
      ctx.strokeStyle = `hsla(${r.hue},100%,80%,0.8)`; ctx.lineWidth = 1.6
      ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - r.vx * 60, r.y - r.vy * 60); ctx.stroke()
      if (r.y <= r.ty || r.vy >= -0.05) { burst(r.x, r.y, r.hue, false); rockets.splice(i, 1) }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i]
      p.age += dt
      if (p.age >= p.life) { sparks.splice(i, 1); continue }
      p.vx *= 0.985; p.vy = p.vy * 0.985 + 0.00006 * dt
      p.x += p.vx * dt; p.y += p.vy * dt
      const k = 1 - p.age / p.life, flick = p.age > p.life * 0.6 ? 0.6 + 0.4 * Math.sin(p.age / 30 + i) : 1
      ctx.fillStyle = `hsla(${p.hue},100%,${56 + 30 * k}%,${(Math.pow(k, 1.3) * flick).toFixed(3)})`
      ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (0.6 + 0.6 * k), 0, Math.PI * 2); ctx.fill()
    }
    ctx.restore()
  }
  return { draw }
}
