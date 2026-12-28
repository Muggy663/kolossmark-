// v0.106 k3: 3D-Gegnermodelle für die Kampfwiederholung (battle3d.ts). Jede Gegnerart bekommt einen eigenen Körper.
// Zuerst werden glTF-Modelle aus public/models/enemies/ (Paket k6, Blender) versucht, sonst gelten die prozeduralen Modelle hier.
// Alle Geometrien einer Art werden einmal angelegt und geteilt; die einfache Variante (Handy, sparsam) lässt Zierteile weg.
import * as THREE from 'three'
import { ENEMY_MODEL_KEYS, enemyColor, kindOfKey } from './shared/k3enemy'

export interface Body { rx: number; ry: number; rz: number; cy: number }
export interface EnemyModelOpts { simple: boolean; still: boolean; body: Body }
export interface EnemyModel {
  group: THREE.Group
  /** true: der Standard-Rücken des Kolosses wird ausgeblendet (eigener Körper im Modell). */
  hideBody: boolean
  /** Tönung des Standard-Rückens, falls er bleibt. */
  bodyColor: number; bodyEmissive: number
  anim(t: number, hit: boolean): void
}

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) } return h >>> 0 }
const col = (s: string) => new THREE.Color(s)

/** Kleine Werkzeugkiste: geteilte Geometrien und Materialien je Aufruf. */
function kit(color: string) {
  const c = col(color)
  const glow = new THREE.MeshBasicMaterial({ color: c })
  const bone = new THREE.MeshStandardMaterial({ color: 0xcfd8e6, roughness: 0.5, metalness: 0.15, emissive: c.clone().multiplyScalar(0.12), emissiveIntensity: 0.6 })
  const flesh = new THREE.MeshStandardMaterial({ color: c.clone().multiplyScalar(0.28), roughness: 0.6, metalness: 0.2, emissive: c.clone().multiplyScalar(0.18), emissiveIntensity: 0.7 })
  const ghost = new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: 0.4, depthWrite: false })
  const g = {
    sphere: new THREE.SphereGeometry(1, 14, 10), sphereLo: new THREE.SphereGeometry(1, 8, 6),
    cone: new THREE.ConeGeometry(1, 1, 6), coneLo: new THREE.ConeGeometry(1, 1, 4),
    box: new THREE.BoxGeometry(1, 1, 1), ico: new THREE.IcosahedronGeometry(1, 0),
    torus: new THREE.TorusGeometry(1, 0.08, 6, 24), torusLo: new THREE.TorusGeometry(1, 0.1, 4, 12),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 8), fil: new THREE.CylinderGeometry(0.4, 1, 1, 5),
    lattice: new THREE.IcosahedronGeometry(1, 1),
  }
  const mesh = (p: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); p.add(m); return m
  }
  return { c, glow, bone, flesh, ghost, g, mesh }
}

/** Zähne/Dornen entlang einer Linie auf dem Rücken-Bogen (nur Teile vor der Turmzone x < −14 bleiben frei). */
function spikes(k: ReturnType<typeof kit>, root: THREE.Group, b: Body, n: number, size: number, from = -0.1, to = 0.95, mat?: THREE.Material) {
  for (let i = 0; i < n; i++) {
    const q = from + (to - from) * (n === 1 ? 0.5 : i / (n - 1))
    const x = q * b.rx, y = b.cy + b.ry * Math.sqrt(Math.max(0, 1 - q * q)) * 0.98
    const m = k.mesh(root, k.g.cone, mat ?? k.bone, x, y + size * 0.4, 0, size * 0.3, size, size * 0.3)
    m.rotation.z = -q * 0.9
  }
}

export function buildEnemyModel(key: string, o: EnemyModelOpts): EnemyModel {
  const { body: b, simple } = o
  const color = enemyColor(key), k = kit(color), root = new THREE.Group()
  const kind = kindOfKey(key)
  const animFns: ((t: number, hit: boolean) => void)[] = []
  let hideBody = false
  let bodyColor = 0x1c2850, bodyEmissive = 0x6fd8ff
  const eye = (z: number, s = 0.9) => k.mesh(root, simple ? k.g.sphereLo : k.g.sphere, k.glow, b.rx * 0.82, b.cy + b.ry * 0.38, z, s)
  const cnt = (n: number) => simple ? Math.max(1, Math.ceil(n / 2)) : n

  if (kind === 'wal') {
    const lvl = key === 'wal-s' ? 0 : key === 'wal-m' ? 1 : 2
    bodyColor = [0x1c3a58, 0x1c2850, 0x2a1c58][lvl]; bodyEmissive = col(color).getHex()
    // Schwanzflosse (zwei flache Zapfen) und Seitenflossen
    const fluke = (s: number) => { const m = k.mesh(root, k.g.cone, k.flesh, -b.rx * 1.02, b.cy + 2 * s, 0, 1.2 + lvl * 0.4, 7 + lvl * 2, 0.35); m.rotation.z = Math.PI / 2 + 0.6 * s; return m }
    fluke(1); fluke(-1)
    for (const s of [1, -1]) { const f = k.mesh(root, k.g.cone, k.flesh, b.rx * 0.2, b.cy - b.ry * 0.45, b.rz * 0.95 * s, 1.4, 8 + lvl * 2, 0.3); f.rotation.set(0.9 * s, 0, -0.5) }
    eye(b.rz * 0.5); eye(-b.rz * 0.5)
    spikes(k, root, b, cnt(3 + lvl * 3), 2.4 + lvl * 1.2, 0.05, 0.9)
    if (lvl >= 1 && !simple) for (let i = 0; i < 4; i++) { const r = k.mesh(root, k.g.torus, k.glow, b.rx * (0.05 + i * 0.2), b.cy, 0, b.rz * 0.97, b.ry * 0.97, 1); r.rotation.y = Math.PI / 2; r.scale.z = 0.18 }
    if (lvl === 2) { const crown = k.mesh(root, k.g.cone, k.bone, b.rx * 0.95, b.cy + b.ry * 0.5, 0, 1.1, 8, 1.1); crown.rotation.z = -1.1 }
    const eyes = root.children.filter((c) => (c as THREE.Mesh).material === k.glow)
    animFns.push((t, hit) => { const s = (hit ? 1.5 : 1) * (0.9 + 0.12 * Math.sin(t / 380)); eyes.forEach((e) => e.scale.setScalar(0.9 * s)) })
  } else if (key === 'brutmutter') {
    bodyColor = 0x3a2418; bodyEmissive = 0xff9a5a
    for (const s of [1, -1]) { const m = k.mesh(root, k.g.cone, k.bone, b.rx * 1.02, b.cy - 2, 5 * s, 1.6, 12, 1.6); m.rotation.z = -1.45; m.rotation.x = 0.35 * s }
    const eggs: THREE.Object3D[] = []
    const n = cnt(14)
    for (let i = 0; i < n; i++) { const a = i * 2.4, e = k.mesh(root, simple ? k.g.sphereLo : k.g.sphere, i % 3 ? k.flesh : k.glow, -b.rx * 0.6 + (i / n) * b.rx * 1.3, b.cy - b.ry * 0.5 - Math.sin(a) * 2.2, Math.cos(a) * b.rz * 0.8, 2.2 + (i % 3) * 0.7); eggs.push(e) }
    eye(b.rz * 0.45, 1.2); eye(-b.rz * 0.45, 1.2)
    spikes(k, root, b, cnt(6), 3, 0.1, 0.9)
    animFns.push((t, hit) => eggs.forEach((e, i) => { const s = 1 + 0.08 * Math.sin(t / 300 + i) + (hit ? 0.12 : 0); e.scale.setScalar((2.2 + (i % 3) * 0.7) * s) }))
  } else if (key === 'urkoloss') {
    bodyColor = 0x2a2c3c; bodyEmissive = 0xffd070
    // Panzerplatten in Reihen, goldene Risse, Hornkrone
    const rows = cnt(5)
    for (let i = 0; i < rows; i++) for (const s of [-1, 0, 1]) {
      const q = -0.2 + (i / Math.max(1, rows - 1)) * 1.1, x = q * b.rx, y = b.cy + b.ry * Math.sqrt(Math.max(0, 1 - q * q)) * 0.9
      const m = k.mesh(root, k.g.box, k.bone, x, y - Math.abs(s) * 4, s * b.rz * 0.55, 5, 1.6, 4.5); m.rotation.z = -q * 0.8; m.rotation.x = s * 0.5
    }
    for (let i = 0; i < 7; i++) k.mesh(root, k.g.box, k.glow, -b.rx * 0.5 + i * 8, b.cy + b.ry * 0.97, (i % 2 ? 1 : -1) * 6, 0.25, 0.25, 7 + (i % 3))
    for (let i = 0; i < cnt(5); i++) { const m = k.mesh(root, k.g.cone, k.bone, b.rx * 0.9, b.cy + b.ry * 0.6, (i - 2) * 4, 1.2, 9 - Math.abs(i - 2) * 1.5, 1.2); m.rotation.z = -0.9 }
    eye(b.rz * 0.4, 1.3); eye(-b.rz * 0.4, 1.3)
  } else if (key === 'sternfresser') {
    bodyColor = 0x2a1830; bodyEmissive = 0xff5a8a
    // Schlund vorn: Zahnring mit leuchtendem Kern
    const mouth = new THREE.Group(); mouth.position.set(b.rx * 1.0, b.cy, 0); root.add(mouth)
    const ring = k.mesh(mouth, k.g.torus, k.glow, 0, 0, 0, b.rz * 0.8, b.rz * 0.8, 1.2); ring.rotation.y = Math.PI / 2
    const core = k.mesh(mouth, simple ? k.g.sphereLo : k.g.sphere, k.glow, -1, 0, 0, 5)
    const teeth = cnt(12)
    for (let i = 0; i < teeth; i++) { const a = (i / teeth) * Math.PI * 2, m = k.mesh(mouth, k.g.cone, k.bone, 0, Math.cos(a) * b.rz * 0.8, Math.sin(a) * b.rz * 0.8, 1.1, 5, 1.1); m.rotation.x = a; m.rotation.z = -Math.PI / 2 }
    spikes(k, root, b, cnt(7), 4.5, -0.1, 0.9)
    for (let i = 0; i < cnt(6); i++) { const a = i * 1.05; const st = k.mesh(root, k.g.ico, k.glow, -b.rx * 0.5 + i * 7, b.cy + b.ry * 0.7 + Math.sin(a) * 2, Math.cos(a * 2) * 8, 0.8); st.userData.ph = a }
    const stars = root.children.filter((c) => c.userData.ph !== undefined)
    animFns.push((t, hit) => { core.scale.setScalar(5 * (0.85 + 0.2 * Math.sin(t / 240) + (hit ? 0.5 : 0))); mouth.rotation.x = t / 4000; stars.forEach((s) => { s.rotation.y = t / 500 + s.userData.ph }) })
  } else if (key === 'torhueter') {
    bodyColor = 0x1c3a38; bodyEmissive = 0x8affc8
    // Sprungtor-Ring vor dem Rücken: zwei Säulen, großer Ring, Energiescheibe
    const gate = new THREE.Group(); gate.position.set(b.rx * 1.02, b.cy + b.ry * 0.4, 0); root.add(gate)
    const ring = k.mesh(gate, k.g.torus, k.glow, 0, 0, 0, 15, 15, 1); ring.rotation.y = Math.PI / 2; ring.scale.z = 0.5
    const disc = k.mesh(gate, k.g.cyl, new THREE.MeshBasicMaterial({ color: k.c, transparent: true, opacity: 0.2, depthWrite: false }), 0, 0, 0, 14, 0.2, 14); disc.rotation.z = Math.PI / 2
    for (const s of [1, -1]) k.mesh(gate, k.g.box, k.bone, 0, -9, 13 * s, 2.4, 14, 2.4)
    const orbit = cnt(6)
    const bits = Array.from({ length: orbit }, (_, i) => k.mesh(gate, k.g.ico, k.glow, 0, 0, 0, 0.9 + (i % 2) * 0.4))
    spikes(k, root, b, cnt(5), 3, 0.0, 0.8)
    animFns.push((t, hit) => { ring.rotation.x = t / 3000; disc.scale.set(14, 0.2, 14); bits.forEach((m, i) => { const a = t / 700 + (i / orbit) * Math.PI * 2; m.position.set(0, Math.cos(a) * 15, Math.sin(a) * 15) }); (disc.material as THREE.MeshBasicMaterial).opacity = hit ? 0.5 : 0.2 })
  } else if (kind === 'riss') {
    // Riss-Gegner: violette Splitter, Art je Schlüssel (Zahl der Orbiter, Dornen, Fäden)
    const h = hash(key)
    bodyColor = 0x241838; bodyEmissive = col(color).getHex()
    const orb = cnt(5 + (h % 5))
    const shards = Array.from({ length: orb }, (_, i) => k.mesh(root, k.g.ico, i % 2 ? k.glow : k.bone, 0, 0, 0, 1.3 + (i % 3) * 0.7))
    spikes(k, root, b, cnt(3 + (h >> 3) % 5), 3 + (h >> 6) % 3, 0.05, 0.9)
    if (/nessel|brut|tiefen/.test(key)) for (let i = 0; i < cnt(8); i++) { const f = k.mesh(root, k.g.fil, k.flesh, -b.rx * 0.2 + i * 5, b.cy + b.ry * 0.85, ((i % 3) - 1) * 7, 0.7, 9, 0.7); f.userData.ph = i }
    if (/gift|panzer/.test(key)) for (let i = 0; i < cnt(6); i++) k.mesh(root, simple ? k.g.sphereLo : k.g.sphere, k.glow, b.rx * (0.1 + i * 0.12), b.cy + b.ry * 0.6, ((i % 2) * 2 - 1) * b.rz * 0.5, 1.2)
    eye(b.rz * 0.4, 1.1); eye(-b.rz * 0.4, 1.1)
    const fils = root.children.filter((c) => c.userData.ph !== undefined)
    animFns.push((t, hit) => { shards.forEach((m, i) => { const a = t / (900 + i * 130) + i * 2.4; m.position.set(Math.cos(a) * 44, b.cy + b.ry + 6 + Math.sin(a * 1.7) * 5, Math.sin(a) * 24); m.rotation.set(a, a * 0.7, 0) }); fils.forEach((f) => { f.rotation.z = Math.sin(t / 420 + (f.userData.ph as number)) * (hit ? 0.5 : 0.25) }) })
  } else if (key === 'echo') {
    // Turm-Echo: gläserner Geist des früheren Kampfes (Drahtgitter) mit kreisenden Ringen
    hideBody = false; bodyColor = 0x14302c; bodyEmissive = 0x9fffd0
    const lat = k.mesh(root, k.g.lattice, k.ghost, 0, b.cy, 0, 1); lat.scale.set(b.rx * 1.08, b.ry * 1.12, b.rz * 1.1)
    const r1 = k.mesh(root, k.g.torus, k.glow, 0, b.cy + b.ry * 0.2, 0, b.rx * 0.9, b.rx * 0.9, 1), r2 = k.mesh(root, k.g.torus, k.glow, 0, b.cy + b.ry * 0.2, 0, b.rx * 0.7, b.rx * 0.7, 1)
    r1.rotation.x = Math.PI / 2; r2.rotation.x = Math.PI / 2; r1.scale.z = r2.scale.z = 0.3
    animFns.push((t, hit) => { r1.rotation.z = t / 2400; r2.rotation.z = -t / 1800; r1.position.y = b.cy + b.ry * 0.2 + Math.sin(t / 700) * 1.2; (lat.material as THREE.MeshBasicMaterial).opacity = hit ? 0.8 : 0.4 })
  } else if (key === 'piraten' || key === 'mutterschiff') {
    // Flaggschiff im Hintergrund der Piratenseite: Rumpf, Brücke, Triebwerksglühen; das Mutterschiff ist größer, mit Hangarring und Begleitern
    const big = key === 'mutterschiff', sc = big ? 2.2 : 1
    const ship = new THREE.Group(); root.add(ship)
    k.mesh(ship, k.g.box, k.flesh, 0, 0, 0, 14 * sc, 2.6 * sc, 4.2 * sc)
    const nose = k.mesh(ship, k.g.cone, k.bone, -8.4 * sc, 0, 0, 2.2 * sc, 3.6 * sc, 2.2 * sc); nose.rotation.z = Math.PI / 2
    k.mesh(ship, k.g.box, k.bone, 1 * sc, 2 * sc, 0, 4 * sc, 1.8 * sc, 2.4 * sc)
    for (const s of [1, -1]) { const w = k.mesh(ship, k.g.box, k.bone, 3 * sc, -0.4 * sc, 4 * sc * s, 6 * sc, 0.4 * sc, 3.2 * sc); w.rotation.y = 0.5 * s; k.mesh(ship, simple ? k.g.sphereLo : k.g.sphere, k.glow, 7.2 * sc, 0, 1.4 * sc * s, 0.8 * sc) }
    if (big) { const hr = k.mesh(ship, k.g.torus, k.glow, 0, 0, 0, 7.5, 7.5, 1); hr.rotation.y = Math.PI / 2; hr.scale.z = 0.4; for (let i = 0; i < cnt(6); i++) k.mesh(ship, k.g.box, k.bone, -6 + i * 2.4, 3.3 * sc, 0, 1.2, 0.6, 0.8) }
    const engine = k.mesh(ship, simple ? k.g.sphereLo : k.g.sphere, k.glow, 7.4 * sc, 0, 0, 1.4 * sc, 1.4 * sc, 1.4 * sc)
    if (big) for (const s of [1, -1]) { const esc = new THREE.Group(); esc.scale.setScalar(0.28); esc.position.set(-10, 4 * s, 14 * s); esc.add(ship.clone()); root.add(esc) }
    ship.position.set(0, 12, -14); ship.rotation.y = 0
    animFns.push((t, hit) => { ship.position.y = 12 + Math.sin(t / 900) * 0.8; engine.scale.setScalar(sc * (1.4 + 0.3 * Math.sin(t / 90)) * (hit ? 1.3 : 1)) })
    hideBody = false; bodyColor = 0x1c2850; bodyEmissive = 0x6fd8ff
  }
  const anim = o.still ? (() => {}) : (t: number, hit: boolean) => { for (const f of animFns) f(t, hit) }
  if (o.still) animFns.forEach((f) => f(0, false))
  return { group: root, hideBody, bodyColor, bodyEmissive, anim }
}

// ── glTF aus Paket k6 (optional, lazy, Fehler still) ──
let manifest: Promise<Record<string, string> | null> | null = null
const base = () => (typeof import.meta !== 'undefined' && (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL) || '/'
/** Pfad je Schlüssel aus public/models/enemies/manifest.json; akzeptiert { key: pfad }, { models: {…} } oder eine Liste von Schlüsseln. */
export function parseEnemyManifest(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  const put = (k: string, v?: unknown) => { if (ENEMY_MODEL_KEYS.includes(k)) out[k] = typeof v === 'string' && v ? v : `models/enemies/${k}.glb` }
  const src = (raw && typeof raw === 'object' && !Array.isArray(raw) && 'models' in raw ? (raw as { models: unknown }).models : raw)
  if (Array.isArray(src)) for (const x of src) { if (typeof x === 'string') put(x); else if (x && typeof x === 'object' && typeof (x as { key?: unknown }).key === 'string') put((x as { key: string }).key, (x as { file?: unknown; path?: unknown }).file ?? (x as { path?: unknown }).path) }
  else if (src && typeof src === 'object') for (const [k, v] of Object.entries(src as Record<string, unknown>)) put(k, v)
  return out
}
export function enemyManifest(): Promise<Record<string, string> | null> {
  return manifest ??= fetch(base() + 'models/enemies/manifest.json').then((r) => r.ok ? r.json() : null).then((j) => j ? parseEnemyManifest(j) : null).catch(() => null)
}
/** Lädt das Modell des Gegners, falls k6 es geliefert hat. Sonst null (dann gilt das prozedurale Modell). */
export async function loadEnemyGlb(key: string): Promise<THREE.Object3D | null> {
  try {
    const m = await enemyManifest()
    const path = m?.[key]
    if (!path) return null
    const [{ GLTFLoader }, { DRACOLoader }] = await Promise.all([import('three/examples/jsm/loaders/GLTFLoader.js'), import('three/examples/jsm/loaders/DRACOLoader.js')])
    const loader = new GLTFLoader()
    const draco = new DRACOLoader(); draco.setDecoderPath(base() + 'draco/'); draco.setDecoderConfig({ type: 'wasm' }); loader.setDRACOLoader(draco)
    const url = /^(https?:)?\//.test(path) ? path : base() + path
    const g = await loader.loadAsync(url)
    draco.dispose()
    return g.scene
  } catch { return null }
}
