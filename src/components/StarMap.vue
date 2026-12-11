<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, computed } from 'vue'
import {
  generateSystem, planetPos, colossusPos, intercept, rng, HOUR,
  type Colossus, type Vec,
} from '../shared/world'

const sys = generateSystem(1337)
const me = sys.colossi[0]
me.owner = 'Du'
me.name = 'Ankerherz'

const canvas = ref<HTMLCanvasElement | null>(null)
const selected = ref<Colossus | null>(null)
const timeScale = ref(600)          // Simulationsgeschwindigkeit (1 = Echtzeit)
const fleetSpeed = 220               // Einheiten pro Stunde
let simTime = Date.now()
let lastFrame = performance.now()
let raf = 0

// Kamera
const cam = { x: 0, y: 0, zoom: 0.55 }
let drag: { x: number; y: number; moved: boolean } | null = null

// Hintergrundsterne (fest, deterministisch)
const starRand = rng(42)
const stars = Array.from({ length: 600 }, () => ({
  x: (starRand() - 0.5) * 4000, y: (starRand() - 0.5) * 4000,
  s: starRand() * 1.6 + 0.2, d: starRand() * 0.6 + 0.2, tw: starRand() * 6,
}))

// Asteroiden in Gürteln
const asteroidRand = rng(7)
const asteroids = sys.belts.flatMap((b) =>
  Array.from({ length: 260 }, () => ({
    belt: b,
    r: b.inner + asteroidRand() * (b.outer - b.inner),
    a: asteroidRand() * Math.PI * 2,
    s: asteroidRand() * 1.8 + 0.4,
  })),
)
const beltColor = { erz: '#b98b62', kristall: '#7fe3ff', plasma: '#ff6ad5' }

const interceptInfo = computed(() => {
  if (!selected.value || selected.value === me) return null
  void tick.value
  const from = colossusPos(me, simTime)
  const hit = intercept(from, simTime, fleetSpeed, selected.value)
  return hit ? { ...hit, from, etaH: (hit.time - simTime) / HOUR } : null
})
const tick = ref(0)

function toScreen(p: Vec, w: number, h: number): Vec {
  return { x: (p.x - cam.x) * cam.zoom + w / 2, y: (p.y - cam.y) * cam.zoom + h / 2 }
}
function toWorld(sx: number, sy: number, w: number, h: number): Vec {
  return { x: (sx - w / 2) / cam.zoom + cam.x, y: (sy - h / 2) / cam.zoom + cam.y }
}

function drawColossus(ctx: CanvasRenderingContext2D, c: Colossus, t: number, w: number, h: number) {
  const p = colossusPos(c, t)
  const ahead = colossusPos(c, t + HOUR * 0.5)
  const ang = Math.atan2(ahead.y - p.y, ahead.x - p.x)
  const s = toScreen(p, w, h)
  const size = c.size * cam.zoom * 1.6
  const breathe = 1 + Math.sin(t / 1400 + c.phase * 10) * 0.04
  const isMe = c === me
  const isSel = c === selected.value

  ctx.save()
  ctx.translate(s.x, s.y)
  ctx.rotate(ang)
  ctx.scale(breathe, 1 / breathe)

  // Leuchtende Aura
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 3)
  g.addColorStop(0, `hsla(${c.hue},90%,65%,0.35)`)
  g.addColorStop(1, 'transparent')
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(0, 0, size * 3, 0, Math.PI * 2); ctx.fill()

  // Körper des Sternenkolosses
  ctx.fillStyle = `hsl(${c.hue},35%,22%)`
  ctx.strokeStyle = isMe ? '#ffd76a' : isSel ? '#ffffff' : `hsl(${c.hue},70%,60%)`
  ctx.lineWidth = isMe || isSel ? 2 : 1
  ctx.beginPath()
  ctx.moveTo(size * 1.8, 0)
  ctx.quadraticCurveTo(size * 0.8, -size * 0.9, -size * 1.1, -size * 0.5)
  ctx.quadraticCurveTo(-size * 1.9, -size * 0.9, -size * 2.3, -size * 0.2)
  ctx.lineTo(-size * 1.7, 0)
  ctx.lineTo(-size * 2.3, size * 0.2)
  ctx.quadraticCurveTo(-size * 1.9, size * 0.9, -size * 1.1, size * 0.5)
  ctx.quadraticCurveTo(size * 0.8, size * 0.9, size * 1.8, 0)
  ctx.fill(); ctx.stroke()

  // Stadtlichter auf dem Rücken
  const lr = rng(c.hue * 13 + 1)
  for (let i = 0; i < 9; i++) {
    const lx = (lr() - 0.6) * size * 2.2
    const ly = (lr() - 0.5) * size * 0.6
    const on = Math.sin(t / 700 + i * 2 + c.hue) > -0.6
    ctx.fillStyle = on ? (isMe ? '#ffe9a8' : `hsl(${c.hue},100%,80%)`) : 'transparent'
    ctx.fillRect(lx, ly, Math.max(1, size * 0.12), Math.max(1, size * 0.12))
  }
  ctx.restore()

  if (cam.zoom > 0.4 || isMe || isSel) {
    ctx.fillStyle = isMe ? '#ffd76a' : 'rgba(220,230,255,0.75)'
    ctx.font = '11px system-ui'
    ctx.textAlign = 'center'
    ctx.fillText(`${c.name} · ${c.owner}`, s.x, s.y - size * 2.2 - 4)
  }
}

function drawRoute(ctx: CanvasRenderingContext2D, c: Colossus, t: number, w: number, h: number, hours: number, color: string) {
  ctx.strokeStyle = color
  ctx.setLineDash([4, 6])
  ctx.lineWidth = 1.2
  ctx.beginPath()
  for (let i = 0; i <= 120; i++) {
    const s = toScreen(colossusPos(c, t + (hours * HOUR * i) / 120), w, h)
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y)
  }
  ctx.stroke()
  ctx.setLineDash([])
}

function frame(now: number) {
  const el = canvas.value
  if (!el) return
  const dt = now - lastFrame
  lastFrame = now
  simTime += dt * timeScale.value
  tick.value++

  const dpr = window.devicePixelRatio || 1
  const w = el.clientWidth, h = el.clientHeight
  if (el.width !== w * dpr || el.height !== h * dpr) { el.width = w * dpr; el.height = h * dpr }
  const ctx = el.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  // Hintergrund mit Nebel
  ctx.fillStyle = '#04050c'
  ctx.fillRect(0, 0, w, h)
  const neb = ctx.createRadialGradient(w * 0.7, h * 0.3, 0, w * 0.7, h * 0.3, Math.max(w, h))
  neb.addColorStop(0, 'rgba(90,40,140,0.25)')
  neb.addColorStop(0.5, 'rgba(20,60,120,0.12)')
  neb.addColorStop(1, 'transparent')
  ctx.fillStyle = neb
  ctx.fillRect(0, 0, w, h)

  // Parallax-Sterne
  for (const st of stars) {
    const sx = (st.x - cam.x * st.d) * cam.zoom * st.d + w / 2
    const sy = (st.y - cam.y * st.d) * cam.zoom * st.d + h / 2
    if (sx < 0 || sy < 0 || sx > w || sy > h) continue
    ctx.globalAlpha = 0.5 + Math.sin(now / 900 + st.tw) * 0.3
    ctx.fillStyle = '#cfe0ff'
    ctx.fillRect(sx, sy, st.s, st.s)
  }
  ctx.globalAlpha = 1

  // Sonne
  const sun = toScreen({ x: 0, y: 0 }, w, h)
  const sr = 40 * cam.zoom
  const sg = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sr * 5)
  sg.addColorStop(0, '#fff6d0'); sg.addColorStop(0.2, '#ffb340'); sg.addColorStop(1, 'transparent')
  ctx.fillStyle = sg
  ctx.beginPath(); ctx.arc(sun.x, sun.y, sr * 5, 0, Math.PI * 2); ctx.fill()

  // Planetenbahnen und Planeten
  for (const p of sys.planets) {
    ctx.strokeStyle = 'rgba(120,150,220,0.12)'
    ctx.beginPath(); ctx.arc(sun.x, sun.y, p.orbitRadius * cam.zoom, 0, Math.PI * 2); ctx.stroke()
    const s = toScreen(planetPos(p, simTime), w, h)
    const pr = p.size * cam.zoom * 1.4
    const pg = ctx.createRadialGradient(s.x - pr / 3, s.y - pr / 3, 0, s.x, s.y, pr)
    pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.25, p.color); pg.addColorStop(1, '#111')
    ctx.fillStyle = pg
    ctx.beginPath(); ctx.arc(s.x, s.y, pr, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = 'rgba(200,210,240,0.6)'; ctx.font = '10px system-ui'; ctx.textAlign = 'center'
    ctx.fillText(p.name, s.x, s.y + pr + 12)
  }

  // Asteroidengürtel (drehen langsam)
  for (const a of asteroids) {
    const ang = a.a + simTime / (HOUR * 200)
    const s = toScreen({ x: Math.cos(ang) * a.r, y: Math.sin(ang) * a.r }, w, h)
    ctx.fillStyle = beltColor[a.belt.resource]
    ctx.globalAlpha = 0.55
    ctx.fillRect(s.x, s.y, a.s * cam.zoom * 1.5, a.s * cam.zoom * 1.5)
  }
  ctx.globalAlpha = 1

  // Handelsstationen
  for (const st of sys.stations) {
    const s = toScreen(st.pos, w, h)
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(now / 3000)
    ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 1.5
    ctx.strokeRect(-8, -8, 16, 16)
    ctx.rotate(Math.PI / 4); ctx.strokeRect(-6, -6, 12, 12)
    ctx.restore()
    ctx.fillStyle = '#7dffb0'; ctx.font = '11px system-ui'; ctx.textAlign = 'center'
    ctx.fillText(st.name, s.x, s.y + 22)
  }

  // Routen
  drawRoute(ctx, me, simTime, w, h, 24, 'rgba(255,215,106,0.5)')
  if (selected.value && selected.value !== me) drawRoute(ctx, selected.value, simTime, w, h, 24, 'rgba(255,255,255,0.45)')

  // Kolosse
  for (const c of sys.colossi) drawColossus(ctx, c, simTime, w, h)

  // Abfangkurs
  const ic = interceptInfo.value
  if (ic) {
    const a = toScreen(ic.from, w, h), b = toScreen(ic.point, w, h)
    ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
    ctx.beginPath(); ctx.arc(b.x, b.y, 8 + Math.sin(now / 200) * 2, 0, Math.PI * 2); ctx.stroke()
  }

  raf = requestAnimationFrame(frame)
}

function onDown(e: PointerEvent) { drag = { x: e.clientX, y: e.clientY, moved: false } }
function onMove(e: PointerEvent) {
  if (!drag) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
  cam.x -= dx / cam.zoom; cam.y -= dy / cam.zoom
  drag.x = e.clientX; drag.y = e.clientY
}
function onUp(e: PointerEvent) {
  if (drag && !drag.moved && canvas.value) {
    const r = canvas.value.getBoundingClientRect()
    const wp = toWorld(e.clientX - r.left, e.clientY - r.top, r.width, r.height)
    let best: Colossus | null = null, bestD = 40 / cam.zoom
    for (const c of sys.colossi) {
      const d = Math.hypot(colossusPos(c, simTime).x - wp.x, colossusPos(c, simTime).y - wp.y)
      if (d < bestD) { best = c; bestD = d }
    }
    selected.value = best
  }
  drag = null
}
function onWheel(e: WheelEvent) {
  e.preventDefault()
  cam.zoom = Math.min(3, Math.max(0.15, cam.zoom * (e.deltaY < 0 ? 1.12 : 0.89)))
}
function focusMe() {
  const p = colossusPos(me, simTime); cam.x = p.x; cam.y = p.y; cam.zoom = 1.4
}

onMounted(() => { raf = requestAnimationFrame(frame) })
onBeforeUnmount(() => cancelAnimationFrame(raf))

const fmtTime = (t: number) => new Date(t).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div class="wrap">
    <canvas
      ref="canvas"
      @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointerleave="drag = null"
      @wheel="onWheel"
    />
    <div class="hud top">
      <strong>KOLOSSMARK</strong>
      <span>System Seraph-7 · Prototyp</span>
      <button @click="focusMe">Mein Koloss</button>
      <label>
        Zeitraffer
        <select v-model.number="timeScale">
          <option :value="1">1×</option>
          <option :value="60">60×</option>
          <option :value="600">600×</option>
          <option :value="3600">3600×</option>
        </select>
      </label>
    </div>
    <div v-if="selected" class="hud panel">
      <h3>{{ selected.name }}</h3>
      <p>Kommandant: {{ selected.owner }}</p>
      <p>Bahnradius ≈ {{ Math.round(selected.baseRadius) }} · Umlauf {{ Math.abs(Math.round(selected.periodH)) }} h</p>
      <template v-if="selected !== me">
        <p v-if="interceptInfo" class="hit">
          Abfangkurs: {{ interceptInfo.etaH.toFixed(1) }} h<br />
          Ankunft: {{ fmtTime(interceptInfo.time) }}
        </p>
        <p v-else class="miss">Kein Abfangen innerhalb von 72 h möglich.</p>
      </template>
      <p v-else>Das ist dein Sternenkoloss.</p>
    </div>
    <div class="hud hint">Ziehen = verschieben · Mausrad = zoomen · Klick auf einen Koloss = Route &amp; Abfangkurs</div>
  </div>
</template>

<style scoped>
.wrap { position: fixed; inset: 0; }
canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
.hud { position: absolute; color: #dfe7ff; font: 13px system-ui; background: rgba(8,12,28,0.72);
  border: 1px solid rgba(120,160,255,0.25); border-radius: 8px; padding: 8px 12px; backdrop-filter: blur(6px); }
.top { top: 12px; left: 12px; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.top strong { letter-spacing: 3px; color: #ffd76a; }
.panel { top: 70px; right: 12px; width: 240px; }
.panel h3 { margin: 0 0 6px; color: #fff; }
.panel p { margin: 4px 0; }
.hit { color: #ff8a8a; }
.miss { color: #999; }
.hint { bottom: 12px; left: 12px; opacity: 0.7; font-size: 12px; }
button, select { background: #1a2348; color: #dfe7ff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 3px 8px; }
@media (max-width: 600px) { .panel { top: auto; bottom: 50px; left: 12px; right: 12px; width: auto; } }
</style>
