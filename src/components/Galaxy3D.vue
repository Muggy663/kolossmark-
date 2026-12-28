<script setup lang="ts">
// Galaxie in 3D: Spiralgalaxie aus leuchtenden Sternpunkten mit Kern, Nebeln und Staubbändern.
// Ziehen dreht, zwei Finger bzw. Mausrad zoomen. Die Schilder der Systeme liegen als HTML darüber (GalaxyView).
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { galaxyRegion, placeLabels, type GalaxySys, type LabelPos } from '../galaxyLayout'
import { makeGate, dprCap, aaOk } from '../powerSaver'
import { watchLoop } from '../r8loop'
import { createFreezer, type Freezer } from '../p1freeze'
const gate = makeGate()

const props = defineProps<{ systems: GalaxySys[]; vorrhOpen: boolean }>()
const emit = defineEmits<{ pos: [p: LabelPos]; failed: [] }>()
const host = ref<HTMLDivElement | null>(null)

const R = 10, ARMS = 3, TWIST = 5.2
let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene, camera: THREE.PerspectiveCamera, disk: THREE.Group
let starMat: THREE.ShaderMaterial
let raf = 0
let stopLoopWatch: (() => void) | null = null
let freezer: Freezer | null = null
const sysObj = new Map<string, { core: THREE.Sprite; glow: THREE.Sprite; ring?: THREE.Sprite; anchor: THREE.Object3D }>()
let route: THREE.Line | null = null

// Kamera: Neigung, Drehung und Zoom (weich nachgeführt)
let yaw = 0.4, gyaw = 0.4, pitch = 0.95, gpitch = 0.95, zoom = 1, gzoom = 1, fitD = 30

function rnd(seed: number) { let s = seed; return () => { s = (s * 16807) % 2147483647; return s / 2147483647 } }
function gauss(r: () => number) { return Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(2 * Math.PI * r()) }
/** Sternentstehungsgebiete an der Vorderkante der Arme: dort sitzen junge blaue Haufen und rosa Gasnebel. */
function armKnots() {
  const r = rnd(53), out: { x: number; z: number; s: number }[] = []
  for (let arm = 0; arm < ARMS; arm++) for (let k = 0; k < 13; k++) {
    const rr = 0.2 + (k / 13) * 0.75 + (r() - 0.5) * 0.05
    const a = arm * (Math.PI * 2 / ARMS) + rr * TWIST + 0.06 + (r() - 0.5) * 0.12
    out.push({ x: Math.cos(a) * rr * R, z: Math.sin(a) * rr * R, s: 0.6 + r() * 0.8 })
  }
  return out
}
const knots = armKnots()

function softTexture(stops: [number, string][], size = 128) {
  const c = document.createElement('canvas'); c.width = c.height = size
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  for (const [o, col] of stops) gr.addColorStop(o, col)
  g.fillStyle = gr; g.fillRect(0, 0, size, size)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
function ringTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!
  g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2); g.stroke()
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}

/** Sterne der Spiralarme, Kernbeule und Halo als ein Punktwolken-Objekt mit weichen, funkelnden Punkten. */
function makeStars(n: number) {
  const r = rnd(7)
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n)
  const c = new THREE.Color()
  for (let i = 0; i < n; i++) {
    const kind = r()
    let x: number, y: number, z: number
    if (kind < 0.12) {
      // Kernbeule: alte, warme Sterne
      const rr = Math.abs(gauss(r)) * 1.5, th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1)
      x = rr * Math.sin(ph) * Math.cos(th); z = rr * Math.sin(ph) * Math.sin(th); y = rr * Math.cos(ph) * 0.55
      c.setHSL(0.08 + r() * 0.05, 0.75, 0.6 + r() * 0.18)
      size[i] = 0.8 + r() * 1.1
    } else if (kind < 0.24) {
      // junge, helle Haufen in den Sternentstehungsgebieten
      const k = knots[Math.floor(r() * knots.length)]
      x = k.x + gauss(r) * 0.28 * k.s; z = k.z + gauss(r) * 0.28 * k.s; y = gauss(r) * 0.08
      c.setHSL(0.58 + r() * 0.05, 0.75, 0.78 + r() * 0.15)
      size[i] = 0.7 + r() * 1.3
    } else if (kind < 0.86) {
      // Spiralarme
      const arm = i % ARMS, rr = Math.pow(r(), 0.62) * 0.97
      const spread = (0.5 - rr * 0.22) * (0.6 + 0.4 * r())
      const a = arm * (Math.PI * 2 / ARMS) + rr * TWIST + gauss(r) * spread * 0.45
      const d = rr * R + gauss(r) * 0.25
      x = Math.cos(a) * d; z = Math.sin(a) * d; y = gauss(r) * 0.22 * (1 - rr * 0.7)
      const t = r()
      if (t < 0.55) c.setHSL(0.6 + r() * 0.05, 0.7, 0.72 + r() * 0.2)
      else if (t < 0.82) c.setHSL(0.74 + r() * 0.06, 0.65, 0.72 + r() * 0.15)
      else if (t < 0.94) c.setHSL(0.07, 0.8, 0.75)
      else c.setHSL(0.92, 0.85, 0.72)
      size[i] = 0.5 + r() * 1.2 + (t > 0.97 ? 1.6 : 0)
    } else {
      // Scheibe zwischen den Armen: ältere, gelbliche Sterne, zur Mitte hin dichter
      const rr = Math.pow(r(), 0.8) * R * 1.05, a = r() * Math.PI * 2
      x = Math.cos(a) * rr; z = Math.sin(a) * rr; y = gauss(r) * 0.35
      c.setHSL(0.09 + r() * 0.04, 0.45, 0.55 + r() * 0.2)
      size[i] = 0.4 + r() * 0.7
    }
    pos.set([x, y, z], i * 3); col.set([c.r, c.g, c.b], i * 3)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1))
  starMat = new THREE.ShaderMaterial({
    uniforms: { uPix: { value: 1 }, uTime: { value: 0 } },
    vertexShader: `attribute float size; attribute vec3 color; uniform float uPix; uniform float uTime; varying vec3 vC; varying float vT;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
        gl_PointSize = size * uPix * (34.0 / -mv.z); vC = color; vT = 0.72 + 0.28 * sin(uTime * 1.7 + position.x * 9.0 + position.z * 7.0); }`,
    fragmentShader: `varying vec3 vC; varying float vT;
      void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.0, d); a = a * a * vT; gl_FragColor = vec4(vC * (0.6 + a), a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  })
  return new THREE.Points(geo, starMat)
}

/** Leuchtende Gasnebel entlang der Arme und dunkle Staubbänder an der Innenkante. */
function makeNebulae(group: THREE.Group, mobile: boolean) {
  const r = rnd(31)
  const glowTex = softTexture([[0, 'rgba(255,255,255,0.9)'], [0.35, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']])
  const n = mobile ? 70 : 120
  for (let i = 0; i < n; i++) {
    const arm = i % ARMS, rr = 0.12 + r() * 0.85
    const a = arm * (Math.PI * 2 / ARMS) + rr * TWIST + (r() - 0.5) * 0.35
    const hue = r() < 0.6 ? 0.72 + r() * 0.1 : r() < 0.7 ? 0.58 : 0.93
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color().setHSL(hue, 0.8, 0.55), transparent: true, opacity: 0.07 + r() * 0.08, depthWrite: false, blending: THREE.AdditiveBlending }))
    const s = 1.6 + r() * 3.2 * (1 - rr * 0.4)
    sp.scale.set(s, s, 1); sp.position.set(Math.cos(a) * rr * R, (r() - 0.5) * 0.2, Math.sin(a) * rr * R); group.add(sp)
  }
  // Rosa Gasnebel (H-II) über den jungen Sternhaufen
  for (const k of knots) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: new THREE.Color().setHSL(0.93 + r() * 0.04, 0.85, 0.62), transparent: true, opacity: 0.22 + r() * 0.18, depthWrite: false, blending: THREE.AdditiveBlending }))
    const s = 0.5 + k.s * 0.7
    sp.scale.set(s, s, 1); sp.position.set(k.x + (r() - 0.5) * 0.3, 0.06, k.z + (r() - 0.5) * 0.3); sp.renderOrder = 2; group.add(sp)
  }
  group.add(makeDust(mobile))
  // Kernleuchten: warm und weich statt grellweiß
  const coreTex = softTexture([[0, 'rgba(255,238,210,1)'], [0.1, 'rgba(255,208,150,0.75)'], [0.32, 'rgba(225,140,190,0.22)'], [1, 'rgba(0,0,0,0)']], 256)
  for (const [s, o] of [[8, 0.7], [3.2, 0.85]] as const) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: coreTex, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending }))
    sp.scale.set(s, s, 1); sp.renderOrder = 2; group.add(sp)
  }
}

/** Dunkle Staubbänder an der Innenkante der Arme, als flach liegende Scheibe gemalt (kippt mit der Ansicht mit). */
function makeDust(mobile: boolean) {
  const W = mobile ? 512 : 1024, S = R * 2.3, px = W / S
  const cv = document.createElement('canvas'); cv.width = cv.height = W
  const g = cv.getContext('2d')!, r = rnd(71)
  const blob = (x: number, z: number, rad: number, al: number) => {
    const cx = (x / S + 0.5) * W, cy = (z / S + 0.5) * W, rp = rad * px
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, rp)
    gr.addColorStop(0, `rgba(4,2,10,${al})`); gr.addColorStop(1, 'rgba(4,2,10,0)')
    g.fillStyle = gr; g.fillRect(cx - rp, cy - rp, rp * 2, rp * 2)
  }
  for (let arm = 0; arm < ARMS; arm++) {
    for (const [off, strength, width] of [[-0.22, 1, 1], [-0.42, 0.5, 0.7]] as const) {
      let gap = 0
      for (let i = 0; i < 320; i++) {
        const rr = 0.08 + (i / 320) * 0.86
        if (gap > 0) { gap--; continue }
        if (r() < 0.012) { gap = 6 + Math.floor(r() * 14); continue }   // Lücken, damit es nicht wie ein Strich wirkt
        const a = arm * (Math.PI * 2 / ARMS) + rr * TWIST + off + Math.sin(rr * 23 + arm) * 0.03
        const d = rr * R + (r() - 0.5) * 0.25
        blob(Math.cos(a) * d, Math.sin(a) * d, (0.16 + 0.32 * rr) * width * (0.6 + 0.7 * r()), 0.09 * strength * (1.2 - rr * 0.5))
      }
    }
  }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace
  const geo = new THREE.PlaneGeometry(S, S); geo.rotateX(-Math.PI / 2)
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }))
  m.position.y = 0.02; m.renderOrder = 1
  return m
}

/** Ferne Hintergrundsterne auf einer großen Kugel. */
function makeSky() {
  const r = rnd(99), n = 1800
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const th = r() * Math.PI * 2, ph = Math.acos(2 * r() - 1), d = 160
    pos.set([d * Math.sin(ph) * Math.cos(th), d * Math.cos(ph), d * Math.sin(ph) * Math.sin(th)], i * 3)
    const c = new THREE.Color().setHSL(0.6 + r() * 0.15, 0.4, 0.6 + r() * 0.3); col.set([c.r, c.g, c.b], i * 3)
    size[i] = 2 + r() * 5
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1))
  return new THREE.Points(geo, starMat)
}

let glowTexS: THREE.Texture, ringTexS: THREE.Texture
function sysWorld(s: GalaxySys) { return new THREE.Vector3(Math.cos(s.a) * s.r * R, 0.25, Math.sin(s.a) * s.r * R) }
function makeSystems() {
  for (const o of sysObj.values()) { o.anchor.removeFromParent() }
  sysObj.clear()
  for (const s of props.systems) {
    const known = s.state !== 'unknown'
    const anchor = new THREE.Object3D(); anchor.position.copy(sysWorld(s)); disk.add(anchor)
    const col = new THREE.Color().setHSL(s.hue / 360, 1, 0.68)
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexS, color: col, transparent: true, opacity: known ? 0.95 : 0.4, depthWrite: false, blending: THREE.AdditiveBlending }))
    glow.scale.setScalar(known ? 2.2 : 1.2); glow.renderOrder = 3; anchor.add(glow)
    const core = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexS, color: 0xffffff, transparent: true, opacity: known ? 1 : 0.55, depthWrite: false, blending: THREE.AdditiveBlending }))
    core.scale.setScalar(known ? 0.55 : 0.32); core.renderOrder = 3; anchor.add(core)
    let ring: THREE.Sprite | undefined
    if (s.state === 'home' || s.state === 'open') {
      ring = new THREE.Sprite(new THREE.SpriteMaterial({ map: ringTexS, color: s.state === 'home' ? 0xffd76a : 0x7fe3ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }))
      ring.renderOrder = 3; anchor.add(ring)
    }
    sysObj.set(s.id, { core, glow, ring, anchor })
  }
  makeRoute()
}
function makeRoute() {
  if (route) { route.removeFromParent(); route.geometry.dispose() }
  const a = props.systems.find((s) => s.id === 'seraph'), b = props.systems.find((s) => s.id === 'vorrh')
  if (!a || !b) return
  const p0 = sysWorld(a), p1 = sysWorld(b), mid = p0.clone().add(p1).multiplyScalar(0.5); mid.y += 1.4
  const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1)
  const geo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(40))
  route = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: props.vorrhOpen ? 0x7fe3ff : 0x8a98c8, dashSize: 0.3, gapSize: 0.22, transparent: true, opacity: props.vorrhOpen ? 0.85 : 0.4 }))
  route.computeLineDistances(); route.renderOrder = 3; disk.add(route)
}

function camPos(d: number) {
  camera.position.set(Math.sin(yaw) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(yaw) * Math.cos(pitch) * d)
  camera.lookAt(0, 0, 0); camera.updateMatrixWorld()
}
/** Abstand, bei dem die ganze Scheibe in den freien Bereich passt; die Bildmitte wird dorthin verschoben. */
function resize() {
  if (!renderer || !host.value) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  if (!w || !h) return
  renderer.setSize(w, h, false)
  camera.aspect = w / h
  const g = galaxyRegion(w, h)
  camera.setViewOffset(w, h, w / 2 - g.cx, h / 2 - g.cy, w, h)
  camera.updateProjectionMatrix()
  const ring = Array.from({ length: 16 }, (_, i) => new THREE.Vector3(Math.cos(i / 16 * Math.PI * 2) * R * 1.02, 0, Math.sin(i / 16 * Math.PI * 2) * R * 1.02))
  let lo = 5, hi = 200
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2; camPos(mid)
    const ok = ring.every((p) => { const v = p.clone().project(camera); const sx = (v.x + 1) / 2 * w, sy = (1 - v.y) / 2 * h; return sx >= g.x0 + 6 && sx <= g.x1 - 6 && sy >= g.y0 - 30 && sy <= g.y1 + 20 })
    if (ok) hi = mid; else lo = mid
  }
  fitD = hi
  starMat.uniforms.uPix.value = renderer.getPixelRatio() * Math.min(1.4, Math.max(0.7, Math.min(w, h) / 700))
}

function frame(t: number) {
  raf = requestAnimationFrame(frame)
  if (!renderer || !gate(t)) return
  if (!dragging) gyaw += 0.00012
  yaw += (gyaw - yaw) * 0.12; pitch += (gpitch - pitch) * 0.12; zoom += (gzoom - zoom) * 0.12
  camPos(fitD / zoom)
  disk.rotation.y = -t * 0.000015
  starMat.uniforms.uTime.value = t / 1000
  for (const [id, o] of sysObj) {
    const s = props.systems.find((x) => x.id === id)
    if (o.ring) { const k = (t % 2400) / 2400; o.ring.scale.setScalar(0.8 + k * 2.4); o.ring.material.opacity = 0.9 * (1 - k) }
    if (s && s.state !== 'unknown') o.glow.scale.setScalar(2.2 + Math.sin(t / 700 + s.a) * 0.15)
  }
  renderer.render(scene, camera)
  // Schilder an die Bildschirmposition der Systeme heften
  const w = host.value!.clientWidth, h = host.value!.clientHeight
  const p: LabelPos = {}
  const v = new THREE.Vector3()
  for (const [id, o] of sysObj) {
    o.anchor.getWorldPosition(v); v.project(camera)
    if (v.z > 1) continue
    p[id] = { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h }
  }
  emit('pos', placeLabels(p, w, h))
  freezer?.onFrame()
}

// ── Gesten: ziehen dreht und neigt, zwei Finger/Mausrad zoomen ──
const pts = new Map<number, { x: number; y: number }>()
let dragging = false, pinch0 = 0, zoom0 = 1
function down(e: PointerEvent) {
  pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); dragging = true
  if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = gzoom }
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
}
function move(e: PointerEvent) {
  const old = pts.get(e.pointerId)
  if (!old) return
  const cur = { x: e.clientX, y: e.clientY }; pts.set(e.pointerId, cur)
  if (pts.size >= 2) {
    const [a, b] = [...pts.values()]
    const d = Math.hypot(a.x - b.x, a.y - b.y)
    if (pinch0 > 0) gzoom = Math.max(0.7, Math.min(2.6, zoom0 * d / pinch0))
    return
  }
  gyaw -= (cur.x - old.x) * 0.006
  gpitch = Math.max(0.35, Math.min(1.35, gpitch + (cur.y - old.y) * 0.004))
}
function up(e: PointerEvent) {
  pts.delete(e.pointerId)
  if (pts.size < 2) pinch0 = 0
  if (!pts.size) { dragging = false; window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
}
function wheel(e: WheelEvent) { e.preventDefault(); gzoom = Math.max(0.7, Math.min(2.6, gzoom * (e.deltaY > 0 ? 0.9 : 1.1))) }

let ro: ResizeObserver | null = null
onMounted(() => {
  try { renderer = new THREE.WebGLRenderer({ antialias: aaOk(), alpha: true, powerPreference: 'low-power' }) } catch { emit('failed'); return }
  const mobile = window.innerWidth <= 760 || window.innerHeight <= 520
  renderer.setPixelRatio(dprCap(2)); void mobile
  renderer.setClearColor(0x000000, 0)
  host.value!.appendChild(renderer.domElement)
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(38, 1, 0.5, 500)
  glowTexS = softTexture([[0, 'rgba(255,255,255,1)'], [0.2, 'rgba(255,255,255,0.55)'], [1, 'rgba(255,255,255,0)']])
  ringTexS = ringTexture()
  disk = new THREE.Group(); scene.add(disk)
  disk.add(makeStars(mobile ? 14000 : 26000))
  makeNebulae(disk, mobile)
  scene.add(makeSky())
  makeSystems()
  ro = new ResizeObserver(() => resize()); ro.observe(host.value!)
  resize()
  renderer.domElement.addEventListener('pointerdown', down)
  renderer.domElement.addEventListener('wheel', wheel, { passive: false })
  freezer = createFreezer({ host: host.value!, canvas: renderer.domElement, resume: () => { if (!raf) raf = requestAnimationFrame(frame) }, pause: () => { cancelAnimationFrame(raf); raf = 0 } })
  raf = requestAnimationFrame(frame)
  stopLoopWatch = watchLoop(host.value, () => { if (!raf) raf = requestAnimationFrame(frame) }, () => { cancelAnimationFrame(raf); raf = 0 })
})
watch(() => props.systems.map((s) => s.state).join(), () => { if (renderer) { makeSystems(); freezer?.thaw() } })
onBeforeUnmount(() => {
  freezer?.dispose(); freezer = null
  cancelAnimationFrame(raf); stopLoopWatch?.(); ro?.disconnect()
  window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
  scene?.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mt = m.material as THREE.Material | undefined; mt?.dispose?.() })
  renderer?.dispose(); renderer?.domElement.remove(); renderer = null
})
</script>

<template>
  <div ref="host" class="g3d" />
</template>

<style scoped>
.g3d { position: absolute; inset: 0; touch-action: none; }
.g3d :deep(canvas) { width: 100%; height: 100%; display: block; cursor: grab; }
.g3d :deep(canvas):active { cursor: grabbing; }
</style>
