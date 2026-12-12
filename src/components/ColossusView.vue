<script setup lang="ts">
// Lebendige Seitenansicht des eigenen Kolosses: Gebäude wachsen sichtbar mit ihrer Stufe,
// Baustellen zeigen Gerüst und Funken, fertige Ausbauten werden gefeiert.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { buildTime, type BuildingKey, type PlayerState } from '../shared/economy'

const props = defineProps<{ live: PlayerState; hue: number; now: number; storm?: boolean }>()

const canvas = ref<HTMLCanvasElement | null>(null)
let raf = 0
let W = 300, H = 150

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; g: number }
let particles: Particle[] = []
interface Ring { x: number; y: number; t: number; color: string }
let rings: Ring[] = []
interface Drone { b: BuildingKey; t: number }
let drones: Drone[] = []
let flash = 0

// Bauplätze entlang des Rückens (Anteil der Breite)
const SLOTS: Record<BuildingKey, number> = {
  lager: 0.12, erzbohrer: 0.23, kristallsieb: 0.34, nervenzentrum: 0.46, genlabor: 0.57, heilnest: 0.67, plasmazapfer: 0.77, werft: 0.88,
}

const backY = (x: number, t: number) => H * 0.62 - Math.sin((x / W) * Math.PI) * H * 0.2 + Math.sin(t / 1600) * 2
const lvlScale = (l: number) => (W / 300) * (1.05 + Math.min(l, 15) * 0.09)

function burst(x: number, y: number, color: string, n = 40, speed = 2.6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = Math.random() * speed
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 1, life: 0, max: 40 + Math.random() * 40, color, size: 1 + Math.random() * 2, g: 0.04 })
  }
}

/** Ausbau gestartet: Baudrohne fliegt ein. */
function startBuild(b: BuildingKey) {
  drones.push({ b, t: performance.now() })
}
/** Ausbau fertig: Lichtexplosion. */
function celebrate(b: BuildingKey) {
  const x = SLOTS[b] * W, y = backY(x, performance.now()) - 20
  burst(x, y, '#ffd76a', 70, 3.4)
  burst(x, y, '#7dffb0', 40, 2.2)
  rings.push({ x, y, t: performance.now(), color: '#ffd76a' })
  flash = 1
}
defineExpose({ startBuild, celebrate })

function drawBuilding(ctx: CanvasRenderingContext2D, b: BuildingKey, level: number, x: number, base: number, t: number, building: boolean) {
  const s = lvlScale(level)
  ctx.save(); ctx.translate(x, base)
  if (level === 0 && !building) {
    // leerer Bauplatz
    ctx.strokeStyle = 'rgba(160,190,255,0.25)'; ctx.setLineDash([2, 3])
    ctx.strokeRect(-7, -10, 14, 10); ctx.setLineDash([]); ctx.restore(); return
  }
  ctx.scale(s, s)
  switch (b) {
    case 'erzbohrer': {
      ctx.fillStyle = '#5a4634'; ctx.strokeStyle = '#e0a878'; ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.moveTo(-9, 0); ctx.lineTo(-3, -34); ctx.lineTo(3, -34); ctx.lineTo(9, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(-9 + i * 1.3, -i * 7); ctx.lineTo(9 - i * 1.3, -i * 7); ctx.stroke() }
      ctx.save(); ctx.translate(0, -37); ctx.rotate(t / 180)
      ctx.fillStyle = '#ffb36a'; for (let i = 0; i < 3; i++) { ctx.rotate((Math.PI * 2) / 3); ctx.fillRect(-1, 0, 2, 7) }
      ctx.restore()
      if (Math.random() < 0.15) particles.push({ x: x + (Math.random() - 0.5) * 6, y: base - 2, vx: (Math.random() - 0.5) * 1.5, vy: -Math.random() * 1.5, life: 0, max: 30, color: '#ffb36a', size: 1.2, g: 0.06 })
      break
    }
    case 'kristallsieb': {
      const n = Math.min(2 + Math.floor(level / 2), 6)
      for (let i = 0; i < n; i++) {
        const ox = (i - (n - 1) / 2) * 6, hh = 16 + ((i * 7) % 11) + Math.sin(t / 600 + i) * 1.5
        const glow = 0.5 + 0.5 * Math.sin(t / 500 + i * 1.7)
        ctx.fillStyle = `rgba(127,227,255,${0.55 + glow * 0.35})`
        ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 8 * glow
        ctx.beginPath(); ctx.moveTo(ox - 3, 0); ctx.lineTo(ox, -hh); ctx.lineTo(ox + 3, 0); ctx.fill()
      }
      ctx.shadowBlur = 0
      break
    }
    case 'plasmazapfer': {
      ctx.fillStyle = 'rgba(255,138,224,0.25)'; ctx.strokeStyle = '#ff8ae0'; ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.roundRect(-8, -26, 16, 26, 6); ctx.fill(); ctx.stroke()
      const lvl = 0.4 + 0.15 * Math.sin(t / 900)
      ctx.fillStyle = 'rgba(255,90,200,0.7)'; ctx.fillRect(-6.5, -26 * lvl, 13, 26 * lvl - 1.5)
      for (let i = 0; i < 3; i++) {
        const by = -((t / 20 + i * 9) % 22) - 2
        ctx.fillStyle = 'rgba(255,220,250,0.8)'; ctx.beginPath(); ctx.arc(-3 + i * 3, by, 1.2, 0, Math.PI * 2); ctx.fill()
      }
      ctx.shadowColor = '#ff8ae0'; ctx.shadowBlur = 10; ctx.strokeRect(-2, -32, 4, 6); ctx.shadowBlur = 0
      break
    }
    case 'lager': {
      const n = Math.min(Math.max(1, level), 5)
      for (let i = 0; i < n; i++) {
        const ox = (i - (n - 1) / 2) * 9, r = 6 + (i % 2) * 1.5
        ctx.fillStyle = '#2c3a66'; ctx.strokeStyle = '#9fb4ff'; ctx.lineWidth = 1
        ctx.beginPath(); ctx.arc(ox, 0, r, Math.PI, 0); ctx.fill(); ctx.stroke()
        ctx.fillStyle = 'rgba(255,215,106,0.7)'; ctx.fillRect(ox - 1, -3, 2, 2)
      }
      break
    }
    case 'nervenzentrum': {
      const p = 0.5 + 0.5 * Math.sin(t / 700)
      ctx.fillStyle = '#3a2a5a'; ctx.strokeStyle = '#c9a8ff'; ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.moveTo(-12, 0); ctx.lineTo(-10, -14); ctx.lineTo(10, -14); ctx.lineTo(12, 0); ctx.fill(); ctx.stroke()
      const g = ctx.createRadialGradient(0, -20, 0, 0, -20, 14)
      g.addColorStop(0, `rgba(255,240,255,${0.8 + p * 0.2})`); g.addColorStop(0.4, `rgba(200,140,255,${0.6 + p * 0.3})`); g.addColorStop(1, 'transparent')
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -20, 14, 0, Math.PI * 2); ctx.fill()
      // Nervenimpulse in den Koloss
      ctx.strokeStyle = `rgba(200,160,255,${0.3 + p * 0.4})`; ctx.lineWidth = 1
      for (const dx of [-18, 18]) { ctx.beginPath(); ctx.moveTo(0, -4); ctx.quadraticCurveTo(dx * 0.6, 4, dx, 8); ctx.stroke() }
      break
    }
    case 'genlabor': {
      // Glaszylinder mit rotierender Doppelhelix
      ctx.fillStyle = 'rgba(125,255,176,0.08)'; ctx.strokeStyle = 'rgba(125,255,176,0.7)'; ctx.lineWidth = 1
      ctx.beginPath(); ctx.roundRect(-7, -32, 14, 32, 4); ctx.fill(); ctx.stroke()
      const researching = !!props.live.research
      const spin = t / (researching ? 180 : 600)
      for (let i = 0; i < 12; i++) {
        const y = -3 - i * 2.4, a = spin + i * 0.55
        const x1 = Math.sin(a) * 4.5, x2 = -x1, depth = Math.cos(a)
        ctx.strokeStyle = `rgba(200,255,230,${0.25 + 0.2 * Math.abs(depth)})`
        ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke()
        ctx.fillStyle = depth > 0 ? '#7dffb0' : '#3aa878'; ctx.beginPath(); ctx.arc(x1, y, 1.3, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = depth > 0 ? '#3aa878' : '#ff8ae0'; ctx.beginPath(); ctx.arc(x2, y, 1.3, 0, Math.PI * 2); ctx.fill()
      }
      if (researching) {
        ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 14
        ctx.strokeStyle = 'rgba(125,255,176,0.9)'; ctx.beginPath(); ctx.roundRect(-7, -32, 14, 32, 4); ctx.stroke()
        ctx.shadowBlur = 0
      }
      break
    }
    case 'heilnest': {
      // Brutkapsel mit pulsierendem Heilzeichen und kreisenden Reparaturbots
      const p = 0.5 + 0.5 * Math.sin(t / 650)
      ctx.fillStyle = 'rgba(125,255,176,0.12)'; ctx.strokeStyle = 'rgba(125,255,176,0.75)'; ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.ellipse(0, -11, 10, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 6 + p * 8
      ctx.fillStyle = `rgba(160,255,200,${0.6 + p * 0.4})`
      ctx.fillRect(-1.5, -17, 3, 12); ctx.fillRect(-6, -12.5, 12, 3)
      ctx.shadowBlur = 0
      const bots = Math.min(1 + Math.floor(level / 2), 5)
      for (let i = 0; i < bots; i++) {
        const a = t / 700 + (i * Math.PI * 2) / bots
        ctx.fillStyle = '#9fe8ff'; ctx.beginPath(); ctx.arc(Math.cos(a) * 15, -11 + Math.sin(a) * 6, 1.4, 0, Math.PI * 2); ctx.fill()
      }
      break
    }
    case 'werft': {      ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.arc(0, 0, 14, Math.PI, 0); ctx.stroke()
      ctx.beginPath(); ctx.arc(0, 0, 9, Math.PI, 0); ctx.stroke()
      if (props.live.unitQueue.length) {
        ctx.fillStyle = 'rgba(255,154,122,0.8)'
        ctx.beginPath(); ctx.moveTo(8, -8); ctx.lineTo(-6, -12); ctx.lineTo(-6, -4); ctx.fill()
        if (Math.random() < 0.4) particles.push({ x: x + (Math.random() - 0.5) * 10 * s, y: base - 9 * s, vx: (Math.random() - 0.5) * 2, vy: -Math.random() * 2, life: 0, max: 18, color: '#fff3b0', size: 1, g: 0.08 })
      }
      break
    }
  }
  ctx.restore()
}

function drawScaffold(ctx: CanvasRenderingContext2D, x: number, base: number, t: number, progress: number) {
  const h = 46, w = 26
  ctx.save(); ctx.translate(x, base)
  ctx.strokeStyle = 'rgba(255,215,106,0.75)'; ctx.lineWidth = 1
  for (let i = 0; i <= 3; i++) { ctx.beginPath(); ctx.moveTo(-w / 2, -i * h / 3); ctx.lineTo(w / 2, -i * h / 3); ctx.stroke() }
  for (const sx of [-w / 2, w / 2]) { ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, -h); ctx.stroke() }
  ctx.beginPath(); ctx.moveTo(-w / 2, 0); ctx.lineTo(w / 2, -h / 3); ctx.moveTo(w / 2, -h / 3); ctx.lineTo(-w / 2, -2 * h / 3); ctx.stroke()
  // Kran
  const swing = Math.sin(t / 900) * 0.25
  ctx.save(); ctx.translate(w / 2, -h); ctx.rotate(-0.15 + swing)
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 1.6
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-30, 0); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(-24, 0); ctx.lineTo(-24, 10 + Math.sin(t / 400) * 3); ctx.stroke()
  ctx.fillStyle = '#ffd76a'; ctx.fillRect(-27, 10 + Math.sin(t / 400) * 3, 6, 4)
  ctx.restore()
  // Warnlicht
  if (Math.floor(t / 400) % 2) { ctx.fillStyle = '#ff6a3a'; ctx.beginPath(); ctx.arc(w / 2, -h - 3, 2, 0, Math.PI * 2); ctx.fill() }
  // Fortschritt
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(-w / 2, -h - 14, w, 4)
  ctx.fillStyle = '#ffd76a'; ctx.fillRect(-w / 2, -h - 14, w * progress, 4)
  ctx.restore()
  if (Math.random() < 0.5) {
    particles.push({ x: x + (Math.random() - 0.5) * w, y: base - Math.random() * h, vx: (Math.random() - 0.5) * 2.4, vy: -Math.random() * 1.5, life: 0, max: 20, color: Math.random() < 0.5 ? '#fff3b0' : '#ffb36a', size: 1, g: 0.09 })
  }
}

const stars = Array.from({ length: 50 }, () => ({ x: Math.random(), y: Math.random() * 0.7, s: Math.random() * 1.3 + 0.3, p: Math.random() * 6 }))

function frame() {
  const el = canvas.value
  if (!el) return
  const dpr = window.devicePixelRatio || 1
  W = el.clientWidth; H = el.clientHeight
  if (el.width !== W * dpr) { el.width = W * dpr; el.height = H * dpr }
  const ctx = el.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const t = performance.now()
  const s = props.live

  // Himmel
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#060818'); sky.addColorStop(1, `hsl(${props.hue},40%,10%)`)
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H)
  for (const st of stars) {
    ctx.globalAlpha = 0.4 + 0.4 * Math.sin(t / 800 + st.p); ctx.fillStyle = '#cfe0ff'
    ctx.fillRect(st.x * W, st.y * H, st.s, st.s)
  }
  ctx.globalAlpha = 1

  // Leerensturm: violetter Himmel, Schlieren und Blitze
  if (props.storm) {
    ctx.fillStyle = `rgba(110,50,220,${0.22 + 0.08 * Math.sin(t / 150)})`; ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = 'rgba(210,180,255,0.25)'; ctx.lineWidth = 1
    for (let i = 0; i < 10; i++) {
      const y = ((i * 23 + t / 6) % (H * 0.7))
      ctx.beginPath(); ctx.moveTo(W, y); ctx.lineTo(W * 0.55 - (i % 3) * 30, y + 14); ctx.stroke()
    }
    if (Math.random() < 0.05) {
      let x = Math.random() * W, y = 0
      ctx.strokeStyle = '#efe6ff'; ctx.lineWidth = 1.6; ctx.shadowColor = '#b48cff'; ctx.shadowBlur = 14
      ctx.beginPath(); ctx.moveTo(x, y)
      while (y < H * 0.55) { x += (Math.random() - 0.5) * 24; y += 10 + Math.random() * 12; ctx.lineTo(x, y) }
      ctx.stroke(); ctx.shadowBlur = 0
      flash = Math.max(flash, 0.5)
      burst(x, y, '#d8c4ff', 18, 2)
    }
  }

  // Schildmembran über der Stadt
  if (s.defense.membran > 0) {
    const a = 0.12 + 0.06 * Math.sin(t / 700)
    ctx.strokeStyle = `rgba(125,255,176,${a + 0.15})`; ctx.fillStyle = `rgba(125,255,176,${a * 0.5})`; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.ellipse(W * 0.5, backY(W * 0.5, t) + 6, W * 0.42, H * 0.5, 0, Math.PI, 0); ctx.fill(); ctx.stroke()
  }

  // Körper des Kolosses
  const bodyTop = (x: number) => backY(x, t)
  ctx.fillStyle = `hsl(${props.hue},35%,18%)`
  ctx.beginPath(); ctx.moveTo(-10, H)
  ctx.lineTo(-10, bodyTop(0) + 10)
  for (let x = 0; x <= W; x += 6) ctx.lineTo(x, bodyTop(x))
  ctx.lineTo(W + 10, bodyTop(W) + 10); ctx.lineTo(W + 10, H); ctx.fill()
  ctx.strokeStyle = `hsla(${props.hue},70%,60%,0.8)`; ctx.lineWidth = 1.5
  ctx.beginPath(); for (let x = 0; x <= W; x += 6) x ? ctx.lineTo(x, bodyTop(x)) : ctx.moveTo(x, bodyTop(x)); ctx.stroke()
  // Biolumineszenz unter der Haut
  for (let i = 0; i < 16; i++) {
    const x = (i + 0.5) * (W / 16), pulse = Math.max(0, Math.sin(t / 600 - i * 0.5))
    ctx.fillStyle = `hsla(${(props.hue + 40) % 360},100%,75%,${0.2 + pulse * 0.6})`
    ctx.beginPath(); ctx.arc(x, bodyTop(x) + 14 + (i % 3) * 5, 1.6 + pulse, 0, Math.PI * 2); ctx.fill()
  }

  // Stacheltürme an den Rändern
  const spikes = Math.min(s.defense.stachel, 14)
  for (let i = 0; i < spikes; i++) {
    const fx = i % 2 ? 0.07 + (i >> 1) * 0.012 : 0.93 - (i >> 1) * 0.012
    const x = fx * W, y = bodyTop(x)
    ctx.fillStyle = '#c9d6ff'; ctx.beginPath(); ctx.moveTo(x, y - 10); ctx.lineTo(x - 2.5, y + 1); ctx.lineTo(x + 2.5, y + 1); ctx.fill()
  }
  // Plasmawerfer
  for (let i = 0; i < Math.min(s.defense.plasmawerfer, 4); i++) {
    const x = (0.12 + i * 0.025) * W, y = bodyTop(x)
    ctx.fillStyle = '#ff8ae0'; ctx.beginPath(); ctx.arc(x, y, 4, Math.PI, 0); ctx.fill()
  }

  // Gebäude
  for (const b of Object.keys(SLOTS) as BuildingKey[]) {
    const x = SLOTS[b] * W, base = bodyTop(x) + 1
    const inQueue = s.queue?.building === b
    drawBuilding(ctx, b, s.buildings[b], x, base, t, inQueue)
    if (inQueue && s.queue) {
      const total = buildTime(s.queue.building, s.queue.level, s.buildings.nervenzentrum)
      const remaining = s.queue.finishAt - props.now
      drawScaffold(ctx, x, base, t, Math.max(0.03, Math.min(1, 1 - remaining / total)))
    }
  }

  // Baudrohnen
  drones = drones.filter((d) => t - d.t < 1600)
  for (const d of drones) {
    const k = (t - d.t) / 1600, tx = SLOTS[d.b] * W, ty = bodyTop(tx) - 30
    const x = W + 20 - (W + 20 - tx) * Math.min(1, k * 1.6), y = 10 + (ty - 10) * Math.min(1, k * 1.6)
    ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.moveTo(x - 6, y); ctx.lineTo(x + 6, y - 3); ctx.lineTo(x + 6, y + 3); ctx.fill()
    if (k > 0.6) {
      ctx.strokeStyle = `rgba(255,215,106,${1 - k})`; ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, bodyTop(tx)); ctx.stroke()
      if (Math.random() < 0.6) burst(tx, bodyTop(tx) - 4, '#ffd76a', 2, 1.5)
    }
  }

  // Schiffe kreisen über dem Koloss
  const ships = Math.min(s.ships.jaeger + s.ships.lanze + s.ships.frachter, 12)
  for (let i = 0; i < ships; i++) {
    const a = t / (2500 + i * 170) + i * 1.3
    const x = W * 0.5 + Math.cos(a) * W * (0.25 + (i % 3) * 0.06), y = H * 0.2 + Math.sin(a * 1.3) * H * 0.1
    ctx.fillStyle = i % 4 === 0 ? '#ff9a7a' : '#8ad8ff'
    ctx.save(); ctx.translate(x, y); ctx.scale(Math.cos(a) > 0 ? -1 : 1, 1)
    ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-3, -2); ctx.lineTo(-3, 2); ctx.fill(); ctx.restore()
  }

  // Partikel
  particles = particles.filter((p) => p.life < p.max)
  for (const p of particles) {
    p.life++; p.x += p.vx; p.y += p.vy; p.vy += p.g
    ctx.globalAlpha = 1 - p.life / p.max; ctx.fillStyle = p.color
    ctx.fillRect(p.x, p.y, p.size, p.size)
  }
  ctx.globalAlpha = 1
  // Lichtringe
  rings = rings.filter((r) => t - r.t < 900)
  for (const r of rings) {
    const k = (t - r.t) / 900
    ctx.strokeStyle = r.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 3 * (1 - k)
    ctx.beginPath(); ctx.arc(r.x, r.y, 6 + k * 60, 0, Math.PI * 2); ctx.stroke()
  }
  ctx.globalAlpha = 1
  if (flash > 0) { ctx.fillStyle = `rgba(255,240,200,${flash * 0.35})`; ctx.fillRect(0, 0, W, H); flash -= 0.04 }

  raf = requestAnimationFrame(frame)
}

onMounted(() => { raf = requestAnimationFrame(frame) })
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <canvas ref="canvas" class="cview" />
</template>

<style scoped>
.cview { width: 100%; height: 150px; display: block; border-radius: 8px; border: 1px solid rgba(120,160,255,0.25); margin-bottom: 10px; }
</style>
