<script setup lang="ts">
// Startseite: Sternenwal aus Blender (koloss_mini.glb) schwimmt durch einen Nebel, auf dem Rücken leuchtet die Stadt.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'

const emit = defineEmits<{ failed: [] }>()
const host = ref<HTMLDivElement | null>(null)
let renderer: THREE.WebGLRenderer | null = null
let raf = 0
const disposers: (() => void)[] = []

function glowTex() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!, r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

onMounted(async () => {
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }) } catch { emit('failed'); return }
  const el = host.value!
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'
  el.appendChild(renderer.domElement)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 400)
  const tex = glowTex()
  scene.add(new THREE.AmbientLight(0x6070c0, 1.1))
  const key = new THREE.DirectionalLight(0xffe0b8, 2.2); key.position.set(4, 6, 6); scene.add(key)
  const rimC = new THREE.DirectionalLight(0x7fe3ff, 2.4); rimC.position.set(-6, 2, -5); scene.add(rimC)
  const rimP = new THREE.DirectionalLight(0xff8ae0, 1.6); rimP.position.set(5, -3, -4); scene.add(rimP)

  // Sterne in drei Tiefen
  const starGeo = new THREE.BufferGeometry()
  const N = 1600, p = new Float32Array(N * 3), col = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) {
    const r = 40 + Math.random() * 120, a = Math.random() * Math.PI * 2, y = (Math.random() - 0.5) * 120
    p.set([Math.cos(a) * r, y, Math.sin(a) * r - 40], i * 3)
    const c = new THREE.Color().setHSL(0.55 + Math.random() * 0.35, 0.6, 0.75 + Math.random() * 0.25)
    col.set([c.r, c.g, c.b], i * 3)
  }
  starGeo.setAttribute('position', new THREE.BufferAttribute(p, 3)); starGeo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.5, map: tex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  scene.add(stars)
  // Nebelschwaden
  const neb = new THREE.Group(); scene.add(neb)
  for (const [x, y, z, s, c] of [[-14, 4, -30, 34, 0x6a3aff], [16, -6, -36, 40, 0x2a8aff], [2, 8, -45, 46, 0xff4ab8], [-4, -10, -26, 26, 0x3ad8ff]] as const) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: c, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }))
    sp.position.set(x, y, z); sp.scale.set(s, s * 0.7, 1); neb.add(sp)
  }

  const whale = new THREE.Group(); scene.add(whale)
  const aura = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: 0x8a6aff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }))
  aura.scale.set(14, 6, 1); whale.add(aura)
  let lights: THREE.Points | null = null
  try {
    const loader = new GLTFLoader()
    const draco = new DRACOLoader(); draco.setDecoderPath(import.meta.env.BASE_URL + 'draco/'); draco.setDecoderConfig({ type: 'wasm' })
    loader.setDRACOLoader(draco)
    const g = await loader.loadAsync(import.meta.env.BASE_URL + 'models/kolossmark/koloss_mini.glb')
    if (!renderer) return
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x5a4aa8, roughness: 0.4, metalness: 0.3, emissive: 0x2a1670, emissiveIntensity: 1.0 })
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0xbff4ff })
    const model = g.scene
    model.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) m.material = (m.material as THREE.Material).name === 'KO_Eye' ? eyeMat : skinMat })
    const box = new THREE.Box3().setFromObject(model), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3())
    const k = 7 / Math.max(size.x, size.z)
    model.scale.setScalar(k); model.position.set(-mid.x * k, -mid.y * k, -mid.z * k)
    // Kopf schaut nach rechts (längste Achse auf x)
    if (size.z > size.x) model.rotation.y = Math.PI / 2
    whale.add(model)
    // Stadtlichter: Punkte auf dem Rücken
    const top: number[] = []
    model.updateMatrixWorld(true)
    const v = new THREE.Vector3()
    model.traverse((x) => {
      const m = x as THREE.Mesh
      if (!m.isMesh || m.material === eyeMat) return
      const pos = m.geometry.getAttribute('position')
      for (let i = 0; i < pos.count; i += 3) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld)
        if (v.y > size.y * k * 0.28 && Math.abs(v.x) < 2.6) top.push(v.x, v.y + 0.06, v.z)
      }
    })
    if (top.length) {
      const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(top.slice(0, 900), 3))
      lights = new THREE.Points(lg, new THREE.PointsMaterial({ size: 0.16, map: tex, color: 0xffd78a, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
      whale.add(lights)
    }
    disposers.push(() => { skinMat.dispose(); eyeMat.dispose(); lights?.geometry.dispose() })
  } catch { /* Ohne Modell bleibt der Nebel mit Sternen */ }

  let portrait = false, flat = false
  const resize = () => {
    if (!renderer) return
    const w = el.clientWidth, h = el.clientHeight
    renderer.setSize(w, h, false); camera.aspect = w / Math.max(1, h)
    // Handy hoch: Wal weiter weg, damit er ganz zu sehen ist
    portrait = w < h
    flat = !portrait && h <= 520
    whale.scale.setScalar(portrait ? 0.62 : flat ? 0.75 : 1)
    camera.position.set(0, 1.2, portrait ? 22 : 16); camera.lookAt(0, 0, 0); camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(resize); ro.observe(el); resize()
  disposers.push(() => ro.disconnect())
  const frame = () => {
    raf = requestAnimationFrame(frame)
    if (!renderer || document.hidden) return
    const t = performance.now() / 1000
    // Über dem Text schwimmen: Handy oben im freien Raum, Desktop im oberen Drittel
    whale.position.set(Math.sin(t * 0.18) * 0.6 + (portrait ? 0 : flat ? -3.4 : 0.8), Math.sin(t * 0.5) * 0.25 + (portrait ? 4.6 : flat ? 2.2 : 2.6), 0)
    whale.rotation.set(Math.sin(t * 0.4) * 0.05, -0.45 + Math.sin(t * 0.15) * 0.12, Math.sin(t * 0.5) * 0.04)
    stars.rotation.y = t * 0.006
    neb.rotation.z = Math.sin(t * 0.05) * 0.05
    if (lights) (lights.material as THREE.PointsMaterial).opacity = 0.75 + Math.sin(t * 2.2) * 0.2
    renderer.render(scene, camera)
  }
  frame()
  disposers.push(() => { starGeo.dispose(); tex.dispose() })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf)
  disposers.forEach((d) => d())
  renderer?.dispose(); renderer?.domElement.remove(); renderer = null
})
</script>

<template>
  <div ref="host" class="lh3d" aria-hidden="true" />
</template>

<style scoped>
.lh3d { position: absolute; inset: 0; pointer-events: none; }
</style>
