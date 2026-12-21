<script setup lang="ts">
// Der Leerenturm in 3D: eine Säule aus leuchtenden Etagen im Weltraum. Die Kamera umkreist den Turm und steigt nach Siegen Etage für Etage,
// Funken und Druckwellen bei jedem Sieg, Wächter leuchten rosa und tragen Stacheln, eine Niederlage schüttelt das Bild und flackert rot.
// Reine Darstellung (keine Spiellogik). Läuft ohne WebGL gar nicht erst an, dann bleibt nur der Text darunter.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { towerFloor } from '../shared/tower'
import { createSky, type Sky } from '../skyBackdrop'
import { webglOk } from '../webgl'
import { t as tl } from '../i18n'

const props = defineProps<{
  best: number
  /** Kampf läuft gerade (Anfrage an den Server). */
  busy: boolean
  /** Zählt bei jedem Kampfergebnis hoch, damit die Szene reagiert. */
  resultKey: number
  result: { won: boolean; cleared: number[]; floor: number } | null
}>()

const host = ref<HTMLDivElement | null>(null)
const banner = ref('')
const bannerKey = ref(0)
const failKey = ref(0)
const ok = ref(true)

const GAP = 1.0, RAD = 2.3, SLOTS = 18
let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene, camera: THREE.PerspectiveCamera
let sky: Sky | null = null
let raf = 0, last = 0, ro: ResizeObserver | null = null
let shown = props.best
let camY = props.best + 0.9
let queue: number[] = []
let climbT = 0
let failUntil = 0
let ang = 0.6

type Slot = { grp: THREE.Group; slab: THREE.Mesh; rim: THREE.Mesh; pillar: THREE.Mesh; spikes: THREE.Group; label: THREE.Sprite; floor: number; flash: number }
const slots: Slot[] = []
const labelTex = new Map<number, THREE.CanvasTexture>()
const disposables: { dispose: () => void }[] = []
let marker: THREE.Group, markerMat: THREE.MeshStandardMaterial, beam: THREE.Mesh, motes: THREE.Points
const bursts: { pts: THREE.Points; vel: Float32Array; life: number; ring: THREE.Mesh }[] = []
let glowTex: THREE.CanvasTexture

function mkLabel(n: number) {
  let t = labelTex.get(n)
  if (!t) {
    const c = document.createElement('canvas'); c.width = 96; c.height = 48
    const x = c.getContext('2d')!
    x.font = '800 34px "Space Grotesk", Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
    x.lineWidth = 6; x.strokeStyle = 'rgba(5,4,24,0.9)'; x.strokeText(String(n), 48, 26); x.fillStyle = '#fff'; x.fillText(String(n), 48, 26)
    t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; labelTex.set(n, t); disposables.push(t)
  }
  return t
}
function radial(col: string) {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const x = c.getContext('2d')!; const g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; disposables.push(t); return t
}

function build() {
  const el = host.value!
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  el.appendChild(renderer.domElement)
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x05061a)
  camera = new THREE.PerspectiveCamera(38, 2.6, 0.2, 400)
  scene.add(new THREE.HemisphereLight(0xcfc2ff, 0x241048, 1.15))
  const key = new THREE.DirectionalLight(0xffeaff, 2.2); key.position.set(6, 10, 8); scene.add(key)
  const rim = new THREE.DirectionalLight(0x7a5aff, 1.6); rim.position.set(-8, 2, -6); scene.add(rim)
  sky = createSky(scene, { hue: 268, radius: 60, mobile: window.innerWidth < 760, now: Date.now() })
  glowTex = radial('rgba(255,255,255,1)')

  const slabGeo = new THREE.CylinderGeometry(RAD, RAD, 0.2, 44), rimGeo = new THREE.TorusGeometry(RAD, 0.05, 8, 72)
  const pillarGeo = new THREE.CylinderGeometry(1.0, 1.0, GAP, 28, 1, true), spikeGeo = new THREE.ConeGeometry(0.1, 0.62, 6)
  disposables.push(slabGeo, rimGeo, pillarGeo, spikeGeo)
  for (let i = 0; i < SLOTS; i++) {
    const grp = new THREE.Group()
    const slab = new THREE.Mesh(slabGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.28, metalness: 0.35, transparent: true, opacity: 0.92, clearcoat: 1 }))
    const rimM = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); rimM.rotation.x = Math.PI / 2; rimM.position.y = 0.1
    const pillar = new THREE.Mesh(pillarGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); pillar.position.y = GAP / 2
    const spikes = new THREE.Group()
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; const sp = new THREE.Mesh(spikeGeo, new THREE.MeshStandardMaterial({ color: 0xff7ad0, emissive: 0xd0309a, emissiveIntensity: 0.9, roughness: 0.4 })); sp.position.set(Math.cos(a) * RAD, 0.38, Math.sin(a) * RAD); spikes.add(sp) }
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); label.scale.set(0.9, 0.45, 1); label.position.set(RAD + 0.75, 0.15, 0)
    grp.add(slab, rimM, pillar, spikes, label); scene.add(grp)
    slots.push({ grp, slab, rim: rimM, pillar, spikes, label, floor: -1, flash: -1e9 })
  }
  // Marker: dein Wal als kleiner leuchtender Körper
  marker = new THREE.Group()
  markerMat = new THREE.MeshStandardMaterial({ color: 0xbdf4ff, emissive: 0x3aa8d8, emissiveIntensity: 1.2, roughness: 0.3 })
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 12), markerMat); body.scale.set(1.5, 0.7, 0.7)
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.6, 8), markerMat); tail.rotation.z = Math.PI / 2; tail.position.x = -0.62
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x7fe3ff, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); halo.scale.setScalar(1.8)
  marker.add(body, tail, halo); scene.add(marker)
  beam = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1, 10, 1, true), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false }))
  scene.add(beam)
  // Energiestaub, der um den Turm aufsteigt
  const n = window.innerWidth < 760 ? 70 : 140, pos = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = 1.4 + Math.random() * 2.4; pos.set([Math.cos(a) * r, Math.random() * 14 - 4, Math.sin(a) * r], i * 3) }
  const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); disposables.push(mg)
  motes = new THREE.Points(mg, new THREE.PointsMaterial({ size: 0.12, map: glowTex, color: 0xb9a4ff, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(motes)
  resize()
}
function resize() {
  if (!renderer || !host.value) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  renderer.setSize(w, h, true); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix()
}

function floorStyle(f: number, t: number, s: Slot) {
  const info = towerFloor(f), done = f <= shown, isNext = f === shown + 1
  const pulse = 0.55 + 0.45 * Math.sin(t / (props.busy ? 90 : 260))
  const base = info.guardian ? [0xff5ac8, 0xd02a98] : done ? [0x7a68ff, 0x4a3cff] : isNext ? [0xa090ff, 0x6a58ff] : [0x2a3a7a, 0x101840]
  const m = s.slab.material as THREE.MeshPhysicalMaterial
  m.color.set(base[0]); m.emissive.set(base[1])
  const flash = Math.max(0, 1 - (t - s.flash) / 700)
  m.emissiveIntensity = (done ? 0.9 : isNext ? 0.45 + pulse * 0.9 : 0.3) + flash * 2.2
  const rimM = s.rim.material as THREE.MeshBasicMaterial
  rimM.color.set(info.guardian ? 0xff9be6 : isNext ? 0xcfc4ff : done ? 0x9fe8ff : 0x4a5aa0)
  rimM.opacity = done ? 0.95 : isNext ? 0.5 + pulse * 0.5 : 0.35
  const p = s.pillar.material as THREE.MeshBasicMaterial
  p.color.set(info.guardian ? 0xff5ac8 : 0x7a68ff); p.opacity = (done ? 0.22 : 0.07) + flash * 0.4
  s.spikes.visible = info.guardian
  s.label.material.map = mkLabel(f); s.label.material.opacity = done || isNext ? 1 : 0.55; s.label.material.needsUpdate = true
}

function burst(f: number, guardian: boolean) {
  const y = (f - 1) * GAP + 0.2
  const col = guardian ? 0xff9be6 : 0xb9a4ff, n = guardian ? 90 : 48
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; pos.set([Math.cos(a) * RAD, y, Math.sin(a) * RAD], i * 3); const v = 1.4 + Math.random() * (guardian ? 3.6 : 2.4); vel.set([Math.cos(a) * v, 1 + Math.random() * 2.6, Math.sin(a) * v], i * 3) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: guardian ? 0.2 : 0.15, map: glowTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  const ring = new THREE.Mesh(new THREE.TorusGeometry(RAD, 0.07, 8, 72), new THREE.MeshBasicMaterial({ color: guardian ? 0xff9be6 : 0x9fe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
  ring.rotation.x = Math.PI / 2; ring.position.y = y
  scene.add(pts, ring); bursts.push({ pts, vel, life: 0, ring })
}

watch(() => props.resultKey, () => {
  const r = props.result
  if (!r) return
  if (r.won || r.cleared.length) { queue = [...r.cleared].sort((a, b) => a - b); climbT = performance.now() }
  if (!r.won) { failUntil = performance.now() + 900; failKey.value++ }
})
watch(() => props.best, (b) => { if (!queue.length && performance.now() > failUntil) shown = b })

function frame() {
  raf = requestAnimationFrame(frame)
  if (!renderer || document.hidden) return
  const t = performance.now(), dt = Math.min(0.05, (t - (last || t)) / 1000); last = t
  // Klettern: ein Schritt je Etage
  if (queue.length && t - climbT > (queue.length > 4 ? 280 : 560)) {
    const goal = queue.shift()!; shown = goal; climbT = t
    const s = slots.find((x) => x.floor === goal); if (s) s.flash = t
    burst(goal, towerFloor(goal).guardian)
    banner.value = tl(`Etage ${goal}`); bannerKey.value++
    if (!queue.length) shown = props.best
  }
  camY += ((shown + 0.9) - camY) * Math.min(1, dt * 3.2)
  ang += dt * (props.busy ? 0.55 : 0.16)
  const R = 10.5, sh = t < failUntil ? (Math.random() - 0.5) * 0.35 * ((failUntil - t) / 900) : 0
  camera.position.set(Math.cos(ang) * R + sh, camY + 3.0 + sh, Math.sin(ang) * R)
  camera.lookAt(0, camY + 0.1, 0)

  const base = Math.max(1, Math.floor(camY) - 8)
  slots.forEach((s, i) => {
    const f = base + i
    if (s.floor !== f) { s.floor = f; s.grp.position.y = (f - 1) * GAP }
    floorStyle(f, t, s)
  })
  // Marker steht auf der erreichten Etage und umkreist den Turm
  const ma = t / 1500, my = Math.max(0, shown - 1) * GAP + 0.5 + (shown ? 0 : -GAP * 0.5) + Math.sin(t / 380) * 0.06
  marker.position.set(Math.cos(ma) * (RAD - 0.5), my, Math.sin(ma) * (RAD - 0.5)); marker.rotation.y = -ma + Math.PI / 2
  const failing = t < failUntil
  markerMat.emissive.set(failing && Math.floor(t / 70) % 2 ? 0xff3a3a : 0x3aa8d8)
  // Abtaststrahl zur nächsten Etage
  const bm = beam.material as THREE.MeshBasicMaterial
  bm.opacity = props.busy ? 0.25 + 0.2 * Math.sin(t / 80) : 0
  beam.position.set(0, shown * GAP + 0.1, 0); beam.scale.set(1, GAP * 0.95, 1)
  // Staub steigt auf
  const arr = (motes.geometry.attributes.position as THREE.BufferAttribute)
  for (let i = 0; i < arr.count; i++) { let y = arr.getY(i) + dt * (0.35 + (i % 5) * 0.08); if (y > camY + 8) y = camY - 5; if (y < camY - 6) y = camY - 5 + Math.random() * 12; arr.setY(i, y) }
  arr.needsUpdate = true
  // Funken und Druckwellen
  for (let k = bursts.length - 1; k >= 0; k--) {
    const b = bursts[k]; b.life += dt
    const p = b.pts.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) { b.vel[i * 3 + 1] -= 3.2 * dt; p.setXYZ(i, p.getX(i) + b.vel[i * 3] * dt, p.getY(i) + b.vel[i * 3 + 1] * dt, p.getZ(i) + b.vel[i * 3 + 2] * dt) }
    p.needsUpdate = true
    const a = Math.max(0, 1 - b.life / 1.1)
    ;(b.pts.material as THREE.PointsMaterial).opacity = a
    b.ring.scale.setScalar(1 + b.life * 1.5); (b.ring.material as THREE.MeshBasicMaterial).opacity = a * 0.8
    if (b.life > 1.1) { scene.remove(b.pts, b.ring); b.pts.geometry.dispose(); (b.pts.material as THREE.Material).dispose(); b.ring.geometry.dispose(); (b.ring.material as THREE.Material).dispose(); bursts.splice(k, 1) }
  }
  sky?.update(t, camera, { storm: false, now: Date.now() })
  renderer.render(scene, camera)
}

onMounted(() => {
  if (!webglOk() || !host.value) { ok.value = false; return }
  try { build() } catch { ok.value = false; return }
  ro = new ResizeObserver(resize); ro.observe(host.value)
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf); ro?.disconnect()
  sky?.dispose(); sky = null
  for (const b of bursts) { b.pts.geometry.dispose(); b.ring.geometry.dispose() }
  scene?.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()) })
  for (const d of disposables) d.dispose()
  renderer?.dispose(); renderer?.domElement.remove(); renderer = null
})
</script>

<template>
  <div v-if="ok" ref="host" class="tscene" aria-hidden="true">
    <div v-if="banner" :key="bannerKey" class="tbanner">{{ banner }}</div>
    <div v-if="failKey" :key="'f' + failKey" class="tfail" />
  </div>
</template>

<style scoped>
.tscene { position: relative; height: 190px; border-radius: 14px; overflow: hidden; border: 1px solid rgba(180,140,255,0.28); margin: 0 0 10px; background: #07061c; box-shadow: inset 0 0 30px rgba(120,80,255,0.15); }
.tscene :deep(canvas) { display: block; width: 100%; height: 100%; }
.tbanner { position: absolute; left: 0; right: 0; top: 14px; text-align: center; font: 800 22px var(--display); color: #fff; text-shadow: 0 0 16px #b9a4ff, 0 2px 0 rgba(5,4,24,0.9); animation: tbanner 1.3s cubic-bezier(.2,.8,.3,1) both; pointer-events: none; }
@keyframes tbanner { 0% { transform: translateY(8px) scale(0.6); opacity: 0; } 18% { transform: scale(1.12); opacity: 1; } 28% { transform: scale(1); } 75% { opacity: 1; } 100% { transform: translateY(-10px); opacity: 0; } }
.tfail { position: absolute; inset: 0; background: radial-gradient(circle, rgba(255,60,60,0.0) 30%, rgba(255,40,60,0.55)); animation: tfail 0.9s ease-out both; pointer-events: none; }
@keyframes tfail { 0% { opacity: 1; } 100% { opacity: 0; } }
@media (max-height: 520px) and (orientation: landscape) { .tscene { height: 110px; } }
</style>
