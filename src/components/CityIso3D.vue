<script setup lang="ts">
// Stadtansicht im Stil klassischer Aufbau-Strategiespiele: feste Schrägsicht von oben auf den Rücken des Kolosses.
// Gebäude stehen auf Bauplätzen entlang leuchtender Wege, Besatzung und Fahrzeuge sind unterwegs,
// noch gesperrte Plätze liegen unter Nebel und Geröll. Ziehen verschiebt, Mausrad/zwei Finger zoomen.
// Modelle: Kenney Space Kit (CC0), siehe public/models/kenney/License.txt.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { BUILDING_UNLOCK, buildTime, buildingCap, cost, missingRequirement, RESOURCE_KEYS, type BuildingKey, type PlayerState } from '../shared/economy'
import type { CityTag, Landmark } from '../view'
import { ACCENT, glow, std } from '../city3d/models'
import { createSky, type Sky } from '../skyBackdrop'
import { nightFactor, extraLightsAllowed } from '../p2night'
import { winterLitPlots } from '../shared/winter'
import { winterShown } from '../winterView'
import { auth } from '../firebase'
import { createFpsGuard, guardContext, releaseRenderer } from '../webgl'
import { makeGate, dprCap, aaOk, shadowsOk } from '../powerSaver'
import { watchLoop } from '../r8loop'
const gate = makeGate()
import { cityStyle, glowMat, hashSeed, makeDeco, makeSpores, setNight, disposeIndividual, type CityStyle } from '../city3d/individual'

const props = defineProps<{ live: PlayerState; hue: number; now: number; storm?: boolean; winterLights?: number; seed?: string }>()
const emit = defineEmits<{ quick: [b: BuildingKey, x: number, y: number]; pick: [b: BuildingKey]; landmark: [id: Landmark]; tags: [tags: CityTag[]]; failed: [] }>()
const host = ref<HTMLDivElement | null>(null)

// ── Rücken des Kolosses: Superellipsoid mit flachem Plateau ──
// Walform statt Oval: vorne ein stumpfer, etwas höherer Kopf (PXF), hinten läuft der Körper spitzer (PXB) und schmaler zum Schwanz.
const A = 15.5, B = 8.6, HT = 2.4, HB = 3.4, PXF = 3.2, PXB = 2.3, PZ = 3.2, PY = 4
const pxAt = (x: number) => x >= 0 ? PXF : PXB
/** Breite je Länge: zum Schwanz hin bis auf 70 %. */
const widthAt = (x: number) => 1 - 0.3 * Math.max(0, -x / A) ** 3.2
/** Höhe je Länge: Kopf höher, Schwanzansatz flacher. */
const heightAt = (x: number) => 1 + 0.16 * Math.max(-1, Math.min(1, x / A))
const topY = (x: number, z: number) => HT * heightAt(x) * Math.pow(Math.max(0, 1 - Math.abs(x / A) ** pxAt(x) - Math.abs(z / (B * widthAt(x))) ** PZ), 1 / PY)

// ── Bauplätze ──
interface Plot { x: number; z: number; size: number; b?: BuildingKey; lm?: Landmark; rot?: number }
/** Sanfte S-Kurve entlang des Rückens: Bauplätze und Straßen folgen ihr, damit die Stadt gewachsen wirkt statt wie ein Raster. */
const BEND = 1.3, BEND_K = Math.PI * 0.95 / A
const bend = (x: number) => BEND * Math.sin(x * BEND_K)
const bendAng = (x: number) => Math.atan(BEND * BEND_K * Math.cos(x * BEND_K))
const RAW_PLOTS: Plot[] = [
  { b: 'nervenzentrum', x: 0, z: 0, size: 4 },
  { b: 'kristallsieb', x: -3.8, z: 0, size: 2.8 }, { b: 'plasmazapfer', x: 3.8, z: 0, size: 2.8 },
  { b: 'erzbohrer', x: -7.2, z: 0, size: 2.8 }, { b: 'genlabor', x: 7.2, z: 0, size: 2.8 },
  { b: 'lager', x: -10.6, z: 0, size: 2.8 }, { b: 'heilnest', x: 10.6, z: 0, size: 2.8 },
  { b: 'sonar', x: 0, z: -3.9, size: 2.8 }, { b: 'deflektor', x: -3.6, z: -3.9, size: 2.8 }, { b: 'holokammer', x: 3.6, z: -3.9, size: 2.8 },
  { b: 'subraum', x: -7.1, z: -3.7, size: 2.8 }, { b: 'traktor', x: 7.1, z: -3.7, size: 2.8 },
  { b: 'warpkern', x: -10.3, z: -3.2, size: 2.8 }, { b: 'replikator', x: 10.3, z: -3.2, size: 2.8 },
  { b: 'werft', x: -5.4, z: 3.9, size: 3 }, { b: 'hangar', x: -1.8, z: 3.9, size: 2.8 }, { b: 'tresor', x: -8.9, z: 3.7, size: 2.8 },
  { lm: 'basar', x: 1.9, z: 3.9, size: 2.8 }, { lm: 'dock', x: 5.6, z: 3.8, size: 3 },
  { lm: 'turm', x: -13.4, z: 0, size: 2.6 },
]
const PLOTS: Plot[] = RAW_PLOTS.map((p) => ({ ...p, z: p.z + bend(p.x) }))
// Wege: zwei geschwungene Längsstraßen und Querwege zwischen den Reihen, als Linienzüge (Punkte etwa alle 0,5)
interface Road { pts: [number, number][]; cum: number[]; len: number }
function road(raw: [number, number][]): Road {
  const pts: [number, number][] = [raw[0]]
  for (let i = 1; i < raw.length; i++) {
    const [x0, z0] = raw[i - 1], [x1, z1] = raw[i], n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.5))
    for (let k = 1; k <= n; k++) pts.push([x0 + (x1 - x0) * k / n, z0 + (z1 - z0) * k / n])
  }
  const cum = [0]
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
  return { pts, cum, len: cum[cum.length - 1] }
}
const along = (x0: number, x1: number, z: number) => road(Array.from({ length: Math.ceil((x1 - x0) / 0.5) + 1 }, (_, i) => { const x = Math.min(x1, x0 + i * 0.5); return [x, z + bend(x)] as [number, number] }))
const cross = (x: number) => road([[x, -1.95 + bend(x)], [x, 1.95 + bend(x)]])
const ROADS: Road[] = [along(-12.6, 9.6, 1.95), along(-12.6, 12.2, -1.95), cross(-1.9), cross(1.9), cross(-5.5), cross(5.5), cross(-8.9), cross(8.9)]
/** Punkt und Richtung auf einem Weg (f = 0..1). */
function roadAt(r: Road, f: number) {
  const d = Math.max(0, Math.min(1, f)) * r.len
  let i = 1; while (i < r.cum.length - 1 && r.cum[i] < d) i++
  const [x0, z0] = r.pts[i - 1], [x1, z1] = r.pts[i], seg = r.cum[i] - r.cum[i - 1] || 1, k = (d - r.cum[i - 1]) / seg
  return { x: x0 + (x1 - x0) * k, z: z0 + (z1 - z0) * k, ang: Math.atan2(z1 - z0, x1 - x0) }
}

// ── Modelle ──
const FILES = ['hangar_largeA', 'hangar_largeB', 'hangar_roundA', 'hangar_roundGlass', 'hangar_smallA', 'structure_detailed', 'structure', 'structure_closed',
  'satelliteDish_large', 'satelliteDish_detailed', 'machine_generatorLarge', 'machine_generator', 'machine_barrelLarge', 'machine_wireless', 'machine_wirelessCable',
  'rocket_baseA', 'rocket_fuelA', 'rocket_topA', 'turret_double', 'rock_crystalsLargeA', 'rock_crystals', 'rock_largeA', 'rock_largeB', 'rocks_smallA', 'barrels',
  'platform_large', 'gate_complex', 'craft_cargoA', 'craft_speederA', 'craft_miner', 'craft_racer', 'astronautA', 'astronautB', 'rover', 'crater', 'chimney_detailed',
  'supports_high', 'pipe_straight', 'meteor_detailed'] as const
type ModelName = (typeof FILES)[number]
const lib = new Map<ModelName, THREE.Group>()
/** Eigene Modelle aus Blender (assets-src/kolossmark-modelle.blend). */
const own = new Map<string, THREE.Group>()
/** Ausbauteile im Kolossherz-Modell: Präfix S<n>_ erscheint ab Stufe n. */
function stageVisible(root: THREE.Object3D, lv: number) {
  root.traverse((o) => {
    const m = /^S(\d+)_/.exec(o.name)
    if (m) o.visible = lv >= +m[1]
    if (o.name === 'KH_CrystalSmall') o.visible = lv < 25
  })
}
const tintCache = new Map<string, THREE.Material>()
/** Orangefarbene Akzente der Modelle in der Gebäudefarbe, Gestein passend zum Koloss. */
function tinted(mat: THREE.Material, accent: number) {
  const key = `${mat.uuid}:${accent}`
  let m = tintCache.get(key)
  if (!m) {
    const c = (mat as THREE.MeshStandardMaterial).clone()
    if (mat.name === 'metalRed' || mat.name === 'crystal') { c.color.setHex(accent); c.emissive.setHex(accent); c.emissiveIntensity = mat.name === 'crystal' ? 0.6 : 0.18 }
    else if (mat.name === '_defaultMat') { c.color.setHex(0xbfeaff); c.emissive.setHex(0x6ad0ff); c.emissiveIntensity = 0.5; c.transparent = true; c.opacity = 0.6 }
    else if (mat.name.startsWith('rock')) c.color.offsetHSL((props.hue / 360) - 0.04, -0.2, -0.12)
    tintCache.set(key, c); m = c
  }
  return m
}
function model(name: ModelName, accent = 0xffa033, size?: number) {
  const src = lib.get(name)
  const g = new THREE.Group()
  if (!src) return g
  const o = src.clone(true)
  o.traverse((x) => {
    const m = x as THREE.Mesh
    if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.material = Array.isArray(m.material) ? m.material.map((y) => tinted(y, accent)) : tinted(m.material, accent) }
  })
  g.add(o)
  if (size) { const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3()); g.scale.setScalar(size / Math.max(s.x, s.z, 0.01)) }
  return g
}
const at = (o: THREE.Object3D, x: number, y: number, z: number, ry = 0) => { o.position.set(x, y, z); o.rotation.y = ry; return o }

/** Individuelle Stadt: Startwert aus der Spieler-ID, gleiche ID = gleiche Stadt. */
let style: CityStyle = cityStyle('x')
const isMobile = () => window.innerWidth <= 760 || window.innerHeight <= 520
let roadMat: THREE.MeshStandardMaterial | null = null
const decoGroups: THREE.Group[] = []
let spores: { points: THREE.Points; update: (t: number) => void } | null = null
/** 0 = Tag, 1 = Nacht (aus der Spielzeit, gleicher Verlauf wie das Umgebungslicht). */
// v0.105 p2: jetzt aus der echten Ortszeit des Spielers (20-6 Uhr Nacht, Daemmerung davor und danach)
const nightAt = () => nightFactor()
const glassMats = new Set<THREE.MeshStandardMaterial>()
const warmLights: THREE.PointLight[] = []
const DAY_BG = new THREE.Color(0x05061a), NIGHT_BG = new THREE.Color(0x01020a)
const SUN_DAY = new THREE.Color(0xfff0d8), SUN_NIGHT = new THREE.Color(0x8fa6ff)
const WIN_WARM = new THREE.Color(0xffc878)
let lightsOn = false
let renderer: THREE.WebGLRenderer | null = null
let unguard: (() => void) | null = null, fpsTick: ((now: number) => void) | null = null, lastDraw = 0
let lastTap = { t: 0, x: 0, y: 0 }
let scene: THREE.Scene, camera: THREE.PerspectiveCamera, world: THREE.Group, plotsGroup: THREE.Group | null = null
let sun: THREE.DirectionalLight
let raf = 0, ready = false
let stopLoopWatch: (() => void) | null = null
const anim: ((t: number) => void)[] = []
let plotAnims: ((t: number) => void)[] = []
const pickables: { obj: THREE.Object3D; b?: BuildingKey; lm?: Landmark }[] = []
const anchors: { obj: THREE.Object3D; b?: BuildingKey; lm?: Landmark }[] = []
const fogSprites: THREE.Sprite[] = []

// ── Kamera: Schrägsicht, verschiebbar, zoombar und drehbar ──
const YAW = -0.62, PITCH = 0.92
let tx = 0, tz = 0, gx = 0, gz = 0, dist = 30, gdist = 30, maxD = 60, yaw = YAW, gyaw = YAW
// Einflug aus dem All und Feier bei Stufenaufstieg
let flyT = 0
let flyFrom = { dist: 0, yaw: 0 }, flyTo = { dist: 0, yaw: 0 }
const lastLv = new Map<string, number>()
const fxAnims: ((t: number) => boolean)[] = []
let sparkTex: THREE.Texture | null = null
const MIN_D = 7
let baseSpace = -1
function camAt(x: number, z: number, d: number, yw = yaw) {
  const y0 = topY(x, z)
  camera.position.set(x + Math.sin(yw) * Math.cos(PITCH) * d, y0 + Math.sin(PITCH) * d, z + Math.cos(yw) * Math.cos(PITCH) * d)
  camera.lookAt(x, y0, z)
  camera.updateMatrixWorld()
}
/** Kleinster Abstand, bei dem der Bereich (x0..x1, z0..z1) ganz zu sehen ist. */
function fitDist(x0: number, x1: number, z0: number, z1: number, hTop = 3) {
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2
  const pts: THREE.Vector3[] = []
  for (const x of [x0, x1]) for (const z of [z0, z1]) for (const y of [0, hTop]) pts.push(new THREE.Vector3(x, topY(cx, cz) + y, z))
  let lo = 3, hi = 200
  for (let i = 0; i < 26; i++) {
    const mid = (lo + hi) / 2
    camAt(cx, cz, mid, YAW)
    const inside = pts.every((p) => { const v = p.clone().project(camera); return Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1 && v.z < 1 })
    if (inside) hi = mid; else lo = mid
  }
  return hi
}

// ── Koloss ──
function skinTextures(hue: number) {
  const W = 1024, H = 512
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  const grd = g.createLinearGradient(0, 0, 0, H)
  grd.addColorStop(0, `hsl(${hue},34%,40%)`); grd.addColorStop(0.35, `hsl(${hue},38%,32%)`); grd.addColorStop(0.55, `hsl(${hue},40%,22%)`); grd.addColorStop(1, `hsl(${(hue + 20) % 360},28%,12%)`)
  g.fillStyle = grd; g.fillRect(0, 0, W, H)
  // Hautplatten
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * W, y = Math.random() * H * 0.6, r = 6 + Math.random() * 18
    g.fillStyle = `hsla(${hue + (Math.random() * 20 - 10)},40%,${30 + Math.random() * 18}%,0.25)`
    g.beginPath(); g.ellipse(x, y, r * 1.6, r, 0, 0, Math.PI * 2); g.fill()
  }
  // Dunkle Rippen längs des Körpers, wie bei einem Furchenwal
  for (let k = 0; k < 14; k++) {
    const y0 = H * (0.06 + k * 0.05), amp = 5 + (k % 3) * 3, ph = k * 1.3
    g.strokeStyle = `hsla(${hue},45%,12%,0.38)`; g.lineWidth = 3; g.beginPath()
    for (let x = 0; x <= W; x += 8) { const y = y0 + Math.sin(x / 70 + ph) * amp; if (x) g.lineTo(x, y); else g.moveTo(x, y) }
    g.stroke()
  }
  // Helle Flecken wie Seepocken und Narben
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * W, y = Math.random() * H * 0.55, r = 1.5 + Math.random() * 3.5
    g.fillStyle = `hsla(${hue + 20},28%,${58 + Math.random() * 16}%,0.32)`; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill()
  }
  const e = document.createElement('canvas'); e.width = W; e.height = H
  const eg = e.getContext('2d')!
  eg.fillStyle = '#000'; eg.fillRect(0, 0, W, H)
  const col = `hsl(${(hue + 40) % 360},100%,70%)`
  // Leuchtende Adern, die sich über den Rücken winden
  for (let k = 0; k < 7; k++) {
    const y0 = H * (0.1 + k * 0.08), amp = 10 + k * 2, ph = k * 2.1
    eg.strokeStyle = col; eg.globalAlpha = 0.55; eg.lineWidth = 2.2; eg.shadowColor = col; eg.shadowBlur = 10; eg.beginPath()
    for (let x = 0; x <= W; x += 6) { const y = y0 + Math.sin(x / 55 + ph) * amp + Math.sin(x / 17 + k) * 2; if (x) eg.lineTo(x, y); else eg.moveTo(x, y) }
    eg.stroke()
  }
  eg.globalAlpha = 1; eg.shadowBlur = 0
  for (let i = 0; i < 260; i++) {
    const x = (i * 97) % W, y = i % 4 === 0 ? H * 0.5 + Math.sin(i) * 6 : (i * 53) % (H * 0.9)
    const r = i % 4 === 0 ? 3 : 1.4
    const rg = eg.createRadialGradient(x, y, 0, x, y, r * 3); rg.addColorStop(0, col); rg.addColorStop(1, 'transparent')
    eg.fillStyle = rg; eg.beginPath(); eg.arc(x, y, r * 3, 0, Math.PI * 2); eg.fill()
  }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace
  const em = new THREE.CanvasTexture(e); em.colorSpace = THREE.SRGBColorSpace
  return { map, em }
}
function radialTexture(inner: string, outer = 'rgba(0,0,0,0)') {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, inner); r.addColorStop(1, outer)
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
let skinMat: THREE.MeshPhysicalMaterial
/** Einfache Ersatzteile (Schwanz, Fluke, Flossen, Augen), bis das Blender-Modell geladen ist. */
let fallbackParts: THREE.Group
const eyeColor = () => new THREE.Color().setHSL(((props.hue + 40) % 360) / 360, 1, 0.72).getHex()
function makeBody() {
  const geo = new THREE.SphereGeometry(1, 96, 48)
  const p = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getY(i), w = p.getZ(i)
    let x = A * Math.sign(u) * Math.abs(u) ** (2 / pxAt(u))
    // Oberseite folgt genau topY, damit Bauplätze nicht schweben; der Bauch ist vorne tiefer (Kehle)
    const y = v >= 0 ? HT * heightAt(x) * Math.abs(v) ** (2 / PY) : -HB * (1 + 0.12 * Math.max(0, x / A)) * Math.abs(v) ** (2 / 2.4)
    const z = B * widthAt(x) * Math.sign(w) * Math.abs(w) ** (2 / PZ)
    if (x > 0) x *= 1 + 0.04 * Math.max(0, v)
    p.setXYZ(i, x, y, z)
  }
  geo.computeVertexNormals()
  const { map, em } = skinTextures(props.hue)
  skinMat = new THREE.MeshPhysicalMaterial({ map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 0.45, roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.4 })
  const body = new THREE.Mesh(geo, skinMat); body.receiveShadow = true
  world.add(body)
  fallbackParts = new THREE.Group(); world.add(fallbackParts)
  // Schwanz und Fluke
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 3.2, 7, 24), skinMat); tail.rotation.z = Math.PI / 2; tail.scale.set(1, 1, 1.9); tail.position.set(-A - 2.6, -0.6, 0); tail.receiveShadow = true; fallbackParts.add(tail)
  const fl = new THREE.Shape()
  fl.moveTo(0, 0); fl.quadraticCurveTo(-1.5, 3.2, -4.8, 5.4); fl.quadraticCurveTo(-3.2, 2.2, -3.6, 0); fl.quadraticCurveTo(-3.2, -2.2, -4.8, -5.4); fl.quadraticCurveTo(-1.5, -3.2, 0, 0)
  const fluke = new THREE.Mesh(new THREE.ExtrudeGeometry(fl, { depth: 0.35, bevelEnabled: true, bevelSize: 0.15, bevelThickness: 0.1, bevelSegments: 3 }), skinMat)
  fluke.rotation.x = Math.PI / 2; fluke.castShadow = true
  const flPivot = new THREE.Group(); flPivot.position.set(-A - 5.8, -0.5, 0); flPivot.add(fluke); fallbackParts.add(flPivot)
  anim.push((t) => { flPivot.rotation.z = Math.sin(t / 1100) * 0.12 })
  // Brustflossen
  for (const s of [1, -1]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(1.6, 6, 4), skinMat); f.scale.set(1, 1, 0.22)
    const pv = new THREE.Group(); pv.position.set(5, -1.4, s * (B - 0.8)); f.position.y = -2.6; pv.add(f); pv.rotation.set(s * 1.25, 0, 0.5); fallbackParts.add(pv)
    anim.push((t) => { pv.rotation.x = s * (1.25 + Math.sin(t / 1300) * 0.12) })
  }
  // Augen
  const eyeCol = eyeColor()
  for (const s of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.55, 20, 14), glow(eyeCol)); eye.scale.z = 0.5; eye.position.set(A * 0.86, 0.3, s * 4.2); fallbackParts.add(eye)
  }
  // Leuchtband entlang der Flanke
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6), glow(eyeCol, 0.85), 120)
  const m = new THREE.Matrix4()
  for (let i = 0; i < 120; i++) {
    const th = (i / 120) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th)
    const x = A * 0.97 * Math.sign(c) * Math.abs(c) ** (2 / pxAt(c)), z = B * 0.97 * widthAt(x) * Math.sign(s) * Math.abs(s) ** (2 / PZ)
    m.setPosition(x, -0.35, z); dots.setMatrixAt(i, m)
  }
  world.add(dots)
  anim.push((t) => { (dots.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.35 * Math.sin(t / 800) })
}

/** Koloss aus Blender: Kopf mit Augen, Schwanz mit Fluke, Brustflossen und Flankendetails um den Rücken. */
function addOwnKoloss() {
  const src = own.get('koloss')
  if (!src) return
  const o = src.clone(true)
  const eyeCol = eyeColor()
  const plate = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(props.hue / 360, 0.25, 0.14), metalness: 0.35, roughness: 0.42 })
  const shine = glow(eyeCol)
  const crystal = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(((props.hue + 180) % 360) / 360, 0.7, 0.7), emissive: new THREE.Color().setHSL(((props.hue + 180) % 360) / 360, 0.9, 0.55), emissiveIntensity: 0.7, roughness: 0.15, transparent: true, opacity: 0.85 })
  const pick = (m: THREE.Material) => m.name === 'KO_Skin' ? skinMat : m.name === 'KO_Plate' ? plate : m.name === 'KO_Glow' || m.name === 'KO_Eye' ? shine : m.name === 'KO_Crystal' ? crystal : m
  o.traverse((x) => {
    const m = x as THREE.Mesh
    if (!m.isMesh) return
    // glTF-UVs stehen auf dem Kopf zur Canvas-Haut (flipY): umdrehen, damit Kopf und Schwanz wie der Rücken getönt sind
    const uv = m.geometry.getAttribute('uv') as THREE.BufferAttribute | undefined
    if (uv && !m.geometry.userData.uvFlipped) { for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i)); uv.needsUpdate = true; m.geometry.userData.uvFlipped = true }
    m.material = Array.isArray(m.material) ? m.material.map(pick) : pick(m.material)
    m.castShadow = m.material !== shine; m.receiveShadow = true
  })
  world.add(o)
  fallbackParts.visible = false
  const fluke = o.getObjectByName('KO_Fluke')
  if (fluke) anim.push((t) => { fluke.rotation.z = Math.sin(t / 1100) * 0.12 })
  for (const [n, s] of [['KO_FinL', 1], ['KO_FinR', -1]] as const) {
    const fin = o.getObjectByName(n)
    if (fin) anim.push((t) => { fin.rotation.x = s * Math.sin(t / 1300) * 0.12 })
  }
  anim.push((t) => { shine.opacity = 1; shine.color.setHex(eyeCol).multiplyScalar(0.85 + 0.15 * Math.sin(t / 800)) })
}

/** Leuchtende Wege als Bänder, die der Rückenwölbung folgen. */
function makeRoads() {
  const mat = new THREE.MeshStandardMaterial({ color: 0x0a2230, emissive: 0x0f6f7c, emissiveIntensity: 0.4, roughness: 0.55, transparent: true, opacity: 0.88 })
  roadMat = mat
  const edges = style.district.map((c) => new THREE.Color(c).lerp(new THREE.Color(0xffffff), 0.35).getHex()).map((c) => glow(c, 0.9))
  // Leuchtpunkte am Rand als eine Instanz-Gruppe (ein Draw-Call statt hunderter)
  const dotsBy: THREE.Matrix4[][] = [[], [], []]
  for (const [ri, r] of ROADS.entries()) {
    const n = r.pts.length - 1, [x0, z0] = r.pts[0]
    // Band aus Querpaaren: Breite atmet leicht, die Mitte schlängelt sich etwas
    const pos = new Float32Array((n + 1) * 2 * 3), idx: number[] = [], uv = new Float32Array((n + 1) * 2 * 2)
    for (let i = 0; i <= n; i++) {
      const fr = r.cum[i] / r.len, { x, z, ang } = roadAt(r, Math.min(fr, 0.9999))
      const half = 0.45 * (0.75 + 0.45 * Math.sin(fr * 9 + x0)), mid = Math.sin(fr * 7 + z0 * 2 + x0) * 0.16
      const nx = -Math.sin(ang), nz = Math.cos(ang)
      for (const [j, s] of [[0, -1], [1, 1]] as const) {
        const wx = x + nx * (mid + s * half), wz = z + nz * (mid + s * half)
        pos.set([wx, topY(wx, wz) + 0.03, wz], (i * 2 + j) * 3); uv.set([fr, j], (i * 2 + j) * 2)
      }
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx)
    geo.computeVertexNormals()
    const nrm = geo.attributes.normal as THREE.BufferAttribute
    for (let i = 0; i < nrm.count; i++) if (nrm.getY(i) < 0) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i))
    const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; world.add(mesh)
    // Leuchtpunkte am Rand
    for (let k = 0; k <= n; k += 2) {
      const { x: px, z: pz, ang } = roadAt(r, Math.min(r.cum[k] / r.len, 0.9999))
      for (const s of [-1, 1]) {
        const dotsAt = dotsBy[Math.min(ri, 2)]
        const ox = -Math.sin(ang) * 0.48 * s, oz = Math.cos(ang) * 0.48 * s
        dotsAt.push(new THREE.Matrix4().compose(new THREE.Vector3(px + ox, topY(px + ox, pz + oz) + 0.05, pz + oz), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -ang), new THREE.Vector3(1, 1, 1)))
      }
    }
  }
  const dotGeo = new THREE.SphereGeometry(0.07, 8, 6)
  dotsBy.forEach((list, k) => { const dots = new THREE.InstancedMesh(dotGeo, edges[k], list.length); list.forEach((m, i) => dots.setMatrixAt(i, m)); world.add(dots) })
  makeFlora()
}

/** Leuchtende Sporenpflanzen auf freien Stellen des Rückens: macht die Stadt organisch statt Raster. */
function makeFlora() {
  const free = (x: number, z: number) => {
    for (const p of PLOTS) if (Math.abs(x - p.x) < p.size * 0.5 + 0.35 && Math.abs(z - p.z) < p.size * 0.5 + 0.35) return false
    for (const r of ROADS) for (let i = 1; i < r.pts.length; i++) { const [x0, z0] = r.pts[i - 1], dx = r.pts[i][0] - x0, dz = r.pts[i][1] - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(x - (x0 + dx * t), z - (z0 + dz * t)) < 0.9) return false }
    return true
  }
  let seed = (hashSeed('flora:' + style.seed) % 2147483646) + 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  const stalkGeo = new THREE.ConeGeometry(0.05, 1, 5).translate(0, 0.5, 0), budGeo = new THREE.SphereGeometry(0.1, 8, 6)
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x2f7a68, roughness: 0.6, emissive: 0x0d4a3c, emissiveIntensity: 0.6 })
  const cols = style.flora.map((c) => glow(c, 0.95))
  const spots: [number, number, number][] = []
  const maxSpots = Math.round((isMobile() ? 42 : 80) * style.floraDensity)
  for (let tries = 0; tries < 500 && spots.length < maxSpots; tries++) {
    const x = (rnd() * 2 - 1) * (A - 1.5), z = (rnd() * 2 - 1) * (B - 1.2)
    if (topY(x, z) < 0.5 || !free(x, z)) continue
    spots.push([x, z, rnd()])
  }
  const stalks = new THREE.InstancedMesh(stalkGeo, stalkMat, spots.length)
  const buds = cols.map((m) => ({ m, list: [] as THREE.Matrix4[] }))
  spots.forEach(([x, z, r], i) => {
    const tall = (i % 9) === 4, h = (0.35 + r * 0.7) * (tall ? 1.9 : 1), y = topY(x, z) - 0.02, q = new THREE.Quaternion().setFromEuler(new THREE.Euler((r - 0.5) * 0.5, r * 6, (0.5 - r) * 0.4))
    stalks.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, h, 1)))
    const tip = new THREE.Vector3(0, h, 0).applyQuaternion(q).add(new THREE.Vector3(x, y, z))
    buds[i % buds.length].list.push(new THREE.Matrix4().compose(tip, new THREE.Quaternion(), new THREE.Vector3(1, 1, 1).multiplyScalar((0.7 + r * 0.8) * (tall ? 1.6 : 1))))
  })
  world.add(stalks)
  for (const b of buds) { const im = new THREE.InstancedMesh(budGeo, b.m, b.list.length); b.list.forEach((m, i) => im.setMatrixAt(i, m)); world.add(im) }
}

// ── Eigene Gebäude aus Blender (gebaeude.glb): B_<name> mit Teilen, S<n>_-Teile ab Stufe n ──
const ownMatCache = new Map<string, THREE.Material>()
/** Blender-Materialien durch getönte Spielmaterialien ersetzen: Akzent, Leuchten, Glas und Kristall in der Gebäudefarbe. */
function ownMat(name: string, accent: number): THREE.Material | null {
  const key = name + ':' + accent
  const hit = ownMatCache.get(key)
  if (hit) return hit
  const col = new THREE.Color(accent)
  let m: THREE.Material | null = null
  switch (name) {
    case 'B_Hull': m = new THREE.MeshStandardMaterial({ color: 0x4a5882, metalness: 0.55, roughness: 0.36 }); break
    case 'B_Panel': m = new THREE.MeshStandardMaterial({ color: 0xc3cadf, metalness: 0.35, roughness: 0.3 }); break
    case 'B_Accent': m = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.14, metalness: 0.4, roughness: 0.34 }); break
    case 'B_Glow': m = glow(accent); break
    case 'B_Glass': m = new THREE.MeshStandardMaterial({ color: col.clone().lerp(new THREE.Color(0xffffff), 0.45), emissive: col, emissiveIntensity: 0.28, transparent: true, opacity: 0.38, roughness: 0.08, depthWrite: false }); break
    case 'B_Gold': m = new THREE.MeshStandardMaterial({ color: 0xffc766, metalness: 0.95, roughness: 0.28, emissive: 0x3a2400, emissiveIntensity: 0.4 }); break
    case 'B_Rock': m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(props.hue / 360, 0.12, 0.2), roughness: 0.9 }); break
    case 'B_Crystal': m = new THREE.MeshStandardMaterial({ color: col.clone().lerp(new THREE.Color(0xffffff), 0.3), emissive: col, emissiveIntensity: 0.75, transparent: true, opacity: 0.86, roughness: 0.12 }); break
    case 'B_Dark': m = new THREE.MeshStandardMaterial({ color: 0x07080f, roughness: 0.7 }); break
  }
  if (m) reflect(name, m)
  if (m && name === 'B_Glass') { (m as THREE.MeshStandardMaterial).userData.base = col.clone(); glassMats.add(m as THREE.MeshStandardMaterial) }
  if (m) ownMatCache.set(key, m)
  return m
}
/** Ausbauteile mit eigener Animation bleiben einzeln, alles andere Unbewegte wird zusammengefasst. */
const ANIM_STAGE = new Set(['S10_kristallsieb_Ring2', 'S12_traktor_Fang'])
const isStatic = (n: string) => (n.startsWith('B_') || /^S\d+_/.test(n)) && !ANIM_STAGE.has(n)
/** Zusammengefasste Geometrie je Gebäude und sichtbarer Stufenauswahl (eine pro Material, spart Draw-Calls). */
const mergeCache = new Map<string, { geo: THREE.BufferGeometry; mat: string }[]>()
/** Eigenes Modell B_<name> aus gebaeude.glb, getönt, mit Ausbaustufen. Ohne Datei: null (Ersatz aus dem Bausatz). */
function ownPart(name: string, accent: number, lv: number): THREE.Object3D | null {
  const src = own.get('gebaeude')?.getObjectByName('B_' + name)
  if (!src) return null
  const o = src.clone(true)
  o.position.set(0, 0, 0)
  stageVisible(o, lv)
  // Unbewegte, sichtbare Teile nach Material zusammenfassen
  o.updateMatrixWorld(true)
  const statics = o.children.filter((c) => isStatic(c.name))
  const key = name + ':' + statics.filter((c) => c.visible).map((c) => c.name).join(',')
  let merged = mergeCache.get(key)
  if (!merged) {
    const buckets = new Map<string, THREE.BufferGeometry[]>()
    const inv = new THREE.Matrix4().copy(o.matrixWorld).invert()
    for (const c of statics) {
      if (!c.visible) continue
      c.traverse((x) => {
        const m = x as THREE.Mesh
        if (!m.isMesh || Array.isArray(m.material)) return
        const g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))
        for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a)
        const list = buckets.get(m.material.name) ?? []; list.push(g); buckets.set(m.material.name, list)
      })
    }
    merged = []
    for (const [mat, list] of buckets) {
      const geo = list.length === 1 ? list[0] : mergeGeometries(list.every((g) => g.index) ? list : list.map((g) => g.index ? g.toNonIndexed() : g))
      if (geo) merged.push({ geo, mat })
    }
    mergeCache.set(key, merged)
  }
  for (const c of statics) c.removeFromParent()
  for (const { geo, mat } of merged) {
    const m = new THREE.Mesh(geo, ownMat(mat, accent) ?? new THREE.MeshStandardMaterial())
    m.userData.shared = true
    o.add(m)
  }
  o.traverse((x) => {
    const m = x as THREE.Mesh
    if (!m.isMesh) return
    if (!m.userData.shared || !merged!.some((e) => e.geo === m.geometry)) {
      const pick = (mt: THREE.Material) => ownMat(mt.name, accent) ?? mt
      m.material = Array.isArray(m.material) ? m.material.map(pick) : pick(m.material)
    }
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    m.castShadow = mats.some((mt) => !mt.transparent && !(mt as THREE.MeshBasicMaterial).isMeshBasicMaterial); m.receiveShadow = true
  })
  return o
}
/** Eigenes Material für ein einzelnes Teil, damit seine Animation (Deckkraft) die anderen Gebäude nicht mitzieht. */
function ownMatFor(o: THREE.Object3D | undefined) {
  const m = o as THREE.Mesh | undefined
  if (!m?.isMesh) return null
  const c = (Array.isArray(m.material) ? m.material[0] : m.material).clone() as THREE.MeshStandardMaterial
  m.material = c
  return c
}
/** Gebäude aus Blender mit Animationen. Gibt null zurück, wenn das Modell fehlt. */
function makeOwnBuilding(b: BuildingKey, lv: number, A_: ((t: number) => void)[]): THREE.Group | null {
  const c = ACCENT[b]
  const o = ownPart(b, c, lv)
  if (!o) return null
  const g = new THREE.Group(); g.add(o)
  const part = (n: string) => o.getObjectByName(b + '_' + n)
  switch (b) {
    case 'erzbohrer': {
      const d = part('Drill'), y0 = d?.position.y ?? 0
      A_.push((t) => { if (d) { d.rotation.y = t / 160; d.position.y = y0 + Math.abs(Math.sin(t / 500)) * 0.18 } })
      break
    }
    case 'kristallsieb': {
      const r = part('Ring'), k = part('Core'), r2 = o.getObjectByName('S10_kristallsieb_Ring2'), ky = k?.position.y ?? 0
      A_.push((t) => { if (r) r.rotation.y = t / 1400; if (r2) r2.rotation.y = -t / 900; if (k) { k.rotation.y = t / 600; k.position.y = ky + Math.sin(t / 700) * 0.08 } })
      break
    }
    case 'plasmazapfer': {
      const pl = part('Plasma'), co = part('Coil')
      A_.push((t) => { if (pl) pl.scale.y = 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(t / 500)); if (co) co.rotation.y = t / 400 })
      break
    }
    case 'genlabor': {
      const h = part('Helix')
      A_.push((t) => { if (h) h.rotation.y = t / (props.live.research ? 250 : 900) })
      break
    }
    case 'heilnest': {
      const orb = part('Orb'), y0 = orb?.position.y ?? 0
      A_.push((t) => { if (orb) { orb.rotation.y = t / 1100; orb.position.y = y0 + Math.sin(t / 800) * 0.07; orb.scale.setScalar(1 + 0.08 * Math.sin(t / 400)) } })
      break
    }
    case 'werft': {
      const k = part('Kran')
      A_.push((t) => { if (k) k.position.x = Math.sin(t / 2600) * 0.45 })
      break
    }
    case 'sonar': {
      const d = part('Dish')
      const ping = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 6, 40), glow(c, 0.8)); ping.rotation.x = Math.PI / 2; ping.position.y = 0.5; g.add(ping)
      A_.push((t) => { if (d) d.rotation.y = t / 3000; const k = (t / 1800) % 1; ping.scale.setScalar(1 + k * 4); (ping.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k) })
      break
    }
    case 'replikator': {
      const it = part('Item'), bm = ownMatFor(part('Beam')), y0 = it?.position.y ?? 0
      A_.push((t) => { if (it) { it.rotation.y = t / 500; it.position.y = y0 + Math.sin(t / 600) * 0.05 } if (bm) bm.opacity = 0.2 + 0.25 * (0.5 + 0.5 * Math.sin(t / 300)) })
      break
    }
    case 'traktor': {
      const h = part('Head'), fang = o.getObjectByName('S12_traktor_Fang'), fy = fang?.position.y ?? 0
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.3, 2.4, 24, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }))
      beam.position.y = 2.4; g.add(beam)
      A_.push((t) => { if (h) h.rotation.y = t / 2500; if (fang) { fang.rotation.y = t / 1700; fang.rotation.x = t / 2300; fang.position.y = fy + Math.sin(t / 900) * 0.1 } (beam.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.08 * Math.sin(t / 400) })
      break
    }
    case 'warpkern': {
      const core = part('Core'), rings = part('Rings')
      const l = new THREE.PointLight(0x5ab8ff, 2, 5); l.position.y = 1.0; g.add(l)
      A_.push((t) => { const k = 0.5 + 0.5 * Math.sin(t / 170); if (core) core.scale.set(0.85 + 0.25 * k, 1, 0.85 + 0.25 * k); if (rings) { rings.rotation.y = t / 600; rings.position.y = 0.6 + ((t / 1600) % 1) * 0.12 } l.intensity = 1.5 + k * 0.8 })
      break
    }
    case 'subraum': {
      const r = part('Rings')
      A_.push((t) => { if (r) { r.rotation.y = t / 700; r.rotation.x = Math.sin(t / 900) * 0.35 } })
      break
    }
    case 'deflektor': {
      const e = part('Emit'), dm = ownMatFor(part('Dome'))
      A_.push((t) => { if (e) e.rotation.y = t / 1200; if (dm) dm.opacity = 0.16 + 0.1 * Math.sin(t / 800) })
      break
    }
    case 'tresor': {
      // Das Drehrad der Tresortür ruckt hin und her, der Kern auf dem Dach pulsiert
      const w = part('Rad'), k = part('Kern'), ky = k?.position.y ?? 0
      A_.push((t) => { if (w) w.rotation.z = Math.sin(t / 2200) * 2.2; if (k) { k.rotation.y = t / 900; k.position.y = ky + Math.sin(t / 700) * 0.05; k.scale.setScalar(1 + 0.08 * Math.sin(t / 350)) } })
      break
    }
    case 'holokammer': {
      const h = part('Holo'), hm = ownMatFor(h), y0 = h?.position.y ?? 0
      A_.push((t) => { if (h) { h.rotation.y = t / 1800; h.position.y = y0 + Math.sin(t / 900) * 0.05 } if (hm) hm.opacity = 0.3 + 0.2 * Math.abs(Math.sin(t / 130) * Math.sin(t / 1900)) })
      break
    }
  }
  const sc = 1.25 + Math.min(lv, 30) / 30 * 0.35
  g.scale.setScalar(sc)
  return g
}

/** Gebäude aus Bausatz-Teilen, in der Akzentfarbe getönt. Höhere Stufen bekommen Anbauten. */
function makeBuilding(b: BuildingKey, lv: number, A_: ((t: number) => void)[]): THREE.Group {
  if (b !== 'nervenzentrum') { const mine = makeOwnBuilding(b, lv, A_); if (mine) return mine }
  const g = new THREE.Group(), c = ACCENT[b]
  const add = (name: ModelName, x: number, y: number, z: number, size: number, ry = 0) => { const o = model(name, c, size); at(o, x, y, z, ry); g.add(o); return o }
  const ring = (y: number, r: number) => { const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 8, 40), glow(c)); m.rotation.x = Math.PI / 2; m.position.y = y; g.add(m); return m }
  switch (b) {
    case 'nervenzentrum': {
      const src = own.get('kolossherz')
      if (src) {
        // Kolossherz aus Blender: Herz wächst mit der Stufe, ab 5/10/15/20/25 kommen Ausbauteile dazu
        const o = src.clone(true)
        o.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true } })
        stageVisible(o, lv)
        const box = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3())
        o.scale.setScalar(3.2 / Math.max(box.x, box.z, 0.01)); o.position.y = 0.06; g.add(o)
        const heart = o.getObjectByName('KH_Heart'), base = 0.72 + Math.min(30, lv) / 30 * 0.55
        const halos = [o.getObjectByName('S15_Halo0'), o.getObjectByName('S15_Halo1')].filter(Boolean) as THREE.Object3D[]
        const column = o.getObjectByName('S10_Lichtsaeule')
        const lightRings = [0, 1, 2].map((i) => o.getObjectByName('S20_Lichtring' + i)).filter(Boolean) as THREE.Object3D[]
        const light = new THREE.PointLight(0xff5a8a, 2 + lv / 10, 6 + lv / 5); light.position.y = 1.6; g.add(light)
        A_.push((t) => {
          const ph = (t % 1300) / 1300, beat = Math.exp(-(((ph - 0.1) / 0.05) ** 2)) + 0.7 * Math.exp(-(((ph - 0.28) / 0.05) ** 2))
          heart?.scale.setScalar(base * (1 + beat * 0.08)); light.intensity = (2 + lv / 10) * (0.8 + beat * 0.6)
          halos.forEach((h, i) => { h.rotation.z = t / (i ? -1700 : 2300) })
          // Lichtsäule pulsiert im Herzschlag, die Lichtringe kreisen und kippen leicht gegeneinander
          if (column) column.scale.set(1 + beat * 0.6, 1 + Math.sin(t / 700) * 0.04, 1 + beat * 0.6)
          lightRings.forEach((r, i) => { r.rotation.y = t / (i % 2 ? -1100 : 1500) * (1 + i * 0.3); r.rotation.x = Math.sin(t / 900 + i * 2) * 0.22; r.rotation.z = Math.cos(t / 1100 + i * 2) * 0.22 })
        })
        break
      }
      add('hangar_roundGlass', 0, 0.1, 0, 3.4)
      const heart = new THREE.Mesh(new THREE.SphereGeometry(0.55, 24, 16), std(0xffe0a0, 0xffb060, 1.6)); heart.position.y = 0.95; g.add(heart)
      const light = new THREE.PointLight(0xffc070, 3, 7); light.position.y = 1.6; g.add(light)
      const halo = ring(1.0, 1.05)
      if (lv >= 5) { add('chimney_detailed', 1.5, 0.1, -1.2, 0.5); add('chimney_detailed', -1.5, 0.1, -1.2, 0.5) }
      if (lv >= 10) add('satelliteDish_detailed', 0, 1.45, 0, 0.9)
      A_.push((t) => {
        const ph = (t % 1400) / 1400, beat = Math.exp(-(((ph - 0.1) / 0.05) ** 2)) + 0.7 * Math.exp(-(((ph - 0.28) / 0.05) ** 2))
        heart.scale.setScalar(1 + beat * 0.15); light.intensity = 2.5 + beat * 3; halo.rotation.z = t / 2000
      })
      break
    }
    case 'erzbohrer': {
      add('rocks_smallA', 0, 0.06, 0, 2.2)
      add('rock_largeA', -0.55, 0.06, 0.45, 1.1, 0.7)
      add('supports_high', 0.35, 0.06, -0.25, 1.1)
      const r = ring(1.0, 0.55)
      add('machine_barrelLarge', 0.35, 1.02, -0.25, 0.8)
      if (lv >= 4) add('craft_miner', -0.5, 0.06, -0.75, 1.1, 2.4)
      if (lv >= 8) add('rock_largeB', 0.8, 0.06, 0.75, 0.8)
      A_.push((t) => { r.rotation.z = t / 300; r.position.y = 0.6 + Math.abs(Math.sin(t / 400)) * 0.4 })
      break
    }
    case 'kristallsieb': {
      add('rock_crystalsLargeA', -0.4, 0.06, 0.2, 1.4)
      add('rock_crystalsLargeA', 0.5, 0.06, -0.3, 1.1, 1.8)
      add('machine_generator', 0.4, 0.06, 0.7, 1.0)
      if (lv >= 5) add('rock_crystals', -0.6, 0.06, -0.7, 0.9)
      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glow(c)); core.position.set(0, 1.4, 0); g.add(core)
      A_.push((t) => { core.rotation.y = t / 700; core.position.y = 1.4 + Math.sin(t / 600) * 0.1 })
      break
    }
    case 'plasmazapfer': {
      add('machine_generatorLarge', -0.2, 0.06, 0, 1.5)
      add('pipe_straight', 0.85, 0.06, 0, 0.9, Math.PI / 2)
      const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.7, 6, 16), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9, transparent: true, opacity: 0.8 }))
      tank.position.set(0.85, 0.95, -0.6); tank.castShadow = true; g.add(tank)
      if (lv >= 6) add('machine_barrelLarge', -0.7, 0.06, -0.8, 0.6)
      A_.push((t) => { tank.scale.y = 0.9 + Math.sin(t / 700) * 0.1 })
      break
    }
    case 'lager': {
      add('hangar_smallA', 0, 0.06, -0.2, 1.9)
      const n = Math.min(4, 1 + Math.floor(lv / 3))
      for (let i = 0; i < n; i++) add('barrels', -0.8 + i * 0.55, 0.06, 0.95, 0.5, i)
      break
    }
    case 'genlabor': {
      add('structure_detailed', -0.35, 0.06, 0, 1.2)
      add('structure_closed', 0.7, 0.06, 0.3, 0.8)
      const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 16, 1, true), new THREE.MeshStandardMaterial({ color: 0x9fffd0, emissive: c, emissiveIntensity: 0.5, transparent: true, opacity: 0.35, side: THREE.DoubleSide }))
      tube.position.set(0.7, 1.4, 0.3); g.add(tube)
      const helix = new THREE.Group(); helix.position.set(0.7, 0.9, 0.3); g.add(helix)
      for (let i = 0; i < 12; i++) for (const s of [1, -1]) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), glow(s > 0 ? c : 0xff8ae0)); const a = i * 0.6 + (s > 0 ? 0 : Math.PI); d.position.set(Math.cos(a) * 0.13, i * 0.085, Math.sin(a) * 0.13); helix.add(d) }
      if (lv >= 5) add('satelliteDish_detailed', -0.35, 1.26, 0, 0.6)
      A_.push((t) => { helix.rotation.y = t / (props.live.research ? 250 : 900) })
      break
    }
    case 'heilnest': {
      add('hangar_roundA', 0, 0.06, 0, 2.3)
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.45, 0.12), glow(c)), h = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 0.12), glow(c))
      const cross = new THREE.Group(); cross.add(v, h); cross.position.set(0, 1.55, 0); g.add(cross)
      A_.push((t) => { cross.rotation.y = t / 1200 })
      break
    }
    case 'werft': {
      add('hangar_largeA', 0, 0.06, -0.3, 2.2, Math.PI / 2)
      const ship = add('craft_speederA', 0, 0.3, 1.05, 1.2, Math.PI)
      A_.push((t) => { ship.position.y = 0.35 + Math.sin(t / 700) * 0.08; ship.visible = props.live.unitQueue.length > 0 || lv >= 3 })
      if (lv >= 6) add('structure', 1.25, 0.06, -1.0, 0.6)
      break
    }
    case 'hangar': {
      add('hangar_largeB', -0.55, 0.06, 0, 1.6)
      if (lv >= 3) add('hangar_largeB', 0.65, 0.06, 0, 1.6)
      else add('craft_racer', 0.7, 0.06, 0.2, 0.9, 0.4)
      break
    }
    case 'sonar': {
      const dish = add('satelliteDish_large', 0, 0.06, 0, 1.8)
      if (lv >= 4) add('machine_wireless', 0.9, 0.06, 0.8, 0.6)
      const ping = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.03, 6, 40), glow(c, 0.8)); ping.rotation.x = Math.PI / 2; ping.position.y = 1.2; g.add(ping)
      A_.push((t) => { dish.rotation.y = t / 3000; const k = (t / 1800) % 1; ping.scale.setScalar(1 + k * 4); (ping.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k) })
      break
    }
    case 'replikator': {
      add('machine_wirelessCable', -0.3, 0.06, 0, 1.4)
      add('structure_closed', 0.7, 0.06, 0.5, 0.8)
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.04, 24), glow(c, 0.9)); pad.position.set(0.7, 0.9, 0.5); g.add(pad)
      A_.push((t) => { (pad.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.4 * Math.sin(t / 300) })
      break
    }
    case 'traktor': {
      const d = add('satelliteDish_detailed', 0, 0.06, 0, 1.5)
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 0.3, 3.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }))
      beam.position.y = 2.8; g.add(beam)
      A_.push((t) => { d.rotation.y = Math.sin(t / 2000) * 0.6; (beam.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.08 * Math.sin(t / 400) })
      break
    }
    case 'warpkern': {
      add('rocket_baseA', 0, 0.06, 0, 1.6)
      const f = add('rocket_fuelA', 0, 1.45, 0, 0.9)
      const top = add('rocket_topA', 0, 1.45 + 0.45 * (0.9 / 1), 0, 0.9)
      const core = new THREE.PointLight(0x5ab8ff, 2, 5); core.position.y = 1.6; g.add(core)
      const r = ring(1.6, 0.7)
      void f; void top
      A_.push((t) => { r.scale.setScalar(1 + Math.sin(t / 170) * 0.06); core.intensity = 1.5 + Math.sin(t / 170) * 0.8 })
      break
    }
    case 'subraum': {
      add('machine_wireless', -0.3, 0.06, 0.2, 1.2)
      add('chimney_detailed', 0.6, 0.06, -0.4, 0.45)
      const rs: THREE.Mesh[] = []
      for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.35 - i * 0.08, 0.025, 6, 28), glow(c)); r.position.set(0.6, 1.6 + i * 0.35, -0.4); g.add(r); rs.push(r) }
      A_.push((t) => rs.forEach((r, i) => { r.rotation.x = t / (700 + i * 200); r.rotation.y = t / (900 - i * 150) }))
      break
    }
    case 'deflektor': {
      add('turret_double', 0, 0.06, 0, 1.4)
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.25, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.4, transparent: true, opacity: 0.18, depthWrite: false }))
      dome.position.y = 0.06; g.add(dome)
      A_.push((t) => { (dome.material as THREE.MeshStandardMaterial).opacity = 0.12 + 0.08 * Math.sin(t / 800) })
      break
    }
    case 'tresor': {
      add('structure_closed', 0, 0.06, 0, 1.3)
      add('barrels', 0.85, 0.06, 0.7, 0.5)
      break
    }
    case 'holokammer': {
      add('structure_closed', -0.5, 0.06, 0, 1.0)
      add('structure_closed', 0.5, 0.06, 0, 1.0)
      const grid = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.1, 1.1, 6, 3, 3), new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: 0.45 }))
      grid.position.y = 0.6; g.add(grid)
      A_.push((t) => { (grid.material as THREE.MeshBasicMaterial).opacity = 0.25 + 0.25 * Math.sin(t / 900) })
      break
    }
  }
  const s = 1.25 + Math.min(lv, 30) / 30 * 0.35
  g.scale.setScalar(s)
  return g
}

/** Alle Modelle eines Objekts in ein Hologramm verwandeln (Baustelle). */
function hologram(o: THREE.Object3D) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, wireframe: true, transparent: true, opacity: 0.5 })
  o.traverse((x) => { const m = x as THREE.Mesh; if (m.isMesh) { m.material = mat; m.castShadow = false } })
  o.traverse((x) => { if ((x as THREE.PointLight).isLight) x.visible = false })
  o.userData.holoMat = mat
  return o
}
/** Figur aus dem Bausatz zu zwei Meshes zusammengefasst (Grundfarben per Vertexfarbe, Akzent getrennt): 2 statt ~16 Draw-Calls. */
const walkerTpl = new Map<string, { base: THREE.BufferGeometry; acc: THREE.BufferGeometry | null } | null>()
let walkerBaseMat: THREE.MeshStandardMaterial | null = null
const walkerAccMat = new Map<number, THREE.MeshStandardMaterial>()
function walkerTemplate(name: 'astronautA' | 'astronautB') {
  if (walkerTpl.has(name)) return walkerTpl.get(name)!
  const src = lib.get(name)
  let tpl: { base: THREE.BufferGeometry; acc: THREE.BufferGeometry | null } | null = null
  if (src) {
    src.updateMatrixWorld(true)
    const inv = new THREE.Matrix4().copy(src.matrixWorld).invert()
    const base: THREE.BufferGeometry[] = [], acc: THREE.BufferGeometry[] = []
    src.traverse((x) => {
      const m = x as THREE.Mesh
      if (!m.isMesh || Array.isArray(m.material)) return
      let g = m.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))
      if (g.index) g = g.toNonIndexed()
      for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a)
      const isAcc = m.material.name === 'metalRed'
      if (!isAcc) {
        const c = (m.material as THREE.MeshStandardMaterial).color ?? new THREE.Color(0xffffff)
        const n = g.attributes.position.count, col = new Float32Array(n * 3)
        for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
        g.setAttribute('color', new THREE.BufferAttribute(col, 3))
      }
      ;(isAcc ? acc : base).push(g)
    })
    const b = base.length ? mergeGeometries(base) : null
    if (b) tpl = { base: b, acc: acc.length ? mergeGeometries(acc) : null }
  }
  walkerTpl.set(name, tpl)
  return tpl
}
function walker(name: 'astronautA' | 'astronautB', accent: number) {
  const tpl = walkerTemplate(name)
  if (!tpl) { const w = model(name, accent); w.scale.setScalar(0.32); return w }
  walkerBaseMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.2 })
  let am = walkerAccMat.get(accent)
  if (!am) { am = new THREE.MeshStandardMaterial({ color: accent, emissive: accent, emissiveIntensity: 0.18, roughness: 0.4, metalness: 0.3 }); walkerAccMat.set(accent, am) }
  const g = new THREE.Group()
  const b = new THREE.Mesh(tpl.base, walkerBaseMat); b.userData.shared = true; g.add(b)
  if (tpl.acc) { const a = new THREE.Mesh(tpl.acc, am); a.userData.shared = true; g.add(a) }
  g.scale.setScalar(0.32)
  return g
}

const roomState = (b: BuildingKey) => {
  const s = props.live, lv = s.buildings[b] ?? 0
  const q = s.queue?.building === b ? s.queue : s.queue2?.building === b ? s.queue2 : null
  const lock = BUILDING_UNLOCK[b] && s.buildings.nervenzentrum < BUILDING_UNLOCK[b]! ? BUILDING_UNLOCK[b]! : 0
  return { lv, q, lock }
}

let fogTex: THREE.Texture | null = null
function disposeTree(o: THREE.Object3D) {
  o.traverse((x) => { const m = x as THREE.Mesh; if (m.geometry && !(m.userData.shared)) m.geometry.dispose() })
}
/** Der Wal fliegt beim ersten Öffnen aus großer Höhe heran und dreht sich in die Startansicht. */
function startFly() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  flyTo = { dist: gdist, yaw: gyaw }; flyFrom = { dist: gdist * 2.7, yaw: gyaw + 1.3 }
  dist = flyFrom.dist; yaw = flyFrom.yaw; flyT = performance.now()
}
/** Lichtsäule, Druckwelle und Funken über einem Bauplatz, der gerade eine Stufe gewonnen hat. */
function plotBurst(x: number, y: number, z: number, color: number, size: number, lv = 0) {
  if (!sparkTex) sparkTex = radialTexture('rgba(255,255,255,1)')
  const col = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.35)
  burstExtra(x, y, z, col, size, lv)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.07, 8, 56), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
  ring.rotation.x = Math.PI / 2; ring.position.set(x, y + 0.25, z)
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(size * 0.16, size * 0.24, 7, 16, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
  beam.position.set(x, y + 3.5, z)
  const n = 44, pos = new Float32Array(n * 3), vel = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = Math.random() * size * 0.4; pos.set([x + Math.cos(a) * r, y + 0.4, z + Math.sin(a) * r], i * 3); vel.set([Math.cos(a) * (0.6 + Math.random() * 1.6), 2.2 + Math.random() * 3.2, Math.sin(a) * (0.6 + Math.random() * 1.6)], i * 3) }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.22, map: sparkTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  world.add(ring, beam, pts)
  const t0 = performance.now()
  fxAnims.push((t) => {
    const k = (t - t0) / 1400
    if (k >= 1) { world.remove(ring, beam, pts); ring.geometry.dispose(); beam.geometry.dispose(); pg.dispose(); (ring.material as THREE.Material).dispose(); (beam.material as THREE.Material).dispose(); (pts.material as THREE.Material).dispose(); return false }
    ring.scale.setScalar(1 + k * size * 1.6); (ring.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9
    ;(beam.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.55 * (1 - k * 1.3)); beam.scale.set(1 + k * 0.4, 1, 1 + k * 0.4)
    const a = pg.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < n; i++) { vel[i * 3 + 1] -= 6 * 0.016; a.setXYZ(i, a.getX(i) + vel[i * 3] * 0.016, a.getY(i) + vel[i * 3 + 1] * 0.016, a.getZ(i) + vel[i * 3 + 2] * 0.016) }
    a.needsUpdate = true; (pts.material as THREE.PointsMaterial).opacity = 1 - k
    return true
  })
}
/** Zugabe zum Stufenaufstieg: Lichtblitz, zweite, verzögerte Druckwelle und eine aufsteigende Stufenplakette. */
function burstExtra(x: number, y: number, z: number, col: THREE.Color, size: number, lv: number) {
  if (!sparkTex) sparkTex = radialTexture('rgba(255,255,255,1)')
  const flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color: col, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
  flash.position.set(x, y + 1.4, z)
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 8, 48), new THREE.MeshBasicMaterial({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
  ring2.rotation.x = Math.PI / 2; ring2.position.set(x, y + 0.2, z)
  world.add(flash, ring2)
  let badge: THREE.Sprite | null = null, bTex: THREE.CanvasTexture | null = null
  if (lv > 0) {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 64
    const c = cv.getContext('2d')!
    const hex = '#' + col.getHexString()
    c.fillStyle = 'rgba(8,14,32,0.85)'; c.fillRect(6, 10, 116, 44); c.strokeStyle = hex; c.lineWidth = 3; c.strokeRect(6, 10, 116, 44)
    c.fillStyle = '#fff'; c.font = 'bold 30px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('\u25B2 ' + lv, 64, 33)
    bTex = new THREE.CanvasTexture(cv); bTex.colorSpace = THREE.SRGBColorSpace
    badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: bTex, transparent: true, depthTest: false, depthWrite: false }))
    badge.scale.set(1.5, 0.75, 1); badge.renderOrder = 20; badge.position.set(x, y + 2.2, z); world.add(badge)
  }
  const t0 = performance.now()
  fxAnims.push((t) => {
    const k = (t - t0) / 1800
    if (k >= 1) {
      world.remove(flash, ring2); ring2.geometry.dispose(); (ring2.material as THREE.Material).dispose(); flash.material.dispose()
      if (badge) { world.remove(badge); badge.material.dispose(); bTex?.dispose() }
      return false
    }
    flash.scale.setScalar(size * (1.2 + k * 3.5)); flash.material.opacity = Math.max(0, 0.9 - k * 2.2)
    const kk = Math.max(0, k - 0.18)
    ring2.scale.setScalar(1 + kk * size * 1.4); (ring2.material as THREE.MeshBasicMaterial).opacity = k < 0.18 ? 0 : (1 - k) * 0.6
    if (badge) { badge.position.y = y + 2.2 + k * 1.6; badge.material.opacity = k < 0.7 ? 1 : (1 - k) / 0.3 }
    return true
  })
}
// Organische Bauplätze statt eckiger Platten: Gewebescheibe mit Wurzelwulsten, leicht zum Herz gedreht
const padMats = new Map<number, { disc: THREE.MeshStandardMaterial; root: THREE.MeshStandardMaterial }>()
const padDisc = new THREE.CylinderGeometry(0.47, 0.53, 0.14, 40, 1)
const padRoot = new THREE.SphereGeometry(0.12, 10, 6)
function organicPad(size: number, acc: number, seed: number) {
  let m = padMats.get(acc)
  if (!m) {
    const tint = new THREE.Color(acc)
    m = {
      disc: new THREE.MeshStandardMaterial({ color: new THREE.Color(0x14233a).lerp(tint, 0.18), roughness: 0.45, metalness: 0.2, emissive: tint, emissiveIntensity: 0.08 }),
      root: new THREE.MeshStandardMaterial({ color: new THREE.Color(0x1d3a3a).lerp(tint, 0.1), roughness: 0.6, metalness: 0.1 }),
    }
    padMats.set(acc, m)
  }
  const g = new THREE.Group()
  const d = new THREE.Mesh(padDisc, m.disc); d.scale.set(size, 1, size); d.position.y = 0.05; d.receiveShadow = true; d.userData.shared = true; g.add(d)
  const n = 7
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed, r = size * (0.5 + 0.03 * Math.sin(i * 2.3 + seed))
    const b = new THREE.Mesh(padRoot, m.root); b.position.set(Math.cos(a) * r, 0.04, Math.sin(a) * r)
    b.scale.set(size * (0.9 + 0.4 * Math.abs(Math.sin(i + seed))), 0.7, size * 0.55); b.rotation.y = -a; b.userData.shared = true; g.add(b)
  }
  return g
}
function rebuildPlots() {
  if (!ready) return
  if (plotsGroup) { world.remove(plotsGroup); disposeTree(plotsGroup) }
  plotsGroup = new THREE.Group(); world.add(plotsGroup)
  plotAnims = []; pickables.length = 0; anchors.length = 0
  for (const f of fogSprites) f.removeFromParent()
  fogSprites.length = 0
  decoGroups.length = 0
  const mobile = isMobile()
  for (const [pi, p] of PLOTS.entries()) {
    // Kleine Abweichung je Spieler (Lage und Drehung); das Kolossherz bleibt in der Mitte
    const js = p.b === 'nervenzentrum' ? { dx: 0, dz: 0, spin: 0, rnd: style.plot(pi).rnd } : style.plot(pi)
    const y = topY(p.x + js.dx, p.z + js.dz)
    const slot = new THREE.Group(); slot.position.set(p.x + js.dx, y, p.z + js.dz); plotsGroup.add(slot)
    // Leicht zum Kolossherz gedreht, damit die Stadt nicht wie ein Schachbrett wirkt
    if (p.x || p.z) slot.rotation.y = Math.sin(Math.atan2(p.z, p.x) * 2) * 0.22 + (p.x > 0 ? 0.08 : -0.08) - bendAng(p.x) * 0.8
    const st = p.b ? roomState(p.b) : { lv: 1, q: null, lock: 0 }
    if (p.b && !st.lock) { const old = lastLv.get(p.b); if (old !== undefined && st.lv > old) plotBurst(p.x, y, p.z, ACCENT[p.b], p.size, st.lv); lastLv.set(p.b, st.lv) }
    const acc = p.b ? ACCENT[p.b] : p.lm === 'turm' ? 0xb48cff : p.lm === 'dock' ? 0x7fe3ff : 0xffb36a
    let height = 1.6
    if (st.lock) {
      // Gesperrt: Geröll unter Nebel
      const rocks = model('rocks_smallA', acc, p.size * 0.9); at(rocks, 0, 0.02, 0); slot.add(rocks)
      const r1 = model('rock_largeA', acc, 1.0); at(r1, -0.5, 0.02, 0.3, 1.2); slot.add(r1)
      const r2 = model('meteor_detailed', acc, 0.8); at(r2, 0.6, 0.02, -0.4, 0.4); slot.add(r2)
      for (let i = 0; i < 3; i++) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: fogTex!, transparent: true, opacity: 0.55, depthWrite: false, color: 0xd8d0ff }))
        sp.scale.set(p.size * 1.6, p.size * 0.9, 1); sp.position.set(p.x + (i - 1) * 0.6, y + 0.6 + i * 0.15, p.z + (i % 2 ? 0.4 : -0.4)); world.add(sp); fogSprites.push(sp)
        const ph = i * 2 + p.x
        plotAnims.push((t) => { sp.position.x = p.x + (i - 1) * 0.6 + Math.sin(t / 3000 + ph) * 0.3; sp.material.opacity = 0.45 + 0.12 * Math.sin(t / 2000 + ph) })
      }
      height = 1.2
    } else {
      // Bauplatz
      slot.add(organicPad(p.size, acc, p.x * 0.7 + p.z))
      const glowRing = new THREE.Mesh(new THREE.RingGeometry(p.size * 0.46, p.size * 0.53, 56, 1), glow(acc, st.lv || st.q ? 0.7 : 0.3))
      glowRing.rotation.x = -Math.PI / 2; glowRing.position.y = 0.09; slot.add(glowRing)
      // Bezirksfarbe: feiner Innenring (vordere Reihe, hintere Reihe, Mitte)
      const dcol = style.district[p.z > 2.4 ? 0 : p.z < -2.4 ? 1 : 2]
      const dring = new THREE.Mesh(new THREE.RingGeometry(p.size * 0.405, p.size * 0.425, 48, 1), glowMat(dcol))
      dring.rotation.x = -Math.PI / 2; dring.position.y = 0.1; slot.add(dring)
      if (st.lv > 0 || p.lm) {
        const deco = makeDeco(js.rnd, p.size, p.lm ? 8 : st.lv, acc, dcol, style.flora, mobile, plotAnims)
        slot.add(deco); decoGroups.push(deco)
      }
      if (p.b && st.lv > 0) {
        const m = makeBuilding(p.b, st.lv, plotAnims); m.rotation.y += js.spin; slot.add(m)
        height = Math.max(1.2, new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3()).y)
      } else if (p.lm) {
        height = makeLandmark(p.lm, slot)
      }
      if (p.b && st.q) {
        const q = st.q
        const holo = hologram(makeBuilding(p.b, st.lv + 1, plotAnims)); slot.add(holo)
        const full = holo.scale.y
        const scaf = new THREE.Mesh(new THREE.BoxGeometry(p.size * 0.8, 2.0, p.size * 0.8, 3, 4, 3), new THREE.MeshBasicMaterial({ color: 0xffd76a, wireframe: true, transparent: true, opacity: 0.35 }))
        scaf.position.y = 1.0; slot.add(scaf)
        const crane = model('supports_high', 0xffd76a, 0.7); at(crane, p.size * 0.38, 0.06, -p.size * 0.38); slot.add(crane)
        // Schweißfunken am Kran
        const weld = glowSprite(0xfff0b0, 0.9, 0.4); weld.position.set(p.size * 0.38, 1.3, -p.size * 0.38); slot.add(weld)
        plotAnims.push((t) => { weld.material.opacity = Math.sin(t / 47) > 0.1 ? 0.95 : 0.1; weld.scale.setScalar(0.25 + 0.2 * Math.abs(Math.sin(t / 61))); weld.position.y = 1.2 + 0.15 * Math.sin(t / 130) })
        // Hologramm flackert leicht
        plotAnims.push((t) => { (holo.userData.holoMat as THREE.MeshBasicMaterial).opacity = 0.42 + 0.12 * Math.sin(t / 110) - (Math.sin(t / 37) > 0.96 ? 0.2 : 0) })
        for (let i = 0; i < 2; i++) {
          const w = walker(i ? 'astronautB' : 'astronautA', 0xffd76a); slot.add(w)
          const ph = i * Math.PI
          plotAnims.push((t) => { const a = t / 1600 + ph; w.position.set(Math.cos(a) * p.size * 0.42, 0.1, Math.sin(a) * p.size * 0.42); w.rotation.y = -a })
        }
        plotAnims.push(() => {
          const total = q.startAt ? q.finishAt - q.startAt : buildTime(q.building, q.level, props.live.buildings.nervenzentrum, props.live.genes)
          const pr = Math.max(0.04, Math.min(1, 1 - (q.finishAt - props.now) / total))
          holo.scale.y = full * pr
        })
        // Scanlinie läuft am Hologramm auf und ab, Fortschrittsring am Boden füllt sich
        const scan = new THREE.Mesh(new THREE.RingGeometry(p.size * 0.2, p.size * 0.3, 40, 1), glow(0x9fe8ff, 0.55))
        scan.rotation.x = -Math.PI / 2; slot.add(scan)
        let arc = new THREE.Mesh(new THREE.RingGeometry(p.size * 0.56, p.size * 0.6, 56, 1, 0, 0.1), glow(0xffd76a, 0.9))
        arc.rotation.x = -Math.PI / 2; arc.position.y = 0.11; slot.add(arc)
        // Heller Ring wandert an der Oberkante des wachsenden Hologramms mit
        const hh = new THREE.Box3().setFromObject(holo).getSize(new THREE.Vector3()).y
        const cut = new THREE.Mesh(new THREE.RingGeometry(p.size * 0.3, p.size * 0.36, 40, 1), glow(0xffffff, 0.8))
        cut.rotation.x = -Math.PI / 2; slot.add(cut)
        plotAnims.push(() => { cut.position.y = 0.1 + hh * (holo.scale.y / full) })
        let bucket = -1
        plotAnims.push((t) => {
          scan.position.y = 0.1 + (0.5 + 0.5 * Math.sin(t / 700)) * 2.0
          const bk = Math.round(holo.scale.y / full * 50)
          if (bk !== bucket) { bucket = bk; arc.geometry.dispose(); arc.geometry = new THREE.RingGeometry(p.size * 0.56, p.size * 0.6, 56, 1, 0, Math.max(0.1, (bk / 50) * Math.PI * 2)) }
        })
        height = Math.max(height, 2.1)
      } else if (p.b && !st.lv) {
        // Leerer Bauplatz: schwebendes Plus
        const plus = new THREE.Group(), pm = glow(0x9fe8ff, 0.7)
        plus.add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.14, 0.14), pm), new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.6, 0.14), pm))
        plus.position.y = 0.9; slot.add(plus)
        plotAnims.push((t) => { plus.rotation.y = t / 900; plus.position.y = 0.9 + Math.sin(t / 700) * 0.1 })
      }
    }
    const hit = new THREE.Mesh(new THREE.BoxGeometry(p.size, height + 0.4, p.size), new THREE.MeshBasicMaterial({ visible: false }))
    hit.position.y = (height + 0.4) / 2; slot.add(hit)
    pickables.push({ obj: hit, b: p.b, lm: p.lm })
    const anchor = new THREE.Object3D(); anchor.position.y = height + 0.35; slot.add(anchor)
    anchors.push({ obj: anchor, b: p.b, lm: p.lm })
  }
  makeLife()
  makeWinter()
}

// ── Sternenwinter: Lichterstadt ──
// Jedes gefangene Winterlicht entzündet Laternen an einem weiteren Bauplatz (vom Kolossherz nach außen).
// Dazu fällt goldener Sternenstaub, und bei allen Lichtern leuchtet ein Stern über dem Herz.
// Alles als wenige Draw-Calls (ein InstancedMesh für die Laternen, zwei Punktwolken), ohne Postprocessing.
let winterGroup: THREE.Group | null = null
let winterTick: ((t: number) => void) | null = null
const winterOn = () => winterShown(props.now).active
const WARM = new THREE.Color(1.0, 0.7, 0.28), BULB_GEO = new THREE.SphereGeometry(0.085, 8, 6)
function clearWinter() {
  if (!winterGroup) return
  world.remove(winterGroup)
  winterGroup.traverse((x) => { const m = x as THREE.Mesh; if (m.geometry && m.geometry !== BULB_GEO) m.geometry.dispose(); const mt = m.material as THREE.Material | undefined; mt?.dispose() })
  winterGroup = null; winterTick = null
}
const POSTS = 6
/** Höhe der Lichterkette über der Haut: an den Pfosten 0,42, dazwischen durchhängend. */
const garlandY = (a: number) => 0.42 - 0.14 * Math.abs(Math.sin(a * POSTS / 2))
const garlandR = (size: number) => size * 0.66
function makeWinter() {
  clearWinter()
  if (!ready || !winterOn()) return
  if (!sparkTex) sparkTex = radialTexture('rgba(255,255,255,1)')
  const mobile = window.innerWidth <= 760 || window.innerHeight <= 520
  const g = new THREE.Group(); winterGroup = g; world.add(g)
  const order = PLOTS.map((p, i) => ({ p, i, d: Math.hypot(p.x, p.z) })).sort((a, b) => a.d - b.d)
  const lit = winterLitPlots(props.winterLights ?? 0, order.length)
  // Laternenkränze: kleine Kugeln knapp außerhalb des Leuchtrings, der Körperwölbung folgend
  const bulbs: { x: number; y: number; z: number; on: boolean; ph: number }[] = []
  order.slice(0, lit).forEach(({ p }, rank) => {
    const n = POSTS * 3, r = garlandR(p.size)
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r
      bulbs.push({ x, y: topY(x, z) + garlandY(a) - 0.07, z, on: true, ph: rank + Math.random() * 6.28 })
    }
  })
  const m4 = new THREE.Matrix4(), c = new THREE.Color()
  const postGeo = new THREE.CylinderGeometry(0.03, 0.045, 0.46, 6)
  const posts = new THREE.InstancedMesh(postGeo, new THREE.MeshStandardMaterial({ color: 0x2a2f4a, roughness: 0.5, metalness: 0.6 }), Math.max(1, lit) * POSTS)
  posts.count = lit * POSTS
  order.slice(0, lit).forEach(({ p }, rank) => { for (let k = 0; k < POSTS; k++) {
    const a = (k / POSTS) * Math.PI * 2, x = p.x + Math.cos(a) * garlandR(p.size), z = p.z + Math.sin(a) * garlandR(p.size)
    posts.setMatrixAt(rank * POSTS + k, m4.makeTranslation(x, topY(x, z) + 0.21, z))
  } })
  posts.instanceMatrix.needsUpdate = true; g.add(posts)
  const inst = new THREE.InstancedMesh(BULB_GEO, new THREE.MeshBasicMaterial({ color: 0xffffff }), Math.max(1, bulbs.length))
  inst.count = bulbs.length
  bulbs.forEach((b, i) => { inst.setMatrixAt(i, m4.makeTranslation(b.x, b.y, b.z)); inst.setColorAt(i, WARM) })
  inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true
  g.add(inst)
  // Goldener Draht der Lichterkette um jeden brennenden Platz (ein zusammengeführtes Netz)
  const wires = order.slice(0, lit).map(({ p }) => {
    const n = 96, r = garlandR(p.size), pos: number[] = [], idx: number[] = []
    for (let k = 0; k <= n; k++) {
      const a = (k / n) * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r, y = topY(x, z) + garlandY(a)
      pos.push(x, y - 0.018, z, x, y + 0.018, z)
      if (k < n) idx.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2)
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx)
    return geo
  })
  if (wires.length) {
    const wg = mergeGeometries(wires); for (const w of wires) w.dispose()
    if (wg) g.add(new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0xffc060, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })))
  }
  // Lichthöfe nur um brennende Laternen (additive Punkte)
  const on = bulbs.filter((b) => b.on)
  let halo: THREE.Points | null = null
  if (on.length) {
    const hp = new Float32Array(on.length * 3); on.forEach((b, i) => hp.set([b.x, b.y, b.z], i * 3))
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.BufferAttribute(hp, 3))
    halo = new THREE.Points(hg, new THREE.PointsMaterial({ size: 0.8, map: sparkTex, color: 0xffc46a, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }))
    g.add(halo)
  }
  // Sternenstaub: fällt langsam und pendelt, unter der Haut beginnt er oben neu
  const N = mobile ? 140 : 280, sp = new Float32Array(N * 3), col = new Float32Array(N * 3), vel = new Float32Array(N)
  const spawn = (i: number, top: boolean) => {
    const x = (Math.random() * 2 - 1) * (A + 2), z = (Math.random() * 2 - 1) * (B + 1.5)
    sp.set([x, top ? 9 + Math.random() * 3 : topY(x, z) + Math.random() * 11, z], i * 3); vel[i] = 0.35 + Math.random() * 0.5
  }
  for (let i = 0; i < N; i++) { spawn(i, false); c.setRGB(1, 0.85 + Math.random() * 0.15, 0.6 + Math.random() * 0.4); col.set([c.r, c.g, c.b], i * 3) }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3))
  const dust = new THREE.Points(sg, new THREE.PointsMaterial({ size: 0.24, map: sparkTex, vertexColors: true, transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending }))
  g.add(dust)
  // Stern über dem Kolossherz, wenn alle Ziele erreicht sind (Lichterwal)
  let star: THREE.Group | null = null
  if (lit >= order.length) {
    const heart = plotsGroup?.children[0]
    const top = heart ? new THREE.Box3().setFromObject(heart).max.y : topY(0, 0) + 4
    star = new THREE.Group(); star.position.set(PLOTS[0].x, top + 1.6, PLOTS[0].z)
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), new THREE.MeshBasicMaterial({ color: 0xffe2a0 })); core.scale.y = 1.6; star.add(core)
    const glowS = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color: 0xffc46a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending })); glowS.scale.set(4.5, 4.5, 1); star.add(glowS)
    g.add(star)
  }
  let last = performance.now(), frameN = 0
  winterTick = (t) => {
    const dt = Math.min(0.05, (t - last) / 1000); last = t
    const a = sg.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < N; i++) {
      const y = a.getY(i) - vel[i] * dt, x = a.getX(i) + Math.sin(t / 1400 + i) * 0.12 * dt, z = a.getZ(i)
      if (y < topY(x, z) - 0.2 || y < -6) spawn(i, true); else a.setXYZ(i, x, y, z)
    }
    a.needsUpdate = true
    // Laternen funkeln (Farben nur jedes dritte Bild neu, spart Akku)
    if (++frameN % 3 === 0 && inst.instanceColor) {
      bulbs.forEach((b, i) => { if (b.on) inst.setColorAt(i, c.copy(WARM).multiplyScalar(0.75 + 0.35 * Math.sin(t / 380 + b.ph))) })
      inst.instanceColor.needsUpdate = true
    }
    if (halo) (halo.material as THREE.PointsMaterial).opacity = 0.62 + 0.13 * Math.sin(t / 900)
    if (star) { star.rotation.y = t / 1600; star.position.y += Math.sin(t / 800) * 0.002 }
  }
}

/** Leerenturm, Nomaden-Basar und Raumdock. Gibt die Höhe zurück. */
function makeLandmark(lm: Landmark, slot: THREE.Group): number {
  const accent = lm === 'turm' ? 0xb48cff : lm === 'dock' ? 0x7fe3ff : 0xffb36a
  const mine = ownPart(lm, accent, 1)
  if (mine) {
    const g = new THREE.Group(); g.add(mine); g.scale.setScalar(lm === 'turm' ? 1.15 : 1.25); slot.add(g)
    if (lm === 'turm') {
      const crown = mine.getObjectByName('turm_Crown'), halo = mine.getObjectByName('turm_Halo'), cy = crown?.position.y ?? 0
      const l = new THREE.PointLight(0x9a6cff, 3, 8); l.position.y = 4.6; slot.add(l)
      plotAnims.push((t) => { if (crown) { crown.rotation.y = t / 700; crown.position.y = cy + Math.sin(t / 900) * 0.12 } if (halo) { halo.rotation.x = Math.sin(t / 1600) * 0.35; halo.rotation.y = t / 2200 } })
      return 5.6
    }
    if (lm === 'basar') {
      const ship = mine.getObjectByName('basar_Ship'), sy = ship?.position.y ?? 0
      plotAnims.push((t) => { if (ship) { ship.position.y = sy + Math.sin(t / 1300) * 0.12; ship.rotation.y = Math.sin(t / 4000) * 0.4 } })
      return 2.1
    }
    // Raumdock: startendes und landendes Schiff
    const src = own.get('ship_jaeger')
    const flyer = src ? ownShip(src, 1.1) : model('craft_speederA', 0xffb08a, 1.1)
    slot.add(flyer)
    plotAnims.push((t) => {
      const k = (t % 9000) / 9000
      const up = k < 0.5 ? k / 0.5 : 1 - (k - 0.5) / 0.5
      flyer.position.set(0.25 + up * 3, 0.45 + up * up * 6, 0.2 - up * 2); flyer.rotation.y = k < 0.5 ? -0.9 : 2.2
    })
    return 2.0
  }
  if (lm === 'turm') {
    const vio = new THREE.MeshStandardMaterial({ color: 0x8a5cff, emissive: 0x6a3cff, emissiveIntensity: 0.6, roughness: 0.15, metalness: 0.3 })
    for (let i = 0; i < 7; i++) {
      const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.75 - i * 0.08, 0.85 - i * 0.08, 0.6, 8), vio); seg.position.y = 0.3 + i * 0.62; seg.castShadow = true; slot.add(seg)
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.85 - i * 0.08, 0.03, 6, 32), glow(0xd2bcff)); band.rotation.x = Math.PI / 2; band.position.y = 0.61 + i * 0.62; slot.add(band)
    }
    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), glow(0xf0e4ff)); crown.position.y = 5.0; slot.add(crown)
    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.04, 8, 64), glow(0xb48cff, 0.8)); halo.position.y = 3.2; slot.add(halo)
    const l = new THREE.PointLight(0x9a6cff, 3, 8); l.position.y = 4.5; slot.add(l)
    plotAnims.push((t) => { crown.rotation.y = t / 700; crown.position.y = 5.0 + Math.sin(t / 900) * 0.12; halo.rotation.x = Math.PI / 2 + Math.sin(t / 1600) * 0.4; halo.rotation.z = t / 2200 })
    return 5.3
  }
  if (lm === 'basar') {
    const ship = model('craft_cargoA', 0xffb36a, 2.0); slot.add(ship)
    const tent = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.8, 6), std(0xffb36a, 0xff8a3a, 0.45)); tent.castShadow = true; ship.add(tent)
    const lanterns: THREE.Mesh[] = []
    for (let i = 0; i < 6; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), glow([0xffd76a, 0x7fe3ff, 0xff8ae0][i % 3])); l.position.set(-1 + i * 0.4, 1.4, 0.9); slot.add(l); lanterns.push(l) }
    plotAnims.push((t) => { ship.position.y = 0.9 + Math.sin(t / 1300) * 0.15; ship.rotation.y = Math.sin(t / 4000) * 0.2; tent.position.set(0, 1.0 / ship.scale.y, 0); lanterns.forEach((l, i) => l.scale.setScalar(0.8 + 0.4 * Math.abs(Math.sin(t / 600 + i)))) })
    return 2.2
  }
  // Raumdock: Tor mit startenden und landenden Schiffen
  const gate = model('gate_complex', 0x7fe3ff, 2.4); at(gate, 0, 0.06, -0.4); slot.add(gate)
  const parked = model('craft_racer', 0x7fe3ff, 1.2); at(parked, -0.6, 0.08, 0.7, 0.6); slot.add(parked)
  const flyer = model('craft_speederA', 0xffb08a, 1.1); slot.add(flyer)
  plotAnims.push((t) => {
    const k = (t % 9000) / 9000
    const up = k < 0.5 ? k / 0.5 : 1 - (k - 0.5) / 0.5
    flyer.position.set(0.7 + up * 3, 0.4 + up * up * 6, 0.4 - up * 2); flyer.rotation.y = k < 0.5 ? -0.9 : 2.2
  })
  return 2.6
}

// Gemeinsame Teile der Ambiente-Effekte (einmal erzeugt, damit Neuaufbauten keine Geometrie liegen lassen)
const FX = {
  drone: new THREE.ConeGeometry(0.07, 0.24, 6).rotateX(Math.PI / 2), rock: new THREE.IcosahedronGeometry(0.09, 0),
  beam: new THREE.CylinderGeometry(0.75, 0.12, 5, 14, 1, true), pillar: new THREE.CylinderGeometry(0.25, 0.5, 9, 16, 1, true),
  droneMat: new THREE.MeshBasicMaterial({ color: 0x9fe8ff }), rockMat: new THREE.MeshStandardMaterial({ color: 0x6a6070, roughness: 0.9, flatShading: true }),
}
const RAIN_N = 150, rainPos = new Float32Array(RAIN_N * 6), rainGeo = new THREE.BufferGeometry()
rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3))
const rainSeed = Array.from({ length: RAIN_N }, (_, i) => ({ x: (((i * 7919) % 1000) / 1000 - 0.5) * 2, z: (((i * 104729) % 997) / 997 - 0.5) * 2, s: ((i * 31) % 100) / 100 }))
function glowSprite(color: number, op = 0.8, scale = 0.5) {
  if (!sparkTex) sparkTex = radialTexture('rgba(255,255,255,1)')
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTex, color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }))
  sp.scale.setScalar(scale); return sp
}
/** Leben in der Stadt: Besatzung und Fahrzeuge auf den Wegen, Schiffe am Himmel. */
let lifeGroup: THREE.Group | null = null
function makeLife() {
  if (lifeGroup) world.remove(lifeGroup)
  lifeGroup = new THREE.Group(); world.add(lifeGroup)
  if (spores) { spores.points.geometry.dispose(); (spores.points.material as THREE.Material).dispose() }
  spores = makeSpores(hashSeed('spore:' + style.seed), isMobile() ? 28 : 64, A * 0.8, B * 0.7, topY, style.flora[0] ?? 0x9fe8ff)
  lifeGroup.add(spores.points)
  plotAnims.push((t) => spores?.update(t))
  const built = PLOTS.filter((p) => p.b && (props.live.buildings[p.b] ?? 0) > 0).length
  const nWalk = Math.min(14, 3 + built)
  const lane = (r: Road, f: number, off: number) => { const p = roadAt(r, f); return [p.x - Math.sin(p.ang) * off, p.z + Math.cos(p.ang) * off, p.ang] }
  for (let i = 0; i < nWalk; i++) {
    const r = ROADS[i % ROADS.length], w = walker(i % 2 ? 'astronautA' : 'astronautB', [0x7fe3ff, 0xffd76a, 0x7dffb0, 0xff8ae0][i % 4]); lifeGroup.add(w)
    const sp = 9000 + (i * 1300) % 7000, ph = (i * 0.37) % 1, off = i % 2 ? 0.22 : -0.22
    plotAnims.push((t) => {
      const k = ((t / sp) + ph) % 2, f = k < 1 ? k : 2 - k
      const [x, z, ang] = lane(r, f, off)
      w.position.set(x, topY(x, z) + 0.05 + Math.abs(Math.sin(t / 150 + i)) * 0.03, z)
      w.rotation.y = -ang + (k < 1 ? Math.PI / 2 : -Math.PI / 2)
    })
  }
  for (let i = 0; i < Math.min(3, 1 + Math.floor(built / 5)); i++) {
    const r = ROADS[i], rv = model('rover', 0xffd76a, 0.7); lifeGroup.add(rv)
    const sp = 14000 + i * 3000
    plotAnims.push((t) => {
      const k = ((t / sp) + i * 0.3) % 2, f = k < 1 ? k : 2 - k
      const [x, z, ang] = lane(r, f, k < 1 ? 0.2 : -0.2)
      rv.position.set(x, topY(x, z) + 0.05, z); rv.rotation.y = -ang + (k < 1 ? Math.PI / 2 : -Math.PI / 2)
    })
  }
  // Lieferdrohnen fliegen im Bogen zwischen gebauten Gebäuden hin und her
  const bPlots = PLOTS.filter((p) => p.b && (props.live.buildings[p.b] ?? 0) > 0)
  if (bPlots.length > 1) {
    for (let i = 0; i < (isMobile() ? 3 : 6); i++) {
      const a0 = bPlots[(i * 3) % bPlots.length], b0 = bPlots[(i * 3 + 4) % bPlots.length]
      if (a0 === b0) continue
      const d = new THREE.Mesh(FX.drone, FX.droneMat); d.userData.shared = true
      d.add(glowSprite(0x7fe3ff, 0.8, 0.5)); lifeGroup.add(d)
      const sp = 7000 + i * 900, ph = i * 0.23, yA = topY(a0.x, a0.z), yB = topY(b0.x, b0.z)
      const at3 = (f: number, o: THREE.Vector3) => o.set(a0.x + (b0.x - a0.x) * f, yA + (yB - yA) * f + 2.3 + Math.sin(f * Math.PI) * 0.9, a0.z + (b0.z - a0.z) * f)
      const nx = new THREE.Vector3()
      plotAnims.push((t) => {
        const k = ((t / sp) + ph) % 2, f = k < 1 ? k : 2 - k
        at3(f, d.position); at3(Math.min(1, Math.max(0, f + (k < 1 ? 0.03 : -0.03))), nx); d.lookAt(nx)
      })
    }
  }
  // Kleines Versorgungsschiff dockt regelmäßig an der Werft an und startet wieder
  const wf = PLOTS.find((p) => p.b === 'werft')
  if (wf && (props.live.buildings.werft ?? 0) > 0) {
    const sh = model('craft_speederA', 0xffd76a, 0.9); lifeGroup.add(sh)
    const wy = topY(wf.x, wf.z), far = new THREE.Vector3(wf.x - 14, wy + 9, wf.z + 12), pad = new THREE.Vector3(wf.x + 0.9, wy + 1.1, wf.z + 0.2)
    const h0 = Math.atan2(pad.x - far.x, pad.z - far.z), lamp = glowSprite(0x7fe3ff, 0, 1.1); lamp.position.y = -0.1; sh.add(lamp)
    plotAnims.push((t) => {
      const c = (t / 22000 + 0.3) % 1
      const e = c < 0.4 ? c / 0.4 : c < 0.6 ? 1 : 1 - (c - 0.6) / 0.4, sm = e * e * (3 - 2 * e)
      sh.position.lerpVectors(far, pad, sm)
      const tt = Math.min(1, Math.max(0, (c - 0.4) / 0.2)); sh.rotation.y = h0 + Math.PI * (tt * tt * (3 - 2 * tt))
      lamp.material.opacity = sm > 0.95 ? 0.5 + 0.3 * Math.sin(t / 180) : 0
    })
  }
  // Traktorstrahl: Felsbrocken aus dem All werden spiralförmig in das Gebäude gezogen
  const tk = PLOTS.find((p) => p.b === 'traktor')
  if (tk && (props.live.buildings.traktor ?? 0) > 0) {
    const ty0 = topY(tk.x, tk.z)
    const bm = new THREE.Mesh(FX.beam, new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
    bm.position.set(tk.x, ty0 + 3.6, tk.z); lifeGroup.add(bm)
    const rocks = Array.from({ length: 5 }, () => { const r = new THREE.Mesh(FX.rock, FX.rockMat); r.userData.shared = true; lifeGroup!.add(r); return r })
    plotAnims.push((t) => {
      ;(bm.material as THREE.MeshBasicMaterial).opacity = 0.12 + 0.05 * Math.sin(t / 400)
      rocks.forEach((r, i) => {
        const k = ((t / 4200) + i / 5) % 1, a = i * 1.3 + k * 5, rr = 0.7 * (1 - k) + 0.1
        r.position.set(tk.x + Math.cos(a) * rr, ty0 + 6.1 - k * 5, tk.z + Math.sin(a) * rr); r.scale.setScalar(1 - 0.7 * k); r.rotation.set(t / 500 + i, t / 700, 0)
      })
    })
  }
  // Kolossherz: Strahlkranz und Lichtfunken wachsen mit der Stufe, ab Stufe 10 steigt eine Lichtsäule auf
  const hp = PLOTS.find((p) => p.b === 'nervenzentrum'), hl = props.live.buildings.nervenzentrum ?? 0
  if (hp && hl > 0) {
    const hy = topY(hp.x, hp.z), hc = new THREE.Color().setHSL(props.hue / 360, 0.8, 0.65).getHex()
    const halo = glowSprite(hc, 0.5, 2.2 + hl * 0.08); halo.position.set(hp.x, hy + 2.4, hp.z); lifeGroup.add(halo)
    const motes = Array.from({ length: Math.min(14, 2 + hl) }, () => { const m = glowSprite(0xffffff, 0.9, 0.22); lifeGroup!.add(m); return m })
    let pil: THREE.Mesh | null = null
    if (hl >= 10) { pil = new THREE.Mesh(FX.pillar, new THREE.MeshBasicMaterial({ color: hc, transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); pil.position.set(hp.x, hy + 4.5, hp.z); lifeGroup.add(pil) }
    plotAnims.push((t) => {
      const b = 1 + 0.1 * Math.sin(t / 500); halo.scale.setScalar((2.2 + hl * 0.08) * b); halo.material.opacity = 0.4 + 0.15 * Math.sin(t / 700)
      motes.forEach((m, i) => { const a = t / (1800 + i * 90) + i * 2.4, r = 1.3 + (i % 3) * 0.35; m.position.set(hp.x + Math.cos(a) * r, hy + 1.2 + (i % 4) * 0.45 + Math.sin(a * 2) * 0.15, hp.z + Math.sin(a) * r) })
      if (pil) (pil.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.05 * Math.sin(t / 600)
    })
  }
  // Sturmregen: feine Streifen über der Stadt, nur sichtbar solange Sturm herrscht
  {
    const n = isMobile() ? 70 : RAIN_N
    const rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xbfd8ff, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }))
    rain.frustumCulled = false; rain.visible = false; lifeGroup.add(rain)
    plotAnims.push((t) => {
      rain.visible = !!props.storm
      if (!rain.visible) return
      for (let i = 0; i < n; i++) {
        const r = rainSeed[i], y = 9 - ((t * 0.014 * (0.8 + r.s * 0.4) + r.s * 9) % 9), x = r.x * A * 0.85, z = r.z * B * 1.2
        rainPos.set([x, y, z, x - 0.05, y + 0.4, z - 0.02], i * 6)
      }
      rainGeo.setDrawRange(0, n * 2); (rainGeo.attributes.position as THREE.BufferAttribute).needsUpdate = true
    })
  }
  // Eigene Flotte über der Stadt: Modelle nach der echten Zusammensetzung (klein, Kreuzer, Großschiff)
  const ships = props.live.ships as Partial<Record<string, number>>
  const cnt = (keys: string[]) => keys.reduce((a, k) => a + (ships[k] ?? 0), 0)
  const kinds: [string, number][] = [['ship_leviathan', cnt(['leviathan', 'tragwal'])], ['ship_lanze', cnt(['lanze', 'rochen'])], ['ship_jaeger', cnt(['jaeger', 'wespe', 'frachter'])]]
  const total = kinds.reduce((a, k) => a + k[1], 0)
  const n = Math.min(8, Math.ceil(Math.sqrt(total)))
  const pick: string[] = []
  for (const [k, c] of kinds) if (c > 0) pick.push(k)                       // jede vorhandene Klasse mindestens einmal
  while (pick.length < n) { const k = kinds.filter((x) => x[1] > 0).sort((a, b) => b[1] / (1 + pick.filter((p) => p === b[0]).length) - a[1] / (1 + pick.filter((p) => p === a[0]).length))[0]; if (!k) break; pick.push(k[0]) }
  const SIZE: Record<string, number> = { ship_jaeger: 1.1, ship_lanze: 1.9, ship_leviathan: 3.4 }
  for (let i = 0; i < Math.min(n, pick.length); i++) {
    const src = own.get(pick[i])
    let sh: THREE.Object3D
    if (src) { sh = ownShip(src, SIZE[pick[i]]) } else sh = model(i % 3 ? 'craft_speederA' : 'craft_racer', i % 2 ? 0x7fe3ff : 0xffb08a, 1.2)
    lifeGroup.add(sh)
    const rx = 18 + (i % 3) * 2, rz = 11 + (i % 2) * 2, sp = 26000 + i * 2500, off = i * 0.8, h = 6 + (i % 3) * 1.2
    plotAnims.push((t) => { const a = t / sp + off; sh.position.set(Math.cos(a) * rx, h + Math.sin(a * 3) * 0.4, Math.sin(a) * rz); sh.rotation.y = -a + Math.PI })
  }
}

/** Eigenes Schiffsmodell, Lackierung in der Kolossfarbe. */
let paintMat: THREE.MeshStandardMaterial | null = null
function ownShip(src: THREE.Object3D, len: number) {
  const o = src.clone(true)
  o.traverse((x) => {
    const m = x as THREE.Mesh
    if (!m.isMesh) return
    m.castShadow = true
    const mats = Array.isArray(m.material) ? m.material : [m.material]
    const out = mats.map((mt) => {
      if (mt.name !== 'SH_Paint') return mt
      if (!paintMat) { paintMat = (mt as THREE.MeshStandardMaterial).clone(); paintMat.color.setHSL(props.hue / 360, 0.65, 0.55) }
      return paintMat
    })
    m.material = Array.isArray(m.material) ? out : out[0]
  })
  const g = new THREE.Group(); g.add(o)
  const s = new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3())
  g.scale.setScalar(len / Math.max(s.x, s.z, 0.01))
  return g
}

let sky: Sky | null = null
let hemi: THREE.HemisphereLight | null = null
let envTex: THREE.Texture | null = null
/** Weiche Umgebung (einmal vorberechnet), nur für Metall und Glas der Gebäude (ownMat). Haut und Bauplätze bleiben ohne,
 *  weil sie fast das ganze Bild füllen und die Spiegelung dort auf schwachen Handys zu teuer wäre. */
function addReflections() {
  if (!renderer || envTex) return
  const pm = new THREE.PMREMGenerator(renderer)
  envTex = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose()
  for (const [key, m] of ownMatCache) reflect(key.split(':')[0], m)
}
function reflect(name: string, m: THREE.Material) {
  if (!(m instanceof THREE.MeshStandardMaterial) || !envTex || name === 'B_Rock' || name === 'B_Dark') return
  m.envMap = envTex; m.envMapIntensity = 0.45; m.needsUpdate = true
}
function makeBackdrop() {
  sky = createSky(scene, { hue: props.hue, radius: 150, mobile: window.innerWidth < 760, now: props.now })
  const planet = new THREE.Mesh(new THREE.SphereGeometry(14, 40, 20), new THREE.MeshStandardMaterial({ color: 0xb06a8a, emissive: 0x2a1838, roughness: 0.8 }))
  planet.position.set(-55, -35, -60); scene.add(planet)
  const pring = new THREE.Mesh(new THREE.RingGeometry(18, 26, 64), new THREE.MeshBasicMaterial({ color: 0xffd8c0, transparent: true, opacity: 0.3, side: THREE.DoubleSide }))
  pring.position.copy(planet.position); pring.rotation.set(1.25, 0.3, 0); scene.add(pring)
}

// ── Namensschilder ──
const tmpV = new THREE.Vector3()
let tagFrame = 0
function emitTags() {
  if (!host.value || !ready) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  const s = props.live
  const mini = dist > maxD * 0.62
  const slotFree = !s.queue || !s.queue2
  const out: CityTag[] = []
  for (const a of anchors) {
    a.obj.getWorldPosition(tmpV); tmpV.project(camera)
    if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.05 || Math.abs(tmpV.y) > 1.05) continue
    const x = Math.round(((tmpV.x + 1) / 2) * w), y = Math.round(((1 - tmpV.y) / 2) * h)
    if (a.lm) { out.push({ id: a.lm, x, y, lm: a.lm, level: 0, mini }); continue }
    const b = a.b!, { lv, q, lock } = roomState(b)
    let progress: number | undefined
    if (q) { const total = q.startAt ? q.finishAt - q.startAt : buildTime(q.building, q.level, s.buildings.nervenzentrum, s.genes); progress = Math.max(0, Math.min(1, 1 - (q.finishAt - props.now) / total)) }
    let up = false
    if (!lock && !q && slotFree && lv < buildingCap(b, s.buildings.nervenzentrum) && !missingRequirement(s, b, lv + 1)) { const c = cost(b, lv + 1); up = RESOURCE_KEYS.every((k) => s.res[k] >= c[k]) }
    out.push({ id: b, x, y, b, level: lv, progress, locked: lock || undefined, up, mini: mini || (!!lock && dist > maxD * 0.3) })
  }
  emit('tags', out.filter((t) => t.y > 64))
}

function readBaseSpace() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--base-space')) || 0 }
function resize() {
  if (!renderer || !host.value) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / Math.max(1, h)
  baseSpace = readBaseSpace()
  // Bild in den sichtbaren Bereich neben bzw. über dem Basisfenster schieben
  if (w > 760 && h > 520) camera.setViewOffset(w, h, -170, -20, w, h)
  else if (h <= 520) camera.setViewOffset(w, h, -w * 0.24, -10, w, h)
  else { const top = 150, bottom = baseSpace + 60; camera.setViewOffset(w, h, 0, (bottom - top) / 2, w, h) }
  // Für die Passform zählt nur der freie Bereich: Sichtfeld vorübergehend verkleinern
  const fx = w > 760 && h > 520 ? (w - 340) / w : h <= 520 ? 0.52 : 1
  const fy = w > 760 && h > 520 ? (h - 130) / h : h <= 520 ? (h - 60) / h : Math.max(0.25, (h - 150 - baseSpace - 60) / h)
  const fov = camera.fov, aspect = camera.aspect
  camera.clearViewOffset()
  camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * fy)); camera.aspect = aspect * fx / fy; camera.updateProjectionMatrix()
  maxD = fitDist(-A - 9, A + 1, -B - 1, B + 1, 2) * 1.02
  defaults = {
    city: fitDist(-12.5, 12.5, -5.5, 5.5),
    near: fitDist(-5.6, 5.6, -3, 3),
  }
  camera.fov = fov; camera.aspect = aspect
  if (w > 760 && h > 520) camera.setViewOffset(w, h, -170, -20, w, h)
  else if (h <= 520) camera.setViewOffset(w, h, -w * 0.24, -10, w, h)
  else { const top = 150, bottom = baseSpace + 60; camera.setViewOffset(w, h, 0, (bottom - top) / 2, w, h) }
  camera.updateProjectionMatrix()
  gdist = Math.min(maxD, Math.max(MIN_D, gdist))
}
let defaults = { city: 30, near: 18 }
/** Startausschnitt: Handy hoch zeigt das Kolossherz mit Nachbarn, sonst die ganze Stadt. */
function recenter() {
  if (!host.value) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  gx = 0; gz = 0; gyaw = YAW
  gdist = w <= 760 && h > 520 ? defaults.near : defaults.city
}
function zoom(dir: number) { gdist = Math.min(maxD, Math.max(MIN_D, gdist * (dir > 0 ? 0.75 : 1.33))) }
function rotate(dir: number) { gyaw += dir * Math.PI / 6 }
/** War die letzte Berührung ein Ziehen/Zoomen statt ein Antippen? */
const dragged = () => moved >= 6
defineExpose({ zoom, recenter, rotate, dragged, pointerDown: (e: PointerEvent) => pointerDown(e, true), wheel: (e: WheelEvent) => onWheel(e) })

function frame() {
  raf = requestAnimationFrame(frame)
  if (!renderer || document.hidden) return
  const t = performance.now()
  // Handy im Leerlauf (keine Geste, keine Kamerafahrt): 30 Bilder pro Sekunde reichen und sparen Akku
  if (!gate(t)) return
  lastDraw = t; fpsTick?.(t)
  if (++tagFrame % 30 === 0 && readBaseSpace() !== baseSpace) resize()
  if (flyT) {
    const k = Math.min(1, (t - flyT) / 3400), e = 1 - Math.pow(1 - k, 3)
    gdist = flyFrom.dist + (flyTo.dist - flyFrom.dist) * e; gyaw = flyFrom.yaw + (flyTo.yaw - flyFrom.yaw) * e
    if (k >= 1) flyT = 0
  }
  tx += (gx - tx) * 0.16; tz += (gz - tz) * 0.16; dist += (gdist - dist) * (flyT ? 0.5 : 0.16); yaw += (gyaw - yaw) * (flyT ? 0.5 : 0.2)
  camAt(tx, tz, dist)
  for (const f of anim) f(t)
  for (const f of plotAnims) f(t)
  for (let i = fxAnims.length - 1; i >= 0; i--) if (!fxAnims[i](t)) fxAnims.splice(i, 1)
  winterTick?.(t)
  skinMat.emissiveIntensity = props.storm ? 0.8 + Math.random() * 0.5 : 0.55
  sky?.update(t, camera, { storm: props.storm, now: props.now })
  // Tageslauf: das Umgebungslicht schwankt sanft (aus der Spielzeit)
  if (hemi && tagFrame % 30 === 0) {
    const nk0 = nightAt()
    hemi.intensity = 1.0 - 0.45 * nk0
    sun.intensity = 2.4 - 1.5 * nk0
    sun.color.copy(SUN_DAY).lerp(SUN_NIGHT, nk0)
    if (scene.background instanceof THREE.Color) scene.background.copy(DAY_BG).lerp(NIGHT_BG, nk0)
    // Fenster leuchten warm; Zusatzlichter nur, wenn die Leistung nicht auf sparsam steht
    for (const g of glassMats) { g.emissiveIntensity = 0.28 + 0.9 * nk0; g.emissive.copy(g.userData.base as THREE.Color).lerp(WIN_WARM, 0.7 * nk0) }
    const wantLights = nk0 > 0.05 && extraLightsAllowed()
    if (wantLights !== lightsOn) { lightsOn = wantLights; for (const l of warmLights) l.visible = wantLights }
    if (lightsOn) for (const l of warmLights) l.intensity = 22 * nk0
    // Tag/Nacht: Lampen, Bauplatten und Wege leuchten nachts etwas stärker
    const nk = nk0
    setNight(nk)
    for (const m of padMats.values()) m.disc.emissiveIntensity = 0.08 + 0.2 * nk
    if (roadMat) roadMat.emissiveIntensity = 0.32 + 0.3 * nk
    // Detailstufe: Zierrat nur in der Nähe zeigen (spart auf dem Handy Draw-Calls)
    const near = dist < (isMobile() ? 26 : 38)
    for (const d of decoGroups) d.visible = near
  }
  // Der Wal atmet: der Rücken hebt und senkt sich kaum merklich
  world.position.y = Math.sin(t / 2600) * 0.035
  renderer.render(scene, camera)
  if (tagFrame % 7 === 0) emitTags()
}

// Gesten: ein Finger/Maus = verschieben, zwei Finger = zoomen, drehen und verschieben,
// rechte Maustaste = drehen. Bewegungen laufen über window, damit auch Gesten auf Namensschildern greifen.
const pointers = new Map<number, { x: number; y: number }>()
const LONG_PRESS_MS = 450
let lpTimer = 0, longFired = false
let moved = 0, fromTag = false, twoPrev: { mx: number; my: number; len: number; ang: number } | null = null
function twoState() {
  const [p, q] = [...pointers.values()]
  return { mx: (p.x + q.x) / 2, my: (p.y + q.y) / 2, len: Math.max(1, Math.hypot(q.x - p.x, q.y - p.y)), ang: Math.atan2(q.y - p.y, q.x - p.x) }
}
function panBy(dx: number, dy: number) {
  if (!host.value) return
  const k = (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / host.value.clientHeight
  // Bildschirm-Achsen auf den Boden: rechts = (cos, -sin), hinten = (-sin, -cos)
  const rx = Math.cos(yaw), rz = -Math.sin(yaw), fx = -Math.sin(yaw), fz = -Math.cos(yaw)
  gx -= (dx * rx - dy * fx / Math.sin(PITCH)) * k; gz -= (dx * rz - dy * fz / Math.sin(PITCH)) * k
  gx = Math.min(A, Math.max(-A - 4, gx)); gz = Math.min(B, Math.max(-B, gz))
}
function pointerDown(e: PointerEvent, tag = false) {
  if (!pointers.size) { moved = 0; fromTag = tag; longFired = false; window.addEventListener('pointermove', pointerMove); window.addEventListener('pointerup', pointerUp); window.addEventListener('pointercancel', pointerUp)
    // Langes Druecken (p2): Schnellinfo statt Fenster
    if (!tag && (e.pointerType !== 'mouse' || e.button === 0)) {
      const sx = e.clientX, sy = e.clientY
      clearTimeout(lpTimer)
      lpTimer = window.setTimeout(() => {
        if (moved >= 6 || pointers.size !== 1) return
        const p = pickAt({ clientX: sx, clientY: sy } as PointerEvent)
        if (p?.b) { longFired = true; emit('quick', p.b, sx, sy) }
      }, LONG_PRESS_MS)
    }
  }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) { twoPrev = twoState(); moved = 99 }
}
function pointerMove(e: PointerEvent) {
  const prev = pointers.get(e.pointerId)
  if (!prev) return
  const cur = { x: e.clientX, y: e.clientY }
  pointers.set(e.pointerId, cur)
  if (pointers.size >= 2) {
    if (!twoPrev) { twoPrev = twoState(); return }
    const n = twoState()
    gdist = Math.min(maxD, Math.max(MIN_D, gdist * twoPrev.len / n.len))
    let da = n.ang - twoPrev.ang
    if (da > Math.PI) da -= 2 * Math.PI; else if (da < -Math.PI) da += 2 * Math.PI
    gyaw += da
    panBy(n.mx - twoPrev.mx, n.my - twoPrev.my)
    twoPrev = n
    return
  }
  const dx = cur.x - prev.x, dy = cur.y - prev.y
  moved += Math.abs(dx) + Math.abs(dy)
  if (e.pointerType === 'mouse' && (e.buttons & 2)) gyaw += dx * 0.008
  else panBy(dx, dy)
}
function pointerUp(e: PointerEvent) {
  if (!pointers.delete(e.pointerId)) return
  twoPrev = pointers.size >= 2 ? twoState() : null
  if (pointers.size) return
  clearTimeout(lpTimer)
  window.removeEventListener('pointermove', pointerMove); window.removeEventListener('pointerup', pointerUp); window.removeEventListener('pointercancel', pointerUp)
  if (longFired) { longFired = false; return }
  if (moved < 6 && !fromTag && e.type === 'pointerup') {
    const p = pickAt(e), now = performance.now()
    if (now - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 28) { focusAt(e, p?.at); lastTap = { t: 0, x: 0, y: 0 } } else lastTap = { t: now, x: e.clientX, y: e.clientY }
    if (p?.b) { if (p.at) selectPulse(p.at); emit('pick', p.b) } else if (p?.lm) emit('landmark', p.lm)
  }
}
function hover(e: PointerEvent) { if (e.pointerType === 'mouse' && !pointers.size && host.value) { const h = pickAt(e); host.value.style.cursor = h ? 'pointer' : 'grab'; hoverMark(h?.at ?? null) } }
function onWheel(e: WheelEvent) { e.preventDefault(); gdist = Math.min(maxD, Math.max(MIN_D, gdist * (1 + Math.max(-0.5, Math.min(0.5, e.deltaY * 0.0012))))) }
const ray = new THREE.Raycaster()
function pickAt(e: PointerEvent): { b?: BuildingKey; lm?: Landmark; at?: THREE.Vector3 } | null {
  if (!host.value) return null
  const r = host.value.getBoundingClientRect()
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
  const hit = ray.intersectObjects(pickables.map((p) => p.obj), false)[0]
  const p = hit ? pickables.find((x) => x.obj === hit.object) : null
  return p && hit ? { b: p.b, lm: p.lm, at: hit.object.getWorldPosition(new THREE.Vector3()) } : null
}
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
/** Doppeltipp: Kamera fährt auf die getippte Stelle und zoomt etwas heran. */
function focusAt(e: PointerEvent, at?: THREE.Vector3) {
  if (!host.value) return
  let x = at?.x, z = at?.z
  if (x === undefined || z === undefined) {
    const r = host.value.getBoundingClientRect()
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
    const g = ray.ray.intersectPlane(groundPlane, new THREE.Vector3())
    if (!g) return
    x = g.x; z = g.z
  }
  gx = Math.min(A, Math.max(-A - 4, x)); gz = Math.min(B, Math.max(-B, z))
  gdist = Math.min(maxD, Math.max(MIN_D, gdist * 0.62))
}
function plotNear(at: THREE.Vector3) {
  let best = PLOTS[0], d = 1e9
  for (const p of PLOTS) { const q = (p.x - at.x) ** 2 + (p.z - at.z) ** 2; if (q < d) { d = q; best = p } }
  return best
}
/** Vier goldene Eckklammern bleiben einige Sekunden um den gewählten Bauplatz stehen (bis zur nächsten Wahl). */
let selCleanup: (() => void) | null = null
function selectMark(at: THREE.Vector3) {
  selCleanup?.()
  const p = plotNear(at), g = new THREE.Group()
  const mat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  const geos: THREE.BufferGeometry[] = []
  for (let i = 0; i < 4; i++) {
    const geo = new THREE.RingGeometry(0.96, 1.06, 10, 1, i * Math.PI / 2 + 0.18, Math.PI / 2 - 0.36); geos.push(geo)
    const m = new THREE.Mesh(geo, mat); m.rotation.x = -Math.PI / 2; g.add(m)
  }
  g.position.set(p.x, topY(p.x, p.z) + 0.17, p.z); g.scale.setScalar(p.size * 0.68); world.add(g)
  let alive = true
  const t0 = performance.now()
  const end = () => { if (!alive) return; alive = false; world.remove(g); for (const d of geos) d.dispose(); mat.dispose() }
  selCleanup = end
  fxAnims.push((t) => {
    if (!alive) return false
    const k = (t - t0) / 8000
    if (k >= 1) { end(); if (selCleanup === end) selCleanup = null; return false }
    g.rotation.y = (t - t0) / 1800; g.scale.setScalar(p.size * (0.68 + 0.025 * Math.sin((t - t0) / 260)))
    mat.opacity = Math.min(1, (t - t0) / 150) * (k > 0.75 ? (1 - k) / 0.25 : 1) * 0.9
    return true
  })
}
/** Heller Ring unter dem Mauszeiger über einem Bauplatz. */
let hoverRing: THREE.Mesh | null = null
function hoverMark(at: THREE.Vector3 | null) {
  if (!at) { if (hoverRing) hoverRing.visible = false; return }
  if (!hoverRing) {
    hoverRing = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 48, 1), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }))
    hoverRing.rotation.x = -Math.PI / 2; world.add(hoverRing)
  }
  const p = plotNear(at)
  hoverRing.visible = true; hoverRing.scale.setScalar(p.size * 0.6); hoverRing.position.set(p.x, topY(p.x, p.z) + 0.16, p.z)
}
/** Kurzer Lichtring um das angetippte Gebäude. */
function selectPulse(at: THREE.Vector3) {
  selectMark(at)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 48), new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
  ring.rotation.x = Math.PI / 2; ring.position.set(at.x, 0.3, at.z); world.add(ring)
  const t0 = performance.now()
  fxAnims.push((t) => {
    const k = (t - t0) / 520
    if (k >= 1) { world.remove(ring); ring.geometry.dispose(); (ring.material as THREE.Material).dispose(); return false }
    ring.scale.setScalar(1.2 + k * 2.2); (ring.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85
    return true
  })
}

async function loadModels() {
  const loader = new GLTFLoader()
  // Eigene Modelle sind Draco-komprimiert; der Decoder (WASM) wird nur bei Bedarf geladen
  const draco = new DRACOLoader(); draco.setDecoderPath(import.meta.env.BASE_URL + 'draco/'); draco.setDecoderConfig({ type: 'wasm' })
  loader.setDRACOLoader(draco)
  const base = import.meta.env.BASE_URL + 'models/kenney/'
  const ownBase = import.meta.env.BASE_URL + 'models/kolossmark/'
  const ownJob = Promise.all(['kolossherz', 'koloss', 'gebaeude', 'ship_jaeger', 'ship_lanze', 'ship_leviathan'].map(async (n) => {
    try { const g = await loader.loadAsync(ownBase + n + '.glb'); g.scene.traverse((x) => { x.userData.shared = true
      // Leuchtfarben sättigen unter ACES sonst zu Weiß
      const m = (x as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined
      if (m?.emissive && m.emissiveIntensity > 0.9) m.emissiveIntensity = 0.9 }); own.set(n, g.scene) } catch { /* Ersatz: Bausatz-Modell */ }
  }))
  await Promise.all(FILES.map(async (n) => {
    try { const g = await loader.loadAsync(base + n + '.glb'); g.scene.traverse((x) => { x.userData.shared = true })
      // Kenney-Modelle liegen um (2, 0, 1.5) verschoben: auf den Ursprung setzen
      for (const ch of g.scene.children) { ch.position.x = 0; ch.position.z = 0 }
      lib.set(n, g.scene) } catch { /* fehlendes Modell: Platz bleibt leer */ }
  }))
  await ownJob
}

let ro: ResizeObserver | null = null
onMounted(async () => {
  try { renderer = new THREE.WebGLRenderer({ antialias: aaOk(), alpha: false, powerPreference: 'low-power' }) } catch { emit('failed'); return }
  const mobile = window.innerWidth <= 760 || window.innerHeight <= 520
  renderer.setPixelRatio(dprCap(2)); void mobile
  unguard = guardContext(renderer.domElement, () => emit('failed'))
  fpsTick = createFpsGuard(renderer)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.shadowMap.enabled = shadowsOk(); renderer.shadowMap.type = THREE.PCFSoftShadowMap
  host.value!.appendChild(renderer.domElement)
  // Nur in der Entwicklung: Zugriff für Messungen (Draw-Calls) in den Vorschau-Skripten
  if (import.meta.env.DEV) (window as unknown as { __city3d?: THREE.WebGLRenderer }).__city3d = renderer
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x05061a)
  if (import.meta.env.DEV) (window as unknown as { __city3dScene?: THREE.Scene }).__city3dScene = scene
  camera = new THREE.PerspectiveCamera(30, 1, 0.5, 600)
  hemi = new THREE.HemisphereLight(0xcfd8ff, 0x3a2a50, 0.9); scene.add(hemi)
  sun = new THREE.DirectionalLight(0xfff0d8, 2.4); sun.position.set(14, 26, 10); sun.castShadow = true
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048)
  Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 14, bottom: -14, near: 1, far: 70 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03
  scene.add(sun)
  const rim = new THREE.DirectionalLight(new THREE.Color().setHSL(props.hue / 360, 0.8, 0.65), 1.0); rim.position.set(-16, 8, -14); scene.add(rim)
  // v0.105 p2: warme Zusatzlichter fuer die Nacht (unsichtbar, bis es dunkel wird und die Leistung nicht auf sparsam steht)
  for (const [lx, ly, lz] of [[-9, 2.6, 1], [0, 3.2, 3], [9, 2.6, 1]]) { const wl = new THREE.PointLight(0xffb866, 0, 16, 2); wl.position.set(lx, ly, lz); wl.visible = false; scene.add(wl); warmLights.push(wl) }
  makeBackdrop()
  world = new THREE.Group(); scene.add(world)
  fogTex = radialTexture('rgba(235,230,255,0.95)')
  style = cityStyle(props.seed ?? auth.currentUser?.uid ?? 'gast' + Math.round(props.hue))
  makeBody(); makeRoads()
  ro = new ResizeObserver(() => resize()); ro.observe(host.value!)
  resize(); recenter(); tx = gx; tz = gz; dist = gdist
  raf = requestAnimationFrame(frame)
  // v0.105 p1: Tab versteckt oder Stadt nicht im Bild: Schleife anhalten statt leer zu drehen
  stopLoopWatch = watchLoop(host.value, () => { if (!raf) raf = requestAnimationFrame(frame) }, () => { cancelAnimationFrame(raf); raf = 0 })
  await loadModels()
  if (!renderer) return
  addOwnKoloss()
  ready = true
  rebuildPlots()
  // Spiegelungen erst nach dem ersten Aufbau berechnen, damit die Stadt nicht später erscheint
  setTimeout(addReflections, 1200)
  if (!sessionStorage.getItem('km-fly')) { sessionStorage.setItem('km-fly', '1'); startFly() }
})
watch(() => [PLOTS.map((p) => p.b ? props.live.buildings[p.b] : 0).join(), props.live.buildings.nervenzentrum, props.live.queue?.building, props.live.queue2?.building, props.live.queue?.finishAt, props.live.queue2?.finishAt].join('|'), () => rebuildPlots())
watch(() => Object.values(props.live.ships).reduce((a, b) => a + (b ?? 0), 0), () => { if (ready) rebuildPlots() })
// Sternenwinter beginnt/endet oder ein neues Licht wurde gefangen: nur die Lichterstadt neu aufbauen
watch(() => `${winterOn()}|${winterLitPlots(props.winterLights ?? 0, PLOTS.length)}`, () => { if (ready) makeWinter() })
onBeforeUnmount(() => {
  cancelAnimationFrame(raf); stopLoopWatch?.(); ro?.disconnect()
  window.removeEventListener('pointermove', pointerMove); window.removeEventListener('pointerup', pointerUp); window.removeEventListener('pointercancel', pointerUp)
  sky?.dispose(); sky = null
  clearWinter()
  disposeIndividual()
  if (spores) { spores.points.geometry.dispose(); (spores.points.material as THREE.Material).dispose(); spores = null }
  scene?.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.userData.shared) m.geometry?.dispose()
    const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
    for (const x of mats) { const mm = x as THREE.MeshStandardMaterial; mm.map?.dispose(); x.dispose() }
  })
  for (const m of tintCache.values()) m.dispose()
  fogTex?.dispose(); fogTex = null; sparkTex?.dispose(); sparkTex = null
  envTex?.dispose(); envTex = null
  unguard?.(); unguard = null; fpsTick = null
  const rr = renderer; renderer = null; rr?.domElement.remove(); releaseRenderer(rr)
})
</script>

<template>
  <div ref="host" class="c3d iso" @pointerdown="pointerDown($event)" @pointermove="hover" @wheel="onWheel" @contextmenu.prevent />
</template>

<style scoped>
.iso { position: absolute; inset: 0; cursor: grab; touch-action: none; background: #05061a; }
.iso :deep(canvas) { width: 100% !important; height: 100% !important; display: block; }
</style>
