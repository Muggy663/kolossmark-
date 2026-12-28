// 3D-Bühne für die Kampf-Wiedergabe (Three.js). Die Simulation bleibt in BattleReplay.vue (2D-Ebene 960×540);
// hier wird sie in den Raum übertragen: x → Breite, y → Höhe, dazu eine feste Tiefe je Einheit.
// Schiffe aus Blender (ship_*.glb) als InstancedMesh, Partikel und Glühen als ein einziger Points-Aufruf.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { UNITS, type UnitKey } from './shared/units'
import { createFpsGuard, guardContext, releaseRenderer } from './webgl'
import { dprCap, aaOk, saver, isTouch } from './powerSaver'
import { perfLevel, lessMotion } from './prefs'
import { buildEnemyModel, loadEnemyGlb, type EnemyModel } from './k3models'
import { kindOfKey, type EnemyPick } from './shared/k3enemy'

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

const MODEL_OF: Partial<Record<UnitKey, string>> = { jaeger: 'ship_jaeger', wespe: 'ship_wespe', spaeher: 'ship_spaeher', frachter: 'ship_frachter', lanze: 'ship_lanze', rochen: 'ship_rochen', tragwal: 'ship_tragwal', leviathan: 'ship_leviathan' }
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
  await Promise.all([...new Set(Object.values(MODEL_OF))].map(async (n) => {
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

export async function createBattle3D(canvas: HTMLCanvasElement, units: B3Unit[], hasDome: boolean, enemy: EnemyPick | null = null): Promise<Battle3D | null> {
  let renderer: THREE.WebGLRenderer
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: aaOk(), powerPreference: 'low-power' }) } catch { return null }
  if (!renderer.getContext()) return null
  renderer.setPixelRatio(dprCap(1.5))
  const unguard = guardContext(canvas, () => { /* three stellt den Kontext selbst wieder her */ }, 60000)
  const fpsTick = createFpsGuard(renderer, 40)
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

  let starPts: THREE.Points | null = null, starNear: THREE.Points | null = null
  const nebs: THREE.Sprite[] = []
  // Sterne und Nebel
  {
    const N = 1400, p = new Float32Array(N * 3)
    let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
    for (let i = 0; i < N; i++) { const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize().multiplyScalar(170 + rnd() * 50); p.set([v.x, v.y, v.z], i * 3) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    const stars = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xdfe8ff, size: 0.9, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.9 }))
    scene.add(stars); starPts = stars
    // Zweite, nähere Sternschicht: bewegt sich mit der Kamera gegenläufig (Parallaxe)
    {
      const M = 260, q = new Float32Array(M * 3)
      for (let i = 0; i < M; i++) { const v = new THREE.Vector3(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1).normalize().multiplyScalar(95 + rnd() * 30); q.set([v.x, v.y, v.z], i * 3) }
      const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.BufferAttribute(q, 3))
      starNear = new THREE.Points(g2, new THREE.PointsMaterial({ color: 0xbfd2ff, size: 1.6, map: glowTex, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }))
      scene.add(starNear)
    }
    for (const [x, y, z, sz, c, o] of [[-70, 50, -120, 160, 0x8a3ab4, 0.45], [80, 30, -140, 200, 0x3a5ac8, 0.35], [-60, 40, -110, 60, 0xffc080, 0.8]] as [number, number, number, number, number, number][]) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }))
      sp.position.set(x, y, z); sp.scale.set(sz, sz, 1); sp.userData.o = o; nebs.push(sp); scene.add(sp)
    }
  }
  // Koloss-Rücken
  const skin = skinTexture()
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 48), new THREE.MeshStandardMaterial({ color: 0x1c2850, roughness: 0.75, metalness: 0.1, emissive: 0x6fd8ff, emissiveMap: skin, emissiveIntensity: 0.9 }))
  body.geometry.rotateZ(Math.PI / 2); body.scale.set(BODY.rx, BODY.ry, BODY.rz); body.position.y = BODY.cy; scene.add(body)

  // k3: eigenes Modell des Gegners (Wal, Uralter, Riss-Gegner, Echo, Piraten). Prozedural sofort, glTF von k6 ersetzt es, sobald es geladen ist.
  let enemyModel: EnemyModel | null = null, enemyGlb: THREE.Object3D | null = null, gone = false
  if (enemy) {
    try {
      const simple = saver.value || isTouch || perfLevel.value === 'sparsam'
      enemyModel = buildEnemyModel(enemy.key, { simple, still: lessMotion.value, body: BODY })
      const ship = kindOfKey(enemy.key) === 'pirat'
      if (ship) enemyModel.group.position.x = enemy.side === 'a' ? 30 : -22
      scene.add(enemyModel.group)
      const bm = body.material as THREE.MeshStandardMaterial
      bm.color.setHex(enemyModel.bodyColor); bm.emissive.setHex(enemyModel.bodyEmissive)
      void loadEnemyGlb(enemy.key).then((obj) => {
        if (!obj || gone || !enemyModel) return
        obj.updateMatrixWorld(true)
        const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3())
        const len = Math.max(size.x, size.z, 0.01), target = ship ? (enemy.key === 'mutterschiff' ? 44 : 22) : BODY.rx * 2.1
        const k = Math.min(target / len, ship ? 99 : (BODY.ry * 2.4) / Math.max(size.y, 0.01))
        const wrap = new THREE.Group(); obj.position.set(-c.x, -c.y, -c.z); wrap.add(obj); wrap.scale.setScalar(k)
        wrap.rotation.y = enemy.side === 'a' ? Math.PI / 2 : -Math.PI / 2
        if (ship) wrap.position.set(enemy.side === 'a' ? 30 : -22, 12, -14); else wrap.position.set(0, BODY.cy, 0)
        scene.add(wrap); enemyGlb = wrap
        scene.remove(enemyModel.group); enemyModel.group.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose?.() })
        if (!ship) body.visible = false
        enemyModel = null
      }).catch(() => { /* bleibt beim prozeduralen Modell */ })
    } catch { enemyModel = null }
  }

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
  // Abwehr auf dem Rücken: Biotürme aus Knochen, Gewebe und leuchtenden Kernen. Geometrie und Material werden geteilt.
  const boneMat = new THREE.MeshStandardMaterial({ color: 0xd9e6f2, roughness: 0.42, metalness: 0.15, emissive: 0x1a2a40, emissiveIntensity: 0.35 })
  const fleshMat = new THREE.MeshStandardMaterial({ color: 0x35507a, roughness: 0.55, metalness: 0.25, emissive: 0x0e2a4a, emissiveIntensity: 0.5 })
  const glowMat = (c: number) => new THREE.MeshBasicMaterial({ color: c })
  const glowCache = new Map<number, THREE.MeshBasicMaterial>()
  const gl = (c: number) => { let m = glowCache.get(c); if (!m) { m = glowMat(c); glowCache.set(c, m) } return m }
  const lathe = (pts: [number, number][], seg = 14) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg)
  const G = {
    root: lathe([[0.62, 0], [0.55, 0.12], [0.36, 0.26], [0.3, 0.34]], 16),
    horn: lathe([[0.3, 0], [0.24, 0.5], [0.15, 1.1], [0.07, 1.6], [0.01, 2.0]], 12),
    thorn: new THREE.ConeGeometry(0.07, 0.5, 6),
    collar: new THREE.TorusGeometry(0.3, 0.05, 6, 16).rotateX(Math.PI / 2),
    tip: new THREE.SphereGeometry(0.1, 10, 8),
    fil: lathe([[0.07, 0], [0.05, 0.5], [0.03, 1.0], [0.012, 1.4]], 6),
    bulb: new THREE.SphereGeometry(0.07, 8, 6),
    pod: lathe([[0.1, 0], [0.5, 0.05], [0.58, 0.35], [0.46, 0.7], [0.22, 0.9], [0.05, 0.94]], 18),
    coil: new THREE.TorusGeometry(0.5, 0.045, 6, 20).rotateX(Math.PI / 2),
    core: new THREE.SphereGeometry(0.26, 14, 10),
    barrel: lathe([[0.2, 0], [0.16, 0.5], [0.14, 1.1], [0.2, 1.25], [0.12, 1.3]], 10),
    mortar: lathe([[0.34, 0], [0.7, 0.04], [0.74, 0.3], [0.55, 0.62], [0.3, 0.78]], 18),
    rib: new THREE.TorusGeometry(0.22, 0.04, 6, 14),
    sack: new THREE.SphereGeometry(0.34, 14, 10),
    flare: new THREE.TorusGeometry(0.2, 0.03, 6, 16),
    cell: new THREE.SphereGeometry(0.62, 18, 12),
    nucleus: new THREE.SphereGeometry(0.24, 14, 10),
    halo: new THREE.TorusGeometry(0.55, 0.025, 6, 28),
    pad: new THREE.TorusGeometry(0.66, 0.022, 4, 6).rotateX(Math.PI / 2),
    band: new THREE.TorusGeometry(0.16, 0.016, 5, 14).rotateX(Math.PI / 2),
    mote: new THREE.SphereGeometry(0.05, 6, 4),
    lattice: new THREE.IcosahedronGeometry(0.7, 1),
    fang: new THREE.ConeGeometry(0.06, 0.55, 5),
  }
  const latticeMat = new THREE.MeshBasicMaterial({ color: 0x9fffd0, wireframe: true, transparent: true, opacity: 0.35, depthWrite: false })
  /** Leuchtender Sechseck-Ring am Fuß in der Farbe des Turmtyps (wie die Plattformen der Stadt). */
  const padOf = (g: THREE.Object3D, col: number, r = 1) => { const p = part(g, G.pad, gl(col), 0, 0.03, 0); p.scale.setScalar(r); return p }
  const glowFlat = (c: number) => gl(c)
  const mem = new THREE.MeshStandardMaterial({ color: 0x4cffb0, roughness: 0.15, metalness: 0, transparent: true, opacity: 0.28, emissive: 0x2ad98a, emissiveIntensity: 0.6, depthWrite: false })
  const part = (g: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m }
  const DEF: Partial<Record<UnitKey, () => THREE.Object3D>> = {
    // Stachelturm: gebogenes Knochenhorn auf Wurzelwulst, Dornenkranz, leuchtende Spitze
    stachel: () => {
      const g = new THREE.Group(); part(g, G.root, fleshMat)
      const h = part(g, G.horn, boneMat, 0, 0.3, 0); h.rotation.z = 0.12
      part(g, G.collar, fleshMat, 0, 0.5, 0)
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, t = part(g, G.thorn, boneMat, Math.cos(a) * 0.3, 0.72, Math.sin(a) * 0.3); t.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9) }
      const tip = part(g, G.tip, gl(0x7fe3ff), -0.24, 2.3, 0)
      padOf(g, 0x7fe3ff)
      // Zwei kleine Nebenhörner und leuchtende Adern entlang des Horns
      for (const s of [1, -1]) { const f = part(g, G.fang, boneMat, 0.38 * s, 0.5, 0.1 * s); f.rotation.z = -0.5 * s; f.rotation.x = 0.2 * s; part(g, G.mote, gl(0x7fe3ff), 0.5 * s, 0.76, 0.16 * s).scale.setScalar(0.7) }
      const veins = [0.95, 1.4, 1.8].map((y, i) => { const b = part(g, G.band, gl(0x7fe3ff), -0.07 * (y / 1.2), y, 0); b.scale.setScalar(1.0 - i * 0.28); return b })
      g.userData.anim = (t: number, hit: boolean) => { const k = 0.85 + 0.25 * Math.sin(t / 260) + (hit ? 0.6 : 0); tip.scale.setScalar(k); veins.forEach((v, i) => { v.visible = Math.sin(t / 300 - i * 1.1) > -0.4 || hit }) }
      return g
    },
    // Nesselfeld: Wulst mit Büschel aus biegsamen Fäden, die in der Strömung wogen
    nessel: () => {
      const g = new THREE.Group(); part(g, G.root, fleshMat).scale.set(1.2, 0.8, 1.2)
      const fils: THREE.Group[] = []
      padOf(g, 0xb4ff7a, 1.1)
      part(g, G.cell, glowFlat(0x9fffe0), 0, 0.18, 0).scale.set(0.35, 0.18, 0.35)
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * Math.PI * 2 + (i % 2) * 0.3, r = 0.14 + (i % 3) * 0.1, p = new THREE.Group()
        p.position.set(Math.cos(a) * r, 0.25, Math.sin(a) * r); p.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35); p.userData.base = [p.rotation.x, p.rotation.z, i]
        part(p, G.fil, fleshMat).scale.setScalar(0.8 + (i % 3) * 0.18); part(p, G.bulb, gl(i % 2 ? 0x9fffe0 : 0xd2ffa8), 0, (0.8 + (i % 3) * 0.18) * 1.4, 0); g.add(p); fils.push(p)
      }
      g.userData.anim = (t: number, hit: boolean) => { for (const p of fils) { const [bx, bz, i] = p.userData.base as number[]; const w = hit ? 0.35 : 0.14; p.rotation.x = bx + Math.sin(t / 420 + i) * w; p.rotation.z = bz + Math.cos(t / 520 + i * 1.7) * w } }
      return g
    },
    // Plasmawerfer: Kapsel mit zwei Spulenringen, glühender Kern, kurzer Lauf nach vorn
    plasmawerfer: () => {
      const g = new THREE.Group(); part(g, G.root, fleshMat).scale.set(1.15, 1, 1.15)
      part(g, G.pod, boneMat, 0, 0.25, 0)
      part(g, G.coil, fleshMat, 0, 0.5, 0).scale.set(1.08, 1, 1.08); part(g, G.coil, fleshMat, 0, 0.85, 0).scale.set(0.8, 1, 0.8)
      const core = part(g, G.core, gl(0xff8ae0), 0, 1.3, 0)
      padOf(g, 0xff8ae0)
      const motes = [0, 1, 2].map((i) => part(g, G.mote, gl(i % 2 ? 0xffd2f4 : 0xff8ae0), 0, 1.3, 0))
      const bar = part(g, G.barrel, boneMat, 0.4, 1.0, 0); bar.rotation.z = -1.2; bar.scale.setScalar(0.7)
      g.userData.anim = (t: number, hit: boolean) => { core.scale.setScalar(0.85 + 0.2 * Math.sin(t / 200) + (hit ? 0.5 : 0)); motes.forEach((m, i) => { const a = t / (380 + i * 90) + i * 2.1; m.position.set(Math.cos(a) * 0.55, 1.3 + Math.sin(a * 1.3) * 0.2, Math.sin(a) * 0.55) }) }
      return g
    },
    // Sporenkanone: breiter Mörserkörper, geschwungenes Rohr mit Rippen, grüner Sporensack dahinter
    sporenkanone: () => {
      const g = new THREE.Group(); part(g, G.mortar, boneMat)
      const sack = part(g, G.sack, gl(0xa0ff8c), -0.5, 0.55, 0); sack.scale.set(1, 0.8, 1)
      padOf(g, 0xa0ff8c, 1.15)
      const spores = [0, 1, 2, 3].map(() => part(g, G.mote, gl(0xd8ffa8), -0.5, 0.9, 0))
      const grp = new THREE.Group(); grp.position.set(0.1, 0.7, 0); grp.rotation.z = -0.9; g.add(grp)
      part(grp, G.barrel, boneMat).scale.set(1.5, 1.7, 1.5)
      for (let i = 0; i < 3; i++) { const r = part(grp, G.rib, fleshMat, 0, 0.5 + i * 0.5, 0); r.rotation.x = Math.PI / 2; r.scale.setScalar(1.5) }
      const fl = part(grp, G.flare, gl(0xa0ff8c), 0, 2.2, 0); fl.rotation.x = Math.PI / 2; fl.scale.setScalar(1.4)
      g.userData.anim = (t: number, hit: boolean) => { spores.forEach((sp, i) => { const k = (t / 1800 + i / 4) % 1; sp.position.set(-0.5 + Math.sin(k * 6 + i) * 0.18, 0.8 + k * 0.9, Math.cos(k * 5 + i) * 0.18); sp.scale.setScalar(1 - k * 0.8) }); sack.scale.set(1 + 0.12 * Math.sin(t / 300) + (hit ? 0.3 : 0), 0.8 + 0.1 * Math.sin(t / 300), 1 + 0.12 * Math.sin(t / 300)); fl.scale.setScalar(1.4 + (hit ? 0.8 : 0.1 * Math.sin(t / 150))) }
      return g
    },
    // Membran: durchscheinende Zelle mit pulsierendem Kern und kreisenden Ringen
    membran: () => {
      const g = new THREE.Group(); const body = part(g, G.cell, mem, 0, 0.75, 0); body.scale.set(1, 1.1, 1)
      const nuc = part(g, G.nucleus, gl(0x7dffb0), 0, 0.75, 0)
      padOf(g, 0x7dffb0, 1.1)
      const lat = part(g, G.lattice, latticeMat, 0, 0.75, 0); lat.scale.y = 1.12
      const h1 = part(g, G.halo, gl(0x9fffd0), 0, 0.75, 0), h2 = part(g, G.halo, gl(0x7dffb0), 0, 0.75, 0)
      part(g, G.root, fleshMat).scale.set(0.9, 0.7, 0.9)
      g.userData.anim = (t: number, hit: boolean) => { nuc.scale.setScalar(0.9 + 0.2 * Math.sin(t / 340) + (hit ? 0.5 : 0)); h1.rotation.set(t / 900, 0, 0.4); h2.rotation.set(0.5, t / 700, t / 1300); lat.rotation.y = t / 2600 }
      return g
    },
  }
  const defObjs = new Map<B3Unit, THREE.Object3D>()
  for (const u of units) {
    if (UNITS[u.key].kind !== 'defense') continue
    const o = (DEF[u.key] ?? DEF.stachel!)(); o.scale.setScalar(u.s / 12)
    scene.add(o); defObjs.set(u, o)
  }

  // Effekte
  const add = new GlowPoints(2600, glowTex, true), rings = new GlowPoints(400, ringTex, true), soft = new GlowPoints(600, glowTex, false)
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
  // Kampfende: Seite ohne Einheiten erkennen (letztes Schiff explodiert, Sieger feiert, Kamera schwenkt)
  const prevAlive = { a: 0, d: 0 }, lastPos = { a: { x: 0, y: 0 }, d: { x: 0, y: 0 } }
  let endSide: 'a' | 'd' | null = null, endAt = 0, endX = 0, endY = 0

  function render(f: B3Frame) {
    if (document.hidden) return
    fpsTick(performance.now())
    const w = canvas.clientWidth, h = canvas.clientHeight
    if (w && h && (w !== w0 || h !== h0)) { w0 = w; h0 = h; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix() }
    const pxScale = (h0 * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360))
    add.mat.uniforms.uScale.value = rings.mat.uniforms.uScale.value = soft.mat.uniforms.uScale.value = pxScale
    // Kamera: folgt dem 2D-Kameraziel, schwenkt langsam, wackelt bei Treffern
    const tx = toX(f.cam.x), ty = toY(f.cam.y)
    look.x += (tx - look.x) * 0.08; look.y += (ty - look.y) * 0.08
    const alive = { a: 0, d: 0 }
    let enemyHit = false
    for (const u of units) if (u.alive) { alive[u.side]++; const p0 = f.pos(u); lastPos[u.side].x = p0.x; lastPos[u.side].y = p0.y; if (enemy && u.side === enemy.side && f.st - u.hitAt < 160) enemyHit = true }
    enemyModel?.anim(f.real, enemyHit)
    if (endSide && f.st < endAt - 50) endSide = null
    if (!endSide) for (const sd of ['a', 'd'] as const) if (prevAlive[sd] > 0 && alive[sd] === 0) { endSide = sd; endAt = f.st; endX = lastPos[sd].x; endY = lastPos[sd].y }
    prevAlive.a = alive.a; prevAlive.d = alive.d
    const endT = endSide ? f.st - endAt : -1
    const eK = endSide ? Math.min(1, endT / 2200) : 0, eE = eK * eK * (3 - 2 * eK)
    const dist = (33 / f.cam.z) * (1 - 0.2 * eE), yaw = -0.32 + 0.22 * Math.sin(f.real / 9000) + (endSide ? (endSide === 'd' ? -0.55 : 0.55) * eE : 0)
    const sh = f.shake / U + (endT >= 0 && endT < 500 ? 0.6 * (1 - endT / 500) : 0)
    const lx = look.x + (endSide ? (toX(endX) - look.x) * 0.3 * eE : 0)
    camera.position.set(lx + Math.sin(yaw) * dist + (Math.random() - 0.5) * sh, look.y + 3.5 + dist * 0.16 + (Math.random() - 0.5) * sh, Math.cos(yaw) * dist)
    camera.lookAt(lx, look.y - 0.5, 0)
    // Sternschichten mit Parallaxe, Nebel atmen
    if (starPts) starPts.rotation.y = f.real * 0.000004 + lx * 0.0006
    if (starNear) { starNear.rotation.y = f.real * 0.00001 - lx * 0.004; starNear.position.x = -lx * 0.5 }
    nebs.forEach((s, i) => { (s.material as THREE.SpriteMaterial).opacity = (s.userData.o as number) * (0.9 + 0.12 * Math.sin(f.real / 2600 + i * 2)) })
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
          add.add(tmpP.x + back * L * 0.55, tmpP.y, tmpP.z, SIDE_GLOW[u.side], L * 0.9 * flick * (endSide && u.side !== endSide ? 1 + 0.6 * eE : 1), 0.9)
          // Sieger: goldene Funken steigen auf, goldener Ring um das Schiff
          if (endSide && u.side !== endSide && eK > 0.15) { const wp = (f.real / 700 + u.ph) % 1; add.add(tmpP.x, tmpP.y + 0.6 + wp * 2.6, tmpP.z, colOf('#ffe08a'), 0.4, (1 - wp) * eE); rings.add(tmpP.x, tmpP.y, tmpP.z, colOf('#ffe08a'), L * (2 + 0.3 * Math.sin(f.real / 300 + u.ph)), 0.35 * eE) }
          if (f.st - u.hitAt < 120) add.add(tmpP.x, tmpP.y, tmpP.z, white, L * 1.6, 0.7)
          rings.add(tmpP.x, tmpP.y, tmpP.z, SIDE_GLOW[u.side], L * 1.5, 0.28 + 0.12 * Math.sin(f.real / 420 + u.ph))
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
      ;(o.userData.anim as ((t: number, hit: boolean) => void) | undefined)?.(f.real, f.st - u.hitAt < 160)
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
    // Letztes Schiff der unterlegenen Seite: große Explosion mit Druckwellen und Funkenkranz
    if (endSide && endT >= 0 && endT < 1800) {
      const k = endT / 1800, ex = toX(endX), ey = toY(endY), ec = SIDE_GLOW[endSide]
      add.add(ex, ey, 0, white, 6 + k * 12, (1 - k) * 1.0)
      add.add(ex, ey, 0, colOf('#ffb060'), 3 + k * 8, (1 - k) * 0.9)
      rings.add(ex, ey, 0, ec, 4 + k * 34, (1 - k) * 0.9)
      if (k > 0.12) rings.add(ex, ey, 0, white, 3 + (k - 0.12) * 26, (1 - k) * 0.6)
      for (let i = 0; i < 16; i++) { const a = i * 0.39 + 0.7 * (i % 3), r = k * (6 + (i % 4) * 3.5); add.add(ex + Math.cos(a) * r, ey + Math.sin(a) * r * 0.7, Math.sin(i) * 2, i % 2 ? white : colOf('#ffdcb4'), 0.45, 1 - k) }
    }
    add.flush(); rings.flush(); soft.flush(); lines.flush()
    renderer.render(scene, camera)
  }

  function dispose() {
    gone = true
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : []
      for (const x of mats) x.dispose()
    })
    glowTex.dispose(); ringTex.dispose(); skin.dispose()
    unguard(); releaseRenderer(renderer)
  }
  return { render, dispose }
}
