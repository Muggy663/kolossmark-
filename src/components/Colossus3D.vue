<script setup lang="ts">
// 3D-Stadtansicht (Three.js, MIT): der eigene Koloss als drehbares Modell mit Gebäuden auf dem Rücken.
// Ziehen = drehen, Antippen eines Gebäudes = Karte in der Bauliste.
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { createFpsGuard, guardContext, releaseRenderer } from '../webgl'
import { makeGate, dprCap, aaOk } from '../powerSaver'
import { watchLoop } from '../r8loop'
import { createFreezer, type Freezer } from '../p1freeze'
const gate = makeGate()
import * as THREE from 'three'
import { buildTime, BUILDINGS, TECH_BUILDINGS, type BuildingKey, type PlayerState } from '../shared/economy'
import type { CityTag, Landmark } from '../view'
import { ACCENT, glow, makeBuilding as mkBuilding, std } from '../city3d/models'
import { createSky, type Sky } from '../skyBackdrop'
import { t as tl } from '../i18n'

// full = Stadtansicht im Vollbild: Ziehen verschiebt über den Rücken, Mausrad/zwei Finger zoomen, Namensschilder als Overlay
const props = defineProps<{ live: PlayerState; hue: number; now: number; storm?: boolean; full?: boolean }>()
const emit = defineEmits<{ pick: [b: BuildingKey]; landmark: [id: Landmark]; tags: [tags: CityTag[]]; failed: [] }>()
const LM_NAME: Record<Landmark, string> = { turm: 'Leerenturm', dock: 'Raumdock', basar: 'Nomaden-Basar' }
const host = ref<HTMLDivElement | null>(null)
const label = ref('')

const ORDER: BuildingKey[] = ['lager', 'erzbohrer', 'kristallsieb', 'genlabor', 'nervenzentrum', 'heilnest', 'plasmazapfer', 'werft', 'sonar']
const BODY_LEN = 3.4
const slotX = (i: number) => -2.5 + (i * 5.0) / (ORDER.length - 1)
// Sternenfahrer-Technik: zweite Reihe auf der Flanke, zwischen den Bauplätzen
const TECH_X: Partial<Record<BuildingKey, number>> = { traktor: -2.1875, replikator: -1.5625, deflektor: -0.9375, subraum: -0.3125, warpkern: 0.9375, holokammer: 1.5625, hangar: 2.1875, tresor: 0.3125 }
const TECH_Z = -0.42
/** Oberfläche bei (x, z) – der Rücken ist im Querschnitt eine Ellipse. */
const yAt = (x: number, z: number) => { const rz = 1.05 * taper(x) * Math.sqrt(Math.max(0, 1 - (x / BODY_LEN) ** 2)); return topAt(x) * Math.sqrt(Math.max(0, 1 - (z / Math.max(0.01, rz)) ** 2)) }
function slotPos(b: BuildingKey): [number, number] | null {
  const i = ORDER.indexOf(b)
  if (i >= 0) return [slotX(i), 0]
  const x = TECH_X[b]
  return x === undefined ? null : [x, TECH_Z]
}
const techVisible = (b: BuildingKey) => (props.live.buildings[b] ?? 0) > 0 || props.live.queue?.building === b || props.live.queue2?.building === b
/** Höhe der Rückenoberfläche bei x (passend zur Körperverformung). */
const topAt = (x: number) => 0.92 * Math.sqrt(Math.max(0, 1 - (x / BODY_LEN) ** 2)) * taper(x)
function taper(x: number) { return x < 0 ? 1 + (x / BODY_LEN) * 0.55 : 1 - (x / BODY_LEN) ** 4 * 0.2 }

let renderer: THREE.WebGLRenderer | null = null
let unguard: (() => void) | null = null, fpsTick: ((now: number) => void) | null = null
let scene: THREE.Scene, camera: THREE.PerspectiveCamera, root: THREE.Group, bodyMat: THREE.MeshStandardMaterial
let buildingsGroup: THREE.Group, shipsGroup: THREE.Group, rings: { m: THREE.Mesh; t: number }[] = []
let stopLoopWatch: (() => void) | null = null
let freezer: Freezer | null = null
let raf = 0, yaw = -0.5, pitch = 0.32, targetYaw = -0.5, dragging = false, lastX = 0, lastY = 0, moved = 0
const anim: ((t: number) => void)[] = []
const pickables: { obj: THREE.Object3D; b?: BuildingKey; lm?: Landmark }[] = []
/** Anker für Namensschilder: Gebäude-Plätze und Bauwerke */
const anchors: { obj: THREE.Object3D; b?: BuildingKey; lm?: Landmark; h: number }[] = []
let landmarkGroup: THREE.Group | null = null
// Vollbild-Kamera: Verschiebung entlang des Rückens, Abstand (Zoom)
let panX = 0, targetPanX = 0, camDist = 7, targetDist = 7
const pointers = new Map<number, { x: number; y: number }>()
let pinchStart = 0, distStart = 7


/** Prozedurale Hauttextur: Farbverlauf Rücken→Bauch, Schuppenstreifen, Leuchtflecken (Emissive-Map). */
function skinTexture(hue: number) {
  const W = 512, H = 256
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!
  const grd = g.createLinearGradient(0, 0, 0, H)
  grd.addColorStop(0, `hsl(${hue},30%,16%)`); grd.addColorStop(0.45, `hsl(${hue},40%,30%)`); grd.addColorStop(0.55, `hsl(${hue},42%,34%)`); grd.addColorStop(1, `hsl(${(hue + 20) % 360},25%,12%)`)
  g.fillStyle = grd; g.fillRect(0, 0, W, H)
  // Schuppenbänder
  g.globalAlpha = 0.18
  for (let y = 0; y < H; y += 9) { g.strokeStyle = y % 18 ? '#000' : `hsl(${hue},60%,60%)`; g.beginPath(); for (let x = 0; x <= W; x += 16) g.lineTo(x, y + Math.sin(x / 30 + y) * 3); g.stroke() }
  g.globalAlpha = 1
  const e = document.createElement('canvas'); e.width = W; e.height = H
  const eg = e.getContext('2d')!
  eg.fillStyle = '#000'; eg.fillRect(0, 0, W, H)
  // Leuchtflecken entlang zweier Linien und verstreut
  const col = `hsl(${(hue + 40) % 360},100%,70%)`
  for (let i = 0; i < 140; i++) {
    const line = i % 3
    const x = (i * 37) % W, y = line === 2 ? (i * 53) % H : H * (line ? 0.38 : 0.62) + Math.sin(i) * 6
    const r = line === 2 ? 1.5 : 2.6
    const rg = eg.createRadialGradient(x, y, 0, x, y, r * 3)
    rg.addColorStop(0, col); rg.addColorStop(1, 'transparent'); eg.fillStyle = rg
    eg.beginPath(); eg.arc(x, y, r * 3, 0, Math.PI * 2); eg.fill()
  }
  // Feine Adern
  eg.strokeStyle = `hsla(${(hue + 40) % 360},100%,65%,0.35)`; eg.lineWidth = 1.2
  for (let k = 0; k < 3; k++) { eg.beginPath(); for (let x = 0; x <= W; x += 8) eg.lineTo(x, H * (0.3 + k * 0.2) + Math.sin(x / 40 + k) * 8); eg.stroke() }
  // Bauchfurchen (wie bei Furchenwalen): feine Längsrillen im Bauchbereich, dazu schimmernde Lichtbänder entlang einzelner Rillen
  const bc = document.createElement('canvas'); bc.width = W; bc.height = H
  const bg = bc.getContext('2d')!
  bg.fillStyle = '#808080'; bg.fillRect(0, 0, W, H)
  for (let k = 0; k < 15; k++) {
    const y0 = H * (0.56 + k * 0.026), ph = k * 1.7
    bg.strokeStyle = k % 2 ? '#303030' : '#242424'; bg.lineWidth = 2.2
    bg.beginPath(); for (let x = 0; x <= W; x += 8) bg.lineTo(x, y0 + Math.sin(x / 55 + ph) * 2.2); bg.stroke()
    bg.strokeStyle = '#a8a8a8'; bg.lineWidth = 1.2
    bg.beginPath(); for (let x = 0; x <= W; x += 8) bg.lineTo(x, y0 + 3.2 + Math.sin(x / 55 + ph) * 2.2); bg.stroke()
    if (k % 4 === 1) {
      eg.strokeStyle = `hsla(${(hue + 40) % 360},100%,68%,0.28)`; eg.lineWidth = 1.6
      eg.beginPath(); for (let x = 0; x <= W; x += 8) eg.lineTo(x, y0 + 1.6 + Math.sin(x / 55 + ph) * 2.2); eg.stroke()
    }
  }
  // Narben und Hautfalten auf dem Rücken, dazu Leuchtpunkte in Dreiergruppen (wie Sternbilder)
  bg.strokeStyle = '#4a4a4a'; bg.lineWidth = 1.4
  for (let i = 0; i < 18; i++) { let x = (i * 97) % W, y = H * (0.12 + ((i * 41) % 36) / 100); bg.beginPath(); bg.moveTo(x, y); for (let j = 0; j < 4; j++) { x += 18 + (j * 7) % 11; y += Math.sin(i + j) * 4; bg.lineTo(x, y) } bg.stroke() }
  for (let i = 0; i < 12; i++) {
    const cx = (i * 211) % W, cy = H * (0.18 + ((i * 29) % 30) / 100)
    for (let j = 0; j < 3; j++) { const x = cx + j * 11, y = cy + Math.sin(j * 2 + i) * 7, rg = eg.createRadialGradient(x, y, 0, x, y, 7); rg.addColorStop(0, col); rg.addColorStop(1, 'transparent'); eg.fillStyle = rg; eg.beginPath(); eg.arc(x, y, 7, 0, Math.PI * 2); eg.fill() }
  }
  const color = new THREE.CanvasTexture(c); color.colorSpace = THREE.SRGBColorSpace
  const glow = new THREE.CanvasTexture(e); glow.colorSpace = THREE.SRGBColorSpace
  const bump = new THREE.CanvasTexture(bc)
  return { color, glow, bump }
}

function makeBody() {  const g = new THREE.SphereGeometry(1, 64, 32)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i) * BODY_LEN, y = pos.getY(i) * 0.92, z = pos.getZ(i) * 1.05
    const k = taper(x)
    y *= k; z *= k
    if (y < 0) y *= 0.8   // flacher Bauch
    pos.setXYZ(i, x, y, z)
  }
  g.computeVertexNormals()
  // Haut: glänzende Lackschicht (Clearcoat) und prozedurale Textur mit Hautmuster und Leuchtflecken
  const skin = skinTexture(props.hue)
  bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, map: skin.color, emissiveMap: skin.glow, bumpMap: skin.bump, bumpScale: 1.6, emissive: 0xffffff, emissiveIntensity: 0.9,
    roughness: 0.38, metalness: 0.1, clearcoat: 0.9, clearcoatRoughness: 0.25, sheen: 0.6,
    sheenColor: new THREE.Color().setHSL(((props.hue + 40) % 360) / 360, 0.9, 0.6),
  }) as unknown as THREE.MeshStandardMaterial
  const body = new THREE.Mesh(g, bodyMat)
  root.add(body)
  // Schwanzflosse
  const fin = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.2, 4), bodyMat)
  fin.scale.set(1, 1, 0.18); fin.rotation.z = Math.PI / 2; fin.position.set(-BODY_LEN - 0.35, 0.05, 0)
  root.add(fin)
  const fin2 = fin.clone(); fin2.rotation.x = Math.PI / 2; root.add(fin2)
  anim.push((t) => { const w = Math.sin(t / 650) * 0.25; fin.rotation.y = w; fin2.rotation.y = w })
  // Seitenflossen
  for (const s of [1, -1]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.35, 1.1, 3), bodyMat)
    f.scale.set(1, 1, 0.2); f.position.set(0.9, -0.45, s * 0.95); f.rotation.set(s * 1.1, 0, -0.6); root.add(f)
    anim.push((t) => { f.rotation.x = s * (1.1 + Math.sin(t / 700) * 0.25) })
  }
  // Augen
  for (const s of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 8), glow(new THREE.Color().setHSL(((props.hue + 40) % 360) / 360, 1, 0.75).getHex()))
    eye.position.set(BODY_LEN * 0.86, 0.12, s * 0.5); root.add(eye)
  }
  // Leuchtpunkte entlang der Flanken (Biolumineszenz)
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.03, 8, 6), glow(new THREE.Color().setHSL(((props.hue + 40) % 360) / 360, 1, 0.75).getHex()), 60)
  const m = new THREE.Matrix4()
  for (let i = 0; i < 60; i++) {
    const x = -2.8 + (i % 30) * 0.2, side = i < 30 ? 1 : -1
    const r = topAt(x) * 0.55
    m.setPosition(x, r * 0.4, side * (1.05 * taper(x) * Math.sqrt(Math.max(0, 1 - (x / BODY_LEN) ** 2)) * 0.97))
    dots.setMatrixAt(i, m)
  }
  root.add(dots)
  anim.push((t) => { (dots.material as THREE.MeshBasicMaterial).opacity = 0.6 + 0.4 * Math.sin(t / 700); (dots.material as THREE.MeshBasicMaterial).transparent = true })
}

/** Ein Gebäude als Gruppe primitiver Formen (Modelle in city3d/models.ts). */
const makeBuilding = (b: BuildingKey, level: number, holo = false) => mkBuilding(b, level, holo, anim, () => props.live)

function rebuildBuildings() {
  if (!buildingsGroup) return
  root.remove(buildingsGroup)
  buildingsGroup = new THREE.Group(); root.add(buildingsGroup)
  anim.length = baseAnims; pickables.length = 0; anchors.length = 0
  if (landmarkGroup) for (const ch of landmarkGroup.userData.hits as { obj: THREE.Object3D; lm: Landmark; h: number }[]) { pickables.push({ obj: ch.obj, lm: ch.lm }); anchors.push({ obj: ch.obj, lm: ch.lm, h: ch.h }) }
  const s = props.live
  const slots: BuildingKey[] = [...ORDER, ...[...TECH_BUILDINGS, 'hangar' as BuildingKey, 'tresor' as BuildingKey].filter(techVisible)]
  slots.forEach((b) => {
    const [x, z] = slotPos(b)!, y = yAt(x, z)
    const lv = s.buildings[b] ?? 0
    const slot = new THREE.Group(); slot.position.set(x, y - 0.03, z)
    if (z) { slot.rotation.x = -Math.asin(Math.min(0.6, Math.abs(z) * 0.9)) * Math.sign(z); slot.scale.setScalar(0.85) }
    // Leuchtplattform
    const pad = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.22, 32), glow(lv ? ACCENT[b] : 0x9fb4ff, lv ? 0.75 : 0.3))
    pad.rotation.x = -Math.PI / 2; pad.position.y = 0.01; slot.add(pad)
    const disc = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), glow(lv ? ACCENT[b] : 0x9fb4ff, 0.12)); disc.rotation.x = -Math.PI / 2; disc.position.y = 0.008; slot.add(disc)
    // Gebäude wächst mit der Stufe – bis es den Rücken überragt
    const scale = 1.15 + Math.min(lv, 30) * 0.07
    if (lv > 0) { const m = makeBuilding(b, lv); m.scale.setScalar(scale); slot.add(m) }
    const q = s.queue?.building === b ? s.queue : s.queue2?.building === b ? s.queue2 : null
    if (q) {
      const holo = makeBuilding(b, lv + 1, true); holo.scale.setScalar(1.15 + Math.min(lv + 1, 30) * 0.07); slot.add(holo)
      const scan = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.24, 32), glow(0x9fe8ff, 0.9)); scan.rotation.x = -Math.PI / 2; slot.add(scan)
      anim.push(() => {
        const total = q.startAt ? q.finishAt - q.startAt : buildTime(q.building, q.level, s.buildings.nervenzentrum, s.genes)
        const p = Math.max(0.03, Math.min(1, 1 - (q.finishAt - props.now) / total))
        holo.scale.y = (1.15 + Math.min(lv + 1, 30) * 0.07) * p
        scan.position.y = 0.75 * p * holo.scale.x
      })
    }
    // Unsichtbare Trefferfläche zum Antippen
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.9, 8), new THREE.MeshBasicMaterial({ visible: false }))
    hit.position.y = 0.4; slot.add(hit); pickables.push({ obj: hit, b })
    if (lv > 0 || q) anchors.push({ obj: slot, b, h: 0.55 + Math.min(lv, 30) * 0.035 })
    buildingsGroup.add(slot)
  })
}

function rebuildShips() {
  root.remove(shipsGroup); shipsGroup = new THREE.Group(); root.add(shipsGroup)
  const s = props.live.ships
  const n = Math.min(14, (s.jaeger ?? 0) + (s.lanze ?? 0) + (s.frachter ?? 0) + (s.wespe ?? 0) + (s.rochen ?? 0) + (s.tragwal ?? 0) + (s.leviathan ?? 0))
  for (let i = 0; i < n; i++) {
    const ship = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 6), glow(i % 4 === 0 ? 0xffb08a : 0x9fe8ff))
    ship.rotation.z = -Math.PI / 2
    const holder = new THREE.Group(); holder.add(ship); shipsGroup.add(holder)
    const r = 3.6 + (i % 3) * 0.35, h = 1.3 + (i % 4) * 0.18, sp = 5200 + i * 260, off = i * 1.3
    anim.push((t) => { const a = t / sp + off; holder.position.set(Math.cos(a) * r, h + Math.sin(a * 2) * 0.1, Math.sin(a) * r * 0.55); holder.rotation.y = -a })
  }
}
let baseAnims = 0

/** Leerenturm, Raumdock und Nomaden-Basar schweben um den Koloss. */
function makeLandmarks() {
  const g = new THREE.Group(); root.add(g); landmarkGroup = g
  const hits: { obj: THREE.Object3D; lm: Landmark; h: number }[] = []
  const hitBox = (lm: Landmark, w: number, hgt: number, parent: THREE.Object3D, y = hgt / 2) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(w, w, hgt, 8), new THREE.MeshBasicMaterial({ visible: false })); m.position.y = y; parent.add(m)
    const top = new THREE.Object3D(); top.position.y = 0; parent.add(top)
    hits.push({ obj: m, lm, h: hgt / 2 + 0.12 })
  }
  // Leerenturm: schwebende Spitze aus violettem Glas über der Schwanzflosse
  const tower = new THREE.Group(); tower.position.set(-3.6, 0.6, -0.15); g.add(tower)
  const vio = new THREE.MeshStandardMaterial({ color: 0x8a5cff, emissive: 0x6a3cff, emissiveIntensity: 0.55, roughness: 0.15, metalness: 0.3, transparent: true, opacity: 0.85 })
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.22 - i * 0.035, 0.26 - i * 0.035, 0.32, 8), vio)
    seg.position.y = 0.16 + i * 0.34; tower.add(seg)
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.27 - i * 0.035, 0.012, 6, 32), glow(0xd2bcff)); band.rotation.x = Math.PI / 2; band.position.y = 0.33 + i * 0.34; tower.add(band)
  }
  const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glow(0xf0e4ff)); crown.position.y = 1.95; tower.add(crown)
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.015, 8, 64), glow(0xb48cff, 0.8)); halo.position.y = 1.2; tower.add(halo)
  const tlight = new THREE.PointLight(0x9a6cff, 1.4, 3); tlight.position.y = 1.7; tower.add(tlight)
  hitBox('turm', 0.35, 2.2, tower, 1.0)
  anim.push((t) => { crown.rotation.y = t / 700; crown.position.y = 1.95 + Math.sin(t / 900) * 0.05; halo.rotation.x = Math.PI / 2 + Math.sin(t / 1600) * 0.4; halo.rotation.z = t / 2200; tower.position.y = 0.55 + Math.sin(t / 1400) * 0.04 })
  // Raumdock: Andockring vor dem Kopf, an dem kleine Schiffe liegen
  const dock = new THREE.Group(); dock.position.set(2.05, 0.8, 1.35); g.add(dock)
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.05, 10, 48), std(0x9fe8ff, 0x3aa8d8, 0.6)); ring.rotation.y = Math.PI / 2; dock.add(ring)
  const inner = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.012, 6, 48), glow(0x7fe3ff)); inner.rotation.y = Math.PI / 2; dock.add(inner)
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 8), std(0x6f86c8, 0x223366, 0.3)); arm.rotation.z = Math.PI / 2.6; arm.position.set(-0.32, -0.42, -0.2); dock.add(arm)
  const docked = new THREE.Group(); dock.add(docked)
  for (let i = 0; i < 6; i++) {
    const sh = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 6), glow(i % 3 ? 0x9fe8ff : 0xffb08a)); sh.rotation.z = -Math.PI / 2
    const a = (i / 6) * Math.PI * 2; sh.position.set(0, Math.cos(a) * 0.45, Math.sin(a) * 0.45); docked.add(sh)
  }
  hitBox('dock', 0.5, 1.0, dock, 0)
  anim.push((t) => { docked.rotation.x = t / 3000; inner.scale.setScalar(1 + Math.sin(t / 500) * 0.04) })
  // Nomaden-Basar: Handelsschiff mit Laternen, schwebt neben der Flanke
  const bazaar = new THREE.Group(); bazaar.position.set(1.1, 1.75, 1.55); g.add(bazaar)
  const hull = new THREE.Mesh(new THREE.CapsuleGeometry(0.16, 0.6, 6, 16), std(0x8a5a3a, 0x3a1a0a, 0.3)); hull.rotation.z = Math.PI / 2; bazaar.add(hull)
  const tent = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.32, 6), std(0xffb36a, 0xff8a3a, 0.45)); tent.position.y = 0.3; bazaar.add(tent)
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.09), new THREE.MeshBasicMaterial({ color: 0xff8ae0, side: THREE.DoubleSide })); flag.position.set(0.08, 0.55, 0); bazaar.add(flag)
  const lanterns: THREE.Mesh[] = []
  for (let i = 0; i < 5; i++) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), glow([0xffd76a, 0x7fe3ff, 0xff8ae0][i % 3])); l.position.set(-0.36 + i * 0.18, 0.05, 0.17); bazaar.add(l); lanterns.push(l) }
  const blight = new THREE.PointLight(0xffb36a, 1, 2.2); blight.position.y = 0.4; bazaar.add(blight)
  hitBox('basar', 0.45, 0.8, bazaar, 0.1)
  anim.push((t) => { bazaar.position.y = 1.75 + Math.sin(t / 1300) * 0.08; bazaar.rotation.y = Math.sin(t / 4000) * 0.25; flag.rotation.y = Math.sin(t / 300) * 0.4; lanterns.forEach((l, i) => l.scale.setScalar(0.8 + 0.4 * Math.abs(Math.sin(t / 600 + i)))) })
  g.userData.hits = hits
}

/** Namensschilder: Bildschirmposition der Anker (etwa 8× pro Sekunde). */
const tmpV = new THREE.Vector3()
let tagFrame = 0
function emitTags() {
  if (!host.value) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  const s = props.live
  const out: CityTag[] = []
  for (const a of anchors) {
    a.obj.getWorldPosition(tmpV); tmpV.y += a.h
    tmpV.project(camera)
    if (tmpV.z > 1 || tmpV.x < -1.1 || tmpV.x > 1.1 || tmpV.y < -1.1 || tmpV.y > 1.1) continue
    const q = a.b ? (s.queue?.building === a.b ? s.queue : s.queue2?.building === a.b ? s.queue2 : null) : null
    let progress: number | undefined
    if (q && a.b) { const total = q.startAt ? q.finishAt - q.startAt : buildTime(q.building, q.level, s.buildings.nervenzentrum, s.genes); progress = Math.max(0, Math.min(1, 1 - (q.finishAt - props.now) / total)) }
    out.push({ id: a.b ?? a.lm!, x: Math.round(((tmpV.x + 1) / 2) * w), y: Math.round(((1 - tmpV.y) / 2) * h), b: a.b, lm: a.lm, level: a.b ? s.buildings[a.b] ?? 0 : 0, progress })
  }
  // Schilder entzerren: überlappende nach oben schieben (vorne liegende zuerst)
  out.sort((p, q) => q.y - p.y)
  const placed: { x: number; y: number; w: number }[] = []
  for (const t of out) {
    const w = (t.b ? BUILDINGS[t.b].name.length * 6.6 + 40 : LM_NAME[t.lm!].length * 6.6 + 22) + 6
    for (let k = 0; k < 4 && placed.some((p) => Math.abs(p.x - t.x) < (p.w + w) / 2 && Math.abs(p.y - t.y) < 22); k++) t.y -= 22
    placed.push({ x: t.x, y: t.y, w })
  }
  emit('tags', out.filter((t) => t.y > 64))
}
/** Vollbild: Kamera um 45° drehen bzw. zur Mitte zurück. */
function rotate(dir: number) { targetYaw += dir * Math.PI / 4; freezer?.thaw() }
function recenter() { targetPanX = 0; targetYaw = 0; targetDist = defaultDist(); freezer?.thaw() }
const defaultDist = () => (camera && camera.aspect < 1 ? 7.6 : 10.8)

function celebrate(b: BuildingKey) {
  freezer?.thaw()
  const p = slotPos(b)
  if (!p || !scene) return
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 48), glow(ACCENT[b], 1))
  ring.rotation.x = -Math.PI / 2; ring.position.set(p[0], yAt(p[0], p[1]) + 0.05, p[1])
  root.add(ring); rings.push({ m: ring, t: performance.now() })
}
function startBuild(_b: BuildingKey) { /* Das Hologramm erscheint über den Spielstand */ }
defineExpose({ celebrate, startBuild, rotate, recenter })

function resize() {
  if (!renderer || !host.value) return
  const w = host.value.clientWidth, h = host.value.clientHeight
  renderer.setSize(w, h, false)
  camera.aspect = w / Math.max(1, h)
  if (props.full && w > 760 && h > 520) camera.setViewOffset(w, h, -235, 0, w, h); else camera.clearViewOffset()
  camera.updateProjectionMatrix()
}

let sky: Sky | null = null
function frame() {
  raf = requestAnimationFrame(frame)
  if (!renderer || !gate(performance.now())) return
  const t = performance.now()
  fpsTick?.(t)
  if (!dragging && !props.full) targetYaw += Math.sin(t / 9000) * 0.0006
  yaw += (targetYaw - yaw) * 0.08
  if (props.full) {
    panX += (targetPanX - panX) * 0.14; camDist += (targetDist - camDist) * 0.14
    camera.position.set(panX + Math.sin(yaw) * Math.cos(pitch) * camDist, Math.sin(pitch) * camDist + 0.5, Math.cos(yaw) * Math.cos(pitch) * camDist)
    camera.lookAt(panX, 0.55, 0)
  } else {
    // Abstand passend zum Seitenverhältnis, damit der ganze Koloss ins Bild passt
    const dist = 9.5 / Math.min(1.25, Math.max(0.7, camera.aspect / 1.6))
    camera.position.set(Math.sin(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + 0.4, Math.cos(yaw) * Math.cos(pitch) * dist)
    camera.lookAt(-0.2, 0.35, 0)
  }
  root.position.y = Math.sin(t / 1800) * 0.05
  root.rotation.z = Math.sin(t / 2600) * 0.02
  for (const f of anim) f(t)
  rings = rings.filter((r) => {
    const k = (t - r.t) / 1000
    r.m.scale.setScalar(1 + k * 6); (r.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 1 - k)
    if (k >= 1) { root.remove(r.m); return false }
    return true
  })
  bodyMat.emissiveIntensity = props.storm ? 1.2 + Math.random() * 0.6 : 0.6
  sky?.update(t, camera, { storm: props.storm, now: props.now })
  renderer.render(scene, camera)
  if (props.full && ++tagFrame % 7 === 0) emitTags()
  freezer?.onFrame()
}

const pinchLen = () => { const p = [...pointers.values()]; return p.length < 2 ? 0 : Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) }
function pointerDown(e: PointerEvent) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pointers.size === 2) { pinchStart = pinchLen(); distStart = targetDist; moved = 99 }
  dragging = true; if (pointers.size === 1) moved = 0; lastX = e.clientX; lastY = e.clientY; (e.target as HTMLElement).setPointerCapture?.(e.pointerId)
}
function pointerMove(e: PointerEvent) {
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (props.full && pointers.size === 2) { const l = pinchLen(); if (pinchStart > 0 && l > 0) targetDist = Math.min(12, Math.max(3.4, distStart * pinchStart / l)); return }
  if (dragging) {
    const dx = e.clientX - lastX, dy = e.clientY - lastY
    moved += Math.abs(dx) + Math.abs(dy)
    if (props.full && !e.shiftKey && e.buttons !== 2) {
      targetPanX = Math.min(4.6, Math.max(-4.6, targetPanX - dx * 0.0016 * camDist))
      pitch = Math.min(1.0, Math.max(0.12, pitch + dy * 0.003))
    } else { targetYaw -= dx * 0.008; pitch = Math.min(0.9, Math.max(0.05, pitch + dy * 0.004)) }
    lastX = e.clientX; lastY = e.clientY
  } else if (e.pointerType === 'mouse') {
    const p = pickAt(e)
    label.value = props.full ? '' : p?.b ? `${tl(BUILDINGS[p.b].name)} · ${tl(`Stufe ${props.live.buildings[p.b] ?? 0}`)}` : ''
    if (host.value) host.value.style.cursor = p ? 'pointer' : 'grab'
  }
}
function pointerUp(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (pointers.size) return
  dragging = false
  if (moved < 6) {
    const p = pickAt(e)
    if (p?.b) { if (!props.full) label.value = `${tl(BUILDINGS[p.b].name)} · ${tl(`Stufe ${props.live.buildings[p.b] ?? 0}`)}`; emit('pick', p.b); celebrateSoft(p.b) }
    else if (p?.lm) emit('landmark', p.lm)
  }
}
function onWheel(e: WheelEvent) {
  if (!props.full) return
  e.preventDefault()
  targetDist = Math.min(12, Math.max(3.4, targetDist * (1 + e.deltaY * 0.0012)))
}
void LM_NAME
function celebrateSoft(b: BuildingKey) { const p = slotPos(b); if (p) { const r = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.25, 48), glow(0xffffff, 0.8)); r.rotation.x = -Math.PI / 2; r.position.set(p[0], yAt(p[0], p[1]) + 0.02, p[1]); root.add(r); rings.push({ m: r, t: performance.now() }) } }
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
  try {
    renderer = new THREE.WebGLRenderer({ antialias: aaOk(), alpha: false, powerPreference: 'low-power' })
  } catch { emit('failed'); return }
  renderer.setPixelRatio(dprCap(2))
  unguard = guardContext(renderer.domElement, () => emit('failed')); fpsTick = createFpsGuard(renderer)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  host.value!.appendChild(renderer.domElement)
  scene = new THREE.Scene()
  scene.background = new THREE.Color(0x04050c)
  scene.fog = new THREE.Fog(0x04050c, 9, 22)
  camera = new THREE.PerspectiveCamera(32, 2, 0.1, 100)
  // Licht: warme Sonne, kühles Gegenlicht in Kolossfarbe, sanftes Umgebungslicht
  scene.add(new THREE.AmbientLight(0x5060a0, 0.7))
  const sun = new THREE.DirectionalLight(0xffe2b0, 1.8); sun.position.set(4, 5, 3); scene.add(sun)
  const rim = new THREE.DirectionalLight(new THREE.Color().setHSL(props.hue / 360, 0.8, 0.6), 1.6); rim.position.set(-5, 2, -4); scene.add(rim)
  // Sterne und ferner Ringplanet
  sky = createSky(scene, { hue: props.hue, radius: 30, mobile: window.innerWidth < 760, now: props.now })
  const planet = new THREE.Mesh(new THREE.SphereGeometry(1.4, 32, 16), new THREE.MeshStandardMaterial({ color: 0xb06a8a, emissive: 0x2a1838, roughness: 0.8 }))
  planet.position.set(-9, 4, -14); scene.add(planet)
  const pring = new THREE.Mesh(new THREE.RingGeometry(1.9, 2.6, 48), new THREE.MeshBasicMaterial({ color: 0xffd8c0, transparent: true, opacity: 0.35, side: THREE.DoubleSide }))
  pring.position.copy(planet.position); pring.rotation.set(1.2, 0.3, 0); scene.add(pring)
  root = new THREE.Group(); scene.add(root)
  makeBody()
  if (props.full) makeLandmarks()
  baseAnims = anim.length
  buildingsGroup = new THREE.Group(); root.add(buildingsGroup)
  shipsGroup = new THREE.Group(); root.add(shipsGroup)
  rebuildBuildings(); rebuildShips()
  ro = new ResizeObserver(resize); ro.observe(host.value!)
  resize()
  if (props.full) { yaw = targetYaw = 0; pitch = 0.58; camDist = targetDist = defaultDist() }
  freezer = createFreezer({ host: host.value!, canvas: renderer.domElement, enabled: () => !props.storm, resume: () => { if (!raf) raf = requestAnimationFrame(frame) }, pause: () => { cancelAnimationFrame(raf); raf = 0 } })
  raf = requestAnimationFrame(frame)
  stopLoopWatch = watchLoop(host.value, () => { if (!raf) raf = requestAnimationFrame(frame) }, () => { cancelAnimationFrame(raf); raf = 0 })
})
// Neu aufbauen, wenn sich Stufen, Bauaufträge oder Schiffe ändern
watch(() => [[...ORDER, ...TECH_BUILDINGS, 'hangar' as BuildingKey, 'tresor' as BuildingKey].map((b) => props.live.buildings[b]).join(), props.live.queue?.building, props.live.queue2?.building, props.live.queue?.finishAt, props.live.queue2?.finishAt].join('|'), () => { rebuildBuildings(); rebuildShips(); freezer?.thaw() })
watch(() => Object.values(props.live.ships).reduce((a, b) => a + b, 0), () => { const a = anim.length; void a; rebuildBuildings(); rebuildShips(); freezer?.thaw() })
onBeforeUnmount(() => {
  freezer?.dispose(); freezer = null
  cancelAnimationFrame(raf); stopLoopWatch?.(); ro?.disconnect()
  sky?.dispose(); sky = null
  scene?.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()) })
  unguard?.(); unguard = null; fpsTick = null
  const rr = renderer; renderer = null; rr?.domElement.remove(); releaseRenderer(rr)
})
</script>

<template>
  <div ref="host" :class="['c3d', { full }]" @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerUp" @pointercancel="pointerUp"
    @pointerleave="if (!full) { dragging = false; label = '' }" @wheel="onWheel" @contextmenu.prevent>
    <span v-if="label" class="lab">{{ label }}</span>
    <span v-if="!full" class="hint">{{ $t('Ziehen zum Drehen · Gebäude antippen') }}</span>
  </div>
</template>

<style scoped>
.c3d { position: relative; width: 100%; height: 210px; border-radius: 16px; overflow: hidden; margin-bottom: 10px; cursor: grab; touch-action: none;
  border: 1px solid rgba(150,180,255,0.22); box-shadow: 0 14px 40px rgba(0,0,0,0.45); background: #04050c; }
.c3d :deep(canvas) { width: 100% !important; height: 100% !important; display: block; }
.lab { position: absolute; top: 8px; left: 50%; transform: translateX(-50%); font-size: 11px; font-weight: 600; padding: 3px 10px; border-radius: 10px;
  background: rgba(8,12,30,0.85); border: 1px solid rgba(170,200,255,0.45); white-space: nowrap; pointer-events: none; }
.hint { position: absolute; bottom: 6px; right: 10px; font-size: 10px; color: rgba(200,210,255,0.55); pointer-events: none; }
@media (max-width: 760px) { .c3d { height: 170px; } }
@media (max-height: 520px) { .c3d { height: 130px; } .hint { display: none; } }
.c3d.full { height: 100% !important; border-radius: 0; margin: 0; border: none; box-shadow: none; }
</style>
