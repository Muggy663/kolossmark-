<script setup lang="ts">
// Der Leerenturm als lebendige Szene: Etagen als leuchtende Platten, Kamera steigt nach Siegen Etage für Etage hinauf,
// Funken und Ringe bei jedem Sieg, rotes Flackern und Schütteln bei einer Niederlage. Reine Darstellung, keine Spiellogik.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { towerFloor } from '../shared/tower'
import { Fx, drawBackdrop, type Theme } from '../minigameFx'

const props = defineProps<{
  best: number
  /** Kampf läuft gerade (Anfrage an den Server). */
  busy: boolean
  /** Zählt bei jedem Kampfergebnis hoch, damit die Szene reagiert. */
  resultKey: number
  result: { won: boolean; cleared: number[]; floor: number } | null
}>()

const canvas = ref<HTMLCanvasElement | null>(null)
const banner = ref('')
const THEME: Theme = { a: '#07061c', b: '#1a0c40', glow: 'rgba(160,110,255,0.34)', star: '220,205,255' }
const stars = Array.from({ length: 90 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }))
const fx = new Fx()
let raf = 0, last = 0, W = 300, H = 160
let shown = props.best          // Etage, auf der der Marker gerade steht
let camPos = props.best + 0.8   // Kamerahöhe (in Etagen)
let queue: number[] = []        // noch zu erklimmende Etagen
let climbT = 0
let failUntil = 0
let bannerUntil = 0

watch(() => props.resultKey, () => {
  const r = props.result
  if (!r) return
  if (r.won || r.cleared.length) { queue = [...r.cleared].sort((a, b) => a - b); climbT = performance.now() }
  if (!r.won) { failUntil = performance.now() + 900; fx.shake(7, 380); fx.flash('#ff4a4a', 260) }
})
watch(() => props.best, (b) => { if (!queue.length && performance.now() > failUntil) { shown = b } })

const GAP = 30
const yOf = (f: number) => H * 0.62 - (f - camPos) * GAP

function drawSlab(ctx: CanvasRenderingContext2D, f: number, t: number) {
  const y = yOf(f)
  if (y < -GAP || y > H + GAP) return
  const info = towerFloor(f), done = f <= shown, isNext = f === shown + 1
  const w = 150 - Math.min(40, Math.max(0, f - shown) * 3), x0 = W / 2 - w / 2
  const col = info.guardian ? '255,110,200' : done ? '150,130,255' : '110,150,255'
  ctx.save()
  ctx.shadowColor = `rgba(${col},${done || isNext ? 0.85 : 0.35})`; ctx.shadowBlur = done ? 16 : isNext ? 12 + Math.sin(t / 220) * 5 : 4
  const g = ctx.createLinearGradient(x0, y - 11, x0, y + 11)
  g.addColorStop(0, `rgba(${col},${done ? 0.55 : 0.22})`); g.addColorStop(1, `rgba(${col},${done ? 0.22 : 0.08})`)
  ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(x0, y - 11, w, 22, 7); ctx.fill()
  ctx.shadowBlur = 0
  ctx.strokeStyle = `rgba(${col},${isNext ? 0.95 : done ? 0.7 : 0.3})`; ctx.lineWidth = isNext ? 1.8 : 1
  ctx.stroke()
  if (done) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(x0 + 8, y - 9, w - 16, 1.5) }
  ctx.font = '700 11px "Space Grotesk", Inter, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
  ctx.fillStyle = `rgba(${info.guardian ? '255,170,225' : '225,225,255'},${done || isNext ? 1 : 0.55})`
  ctx.fillText(String(f), x0 + w + 8, y + 1)
  if (info.guardian) { ctx.textAlign = 'right'; ctx.fillStyle = 'rgba(255,150,220,0.9)'; ctx.fillText('Wächter', x0 - 8, y + 1) }
  ctx.restore()
}

function frame() {
  raf = requestAnimationFrame(frame)
  const el = canvas.value
  if (!el || document.hidden) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  W = el.clientWidth; H = el.clientHeight
  if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr) }
  const ctx = el.getContext('2d')!
  const t = performance.now(), dt = Math.min(0.05, (t - (last || t)) / 1000); last = t
  const sh = fx.offset(t)
  ctx.setTransform(dpr, 0, 0, dpr, sh.x * dpr, sh.y * dpr)
  drawBackdrop(ctx, W, H, t, THEME, stars, props.busy ? 0.012 : 0.003)

  // Wirbel der Leere über dem Turm
  ctx.save(); ctx.translate(W / 2, 4)
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = `rgba(190,150,255,${0.22 - i * 0.05})`; ctx.lineWidth = 2
    ctx.beginPath(); ctx.ellipse(0, 6, 60 + i * 22, 12 + i * 5, t / (2400 + i * 700) * (i % 2 ? -1 : 1), 0, Math.PI * 1.5); ctx.stroke()
  }
  ctx.restore()

  // Klettern: ein Schritt je Etage
  if (queue.length) {
    const goal = queue[0]
    if (t - climbT > (queue.length > 4 ? 260 : 520)) {
      shown = goal; queue.shift(); climbT = t
      const y = yOf(goal), info = towerFloor(goal)
      fx.burst(W / 2, y, info.guardian ? '#ff9be6' : '#b9a4ff', info.guardian ? 28 : 16, info.guardian ? 230 : 170)
      fx.ring(W / 2, y, info.guardian ? '#ff9be6' : '#9fe8ff', 60)
      banner.value = `Etage ${goal}`; bannerUntil = t + 1200
      if (!queue.length) shown = props.best
    }
  }
  camPos += ((shown + 0.8) - camPos) * Math.min(1, dt * 4.5)

  // Etagen und Mittelsäule
  const mid = ctx.createLinearGradient(0, 0, 0, H)
  mid.addColorStop(0, 'rgba(170,130,255,0)'); mid.addColorStop(0.5, 'rgba(170,130,255,0.18)'); mid.addColorStop(1, 'rgba(170,130,255,0)')
  ctx.fillStyle = mid; ctx.fillRect(W / 2 - 3, 0, 6, H)
  for (let f = Math.max(1, Math.floor(camPos) - 4); f <= Math.floor(camPos) + 5; f++) drawSlab(ctx, f, t)

  // Marker (dein Wal) auf der erreichten Etage
  const my = shown > 0 ? yOf(shown) - 17 : yOf(1) + 18
  const fail = t < failUntil
  ctx.save(); ctx.translate(W / 2, my + Math.sin(t / 380) * 2)
  ctx.shadowColor = fail ? '#ff5a5a' : '#7fe3ff'; ctx.shadowBlur = 16
  ctx.fillStyle = fail && Math.floor(t / 70) % 2 ? '#ff8a8a' : '#bdf4ff'
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(8, 0); ctx.lineTo(0, 9); ctx.lineTo(-8, 0); ctx.closePath(); ctx.fill()
  ctx.restore()

  // Kampf läuft: Abtaststrahl zur nächsten Etage
  if (props.busy) {
    const ny = yOf(shown + 1)
    const k = (t % 900) / 900
    ctx.save(); ctx.globalCompositeOperation = 'lighter'
    const g = ctx.createLinearGradient(W / 2, my, W / 2, ny)
    g.addColorStop(0, 'rgba(127,227,255,0.55)'); g.addColorStop(1, 'rgba(255,160,230,0.05)')
    ctx.strokeStyle = g; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(W / 2, my); ctx.lineTo(W / 2, ny); ctx.stroke()
    ctx.strokeStyle = `rgba(190,170,255,${0.6 * (1 - k)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(W / 2, ny, 20 + k * 70, 5 + k * 14, 0, 0, Math.PI * 2); ctx.stroke()
    ctx.restore()
  }

  fx.update(dt); fx.draw(ctx, W, H, t)

  // Bannerzeile
  if (t < bannerUntil) {
    const k = 1 - (bannerUntil - t) / 1200
    ctx.save(); ctx.globalAlpha = k < 0.15 ? k / 0.15 : k > 0.75 ? (1 - k) / 0.25 : 1
    ctx.font = '800 20px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(2,4,18,0.85)'; ctx.strokeText(banner.value, W / 2, 24 - k * 6)
    ctx.shadowColor = '#b9a4ff'; ctx.shadowBlur = 14; ctx.fillStyle = '#fff'; ctx.fillText(banner.value, W / 2, 24 - k * 6)
    ctx.restore()
  }
}
onMounted(() => { raf = requestAnimationFrame(frame) })
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <canvas ref="canvas" class="tscene" aria-hidden="true" />
</template>

<style scoped>
.tscene { display: block; width: 100%; height: 150px; border-radius: 14px; border: 1px solid rgba(180,140,255,0.28); margin: 0 0 10px; background: #07061c; box-shadow: inset 0 0 30px rgba(120,80,255,0.15); }
@media (max-height: 520px) and (orientation: landscape) { .tscene { height: 96px; } }
</style>
