<script setup lang="ts">
// Der Leerenturm in 3D: eine Säule aus leuchtenden Etagen mitten in Nebelwolken. Die Kamera umkreist den Turm und steigt nach Siegen Etage für Etage.
// Je Kapitel (10 Etagen) wechselt die Farbwelt. Dazu: geschichtete Nebel, vorbeiziehende Echo-Wale, treibende Kristalle, eine Lichtsäule,
// Funken und Druckwellen bei jedem Sieg. Wächter tragen Stacheln, Halo und einen kreisenden Ring, eine Niederlage schüttelt das Bild.
// Reine Darstellung (keine Spiellogik). Läuft ohne WebGL gar nicht erst an, dann bleibt nur der Text darunter.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { towerFloor } from '../shared/tower'
import { towerTheme, towerChapter, chapterIndex } from '../shared/towerStory'
import { createSky, type Sky } from '../skyBackdrop'
import { createFpsGuard, guardContext, releaseRenderer, webglOk } from '../webgl'
import { makeGate, dprCap, aaOk } from '../powerSaver'
import { watchLoop } from '../r8loop'
const gate = makeGate(33)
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
const chapter = ref('')
const failKey = ref(0)
const ok = ref(true)

const GAP = 1.0, RAD = 2.3, SLOTS = 18
const MOBILE = typeof window !== 'undefined' && window.innerWidth < 760
let renderer: THREE.WebGLRenderer | null = null
let unguard: (() => void) | null = null, fpsTick: ((now: number) => void) | null = null, io: IntersectionObserver | null = null, onScreen = true
let scene: THREE.Scene, camera: THREE.PerspectiveCamera
let sky: Sky | null = null
let raf = 0, last = 0, ro: ResizeObserver | null = null
let stopLoopWatch: (() => void) | null = null
let shown = props.best
let camY = props.best + 0.9
let queue: number[] = []
let climbT = 0
let failUntil = 0
let ang = 0.6
let kick = 0, nebPulse = 0

type Slot = { grp: THREE.Group; slab: THREE.Mesh; rim: THREE.Mesh; pillar: THREE.Mesh; spikes: THREE.Group; label: THREE.Sprite; halo: THREE.Sprite; gring: THREE.Mesh; floor: number; flash: number }
const slots: Slot[] = []
const labelTex = new Map<number, THREE.CanvasTexture>()
const disposables: { dispose: () => void }[] = []
let marker: THREE.Group, markerMat: THREE.MeshStandardMaterial, beam: THREE.Mesh, motes: THREE.Points
const bursts: { pts: THREE.Points; vel: Float32Array; life: number; ring: THREE.Mesh }[] = []
let glowTex: THREE.CanvasTexture

// Farbwelt: weicher Übergang zwischen den Kapiteln
const cA = new THREE.Color(), cB = new THREE.Color(), cC = new THREE.Color()
const tA = new THREE.Color(), tB = new THREE.Color(), tC = new THREE.Color()
const tmp = new THREE.Color(), PINK = new THREE.Color(0xff5ac8), PINK_L = new THREE.Color(0xff9be6), WHITE = new THREE.Color(0xffffff)
function themeTarget(floor: number) { const th = towerTheme(floor); tA.set(th.a); tB.set(th.b); tC.set(th.accent) }

// Nebel, Wale, Kristalle, Lichtsäule
type Neb = { sp: THREE.Sprite; r: number; a: number; w: number; y: number; s: number; rot: number; col: 0 | 1 | 2; base: number }
const nebs: Neb[] = []
type Whale = { sp: THREE.Sprite; r: number; a: number; w: number; y: number; s: number; ph: number; px: number; pz: number }
const whales: Whale[] = []
let debris: THREE.InstancedMesh | null = null
type Deb = { a: number; r: number; y: number; w: number; sz: number; sx: number; sy: number; k: number }
const debData: Deb[] = []
let column: THREE.Mesh, beacon: THREE.Sprite
const dummy = new THREE.Object3D(), vRight = new THREE.Vector3()

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; disposables.push(t); return t
}
function mkLabel(n: number) {
  let t = labelTex.get(n)
  if (!t) {
    t = canvasTex(96, 48, (x) => {
      x.font = '800 34px "Space Grotesk", Inter, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'
      x.lineWidth = 6; x.strokeStyle = 'rgba(5,4,24,0.9)'; x.strokeText(String(n), 48, 26); x.fillStyle = '#fff'; x.fillText(String(n), 48, 26)
    })
    labelTex.set(n, t)
  }
  return t
}
function radial(col: string) {
  return canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64) })
}
/** Weiße Nebelwolke aus vielen weichen Flecken (wird per Materialfarbe eingefärbt). */
function nebulaTex(seed: number) {
  return canvasTex(128, 128, (x) => {
    let r = seed * 9301 + 49297
    const rnd = () => { r = (r * 9301 + 49297) % 233280; return r / 233280 }
    x.globalCompositeOperation = 'lighter'
    for (let i = 0; i < 34; i++) {
      const ang0 = rnd() * 6.28, d = rnd() * 34, px = 64 + Math.cos(ang0) * d, py = 64 + Math.sin(ang0) * d * 0.7, rad = 12 + rnd() * 30
      const g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(255,255,255,${0.1 + rnd() * 0.16})`); g.addColorStop(1, 'rgba(255,255,255,0)')
      x.fillStyle = g; x.fillRect(0, 0, 128, 128)
    }
    // feine Schleier
    x.lineCap = 'round'
    for (let i = 0; i < 5; i++) { x.strokeStyle = `rgba(255,255,255,${0.05 + rnd() * 0.05})`; x.lineWidth = 6 + rnd() * 10; x.beginPath(); x.moveTo(14 + rnd() * 30, 30 + rnd() * 70); x.bezierCurveTo(50, rnd() * 128, 80, rnd() * 128, 114 - rnd() * 30, 30 + rnd() * 70); x.stroke() }
    // Rand ausblenden
    x.globalCompositeOperation = 'destination-in'
    const m = x.createRadialGradient(64, 64, 10, 64, 64, 64); m.addColorStop(0, '#fff'); m.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = m; x.fillRect(0, 0, 128, 128)
  })
}
/** Umriss eines Wals, Kopf rechts. */
function whaleTex() {
  return canvasTex(256, 128, (x) => {
    const g = x.createLinearGradient(0, 0, 256, 0); g.addColorStop(0, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(255,255,255,0.9)')
    x.fillStyle = g; x.shadowColor = '#fff'; x.shadowBlur = 8
    x.beginPath(); x.moveTo(236, 70); x.bezierCurveTo(222, 28, 120, 24, 60, 60); x.lineTo(14, 30); x.quadraticCurveTo(30, 64, 14, 100); x.lineTo(60, 72); x.bezierCurveTo(120, 112, 214, 112, 236, 70); x.closePath(); x.fill()
  })
}

function build() {
  const el = host.value!
  renderer = new THREE.WebGLRenderer({ antialias: aaOk(), alpha: false, powerPreference: 'low-power' })
  renderer.setPixelRatio(dprCap(2))
  unguard = guardContext(renderer.domElement, () => { ok.value = false }); fpsTick = createFpsGuard(renderer)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  el.appendChild(renderer.domElement)
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x05061a)
  camera = new THREE.PerspectiveCamera(38, 2.6, 0.2, 400)
  scene.add(new THREE.HemisphereLight(0xcfc2ff, 0x241048, 1.15))
  const key = new THREE.DirectionalLight(0xffeaff, 2.2); key.position.set(6, 10, 8); scene.add(key)
  const rim = new THREE.DirectionalLight(0x7a5aff, 1.6); rim.position.set(-8, 2, -6); scene.add(rim)
  themeTarget(props.best + 1); cA.copy(tA); cB.copy(tB); cC.copy(tC)
  const hsl = { h: 0, s: 0, l: 0 }; cA.getHSL(hsl)
  sky = createSky(scene, { hue: Math.round(hsl.h * 360), radius: 60, mobile: MOBILE, now: Date.now() })
  glowTex = radial('rgba(255,255,255,1)')

  // Nebelwolken in mehreren Tiefen (additiv, weiche Texturen, wandern langsam um den Turm)
  const nTex = [nebulaTex(3), nebulaTex(11), nebulaTex(29)]
  const nN = MOBILE ? 4 : 8
  for (let i = 0; i < nN; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: nTex[i % 3], transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.3, fog: false }))
    const s = 20 + (i % 4) * 7
    nebs.push({ sp, r: 14 + (i % 4) * 4.5, a: (i / nN) * 6.28, w: (i % 2 ? 1 : -1) * (0.012 + (i % 3) * 0.006), y: -5 + (i % 5) * 3.2, s, rot: i * 1.3, col: (i % 3) as 0 | 1 | 2, base: 0.2 + (i % 3) * 0.06 })
    scene.add(sp)
  }
  // Echo-Wale: Silhouetten ziehen in der Ferne um den Turm
  const wt = whaleTex(), wN = MOBILE ? 2 : 4
  for (let i = 0; i < wN; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: wt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.2, fog: false }))
    whales.push({ sp, r: 11 + i * 3.4, a: i * 1.7, w: (i % 2 ? -1 : 1) * (0.05 + i * 0.012), y: -3 + i * 3.3, s: 3.6 + (i % 3) * 1.6, ph: i * 2.1, px: 0, pz: 0 })
    scene.add(sp)
  }
  // Treibende Kristalle
  const dN = MOBILE ? 24 : 48
  const dg = new THREE.OctahedronGeometry(0.2, 0); disposables.push(dg)
  const dm = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }); disposables.push(dm)
  debris = new THREE.InstancedMesh(dg, dm, dN); debris.frustumCulled = false
  for (let i = 0; i < dN; i++) debData.push({ a: Math.random() * 6.28, r: 3.6 + Math.random() * 6, y: -7 + Math.random() * 16, w: (0.04 + Math.random() * 0.12) * (i % 2 ? 1 : -1), sz: 0.3 + Math.random() * 0.8, sx: Math.random() * 6, sy: Math.random() * 6, k: Math.random() })
  scene.add(debris)
  // Lichtsäule durch den Turm und Leuchtfeuer an der Spitze
  const gradTex = canvasTex(4, 64, (x) => { const g = x.createLinearGradient(0, 0, 0, 64); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, 'rgba(255,255,255,1)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 4, 64) })
  column = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 46, 18, 1, true), new THREE.MeshBasicMaterial({ map: gradTex, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
  scene.add(column)
  beacon = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.8 })); beacon.scale.setScalar(7)
  scene.add(beacon)

  const slabGeo = new THREE.CylinderGeometry(RAD, RAD, 0.2, MOBILE ? 32 : 44), rimGeo = new THREE.TorusGeometry(RAD, 0.05, 8, 72), gringGeo = new THREE.TorusGeometry(RAD + 0.55, 0.035, 6, 64)
  const pillarGeo = new THREE.CylinderGeometry(1.0, 1.0, GAP, 28, 1, true), spikeGeo = new THREE.ConeGeometry(0.1, 0.62, 6)
  disposables.push(slabGeo, rimGeo, pillarGeo, spikeGeo, gringGeo)
  for (let i = 0; i < SLOTS; i++) {
    const grp = new THREE.Group()
    const slab = new THREE.Mesh(slabGeo, new THREE.MeshPhysicalMaterial({ roughness: 0.28, metalness: 0.35, transparent: true, opacity: 0.92, clearcoat: 1 }))
    const rimM = new THREE.Mesh(rimGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); rimM.rotation.x = Math.PI / 2; rimM.position.y = 0.1
    const pillar = new THREE.Mesh(pillarGeo, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); pillar.position.y = GAP / 2
    const spikes = new THREE.Group()
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; const sp = new THREE.Mesh(spikeGeo, new THREE.MeshStandardMaterial({ color: 0xff7ad0, emissive: 0xd0309a, emissiveIntensity: 0.9, roughness: 0.4 })); sp.position.set(Math.cos(a) * RAD, 0.38, Math.sin(a) * RAD); spikes.add(sp) }
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); label.scale.set(0.9, 0.45, 1); label.position.set(RAD + 0.75, 0.15, 0)
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff5ac8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5 })); halo.scale.setScalar(8); halo.position.y = 0.3
    const gring = new THREE.Mesh(gringGeo, new THREE.MeshBasicMaterial({ color: 0xff9be6, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })); gring.position.y = 0.5
    grp.add(slab, rimM, pillar, spikes, label, halo, gring); scene.add(grp)
    slots.push({ grp, slab, rim: rimM, pillar, spikes, label, halo, gring, floor: -1, flash: -1e9 })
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
  const n = MOBILE ? 70 : 140, pos = new Float32Array(n * 3)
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
  const m = s.slab.material as THREE.MeshPhysicalMaterial
  const flash = Math.max(0, 1 - (t - s.flash) / 700)
  if (info.guardian) { m.color.copy(PINK); m.emissive.copy(PINK).multiplyScalar(0.8) }
  else if (done) { m.color.copy(cA); m.emissive.copy(cA).multiplyScalar(0.7) }
  else if (isNext) { m.color.copy(cA).lerp(WHITE, 0.3); m.emissive.copy(cA) }
  else { m.color.copy(cB).multiplyScalar(0.3); m.emissive.copy(cB).multiplyScalar(0.12) }
  m.emissiveIntensity = (done ? 0.9 : isNext ? 0.45 + pulse * 0.9 : 0.3) + flash * 2.2
  const rimM = s.rim.material as THREE.MeshBasicMaterial
  if (info.guardian) rimM.color.copy(PINK_L); else if (isNext) rimM.color.copy(cC).lerp(WHITE, 0.4); else if (done) rimM.color.copy(cC); else rimM.color.copy(cB).multiplyScalar(0.6)
  rimM.opacity = done ? 0.95 : isNext ? 0.5 + pulse * 0.5 : 0.35
  const p = s.pillar.material as THREE.MeshBasicMaterial
  if (info.guardian) p.color.copy(PINK); else p.color.copy(cA)
  p.opacity = (done ? 0.22 : 0.07) + flash * 0.4
  s.spikes.visible = info.guardian
  s.halo.visible = s.gring.visible = info.guardian
  if (info.guardian) {
    ;(s.halo.material as THREE.SpriteMaterial).opacity = (done ? 0.28 : isNext ? 0.35 + pulse * 0.35 : 0.2) + flash * 0.5
    s.gring.rotation.set(Math.PI / 2 + Math.sin(t / 900 + f) * 0.25, 0, t / 1400 + f)
    ;(s.gring.material as THREE.MeshBasicMaterial).opacity = done ? 0.7 : 0.45
  }
  s.label.material.map = mkLabel(f); s.label.material.opacity = done || isNext ? 1 : 0.55; s.label.material.needsUpdate = true
}

function burst(f: number, guardian: boolean) {
  const y = (f - 1) * GAP + 0.2
  const col = guardian ? 0xff9be6 : cC.getHex(), n = guardian ? 90 : 48
  const pos = new Float32Array(n * 3), vel = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28; pos.set([Math.cos(a) * RAD, y, Math.sin(a) * RAD], i * 3); const v = 1.4 + Math.random() * (guardian ? 3.6 : 2.4); vel.set([Math.cos(a) * v, 1 + Math.random() * 2.6, Math.sin(a) * v], i * 3) }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: guardian ? 0.2 : 0.15, map: glowTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  const ring = new THREE.Mesh(new THREE.TorusGeometry(RAD, 0.07, 8, 72), new THREE.MeshBasicMaterial({ color: guardian ? 0xff9be6 : cC.getHex(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
  ring.rotation.x = Math.PI / 2; ring.position.y = y
  // Zweiter, höherer Ring teilt die Druckwelle (gleiche Geometrie und Farbe, wird mit dem ersten entsorgt)
  const ring2 = new THREE.Mesh(ring.geometry, ring.material); ring2.scale.setScalar(0.62); ring2.position.z = -1.4; ring.add(ring2)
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
  if (!renderer || !onScreen || !gate(performance.now())) return
  const t = performance.now()
  fpsTick?.(t)
  const dt = Math.min(0.05, (t - (last || t)) / 1000); last = t
  // Klettern: ein Schritt je Etage
  if (queue.length && t - climbT > (queue.length > 4 ? 280 : 560)) {
    const goal = queue.shift()!; shown = goal; climbT = t
    const s = slots.find((x) => x.floor === goal); if (s) s.flash = t
    const g = towerFloor(goal).guardian
    burst(goal, g)
    kick = g ? 1.4 : 0.8; nebPulse = g ? 1.2 : 0.6
    banner.value = tl(`Etage ${goal}`); bannerKey.value++
    if (goal === 1 || chapterIndex(goal) !== chapterIndex(goal - 1)) { const c = towerChapter(goal); chapter.value = tl(`Kapitel ${c.no}`) + ' · ' + tl(c.title) } else chapter.value = ''
    if (!queue.length) shown = props.best
  }
  camY += ((shown + 0.9) - camY) * Math.min(1, dt * 3.2)
  ang += dt * ((props.busy ? 0.55 : 0.16) + kick * 1.1)
  kick = Math.max(0, kick - dt * 1.6); nebPulse = Math.max(0, nebPulse - dt * 0.8)
  // Farbwelt der Etage, auf der du gerade stehst
  themeTarget(Math.max(1, Math.round(camY)))
  const k = Math.min(1, dt * 1.6); cA.lerp(tA, k); cB.lerp(tB, k); cC.lerp(tC, k)
  ;(scene.background as THREE.Color).copy(cB).multiplyScalar(0.06).add(tmp.set(0x03040e))
  camera.fov = 38 + kick * 3.5; camera.updateProjectionMatrix()
  // Auf dem Handy näher heran, damit der Turm nicht winzig wirkt
  const R = MOBILE && camera.aspect > 1.45 ? 8.6 : 10.5, sh = t < failUntil ? (Math.random() - 0.5) * 0.35 * ((failUntil - t) / 900) : 0
  camera.position.set(Math.cos(ang) * R + sh, camY + 3.0 + sh, Math.sin(ang) * R)
  camera.lookAt(0, camY + 0.1, 0)
  camera.updateMatrixWorld()
  vRight.setFromMatrixColumn(camera.matrixWorld, 0)

  const base = Math.max(1, Math.floor(camY) - 8)
  slots.forEach((s, i) => {
    const f = base + i
    if (s.floor !== f) { s.floor = f; s.grp.position.y = (f - 1) * GAP }
    floorStyle(f, t, s)
  })
  // Nebel: wandern langsam, folgen dem Turm mit Parallaxe
  const ty = t / 1000
  for (const n of nebs) {
    n.a += n.w * dt
    n.sp.position.set(Math.cos(n.a) * n.r, camY * 0.92 + n.y + Math.sin(ty * 0.2 + n.rot) * 0.8, Math.sin(n.a) * n.r)
    n.sp.scale.setScalar(n.s * (1 + 0.04 * Math.sin(ty * 0.3 + n.rot)))
    const sm = n.sp.material as THREE.SpriteMaterial
    sm.rotation = n.rot + ty * 0.02 * (n.w > 0 ? 1 : -1)
    sm.color.copy(n.col === 0 ? cA : n.col === 1 ? cB : cC)
    sm.opacity = n.base + nebPulse * 0.18 + (props.busy ? 0.06 : 0)
  }
  // Echo-Wale ziehen vorbei, Kopf zeigt in Bewegungsrichtung auf dem Bildschirm
  for (const w of whales) {
    const ox = w.px, oz = w.pz
    w.a += w.w * dt
    w.px = Math.cos(w.a) * w.r; w.pz = Math.sin(w.a) * w.r
    w.sp.position.set(w.px, camY * 0.95 + w.y + Math.sin(ty * 0.4 + w.ph) * 0.6, w.pz)
    const dir = (w.px - ox) * vRight.x + (w.pz - oz) * vRight.z
    const wsx = w.s * 2 * (dir >= 0 ? 1 : -1)
    w.sp.scale.set(wsx, w.s, 1)
    const sm = w.sp.material as THREE.SpriteMaterial
    sm.color.copy(cC); sm.opacity = 0.1 + 0.08 * (0.5 + 0.5 * Math.sin(ty * 0.5 + w.ph)) + nebPulse * 0.08
  }
  // Kristalle treiben
  if (debris) {
    for (let i = 0; i < debData.length; i++) {
      const d = debData[i]; d.a += d.w * dt
      let y = d.y + camY - 1 + Math.sin(ty * 0.6 + d.sx) * 0.3
      dummy.position.set(Math.cos(d.a) * d.r, y, Math.sin(d.a) * d.r)
      dummy.rotation.set(d.sx + ty * 0.4, d.sy + ty * 0.3, 0)
      dummy.scale.set(d.sz, d.sz * 1.7, d.sz)
      dummy.updateMatrix(); debris.setMatrixAt(i, dummy.matrix)
      tmp.copy(cC).lerp(cA, d.k); debris.setColorAt(i, tmp)
    }
    debris.instanceMatrix.needsUpdate = true
    if (debris.instanceColor) debris.instanceColor.needsUpdate = true
  }
  // Lichtsäule und Leuchtfeuer
  column.position.y = camY
  const cm = column.material as THREE.MeshBasicMaterial; cm.color.copy(cC); cm.opacity = 0.2 + 0.08 * Math.sin(ty * 1.3) + nebPulse * 0.25
  column.scale.set(1 + 0.15 * Math.sin(ty * 0.9) + nebPulse * 0.5, 1, 1 + 0.15 * Math.sin(ty * 0.9) + nebPulse * 0.5)
  beacon.position.set(0, shown * GAP + 0.6, 0)
  const bs = beacon.material as THREE.SpriteMaterial; bs.color.copy(cC); bs.opacity = 0.5 + 0.2 * Math.sin(ty * 2) + nebPulse * 0.3
  // Marker steht auf der erreichten Etage und umkreist den Turm
  const ma = t / 1500, my = Math.max(0, shown - 1) * GAP + 0.5 + (shown ? 0 : -GAP * 0.5) + Math.sin(t / 380) * 0.06
  marker.position.set(Math.cos(ma) * (RAD - 0.5), my, Math.sin(ma) * (RAD - 0.5)); marker.rotation.y = -ma + Math.PI / 2
  const failing = t < failUntil
  markerMat.emissive.set(failing && Math.floor(t / 70) % 2 ? 0xff3a3a : 0x3aa8d8)
  // Abtaststrahl zur nächsten Etage
  const bm = beam.material as THREE.MeshBasicMaterial
  bm.opacity = props.busy ? 0.25 + 0.2 * Math.sin(t / 80) : 0
  beam.position.set(0, shown * GAP + 0.1, 0); beam.scale.set(1, GAP * 0.95, 1)
  ;(motes.material as THREE.PointsMaterial).color.copy(cC)
  // Staub steigt auf
  const arr = (motes.geometry.attributes.position as THREE.BufferAttribute)
  for (let i = 0; i < arr.count; i++) { let y = arr.getY(i) + dt * (0.35 + (i % 5) * 0.08); if (y > camY + 8) y = camY - 5; if (y < camY - 6) y = camY - 5 + Math.random() * 12; arr.setY(i, y) }
  arr.needsUpdate = true
  // Funken und Druckwellen
  for (let k2 = bursts.length - 1; k2 >= 0; k2--) {
    const b = bursts[k2]; b.life += dt
    const p = b.pts.geometry.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) { b.vel[i * 3 + 1] -= 3.2 * dt; p.setXYZ(i, p.getX(i) + b.vel[i * 3] * dt, p.getY(i) + b.vel[i * 3 + 1] * dt, p.getZ(i) + b.vel[i * 3 + 2] * dt) }
    p.needsUpdate = true
    const a = Math.max(0, 1 - b.life / 1.1)
    ;(b.pts.material as THREE.PointsMaterial).opacity = a
    b.ring.scale.setScalar(1 + b.life * 1.5); (b.ring.material as THREE.MeshBasicMaterial).opacity = a * 0.8
    if (b.life > 1.1) { scene.remove(b.pts, b.ring); b.pts.geometry.dispose(); (b.pts.material as THREE.Material).dispose(); b.ring.geometry.dispose(); (b.ring.material as THREE.Material).dispose(); bursts.splice(k2, 1) }
  }
  sky?.update(t, camera, { storm: false, now: Date.now() })
  renderer.render(scene, camera)
}

onMounted(() => {
  if (!webglOk() || !host.value) { ok.value = false; return }
  try { build() } catch { ok.value = false; return }
  ro = new ResizeObserver(resize); ro.observe(host.value)
  if (typeof IntersectionObserver !== 'undefined') { io = new IntersectionObserver((en) => { onScreen = en.some((x) => x.isIntersecting) }); io.observe(host.value) }
  raf = requestAnimationFrame(frame)
  // v0.105 p1: Tab versteckt oder Szene nicht im Bild: Schleife wirklich anhalten statt leer zu drehen
  stopLoopWatch = watchLoop(host.value, () => { if (!raf) { last = 0; raf = requestAnimationFrame(frame) } }, () => { cancelAnimationFrame(raf); raf = 0 })
})
onBeforeUnmount(() => {
  cancelAnimationFrame(raf); stopLoopWatch?.(); ro?.disconnect()
  sky?.dispose(); sky = null
  for (const b of bursts) { b.pts.geometry.dispose(); b.ring.geometry.dispose() }
  scene?.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()) })
  debris?.dispose()
  for (const d of disposables) d.dispose()
  io?.disconnect(); io = null; unguard?.(); unguard = null; fpsTick = null
  const rr = renderer; renderer = null; rr?.domElement.remove(); releaseRenderer(rr)
})
</script>

<template>
  <div v-if="ok" ref="host" class="tscene" role="img" :aria-label="$t(`Leerenturm, höchste Etage ${best}`)">
    <span class="tbest" aria-hidden="true">{{ best > 0 ? $t(`Etage ${best}`) : $t('Am Fuß des Turms') }}</span>
    <div v-if="banner" :key="bannerKey" class="tbanner">{{ banner }}<small v-if="chapter">{{ chapter }}</small></div>
    <div v-if="failKey" :key="'f' + failKey" class="tfail" />
  </div>
</template>

<style scoped>
.tscene { position: relative; height: 210px; border-radius: 14px; overflow: hidden; border: 1px solid rgba(180,140,255,0.28); margin: 0 0 10px; background: #07061c; box-shadow: inset 0 0 30px rgba(120,80,255,0.15); }
.tbest { position: absolute; left: 10px; bottom: 8px; z-index: 2; padding: 3px 10px; border-radius: 999px; font: 600 11.5px var(--font); color: #e6deff; background: rgba(10,8,34,0.6); border: 1px solid rgba(180,140,255,0.4); pointer-events: none; }
.tscene :deep(canvas) { display: block; width: 100%; height: 100%; }
.tbanner { position: absolute; left: 0; right: 0; top: 14px; text-align: center; font: 800 22px var(--display); color: #fff; text-shadow: 0 0 16px #b9a4ff, 0 2px 0 rgba(5,4,24,0.9); animation: tbanner 1.3s cubic-bezier(.2,.8,.3,1) both; pointer-events: none; }
.tbanner small { display: block; margin-top: 2px; font: 600 12px var(--font); letter-spacing: 0.04em; color: #e6deff; }
@keyframes tbanner { 0% { transform: translateY(8px) scale(0.6); opacity: 0; } 18% { transform: scale(1.12); opacity: 1; } 28% { transform: scale(1); } 75% { opacity: 1; } 100% { transform: translateY(-10px); opacity: 0; } }
.tfail { position: absolute; inset: 0; background: radial-gradient(circle, rgba(255,60,60,0.0) 30%, rgba(255,40,60,0.55)); animation: tfail 0.9s ease-out both; pointer-events: none; }
@keyframes tfail { 0% { opacity: 1; } 100% { opacity: 0; } }
@media (max-width: 760px) and (orientation: portrait) { .tscene { height: clamp(250px, 34vh, 340px); } }
@media (max-height: 520px) and (orientation: landscape) { .tscene { height: 120px; } }
</style>
