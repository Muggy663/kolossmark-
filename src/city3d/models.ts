// Gebäude-Modelle (Three.js) für die kleine 3D-Ansicht (Colossus3D) und die Stadt im Querschnitt.
// Jedes Gebäude: Glas-/Metallmodul auf hexagonaler Leuchtplattform in der Akzentfarbe, Charakter-Animationen,
// und Ausbaustufen (tier 0–3 ab Stufe 1/4/10/20), die sichtbar mehr Teile bekommen. Geometrien werden geteilt.
import * as THREE from 'three'
import type { BuildingKey, PlayerState } from '../shared/economy'

export const ACCENT: Record<BuildingKey, number> = {
  erzbohrer: 0xffb36a, kristallsieb: 0x7fe3ff, plasmazapfer: 0xff8ae0, lager: 0x9fb4ff, nervenzentrum: 0xffd76a,
  genlabor: 0x7dffb0, heilnest: 0x8dffcf, werft: 0xa6f0ff, sonar: 0xffe39a, hangar: 0xd6b48a,
  replikator: 0xb9a8ff, traktor: 0x6affd8, warpkern: 0x5ab8ff, subraum: 0xc6ff7a, deflektor: 0x8f9bff, holokammer: 0xffcf5a, tresor: 0xff9f7a,
}

export const std = (color: number, emissive = 0, ei = 0.6, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: ei, roughness: 0.35, metalness: 0.15, ...opts })
export const glow = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity })

// ── Geteilte Geometrien und Materialien (Cache) ──
const GC = new Map<string, THREE.BufferGeometry>()
const geo = (k: string, f: () => THREE.BufferGeometry) => { let g = GC.get(k); if (!g) { g = f(); GC.set(k, g) } return g }
const MC = new Map<string, THREE.Material>()
const mcache = <T extends THREE.Material>(k: string, f: () => T) => { let m = MC.get(k) as T | undefined; if (!m) { m = f(); MC.set(k, m) } return m }
const Bx = (w: number, h: number, d: number) => geo(['bx', w, h, d].join(','), () => new THREE.BoxGeometry(w, h, d))
const Cy = (rt: number, rb: number, h: number, s = 12, open = false) => geo(['cy', rt, rb, h, s, open].join(','), () => new THREE.CylinderGeometry(rt, rb, h, s, 1, open))
const Sp = (r: number, s = 12) => geo(['sp', r, s].join(','), () => new THREE.SphereGeometry(r, s, Math.max(4, s * 0.66 | 0)))
/** Liegender Ring (in der xz-Ebene). */
const To = (r: number, t: number, seg = 28) => geo(['to', r, t, seg].join(','), () => new THREE.TorusGeometry(r, t, 6, seg).rotateX(Math.PI / 2))
const Oc = (r: number) => geo(`oc${r}`, () => new THREE.OctahedronGeometry(r, 0))
const Do = (r: number) => geo(`do${r}`, () => new THREE.DodecahedronGeometry(r, 0))
const Co = (r: number, h: number, s = 6) => geo(['co', r, h, s].join(','), () => new THREE.ConeGeometry(r, h, s))
const hullMat = () => mcache('hull', () => std(0x6272a8, 0x16255a, 0.45, { metalness: 0.45, roughness: 0.4 }))
const darkMat = () => mcache('dark', () => std(0x262d52, 0x0a1030, 0.5, { metalness: 0.4, roughness: 0.5 }))
const panelMat = () => mcache('panel', () => std(0xc3cadf, 0x20283c, 0.2, { metalness: 0.35, roughness: 0.3 }))
const goldMat = () => mcache('gold', () => std(0xffc766, 0x3a2400, 0.4, { metalness: 0.9, roughness: 0.3 }))
const glowC = (c: number) => mcache('gl' + c, () => glow(c))
const accMat = (c: number) => mcache('ac' + c, () => std(c, c, 0.22, { metalness: 0.4, roughness: 0.34 }))

/** Stufenband: 0 = Start, 1 ab Stufe 4, 2 ab Stufe 10, 3 ab Stufe 20. */
export const tierOf = (level: number) => (level >= 20 ? 3 : level >= 10 ? 2 : level >= 4 ? 1 : 0)

/** Ein Gebäude als Gruppe aus Formen. Das Hologramm (holo) ist ein Drahtgitter derselben Formen. */
export function makeBuilding(b: BuildingKey, level: number, holo: boolean, anim: ((t: number) => void)[], live: () => PlayerState): THREE.Group {
  const g = new THREE.Group()
  const c = holo ? 0x9fe8ff : ACCENT[b]
  const tier = tierOf(level)
  const holoMat = holo ? new THREE.MeshBasicMaterial({ color: 0x9fe8ff, wireframe: true, transparent: true, opacity: 0.55 }) : null
  const hull = holoMat ?? hullMat(), dark = holoMat ?? darkMat(), panel = holoMat ?? panelMat(), gold = holoMat ?? goldMat()
  const acc = holoMat ?? accMat(c), bright = holoMat ?? glowC(c)
  const glass = holoMat ?? new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3, transparent: true, opacity: 0.4, roughness: 0.08, depthWrite: false })
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0, parent: THREE.Object3D = g) => {
    const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); parent.add(m); return m
  }
  const grp = (x = 0, y = 0, z = 0, parent: THREE.Object3D = g) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o }
  const spot = (color: number) => holoMat ?? glowC(color)
  const alpha = (m: THREE.Material | THREE.Material[], v: number) => { const x = (Array.isArray(m) ? m[0] : m) as THREE.MeshBasicMaterial; x.transparent = true; x.opacity = v }
  // Hexagonale Leuchtplattform
  add(geo('plat', () => new THREE.CylinderGeometry(0.17, 0.19, 0.035, 6)), dark, 0, 0.0175, 0)
  add(geo('platRim', () => new THREE.TorusGeometry(0.18, 0.006, 4, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 6)), bright, 0, 0.036, 0)

  switch (b) {
    case 'erzbohrer': {
      add(Bx(0.26, 0.05, 0.26), hull, 0, 0.06, 0)
      for (const sx of [1, -1]) for (const sz of [1, -1]) {
        const leg = add(Cy(0.012, 0.02, 0.5, 5), hull, sx * 0.09, 0.3, sz * 0.09); leg.rotation.set(-sz * 0.16, 0, sx * 0.16)
      }
      add(Bx(0.2, 0.025, 0.2), panel, 0, 0.56, 0)
      const spin = grp(0, 0.4, 0)
      add(Cy(0.05, 0.0, 0.34, 7), hull, 0, 0, 0, spin)
      for (let i = 0; i < 4; i++) add(To(0.045 - i * 0.01, 0.007, 12), bright, 0, 0.1 - i * 0.07, 0, spin)
      const collar = add(To(0.1, 0.012, 24), bright, 0, 0.5, 0)
      const spark = add(Sp(0.025, 8), bright, 0, 0.18, 0)
      const rock = holoMat ?? std(0x6a6f88, 0, 0, { roughness: 0.9 })
      const nRocks = 3 + tier * 2
      for (let i = 0; i < nRocks; i++) {
        const a = i * 2.4, r = 0.11 + (i % 2) * 0.03
        const m = add(Do(0.035 + (i % 3) * 0.008), i % 3 === 0 ? bright : rock, Math.cos(a) * r, 0.065, Math.sin(a) * r); m.rotation.set(i, i * 2, 0)
      }
      let second: THREE.Group | null = null
      if (tier >= 1) {
        second = grp(0.15, 0.3, -0.1); second.scale.setScalar(0.6)
        add(Cy(0.05, 0.0, 0.34, 7), hull, 0, 0, 0, second)
        add(Cy(0.012, 0.012, 0.3, 4), hull, 0, 0.3, 0, second)
      }
      let cart: THREE.Mesh | null = null
      if (tier >= 2) {
        add(Bx(0.32, 0.012, 0.03), hull, 0, 0.045, 0.2)
        cart = add(Bx(0.07, 0.04, 0.05), acc, 0, 0.075, 0.2)
      }
      if (tier >= 3) { add(Co(0.03, 0.18, 4), hull, -0.14, 0.1, 0.14); add(Co(0.03, 0.14, 4), hull, 0.15, 0.09, 0.14) }
      anim.push((t) => {
        spin.rotation.y = t / 140; spin.position.y = 0.4 + Math.abs(Math.sin(t / 520)) * 0.07; collar.rotation.y = -t / 400
        spark.visible = holoMat ? true : Math.sin(t / 55) > -0.2; spark.position.y = spin.position.y - 0.17
        if (second) { second.rotation.y = -t / 180; second.position.y = 0.3 + Math.abs(Math.sin(t / 430 + 1)) * 0.06 }
        if (cart) cart.position.x = Math.sin(t / 1400) * 0.12
      })
      break
    }
    case 'kristallsieb': {
      add(Cy(0.15, 0.17, 0.05, 10), hull, 0, 0.06, 0)
      const sieve = add(To(0.13, 0.012, 24), bright, 0, 0.2, 0); sieve.rotation.x = 0.0
      add(To(0.13, 0.008, 24), acc, 0, 0.09, 0)
      add(Cy(0.04, 0.06, 0.13, 8), hull, 0, 0.14, 0)
      const core = add(Oc(0.07), bright, 0, 0.34, 0); core.scale.set(0.8, 1.7, 0.8)
      const n = 4 + tier * 2, orbit = grp(0, 0.3, 0)
      const cm = holoMat ?? mcache('crys' + c, () => new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.7, transparent: true, opacity: 0.85, roughness: 0.1 }))
      const crys: THREE.Mesh[] = []
      for (let i = 0; i < n; i++) {
        const k = add(Oc(0.035 + (i % 3) * 0.012), cm, 0, 0, 0, orbit); k.scale.set(0.7, 1.7, 0.7); crys.push(k)
      }
      let ring2: THREE.Mesh | null = null
      if (tier >= 2) { ring2 = add(To(0.19, 0.008, 28), acc, 0, 0.3, 0); ring2.rotation.x = 0.5 }
      anim.push((t) => {
        sieve.rotation.y = t / 900; core.rotation.y = t / 700; core.position.y = 0.34 + Math.sin(t / 650) * 0.025
        crys.forEach((k, i) => { const a = t / (1800 + (i % 3) * 400) + (i / n) * Math.PI * 2, r = 0.15 + (i % 2) * 0.04; k.position.set(Math.cos(a) * r, Math.sin(t / 700 + i * 1.7) * 0.07 + (i % 3) * 0.04, Math.sin(a) * r); k.rotation.y = t / 500 + i })
        if (ring2) ring2.rotation.z = t / 1300
      })
      break
    }
    case 'plasmazapfer': {
      add(Cy(0.11, 0.14, 0.07, 10), hull, 0, 0.07, 0)
      const tank = add(geo('capT', () => new THREE.CapsuleGeometry(0.08, 0.3, 6, 14)), glass, 0, 0.32, 0)
      const fluid = add(geo('capF', () => new THREE.CapsuleGeometry(0.058, 0.2, 6, 14)), bright, 0, 0.27, 0)
      add(Cy(0.09, 0.09, 0.015, 12), hull, 0, 0.5, 0)
      const coils: THREE.Mesh[] = []
      for (let i = 0; i < 2 + tier; i++) coils.push(add(To(0.1 + (i % 2) * 0.01, 0.012, 20), i % 2 ? acc : bright, 0, 0.18 + i * 0.1, 0))
      add(Cy(0.012, 0.012, 0.22, 5), hull, 0.14, 0.18, 0.0)
      const flow: THREE.Mesh[] = []
      for (let i = 0; i < 5; i++) flow.push(add(Sp(0.013, 6), bright))
      let tank2: THREE.Mesh | null = null
      if (tier >= 2) { tank2 = add(geo('capT2', () => new THREE.CapsuleGeometry(0.04, 0.16, 4, 10)), glass, 0.15, 0.2, 0.06); add(Cy(0.012, 0.012, 0.1, 4), hull, 0.11, 0.1, 0.04) }
      anim.push((t) => {
        fluid.scale.y = 0.85 + Math.sin(t / 520) * 0.15; fluid.scale.x = fluid.scale.z = 0.92 + Math.sin(t / 360) * 0.08
        coils.forEach((co, i) => { co.rotation.y = t / (400 + i * 60); co.scale.setScalar(1 + Math.max(0, Math.sin(t / 300 - i * 0.8)) * 0.08) })
        flow.forEach((f, i) => { const k = (t / 1100 + i / flow.length) % 1; f.position.set(0.14 * Math.min(1, k * 2), 0.06 + k * 0.45, Math.sin(k * 6.3 + i) * 0.015); f.scale.setScalar(1.2 - k) })
        if (tank2) tank2.scale.y = 0.9 + Math.sin(t / 460) * 0.1
        void tank
      })
      break
    }
    case 'lager': {
      add(Bx(0.3, 0.04, 0.26), hull, 0, 0.055, 0)
      const dome = add(geo('lagDome', () => new THREE.SphereGeometry(0.15, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2)), holoMat ?? mcache('lagGl', () => new THREE.MeshStandardMaterial({ color: 0x9fb4ff, emissive: 0x9fb4ff, emissiveIntensity: 0.22, transparent: true, opacity: 0.35, roughness: 0.1, depthWrite: false })), 0, 0.075, 0)
      void dome
      add(To(0.15, 0.012, 24), bright, 0, 0.08, 0)
      const n = Math.min(2 + Math.floor(level / 2) + tier, 8)
      for (let i = 0; i < n; i++) {
        const a = i * 2.1, r = i === 0 ? 0 : 0.07 + (i % 2) * 0.035, stack = 1 + ((i + tier) % 3) * 0.01
        const m = add(Bx(0.07, 0.055 * stack, 0.055), i % 3 === 0 ? acc : panel, Math.cos(a) * r, 0.1 + (i > 3 ? 0.055 : 0), Math.sin(a) * r); m.rotation.y = a
      }
      if (tier >= 2) { add(Cy(0.012, 0.012, 0.34, 4), hull, -0.14, 0.2, -0.1); add(Bx(0.1, 0.012, 0.012), hull, -0.1, 0.36, -0.1); add(Sp(0.015, 6), bright, -0.04, 0.34, -0.1) }
      anim.push((t) => { alpha(dome.material, 0.28 + 0.07 * Math.sin(t / 900)) })
      break
    }
    case 'nervenzentrum': {
      // Kolossherz: das Zentrum. Kern pulsiert wie ein Herz, Ringe kreisen, Licht steigt mit der Stufe.
      add(Cy(0.15, 0.18, 0.06, 12), holoMat ?? mcache('hbase', () => std(0x3a2a5a, 0x6a4aa0, 0.4)), 0, 0.065, 0)
      const heartM = holoMat ?? mcache('heart', () => std(0xffe0a0, 0xffb060, 1.5))
      const hs = 1 + Math.min(level, 30) * 0.012
      const heart = add(Sp(0.1 * hs, 20), heartM, 0, 0.3, 0)
      const shell = add(Sp(0.135 * hs, 16), holoMat ?? mcache('hshell', () => new THREE.MeshStandardMaterial({ color: 0xffd76a, emissive: 0xffa040, emissiveIntensity: 0.3, transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false })), 0, 0.3, 0)
      const rings: THREE.Mesh[] = []
      for (let i = 0; i < 2 + (tier >= 2 ? 1 : 0); i++) { const r = add(To(0.19 + i * 0.03, 0.01, 40), i % 2 ? acc : bright, 0, 0.3, 0); r.rotation.set(0.9 - i * 0.9, 0, 0); rings.push(r) }
      const nP = tier >= 1 ? 4 : 0
      for (let i = 0; i < nP; i++) { const a = i * Math.PI / 2 + Math.PI / 4; const p = add(Cy(0.008, 0.02, 0.22 + tier * 0.05, 5), hull, Math.cos(a) * 0.17, 0.15, Math.sin(a) * 0.17); p.rotation.set(Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1); add(Sp(0.014, 6), bright, Math.cos(a) * 0.15, 0.27 + tier * 0.05, Math.sin(a) * 0.15) }
      // Lichtsäule: wächst mit der Stufe
      const beamH = 0.4 + tier * 0.25
      const beam = holoMat ? null : add(Cy(0.03, 0.07, beamH, 12, true), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }), 0, 0.4 + beamH / 2, 0)
      const motes: THREE.Mesh[] = []
      for (let i = 0; i < 3 + tier * 2; i++) motes.push(add(Sp(0.012, 5), bright))
      let crown: THREE.Group | null = null
      if (tier >= 2) { crown = grp(0, 0.3, 0); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, s = add(Co(0.012, 0.09, 4), gold, Math.cos(a) * 0.23, 0, Math.sin(a) * 0.23, crown); s.rotation.z = -Math.cos(a) * 0.5; s.rotation.x = Math.sin(a) * 0.5 } }
      const light = new THREE.PointLight(0xffc070, holoMat ? 0 : 1.6, 2.4); light.position.y = 0.45; g.add(light)
      anim.push((t) => {
        const ph = (t % 1300) / 1300, beat = Math.exp(-(((ph - 0.1) / 0.05) ** 2)) + 0.7 * Math.exp(-(((ph - 0.28) / 0.05) ** 2))
        heart.scale.setScalar(1 + beat * 0.2); shell.scale.setScalar(1 + beat * 0.12)
        rings.forEach((r, i) => { r.rotation.y = t / (1800 + i * 700) * (i % 2 ? -1 : 1); r.rotation.z = t / 3400 * (i + 1) })
        if (beam) (beam.material as THREE.MeshBasicMaterial).opacity = 0.1 + beat * 0.08
        motes.forEach((m, i) => { const k = (t / 2200 + i / motes.length) % 1; const a = i * 2.4 + t / 900; m.position.set(Math.cos(a) * 0.04 * (1 - k), 0.4 + k * (beamH + 0.1), Math.sin(a) * 0.04 * (1 - k)); m.scale.setScalar(1.2 - k) })
        if (crown) crown.rotation.y = t / 3000
        light.intensity = holoMat ? 0 : 1.1 + beat * 1.4
      })
      break
    }
    case 'genlabor': {
      add(Cy(0.15, 0.17, 0.05, 8), hull, 0, 0.06, 0)
      add(Cy(0.075, 0.075, 0.5, 14, true), glass, 0, 0.34, 0)
      add(Cy(0.085, 0.085, 0.025, 14), panel, 0, 0.09, 0); add(Cy(0.085, 0.085, 0.025, 14), panel, 0, 0.6, 0)
      const helix = grp(0, 0.1, 0)
      const hm1 = spot(0x7dffb0), hm2 = spot(0xff8ae0), N = 16
      const i1 = new THREE.InstancedMesh(Sp(0.017, 6), hm1, N), i2 = new THREE.InstancedMesh(Sp(0.017, 6), hm2, N), mt = new THREE.Matrix4()
      for (let i = 0; i < N; i++) { const a = i * 0.55; mt.setPosition(Math.cos(a) * 0.05, i * 0.03, Math.sin(a) * 0.05); i1.setMatrixAt(i, mt); mt.setPosition(Math.cos(a + Math.PI) * 0.05, i * 0.03, Math.sin(a + Math.PI) * 0.05); i2.setMatrixAt(i, mt) }
      helix.add(i1, i2)
      for (let i = 1; i < N; i += 3) { const a = i * 0.55; const r = add(Cy(0.004, 0.004, 0.1, 3), holoMat ?? mcache('rung', () => glow(0xdfffee, 0.5)), 0, i * 0.03, 0, helix); r.rotation.z = Math.PI / 2; r.rotation.y = -a }
      const dome = add(geo('genDome', () => new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), hull, 0.16, 0.085, 0.08)
      dome.scale.set(0.6, 0.6, 0.6)
      let helix2: THREE.Group | null = null
      if (tier >= 1) { add(Cy(0.04, 0.04, 0.26, 10, true), glass, -0.15, 0.2, 0.05); helix2 = grp(-0.15, 0.09, 0.05); const ii = new THREE.InstancedMesh(Sp(0.012, 5), hm1, 8); for (let i = 0; i < 8; i++) { mt.setPosition(Math.cos(i * 0.8) * 0.025, i * 0.03, Math.sin(i * 0.8) * 0.025); ii.setMatrixAt(i, mt) } helix2.add(ii) }
      const lamp = add(Sp(0.02, 6), bright, 0.16, 0.2, 0.08)
      anim.push((t) => { const fast = live().research ? 250 : 900; helix.rotation.y = t / fast; if (helix2) helix2.rotation.y = -t / (fast * 1.3); lamp.visible = holoMat ? true : Math.sin(t / 300) > -0.4 })
      break
    }
    case 'heilnest': {
      add(Cy(0.14, 0.16, 0.04, 10), hull, 0, 0.055, 0)
      const pod = add(Sp(0.13, 18), glass, 0, 0.2, 0); pod.scale.y = 1.2
      const pet = geo('petal', () => new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI, 0, Math.PI / 2).scale(1, 1.6, 0.35))
      const petals: THREE.Mesh[] = []
      const nPet = 5
      for (let i = 0; i < nPet; i++) { const a = (i / nPet) * Math.PI * 2; const p = add(pet, i % 2 ? acc : hull, Math.cos(a) * 0.11, 0.06, Math.sin(a) * 0.11); p.rotation.y = -a + Math.PI / 2; petals.push(p) }
      const cross = grp(0, 0.2, 0)
      add(Bx(0.035, 0.14, 0.035), bright, 0, 0, 0, cross); add(Bx(0.14, 0.035, 0.035), bright, 0, 0, 0, cross)
      const bots = grp(0, 0.2, 0)
      for (let i = 0; i < Math.min(2 + tier * 1 + Math.floor(level / 6), 7); i++) { const a = i * 2.3; add(Sp(0.016, 6), spot(0xc8f6ff), Math.cos(a) * 0.22, Math.sin(i) * 0.06, Math.sin(a) * 0.22, bots) }
      const wave = add(To(0.1, 0.007, 24), glow(c, 0.7), 0, 0.07, 0)
      if (holoMat) wave.visible = false
      anim.push((t) => {
        bots.rotation.y = t / 700; cross.rotation.y = t / 1500; pod.scale.set(1 + Math.sin(t / 700) * 0.03, 1.2 + Math.sin(t / 700) * 0.04, 1 + Math.sin(t / 700) * 0.03)
        const k = (t / 1800) % 1; wave.scale.setScalar(1 + k * 1.2); alpha(wave.material, 0.6 * (1 - k))
        petals.forEach((p, i) => { p.rotation.x = Math.sin(t / 1200 + i) * 0.05 })
      })
      break
    }
    case 'werft': {
      add(Bx(0.36, 0.035, 0.26), hull, 0, 0.06, 0)
      // Kielgerüst des Rumpfs im Bau
      for (let i = 0; i < 3 + tier; i++) { const r = add(geo(`rib${i}`, () => new THREE.TorusGeometry(0.075 - Math.abs(i - 1) * 0.008, 0.007, 4, 12, Math.PI)), acc, -0.1 + i * (0.2 / (2 + tier)), 0.08, 0); r.rotation.y = Math.PI / 2 }
      add(Bx(0.28, 0.01, 0.01), bright, 0, 0.08, 0)
      for (const s of [1, -1]) {
        add(Bx(0.025, 0.36, 0.025), hull, -0.14, 0.24, s * 0.12); add(Bx(0.025, 0.36, 0.025), hull, 0.14, 0.24, s * 0.12)
      }
      add(Bx(0.31, 0.025, 0.025), panel, 0, 0.43, 0.12); add(Bx(0.31, 0.025, 0.025), panel, 0, 0.43, -0.12)
      const crane = grp(0, 0.43, 0)
      add(Bx(0.025, 0.025, 0.26), acc, 0, 0, 0, crane)
      const hook = add(Cy(0.004, 0.004, 0.2, 3), hull, 0, -0.1, 0, crane)
      const hookTip = add(Sp(0.015, 6), bright, 0, -0.2, 0, crane)
      const ship = add(geo('wShip', () => new THREE.ConeGeometry(0.055, 0.2, 5).rotateZ(Math.PI / 2)), holoMat ?? mcache('wshipM', () => std(0xfff1c4, 0xffe6a0, 1)), 0, 0.12, 0)
      const weld = add(Sp(0.012, 5), bright, 0, 0.1, 0)
      anim.push((t) => {
        crane.position.x = Math.sin(t / 2400) * 0.1; hookTip.position.y = hook.position.y = -0.1 - Math.abs(Math.sin(t / 1300)) * 0.05
        ship.visible = holoMat ? true : live().unitQueue.length > 0
        const k = (t / 1500) % 1; weld.position.set(-0.1 + k * 0.2, 0.1 + Math.sin(t / 40) * 0.01, Math.sin(t / 53) * 0.04); weld.visible = holoMat ? true : Math.sin(t / 45) > -0.3
        ship.scale.setScalar(1 + Math.sin(t / 250) * 0.04)
      })
      break
    }
    case 'hangar': {
      const vault = add(geo('hangarV', () => new THREE.CylinderGeometry(0.17, 0.17, 0.34, 18, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2)), hull, 0, 0.04, 0)
      void vault
      add(Bx(0.36, 0.03, 0.34), dark, 0, 0.05, 0)
      for (let i = 0; i < 3 + tier; i++) { const r = add(geo(`hRib${i}`, () => new THREE.TorusGeometry(0.175, 0.008, 4, 16, Math.PI)), acc, 0, 0.045, -0.14 + i * (0.28 / (2 + tier))); void r }
      const mouth = add(geo('hMouth', () => new THREE.CircleGeometry(0.13, 20, 0, Math.PI)), holoMat ?? new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, side: THREE.DoubleSide }), 0, 0.045, 0.172)
      const ship = add(geo('hShip', () => new THREE.ConeGeometry(0.035, 0.12, 5).rotateX(Math.PI / 2)), panel, 0.0, 0.25, 0.28)
      const lamps = [add(Sp(0.012, 5), bright, -0.12, 0.07, 0.19), add(Sp(0.012, 5), bright, 0.12, 0.07, 0.19)]
      if (tier >= 2) add(Bx(0.12, 0.02, 0.08), hull, 0.0, 0.02, 0.3)
      anim.push((t) => { alpha(mouth.material, holoMat ? 0.5 : 0.4 + 0.3 * Math.sin(t / 900)); ship.position.y = 0.2 + Math.sin(t / 700) * 0.025; ship.visible = tier >= 1 || level >= 1; lamps.forEach((l, i) => { l.visible = holoMat ? true : Math.sin(t / 400 + i * 3) > -0.3 }) })
      break
    }
    case 'replikator': {
      add(Cy(0.15, 0.17, 0.04, 6), hull, 0, 0.055, 0)
      add(Bx(0.26, 0.28, 0.22), glass, 0, 0.19, 0)
      for (const sx of [1, -1]) for (const sz of [1, -1]) add(Bx(0.015, 0.3, 0.015), acc, sx * 0.13, 0.19, sz * 0.11)
      add(Cy(0.08, 0.08, 0.012, 16), bright, 0, 0.08, 0)
      const item = add(geo('rItem', () => new THREE.TorusKnotGeometry(0.035, 0.01, 40, 6)), holoMat ?? mcache('rItemM', () => std(0xeee6ff, 0xb9a8ff, 0.9)), 0, 0.17, 0)
      const scan = add(To(0.085, 0.005, 24), bright, 0, 0.1, 0)
      const sparks: THREE.Mesh[] = []
      for (let i = 0; i < 6 + tier * 2; i++) sparks.push(add(Sp(0.007, 4), bright))
      if (tier >= 2) { add(Bx(0.03, 0.12, 0.03), hull, 0.17, 0.12, 0); add(Bx(0.1, 0.02, 0.02), acc, 0.13, 0.2, 0) }
      anim.push((t) => {
        item.rotation.y = t / 600; item.rotation.x = t / 900; scan.position.y = 0.09 + ((t / 1400) % 1) * 0.22; alpha(scan.material, 1)
        sparks.forEach((s, i) => { const k = (t / 700 + i / sparks.length) % 1, a = i * 2.2; s.position.set(Math.cos(a) * 0.08 * (1 - k * 0.5), 0.09 + k * 0.2, Math.sin(a) * 0.08 * (1 - k * 0.5)); s.scale.setScalar(1.4 - k) })
      })
      break
    }
    case 'warpkern': {
      add(Cy(0.1, 0.15, 0.06, 8), hull, 0, 0.065, 0)
      for (let i = 0; i < 3; i++) { const a = i * 2.094; const p = add(Cy(0.01, 0.018, 0.4, 5), hull, Math.cos(a) * 0.1, 0.25, Math.sin(a) * 0.1); p.rotation.set(Math.sin(a) * 0.08, 0, -Math.cos(a) * 0.08) }
      add(Cy(0.06, 0.06, 0.62, 14, true), glass, 0, 0.4, 0)
      const segs: THREE.Mesh[] = []
      for (let i = 0; i < 8; i++) segs.push(add(Cy(0.045, 0.045, 0.035, 14), holoMat ?? new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8 }), 0, 0.1 + i * 0.075, 0))
      const core = add(Sp(0.05, 12), bright, 0, 0.4, 0)
      const gyros: THREE.Mesh[] = []
      for (let i = 0; i < 2 + (tier >= 2 ? 1 : 0) + (tier >= 3 ? 1 : 0); i++) { const r = add(To(0.12 + i * 0.03, 0.008, 36), i % 2 ? acc : bright, 0, 0.4, 0); r.rotation.set(i * 0.8, 0, i * 0.5); gyros.push(r) }
      const light = new THREE.PointLight(0x5ab8ff, holoMat ? 0 : 1.2, 2); light.position.y = 0.42; g.add(light)
      anim.push((t) => {
        segs.forEach((s, i) => { alpha(s.material, holoMat ? 0.5 : 0.25 + (0.5 + 0.5 * Math.sin(t / 170 - i * 0.9)) * 0.75) })
        core.scale.setScalar(1 + Math.sin(t / 170) * 0.15); gyros.forEach((r, i) => { r.rotation.x += 0.02 * (i + 1); r.rotation.z += 0.013 * (i % 2 ? -1 : 1) })
        light.intensity = holoMat ? 0 : 0.9 + Math.sin(t / 170) * 0.4
      })
      break
    }
    case 'traktor': {
      add(Cy(0.04, 0.09, 0.14, 8), hull, 0, 0.11, 0)
      const head = grp(0, 0.2, 0)
      add(geo('trDish', () => new THREE.SphereGeometry(0.14, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2.4).rotateX(Math.PI)), hull, 0, 0.08, 0, head)
      add(To(0.13, 0.01, 24), bright, 0, 0.065, 0, head)
      add(Cy(0.008, 0.008, 0.09, 4), hull, 0, 0.1, 0, head); add(Sp(0.018, 6), bright, 0, 0.15, 0, head)
      const beam = holoMat ? null : add(geo('trBeam', () => new THREE.CylinderGeometry(0.2, 0.05, 0.55, 20, 1, true)), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }), 0, 0.6, 0)
      const debris: THREE.Mesh[] = []
      for (let i = 0; i < 4 + tier * 2; i++) debris.push(add(Do(0.015 + (i % 3) * 0.005), i % 2 ? bright : hull))
      for (let i = 0; i < tier; i++) { const a = i * 2.1 + 0.5; add(Cy(0.01, 0.014, 0.12, 5), hull, Math.cos(a) * 0.13, 0.1, Math.sin(a) * 0.13) }
      anim.push((t) => {
        head.rotation.y = t / 2500; if (beam) { (beam.material as THREE.MeshBasicMaterial).opacity = 0.1 + 0.08 * Math.sin(t / 400); beam.rotation.y = t / 1500 }
        debris.forEach((d, i) => { const k = (t / (2600 + i * 120) + i / debris.length) % 1, r = 0.17 - k * 0.12, a = i * 2.4 + t / 700; d.position.set(Math.cos(a) * r, 0.36 + k * 0.5, Math.sin(a) * r); d.rotation.set(t / 300 + i, t / 400, 0); d.scale.setScalar(1 - Math.max(0, k - 0.8) * 4) })
      })
      break
    }
    case 'subraum': {
      add(Cy(0.04, 0.08, 0.06, 8), hull, 0, 0.065, 0)
      add(Cy(0.012, 0.025, 0.62, 6), hull, 0, 0.37, 0)
      const rings3: THREE.Mesh[] = []
      const nR = 3 + (tier >= 2 ? 1 : 0)
      for (let i = 0; i < nR; i++) { const r = add(To(0.13 - i * 0.022, 0.008, 28), i % 2 ? acc : bright, 0, 0.25 + i * 0.11, 0); rings3.push(r) }
      const tip = add(Sp(0.025, 8), bright, 0, 0.7, 0)
      const waves: THREE.Mesh[] = []
      for (let i = 0; i < 2; i++) waves.push(add(To(0.1, 0.004, 28), holoMat ?? new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.5, depthWrite: false }), 0, 0.7, 0))
      for (let i = 0; i < tier; i++) { const a = i * 2.1; const arm = add(Cy(0.006, 0.006, 0.2, 4), hull, Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12); arm.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4); add(Sp(0.012, 5), bright, Math.cos(a) * 0.16, 0.3, Math.sin(a) * 0.16) }
      anim.push((t) => {
        rings3.forEach((r, i) => { r.rotation.x = t / (700 + i * 200); r.rotation.z = t / (900 - i * 120) })
        tip.visible = holoMat ? true : Math.sin(t / 260) > -0.3
        waves.forEach((w, i) => { const k = (t / 1800 + i / 2) % 1; w.scale.setScalar(0.4 + k * 3); alpha(w.material, holoMat ? 0 : 0.5 * (1 - k)) })
      })
      break
    }
    case 'deflektor': {
      add(Cy(0.07, 0.1, 0.05, 8), hull, 0, 0.06, 0)
      const dome = add(geo('defDome', () => new THREE.SphereGeometry(0.24, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2)), holoMat ?? new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.5, transparent: true, opacity: 0.25, roughness: 0.05, depthWrite: false }))
      const wire = add(geo('defWire', () => new THREE.IcosahedronGeometry(0.245, 1)), holoMat ?? new THREE.MeshBasicMaterial({ color: 0xc8d0ff, wireframe: true, transparent: true, opacity: 0.25 }))
      wire.visible = !holoMat
      for (let i = 0; i < 3 + (tier >= 2 ? 1 : 0); i++) { const n = 3 + (tier >= 2 ? 1 : 0), a = (i / n) * Math.PI * 2; add(Cy(0.012, 0.02, 0.1, 5), hull, Math.cos(a) * 0.18, 0.09, Math.sin(a) * 0.18); add(Sp(0.016, 6), bright, Math.cos(a) * 0.18, 0.16, Math.sin(a) * 0.18) }
      const core = add(Sp(0.04, 10), bright, 0, 0.12, 0)
      const ripple = add(To(0.1, 0.005, 28), holoMat ?? new THREE.MeshBasicMaterial({ color: 0xc8d0ff, transparent: true, opacity: 0.5, depthWrite: false }), 0, 0.05, 0)
      anim.push((t) => {
        const p = 0.5 + 0.5 * Math.sin(t / 800); if (!holoMat) (dome.material as THREE.MeshStandardMaterial).opacity = 0.18 + p * 0.18
        alpha(wire.material, 0.15 + p * 0.25); wire.rotation.y = t / 4000; core.scale.setScalar(1 + p * 0.25)
        const k = (t / 2000) % 1; ripple.scale.setScalar(0.6 + k * 2.2); ripple.position.y = 0.05 + k * 0.05; alpha(ripple.material, holoMat ? 0 : 0.5 * (1 - k))
      })
      break
    }
    case 'holokammer': {
      add(Bx(0.32, 0.2, 0.28), holoMat ?? mcache('holoBox', () => std(0x2c2414, 0x2a1e08, 0.5, { metalness: 0.5, roughness: 0.4 })), 0, 0.14, 0)
      const grid = add(Bx(0.325, 0.205, 0.285), holoMat ?? new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: 0.5 }), 0, 0.14, 0)
      add(Bx(0.07, 0.13, 0.01), bright, 0, 0.11, 0.145)
      add(Cy(0.07, 0.09, 0.02, 12), hull, 0, 0.26, 0)
      const holoObj = add(geo('holoIco', () => new THREE.IcosahedronGeometry(0.08, 1)), holoMat ?? new THREE.MeshBasicMaterial({ color: c, wireframe: true, transparent: true, opacity: 0.8 }), 0, 0.42, 0)
      const cone = holoMat ? null : add(geo('holoCone', () => new THREE.CylinderGeometry(0.1, 0.06, 0.16, 16, 1, true)), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.12, depthWrite: false, side: THREE.DoubleSide }), 0, 0.35, 0)
      void cone
      for (let i = 0; i < tier; i++) { const p = add(Bx(0.02, 0.06, 0.02), hull, -0.15, 0.1, -0.1 + i * 0.1); void p; add(Sp(0.012, 5), bright, -0.15, 0.14, -0.1 + i * 0.1) }
      anim.push((t) => { alpha(grid.material, 0.3 + 0.25 * Math.sin(t / 900)); holoObj.rotation.y = t / 1500; holoObj.rotation.x = t / 2300; holoObj.position.y = 0.42 + Math.sin(t / 800) * 0.02; holoObj.scale.setScalar(1 + Math.max(0, Math.sin(t / 1900)) * 0.1) })
      break
    }
    case 'tresor': {
      const body = add(geo('tBody', () => new THREE.CylinderGeometry(0.17, 0.19, 0.22, 8)), holoMat ?? mcache('tBodyM', () => std(0x48557c, 0x0a1230, 0.3, { metalness: 0.4, roughness: 0.4 })), 0, 0.15, 0)
      body.rotation.y = Math.PI / 8
      add(geo('tBand', () => new THREE.CylinderGeometry(0.196, 0.196, 0.025, 8)), acc, 0, 0.2, 0).rotation.y = Math.PI / 8
      add(Cy(0.12, 0.15, 0.03, 8), hull, 0, 0.27, 0)
      const door = add(geo('tDoor', () => new THREE.TorusGeometry(0.07, 0.014, 6, 20)), gold, 0, 0.14, 0.18)
      void door
      const wheel = add(geo('tWheel', () => new THREE.TorusGeometry(0.035, 0.007, 4, 12)), bright, 0, 0.14, 0.188)
      for (let i = 0; i < 4; i++) { const m = add(Bx(0.006, 0.05, 0.006), bright, 0, 0.14, 0.188, wheel); m.rotation.z = i * Math.PI / 4 + 0.0 }
      const core = add(Oc(0.045), bright, 0, 0.38, 0)
      const bars = tier + 1
      for (let i = 0; i < bars; i++) add(Bx(0.07, 0.025, 0.04), gold, 0.22, 0.06 + (i % 2) * 0.025, -0.06 + i * 0.045)
      anim.push((t) => { wheel.rotation.z = Math.sin(t / 2200) * 2.2; core.rotation.y = t / 900; core.position.y = 0.38 + Math.sin(t / 700) * 0.015 })
      break
    }
    case 'sonar': {
      add(Cy(0.03, 0.06, 0.2, 8), hull, 0, 0.14, 0)
      const dish = grp(0, 0.28, 0)
      add(geo('sDish', () => new THREE.SphereGeometry(0.15, 22, 8, 0, Math.PI * 2, 0, Math.PI / 3.2).rotateX(Math.PI).rotateX(-0.5)), holoMat ?? mcache('sDishM', () => new THREE.MeshStandardMaterial({ color: 0xc3cadf, emissive: 0xffe39a, emissiveIntensity: 0.18, metalness: 0.4, roughness: 0.3, side: THREE.DoubleSide })), 0, 0.06, 0, dish)
      add(Cy(0.006, 0.006, 0.1, 4), hull, 0, 0.06, 0.055, dish).rotation.x = -0.5
      add(Sp(0.02, 6), bright, 0, 0.1, 0.075, dish)
      let dish2: THREE.Group | null = null
      if (tier >= 2) { dish2 = grp(0.14, 0.12, -0.08); dish2.scale.setScalar(0.5); add(geo('sDish', () => new THREE.SphereGeometry(0.15, 22, 8, 0, Math.PI * 2, 0, Math.PI / 3.2).rotateX(Math.PI).rotateX(-0.5)), hull, 0, 0.06, 0, dish2); add(Cy(0.03, 0.04, 0.1, 6), hull, 0, -0.03, 0, dish2) }
      const ping = add(To(0.1, 0.006, 32), glow(c, 0.7), 0, 0.26, 0)
      const ping2 = add(To(0.1, 0.004, 32), glow(c, 0.4), 0, 0.26, 0)
      if (holoMat) { ping.visible = false; ping2.visible = false }
      anim.push((t) => {
        dish.rotation.y = t / 1800; if (dish2) dish2.rotation.y = -t / 1200
        for (const [p, o, a] of [[ping, 0, 0.7], [ping2, 0.5, 0.4]] as [THREE.Mesh, number, number][]) { const k = (t / 1600 + o) % 1; p.scale.setScalar(0.6 + k * 3.4); alpha(p.material, a * (1 - k)) }
      })
      break
    }
  }
  return g
}
