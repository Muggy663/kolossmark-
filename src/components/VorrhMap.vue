<script setup lang="ts">
// Vorrh-12: das System hinter dem Sprungtor. Eigene, schlanke Karte (nur Flotten reisen hierher).
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { webglOk } from '../webgl'
import { makeGate, saver, idleMs } from '../powerSaver'
import { needsRedraw } from '../p1power'
import { logFrame } from '../p1log'
import { perfLevel, lessMotion } from '../prefs'
const gate = makeGate(Infinity, false)
import type { MapFrame } from './Map3D.vue'
const Map3D = defineAsyncComponent(() => import('./Map3D.vue'))
import { colossusPos, planetPos, type Colossus } from '../shared/world'
import { VORRH, VORRH_NAME, GATE_VORRH, GATE_WARPKERN, vorrhFleetPos } from '../shared/vorrh'
import { wildLevel } from '../shared/colonies'
import { wildVisible, wildRingOf, wildEff } from '../shared/wild'
import { BOSSES, VORRH_BOSS_IDS, bossHealth, isBossAlive, type BossId, type BossState } from '../shared/boss'
import type { Fleet } from '../shared/types'
import { fmtDur, fmtClock } from '../format'
import { t as tl } from '../i18n'
import { ArrowLeft, Plus, Minus, X } from 'lucide-vue-next'

const props = defineProps<{
  now: number; myId: string; fleets: Fleet[]; warpkern: number
  tamed?: Record<string, { tamedBy: string; tamedName: string }>
  /** Höchste besiegte Wal-Stufe: höhere Wale bleiben unsichtbar. */
  wildMax?: number
  bosses?: Partial<Record<BossId, BossState>>
}>()
const ring = computed(() => wildRingOf(props.wildMax ?? 0))
const emit = defineEmits<{ close: [] }>()
const canvas = ref<HTMLCanvasElement | null>(null)
const selected = ref<Colossus | null>(null)
defineExpose({ clearSelection: () => { selected.value = null } })

const cam = { x: 0, y: 0, zoom: 1 }
/** 3D wie in Seraph-7: gleiche Einstellung, schräg von oben. */
const map3dOn = ref(localStorage.getItem('km-3dmap') !== '0' && webglOk() && !saver.value)
const map3d = ref<{ render: (f: MapFrame) => void } | null>(null)
watch(saver, (v) => { if (v) map3dOn.value = false })
const TILT = 0.8
const tk = () => (map3dOn.value ? Math.cos(TILT) : 1)
function toggle3d() { map3dOn.value = !map3dOn.value && webglOk(); localStorage.setItem('km-3dmap', map3dOn.value ? '1' : '0') }
let frameBodies: MapFrame['bodies'] = [], framePlanets: MapFrame['planets'] = []
/** Schon gesetzte Wal-Schilder dieses Bilds (Überlappungen werden ausgelassen). */
const labelRects: { x0: number; y0: number; x1: number; y1: number }[] = []
function labelFree(ctx: CanvasRenderingContext2D, txt: string, x: number, y: number, force: boolean) {
  const w = ctx.measureText(txt).width
  const r = { x0: x - w / 2 - 2, y0: y - 12, x1: x + w / 2 + 2, y1: y + 3 }
  if (!force && labelRects.some((q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0)) return false
  labelRects.push(r)
  return true
}
let W = 0, H = 0, dpr = 1, raf = 0, threeOn = false
const stars = Array.from({ length: 220 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, s: Math.random() * 1.3 + 0.2, p: Math.random() * 6 }))
const scale = () => (Math.min(W, H) / 2300) * cam.zoom
const toScreen = (p: { x: number; y: number }) => ({ x: W / 2 + (p.x - cam.x) * scale(), y: H / 2 + (p.y - cam.y) * scale() * tk() })
const myFleets = computed(() => props.fleets.filter((f) => (f as Fleet & { system?: string }).system === 'vorrh' && f.owner === props.myId))

function resize() {
  const el = canvas.value
  if (!el) return
  W = el.clientWidth; H = el.clientHeight
  dpr = Math.min(W < 760 || H < 520 ? 1.5 : 2, window.devicePixelRatio || 1)
  el.width = Math.round(W * dpr); el.height = Math.round(H * dpr)
}

function drawWhale(ctx: CanvasRenderingContext2D, c: Colossus, t: number, sel: boolean, label = true) {
  const p = colossusPos(c, props.now), ahead = colossusPos(c, props.now + 1_800_000)
  const s = toScreen(p), ang = Math.atan2(ahead.y - p.y, ahead.x - p.x)
  // Größe folgt dem Maßstab, damit die Kolosse auf dem Handy nicht das ganze System verdecken
  const L = Math.max(6, Math.min(42, c.size * 2.6 * scale()))
  const tm = props.tamed?.[c.id]
  const col = tm ? (tm.tamedBy === props.myId ? '#ffd76a' : '#7dffb0') : `hsl(${c.hue},85%,62%)`
  if (threeOn) {
    const boss = c.id.startsWith('v-') && !c.id.startsWith('v-wild')
    frameBodies.push({ id: c.id, x: p.x, y: p.y, ang, size: (L / scale()) * 0.42, hue: c.hue, kind: boss ? 'boss' : tm ? (tm.tamedBy === props.myId ? 'me' : 'ally') : 'wild', sel })
  } else {
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(ang)
  ctx.shadowColor = col; ctx.shadowBlur = sel ? 26 : 14
  const g = ctx.createLinearGradient(-L, 0, L, 0)
  g.addColorStop(0, `hsla(${c.hue},60%,25%,0.9)`); g.addColorStop(1, `hsla(${c.hue},80%,45%,0.95)`)
  ctx.fillStyle = g; ctx.strokeStyle = col; ctx.lineWidth = sel ? 2 : 1.2
  ctx.beginPath(); ctx.ellipse(0, 0, L, L * 0.38, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
  // Schwanzflosse schlägt
  const w = Math.sin(t / 500 + c.phase) * L * 0.18
  ctx.beginPath(); ctx.moveTo(-L * 0.9, 0); ctx.lineTo(-L * 1.45, -L * 0.42 + w); ctx.lineTo(-L * 1.25, w * 0.3); ctx.lineTo(-L * 1.45, L * 0.42 + w); ctx.closePath(); ctx.fill(); ctx.stroke()
  ctx.shadowBlur = 0
  // Leuchtpunkte
  ctx.fillStyle = 'rgba(220,255,250,0.8)'
  for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(-L * 0.6 + i * L * 0.25, -L * 0.08, 1.1, 0, Math.PI * 2); ctx.fill() }
  ctx.restore()
  }
  ctx.font = '600 11px Inter, system-ui, sans-serif'; ctx.textAlign = 'center'
  ctx.fillStyle = tm ? col : 'rgba(220,235,255,0.75)'
  if (!label) return
  const wide = scale() > 0.25
  ctx.font = `600 ${wide ? 11 : 9.5}px Inter, system-ui, sans-serif`
  const txt = tm ? (wide ? `🐋 ${tl(c.name)}` + tl(` · Kolonie von ${tm.tamedName}`) : `🐋 ${tl(c.name)}`) : wide ? tl(`${c.name} · Stufe ${wildEff(wildLevel(c), ring.value)}`) : tl(c.name)
  if (labelFree(ctx, txt, s.x, s.y - L - 6, sel || !!tm)) ctx.fillText(txt, s.x, s.y - L - 6)
}

let lastDrawn = 0
let dirtyAt = performance.now()
const markDirty = () => { dirtyAt = performance.now() }
watch(() => [props.fleets, props.tamed, props.bosses, props.wildMax, props.warpkern, selected.value, saver.value, perfLevel.value], markDirty)
function frame() {
  const el = canvas.value
  if (!el) return
  if (!gate(performance.now())) { raf = requestAnimationFrame(frame); return }
  // v0.105 p1: Ruhemodus (20 s ohne Eingabe, nichts geaendert, keine Flotten): 1 Bild pro Sekunde
  const tn = performance.now()
  if (!needsRedraw({ dirty: tn - dirtyAt < 3000, animating: props.fleets.length > 0, idleMs: idleMs(), sinceLastDraw: tn - lastDrawn, lessMotion: lessMotion.value, fullRate: perfLevel.value === 'hoch' })) { raf = requestAnimationFrame(frame); return }
  lastDrawn = tn; logFrame()
  const ctx = el.getContext('2d')!
  const t = performance.now()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  threeOn = !!(map3dOn.value && map3d.value)
  frameBodies = []; framePlanets = []; labelRects.length = 0
  if (threeOn) ctx.clearRect(0, 0, W, H)
  else {
  // Hintergrund: tiefes Türkis-Violett
  const bg = ctx.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.8)
  bg.addColorStop(0, '#0b1a2a'); bg.addColorStop(0.6, '#070a1c'); bg.addColorStop(1, '#03040b')
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H)
  for (const st of stars) {
    ctx.globalAlpha = 0.35 + 0.35 * Math.sin(t / 900 + st.p)
    ctx.fillStyle = '#cfe9ff'; ctx.beginPath(); ctx.arc(W / 2 + st.x * W * 0.6, H / 2 + st.y * H * 0.6, st.s, 0, Math.PI * 2); ctx.fill()
  }
  ctx.globalAlpha = 1
  // Nebel
  ctx.globalCompositeOperation = 'screen'
  for (const [nx, ny, nr, nc] of [[-500, -300, 700, 'rgba(60,200,190,0.10)'], [600, 400, 800, 'rgba(160,90,255,0.10)']] as const) {
    const s = toScreen({ x: nx, y: ny }), r = nr * scale()
    const ng = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r); ng.addColorStop(0, nc); ng.addColorStop(1, 'transparent')
    ctx.fillStyle = ng; ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2)
  }
  ctx.globalCompositeOperation = 'source-over'
  // Doppelsonne: blauweißer Zwerg
  const sun0 = toScreen({ x: 0, y: 0 }), sr = Math.max(14, 46 * scale()), sunX = sun0.x, sunY = sun0.y
  const sg = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sr * 4)
  sg.addColorStop(0, '#ffffff'); sg.addColorStop(0.15, '#bdf4ff'); sg.addColorStop(0.4, 'rgba(90,184,255,0.35)'); sg.addColorStop(1, 'transparent')
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, sr * 4, 0, Math.PI * 2); ctx.fill()
  }
  const sun = toScreen({ x: 0, y: 0 })
  // Gürtel (in 3D liegen sie als Punktringe in der Szene)
  if (!threeOn)
  for (const [bi, b] of VORRH.belts.entries()) {
    const tint = b.resource === 'plasma' ? '255,138,224' : '127,227,255'
    ctx.strokeStyle = `rgba(${tint},0.06)`
    ctx.lineWidth = Math.max(2, (b.outer - b.inner) * scale())
    ctx.beginPath(); ctx.arc(sun.x, sun.y, ((b.inner + b.outer) / 2) * scale(), 0, Math.PI * 2); ctx.stroke()
    // Brocken im Gürtel, die langsam kreisen
    for (let i = 0; i < 140; i++) {
      const a = (i * 2.39996) + t / (90000 + bi * 40000), rr = b.inner + ((i * 37) % 100) / 100 * (b.outer - b.inner)
      const p = toScreen({ x: Math.cos(a) * rr, y: Math.sin(a) * rr })
      ctx.fillStyle = `rgba(${tint},${0.25 + ((i * 13) % 10) / 20})`
      ctx.fillRect(p.x, p.y, 1.4, 1.4)
    }
  }
  // Planeten
  for (const pl of VORRH.planets) {
    ctx.strokeStyle = 'rgba(150,180,255,0.08)'; ctx.lineWidth = 1
    ctx.beginPath(); ctx.ellipse(sun.x, sun.y, pl.orbitRadius * scale(), pl.orbitRadius * scale() * tk(), 0, 0, Math.PI * 2); ctx.stroke()
    const wp = planetPos(pl, props.now), ps = toScreen(wp), r = Math.max(4, pl.size * scale() * 2.2)
    if (threeOn) framePlanets.push({ id: pl.id, x: wp.x, y: wp.y, r: r / scale(), color: pl.color })
    else {
    const pg = ctx.createRadialGradient(ps.x - r * 0.3, ps.y - r * 0.3, 0, ps.x, ps.y, r)
    pg.addColorStop(0, '#fff'); pg.addColorStop(0.3, pl.color); pg.addColorStop(1, 'rgba(0,0,0,0.8)')
    ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(ps.x, ps.y, r, 0, Math.PI * 2); ctx.fill()
    }
    ctx.fillStyle = 'rgba(200,220,255,0.6)'; ctx.font = '600 10px Inter, system-ui'; ctx.textAlign = 'center'; ctx.fillText(tl(pl.name).toUpperCase(), ps.x, ps.y + r + 12)
  }
  // Sprungtor (Austritt)
  const gs = toScreen(GATE_VORRH), gr = Math.max(12, 26 * scale() * 2)
  ctx.save(); ctx.translate(gs.x, gs.y)
  for (let i = 0; i < (threeOn ? 0 : 3); i++) {
    ctx.rotate(t / (2400 + i * 700))
    ctx.strokeStyle = `rgba(120,230,255,${0.7 - i * 0.18})`; ctx.lineWidth = 2 - i * 0.4; ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 12
    ctx.beginPath(); ctx.arc(0, 0, gr * (1 - i * 0.22), 0, Math.PI * 1.6); ctx.stroke()
  }
  ctx.shadowBlur = 0; ctx.restore()
  ctx.fillStyle = '#9fe8ff'; ctx.font = '600 11px Inter, system-ui'; ctx.textAlign = 'center'; ctx.fillText(tl('Sprungtor → Seraph-7'), gs.x, gs.y + gr + 14)
  // Eigene Flotten
  for (const f of myFleets.value) {
    const fp = vorrhFleetPos(f as Parameters<typeof vorrhFleetPos>[0], props.now)
    if (!fp) continue
    const a = toScreen(fp.pos), b = toScreen(fp.to)
    ctx.setLineDash([4, 5]); ctx.strokeStyle = f.status === 'returning' ? 'rgba(125,255,176,0.6)' : 'rgba(255,179,106,0.7)'; ctx.lineWidth = 1.2
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = f.status === 'returning' ? '#7dffb0' : '#ffb36a'; ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 10
    ctx.beginPath(); ctx.arc(a.x, a.y, 4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0
    ctx.font = '600 10.5px Inter, system-ui'; ctx.textAlign = 'center'
    ctx.fillText(fmtDur(Math.max(0, f.nextAt - props.now)) + ' · ' + fmtClock(f.nextAt), a.x, a.y - 9)
  }
  for (const c of shownWhales()) drawWhale(ctx, c, t, selected.value?.id === c.id)
  // Uralte in Vorrh-12
  for (const id of VORRH_BOSS_IDS) {
    const c = BOSSES[id].colossus, st = props.bosses?.[id]
    const alive = !st || isBossAlive(st)
    ctx.globalAlpha = alive ? 1 : 0.35
    drawWhale(ctx, c, t, selected.value?.id === c.id, false)
    ctx.globalAlpha = 1
    const s = toScreen(colossusPos(c, props.now)), L = Math.max(6, Math.min(42, c.size * 2.6 * scale()))
    const bw = Math.max(50, L * 3), hp = st ? bossHealth(st) : 1
    ctx.fillStyle = 'rgba(40,5,5,0.85)'; ctx.fillRect(s.x - bw / 2, s.y + L * 0.8 + 6, bw, 5)
    ctx.fillStyle = alive ? '#ff5a2a' : '#666'; ctx.fillRect(s.x - bw / 2, s.y + L * 0.8 + 6, bw * hp, 5)
    ctx.fillStyle = '#ffb36a'; ctx.font = 'bold 12px Inter, system-ui'; ctx.textAlign = 'center'
    ctx.fillText(alive ? `🔥 ${tl(c.name)}` : `💤 ${tl(c.name)}`, s.x, s.y - (threeOn ? L * 0.7 + 4 : L + 20))
  }
  if (threeOn) map3d.value!.render({ w: W, h: H, camX: cam.x, camY: cam.y, zoom: scale(), tilt: TILT, planets: framePlanets, bodies: frameBodies })
  raf = requestAnimationFrame(frame)
}

/** Wal-Kette: Wale ab zwei Stufen über dem eigenen Fortschritt bleiben unsichtbar. */
const shownList = computed(() => VORRH.colossi.filter((c) => !c.id.startsWith('v-wild') || props.wildMax == null || wildVisible(wildEff(wildLevel(c), ring.value), props.wildMax)))
const shownWhales = () => shownList.value
// Bedienung: ziehen, Mausrad/Knöpfe zum Zoomen, antippen zum Auswählen
let drag: { x: number; y: number; moved: number } | null = null
// Zwei Finger: zoomen und mitziehen. Jeder Finger wird einzeln verfolgt, damit nichts springt.
const pointers = new Map<number, { x: number; y: number }>()
let pinch: { d: number; zoom: number; mx: number; my: number } | null = null
const two = () => { const [a, b] = [...pointers.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2 } }
function down(e: PointerEvent) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
  if (pointers.size === 2) { const t = two(); pinch = { d: t.d, zoom: cam.zoom, mx: t.mx, my: t.my }; drag = null }
  else if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, moved: 0 }
}
function move(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pinch && pointers.size >= 2) {
    const t = two()
    cam.zoom = Math.min(5, Math.max(0.6, pinch.zoom * (t.d / pinch.d)))
    cam.x -= (t.mx - pinch.mx) / scale(); cam.y -= (t.my - pinch.my) / (scale() * tk())
    pinch.mx = t.mx; pinch.my = t.my
    return
  }
  if (!drag) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  drag.moved += Math.abs(dx) + Math.abs(dy); drag.x = e.clientX; drag.y = e.clientY
  cam.x -= dx / scale(); cam.y -= dy / (scale() * tk())
}
function end(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinch = null
  // Ein Finger bleibt liegen: ab hier wieder normal ziehen, ohne Sprung
  if (pointers.size === 1) { const [p] = [...pointers.values()]; drag = { x: p.x, y: p.y, moved: 99 } }
}
function up(e: PointerEvent) {
  const touch = e.pointerType === 'touch'
  const wasClick = !!drag && drag.moved < 8 && pointers.size === 1 && !pinch
  end(e)
  if (pointers.size === 0) drag = null
  if (!wasClick || !canvas.value) return
  const r = canvas.value.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
  let best: Colossus | null = null, bd = touch ? 46 : 34
  for (const c of [...shownWhales(), ...VORRH_BOSS_IDS.map((id) => BOSSES[id].colossus)]) {
    const s = toScreen(colossusPos(c, props.now)), d = Math.hypot(s.x - x, s.y - y)
    if (d < bd) { bd = d; best = c }
  }
  selected.value = best
}
function wheel(e: WheelEvent) { e.preventDefault(); zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15) }
function onKey(e: KeyboardEvent) {
  // Eingaben im Seitenfenster (Schiffszahlen) und Browser-Kürzel (Strg + Minus) nicht abfangen
  const tg = e.target as HTMLElement | null
  if (e.ctrlKey || e.metaKey || e.altKey || (tg && /^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName))) return
  const step = (e.shiftKey ? 180 : 60) / scale()
  if (e.key === 'Escape') { if (selected.value) selected.value = null; else emit('close') }
  else if (e.key === 'ArrowLeft') cam.x -= step
  else if (e.key === 'ArrowRight') cam.x += step
  else if (e.key === 'ArrowUp') cam.y -= step / tk()
  else if (e.key === 'ArrowDown') cam.y += step / tk()
  else if (e.key === '0') cam.zoom = 1
  else if (e.key === 'Home') { cam.x = 0; cam.y = 0; cam.zoom = 1 }
  else if (e.key === 'g' || e.key === 'G') { cam.x = GATE_VORRH.x; cam.y = GATE_VORRH.y }
  else if (e.key === '+' || e.key === '=') zoomBy(1.2)
  else if (e.key === '-') zoomBy(1 / 1.2)
  else return
  e.preventDefault()
}
/** Sprungmenü: Kamera auf Sprungtor, Sonne oder einen Koloss setzen (Wale und Uralte). */
const jumpId = ref('')
const jumpList = computed(() => [...shownList.value, ...VORRH_BOSS_IDS.map((id) => BOSSES[id].colossus)])
function jump() {
  const id = jumpId.value
  jumpId.value = ''
  if (id === '@gate') { cam.x = GATE_VORRH.x; cam.y = GATE_VORRH.y; return }
  if (id === '@sun') { cam.x = 0; cam.y = 0; return }
  const c = jumpList.value.find((x) => x.id === id)
  if (!c) return
  const p = colossusPos(c, props.now)
  cam.x = p.x; cam.y = p.y
  selected.value = c
}
function zoomBy(f: number) { cam.zoom = Math.min(5, Math.max(0.6, cam.zoom * f)) }

onMounted(() => { resize(); window.addEventListener('resize', resize); window.addEventListener('resize', markDirty); window.addEventListener('keydown', onKey); raf = requestAnimationFrame(frame) })
onBeforeUnmount(() => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('resize', markDirty); window.removeEventListener('keydown', onKey) })
const nextArrival = computed(() => myFleets.value.filter((f) => f.status === 'outbound').sort((a, b) => a.arriveAt - b.arriveAt)[0] ?? null)
</script>

<template>
  <div class="vorrh">
    <Map3D v-if="map3dOn" ref="map3d" system="vorrh" @failed="map3dOn = false" />
    <canvas ref="canvas" tabindex="0" role="application" :aria-label="$t('Karte von Vorrh-12. Pfeiltasten verschieben, Plus und Minus zoomen, Null setzt den Zoom zurück.')" @pointerdown="down" @pointermove="move" @pointerup="up" @pointercancel="end" @wheel="wheel" />
    <header class="vbar">
      <button class="back" :aria-label="$t('Zurück nach Seraph-7')" @click="emit('close')"><ArrowLeft :size="16" /> Seraph-7</button>
      <div class="title"><strong>🌀 {{ VORRH_NAME }}</strong><small>{{ $t('Hinter dem Sprungtor · nur Flotten reisen hierher') }}</small></div>
      <label class="vjump"><select v-model="jumpId" :aria-label="$t('Springen zu')" @change="jump">
        <option value="">{{ $t('Springen zu …') }}</option>
        <option value="@gate">{{ $t('Sprungtor') }}</option>
        <option value="@sun">{{ $t('Doppelsonne') }}</option>
        <option v-for="c in jumpList" :key="c.id" :value="c.id">{{ $t(c.name) }}</option>
      </select></label>
    </header>
    <p v-if="warpkern < GATE_WARPKERN" class="lock" role="status">{{ $t(`Für den Sprung brauchst du einen Warpkern der Stufe ${GATE_WARPKERN} (du: ${warpkern}). Spähen und Planen geht schon.`) }}</p>
    <p v-else-if="nextArrival" class="info" role="status">{{ $t(`Deine Flotte erreicht ${nextArrival.targetName} in ${fmtDur(nextArrival.arriveAt - now)} (${fmtClock(nextArrival.arriveAt)})`) }}</p>
    <div class="zoom"><button :title="$t('Näher')" :aria-label="$t('Näher')" @click="zoomBy(1.3)"><Plus :size="16" /></button><button :title="$t('Weiter weg')" :aria-label="$t('Weiter weg')" @click="zoomBy(1 / 1.3)"><Minus :size="16" /></button>
      <button class="mode" :aria-label="map3dOn ? $t('Karte in 2D (spart Akku)') : $t('Karte in 3D')" :title="map3dOn ? $t('Karte in 2D (spart Akku)') : $t('Karte in 3D')" @click="toggle3d">{{ map3dOn ? '2D' : '3D' }}</button></div>
    <aside v-if="selected" class="vpanel" :aria-label="$t(selected.name)">
      <button class="close" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="selected = null"><X :size="16" /></button>
      <h3>{{ $t(selected.name) }}</h3>
      <p class="sub">{{ selected.id.startsWith('v-wild') ? $t(`Wilder Koloss · Stufe ${wildEff(wildLevel(selected), ring)}`) : $t('Uralter') }} · {{ VORRH_NAME }}</p>
      <slot name="target" :target="selected" />
    </aside>
  </div>
</template>

<style scoped>
.vorrh { position: fixed; inset: 0; z-index: 40; background: #03040b; }
canvas { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; cursor: grab; }
.vbar { position: absolute; top: 10px; left: 10px; right: 10px; display: flex; align-items: center; gap: 10px; padding: 8px 12px; border-radius: 16px;
  background: linear-gradient(160deg, rgba(20,40,60,0.7), rgba(8,11,28,0.8)); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
  border: 1px solid rgba(127,227,255,0.3); box-shadow: 0 18px 50px rgba(0,0,0,0.45); }
.back { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; flex-shrink: 0; }
.title { display: grid; } .title strong { font-family: var(--display); font-size: 15px; color: #bdf4ff; } .title small { color: var(--muted); font-size: 11px; }
.lock, .info { position: absolute; top: 70px; left: 50%; transform: translateX(-50%); margin: 0; padding: 6px 12px; border-radius: 12px; font-size: 12px; max-width: calc(100% - 24px); text-align: center;
  background: rgba(8,12,30,0.85); border: 1px solid rgba(255,138,138,0.45); color: #ffc2c2; }
.info { border-color: rgba(255,179,106,0.45); color: #ffd7a8; }
.vjump { margin-left: auto; min-width: 0; } .vjump select { max-width: 190px; font-size: 12px; padding: 5px 8px; border-radius: 10px; background: #0d1430; color: var(--text); border: 1px solid var(--line-strong); }
/* v0.106.2: Auf dem Handy eigene Zeile, sonst ragt die Auswahl rechts aus dem Bild (iOS erzwingt große Schrift in Auswahlfeldern) */
@media (max-width: 760px) { .vbar { flex-wrap: wrap; } .vjump { flex: 1 1 100%; margin-left: 0; } .vjump select { max-width: none; width: 100%; min-height: 40px; font-size: 16px; } }
.zoom { position: absolute; right: 14px; bottom: 18px; display: grid; gap: 6px; }
.zoom .mode { font-weight: 700; font-size: 12px; }
.zoom button { width: 44px; height: 44px; border-radius: 12px; display: grid; place-items: center; padding: 0 !important; }
.vpanel { position: absolute; top: 72px; right: 12px; width: 330px; max-height: calc(100% - 90px); overflow-y: auto; padding: 12px 14px; border-radius: 18px;
  background: linear-gradient(160deg, rgba(20,26,60,0.72), rgba(8,11,28,0.85)); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
  border: 1px solid rgba(127,227,255,0.3); box-shadow: 0 18px 50px rgba(0,0,0,0.45); }
.vpanel h3 { margin: 0; font-family: var(--display); } .sub { margin: 2px 0 0; color: var(--muted); font-size: 12px; }
.close { position: absolute; top: 8px; right: 8px; border: none !important; background: none !important; box-shadow: none !important; padding: 4px !important; }
@media (max-width: 760px) {
  .vpanel { top: auto; bottom: 6px; left: 6px; right: 6px; width: auto; max-height: 52vh; }
  .zoom { bottom: auto; top: 156px; }
  .lock, .info { top: auto; bottom: 10px; }
}
@media (max-height: 520px) { .vpanel { top: 64px; bottom: 6px; max-height: none; width: 46vw; } }
</style>
