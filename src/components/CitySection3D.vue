<script setup lang="ts">
// Stadt im Querschnitt: der Koloss von der Seite aufgeschnitten, Gebäude sind Räume auf vier Decks,
// in denen die Besatzung arbeitet. Feste Kamera: Ziehen verschiebt, Mausrad/zwei Finger zoomen weit heraus.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as THREE from 'three'
import { BUILDING_UNLOCK, BUILDINGS, buildTime, buildingCap, cost, missingRequirement, RESOURCE_KEYS, type BuildingKey, type PlayerState } from '../shared/economy'
import type { CityTag, Landmark } from '../view'
import { ACCENT, glow, makeBuilding as mkBuilding, std } from '../city3d/models'

const props = defineProps<{ live: PlayerState; hue: number; now: number; storm?: boolean }>()
const emit = defineEmits<{ pick: [b: BuildingKey]; landmark: [id: Landmark]; tags: [tags: CityTag[]]; failed: [] }>()
const host = ref<HTMLDivElement | null>(null)

// Raster: vier Decks mit je vier Räumen, in der Mitte der Aufzugsschacht
const DECKS: BuildingKey[][] = [
  ['erzbohrer', 'kristallsieb', 'nervenzentrum', 'plasmazapfer'],
  ['lager', 'genlabor', 'heilnest', 'sonar'],
  ['werft', 'hangar', 'replikator', 'traktor'],
  ['warpkern', 'subraum', 'deflektor', 'holokammer'],
]
const RW = 2.4, DH = 1.5, SW = 0.9
const COL_X = [-SW / 2 - RW * 1.5, -SW / 2 - RW / 2, SW / 2 + RW / 2, SW / 2 + RW * 1.5]
const DECK_Y = [2.25, 0.75, -0.75, -2.25]
const GRID_W = RW * 4 + SW, GRID_H = DH * 4
// Körperumriss (Seitenansicht): stumpfer Kopf rechts, Schwanz links
const A = 8.2, B = 5.3
function rimY(x: number, top: boolean) {
  const k = Math.max(0, 1 - Math.abs(x / A) ** (x > 0 ? 2.6 : 2))
  let y = B * Math.sqrt(k)
  if (x < 0) y *= 1 - 0.25 * (x / A) ** 2
  return top ? y : -y * 0.93
}
const TOWER_X = -2.4

let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene, camera: THREE.PerspectiveCamera, world: THREE.Group, rooms: THREE.Group
let skinMat: THREE.MeshPhysicalMaterial
let raf = 0
const anim: ((t: number) => void)[] = []
let roomAnims: ((t: number) => void)[] = []
const pickables: { obj: THREE.Object3D; b?: BuildingKey; lm?: Landmark }[] = []
const roomHits: { obj: THREE.Object3D; b: BuildingKey }[] = []
const lmAnchors: { obj: THREE.Object3D; lm: Landmark; dy: number }[] = []
const lamps: THREE.MeshBasicMaterial[] = []

// Kamera: Verschiebung (panX/panY) und Abstand
let panX = 0, panY = 0, targetX = 0, targetY = 0, dist = 20, targetDist = 20
let vis = { fx: 1, fy: 1 }, baseSpace = -1
const pointers = new Map<number, { x: number; y: number }>()
let pinchStart = 0, distStart = 20, dragging = false, moved = 0, lastX = 0, lastY = 0
const tanHalf = () => Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))
/** Abstand, bei dem ein Bereich W×H in den sichtbaren Teil des Bildschirms passt. */
const fitDist = (W: number, H: number) => Math.max(H / 2 / (tanHalf() * vis.fy), W / 2 / (tanHalf() * camera.aspect * vis.fx))
const maxDist = () => fitDist(25, 15.5) * 1.04
const MIN_DIST = 3.5
const clampPan = () => { targetX = Math.min(9.5, Math.max(-10, targetX)); targetY = Math.min(7, Math.max(-4.5, targetY)) }

/** Prozedurale Haut: Farbverlauf, Schuppenbänder, Leuchtadern. */
function skinTexture(hue: number) {
  const W = 512, H = 512
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  const grd = g.createLinearGradient(0, 0, 0, H)
  grd.addColorStop(0, `hsl(${hue},38%,30%)`); grd.addColorStop(0.5, `hsl(${hue},42%,22%)`); grd.addColorStop(1, `hsl(${(hue + 20) % 360},30%,14%)`)
  g.fillStyle = grd; g.fillRect(0, 0, W, H)
  g.globalAlpha = 0.16
  for (let y = 0; y < H; y += 12) { g.strokeStyle = y % 24 ? '#000' : `hsl(${hue},60%,62%)`; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x / 34 + y) * 4); g.stroke() }
  g.globalAlpha = 1
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(0.12, 0.12)
  return t
}
/** Wandpaneele für die Räume. */
function panelTexture() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160
  const g = c.getContext('2d')!
  const grd = g.createLinearGradient(0, 0, 0, 160); grd.addColorStop(0, '#2a3366'); grd.addColorStop(1, '#141a3a')
  g.fillStyle = grd; g.fillRect(0, 0, 256, 160)
  g.strokeStyle = 'rgba(170,190,255,0.22)'; g.lineWidth = 2
  for (let x = 0; x <= 256; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 160); g.stroke() }
  g.beginPath(); g.moveTo(0, 54); g.lineTo(256, 54); g.stroke()
  g.fillStyle = 'rgba(160,200,255,0.18)'
  for (let x = 8; x < 256; x += 64) g.fillRect(x, 66, 40, 4)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace
  return t
}
function radialTexture(inner: string) {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, inner); r.addColorStop(1, 'rgba(0,0,0,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

function roundedRect(x0: number, y0: number, x1: number, y1: number, r: number, path: THREE.Path) {
  path.moveTo(x0 + r, y0); path.lineTo(x1 - r, y0); path.quadraticCurveTo(x1, y0, x1, y0 + r)
  path.lineTo(x1, y1 - r); path.quadraticCurveTo(x1, y1, x1 - r, y1); path.lineTo(x0 + r, y1)
  path.quadraticCurveTo(x0, y1, x0, y1 - r); path.lineTo(x0, y0 + r); path.quadraticCurveTo(x0, y0, x0 + r, y0)
  return path
}

/** Körper mit Schnittfläche, Schwanz, Flosse, Auge, Leuchtpunkte. */
function makeBody() {
  const shape = new THREE.Shape()
  const N = 140
  for (let i = 0; i <= N; i++) {
    const th = (i / N) * Math.PI * 2, x = A * Math.cos(th), top = Math.sin(th) >= 0
    const y = rimY(x, top)
    if (i === 0) shape.moveTo(x, y); else shape.lineTo(x, y)
  }
  const hx = GRID_W / 2 + 0.2, hy = GRID_H / 2 + 0.2
  shape.holes.push(roundedRect(-hx, -hy, hx, hy, 0.45, new THREE.Path()))
  const geo = new THREE.ExtrudeGeometry(shape, { depth: 2.1, bevelEnabled: true, bevelThickness: 0.18, bevelSize: 0.18, bevelSegments: 4, curveSegments: 10 })
  skinMat = new THREE.MeshPhysicalMaterial({ map: skinTexture(props.hue), roughness: 0.42, clearcoat: 0.8, clearcoatRoughness: 0.3, emissive: new THREE.Color().setHSL(props.hue / 360, 0.6, 0.12), emissiveIntensity: 0.3 })
  const flesh = std(new THREE.Color().setHSL(((props.hue + 340) % 360) / 360, 0.45, 0.32).getHex(), new THREE.Color().setHSL(((props.hue + 340) % 360) / 360, 0.7, 0.2).getHex(), 0.5, { roughness: 0.7 })
  const body = new THREE.Mesh(geo, [skinMat, flesh]); body.position.z = -1.15
  world.add(body)
  // Leuchtende Schnittkante
  const rimCol = new THREE.Color().setHSL(((props.hue + 40) % 360) / 360, 1, 0.7).getHex()
  const pts = roundedRect(-hx - 0.05, -hy - 0.05, hx + 0.05, hy + 0.05, 0.5, new THREE.Path()).getPoints(12).map((p) => new THREE.Vector3(p.x, p.y, 1.14))
  const edge = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 200, 0.035, 6, true), glow(rimCol, 0.85))
  world.add(edge)
  anim.push((t) => { (edge.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.3 * Math.sin(t / 1100) })
  // Schwanz mit Fluke
  const tail = new THREE.Shape()
  tail.moveTo(-7.4, 1.6); tail.quadraticCurveTo(-9.4, 0.9, -10.6, 0.5); tail.quadraticCurveTo(-11.6, 2.4, -12.6, 3.4); tail.quadraticCurveTo(-12.0, 1.2, -11.5, 0)
  tail.quadraticCurveTo(-12.0, -1.2, -12.6, -3.2); tail.quadraticCurveTo(-11.5, -2.2, -10.6, -0.5); tail.quadraticCurveTo(-9.4, -0.9, -7.4, -1.6); tail.lineTo(-7.4, 1.6)
  const tailGeo = new THREE.ExtrudeGeometry(tail, { depth: 0.8, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3 })
  tailGeo.translate(7.4, 0, 0)
  const tailMesh = new THREE.Mesh(tailGeo, skinMat); const tailPivot = new THREE.Group(); tailPivot.position.set(-7.4, 0, -0.4); tailPivot.add(tailMesh); world.add(tailPivot)
  anim.push((t) => { tailPivot.rotation.z = Math.sin(t / 900) * 0.07 })
  // Brustflosse unter dem Kopf
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.7, 2.6, 3), skinMat); fin.scale.set(1, 1, 0.25)
  const finPivot = new THREE.Group(); finPivot.position.set(3.6, -4.3, 0.9); fin.position.y = -1.1; finPivot.add(fin); world.add(finPivot)
  anim.push((t) => { finPivot.rotation.z = -0.9 + Math.sin(t / 800) * 0.15 })
  // Auge und Kiemen
  const eyeCol = new THREE.Color().setHSL(((props.hue + 40) % 360) / 360, 1, 0.72).getHex()
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 20, 14), glow(eyeCol)); eye.scale.z = 0.4; eye.position.set(6.9, 1.2, 1.12); world.add(eye)
  const shine = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), glow(0xffffff)); shine.position.set(6.98, 1.3, 1.26); world.add(shine)
  for (let i = 0; i < 3; i++) {
    const gill = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.03, 6, 24, 1.1), glow(eyeCol, 0.5)); gill.rotation.z = Math.PI - 0.55; gill.position.set(6.4 + i * 0.28, -0.9, 1.12); world.add(gill)
  }
  // Leuchtpunkte entlang des Körpers
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 8, 6), glow(eyeCol, 0.8), 90)
  const m = new THREE.Matrix4(); let n = 0
  for (let i = 0; i < 90; i++) {
    const th = (i / 90) * Math.PI * 2, x = A * 0.94 * Math.cos(th), y = rimY(x, Math.sin(th) >= 0) * 0.86
    if (Math.abs(x) < hx + 0.25 && Math.abs(y) < hy + 0.25) continue
    m.setPosition(x, y, 1.13); dots.setMatrixAt(n++, m)
  }
  dots.count = n; world.add(dots)
  anim.push((t) => { (dots.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.4 * Math.sin(t / 700) })
  // Grate auf dem Rücken
  for (let i = 0; i < 9; i++) {
    const x = 1.2 + i * 0.75
    const sp = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.5, 4), skinMat); sp.position.set(x, rimY(x, true) + 0.12, 0); sp.rotation.z = -0.35; world.add(sp)
  }
}

/** Gerippe: Decks, Rippen, Aufzugsschacht. */
function makeFrame() {
  const bone = std(0xd8c9b2, 0x3a2a1a, 0.25, { roughness: 0.6 })
  const slab = std(0x353d66, 0x10142e, 0.4, { roughness: 0.45, metalness: 0.5 })
  for (const x of [-GRID_W / 2, -SW / 2 - RW, -SW / 2, SW / 2, SW / 2 + RW, GRID_W / 2]) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.14, GRID_H + 0.16, 2.1), bone); rib.position.set(x, 0, 0); world.add(rib)
  }
  for (let k = 0; k <= 4; k++) {
    const y = GRID_H / 2 - k * DH
    for (const s of [-1, 1]) {
      const sl = new THREE.Mesh(new THREE.BoxGeometry(RW * 2, 0.16, 2.1), slab); sl.position.set(s * (SW / 2 + RW), y, 0); world.add(sl)
    }
  }
  // Aufzug
  const back = new THREE.Mesh(new THREE.PlaneGeometry(SW, GRID_H), std(0x0e1230, 0x0a1a40, 0.5)); back.position.set(0, 0, -1); world.add(back)
  for (const x of [-0.3, 0.3]) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.03, GRID_H, 0.03), glow(0x7fe3ff, 0.7)); r.position.set(x, 0, -0.7); world.add(r) }
  const cab = new THREE.Group(); world.add(cab)
  const glass = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.95, 1.1), new THREE.MeshStandardMaterial({ color: 0x9fe8ff, emissive: 0x2a8ab8, emissiveIntensity: 0.4, transparent: true, opacity: 0.28, roughness: 0.1 }))
  glass.position.y = 0.48; cab.add(glass)
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.06, 1.12), glow(0x7fe3ff)); cab.add(frame)
  const top = frame.clone(); top.position.y = 0.95; cab.add(top)
  const rider = crewman(0x7fe3ff); rider.position.set(0, 0.03, 0.15); cab.add(rider)
  const floorY = (k: number) => DECK_Y[k] - DH / 2 + 0.08
  anim.push((t) => {
    const step = 4200, i = Math.floor(t / step), f = (t % step) / step
    const a = (i * 7) % 4, b = ((i + 1) * 7) % 4
    const e = f < 0.55 ? 0 : f > 0.9 ? 1 : (1 - Math.cos(((f - 0.55) / 0.35) * Math.PI)) / 2
    cab.position.y = floorY(a) + (floorY(b) - floorY(a)) * e
  })
}

/** Besatzungsmitglied: Anzug in Raumfarbe, Kopf, leuchtendes Visier. */
function crewman(color: number) {
  const g = new THREE.Group()
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.2, 4, 10), std(color, color, 0.22, { roughness: 0.5 })); body.position.y = 0.22; g.add(body)
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 14, 10), std(0xf3d9c4, 0x2a1a10, 0.2)); head.position.y = 0.5; g.add(head)
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.04, 0.04), glow(0x9fe8ff)); visor.position.set(0, 0.52, 0.085); g.add(visor)
  g.scale.setScalar(1.3)
  return g
}

const roomState = (b: BuildingKey) => {
  const s = props.live, lv = s.buildings[b] ?? 0
  const q = s.queue?.building === b ? s.queue : s.queue2?.building === b ? s.queue2 : null
  const lock = BUILDING_UNLOCK[b] && s.buildings.nervenzentrum < BUILDING_UNLOCK[b]! ? BUILDING_UNLOCK[b]! : 0
  return { lv, q, lock }
}

let wallTex: THREE.Texture | null = null
function disposeTree(o: THREE.Object3D) {
  o.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((y) => y.dispose()) })
}
function rebuildRooms() {
  if (rooms) { world.remove(rooms); disposeTree(rooms) }
  rooms = new THREE.Group(); world.add(rooms)
  roomAnims = []; roomHits.length = 0; lamps.length = 0
  pickables.length = 0
  DECKS.forEach((deck, k) => deck.forEach((b, c) => {
    const cx = COL_X[c], cy = DECK_Y[k], floor = cy - DH / 2 + 0.08
    const { lv, q, lock } = roomState(b)
    const acc = ACCENT[b]
    const room = new THREE.Group(); room.position.set(cx, 0, 0); rooms.add(room)
    // Rückwand
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(RW - 0.1, DH - 0.12), new THREE.MeshStandardMaterial({ map: wallTex!, color: lock ? 0x3a3550 : 0xffffff, emissive: acc, emissiveIntensity: lv ? 0.1 : 0.02, roughness: 0.6 }))
    wall.position.set(0, cy, -1); room.add(wall)
    // Deckenlampe und Leuchtkante am Boden
    const lampMat = glow(lock ? 0x3a3f63 : acc, lv || q ? 0.95 : 0.25); lamps.push(lampMat)
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(RW * 0.55, 0.05, 0.35), lampMat); lamp.position.set(0, cy + DH / 2 - 0.13, -0.25); room.add(lamp)
    const strip = new THREE.Mesh(new THREE.BoxGeometry(RW - 0.16, 0.035, 0.035), glow(lock ? 0x2a2f50 : acc, lv ? 0.9 : 0.3)); strip.position.set(0, floor + 0.02, 1.04); room.add(strip)
    if (lock) {
      // Noch nicht freigelegt: Gewebe füllt den Raum, davor ein Schloss
      const tissue = new THREE.Mesh(new THREE.BoxGeometry(RW - 0.14, DH - 0.18, 1.9), std(new THREE.Color().setHSL(((props.hue + 340) % 360) / 360, 0.35, 0.18).getHex(), 0x1a0a18, 0.4, { roughness: 0.9 }))
      tissue.position.set(0, cy, -0.05); room.add(tissue)
      const lockMat = glow(0x9aa2d0, 0.75)
      const lb = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.05), lockMat); lb.position.set(0, cy - 0.05, 0.93); room.add(lb)
      const sh = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.022, 6, 16, Math.PI), lockMat); sh.position.set(0, cy + 0.05, 0.93); room.add(sh)
    } else {
      // Konsole an der Wand
      const desk = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.32, 0.3), std(0x2a3160, 0x111633, 0.4, { metalness: 0.5 })); desk.position.set(-RW / 2 + 0.45, floor + 0.16, -0.7); room.add(desk)
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.22), glow(lv ? acc : 0x4a5288, 0.8)); scr.position.set(-RW / 2 + 0.45, floor + 0.55, -0.97); room.add(scr)
      roomAnims.push((t) => { (scr.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.3 * Math.sin(t / 500 + c + k * 2) })
      if (lv > 0) {
        const m = mkBuilding(b, lv, false, roomAnims, () => props.live)
        placeModel(m, room, cy, floor, lv)
      }
      if (q) {
        const holo = mkBuilding(b, lv + 1, true, roomAnims, () => props.live)
        placeModel(holo, room, cy, floor, lv + 1)
        const full = holo.scale.y
        const scaf = new THREE.Mesh(new THREE.BoxGeometry(RW * 0.62, DH - 0.35, 1.2, 3, 3, 2), new THREE.MeshBasicMaterial({ color: 0xffd76a, wireframe: true, transparent: true, opacity: 0.35 }))
        scaf.position.set(0.35, cy - 0.02, -0.3); room.add(scaf)
        const barBg = new THREE.Mesh(new THREE.BoxGeometry(RW - 0.5, 0.06, 0.04), glow(0x1a2148, 0.9)); barBg.position.set(0, floor + 0.12, 1.0); room.add(barBg)
        const bar = new THREE.Mesh(new THREE.BoxGeometry(RW - 0.5, 0.06, 0.05), glow(0x7fe3ff)); bar.position.copy(barBg.position); room.add(bar)
        const spark = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), glow(0xfff1c4)); room.add(spark)
        roomAnims.push((t) => {
          const total = q.startAt ? q.finishAt - q.startAt : buildTime(q.building, q.level, props.live.buildings.nervenzentrum, props.live.genes)
          const p = Math.max(0.03, Math.min(1, 1 - (q.finishAt - props.now) / total))
          holo.scale.y = full * p
          bar.scale.x = p; bar.position.x = -(RW - 0.5) * (1 - p) / 2
          spark.visible = Math.sin(t / 60) > 0.2
          spark.position.set(0.1 + Math.sin(t / 700) * 0.4, floor + 0.3 + Math.abs(Math.sin(t / 900)) * 0.5, 0.2)
        })
      }
      if (!lv && !q) {
        // Bauplatz: schwebendes Plus-Hologramm
        const plus = new THREE.Group()
        const pm = glow(0x9fe8ff, 0.55)
        plus.add(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.08), pm), new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.36, 0.08), pm))
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.015, 6, 32), pm); plus.add(ring)
        plus.position.set(0.3, cy, 0); room.add(plus)
        roomAnims.push((t) => { plus.rotation.y = Math.sin(t / 900) * 0.5; plus.position.y = cy + Math.sin(t / 700) * 0.05 })
      }
      // Besatzung: mehr Leute bei höherer Stufe, auf dem Bauplatz arbeiten zwei
      const crew = q ? 2 : lv ? Math.min(3, 1 + Math.floor(lv / 5)) : 0
      for (let i = 0; i < crew; i++) {
        const man = crewman(acc); room.add(man)
        const w = 0.35 + i * 0.13, ph = i * 2.1 + c + k * 1.7, range = RW / 2 - 0.35, z = 0.3 + i * 0.22
        roomAnims.push((t) => {
          const a = (t / 1000) * w + ph
          const x = Math.sin(a) * range, v = Math.cos(a)
          man.position.set(x, floor + Math.abs(Math.sin(t / 140 + i)) * 0.025 * Math.min(1, Math.abs(v) * 3), z)
          man.rotation.y = Math.abs(v) < 0.15 ? 0 : v > 0 ? 1.2 : -1.2
        })
      }
    }
    const hit = new THREE.Mesh(new THREE.BoxGeometry(RW - 0.1, DH - 0.1, 0.1), new THREE.MeshBasicMaterial({ visible: false }))
    hit.position.set(0, cy, 1.0); room.add(hit)
    pickables.push({ obj: hit, b }); roomHits.push({ obj: hit, b })
  }))
  for (const l of lmAnchors) pickables.push({ obj: l.obj, lm: l.lm })
}

/** Modell passend in den Raum setzen (Höhe und Breite begrenzt), leicht wachsend mit der Stufe. */
function placeModel(m: THREE.Group, room: THREE.Group, cy: number, floor: number, lv: number) {
  const box = new THREE.Box3().setFromObject(m), size = box.getSize(new THREE.Vector3())
  const s = Math.min(2.6, (DH - 0.5) / Math.max(0.05, size.y), (RW * 0.58) / Math.max(0.05, Math.max(size.x, size.z))) * (0.82 + Math.min(lv, 30) / 30 * 0.18)
  m.scale.setScalar(s)
  m.position.set(0.35, floor - box.min.y * s, -0.3)
  room.add(m)
  void cy
}

/** Leerenturm auf dem Rücken, Raumdock vor dem Kopf, Nomaden-Basar darüber. */
function makeLandmarks() {
  const hitBox = (lm: Landmark, w: number, h: number, parent: THREE.Object3D, y: number, dy: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w, w, h, 8), new THREE.MeshBasicMaterial({ visible: false })); m.position.y = y; parent.add(m)
    lmAnchors.push({ obj: m, lm, dy })
  }
  const tower = new THREE.Group(); tower.position.set(TOWER_X, rimY(TOWER_X, true) - 0.15, 0); world.add(tower)
  const vio = new THREE.MeshStandardMaterial({ color: 0x8a5cff, emissive: 0x6a3cff, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.9 })
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.42 - i * 0.055, 0.5 - i * 0.055, 0.45, 8), vio); seg.position.y = 0.22 + i * 0.47; tower.add(seg)
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.5 - i * 0.055, 0.02, 6, 32), glow(0xd2bcff)); band.rotation.x = Math.PI / 2; band.position.y = 0.46 + i * 0.47; tower.add(band)
  }
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), glow(0xf0e4ff)); crown.position.y = 3.2; tower.add(crown)
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.025, 8, 64), glow(0xb48cff, 0.8)); halo.position.y = 2.1; tower.add(halo)
  hitBox('turm', 0.6, 3.4, tower, 1.7, 1.2)
  anim.push((t) => { crown.rotation.y = t / 700; crown.position.y = 3.2 + Math.sin(t / 900) * 0.08; halo.rotation.x = Math.PI / 2 + Math.sin(t / 1600) * 0.4; halo.rotation.z = t / 2200 })

  const dock = new THREE.Group(); dock.position.set(10.0, 0.6, 0.2); world.add(dock)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.09, 12, 64), std(0x9fe8ff, 0x3aa8d8, 0.6, { metalness: 0.5 })); ring.rotation.y = 0.5; dock.add(ring)
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.02, 6, 64), glow(0x7fe3ff)); inner.rotation.y = 0.5; dock.add(inner)
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 8), std(0x6f86c8, 0x223366, 0.3)); arm.rotation.z = Math.PI / 2; arm.position.set(-1.6, -0.2, -0.2); dock.add(arm)
  const docked = new THREE.Group(); dock.add(docked)
  for (let i = 0; i < 6; i++) {
    const sh = shipMesh(i % 3 ? 0x9fe8ff : 0xffb08a); const a = (i / 6) * Math.PI * 2; sh.position.set(Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0.15); sh.rotation.z = a + Math.PI / 2; docked.add(sh)
  }
  hitBox('dock', 1.1, 2.2, dock, 0, 1.25)
  anim.push((t) => { docked.rotation.z = t / 4000; inner.scale.setScalar(1 + Math.sin(t / 500) * 0.04) })

  const bazaar = new THREE.Group(); bazaar.position.set(5.4, 6.9, 0.6); world.add(bazaar)
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.2, 6, 16), std(0x8a5a3a, 0x3a1a0a, 0.3)); hull.rotation.z = Math.PI / 2; bazaar.add(hull)
  const tent = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.64, 6), std(0xffb36a, 0xff8a3a, 0.45)); tent.position.y = 0.6; bazaar.add(tent)
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.18), new THREE.MeshBasicMaterial({ color: 0xff8ae0, side: THREE.DoubleSide })); flag.position.set(0.16, 1.1, 0); bazaar.add(flag)
  const lanterns: THREE.Mesh[] = []
  for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glow([0xffd76a, 0x7fe3ff, 0xff8ae0][i % 3])); l.position.set(-0.72 + i * 0.36, 0.1, 0.34); bazaar.add(l); lanterns.push(l) }
  hitBox('basar', 0.9, 1.6, bazaar, 0.2, 1.0)
  anim.push((t) => { bazaar.position.y = 6.9 + Math.sin(t / 1300) * 0.15; bazaar.rotation.y = Math.sin(t / 4000) * 0.25; flag.rotation.y = Math.sin(t / 300) * 0.4; lanterns.forEach((l, i) => l.scale.setScalar(0.8 + 0.4 * Math.abs(Math.sin(t / 600 + i)))) })
}

function shipMesh(color: number) {
  const g = new THREE.Group()
  const hull = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.36, 6), std(0xdfe6ff, color, 0.5, { metalness: 0.4 })); hull.rotation.z = -Math.PI / 2; g.add(hull)
  const wing = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.02, 0.3), std(0xaab4e0, 0x223366, 0.3)); wing.position.x = -0.05; g.add(wing)
  const jet = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), glow(color)); jet.position.x = -0.2; g.add(jet)
  return g
}

let shipsGroup: THREE.Group | null = null
let shipAnims: ((t: number) => void)[] = []
function rebuildShips() {
  if (shipsGroup) { world.remove(shipsGroup); disposeTree(shipsGroup) }
  shipsGroup = new THREE.Group(); world.add(shipsGroup); shipAnims = []
  const total = Object.values(props.live.ships).reduce((a, b) => a + (b ?? 0), 0)
  const n = Math.min(12, Math.ceil(Math.sqrt(total) * 1.5))
  for (let i = 0; i < n; i++) {
    const sh = shipMesh(i % 4 === 0 ? 0xffb08a : 0x7fe3ff); sh.scale.setScalar(1.4); shipsGroup.add(sh)
    const rx = 11 + (i % 3) * 0.8, ry = 6.2 + (i % 4) * 0.5, sp = 9000 + i * 700, off = i * 1.7, zz = i % 2 ? 2.4 : -2.6
    shipAnims.push((t) => {
      const a = t / sp + off
      sh.position.set(Math.cos(a) * rx - 0.5, Math.sin(a) * ry + 1, zz + Math.sin(a * 2) * 0.4)
      sh.rotation.z = a + Math.PI / 2
    })
  }
}

function makeBackdrop() {
  const geo = new THREE.BufferGeometry(), N = 1400, pts = new Float32Array(N * 3)
  for (let i = 0; i < N; i++) pts.set([(Math.random() - 0.5) * 220, (Math.random() - 0.5) * 140, -40 - Math.random() * 60], i * 3)
  geo.setAttribute('position', new THREE.BufferAttribute(pts, 3))
  scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 0.35, sizeAttenuation: true, transparent: true, opacity: 0.85 })))
  for (const [x, y, s, col] of [[-30, 18, 70, 'rgba(120,70,220,0.55)'], [34, -14, 80, 'rgba(30,110,200,0.5)'], [8, 30, 60, `hsla(${props.hue},80%,55%,0.35)`]] as [number, number, number, string][]) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTexture(col), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }))
    sp.position.set(x, y, -60); sp.scale.set(s, s, 1); scene.add(sp)
  }
  const planet = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.MeshStandardMaterial({ color: 0xb06a8a, emissive: 0x2a1838, roughness: 0.8 }))
  planet.position.set(-28, 16, -45); scene.add(planet)
  const pring = new THREE.Mesh(new THREE.RingGeometry(6.5, 9, 64), new THREE.MeshBasicMaterial({ color: 0xffd8c0, transparent: true, opacity: 0.3, side: THREE.DoubleSide }))
  pring.position.copy(planet.position); pring.rotation.set(1.25, 0.3, 0); scene.add(pring)
}

// ── Namensschilder ──
const tmpV = new THREE.Vector3()
let tagFrame = 0
function emitTags() {
  if (!host.value) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  const s = props.live
  const roomPx = (RW / (2 * dist * tanHalf())) * h
  const out: CityTag[] = []
  const project = (v: THREE.Vector3) => { v.project(camera); return v.z <= 1 && v.x > -1.05 && v.x < 1.05 && v.y > -1.05 && v.y < 1.05 ? { x: Math.round(((v.x + 1) / 2) * w), y: Math.round(((1 - v.y) / 2) * h) } : null }
  const slotFree = !s.queue || !s.queue2
  for (const r of roomHits) {
    const b = r.b, { lv, q, lock } = roomState(b)
    const mini = roomPx < 100
    r.obj.getWorldPosition(tmpV)
    if (!mini) { tmpV.x -= RW / 2 - 0.12; tmpV.y += DH / 2 - 0.14 }
    const p = project(tmpV)
    if (!p) continue
    let progress: number | undefined
    if (q) { const total = q.startAt ? q.finishAt - q.startAt : buildTime(q.building, q.level, s.buildings.nervenzentrum, s.genes); progress = Math.max(0, Math.min(1, 1 - (q.finishAt - props.now) / total)) }
    let up = false
    if (!lock && !q && slotFree && lv < buildingCap(b, s.buildings.nervenzentrum) && !missingRequirement(s, b, lv + 1)) {
      const c = cost(b, lv + 1); up = RESOURCE_KEYS.every((k) => s.res[k] >= c[k])
    }
    out.push({ id: b, ...p, b, level: lv, progress, locked: lock || undefined, up, mini })
  }
  for (const l of lmAnchors) {
    l.obj.getWorldPosition(tmpV); tmpV.y += l.dy
    const p = project(tmpV)
    if (p) out.push({ id: l.lm, ...p, lm: l.lm, level: 0 })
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
  // Sichtbarer Bereich neben bzw. über dem Basisfenster; die Stadt wird dort mittig gezeigt
  if (w > 760 && h > 520) { vis = { fx: (w - 340) / w, fy: (h - 130) / h }; camera.setViewOffset(w, h, -170, -10, w, h) }
  else if (h <= 520) { vis = { fx: 0.52, fy: (h - 60) / h }; camera.setViewOffset(w, h, -w * 0.24, -10, w, h) }
  else { const top = 150, bottom = baseSpace + 60; vis = { fx: 1, fy: Math.max(0.25, (h - top - bottom) / h) }; camera.setViewOffset(w, h, 0, (bottom - top) / 2, w, h) }
  camera.updateProjectionMatrix()
  targetDist = Math.min(maxDist(), Math.max(MIN_DIST, targetDist))
}
/** Startausschnitt: Handy hoch zeigt das Kolossherz mit Nachbarn, sonst das ganze Raster. */
function recenter() {
  if (!host.value) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  if (w <= 760 && h > 520) { targetX = 0; targetY = 0.6; targetDist = fitDist(11.4, 7) }
  else if (h <= 520) { targetX = 0; targetY = 0.8; targetDist = fitDist(11.6, 8) }
  else { targetX = -0.4; targetY = 1.6; targetDist = fitDist(17, 13.6) }
}
function zoom(dir: number) { targetDist = Math.min(maxDist(), Math.max(MIN_DIST, targetDist * (dir > 0 ? 0.75 : 1.33))) }
defineExpose({ zoom, recenter })

function frame() {
  raf = requestAnimationFrame(frame)
  if (!renderer || document.hidden) return
  const t = performance.now()
  if (++tagFrame % 30 === 0 && readBaseSpace() !== baseSpace) resize()
  panX += (targetX - panX) * 0.16; panY += (targetY - panY) * 0.16; dist += (targetDist - dist) * 0.16
  camera.position.set(panX, panY + dist * 0.05, dist)
  camera.lookAt(panX, panY, 0)
  world.position.y = Math.sin(t / 2200) * 0.08
  for (const f of anim) f(t)
  for (const f of roomAnims) f(t)
  for (const f of shipAnims) f(t)
  if (props.storm) for (const l of lamps) l.opacity = Math.random() > 0.08 ? 0.95 : 0.2
  renderer.render(scene, camera)
  if (tagFrame % 7 === 0) emitTags()
}

const pinchLen = () => { const p = [...pointers.values()]; return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) }
function pointerDown(e: PointerEvent) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) { pinchStart = pinchLen(); distStart = targetDist; moved = 99 }
  dragging = true; if (pointers.size === 1) moved = 0
  lastX = e.clientX; lastY = e.clientY; (e.target as HTMLElement).setPointerCapture?.(e.pointerId)
}
function pointerMove(e: PointerEvent) {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) { const l = pinchLen(); if (pinchStart > 0 && l > 0) targetDist = Math.min(maxDist(), Math.max(MIN_DIST, distStart * pinchStart / l)); return }
  if (dragging && host.value) {
    const dx = e.clientX - lastX, dy = e.clientY - lastY
    moved += Math.abs(dx) + Math.abs(dy)
    const k = (2 * dist * tanHalf()) / host.value.clientHeight
    targetX -= dx * k; targetY += dy * k; clampPan()
    lastX = e.clientX; lastY = e.clientY
  } else if (e.pointerType === 'mouse' && host.value) host.value.style.cursor = pickAt(e) ? 'pointer' : 'grab'
}
function pointerUp(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (pointers.size) return
  dragging = false
  if (moved < 6) {
    const p = pickAt(e)
    if (p?.b) emit('pick', p.b)
    else if (p?.lm) emit('landmark', p.lm)
  }
}
function onWheel(e: WheelEvent) {
  e.preventDefault()
  targetDist = Math.min(maxDist(), Math.max(MIN_DIST, targetDist * (1 + Math.max(-0.5, Math.min(0.5, e.deltaY * 0.0012)))))
}
const ray = new THREE.Raycaster()
function pickAt(e: PointerEvent): { b?: BuildingKey; lm?: Landmark } | null {
  if (!host.value) return null
  const r = host.value.getBoundingClientRect()
  ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera)
  const hit = ray.intersectObjects(pickables.map((p) => p.obj), false)[0]
  const p = hit ? pickables.find((x) => x.obj === hit.object) : null
  return p ? { b: p.b, lm: p.lm } : null
}

let ro: ResizeObserver | null = null
onMounted(() => {
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' }) } catch { emit('failed'); return }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  host.value!.appendChild(renderer.domElement)
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x04050c)
  camera = new THREE.PerspectiveCamera(28, 1, 0.5, 300)
  scene.add(new THREE.AmbientLight(0x6070b0, 0.85))
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.7); sun.position.set(6, 9, 12); scene.add(sun)
  const rim = new THREE.DirectionalLight(new THREE.Color().setHSL(props.hue / 360, 0.8, 0.6), 1.2); rim.position.set(-8, 3, -6); scene.add(rim)
  const fill = new THREE.DirectionalLight(0x9fb4ff, 0.5); fill.position.set(-4, -3, 8); scene.add(fill)
  makeBackdrop()
  world = new THREE.Group(); scene.add(world)
  wallTex = panelTexture()
  makeBody(); makeFrame(); makeLandmarks()
  rebuildRooms(); rebuildShips()
  ro = new ResizeObserver(() => resize()); ro.observe(host.value!)
  resize(); recenter(); panX = targetX; panY = targetY; dist = targetDist
  raf = requestAnimationFrame(frame)
})
watch(() => [DECKS.flat().map((b) => props.live.buildings[b]).join(), props.live.buildings.nervenzentrum, props.live.queue?.building, props.live.queue2?.building, props.live.queue?.finishAt, props.live.queue2?.finishAt].join('|'), () => rebuildRooms())
watch(() => Object.values(props.live.ships).reduce((a, b) => a + (b ?? 0), 0), () => rebuildShips())
onBeforeUnmount(() => {
  cancelAnimationFrame(raf); ro?.disconnect()
  scene?.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()) })
  renderer?.dispose(); renderer?.domElement.remove(); renderer = null
})
void BUILDINGS
</script>

<template>
  <div ref="host" class="c3d sect" @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerUp" @pointercancel="pointerUp" @wheel="onWheel" @contextmenu.prevent />
</template>

<style scoped>
.sect { position: absolute; inset: 0; cursor: grab; touch-action: none; background: #04050c; }
.sect :deep(canvas) { width: 100% !important; height: 100% !important; display: block; }
</style>
