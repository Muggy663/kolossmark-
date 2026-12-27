<script setup lang="ts">
// Zeichnet die Feier-Effekte über dem Spiel: Konfetti, Druckwellen, Funken und eine Titelzeile. Läuft nur, solange etwas zu sehen ist.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Fx } from '../minigameFx'
import { celebration } from '../celebrate'

const canvas = ref<HTMLCanvasElement | null>(null)
const title = ref('')
const sub = ref('')
const key = ref(0)
const fx = new Fx()
let raf = 0, last = 0, W = 0, H = 0, quietUntil = 0

function size() {
  const el = canvas.value; if (!el) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  W = window.innerWidth; H = window.innerHeight
  el.width = Math.round(W * dpr); el.height = Math.round(H * dpr)
  el.getContext('2d')!.setTransform(dpr, 0, 0, dpr, 0, 0)
}
function loop() {
  const el = canvas.value; if (!el) return
  const ctx = el.getContext('2d')!
  const t = performance.now(), dt = Math.min(0.05, (t - (last || t)) / 1000); last = t
  ctx.clearRect(0, 0, W, H)
  fx.update(dt); fx.draw(ctx, W, H, t)
  if (fx.parts.length || t < quietUntil) raf = requestAnimationFrame(loop)
  else { raf = 0; last = 0 }
}
function start() { if (!raf) { last = 0; raf = requestAnimationFrame(loop) } }

watch(celebration, (c) => {
  if (!c) return
  size()
  const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (calm) { title.value = c.title ?? ''; sub.value = c.sub ?? ''; key.value = c.id; return }
  const cx = W / 2, cy = H * 0.38
  if (c.kind === 'level') {
    fx.ring(cx, cy, '#ffd76a', 150); setTimeout(() => fx.ring(cx, cy, '#9fe8ff', 190), 180); setTimeout(() => fx.ring(cx, cy, '#ff9be6', 230), 360)
    fx.burst(cx, cy, '#ffd76a', 40, 340); fx.confetti(W, 140); setTimeout(() => fx.confetti(W, 90), 500)
    fx.flash('#ffffff', 300)
  } else if (c.kind === 'win') { fx.burst(cx, cy, '#ffd76a', 30, 280); fx.ring(cx, cy, '#ffd76a', 120); fx.confetti(W, 70) }
  else if (c.kind === 'mission') { fx.confetti(W, 55); fx.burst(cx, H * 0.2, '#7dffb0', 14, 200) }
  else { fx.ring(cx, H * 0.55, '#9fe8ff', 90); fx.burst(cx, H * 0.55, '#9fe8ff', 14, 200) }
  title.value = c.title ?? ''; sub.value = c.sub ?? ''; key.value = c.id
  quietUntil = performance.now() + (c.title ? 2400 : 400)
  start()
})
onMounted(() => { size(); window.addEventListener('resize', size) })
onBeforeUnmount(() => { cancelAnimationFrame(raf); window.removeEventListener('resize', size) })
</script>

<template>
  <div class="celebrate">
    <canvas ref="canvas" aria-hidden="true" />
    <div v-if="title" :key="key" class="ctitle" role="status" aria-live="polite"><b>{{ $t(title) }}</b><small v-if="sub">{{ $t(sub) }}</small></div>
  </div>
</template>

<style scoped>
.celebrate { position: fixed; inset: 0; z-index: 90; pointer-events: none; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.ctitle { position: absolute; left: 0; right: 0; top: 24%; display: grid; justify-items: center; gap: 4px; text-align: center; animation: ctitle 2.4s cubic-bezier(.2,.8,.3,1) both; }
.ctitle b { font: 800 clamp(28px, 7vw, 52px) var(--display); color: #fff; letter-spacing: 0.5px; text-shadow: 0 0 24px #ffd76a, 0 0 60px rgba(255,180,60,0.6), 0 3px 0 rgba(20,10,0,0.7); }
.ctitle small { font: 600 clamp(13px, 3.4vw, 18px) var(--font); color: #ffe9b0; text-shadow: 0 2px 8px rgba(0,0,0,0.8); }
@keyframes ctitle { 0% { transform: scale(0.4); opacity: 0; filter: blur(8px); } 14% { transform: scale(1.12); opacity: 1; filter: none; } 22% { transform: scale(1); } 80% { opacity: 1; } 100% { transform: translateY(-16px); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ctitle { animation-duration: 0.01s; animation-fill-mode: both; } }
</style>
