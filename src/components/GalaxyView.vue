<script setup lang="ts">
// Galaxie: Spiralgalaxie mit den bekannten Sternsystemen. Seraph-7 öffnet die Sternenkarte, Vorrh-12 das Sprungtor.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Lock, MapPin } from 'lucide-vue-next'
import { GATE_WARPKERN } from '../shared/vorrh'

const props = defineProps<{ warpkern: number }>()
const emit = defineEmits<{ system: []; vorrh: [] }>()
const canvas = ref<HTMLCanvasElement | null>(null)

interface Sys { id: string; name: string; sub: string; r: number; a: number; hue: number; state: 'home' | 'open' | 'locked' | 'unknown' }
const vorrhOpen = computed(() => props.warpkern >= GATE_WARPKERN)
const systems = computed<Sys[]>(() => [
  { id: 'seraph', name: 'Seraph-7', sub: 'Heimatsystem · du bist hier', r: 0.34, a: 0.6, hue: 45, state: 'home' },
  { id: 'vorrh', name: 'Vorrh-12', sub: vorrhOpen.value ? 'Über das Sprungtor erreichbar' : `Sprungtor ab Warpkern ${GATE_WARPKERN}`, r: 0.52, a: 2.1, hue: 190, state: vorrhOpen.value ? 'open' : 'locked' },
  { id: 'x1', name: 'Kaelum-3', sub: 'Unerforscht', r: 0.66, a: 3.9, hue: 300, state: 'unknown' },
  { id: 'x2', name: 'Thessar-9', sub: 'Unerforscht', r: 0.44, a: 4.9, hue: 120, state: 'unknown' },
  { id: 'x3', name: 'Ondra-1', sub: 'Unerforscht', r: 0.74, a: 0.0, hue: 20, state: 'unknown' },
])
const pos = ref<Record<string, { x: number; y: number }>>({})
const hover = ref<string | null>(null)

// Sterne der Spiralarme einmal erzeugen (deterministisch)
const STARS: { r: number; a: number; s: number; c: number }[] = []
{
  let seed = 7
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  for (let i = 0; i < 2600; i++) {
    const arm = i % 3, r = Math.pow(rnd(), 0.6) * 0.95
    const a = arm * (Math.PI * 2 / 3) + r * 5.2 + (rnd() - 0.5) * (0.55 - r * 0.25)
    STARS.push({ r: r + (rnd() - 0.5) * 0.03, a, s: rnd() * 1.4 + 0.3, c: rnd() })
  }
}
let raf = 0, rot = 0
function frame() {
  raf = requestAnimationFrame(frame)
  const cv = canvas.value
  if (!cv || document.hidden) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const w = cv.clientWidth, h = cv.clientHeight
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr) }
  const ctx = cv.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  // Sichtbaren Bereich neben bzw. über dem Basisfenster nutzen
  const tilt = 0.58
  let x0 = 0, x1 = w, y0 = 110, y1 = h - 70
  if (w <= 760) { const bs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--base-space')) || 0; y0 = 180; y1 = h - bs - 60 }
  else if (h <= 520) { x0 = w * 0.48; y0 = 46; y1 = h - 10 }
  else x0 = 340
  if (y1 - y0 < 140) y1 = y0 + 140
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = Math.min(x1 - x0, (y1 - y0) / tilt) * 0.46
  rot += 0.00025
  // Kern
  const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.45)
  core.addColorStop(0, 'rgba(255,236,200,0.95)'); core.addColorStop(0.15, 'rgba(255,190,140,0.55)'); core.addColorStop(0.5, 'rgba(150,90,220,0.18)'); core.addColorStop(1, 'transparent')
  ctx.fillStyle = core; ctx.beginPath(); ctx.ellipse(cx, cy, R * 0.45, R * 0.45 * tilt, 0, 0, Math.PI * 2); ctx.fill()
  // Spiralarme
  ctx.globalCompositeOperation = 'lighter'
  for (const st of STARS) {
    const a = st.a + rot
    const x = cx + Math.cos(a) * st.r * R, y = cy + Math.sin(a) * st.r * R * tilt
    const col = st.c < 0.55 ? '170,200,255' : st.c < 0.8 ? '210,170,255' : '255,210,170'
    ctx.fillStyle = `rgba(${col},${0.35 + (1 - st.r) * 0.45})`
    ctx.fillRect(x, y, st.s, st.s)
  }
  ctx.globalCompositeOperation = 'source-over'
  // Sprungtor-Route
  const p: Record<string, { x: number; y: number }> = {}
  for (const s of systems.value) { const a = s.a + rot; p[s.id] = { x: cx + Math.cos(a) * s.r * R, y: cy + Math.sin(a) * s.r * R * tilt } }
  ctx.setLineDash([5, 6]); ctx.lineWidth = 1.4
  ctx.strokeStyle = vorrhOpen.value ? 'rgba(127,227,255,0.7)' : 'rgba(150,170,220,0.35)'
  ctx.beginPath(); ctx.moveTo(p.seraph.x, p.seraph.y); ctx.lineTo(p.vorrh.x, p.vorrh.y); ctx.stroke(); ctx.setLineDash([])
  // Systeme
  const t = performance.now()
  for (const s of systems.value) {
    const { x, y } = p[s.id]
    const known = s.state !== 'unknown'
    const g = ctx.createRadialGradient(x, y, 0, x, y, known ? 26 : 14)
    g.addColorStop(0, `hsla(${s.hue},100%,75%,${known ? 0.9 : 0.35})`); g.addColorStop(1, 'transparent')
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, known ? 26 : 14, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = known ? '#fff' : 'rgba(220,225,255,0.6)'; ctx.beginPath(); ctx.arc(x, y, known ? 3.2 : 2, 0, Math.PI * 2); ctx.fill()
    if (s.state === 'home') {
      const k = (t % 2400) / 2400
      ctx.strokeStyle = `rgba(255,215,106,${1 - k})`; ctx.lineWidth = 1.5
      ctx.beginPath(); ctx.arc(x, y, 10 + k * 22, 0, Math.PI * 2); ctx.stroke()
    }
  }
  // Schilder nicht über den Rand laufen lassen
  for (const id in p) p[id] = { x: Math.max(4, Math.min(w - (id === 'seraph' ? 170 : w <= 760 ? 92 : 150), p[id].x)), y: p[id].y }
  // Schilder, die ins Basisfenster ragen würden, ausblenden
  const limit = w <= 760 ? y1 + 20 : h - 60
  for (const id in p) if (p[id].y + 40 > limit) delete p[id]
  pos.value = p
}
onMounted(() => { raf = requestAnimationFrame(frame) })
onBeforeUnmount(() => cancelAnimationFrame(raf))
function choose(s: Sys) {
  if (s.state === 'home') emit('system')
  else if (s.state === 'open') emit('vorrh')
}
</script>

<template>
  <div class="galaxy">
    <canvas ref="canvas" />
    <div class="title"><h2>Leerenspirale</h2><p>Die bekannte Galaxie. Tippe ein Sternsystem an.</p></div>
    <button v-for="s in systems" v-show="pos[s.id]" :key="s.id" :class="['sys', s.state, { hov: hover === s.id }]" :data-sys="s.id"
      :style="pos[s.id] ? { transform: `translate(${pos[s.id].x}px, ${pos[s.id].y}px)` } : {}" :disabled="s.state === 'unknown' || s.state === 'locked'"
      @mouseenter="hover = s.id" @mouseleave="hover = null" @click="choose(s)">
      <span class="nm"><MapPin v-if="s.state === 'home'" :size="12" /><Lock v-else-if="s.state === 'locked'" :size="12" />{{ s.state === 'unknown' ? '???' : s.name }}</span>
      <small>{{ s.sub }}</small>
    </button>
  </div>
</template>

<style scoped>
.galaxy { position: absolute; inset: 0; overflow: hidden;
  background: radial-gradient(ellipse at 50% 55%, rgba(70,40,140,0.45), transparent 65%), radial-gradient(ellipse at 20% 15%, rgba(20,70,150,0.3), transparent 60%), #03040b; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.title { position: absolute; top: 116px; left: 50%; transform: translateX(-50%); text-align: center; pointer-events: none; }
.title h2 { margin: 0; font-size: 20px; letter-spacing: 4px; text-transform: uppercase; background: linear-gradient(90deg, #fff, #c9b6ff, #7fe3ff); -webkit-background-clip: text; background-clip: text; color: transparent; }
.title p { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
.sys { position: absolute; left: 0; top: 0; display: grid; justify-items: start; gap: 1px; margin: 14px 0 0 14px; padding: 5px 10px !important; border-radius: 12px !important; text-align: left;
  background: linear-gradient(160deg, rgba(20,26,60,0.7), rgba(8,11,28,0.8)) !important; border: 1px solid var(--line) !important; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); will-change: transform; }
.sys .nm { display: inline-flex; align-items: center; gap: 4px; font-weight: 700; font-family: var(--display); font-size: 13px; letter-spacing: 0.5px; }
.sys small { font-size: 10.5px; color: var(--muted); white-space: nowrap; }
.sys.home { border-color: rgba(255,215,106,0.7) !important; } .sys.home .nm { color: var(--gold); }
.sys.open { border-color: rgba(127,227,255,0.65) !important; } .sys.open .nm { color: var(--cyan); }
.sys.locked .nm { color: #b8c2e6; }
.sys.unknown { opacity: 0.55; }
.sys:disabled { opacity: 0.7; cursor: default; }
.sys.unknown:disabled { opacity: 0.45; }
@media (min-width: 761px) and (min-height: 521px) { .title { left: calc(50% + 170px); } }
@media (max-width: 760px) { .sys { margin: 10px 0 0 10px; padding: 3px 8px !important; } .sys .nm { font-size: 12px; } .sys small { display: none; } .sys.home small { display: block; font-size: 9.5px; } .title { top: 150px; } .title h2 { font-size: 15px; } .title p { display: none; } }
@media (min-width: 761px) and (min-height: 521px) { .title { top: 156px; } }
@media (max-height: 520px) { .title { top: 50px; left: 74vw; } .title p { display: none; } }
</style>
