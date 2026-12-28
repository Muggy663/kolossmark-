<script setup lang="ts">
// Galaxie: Spiralgalaxie mit den bekannten Sternsystemen. Seraph-7 öffnet die Sternenkarte, Vorrh-12 das Sprungtor.
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Lock, MapPin } from 'lucide-vue-next'
import { GATE_WARPKERN } from '../shared/vorrh'
import { t } from '../i18n'
import { galaxyRegion, placeLabels, type GalaxySys, type LabelPos } from '../galaxyLayout'
import { makeGate, saver } from '../powerSaver'
const gate = makeGate()
// 3D-Galaxie wird nachgeladen; ohne WebGL zeichnet die 2D-Fassung unten
const Galaxy3D = defineAsyncComponent(() => import('./Galaxy3D.vue'))
const use3d = ref(!saver.value)

const props = defineProps<{ warpkern: number }>()
const emit = defineEmits<{ system: []; vorrh: [] }>()
const canvas = ref<HTMLCanvasElement | null>(null)

type Sys = GalaxySys
const RANK = { home: 0, open: 1, locked: 2, unknown: 3 } as const
const vorrhOpen = computed(() => props.warpkern >= GATE_WARPKERN)
const systems = computed<Sys[]>(() => [
  { id: 'seraph', name: 'Seraph-7', sub: t('Heimatsystem · du bist hier'), r: 0.34, a: 0.6, hue: 45, state: 'home' },
  { id: 'vorrh', name: 'Vorrh-12', sub: vorrhOpen.value ? t('Über das Sprungtor erreichbar') : t(`Sprungtor ab Warpkern ${GATE_WARPKERN}`), r: 0.52, a: 2.1, hue: 190, state: vorrhOpen.value ? 'open' : 'locked' },
  { id: 'x1', name: 'Kaelum-3', sub: t('Unerforscht'), r: 0.66, a: 3.9, hue: 300, state: 'unknown' },
  { id: 'x2', name: 'Thessar-9', sub: t('Unerforscht'), r: 0.44, a: 4.9, hue: 120, state: 'unknown' },
  { id: 'x3', name: 'Ondra-1', sub: t('Unerforscht'), r: 0.74, a: 0.0, hue: 20, state: 'unknown' },
])
const ranked = computed(() => [...systems.value].sort((a, b) => RANK[a.state] - RANK[b.state]))
const pos = ref<LabelPos>({})
const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
const samePos = (a: LabelPos, b: LabelPos) => { const ka = Object.keys(a); if (ka.length !== Object.keys(b).length) return false; for (const k of ka) { const p = b[k]; if (!p || Math.abs(p.x - a[k].x) > 0.4 || Math.abs(p.y - a[k].y) > 0.4) return false } return true }
const root = ref<HTMLDivElement | null>(null)
// Schildergrößen zwischenspeichern, damit nicht jedes Bild ein Layout erzwingt
const sizes = new Map<string, { w: number; h: number; at: number }>()
// Andere Bedienelemente über der Galaxie (Leiste, Rohstoffe, Ticker, Umschalter, Aufgaben, Basisfenster, Titel): Schilder weichen ihnen aus
const OBSTACLES = 'header, .hudres, .ticker, .viewswitch, .mt, .base, .galaxy .title h2'
let obst: { x0: number; y0: number; x1: number; y1: number }[] = [], obstAt = 0
function obstacles(now: number) {
  if (now - obstAt > 1000) {
    obstAt = now
    obst = [...document.querySelectorAll<HTMLElement>(OBSTACLES)].map((el) => el.getBoundingClientRect()).filter((r) => r.width && r.height)
      .map((r) => ({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom }))
  }
  return obst
}
/** Schilder ohne Überlappung setzen: Heimatsystem zuerst, dann offene, gesperrte und zuletzt unerforschte.
 *  Ist rechts unten vom Stern kein Platz, wird links, oben rechts und oben links probiert, sonst ausgeblendet. */
function setPos(p: LabelPos) {
  const now = performance.now()
  const out: LabelPos = {}
  const taken: { x0: number; y0: number; x1: number; y1: number }[] = [...obstacles(now)]
  for (const sy of ranked.value) {
    const q = p[sy.id]
    if (!q) continue
    let sz = sizes.get(sy.id)
    if (!sz || now - sz.at > 2000) {
      const el = root.value?.querySelector<HTMLElement>(`[data-sys="${sy.id}"]`)
      if (el && el.offsetWidth) { sz = { w: el.offsetWidth, h: el.offsetHeight, at: now }; sizes.set(sy.id, sz) }
    }
    const w = sz?.w ?? 100, h = sz?.h ?? 30
    const m = window.innerWidth <= 760 ? 10 : 14, vw = window.innerWidth
    const spots = [[q.x + m, q.y + m], [q.x - m - w, q.y + m], [q.x + m, q.y - m - h], [q.x - m - w, q.y - m - h]]
    for (const [x, y] of spots) {
      if (x < 2 || x + w > vw - 2) continue
      const r = { x0: x - 4, y0: y - 4, x1: x + w + 4, y1: y + h + 4 }
      if (taken.some((t) => r.x0 < t.x1 && r.x1 > t.x0 && r.y0 < t.y1 && r.y1 > t.y0)) continue
      taken.push(r); out[sy.id] = { x, y }
      break
    }
  }
  if (!samePos(pos.value, out)) pos.value = out
}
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
  if (!cv || !gate(performance.now())) return
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  const w = cv.clientWidth, h = cv.clientHeight
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr) }
  const ctx = cv.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  // Sichtbaren Bereich neben bzw. über dem Basisfenster nutzen
  const tilt = 0.58
  const { x0, x1, y0, y1, cx, cy } = galaxyRegion(w, h)
  const R = Math.min(x1 - x0, (y1 - y0) / tilt) * 0.46
  if (!calm) rot += 0.00025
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
  setPos(placeLabels(p, w, h))
}
/** Kein WebGL: auf die gezeichnete 2D-Galaxie umschalten. */
function fallback2d() { use3d.value = false; cancelAnimationFrame(raf); raf = requestAnimationFrame(frame) }
watch(saver, (v) => { if (v) fallback2d() })
onMounted(() => { if (!use3d.value) fallback2d() })
onBeforeUnmount(() => cancelAnimationFrame(raf))
function choose(s: Sys) {
  if (s.state === 'home') emit('system')
  else if (s.state === 'open') emit('vorrh')
}
</script>

<template>
  <div ref="root" class="galaxy">
    <Galaxy3D v-if="use3d" :systems="systems" :vorrh-open="vorrhOpen" @pos="setPos" @failed="fallback2d" />
    <canvas v-else ref="canvas" />
    <div class="title"><h2>{{ $t('Leerenspirale') }}</h2><p>{{ $t('Die bekannte Galaxie. Ziehen dreht, tippe ein Sternsystem an.') }}</p></div>
    <button v-for="s in systems" v-show="pos[s.id]" :key="s.id" :class="['sys', s.state, { hov: hover === s.id }]" :data-sys="s.id"
      :style="pos[s.id] ? { transform: `translate(${pos[s.id].x}px, ${pos[s.id].y}px)` } : {}" :disabled="s.state === 'unknown' || s.state === 'locked'" :aria-label="s.state === 'unknown' ? $t('Unerforschtes Sternsystem') : s.name + ', ' + s.sub"
      @mouseenter="hover = s.id" @mouseleave="hover = null" @focus="hover = s.id" @blur="hover = null" @click="choose(s)">
      <span class="nm"><MapPin v-if="s.state === 'home'" :size="12" /><Lock v-else-if="s.state === 'locked'" :size="12" />{{ s.state === 'unknown' ? '???' : s.name }}</span>
      <small>{{ s.sub }}</small>
    </button>
  </div>
</template>

<style scoped>
.galaxy { position: absolute; inset: 0; overflow: hidden;
  background: radial-gradient(ellipse at 50% 55%, rgba(70,40,140,0.45), transparent 65%), radial-gradient(ellipse at 20% 15%, rgba(20,70,150,0.3), transparent 60%), #03040b; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; }
.title { position: absolute; z-index: 1; top: 116px; left: 50%; transform: translateX(-50%); text-align: center; pointer-events: none; }
.title h2 { margin: 0; font-size: 20px; letter-spacing: 4px; text-transform: uppercase; background: linear-gradient(90deg, #fff, #c9b6ff, #7fe3ff); -webkit-background-clip: text; background-clip: text; color: transparent; }
.title p { margin: 2px 0 0; font-size: 12px; color: var(--muted); }
.sys { position: absolute; z-index: 1; left: 0; top: 0; display: grid; justify-items: start; gap: 1px; margin: 0; padding: 5px 10px !important; border-radius: 12px !important; text-align: left;
  background: linear-gradient(160deg, rgba(20,26,60,0.7), rgba(8,11,28,0.8)) !important; border: 1px solid var(--line) !important; backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); will-change: transform; }
.sys .nm { display: inline-flex; align-items: center; gap: 4px; font-weight: 700; font-family: var(--display); font-size: 13px; letter-spacing: 0.5px; }
.sys small { font-size: 10.5px; color: var(--muted); white-space: nowrap; }
.sys.home { border-color: rgba(255,215,106,0.7) !important; } .sys.home .nm { color: var(--gold); }
.sys.open { border-color: rgba(127,227,255,0.65) !important; } .sys.open .nm { color: var(--cyan); }
.sys.locked .nm { color: #b8c2e6; }
.sys:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
.sys.unknown { opacity: 0.55; }
.sys { min-height: 40px; }
.sys:disabled { opacity: 0.7; cursor: default; }
.sys.unknown:disabled { opacity: 0.45; }
@media (min-width: 761px) and (min-height: 521px) { .title { left: calc(50% + 170px); } }
@media (max-width: 760px) { .sys { padding: 3px 8px !important; } .sys .nm { font-size: 12px; } .sys small { display: none; } .sys.home small, .sys.locked small, .sys.open small { display: block; font-size: 9.5px; max-width: 150px; white-space: normal; } .title { top: calc(150px + var(--bar2, 0px)); } .title h2 { font-size: 15px; } .title p { display: none; } }
@media (min-width: 761px) and (min-height: 521px) { .title { top: 156px; } }
@media (max-height: 520px) { .title { top: 50px; left: 74vw; } .title p { display: none; } }
</style>
