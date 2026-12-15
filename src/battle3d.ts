// 3D-Bühne für die Kampf-Wiedergabe (Three.js). Die Simulation bleibt in BattleReplay.vue (2D-Ebene 960×540);
// hier wird sie in den Raum übertragen: x → Breite, y → Höhe, dazu eine feste Tiefe je Einheit.
// Schiffe aus Blender (ship_*.glb) als InstancedMesh, Partikel und Glühen als ein einziger Points-Aufruf.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { UNITS, type UnitKey } from './shared/units'

export interface B3Unit { key: UnitKey; side: 'a' | 'd'; s: number; ph: number; delay: number; alive: boolean; hitAt: number }
export interface B3Shot { kind: 'bolt' | 'beam' | 'orb' | 'bomb' | 'zap'; side: 'a' | 'd'; heavy: boolean; k: number; done: boolean; age: number; mx: number; my: number; mz: number; ex: number; ey: number; ez: number; big: number; col: string }
export interface B3Part { x: number; y: number; z?: number; vx: number; vy: number; t0: number; life: number; size: number; kind: string; color: string }
export interface B3Frame {
  st: number; real: number; cam: { x: number; y: number; z: number }; shake: number; dome: number
  pos: (u: B3Unit) => { x: number; y: number }; shots: B3Shot[]; parts: B3Part[]
}
export interface Battle3D { render(f: B3Frame): void; dispose(): void }

const SW = 960, SH = 540, U = 20
export const toX = (x: number) => (x - SW / 2) / U
export const toY = (y: number) => (SH / 2 - y) / U
/** Feste Tiefe je Einheit, damit die Formation räumlich wirkt. */
export const zOf = (u: { ph: number; key: UnitKey }) => UNITS[u.key].kind === 'defense' ? Math.sin(u.ph * 5.1) * 3.2 : Math.sin(u.ph * 7.3) * 2.6

const MODEL_OF: Partial<Record<UnitKey, string>> = { jaeger: 'ship_jaeger', wespe: 'ship_jaeger', spaeher: 'ship_jaeger', frachter: 'ship_jaeger', lanze: 'ship_lanze', rochen: 'ship_lanze', tragwal: 'ship_leviathan', leviathan: 'ship_leviathan' }
const SIDE_PAINT = { a: 0xff8a5a, d: 0x5ad0ff }
const SIDE_GLOW = { a: new THREE.Color(1, 0.6, 0.3), d: new THREE.Color(0.45, 0.85, 1) }

// ── Rücken des Kolosses: wie backY() in 2D, als großer Körper ──
const BODY = { rx: 40, ry: 23, rz: 20, cy: -27.6 }
const surfY = (x: number, z: number) => { const q = 1 - (x / BODY.rx) ** 2 - (z / BODY.rz) ** 2; return BODY.cy + BODY.ry * Math.sqrt(Math.max(0, q)) }

function glowTexture(ring = false) {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  if (ring) { r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.72, 'rgba(255,255,255,0)'); r.addColorStop(0.86, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)') }
  else { r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,0.5)'); r.addColorStop(1, 'rgba(255,255,255,0)') }
  g.fillStyle = r; g.fillRect(0, 0, 64, 64)
  return new THREE.CanvasTexture(c)
}
function skinTexture() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256
  const g = c.getContext('2d')!
  g.fillStyle = '#000'; g.fillRect(0, 0, 512, 256)
  let s = 7
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  for (let i = 0; i < 160; i++) { const x = rnd() * 512, y = rnd() * 256, rr = 1 + rnd() * 3; const gr = g.createRadialGradient(x, y, 0, x, y, rr * 3); gr.addColorStop(0, 'rgba(120,230,255,0.9)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rr * 3, y - rr * 3, rr * 6, rr * 6) }
  g.strokeStyle = 'rgba(90,200,255,0.35)'; g.lineWidth = 1.5
  for (let i = 0; i < 26; i++) { g.beginPath(); let x = rnd() * 512, y = rnd() * 256; g.moveTo(x, y); for (let j = 0; j < 6; j++) { x += (rnd() - 0.5) * 60; y += (rnd() - 0.5) * 30; g.lineTo(x, y) } g.stroke() }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 2); t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** Punktwolke mit Größe und Deckkraft je Punkt: ein Draw-Call für alle Lichter. */
class GlowPoints {
  geo = new THREE.BufferGeometry()
  pos: Float32Array; col: Float32Array; size: Float32Array; alpha: Float32Array
  n = 0
  obj: THREE.Points
  mat: THREE.ShaderMaterial
  constructor(private cap: number, tex: THREE.Texture, additive: boolean) {
    this.pos = new Float32Array(cap * 3); this.col = new Float32Array(cap * 3); this.size = new Float32Array(cap); this.alpha = new Float32Array(cap)
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('psize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('palpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage))
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: tex }, uScale: { value: 400 } },
      vertexShader: `attribute float psize; attribute float palpha; varying vec3 vC; varying float vA; uniform float uScale;
        void main() { vC = color; vA = palpha; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(512.0, psize * uScale / -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main() { vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); }`,
      transparent: true, depthWrite: false, vertexColors: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    })
    if (!additive) this.mat.fragmentShader = `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main() { vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC, t.a * vA); }`
    this.obj = new THREE.Points(this.geo, this.mat); this.obj.frustumCulled = false
  }
  add(x: number, y: number, z: number, c: THREE.Color, size: number, a: number) {
    if (this.n >= this.cap || a <= 0.01) return
    const i = this.n++
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z
    this.col[i * 3] = c.r; this.col[i * 3 + 1] = c.g; this.col[i * 3 + 2] = c.b
    this.size[i] = size; this.alpha[i] = Math.min(1, a)
  }
  flush() {
    this.geo.setDrawRange(0, this.n)
    for (const k of ['position', 'color', 'psize', 'palpha']) (this.geo.getAttribute(k) as THREE.BufferAttribute).needsUpdate = true
    this.n = 0
  }
}

/** Linien mit Farbverlauf (additiv): Bolzen-Schweife, Blitze. */
class Lines {
  geo = new THREE.BufferGeometry(); pos: Float32Array; col: Float32Array; n = 0; obj: THREE.LineSegments
  constructor(private cap: number) {
    this.pos = new Float32Array(cap * 6); this.col = new Float32Array(cap * 6)
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage))
    this.obj = new THREE.LineSegments(this.geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.obj.frustumCulled = false
  }
  add(a: THREE.Vector3, b: THREE.Vector3, ca: THREE.Color, cb: THREE.Color) {
    if (this.n >= this.cap) return
    const i = this.n++ * 6
    this.pos.set([a.x, a.y, a.z, b.x, b.y, b.z], i); this.col.set([ca.r, ca.g, ca.b, cb.r, cb.g, cb.b], i)
  }
  flush() { this.geo.setDrawRange(0, this.n * 2); (this.geo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true; (this.geo.getAttribute('color') as THREE.BufferAttribute).needsUpdate = true; this.n = 0 }
}

type ShipModel = { parts: { geo: THREE.BufferGeometry; mat: THREE.Material }[] }
async function loadShips(): Promise<Map<string, ShipModel>> {
  const out = new Map<string, ShipModel>()
  const loader = new GLTFLoader()
  const draco = new DRACOLoader(); draco.setDecoderPath(import.meta.env.BASE_URL + 'draco/'); draco.setDecoderConfig({ type: 'wasm' })
  loader.setDRACOLoader(draco)
  await Promise.all(['ship_jaeger', 'ship_lanze', 'ship_leviathan'].map(async (n) => {
    try {
      const g = await loader.loadAsync(import.meta.env.BASE_URL + `models/kolossmark/${n}.glb`)
      g.scene.updateMatrixWorld(true)
      const buckets = new Map<string, { geos: THREE.BufferGeometry[]; mat: THREE.Material }>()
      g.scene.traverse((x) => {
        const m = x as THREE.Mesh
        if (!m.isMesh) return
        let geo = m.geometry.clone().applyMatrix4(m.matrixWorld)
        for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a)
        if (geo.index) geo = geo.toNonIndexed()
        let mat = m.material as THREE.Material
        // Ohne Umgebungsbild wirkt Metall schwarz: für die Bühne matter machen
        const sm = mat as THREE.MeshStandardMaterial
        if (sm.isMeshStandardMaterial && sm.metalness > 0.35) { const c = sm.clone(); c.metalness = 0.3; c.roughness = Math.max(0.35, sm.roughness); c.name = sm.name; mat = c }
        const b = buckets.get(mat.name) ?? { geos: [], mat }; b.geos.push(geo); buckets.set(mat.name, b)
      })
      const parts = [...buckets.values()].map((b) => ({ geo: b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos), mat: b.mat })).filter((p) => p.geo)
      // Auf Länge 1 bringen, Mitte in den Ursprung (Nase zeigt nach −z)
      const box = new THREE.Box3(); for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox!) }
      const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), k = 1 / Math.max(size.z, size.x, 0.01)
      const fit = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -c.y, -c.z))
      for (const p of parts) p.geo.applyMatrix4(fit)
      out.set(n, { parts })
    } catch { /* Ersatzkörper */ }
  }))
  return out
}

export async function createBattle3D(canvas: HTMLCanvasElement, units: B3Unit[], hasDome: boolean): Promise<Battle3D | null> {
  let renderer: THREE.WebGLRenderer
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' }) } catch { return null }
  if (!renderer.getContext()) return null
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x03040b)
  scene.fog = new THREE.Fog(0x03040b, 60, 140)
  const camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 400)
  const glowTex = glowTexture(), ringTex = glowTexture(true)

  // Licht: warme Sonne oben links, kühles Gegenlicht vom Koloss
  scene.add(new THREE.HemisphereLight(0x9ab0ff, 0x281838, 1.6))
  scene.add(new THREE.AmbientLight(0x6070a0, 0.8))
  const sun = new THREE.DirectionalLight(0xffd2a0, 2.4); sun.position.set(-30, 25, 18); scene.add(sun)
  const rim = new THREE.DirectionalLight(0x6ad8ff, 1.3); rim.position.set(20, -6, -25); scene.add(rim)
  const fill = new THREE.DirectionalLight(0xffffff, 1.1); scene.add(fill)

  // Sterne und Nebel
  {
    const N = 1400, p = new Float32Array(N * 3)
    let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    for (let i = 0; i < N; i++) { const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize().multiplyScalar(170 + rnd() * 50); p.set([v.x, v.y, v.z], i * 3) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 0.9, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.9 }))
    scene.add(stars)
    for (const [x, y, z, sz, c, o] of [[-70, 50, -120, 160, 0x8a3ab4, 0.45], [80, 30, -140, 200, 0x3a5ac8, 0.35], [-60, 40, -110, 60, 0xffc080, 0.8]] as [number, number, number, number, number, number][]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
      sp.position.set(x, y, z); sp.scale.set(sz, sz, 1); scene.add(sp)
    }
  }
  // Koloss-Rücken
  const skin = skinTexture()
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), new THREE.MeshStandardMaterial({ color: 0x1c2850, roughness: 0.75, metalness: 0.1, emissive: 0x6fd8ff, emissiveMap: skin, emissiveIntensity: 0.9 }))
  body.geometry.rotateZ(Math.PI / 2); body.scale.set(BODY.rx, BODY.ry, BODY.rz); body.position.y = BODY.cy; scene.add(body)

  // Schildkuppel (Membran): Fresnel-Rand, leuchtet bei Treffern auf
  let dome: THREE.Mesh | null = null
  const domeMat = new THREE.ShaderMaterial({
    uniforms: { hit: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float hit; varying vec3 vN; varying vec3 vV; void main() { float f = pow(1.0 - abs(dot(vN, vV)), 2.4); gl_FragColor = vec4(vec3(0.5, 1.0, 0.72) * (f * (0.16 + hit * 0.8) + hit * 0.04), 1.0); }`,
  })
  if (hasDome) { dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), domeMat); dome.scale.set(16.5, 11.5, 9); dome.position.set(toX(320), toY(430) + 1, 0); scene.add(dome) }

  // Schiffe als Instanzen je Modell, Seite und Material
  const ships = await loadShips().catch(() => new Map<string, ShipModel>())
  const paint = { a: new THREE.MeshStandardMaterial({ color: SIDE_PAINT.a, roughness: 0.4, metalness: 0.2, emissive: SIDE_PAINT.a, emissiveIntensity: 0.18 }), d: new THREE.MeshStandardMaterial({ color: SIDE_PAINT.d, roughness: 0.4, metalness: 0.2, emissive: SIDE_PAINT.d, emissiveIntensity: 0.18 }) }
  const fallbackGeo = new THREE.ConeGeometry(0.28, 1, 6).rotateX(-Math.PI / 2)
  type Batch = { list: B3Unit[]; meshes: THREE.InstancedMesh[] }
  const batches: Batch[] = []
  const shipUnits = units.filter((u) => UNITS[u.key].kind !== 'defense')
  for (const side of ['a', 'd'] as const) {
    const groups = new Map<string, B3Unit[]>()
    for (const u of shipUnits) if (u.side === side) { const m = MODEL_OF[u.key] ?? 'ship_jaeger'; const l = groups.get(m) ?? []; l.push(u); groups.set(m, l) }
    for (const [m, list] of groups) {
      const model = ships.get(m)
      const parts = model ? model.parts.map((p) => ({ geo: p.geo, mat: p.mat.name === 'SH_Paint' ? paint[side] : p.mat })) : [{ geo: fallbackGeo, mat: paint[side] as THREE.Material }]
      const meshes = parts.map((p) => { const im = new THREE.InstancedMesh(p.geo, p.mat, list.length); im.frustumCulled = false; scene.add(im); return im })
      batches.push({ list, meshes })
    }
  }
  // Abwehr auf dem Rücken: einfache Formen, geteilte Geometrie
  const defMat = new THREE.MeshStandardMaterial({ color: 0x8ab8e8, roughness: 0.4, metalness: 0.5 })
  const glowMat = (c: number) => new THREE.MeshBasicMaterial({ color: c })
  const DEF: Partial<Record<UnitKey, () => THREE.Object3D>> = {
    stachel: () => { const g = new THREE.Group(); const c = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.6, 6), defMat); c.position.y = 0.8; g.add(c); const t = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), glowMat(0x7fe3ff)); t.position.y = 1.6; g.add(t); return g },
    nessel: () => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.06, 1.2, 5), glowMat(0x9fffe0)); c.position.set((i - 2) * 0.16, 0.6, Math.sin(i) * 0.12); c.rotation.z = (i - 2) * 0.18; g.add(c) } return g },
    plasmawerfer: () => { const g = new THREE.Group(); const d = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), defMat); g.add(d); const o = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), glowMat(0xff8ae0)); o.position.y = 0.65; g.add(o); return g },
    sporenkanone: () => { const g = new THREE.Group(); const d = new THREE.Mesh(new THREE.SphereGeometry(0.6, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), defMat); g.add(d); const b = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.3, 8), defMat); b.position.set(0.4, 0.55, 0); b.rotation.z = -0.95; g.add(b); const t = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), glowMat(0xa0ff8c)); t.position.set(0.95, 0.95, 0); g.add(t); return g },
    membran: () => { const g = new THREE.Group(); const o = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), glowMat(0x7dffb0)); o.position.y = 0.25; g.add(o); return g },
  }
  const defObjs = new Map<B3Unit, THREE.Object3D>()
  for (const u of units) {
    if (UNITS[u.key].kind !== 'defense') continue
    const o = (DEF[u.key] ?? DEF.stachel!)(); o.scale.setScalar(u.s / 12)
    scene.add(o); defObjs.set(u, o)
  }

  // Effekte
  const add = new GlowPoints(2600, glowTex, true), rings = new GlowPoints(200, ringTex, true), soft = new GlowPoints(600, glowTex, false)
  scene.add(soft.obj, add.obj, rings.obj)
  const lines = new Lines(700); scene.add(lines.obj)
  const beamGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true)
  const beams = Array.from({ length: 28 }, () => { const m = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })); m.visible = false; m.frustumCulled = false; scene.add(m); return m })
  const cols = new Map<string, THREE.Color>()
  const colOf = (s: string) => { let c = cols.get(s); if (!c) { c = new THREE.Color(s || '#555060'); cols.set(s, c) } return c }
  const white = new THREE.Color(1, 1, 0.94), mint = new THREE.Color(0.6, 1, 0.85)
  const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ'), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3()
  const va = new THREE.Vector3(), vb = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  const zero = new THREE.Matrix4().makeScale(0, 0, 0)
  const ca = new THREE.Color(), cb = new THREE.Color()
  const look = new THREE.Vector3(toX(SW / 2), toY(SH / 2), 0)
  let w0 = 0, h0 = 0

  function render(f: B3Frame) {
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (w && h && (w !== w0 || h !== h0)) { w0 = w; h0 = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }
    const pxScale = (h0 * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360))
    add.mat.uniforms.uScale.value = rings.mat.uniforms.uScale.value = soft.mat.uniforms.uScale.value = pxScale
    // Kamera: folgt dem 2D-Kameraziel, schwenkt langsam, wackelt bei Treffern
    const tx = toX(f.cam.x), ty = toY(f.cam.y)
    look.x += (tx - look.x) * 0.08; look.y += (ty - look.y) * 0.08
    const dist = 33 / f.cam.z, yaw = -0.32 + 0.22 * Math.sin(f.real / 9000)
    const sh = f.shake / U
    camera.position.set(look.x + Math.sin(yaw) * dist + (Math.random() - 0.5) * sh, look.y + 3.5 + dist * 0.16 + (Math.random() - 0.5) * sh, Math.cos(yaw) * dist)
    camera.lookAt(look.x, look.y - 0.5, 0)
    fill.position.copy(camera.position)

    // Schiffe
    for (const b of batches) {
      b.list.forEach((u, i) => {
        const p = f.pos(u)
        let m = zero
        if (u.alive && p.x < SW + 420) {
          const L = u.s * 0.18 * (u.key === 'frachter' ? 1.25 : 1)
          tmpE.set(Math.sin(f.st / 820 + u.ph) * 0.08, u.side === 'a' ? Math.PI / 2 : -Math.PI / 2, Math.sin(f.st / 700 + u.ph) * 0.18)
          tmpQ.setFromEuler(tmpE); tmpP.set(toX(p.x), toY(p.y), zOf(u)); tmpS.setScalar(L)
          m = tmpM.compose(tmpP, tmpQ, tmpS)
          // Triebwerk, Treffer, Warpblitz
          const back = u.side === 'a' ? 1 : -1, flick = 0.75 + 0.25 * Math.sin(f.real / 40 + u.ph)
          add.add(tmpP.x + back * L * 0.55, tmpP.y, tmpP.z, SIDE_GLOW[u.side], L * 0.9 * flick, 0.9)
          if (f.st - u.hitAt < 120) add.add(tmpP.x, tmpP.y, tmpP.z, white, L * 1.6, 0.7)
          if (u.side === 'a') { const k = (f.st - 1200 - u.delay) / 260; if (k > 0 && k < 1) add.add(tmpP.x, tmpP.y, tmpP.z, colOf('#ffdcb4'), L * (3 + k * 4), 1 - k) }
        }
        for (const im of b.meshes) im.setMatrixAt(i, m)
      })
      for (const im of b.meshes) im.instanceMatrix.needsUpdate = true
    }
    // Abwehr
    for (const [u, o] of defObjs) {
      o.visible = u.alive
      if (!u.alive) continue
      const p = f.pos(u), x = toX(p.x), z = zOf(u)
      o.position.set(x, surfY(x, z) - 0.05, z)
      if (f.st - u.hitAt < 120) add.add(x, o.position.y + 0.6, z, white, u.s * 0.2, 0.7)
    }
    // Leuchtpunkte entlang des Rückens
    for (let i = 0; i < 18; i++) { const x = -26 + i * 3, pp = 0.4 + 0.6 * Math.max(0, Math.sin(f.real / 500 - i * 0.6)); add.add(x, surfY(x, 4.5) + 0.1, 4.5, colOf('#a0ffdc'), 1.1, pp * 0.6) }
    if (dome) { dome.visible = f.dome >= 0; domeMat.uniforms.hit.value = Math.max(0, f.dome) }

    // Geschosse
    let bi = 0
    for (const s of f.shots) {
      const rgb = s.side === 'a' ? colOf('#ffaa5a') : colOf('#78dcff')
      va.set(toX(s.mx), toY(s.my), s.mz); vb.set(toX(s.ex), toY(s.ey), s.ez)
      if (s.kind === 'beam') {
        const fade = s.done ? Math.max(0, 1 - s.age / 200) * 0.6 : 0.6 + 0.4 * Math.sin(s.k * Math.PI)
        if (fade <= 0 || bi >= beams.length) continue
        for (const [r, c, a] of [[s.heavy ? 0.16 : 0.09, rgb, 0.5], [s.heavy ? 0.05 : 0.03, white, 0.9]] as [number, THREE.Color, number][]) {
          if (bi >= beams.length) break
          const m = beams[bi++]; m.visible = true
          const len = va.distanceTo(vb); m.position.copy(va).add(vb).multiplyScalar(0.5)
          m.quaternion.setFromUnitVectors(up, tmpP.copy(vb).sub(va).normalize()); m.scale.set(r * fade, len, r * fade)
          const mm = m.material as THREE.MeshBasicMaterial; mm.color.copy(c); mm.opacity = a * fade
        }
        if (!s.done) { add.add(va.x, va.y, va.z, rgb, s.heavy ? 1.6 : 0.9, 0.9); add.add(vb.x, vb.y, vb.z, rgb, s.heavy ? 1.3 : 0.8, 0.8) }
        continue
      }
      if (s.done) continue
      if (s.kind === 'zap') {
        let prev = va.clone()
        for (let i = 1; i <= 6; i++) { const q = i / 6; const nx = va.x + (vb.x - va.x) * q + (i < 6 ? (Math.random() - 0.5) * 0.9 : 0), ny = va.y + (vb.y - va.y) * q + (i < 6 ? (Math.random() - 0.5) * 0.9 : 0), nz = va.z + (vb.z - va.z) * q; const cur = new THREE.Vector3(nx, ny, nz); lines.add(prev, cur, mint, mint); prev = cur }
        continue
      }
      const arc = s.kind === 'orb' ? 6 : s.kind === 'bomb' ? 1.2 : 0
      const at = (k: number, out: THREE.Vector3) => out.set(va.x + (vb.x - va.x) * k, va.y + (vb.y - va.y) * k + arc * Math.sin(k * Math.PI), va.z + (vb.z - va.z) * k)
      if (s.kind === 'bolt') {
        const head = at(s.k, tmpP), tail = at(Math.max(0, s.k - 0.14), new THREE.Vector3())
        ca.copy(rgb).multiplyScalar(0.15); cb.copy(rgb)
        lines.add(tail, head, ca, cb)
        add.add(head.x, head.y, head.z, rgb, s.heavy ? 0.8 : 0.55, 0.95)
        if (s.k < 0.15) add.add(va.x, va.y, va.z, rgb, 1.0, 1 - s.k / 0.15)
      } else {
        const p = at(s.k, tmpP), c = colOf(s.col)
        add.add(p.x, p.y, p.z, c, 1.1 * s.big, 0.9); add.add(p.x, p.y, p.z, white, 0.4 * s.big, 1)
      }
    }
    for (let i = bi; i < beams.length; i++) beams[i].visible = false

    // Partikel aus der Simulation
    for (const p of f.parts) {
      const a = f.st - p.t0
      if (a < 0 || a > p.life) continue
      const k = a / p.life, x = toX(p.x + p.vx * a), y = toY(p.y + p.vy * a + (p.kind === 'debris' ? 0.00006 * a * a : 0)), z = p.z ?? 0
      switch (p.kind) {
        case 'flash': add.add(x, y, z, colOf(p.color), (p.size * (0.6 + k * 0.6) * 2) / U, 1 - k); break
        case 'ring': rings.add(x, y, z, colOf(p.color), (p.size * (1 - (1 - k) ** 3) * 2.2) / U, (1 - k) * 0.9); break
        case 'spark': add.add(x, y, z, colOf(p.color), Math.max(0.22, p.size * 0.12), 1 - k); break
        case 'trail': add.add(x, y, z, colOf(p.color), (p.size * (1 - k) * 2) / U, 0.5 * (1 - k)); break
        case 'smoke': soft.add(x, y, z, colOf('#3c3746'), (p.size * (1 + k * 1.5) * 2) / U, 0.5 * (1 - k)); break
        case 'debris': soft.add(x, y, z, colOf(p.color), Math.max(0.18, p.size / U * 1.4), 1 - k); add.add(x, y, z, colOf('#ff9a50'), 0.12, (1 - k) * 0.8); break
      }
    }
    add.flush(); rings.flush(); soft.flush(); lines.flush()
    renderer.render(scene, camera)
  }

  function dispose() {
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
      for (const x of mats) x.dispose()
    })
    glowTex.dispose(); ringTex.dispose(); skin.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }
  return { render, dispose }
}
