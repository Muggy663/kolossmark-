<script setup lang="ts">
// 3D-Ebene der Sternenkarte (Three.js): Sterne, Nebel, Sonne, Planeten und Kolosse als beleuchtete Körper.
// Die 2D-Karte liegt transparent darüber (Bahnen, Namen, Flotten). Gesteuert über render() aus StarMap.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { planetTextures, ringTexture, atmosphereMaterial } from '../planetTex'
import { GATE_SERAPH, GATE_VORRH, generateSystem, WORLD_SEED } from '../shared/world'
import { VORRH } from '../shared/vorrh'

export interface MapBody { id: string; x: number; y: number; ang: number; size: number; hue: number; kind: 'me' | 'ally' | 'wild' | 'boss' | 'player' | 'swarm'; sel: boolean }
export interface MapFrame { w: number; h: number; camX: number; camY: number; zoom: number; tilt?: number; planets: { id: string; x: number; y: number; r: number; color: string }[]; bodies: MapBody[] }

const emit = defineEmits<{ failed: [] }>()
/** Welches System: Seraph-7 (Standard) oder Vorrh-12 hinter dem Sprungtor. */
const props = defineProps<{ system?: 'seraph' | 'vorrh' }>()
const isVorrh = props.system === 'vorrh'
const host = ref<HTMLDivElement | null>(null)
let renderer: THREE.WebGLRenderer | null = null
let scene: THREE.Scene, camera: THREE.OrthographicCamera, starLayer: THREE.Group, nebLayer: THREE.Group
const planetMeshes = new Map<string, THREE.Group>()
let mobile = false, planetGeo: THREE.SphereGeometry | null = null, sunMesh: THREE.Mesh | null = null
const rockLayers: THREE.InstancedMesh[] = []
const bodyMeshes = new Map<string, THREE.Group>()
let bodyGeo: THREE.BufferGeometry, finGeo: THREE.BufferGeometry, glowTex: THREE.Texture
/** Wal aus Blender (koloss_mini.glb): Haut- und Augen-Geometrie, auf die Länge des alten Körpers gebracht. */
let whale: { skin: THREE.BufferGeometry; eye: THREE.BufferGeometry | null } | null = null
const eyeMats = new Map<number, THREE.MeshBasicMaterial>()
/** Uralte mit eigenem Modell (uralte.glb): Wal plus Merkmale, je Material eine Geometrie. */
type BossModel = { skin: THREE.BufferGeometry; eye: THREE.BufferGeometry | null; parts: { geo: THREE.BufferGeometry; mat: string }[] }
const bossModels = new Map<string, BossModel>()
const BOSS_NODE: Record<string, string> = { brutmutter: 'U_brutmutter', urkoloss: 'U_urkoloss', sternfresser: 'U_sternfresser', 'v-hueter': 'U_hueter' }
let bossMats: Record<string, THREE.Material> | null = null
function bossMat(name: string, glowCol: number): THREE.Material {
  bossMats ??= {
    U_Armor: new THREE.MeshStandardMaterial({ color: 0x241f2e, roughness: 0.35, metalness: 0.75 }),
    U_Bone: new THREE.MeshStandardMaterial({ color: 0xd8d0bc, roughness: 0.55, metalness: 0.05 }),
    U_Crystal: new THREE.MeshStandardMaterial({ color: 0x9fe8ff, roughness: 0.1, emissive: 0x4ab8ff, emissiveIntensity: 1.1, transparent: true, opacity: 0.9 }),
  }
  if (name === 'U_Glow') { let m = eyeMats.get(glowCol); if (!m) { m = new THREE.MeshBasicMaterial({ color: glowCol }); eyeMats.set(glowCol, m) } return m }
  return bossMats[name] ?? bossMats.U_Armor
}
async function loadWhale() {
  try {
    const loader = new GLTFLoader()
    const draco = new DRACOLoader(); draco.setDecoderPath(import.meta.env.BASE_URL + 'draco/'); draco.setDecoderConfig({ type: 'wasm' })
    loader.setDRACOLoader(draco)
    const g = await loader.loadAsync(import.meta.env.BASE_URL + 'models/kolossmark/koloss_mini.glb')
    let skin: THREE.BufferGeometry | null = null, eye: THREE.BufferGeometry | null = null
    g.scene.updateMatrixWorld(true)
    g.scene.traverse((x) => {
      const m = x as THREE.Mesh
      if (!m.isMesh) return
      const geo = m.geometry.clone().applyMatrix4(m.matrixWorld)
      if ((m.material as THREE.Material).name === 'KO_Eye') eye = geo; else skin = geo
    })
    if (!skin) return
    // Länge wie der bisherige Körper (Kopf bei +x, Rücken zur Kamera)
    const box = new THREE.Box3().setFromBufferAttribute((skin as THREE.BufferGeometry).getAttribute('position') as THREE.BufferAttribute)
    const k = 5.8 / (box.max.x - box.min.x), cx = (box.max.x + box.min.x) / 2
    const fit = new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(new THREE.Matrix4().makeScale(k, k, k)).premultiply(new THREE.Matrix4().makeTranslation(-cx * k + 0.3, 0, 0))
    ;(skin as THREE.BufferGeometry).applyMatrix4(fit); (eye as THREE.BufferGeometry | null)?.applyMatrix4(fit)
    whale = { skin, eye }
    try {
      const u = await loader.loadAsync(import.meta.env.BASE_URL + 'models/kolossmark/uralte.glb')
      u.scene.updateMatrixWorld(true)
      for (const [id, node] of Object.entries(BOSS_NODE)) {
        const root = u.scene.getObjectByName(node)
        if (!root) continue
        const buckets = new Map<string, THREE.BufferGeometry[]>()
        root.traverse((x) => {
          const m = x as THREE.Mesh
          if (!m.isMesh) return
          let geo = m.geometry.clone().applyMatrix4(m.matrixWorld).applyMatrix4(fit)
          for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a)
          if (geo.index) geo = geo.toNonIndexed()
          const name = (m.material as THREE.Material).name
          const l = buckets.get(name) ?? []; l.push(geo); buckets.set(name, l)
        })
        const one = (l?: THREE.BufferGeometry[]) => !l?.length ? null : l.length === 1 ? l[0] : mergeGeometries(l)
        const bSkin = one(buckets.get('KO_Skin'))
        if (!bSkin) continue
        bossModels.set(id, { skin: bSkin, eye: one(buckets.get('KO_Eye')), parts: [...buckets].filter(([k]) => k.startsWith('U_')).map(([mat, l]) => ({ geo: one(l)!, mat })).filter((p) => p.geo) })
      }
    } catch { /* Uralte bleiben normale Wale */ }
    // Schon gezeichnete Kolosse neu aufbauen
    for (const [, grp] of bodyMeshes) scene.remove(grp)
    bodyMeshes.clear()
  } catch { /* bleibt beim einfachen Körper */ }
}
// Animierte Kulissen: Sprungtor, Asteroidengürtel, pulsierende Sonne
let gateRings: THREE.Mesh[] = [], gateCore: THREE.Sprite | null = null, beltLayers: THREE.Points[] = [], sunCorona: THREE.Sprite[] = []

/** Weicher runder Leuchtfleck als Textur. */
function makeGlow() {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r; g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
const sprite = (color: THREE.ColorRepresentation, size: number, opacity = 1) => {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }))
  s.scale.set(size, size, 1); return s
}

function makeBodyGeo() {
  // Walkörper entlang x, flach in z (Kamera blickt von oben)
  const g = new THREE.SphereGeometry(1, 32, 16)
  const pos = g.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * 2.4, y = pos.getY(i) * 0.8, z = pos.getZ(i) * 0.6
    const k = x < 0 ? 1 + (x / 2.4) * 0.6 : 1 - (x / 2.4) ** 4 * 0.2
    pos.setXYZ(i, x, y * k, z * k)
  }
  g.computeVertexNormals()
  return g
}

function bodyFor(b: MapBody): THREE.Group {
  let grp = bodyMeshes.get(b.id)
  if (grp) return grp
  grp = new THREE.Group()
  const base = new THREE.Color().setHSL(b.hue / 360, b.kind === 'wild' ? 0.25 : 0.55, b.kind === 'wild' ? 0.32 : 0.45)
  // Haut mit feuchtem Glanz (Klarlack) statt Plastik
  const mat = new THREE.MeshPhysicalMaterial({ color: base, roughness: 0.5, metalness: 0.1, clearcoat: 0.7, clearcoatRoughness: 0.3, emissive: new THREE.Color().setHSL(b.hue / 360, 0.8, 0.12), emissiveIntensity: 0.8 })
  const glowCol = b.kind === 'me' ? 0xffd76a : b.kind === 'ally' ? 0x7dffb0 : b.kind === 'boss' ? 0xff7a30 : b.kind === 'swarm' ? 0xff3ad0 : new THREE.Color().setHSL(b.hue / 360, 0.9, 0.6).getHex()
  const boss = b.kind === 'boss' ? bossModels.get(b.id) : undefined
  if (boss) {
    grp.add(new THREE.Mesh(boss.skin, mat))
    if (boss.eye) grp.add(new THREE.Mesh(boss.eye, bossMat('U_Glow', glowCol)))
    // Panzer in der Farbe des Uralten, nur dunkler und metallisch
    const armor = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(b.hue / 360, 0.35, 0.3), roughness: 0.35, metalness: 0.6, emissive: new THREE.Color().setHSL(b.hue / 360, 0.8, 0.07) })
    for (const p of boss.parts) grp.add(new THREE.Mesh(p.geo, p.mat === 'U_Armor' ? armor : bossMat(p.mat, glowCol)))
  } else if (whale) {
    grp.add(new THREE.Mesh(whale.skin, mat))
    if (whale.eye) {
      let em = eyeMats.get(glowCol)
      if (!em) { em = new THREE.MeshBasicMaterial({ color: glowCol }); eyeMats.set(glowCol, em) }
      grp.add(new THREE.Mesh(whale.eye, em))
    }
  } else {
    const body = new THREE.Mesh(bodyGeo, mat); grp.add(body)
    const tail = new THREE.Mesh(finGeo, mat); tail.position.x = -2.55; tail.rotation.z = Math.PI / 2; tail.scale.set(1, 1, 0.25); grp.add(tail)
    for (const s of [1, -1]) { const f = new THREE.Mesh(finGeo, mat); f.scale.set(0.6, 0.7, 0.2); f.position.set(0.3, s * 0.85, 0); f.rotation.z = s * 2.3; grp.add(f) }
  }
  const halo = sprite(glowCol, 7, b.kind === 'wild' ? 0.25 : 0.55); halo.position.z = -1; grp.add(halo)
  grp.userData.halo = halo
  grp.userData.mat = mat
  scene.add(grp); bodyMeshes.set(b.id, grp)
  return grp
}

/** Planet als Gruppe: Oberfläche (dreht sich), Wolken (etwas schneller), leuchtender Atmosphärenrand, bei Riesen ein Ringsystem. */
function planetFor(p: MapFrame['planets'][number]) {
  let g = planetMeshes.get(p.id)
  if (g) return g
  planetGeo ??= new THREE.SphereGeometry(1, mobile ? 40 : 56, mobile ? 24 : 36)
  const { surface, clouds, look } = planetTextures(p.id, p.color, mobile)
  g = new THREE.Group()
  const lava = look.kind === 'lava'
  const body = new THREE.Mesh(planetGeo, new THREE.MeshStandardMaterial({ map: surface, roughness: look.kind === 'ocean' ? 0.55 : look.kind === 'gas' ? 0.7 : 0.9, metalness: 0,
    emissive: lava ? 0xff6a20 : 0x000000, emissiveMap: lava ? surface : null, emissiveIntensity: lava ? 0.55 : 0 }))
  body.rotation.x = 0.4; g.add(body)
  if (clouds) {
    const cl = new THREE.Mesh(planetGeo, new THREE.MeshStandardMaterial({ map: clouds, transparent: true, depthWrite: false, roughness: 1 }))
    cl.scale.setScalar(1.018); body.add(cl); g.userData.clouds = cl
  }
  const atm = new THREE.Mesh(planetGeo, atmosphereMaterial(look.atmo, look.kind === 'gas' ? 0.8 : 1.15)); atm.scale.setScalar(1.07); g.add(atm)
  const halo = sprite(look.atmo, 3.0, 0.16); halo.position.z = -0.5; g.add(halo)
  if (look.rings) {
    const ring = new THREE.RingGeometry(1.45, 2.35, 96, 1)
    const pos = ring.attributes.position as THREE.BufferAttribute, uv = ring.attributes.uv as THREE.BufferAttribute
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) - 1.45) / 0.9, 0.5)
    const rm = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ map: ringTexture(p.color), transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: 0.85 }))
    rm.rotation.set(1.15, 0.25, 0); g.add(rm)
  }
  g.userData.body = body
  scene.add(g); planetMeshes.set(p.id, g)
  return g
}

/** Sonnenoberfläche: körnige Granulation mit hellen Fackeln (eine Textur, die Kugel dreht sich langsam). */
function sunTexture(blue: boolean) {
  const W = 256, H = 128, c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d')!, img = g.createImageData(W, H), d = img.data
  const lo = blue ? [150, 210, 255] : [255, 170, 70], hi = blue ? [245, 252, 255] : [255, 248, 220]
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    // feine Granulation (Konvektionszellen) statt grober Wellen
    const cell = Math.abs(Math.sin(x * 0.9 + Math.sin(y * 0.7) * 1.5) * Math.sin(y * 1.1 + Math.sin(x * 0.6) * 1.5))
    const k = 0.62 + 0.18 * cell + 0.08 * Math.sin(x * 0.05 + y * 0.08) + 0.12 * Math.random()
    const i = (y * W + x) * 4
    for (let j = 0; j < 3; j++) d[i + j] = lo[j] + (hi[j] - lo[j]) * Math.min(1, k)
    d[i + 3] = 255
  }
  g.putImageData(img, 0, 0)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
/** Echte Felsbrocken im Asteroidengürtel (ein InstancedMesh je Gürtel), leicht in der Rohstofffarbe getönt. */
function makeRocks(inner: number, outer: number, tint: number) {
  let geo = mergeVertices(new THREE.IcosahedronGeometry(1, 1))
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) { const k = 0.72 + 0.5 * Math.abs(Math.sin(pos.getX(i) * 5.1 + pos.getY(i) * 3.7 + pos.getZ(i) * 4.3)); pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k) }
  geo = geo.toNonIndexed(); geo.computeVertexNormals()
  const n = Math.round((mobile ? 70 : 170) * Math.max(1, (inner + outer) / 2 / 600))   // weiter außen liegende Gürtel sind länger
  const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(0x7a7480).lerp(new THREE.Color(tint), 0.25), roughness: 0.95, metalness: 0.05, flatShading: true })
  const inst = new THREE.InstancedMesh(geo, mat, n)
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3()
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, r = inner + Math.random() * (outer - inner), s = 1.2 + Math.random() ** 3 * 4.5
    v.set(Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 6)
    q.setFromEuler(e.set(Math.random() * 6, Math.random() * 6, Math.random() * 6)); sc.set(s, s * (0.6 + Math.random() * 0.5), s * (0.7 + Math.random() * 0.4))
    inst.setMatrixAt(i, m.compose(v, q, sc))
  }
  rockLayers.push(inst)
  return inst
}

/** Ein Bild zeichnen. Wird von der 2D-Karte jedes Frame aufgerufen. */
function render(f: MapFrame) {
  if (!renderer || document.hidden) return
  // Handys: höchstens 1,5-fache Pixeldichte (weniger Füllrate, weniger Akku)
  const dpr = Math.min(window.devicePixelRatio || 1, f.w < 760 || f.h < 520 ? 1.5 : 2)
  const size = renderer.getSize(new THREE.Vector2())
  if (size.x !== f.w || size.y !== f.h || renderer.getPixelRatio() !== dpr) { renderer.setPixelRatio(dpr); renderer.setSize(f.w, f.h, false) }
  // Orthografische Kamera passend zur 2D-Karte (y nach unten → in 3D gespiegelt), schräg von oben geneigt:
  // ein Punkt der Ebene landet so genau dort, wo die 2D-Karte ihn mit gestauchter y-Achse zeichnet
  const hw = f.w / 2 / f.zoom, hh = f.h / 2 / f.zoom, tl = f.tilt ?? 0
  camera.left = -hw; camera.right = hw; camera.top = hh; camera.bottom = -hh
  camera.position.set(f.camX, -f.camY - Math.sin(tl) * 1000, Math.cos(tl) * 1000)
  camera.up.set(0, 1, 0); camera.lookAt(f.camX, -f.camY, 0)
  camera.updateProjectionMatrix()
  const t = performance.now()
  // Sterne und Nebel mit Parallaxe (wandern langsamer als die Karte)
  starLayer.position.set(f.camX * 0.7, -f.camY * 0.7, -400); starLayer.scale.setScalar(1 / Math.pow(f.zoom, 0.7))
  nebLayer.position.set(f.camX * 0.85, -f.camY * 0.85, -300); nebLayer.scale.setScalar(1 / Math.pow(f.zoom, 0.75))
  nebLayer.rotation.z = t / 400000
  for (const p of f.planets) {
    const g = planetFor(p)
    g.position.set(p.x, -p.y, 0); g.scale.setScalar(p.r)
    ;(g.userData.body as THREE.Mesh).rotation.y = t / 9000
    const cl = g.userData.clouds as THREE.Mesh | undefined; if (cl) cl.rotation.y = t / 26000
  }
  const seen = new Set<string>()
  for (const b of f.bodies) {
    seen.add(b.id)
    const g = bodyFor(b)
    const s = b.size
    g.visible = true
    g.position.set(b.x, -b.y, 2 + s * 0.3)
    g.rotation.set(Math.sin(t / 900 + b.size) * 0.25, 0, -b.ang)   // leichtes Rollen beim Schwimmen
    g.scale.setScalar(s)
    const halo = g.userData.halo as THREE.Sprite
    halo.material.opacity = (b.sel ? 0.9 : b.kind === 'wild' ? 0.22 : 0.5) * (0.85 + 0.15 * Math.sin(t / 700 + s))
  }
  for (const [id, g] of bodyMeshes) if (!seen.has(id)) g.visible = false
  // Sprungtor: gegenläufige Ringe, die sich im Raum neigen, dazu ein atmender Kern
  gateRings.forEach((r, i) => { r.rotation.z = (i % 2 ? -1 : 1) * t / (1800 + i * 500); r.rotation.x = Math.sin(t / 2600 + i) * 0.6; r.rotation.y = Math.cos(t / 3100 + i) * 0.5 })
  if (gateCore) { const k = 0.8 + 0.2 * Math.sin(t / 500); gateCore.scale.set(70 * k, 70 * k, 1); gateCore.material.opacity = 0.45 + 0.25 * Math.sin(t / 700) }
  // Gürtel drehen sich langsam mit, die Sonne pulsiert sanft
  beltLayers.forEach((p, i) => { p.rotation.z = t / (240000 + i * 90000) })
  rockLayers.forEach((r, i) => { r.rotation.z = t / (240000 + i * 90000) })
  if (sunMesh) sunMesh.rotation.z = t / 60000
  sunCorona.forEach((s, i) => { const base = s.userData.base as number; const k = 1 + 0.04 * Math.sin(t / (1400 + i * 600) + i); s.scale.set(base * k, base * k, 1) })
  renderer.render(scene, camera)
}
defineExpose({ render })

onMounted(() => {
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' }) } catch { emit('failed'); return }
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.domElement.style.width = '100%'; renderer.domElement.style.height = '100%'
  host.value!.appendChild(renderer.domElement)
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x03040c)
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -4000, 9000); camera.position.z = 1000
  mobile = window.innerWidth <= 760 || window.innerHeight <= 520
  glowTex = makeGlow(); bodyGeo = makeBodyGeo(); finGeo = new THREE.ConeGeometry(0.5, 1.1, 3)
  void loadWhale()
  // Licht: die Sonne in der Mitte beleuchtet alles von innen, dazu etwas Umgebungslicht und Licht von oben
  scene.add(new THREE.AmbientLight(0x404a80, 0.55))
  const sunLight = new THREE.PointLight(isVorrh ? 0xbdf4ff : 0xffe0b0, 3.2, 0, 0); sunLight.position.set(0, 0, 60); scene.add(sunLight)
  const top = new THREE.DirectionalLight(0x9fb4ff, 0.6); top.position.set(0.3, 0.5, 1); scene.add(top)
  // Sonne mit mehrlagiger Korona
  // Vorrh-12: blauweißer Zwerg statt gelber Sonne
  const sun = new THREE.Mesh(new THREE.SphereGeometry(isVorrh ? 30 : 34, 48, 32), new THREE.MeshBasicMaterial({ map: sunTexture(isVorrh), color: 0xffffff }))
  sun.rotation.x = Math.PI / 2; scene.add(sun); sunMesh = sun
  for (const [c, s, o] of (isVorrh ? [[0xbdf4ff, 170, 0.9], [0x5ab8ff, 420, 0.45], [0x3a6aff, 900, 0.18]] : [[0xffd08a, 180, 0.9], [0xff9a40, 420, 0.45], [0xff6a30, 900, 0.18]]) as [number, number, number][]) { const sp = sprite(c, s, o); sp.userData.base = s; scene.add(sp); sunCorona.push(sp) }
  // Asteroidengürtel als funkelnde Punktringe in ihrer Rohstofffarbe
  for (const b of isVorrh ? VORRH.belts : generateSystem(WORLD_SEED).belts) {
    const n = Math.min(1800, Math.round(900 * Math.max(1, (b.inner + b.outer) / 2 / 600))), pts = new Float32Array(n * 3)   // große Ringe außen bekommen mehr Punkte
    for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = b.inner + Math.random() * (b.outer - b.inner); pts.set([Math.cos(a) * r, Math.sin(a) * r, (Math.random() - 0.5) * 8], i * 3) }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pts, 3))
    const col = b.resource === 'erz' ? 0xffb36a : b.resource === 'kristall' ? 0x7fe3ff : 0xff8ae0
    const p = new THREE.Points(geo, new THREE.PointsMaterial({ color: col, size: 2.4, sizeAttenuation: false, transparent: true, opacity: 0.55, map: glowTex, depthWrite: false, blending: THREE.AdditiveBlending }))
    scene.add(p); beltLayers.push(p)
    scene.add(makeRocks(b.inner, b.outer, col))
  }
  // Sprungtor nach Vorrh-12 (y gespiegelt wie die Karte)
  const gp = isVorrh ? GATE_VORRH : GATE_SERAPH
  const gate = new THREE.Group(); gate.position.set(gp.x, -gp.y, 4); scene.add(gate)
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(26 - i * 6, 1.4 - i * 0.3, 10, 64, Math.PI * 1.6), new THREE.MeshBasicMaterial({ color: i === 1 ? 0xc4f4ff : 0x7fe3ff, transparent: true, opacity: 0.9 - i * 0.2 }))
    gate.add(ring); gateRings.push(ring)
  }
  gateCore = sprite(0x7fe3ff, 70, 0.6); gate.add(gateCore)
  gate.add(sprite(0x5ab8ff, 160, 0.18))
  // Sterne in Tiefe
  starLayer = new THREE.Group(); scene.add(starLayer)
  for (const [n, sz, col] of [[1400, 2.2, 0xdfe8ff], [500, 3.4, 0xffe9c4], [300, 4.4, 0xc4fff0]] as const) {
    const pts = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) pts.set([(Math.random() - 0.5) * 6000, (Math.random() - 0.5) * 6000, -Math.random() * 300], i * 3)
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pts, 3))
    starLayer.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: col, size: sz, sizeAttenuation: false, transparent: true, opacity: 0.85, map: glowTex, depthWrite: false, blending: THREE.AdditiveBlending })))
  }
  // Nebelschleier
  nebLayer = new THREE.Group(); scene.add(nebLayer)
  for (const [x, y, s, c, o] of [[-900, 500, 2600, 0x5a2aaa, 0.35], [1100, -700, 2400, 0x1a5aaa, 0.3], [300, 1200, 1800, 0xaa2a7a, 0.22], [-1300, -1100, 2000, 0x2a8a9a, 0.2]] as const) {
    const sp = sprite(c, s, o); sp.position.set(x, y, 0); nebLayer.add(sp)
  }
})
onBeforeUnmount(() => {
  scene?.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose()) })
  renderer?.dispose(); renderer?.domElement.remove(); renderer = null
})
</script>

<template>
  <div ref="host" class="map3d" />
</template>

<style scoped>
/* Unter allem anderen in der Karte (negativer z-index innerhalb des Karten-Stapels) */
.map3d { position: absolute; inset: 0; pointer-events: none; z-index: -1; }
</style>
