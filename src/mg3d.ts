// 3D-Ebene für die Minispiele (Three.js). Die Spiellogik bleibt in 2D-Pixelkoordinaten; jedes Bild beschreibt die Spielobjekte als Liste,
// und diese Ebene stellt sie als beleuchtete 3D-Körper dar (Kristalle, Münzen, Quallen, Felsen, Karten, Ringe, Jäger, schwarzes Loch).
// Die Kamera ist so gesetzt, dass die Ebene z = 0 genau den Pixeln entspricht. So passt Antippen weiterhin auf die Körper.
import * as THREE from 'three'
import { aaOk } from './powerSaver'

export type Item3DType = 'crystal' | 'gold' | 'jelly' | 'rock' | 'giant' | 'streak' | 'orb' | 'card' | 'ship' | 'ring' | 'core' | 'hole'
export interface Item3D {
  type: Item3DType
  x: number; y: number
  /** Größe in Pixeln (Radius). */
  s: number
  rot?: number
  color?: string
  /** Tiefe 0,6 bis 1,3 wie bei den Spielobjekten. */
  z?: number
  hp?: number
  vx?: number; vy?: number
  born?: number
  lit?: boolean
  flip?: number; w?: number; h?: number; sym?: string; done?: boolean
  alpha?: number
  dim?: boolean
}

const FOV = 30
function radialTex(col: string) {
  const c = document.createElement('canvas'); c.width = c.height = 128
  const x = c.getContext('2d')!
  const g = x.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, col); g.addColorStop(0.4, col.replace(/[\d.]+\)$/, '0.3)')); g.addColorStop(1, col.replace(/[\d.]+\)$/, '0)'))
  x.fillStyle = g; x.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t
}
function faceTex(sym: string, w: number, h: number, back: boolean, done = false) {
  const c = document.createElement('canvas'); c.width = 160; c.height = Math.max(100, Math.round(160 * (h / w)))
  const x = c.getContext('2d')!
  const g = x.createLinearGradient(0, 0, c.width, c.height)
  if (back) { g.addColorStop(0, '#3a4aa8'); g.addColorStop(1, '#1a2060') } else { g.addColorStop(0, done ? '#2f9a6a' : '#3a78b8'); g.addColorStop(1, '#14204a') }
  x.fillStyle = g; x.beginPath(); x.roundRect(4, 4, c.width - 8, c.height - 8, 22); x.fill()
  x.strokeStyle = back ? 'rgba(180,200,255,0.5)' : done ? '#7dffb0' : '#9fe8ff'; x.lineWidth = 5; x.stroke()
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `${Math.round(c.height * 0.45)}px system-ui`; x.fillStyle = '#fff'
  x.fillText(back ? '✦' : sym, c.width / 2, c.height / 2 + 4)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}

type Obj = THREE.Group & { userData: { parts?: Record<string, THREE.Object3D> } }

export class Mg3D {
  renderer: THREE.WebGLRenderer
  scene = new THREE.Scene()
  camera = new THREE.PerspectiveCamera(FOV, 1, 10, 6000)
  private W = 300; private H = 400
  private pools = new Map<Item3DType, { objs: Obj[]; used: number }>()
  private geo = new Map<string, THREE.BufferGeometry>()
  private mats = new Map<string, THREE.Material>()
  private halo = new Map<string, THREE.SpriteMaterial>()
  private tex = new Map<string, THREE.Texture>()
  private key: THREE.DirectionalLight
  private rim: THREE.DirectionalLight
  shakeX = 0; shakeY = 0
  /** Kamera-Ruck bei Treffern (0 bis 1), klingt von selbst ab. */
  private punch = 0
  /** Schweifgeschwindigkeit der Sternenebenen (1 = normal). */
  warp = 1
  private bg = new THREE.Group()
  private layers: { pts: THREE.Points; speed: number; n: number }[] = []
  private nebulae: THREE.Sprite[] = []
  private pts!: THREE.Points
  private static readonly PMAX = 420
  private pPos = new Float32Array(Mg3D.PMAX * 3)
  private pCol = new Float32Array(Mg3D.PMAX * 4)
  private pBase = new Float32Array(Mg3D.PMAX * 3)
  private pVel = new Float32Array(Mg3D.PMAX * 3)
  private pLife = new Float32Array(Mg3D.PMAX)
  private pMaxLife = new Float32Array(Mg3D.PMAX)
  private pHead = 0
  private shocks: { m: THREE.Mesh; t0: number; life: number; r: number }[] = []
  private lastT = 0
  private dotTex: THREE.Texture | null = null
  private ownGeo: THREE.BufferGeometry[] = []

  constructor(canvas: HTMLCanvasElement, rimColor = '#7fa8ff') {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: aaOk(), powerPreference: 'low-power' })
    this.renderer.setClearColor(0x000000, 0)
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.scene.add(new THREE.HemisphereLight(0xcfd8ff, 0x2a2050, 1.0))
    this.key = new THREE.DirectionalLight(0xfff0d8, 2.6); this.key.position.set(-300, 500, 700); this.scene.add(this.key)
    this.rim = new THREE.DirectionalLight(new THREE.Color(rimColor), 1.6); this.rim.position.set(500, -200, -300); this.scene.add(this.rim)
    this.initFx()
  }
  // ───── Hintergrund (Parallax-Sterne, Nebel), Partikel, Schockwellen ─────
  private dot() {
    if (!this.dotTex) {
      const c = document.createElement('canvas'); c.width = c.height = 64
      const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)')
      x.fillStyle = g; x.fillRect(0, 0, 64, 64)
      this.dotTex = new THREE.CanvasTexture(c)
    }
    return this.dotTex
  }
  private initFx() {
    this.scene.add(this.bg)
    // drei Sternenebenen in unterschiedlicher Tiefe: je tiefer, desto langsamer (Parallax)
    const defs = [{ z: -1500, n: 70, size: 26, speed: 10 }, { z: -900, n: 50, size: 30, speed: 24 }, { z: -420, n: 28, size: 38, speed: 52 }]
    for (const d of defs) {
      const geo = new THREE.BufferGeometry(), arr = new Float32Array(d.n * 3)
      for (let i = 0; i < d.n; i++) { arr[i * 3] = (Math.random() - 0.5) * 2400; arr[i * 3 + 1] = (Math.random() - 0.5) * 2400; arr[i * 3 + 2] = d.z }
      geo.setAttribute('position', new THREE.BufferAttribute(arr, 3)); this.ownGeo.push(geo)
      const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: d.size, map: this.dot(), color: 0xdfe8ff, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }))
      pts.frustumCulled = false
      this.bg.add(pts); this.layers.push({ pts, speed: d.speed, n: d.n })
    }
    for (let i = 0; i < 2; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: radialTex('rgba(120,140,255,0.5)'), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5, fog: false }))
      s.position.set(i ? 420 : -380, i ? -520 : 560, -1700); s.scale.setScalar(2600)
      this.bg.add(s); this.nebulae.push(s)
    }
    // Partikel (ein Draw-Call für alle)
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(this.pPos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(this.pCol, 4)); this.ownGeo.push(geo)
    for (let i = 0; i < Mg3D.PMAX; i++) this.pPos[i * 3 + 2] = -99999
    this.pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 32, map: this.dot(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }))
    this.pts.frustumCulled = false; this.scene.add(this.pts)
    const ringGeo = new THREE.TorusGeometry(1, 0.03, 6, 64); this.ownGeo.push(ringGeo)
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }))
      m.visible = false; this.scene.add(m); this.shocks.push({ m, t0: 0, life: 1, r: 1 })
    }
  }
  /** Farbstimmung des Spiels: Nebelfarben und Sternfarbe. */
  setTheme(a: string, b: string, star: string) {
    const [ca, cb] = [new THREE.Color(a).lerp(new THREE.Color('#6a7cff'), 0.55), new THREE.Color(b).lerp(new THREE.Color('#ff6ad5'), 0.5)]
    ;[ca, cb].forEach((c, i) => { this.nebulae[i].material.map?.dispose(); this.nebulae[i].material.map = radialTex(hexToRgba('#' + c.getHexString(), 0.55)); this.nebulae[i].material.needsUpdate = true })
    const [r, g, bl] = star.split(',').map((v) => Number(v) / 255)
    for (const l of this.layers) (l.pts.material as THREE.PointsMaterial).color.setRGB(r, g, bl)
  }
  /** Funken-Explosion an einer Pixelposition (y nach unten). */
  burst(x: number, y: number, color: string, n = 14, speed = 160, life = 0.7) {
    const c = new THREE.Color(color), hw = this.W / 2, hh = this.H / 2
    for (let k = 0; k < n; k++) {
      const i = this.pHead; this.pHead = (this.pHead + 1) % Mg3D.PMAX
      const a = Math.random() * Math.PI * 2, sp = speed * (0.35 + Math.random() * 0.8)
      this.pPos[i * 3] = x - hw; this.pPos[i * 3 + 1] = hh - y; this.pPos[i * 3 + 2] = 4 + Math.random() * 20
      this.pVel[i * 3] = Math.cos(a) * sp; this.pVel[i * 3 + 1] = Math.sin(a) * sp; this.pVel[i * 3 + 2] = (Math.random() - 0.5) * 60
      this.pBase[i * 3] = c.r; this.pBase[i * 3 + 1] = c.g; this.pBase[i * 3 + 2] = c.b
      this.pLife[i] = this.pMaxLife[i] = life * (0.6 + Math.random() * 0.6)
    }
  }
  /** Leuchtender Schweif-Punkt (kurzlebig, wenig Tempo). */
  trail(x: number, y: number, color: string, vx = 0, vy = 0) {
    const c = new THREE.Color(color), hw = this.W / 2, hh = this.H / 2, i = this.pHead; this.pHead = (this.pHead + 1) % Mg3D.PMAX
    this.pPos[i * 3] = x - hw; this.pPos[i * 3 + 1] = hh - y; this.pPos[i * 3 + 2] = -6
    this.pVel[i * 3] = vx; this.pVel[i * 3 + 1] = -vy; this.pVel[i * 3 + 2] = 0
    this.pBase[i * 3] = c.r * 0.7; this.pBase[i * 3 + 1] = c.g * 0.7; this.pBase[i * 3 + 2] = c.b * 0.7
    this.pLife[i] = this.pMaxLife[i] = 0.35
  }
  /** Expandierender Lichtring. */
  shock(x: number, y: number, color: string, r = 90, life = 0.55) {
    const s = this.shocks.reduce((a, b) => (b.t0 < a.t0 ? b : a))
    s.t0 = this.lastT || performance.now(); s.life = life * 1000; s.r = r
    ;(s.m.material as THREE.MeshBasicMaterial).color.set(color)
    s.m.position.set(x - this.W / 2, this.H / 2 - y, 6); s.m.visible = true
  }
  /** Kurzer Kamera-Ruck (Zoom) für Treffer-Feedback. */
  kick(a = 0.6) { this.punch = Math.min(1, Math.max(this.punch, a)) }
  private updateFx(t: number) {
    const dt = this.lastT ? Math.min(0.05, (t - this.lastT) / 1000) : 0.016
    this.lastT = t
    const wob = t / 1000
    this.bg.position.set(Math.sin(wob / 6) * 26, Math.cos(wob / 8) * 18, 0)
    this.nebulae[0].material.rotation = wob / 40; this.nebulae[1].material.rotation = -wob / 55
    const lim = 1250
    for (const l of this.layers) {
      const a = l.pts.geometry.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < l.n; i++) { let y = a.getY(i) - l.speed * this.warp * dt; if (y < -lim) y += lim * 2; a.setY(i, y) }
      a.needsUpdate = true
    }
    for (let i = 0; i < Mg3D.PMAX; i++) {
      const L = this.pLife[i]
      if (L <= 0) { this.pCol[i * 4 + 3] = 0; continue }
      this.pLife[i] = L - dt
      const k = Math.max(0, L / this.pMaxLife[i]), kk = k * k
      this.pVel[i * 3] *= 0.97; this.pVel[i * 3 + 1] = this.pVel[i * 3 + 1] * 0.97 - 140 * dt
      this.pPos[i * 3] += this.pVel[i * 3] * dt; this.pPos[i * 3 + 1] += this.pVel[i * 3 + 1] * dt; this.pPos[i * 3 + 2] += this.pVel[i * 3 + 2] * dt
      this.pCol[i * 4] = Math.min(1, this.pBase[i * 3] * 1.3); this.pCol[i * 4 + 1] = Math.min(1, this.pBase[i * 3 + 1] * 1.3); this.pCol[i * 4 + 2] = Math.min(1, this.pBase[i * 3 + 2] * 1.3); this.pCol[i * 4 + 3] = kk
    }
    ;(this.pts.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true
    ;(this.pts.geometry.attributes.color as THREE.BufferAttribute).needsUpdate = true
    for (const s of this.shocks) {
      if (!s.m.visible) continue
      const k = (t - s.t0) / s.life
      if (k >= 1) { s.m.visible = false; continue }
      s.m.scale.setScalar(Math.max(1, s.r * (1 - Math.pow(1 - k, 3))))
      ;(s.m.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - k)
    }
    this.punch *= Math.pow(0.001, dt)
    return dt
  }

  resize(W: number, H: number, dpr: number) {
    this.W = W; this.H = H
    this.renderer.setPixelRatio(dpr); this.renderer.setSize(W, H, false)
    this.camera.aspect = W / H
    this.camera.updateProjectionMatrix()
  }

  // ───── Bausteine ─────
  private g(name: string, make: () => THREE.BufferGeometry) { let v = this.geo.get(name); if (!v) { v = make(); this.geo.set(name, v) } return v }
  private m<T extends THREE.Material>(name: string, make: () => T): T { let v = this.mats.get(name); if (!v) { v = make(); this.mats.set(name, v) } return v as T }
  private haloMat(col: string) {
    let v = this.halo.get(col)
    if (!v) {
      if (!this.tex.has(col)) this.tex.set(col, radialTex(col))
      v = new THREE.SpriteMaterial({ map: this.tex.get(col)!, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })
      this.halo.set(col, v)
    }
    return v
  }
  private sprite(col: string, size: number) { const s = new THREE.Sprite(this.haloMat(col)); s.scale.setScalar(size); return s }
  private crystalMat(color: string) {
    return this.m('crystal' + color, () => new THREE.MeshPhysicalMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.45), roughness: 0.12, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.1, flatShading: true }))
  }

  private make(type: Item3DType): Obj {
    const grp = new THREE.Group() as Obj
    grp.userData = { parts: {} }
    const P = grp.userData.parts!
    switch (type) {
      case 'crystal': case 'giant': {
        const body = new THREE.Mesh(this.g('oct', () => new THREE.OctahedronGeometry(1, 0)), this.crystalMat('#7fe3ff'))
        body.scale.set(0.72, 1.35, 0.72)
        const halo = this.sprite('rgba(140,220,255,0.7)', 4.4)
        grp.add(body, halo); P.body = body; P.halo = halo
        break
      }
      case 'gold': {
        const coin = new THREE.Mesh(this.g('coin', () => { const c = new THREE.CylinderGeometry(1, 1, 0.26, 32); c.rotateX(Math.PI / 2); return c }),
          this.m('gold', () => new THREE.MeshStandardMaterial({ color: 0xffd76a, metalness: 1, roughness: 0.28, emissive: 0x5a3a00, emissiveIntensity: 0.55 })))
        const rim = new THREE.Mesh(this.g('coinrim', () => new THREE.TorusGeometry(0.88, 0.09, 8, 36)), this.m('goldrim', () => new THREE.MeshStandardMaterial({ color: 0xfff0b0, metalness: 1, roughness: 0.2, emissive: 0x6a4a00, emissiveIntensity: 0.5 })))
        const halo = this.sprite('rgba(255,215,106,0.55)', 3.4)
        const pivot = new THREE.Group(); pivot.add(coin, rim)
        grp.add(pivot, halo); P.pivot = pivot
        break
      }
      case 'jelly': {
        const bell = new THREE.Mesh(this.g('bell', () => new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2)),
          this.m('bell', () => new THREE.MeshPhysicalMaterial({ color: 0xff6ad5, emissive: 0xaa2288, emissiveIntensity: 0.7, roughness: 0.2, transparent: true, opacity: 0.82, side: THREE.DoubleSide })))
        grp.add(bell); P.bell = bell
        const tents = new THREE.Group(); P.tents = tents
        for (let i = 0; i < 5; i++) {
          const piv = new THREE.Group(); piv.position.set((i - 2) * 0.38, 0, 0)
          const t = new THREE.Mesh(this.g('tent', () => { const c = new THREE.CylinderGeometry(0.07, 0.025, 1.5, 6); c.translate(0, -0.75, 0); return c }), this.m('tent', () => new THREE.MeshStandardMaterial({ color: 0xff9be6, emissive: 0xcc3aa8, emissiveIntensity: 0.8, roughness: 0.5 })))
          piv.add(t); tents.add(piv)
        }
        grp.add(tents, this.sprite('rgba(255,90,210,0.55)', 4))
        break
      }
      case 'rock': {
        const rock = new THREE.Mesh(this.g('rock', () => {
          const geo = new THREE.IcosahedronGeometry(1, 1); const pos = geo.attributes.position
          for (let i = 0; i < pos.count; i++) { const k = 0.78 + (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * 0.4; pos.setXYZ(i, pos.getX(i) * k, pos.getY(i) * k, pos.getZ(i) * k) }
          geo.computeVertexNormals(); return geo
        }), this.m('rock', () => new THREE.MeshStandardMaterial({ color: 0x7a6a5e, roughness: 0.95, metalness: 0.05, flatShading: true, emissive: 0x1a0f0a, emissiveIntensity: 0.4 })))
        grp.add(rock); P.rock = rock
        break
      }
      case 'streak': {
        const head = new THREE.Mesh(this.g('sph', () => new THREE.SphereGeometry(1, 14, 10)), this.m('streakhead', () => new THREE.MeshBasicMaterial({ color: 0xffffff })))
        const tail = new THREE.Mesh(this.g('tail', () => { const c = new THREE.ConeGeometry(1, 9, 10); c.rotateZ(Math.PI / 2); c.translate(-4.5, 0, 0); return c }),
          this.m('streaktail', () => new THREE.MeshBasicMaterial({ color: 0xffe39a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })))
        const halo = this.sprite('rgba(255,230,160,0.6)', 5)
        grp.add(tail, head, halo); P.head = head
        break
      }
      case 'orb': case 'core': {
        const sph = new THREE.Mesh(this.g('sph', () => new THREE.SphereGeometry(1, 28, 18)), new THREE.MeshPhysicalMaterial({ color: 0x7fe3ff, emissive: 0x3aa8d8, emissiveIntensity: 0.8, roughness: 0.1, clearcoat: 1 }))
        const halo = this.sprite('rgba(140,220,255,0.6)', 3.4)
        const band = new THREE.Mesh(this.g('band', () => new THREE.TorusGeometry(1.35, 0.035, 8, 48)), this.m('band', () => new THREE.MeshBasicMaterial({ color: 0xcfefff, transparent: true, opacity: 0.5 })))
        band.rotation.x = 1.1
        grp.add(sph, band, halo); P.sph = sph; P.halo = halo; P.band = band
        break
      }
      case 'card': {
        const geo = this.g('card', () => new THREE.BoxGeometry(1, 1, 0.1))
        const mesh = new THREE.Mesh(geo, [this.m('cside', () => new THREE.MeshStandardMaterial({ color: 0x20306a })), this.m('cside', () => new THREE.MeshStandardMaterial({ color: 0x20306a })),
          this.m('cside', () => new THREE.MeshStandardMaterial({ color: 0x20306a })), this.m('cside', () => new THREE.MeshStandardMaterial({ color: 0x20306a })),
          new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1, transparent: true, alphaTest: 0.5 }), new THREE.MeshStandardMaterial({ roughness: 0.4, metalness: 0.1, transparent: true, alphaTest: 0.5 })])
        grp.add(mesh); P.mesh = mesh
        break
      }
      case 'ship': {
        const hull = new THREE.Mesh(this.g('hull', () => { const c = new THREE.ConeGeometry(0.45, 2.1, 6); return c }), this.m('hull', () => new THREE.MeshStandardMaterial({ color: 0xcfe8ff, metalness: 0.7, roughness: 0.25, emissive: 0x2a5a8a, emissiveIntensity: 0.5, flatShading: true })))
        const wing = this.g('wing', () => new THREE.BoxGeometry(2.1, 0.8, 0.12))
        const w1 = new THREE.Mesh(wing, this.m('wing', () => new THREE.MeshStandardMaterial({ color: 0x8fb4e8, metalness: 0.6, roughness: 0.3, flatShading: true })))
        w1.position.set(0, -0.55, 0); w1.scale.set(1, 1, 1)
        const fire = this.sprite('rgba(255,170,90,0.9)', 1.8); fire.position.set(0, -1.25, 0)
        grp.add(hull, w1, fire, this.sprite('rgba(127,227,255,0.35)', 4.2)); P.fire = fire
        break
      }
      case 'ring': {
        const ring = new THREE.Mesh(this.g('ring', () => new THREE.TorusGeometry(1, 0.035, 10, 72)), new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true }))
        grp.add(ring); P.ring = ring
        break
      }
      case 'hole': {
        const core = new THREE.Mesh(this.g('sph', () => new THREE.SphereGeometry(1, 28, 18)), this.m('holecore', () => new THREE.MeshBasicMaterial({ color: 0x000000 })))
        core.scale.setScalar(0.42)
        const disc = new THREE.Group()
        const rings: [number, number, number][] = [[0.62, 0.05, 0xfff0c8], [0.78, 0.07, 0xffc070], [0.96, 0.06, 0xff8a40], [1.14, 0.04, 0xc0502a]]
        for (const [r, w, c] of rings) {
          const m = new THREE.Mesh(this.g('discring' + r, () => new THREE.TorusGeometry(r, w, 8, 80)), this.m('discring' + c, () => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false })))
          disc.add(m)
        }
        disc.rotation.x = 1.25
        const halo = this.sprite('rgba(255,150,80,0.5)', 4.2)
        grp.add(halo, disc, core); P.disc = disc
        break
      }
    }
    this.scene.add(grp)
    return grp
  }

  private acquire(type: Item3DType): Obj {
    let p = this.pools.get(type)
    if (!p) { p = { objs: [], used: 0 }; this.pools.set(type, p) }
    if (p.used >= p.objs.length) p.objs.push(this.make(type))
    const o = p.objs[p.used++]; o.visible = true
    return o
  }

  /** Zeichnet alle Objekte dieses Bildes. */
  render(items: Item3D[], t: number) {
    const cam = this.camera, D = (this.H / 2) / Math.tan((FOV * Math.PI / 180) / 2)
    const dt = this.updateFx(t)
    cam.position.set(this.shakeX, this.shakeY, D * (1 - this.punch * 0.03)); cam.lookAt(this.shakeX, this.shakeY, 0)
    for (const p of this.pools.values()) { p.used = 0; for (const o of p.objs) o.visible = false }
    const hw = this.W / 2, hh = this.H / 2
    for (const it of items) {
      const o = this.acquire(it.type), P = o.userData.parts!
      // Leuchtschweife
      if (dt > 0 && Math.random() < 0.55) {
        if (it.type === 'ship') this.trail(it.x + (Math.random() - 0.5) * 6, it.y + it.s * 0.9, Math.random() < 0.5 ? '#ffb36a' : '#7fe3ff', 0, 70)
        else if (it.vx != null && (it.type === 'crystal' || it.type === 'gold' || it.type === 'giant' || it.type === 'jelly' || it.type === 'streak'))
          this.trail(it.x, it.y, it.type === 'gold' ? '#ffd76a' : it.type === 'jelly' ? '#ff6ad5' : it.type === 'streak' ? '#ffe39a' : (it.color ?? '#7fe3ff'), -(it.vx ?? 0) * 0.05, (it.vy ?? 0) * -0.05)
      }
      const zz = ((it.z ?? 1) - 1) * 45
      o.position.set(it.x - hw, hh - it.y, zz)
      o.scale.setScalar(it.s)
      o.rotation.set(0, 0, 0)
      const rot = it.rot ?? 0
      switch (it.type) {
        case 'crystal': case 'giant': {
          const body = P.body as THREE.Mesh, giant = it.type === 'giant'
          const col = it.color ?? '#7fe3ff'
          body.material = this.crystalMat(col)
          const pulse = giant ? 1 + (3 - (it.hp ?? 3)) * 0.12 * Math.sin(t / 90) : 1
          o.scale.setScalar(it.s * (giant ? 1.5 : 1.3) * pulse)
          body.rotation.set(Math.sin(rot) * 0.5, rot * 2 + t / 700, Math.cos(rot) * 0.4)
          const h = P.halo as THREE.Sprite; h.material = this.haloMat(col.startsWith('#') ? hexToRgba(col, 0.5) : col)
          if (giant) (body.material as THREE.MeshPhysicalMaterial).emissiveIntensity = 0.6 + (3 - (it.hp ?? 3)) * 0.5
          break
        }
        case 'gold': { (P.pivot as THREE.Object3D).rotation.set(0.3, t / 240 + rot * 3, 0.1); break }
        case 'jelly': {
          const p = Math.sin(t / 200 + (it.born ?? 0)) * 0.12
          const bell = P.bell as THREE.Mesh; bell.scale.set(1 + p, 0.8 - p, 1 + p)
          const tents = P.tents as THREE.Group
          tents.position.set(0, 0, 0)
          tents.children.forEach((c, i) => { c.rotation.z = Math.sin(t / 170 + i * 0.9) * 0.35; c.rotation.x = Math.cos(t / 210 + i) * 0.25 })
          o.rotation.y = Math.sin(t / 700 + (it.born ?? 0)) * 0.5
          break
        }
        case 'rock': {
          const r = P.rock as THREE.Mesh; r.rotation.set(rot * 1.3 + t / 1500, rot, t / 2100)
          r.scale.set(1, 0.85 + (Math.sin(rot * 7) + 1) * 0.12, 1.1)
          break
        }
        case 'streak': {
          const ang = Math.atan2(-(it.vy ?? 0), it.vx ?? 1)
          o.rotation.z = ang
          o.scale.setScalar(Math.max(4, it.s * 0.6))
          break
        }
        case 'orb': case 'core': {
          const sph = P.sph as THREE.Mesh, mat = sph.material as THREE.MeshPhysicalMaterial
          const col = new THREE.Color(it.color ?? '#7fe3ff')
          mat.color.copy(col); mat.emissive.copy(col).multiplyScalar(it.lit ? 0.9 : 0.4)
          mat.emissiveIntensity = it.lit ? 1.6 : 0.6
          const k = it.lit ? 1.18 + Math.sin(t / 90) * 0.06 : 1
          o.scale.setScalar(it.s * k)
          const h = P.halo as THREE.Sprite; h.material = this.haloMat(hexToRgba(it.color ?? '#7fe3ff', it.lit ? 0.9 : 0.5))
          ;(P.band as THREE.Mesh).rotation.z = t / 900; (P.band as THREE.Mesh).visible = it.type === 'core' || !!it.lit
          sph.rotation.y = t / 1200
          break
        }
        case 'card': {
          const mesh = P.mesh as THREE.Mesh, mats = mesh.material as THREE.MeshStandardMaterial[]
          const key = (it.sym ?? '') + (it.done ? 'd' : '')
          if (!mesh.userData.key || mesh.userData.key !== key || mesh.userData.w !== it.w) {
            mesh.userData.key = key; mesh.userData.w = it.w
            mats[4].map?.dispose(); mats[5].map?.dispose()
            mats[4].map = faceTex(it.sym ?? '', it.w ?? 80, it.h ?? 100, true); mats[5].map = faceTex(it.sym ?? '', it.w ?? 80, it.h ?? 100, false, !!it.done)
            mats[4].needsUpdate = mats[5].needsUpdate = true
          }
          o.scale.set(it.w ?? 80, it.h ?? 100, Math.min(it.w ?? 80, it.h ?? 100) * 0.9)
          const flip = it.flip ?? 0
          mesh.rotation.y = Math.PI * flip
          o.position.z = Math.sin(flip * Math.PI) * 26
          break
        }
        case 'ship': {
          o.scale.setScalar(it.s)
          o.rotation.z = Math.sin(t / 400) * 0.06
          ;(P.fire as THREE.Sprite).scale.setScalar(1.4 + Math.random() * 0.8)
          if (it.alpha != null && it.alpha < 1) o.visible = Math.floor(t / 100) % 2 === 0
          break
        }
        case 'ring': {
          const ring = P.ring as THREE.Mesh, mat = ring.material as THREE.MeshBasicMaterial
          mat.color.set(it.dim ? 0xa0aadc : 0xffd76a); mat.opacity = it.dim ? 0.3 : 0.95
          break
        }
        case 'hole': { (P.disc as THREE.Group).rotation.z = t / 700; break }
      }
    }
    this.renderer.render(this.scene, cam)
  }

  dispose() {
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[]; (Array.isArray(mat) ? mat : [mat]).forEach((x) => { (x as THREE.MeshStandardMaterial).map?.dispose?.(); x.dispose() }) } })
    for (const g of this.ownGeo) g.dispose()
    for (const l of this.layers) (l.pts.material as THREE.Material).dispose()
    ;(this.pts.material as THREE.Material).dispose()
    for (const n of this.nebulae) { n.material.map?.dispose(); n.material.dispose() }
    for (const s of this.shocks) (s.m.material as THREE.Material).dispose()
    this.dotTex?.dispose()
    for (const g of this.geo.values()) g.dispose()
    for (const m of this.mats.values()) m.dispose()
    for (const m of this.halo.values()) m.dispose()
    for (const t of this.tex.values()) t.dispose()
    this.renderer.dispose()
  }
}

function hexToRgba(hex: string, a: number) {
  const c = new THREE.Color(hex)
  return `rgba(${Math.round(c.r * 255)},${Math.round(c.g * 255)},${Math.round(c.b * 255)},${a})`
}
