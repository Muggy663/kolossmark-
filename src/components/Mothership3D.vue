<script setup lang="ts">
// 3D-Animation des Herden-Mutterschiffs: Modell aus Blender (mutterschiff.glb, Ausbauteile S<n>_ ab Stufe n),
// dazu rotierende Energieringe, pulsierender Kern und kreisende Drohnen. Ohne Datei: einfacher Leib als Ersatz.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { guardContext, releaseRenderer } from '../webgl'
import { makeGate, dprCap, aaOk } from '../powerSaver'
import { watchLoop } from '../r8loop'
import { createFreezer, type Freezer } from '../p1freeze'
const gate = makeGate()
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

let modelPromise: Promise<THREE.Object3D | null> | null = null
function loadModel() {
  modelPromise ??= (async () => {
    try {
      const loader = new GLTFLoader()
      const draco = new DRACOLoader(); draco.setDecoderPath(import.meta.env.BASE_URL + 'draco/'); draco.setDecoderConfig({ type: 'wasm' })
      loader.setDRACOLoader(draco)
      const g = await loader.loadAsync(import.meta.env.BASE_URL + 'models/kolossmark/mutterschiff.glb')
      return g.scene
    } catch { return null }
  })()
  return modelPromise
}

const props = defineProps<{ level: number }>()
const emit = defineEmits<{ failed: [] }>()
const host = ref<HTMLDivElement | null>(null)
let renderer: THREE.WebGLRenderer | null = null
let stopLoopWatch: (() => void) | null = null
let freezer: Freezer | null = null
let unguard: (() => void) | null = null, io: IntersectionObserver | null = null, onScreen = true
const sizeV = new THREE.Vector2()
let scene: THREE.Scene, camera: THREE.PerspectiveCamera, ship: THREE.Group, raf = 0
let model: THREE.Object3D | null = null
const anim: ((t: number) => void)[] = []

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.4)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c)
}

function build() {
  if (ship) scene.remove(ship)
  anim.length = 0
  ship = new THREE.Group(); scene.add(ship)
  const lv = Math.max(1, props.level)
  const tex = glowTex()
  // Leib: gestreckte, verjüngte Kugel
  const g = new THREE.SphereGeometry(1, 64, 32)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * 2.6, k = x < 0 ? 1 + (x / 2.6) * 0.5 : 1 - (x / 2.6) ** 4 * 0.3
    pos.setXYZ(i, x, pos.getY(i) * 0.75 * k, pos.getZ(i) * 0.9 * k)
  }
  g.computeVertexNormals()
  const hull = new THREE.MeshStandardMaterial({ color: 0x3a2f6a, roughness: 0.35, metalness: 0.55, emissive: 0x1a0f4a, emissiveIntensity: 0.8 })
  const fallback = new THREE.Group(); ship.add(fallback)
  fallback.add(new THREE.Mesh(g, hull))
  // Panzerrippen
  for (let i = 0; i < 6; i++) {
    const r = new THREE.Mesh(new THREE.TorusGeometry(0.78 - Math.abs(i - 2.5) * 0.08, 0.035, 8, 48), new THREE.MeshStandardMaterial({ color: 0x8a7aff, metalness: 0.8, roughness: 0.25, emissive: 0x4a3aff, emissiveIntensity: 0.4 }))
    r.rotation.y = Math.PI / 2; r.position.x = -1.3 + i * 0.5; r.scale.set(1, 0.85, 1); fallback.add(r)
  }
  // Eigenes Modell: Ausbauteile erscheinen mit der Stufe
  if (model) {
    fallback.visible = false
    const m = model.clone(true)
    m.traverse((o) => { const st = /^S(\d+)_/.exec(o.name); if (st) o.visible = lv >= Number(st[1]) })
    ship.add(m)
  }
  // Rotierende Energieringe (mehr mit jeder Stufe)
  for (let i = 0; i < Math.min(1 + Math.floor(lv / 3), 4); i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5 + i * 0.35, 0.02, 8, 96), new THREE.MeshBasicMaterial({ color: i % 2 ? 0x7fe3ff : 0xff8ae0, transparent: true, opacity: 0.75 }))
    ring.rotation.x = Math.PI / 2 + i * 0.35; ship.add(ring)
    anim.push((t) => { ring.rotation.z = t / (1600 + i * 500) * (i % 2 ? -1 : 1) })
  }
  // Kern mit Licht
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.32, 32, 16), new THREE.MeshBasicMaterial({ color: 0xffe0a0 }))
  core.position.set(model ? 0.25 : 0.4, model ? 0.48 : 0.5, 0); if (model) core.scale.setScalar(0.5); ship.add(core)
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0xffb060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  halo.scale.set(2.2, 2.2, 1); halo.position.copy(core.position); ship.add(halo)
  const light = new THREE.PointLight(0xffb060, 3, 6); light.position.copy(core.position); ship.add(light)
  const cs = core.scale.x
  anim.push((t) => { const b = 1 + Math.sin(t / 300) * 0.12; core.scale.setScalar(cs * b); halo.scale.set(2.2 * b, 2.2 * b, 1); light.intensity = 2.5 + Math.sin(t / 300) * 1 })
  // Triebwerksglühen
  const eng = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x7fe3ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  eng.position.set(model ? -2.75 : -2.8, 0, 0); ship.add(eng)
  anim.push((t) => { const s = 1.2 + Math.sin(t / 90) * 0.15; eng.scale.set(s * 1.6, s, 1) })
  // Positionslichter (rot links, grün rechts) und weißes Leuchtfeuer oben, blinken versetzt
  for (const [x, y, z, c, ph] of [[-1.2, 0.05, 0.85, 0xff4a4a, 0], [-1.2, 0.05, -0.85, 0x4aff8a, 1.6], [1.3, 0.2, 0.7, 0xff4a4a, 3.1], [1.3, 0.2, -0.7, 0x4aff8a, 4.4], [0.2, 0.78, 0, 0xffffff, 2.2]] as [number, number, number, number, number][]) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    s.scale.setScalar(0.28); s.position.set(x, y, z); ship.add(s)
    anim.push((t) => { s.material.opacity = Math.sin(t / 420 + ph) > 0.2 ? 1 : 0.12 })
  }
  // Ab Stufe 6 schimmert ein Schutzgitter um das Schiff
  if (lv >= 6) {
    const sh = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, wireframe: true, transparent: true, opacity: 0.1, depthWrite: false }))
    sh.scale.set(3.1, 1.7, 2.0); ship.add(sh)
    anim.push((t) => { (sh.material as THREE.MeshBasicMaterial).opacity = 0.05 + 0.07 * (0.5 + 0.5 * Math.sin(t / 700)); sh.rotation.y = t / 9000 })
  }
  // Kreisende Drohnen
  const drones = new THREE.Group(); ship.add(drones)
  for (let i = 0; i < 4 + lv * 2; i++) {
    const d = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.16, 6), new THREE.MeshBasicMaterial({ color: i % 3 ? 0x9fe8ff : 0xffd76a }))
    const r = 2.1 + (i % 3) * 0.3, h = (i % 5 - 2) * 0.25, off = (i / (4 + lv * 2)) * Math.PI * 2
    drones.add(d)
    anim.push((t) => { const a = t / 1400 + off; d.position.set(Math.cos(a) * r, h + Math.sin(a * 2) * 0.1, Math.sin(a) * r); d.rotation.set(0, -a, Math.PI / 2) })
  }
  ship.scale.setScalar(0.75 + Math.min(lv, 10) * 0.04)
}

function frame() {
  raf = requestAnimationFrame(frame)
  if (!renderer || !onScreen || !host.value || !gate(performance.now())) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  const sz = renderer.getSize(sizeV)
  if (sz.x !== w || sz.y !== h) { renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h); camera.updateProjectionMatrix() }
  const t = performance.now()
  ship.rotation.y = t / 6000
  ship.position.y = Math.sin(t / 1500) * 0.08
  ship.rotation.z = Math.sin(t / 2200) * 0.05
  for (const f of anim) f(t)
  renderer.render(scene, camera)
  freezer?.onFrame()
}

onMounted(() => {
  try { renderer = new THREE.WebGLRenderer({ antialias: aaOk(), alpha: true, powerPreference: 'low-power' }) } catch { emit('failed'); return }
  renderer.setPixelRatio(dprCap(2))
  unguard = guardContext(renderer.domElement, () => emit('failed'))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'
  host.value!.appendChild(renderer.domElement)
  // Außerhalb des sichtbaren Bereichs (weggescrollt) wird nicht gezeichnet
  if (typeof IntersectionObserver !== 'undefined') { io = new IntersectionObserver((en) => { onScreen = en.some((x) => x.isIntersecting) }); io.observe(host.value!) }
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(35, 2, 0.1, 100); camera.position.set(0, 1.4, 7.5); camera.lookAt(0, 0, 0)
  scene.add(new THREE.AmbientLight(0x6070c0, 0.6))
  const key = new THREE.DirectionalLight(0xffe2b0, 2); key.position.set(3, 4, 5); scene.add(key)
  const rim = new THREE.DirectionalLight(0xff8ae0, 1.4); rim.position.set(-4, 1, -3); scene.add(rim)
  build()
  freezer = createFreezer({ host: host.value!, canvas: renderer.domElement, resume: () => { if (!raf) raf = requestAnimationFrame(frame) }, pause: () => { cancelAnimationFrame(raf); raf = 0 } })
  raf = requestAnimationFrame(frame)
  stopLoopWatch = watchLoop(host.value, () => { if (!raf) raf = requestAnimationFrame(frame) }, () => { cancelAnimationFrame(raf); raf = 0 })
  void loadModel().then((m) => { if (m && renderer) { model = m; build(); freezer?.thaw() } })
})
watch(() => props.level, () => { if (renderer) { build(); freezer?.thaw() } })
onBeforeUnmount(() => {
  freezer?.dispose(); freezer = null
  cancelAnimationFrame(raf); stopLoopWatch?.()
  scene?.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()) })
  io?.disconnect(); io = null; unguard?.(); unguard = null
  const rr = renderer; renderer = null; rr?.domElement.remove(); releaseRenderer(rr)
})
</script>

<template>
  <div ref="host" class="ms3d" />
</template>

<style scoped>
.ms3d { width: 100%; height: 170px; border-radius: 14px; overflow: hidden;
  background: radial-gradient(circle at 50% 45%, rgba(110,70,220,0.35), rgba(4,5,14,0.95) 70%); }
</style>
