<script setup lang="ts">
// Nebelfahrt: Der Wal gleitet durch Nebel und Trümmer. Ziehen (Finger/Maus) oder Pfeiltasten/WASD. Glühfische geben Punkte, Trümmer kosten ein Leben.
// Im Nebelfeld siehst du Trümmer erst spät, Glühfische leuchten durch.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { t as tl } from '../i18n'
import { lessMotion } from '../prefs'
import { sfx } from '../sound'
import { playNote, playMiss } from '../p10audio'
import { fogSchedule, fogSpeed, fogScore, FOG_SECONDS, FOG_LIVES, type FogObj } from '../shared/p10games'

const props = defineProps<{ seed: number }>()
const emit = defineEmits<{ done: [score: number]; hud: [h: { left: number; score: number; text: string }] }>()

const sched: FogObj[] = fogSchedule(props.seed)
const taken = new Set<number>()
const el = ref<HTMLCanvasElement | null>(null)
let raf = 0, t0 = 0, last = 0, W = 300, H = 400, finished = false
let px = 0.5, py = 0.78
let lives = FOG_LIVES, lights = 0, hurtUntil = 0, fogAmt = 0, shakeUntil = 0
let dragFrom: { x: number; y: number; px: number; py: number } | null = null
const keys = new Set<string>()
const pops: { x: number; y: number; t: number; text: string; color: string }[] = []
const bubbles = Array.from({ length: 36 }, () => ({ x: Math.random(), y: Math.random(), s: 0.4 + Math.random() }))
let lastHud = ''

const yOf = (o: FogObj, now: number) => -0.12 + (now - o.t) * fogSpeed(o.t)
const clampY = (v: number) => Math.min(0.9, Math.max(0.5, v))

function down(e: PointerEvent) { el.value?.setPointerCapture?.(e.pointerId); dragFrom = { x: e.clientX, y: e.clientY, px, py } }
function move(e: PointerEvent) {
  if (!dragFrom) return
  px = Math.min(0.94, Math.max(0.06, dragFrom.px + (e.clientX - dragFrom.x) / W * 1.25))
  py = clampY(dragFrom.py + (e.clientY - dragFrom.y) / H * 1.1)
}
function up() { dragFrom = null }
function kd(e: KeyboardEvent) { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'a', 'd', 'w', 's'].includes(k)) { keys.add(k); e.preventDefault() } }
function ku(e: KeyboardEvent) { keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key) }

function drawWhale(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number, hurt: boolean) {
  const w = lessMotion.value ? 0 : Math.sin(t / 260) * 0.25
  ctx.save(); ctx.translate(x, y)
  ctx.globalAlpha = hurt && Math.floor(t / 90) % 2 ? 0.35 : 1
  ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 18
  const g = ctx.createLinearGradient(0, -s, 0, s)
  g.addColorStop(0, '#bff3ff'); g.addColorStop(1, '#3c6fd8'); ctx.fillStyle = g
  ctx.beginPath(); ctx.ellipse(0, 0, s * 0.62, s * 1.05, 0, 0, Math.PI * 2); ctx.fill()
  // Schwanzflosse
  ctx.rotate(w)
  ctx.beginPath(); ctx.moveTo(0, s * 0.85); ctx.quadraticCurveTo(-s * 0.9, s * 1.5, -s * 0.8, s * 1.7); ctx.quadraticCurveTo(0, s * 1.35, s * 0.8, s * 1.7); ctx.quadraticCurveTo(s * 0.9, s * 1.5, 0, s * 0.85); ctx.fill()
  ctx.restore()
  ctx.shadowBlur = 0; ctx.fillStyle = '#06081a'; ctx.beginPath(); ctx.arc(x - s * 0.28, y - s * 0.45, s * 0.07, 0, Math.PI * 2); ctx.arc(x + s * 0.28, y - s * 0.45, s * 0.07, 0, Math.PI * 2); ctx.fill()
}

function end(now: number) {
  if (finished) return
  finished = true
  emit('done', fogScore(Math.min(now, FOG_SECONDS), lights))
}

function frame() {
  const c = el.value
  if (!c) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  W = c.clientWidth; H = c.clientHeight
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr) }
  const ctx = c.getContext('2d')!
  const nowMs = performance.now(), now = (nowMs - t0) / 1000, dt = Math.min(0.05, (nowMs - last) / 1000); last = nowMs
  const sh = !lessMotion.value && nowMs < shakeUntil ? (Math.random() - 0.5) * 8 : 0
  ctx.setTransform(dpr, 0, 0, dpr, sh * dpr, 0)
  ctx.clearRect(-10, 0, W + 20, H)
  // Steuerung per Tasten
  const sp = 0.7
  if (keys.has('ArrowLeft') || keys.has('a')) px -= sp * dt
  if (keys.has('ArrowRight') || keys.has('d')) px += sp * dt
  if (keys.has('ArrowUp') || keys.has('w')) py -= sp * dt
  if (keys.has('ArrowDown') || keys.has('s')) py += sp * dt
  px = Math.min(0.94, Math.max(0.06, px)); py = clampY(py)
  const wx = px * W, wy = py * H, wr = Math.max(14, W * 0.04)
  // Hintergrund: treibende Bläschen
  ctx.fillStyle = 'rgba(190,220,255,0.35)'
  for (const b of bubbles) {
    const yy = lessMotion.value ? b.y : (b.y + now * 0.05 * b.s) % 1
    ctx.beginPath(); ctx.arc(b.x * W, yy * H, 1 + b.s, 0, Math.PI * 2); ctx.fill()
  }
  // Objekte
  let inFog = false
  const vis: { o: FogObj; x: number; y: number; r: number }[] = []
  for (let i = 0; i < sched.length; i++) {
    const o = sched[i]
    if (o.t > now + 0.1) break
    const yn = yOf(o, now)
    if (yn > 1.15) continue
    const x = o.x * W, y = yn * H, r = o.r * W
    vis.push({ o, x, y, r })
    if (o.kind === 'fog' && Math.hypot(x - wx, (y - wy) * 0.8) < r * 1.05) inFog = true
    if (o.kind === 'fog') continue
    const d = Math.hypot(x - wx, y - wy)
    if (o.kind === 'light' && !taken.has(i) && d < r + wr + 12) {
      taken.add(i); lights++; sfx('click'); playNote(72 + (lights % 5) * 2, 0.3, 0.1)
      pops.push({ x, y, t: nowMs, text: '+2', color: '#ffd76a' }); navigator.vibrate?.(8)
    } else if (o.kind === 'debris' && d < r + wr * 0.8 && nowMs > hurtUntil) {
      lives--; hurtUntil = nowMs + 1300; shakeUntil = nowMs + 250
      playMiss(); navigator.vibrate?.([20, 30, 20])
      pops.push({ x: wx, y: wy - 30, t: nowMs, text: '−1 ♥', color: '#ff7a9a' })
    }
  }
  fogAmt += ((inFog ? 1 : 0) - fogAmt) * Math.min(1, dt * 5)
  // Nebelfelder
  for (const v of vis) if (v.o.kind === 'fog') {
    const g = ctx.createRadialGradient(v.x, v.y, 0, v.x, v.y, v.r * 1.3)
    g.addColorStop(0, 'rgba(210,225,240,0.5)'); g.addColorStop(0.6, 'rgba(170,195,220,0.26)'); g.addColorStop(1, 'rgba(170,195,220,0)')
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(v.x, v.y, v.r * 1.3, 0, Math.PI * 2); ctx.fill()
  }
  // Trümmer (im Nebel nur nah sichtbar)
  for (const v of vis) if (v.o.kind === 'debris') {
    const near = Math.hypot(v.x - wx, v.y - wy)
    const a = 1 - fogAmt * Math.min(1, Math.max(0, (near - W * 0.2) / (W * 0.16)))
    if (a <= 0.02) continue
    ctx.save(); ctx.translate(v.x, v.y); ctx.rotate(v.o.t * 3 + (lessMotion.value ? 0 : now * 0.6)); ctx.globalAlpha = a
    const g = ctx.createRadialGradient(-v.r * 0.3, -v.r * 0.3, 0, 0, 0, v.r)
    g.addColorStop(0, '#b7a595'); g.addColorStop(1, '#4a3a34'); ctx.fillStyle = g
    ctx.beginPath(); for (let k = 0; k < 8; k++) { const ang = (k / 8) * Math.PI * 2, rr = v.r * (0.8 + (((k * 37) % 10) / 40)); ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr) } ctx.closePath(); ctx.fill()
    ctx.restore()
  }
  // Glühfische (leuchten auch im Nebel)
  for (let i = 0; i < sched.length; i++) {
    const v = vis.find((q) => q.o === sched[i])
    if (!v || v.o.kind !== 'light' || taken.has(i)) continue
    const p = lessMotion.value ? 1 : 0.8 + 0.2 * Math.sin(nowMs / 200 + i)
    const g = ctx.createRadialGradient(v.x, v.y, 0, v.x, v.y, v.r * 3.2 * p)
    g.addColorStop(0, '#fffbe0'); g.addColorStop(0.3, 'rgba(255,215,106,0.85)'); g.addColorStop(1, 'rgba(255,215,106,0)')
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(v.x, v.y, v.r * 3.2 * p, 0, Math.PI * 2); ctx.fill()
  }
  // Nebel-Schleier um den Wal, wenn er im Nebelfeld ist: dunkler Rand außerhalb des Sichtkreises
  if (fogAmt > 0.02) {
    const R = W * 0.3
    const g = ctx.createRadialGradient(wx, wy, R * 0.45, wx, wy, R * 1.5)
    g.addColorStop(0, 'rgba(120,140,165,0)'); g.addColorStop(1, `rgba(120,140,165,${0.55 * fogAmt})`)
    ctx.fillStyle = g; ctx.fillRect(-10, 0, W + 20, H)
  }
  drawWhale(ctx, wx, wy, wr, nowMs, nowMs < hurtUntil)
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i], a = (nowMs - p.t) / 700
    if (a >= 1) { pops.splice(i, 1); continue }
    ctx.globalAlpha = 1 - a; ctx.fillStyle = p.color; ctx.font = '800 15px "Space Grotesk", Inter, sans-serif'
    ctx.fillText(p.text, p.x, p.y - (lessMotion.value ? 0 : a * 24)); ctx.globalAlpha = 1
  }
  ctx.fillStyle = 'rgba(190,210,240,0.5)'; ctx.font = '600 11px Inter, sans-serif'
  if (now < 5) ctx.fillText(tl('Ziehen oder Pfeiltasten'), W / 2, H - 14)

  const left = Math.max(0, Math.ceil(FOG_SECONDS - now))
  const score = fogScore(Math.min(now, FOG_SECONDS), lights)
  const hud = `${left}|${score}|${lives}`
  if (hud !== lastHud) { lastHud = hud; emit('hud', { left, score, text: '♥'.repeat(Math.max(0, lives)) + '♡'.repeat(Math.max(0, FOG_LIVES - lives)) }) }
  if (lives <= 0 || now >= FOG_SECONDS) { end(now); return }
  raf = requestAnimationFrame(frame)
}
onMounted(() => {
  t0 = performance.now(); last = t0
  window.addEventListener('keydown', kd); window.addEventListener('keyup', ku)
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => { cancelAnimationFrame(raf); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku) })
</script>

<template>
  <div class="fg" role="application" :aria-label="$t('Nebelfahrt: Wal steuern. Ziehen mit Finger oder Maus, oder Pfeiltasten und WASD.')">
    <canvas ref="el" @pointerdown.prevent="down" @pointermove="move" @pointerup="up" @pointercancel="up" />
  </div>
</template>

<style scoped>
.fg { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(150,175,200,0.10), rgba(60,80,110,0.18)); }
canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
</style>
