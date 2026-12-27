// Individuelle Stadt auf dem Koloss: alles deterministisch aus einem Startwert (Spieler-ID), gleiche ID = gleiche Stadt.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

/** FNV-1a: Text -> 32-Bit-Zahl. */
export function hashSeed(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
/** Kleiner, schneller Zufallsgenerator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

/** Mögliche Bezirksfarben (zart leuchtend, passend zum Look). */
const PALETTE = [0x7dffb0, 0x9fe8ff, 0xff8ae0, 0xffd76a, 0xb9a8ff, 0xffa68a]

export interface CityStyle {
  seed: string
  /** Drei Bezirksfarben: vordere Reihe, hintere Reihe, Querwege/Mitte. */
  district: [number, number, number]
  /** Blütenfarben der Sporenpflanzen (2–3 der Palette). */
  flora: number[]
  /** Anzahl Pflanzen (0..1 Dichte). */
  floraDensity: number
  /** Je Bauplatz-Nummer: kleine Verschiebung, Drehung des Gebäudes und Zufallsstrom für Zierrat. */
  plot(i: number): { dx: number; dz: number; spin: number; rnd: () => number }
}

export function cityStyle(seed: string): CityStyle {
  const r = rng(hashSeed('stadt:' + seed))
  const pool = [...PALETTE]
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]] }
  return {
    seed,
    district: [pool[0], pool[1], pool[2]],
    flora: pool.slice(2, 2 + 2 + Math.floor(r() * 2)),
    floraDensity: 0.7 + r() * 0.3,
    plot(i: number) {
      const q = rng(hashSeed(seed + '#' + i))
      return { dx: (q() - 0.5) * 0.24, dz: (q() - 0.5) * 0.24, spin: (q() - 0.5) * 0.6, rnd: q }
    },
  }
}

// ── Zierrat: gemeinsame Geometrien und Materialien (ein Satz für alle Bauplätze) ──
const G = {
  post: new THREE.CylinderGeometry(0.018, 0.026, 1, 6).translate(0, 0.5, 0),
  bulb: new THREE.SphereGeometry(0.06, 8, 6),
  cone: new THREE.ConeGeometry(0.035, 1, 5).translate(0, 0.5, 0),
  bud: new THREE.SphereGeometry(0.07, 8, 6),
  box: new THREE.BoxGeometry(0.16, 0.12, 0.16).translate(0, 0.06, 0),
  band: new THREE.BoxGeometry(0.17, 0.02, 0.17).translate(0, 0.07, 0),
  shard: new THREE.OctahedronGeometry(0.08, 0),
  dish: new THREE.SphereGeometry(0.1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2.4),
  pip: new THREE.OctahedronGeometry(0.045, 0),
  disc: new THREE.CylinderGeometry(0.13, 0.15, 0.04, 12).translate(0, 0.02, 0),
}
const M = {
  dark: new THREE.MeshStandardMaterial({ color: 0x1b2540, metalness: 0.5, roughness: 0.4 }),
  stalk: new THREE.MeshStandardMaterial({ color: 0x2f7a68, roughness: 0.6, emissive: 0x0d4a3c, emissiveIntensity: 0.6 }),
}
const glowCache = new Map<number, THREE.MeshBasicMaterial>()
const crystalCache = new Map<number, THREE.MeshStandardMaterial>()
export const glowMat = (c: number) => { let m = glowCache.get(c); if (!m) { m = new THREE.MeshBasicMaterial({ color: c }); m.userData.base = new THREE.Color(c); glowCache.set(c, m) } return m }
const crystalMat = (c: number) => { let m = crystalCache.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, transparent: true, opacity: 0.8, roughness: 0.12 }); crystalCache.set(c, m) } return m }

/** Tag/Nacht: Lampen und Kristalle leuchten nachts kräftiger (night 0..1). */
export function setNight(night: number) {
  for (const m of glowCache.values()) (m.color as THREE.Color).copy(m.userData.base as THREE.Color).multiplyScalar(0.62 + 0.38 * night)
  for (const m of crystalCache.values()) m.emissiveIntensity = 0.35 + 0.55 * night
}
export function disposeIndividual() {
  for (const g of Object.values(G)) g.dispose()
  for (const m of [...Object.values(M), ...glowCache.values(), ...crystalCache.values()]) m.dispose()
  glowCache.clear(); crystalCache.clear()
}

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.userData.shared = true; return o }

/**
 * Kleine Requisiten am Rand eines Bauplatzes: Laternen, Funkmasten, Sporenpflanzen, Kisten, Kristalle, Schüsseln.
 * Anzahl und Pips (Lichtpunkte vorn) wachsen mit der Stufe. Rückgabe: Gruppe (für Entfernung über Abstand).
 */
export function makeDeco(rnd: () => number, size: number, level: number, accent: number, district: number, flora: number[], mobile: boolean, anim: ((t: number) => void)[]): THREE.Group {
  const g = new THREE.Group()
  const n = Math.min(mobile ? 2 : 4, 1 + Math.floor(level / 6) + (rnd() < 0.5 ? 1 : 0))
  const a0 = rnd() * Math.PI * 2
  for (let i = 0; i < n; i++) {
    const a = a0 + (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.7
    const r = size * (0.37 + rnd() * 0.05)
    const p = new THREE.Group(); p.position.set(Math.cos(a) * r, 0.08, Math.sin(a) * r); p.rotation.y = rnd() * 6.28
    const kind = Math.floor(rnd() * 6)
    const gl = glowMat(i % 2 ? district : accent)
    if (kind === 0) { // Laterne
      const h = 0.35 + rnd() * 0.15
      const s = mesh(G.post, M.dark); s.scale.y = h; p.add(s); p.add(mesh(G.bulb, gl, 0, h + 0.04, 0))
    } else if (kind === 1) { // Funkmast mit blinkender Spitze
      const h = 0.55 + rnd() * 0.3
      const s = mesh(G.post, M.dark); s.scale.set(0.8, h, 0.8); p.add(s)
      const tip = mesh(G.bulb, glowMat(0xff8a8a), 0, h + 0.03, 0); tip.scale.setScalar(0.7); p.add(tip)
      tip.userData.live = true; const ph = rnd() * 3000; anim.push((t) => { tip.visible = ((t + ph) % 1800) < 260 })
    } else if (kind === 2) { // Sporenpflanzen
      for (let k = 0; k < 3; k++) {
        const h = 0.2 + rnd() * 0.3, ox = (rnd() - 0.5) * 0.18, oz = (rnd() - 0.5) * 0.18
        const s = mesh(G.cone, M.stalk, ox, 0, oz); s.scale.set(1, h, 1); s.rotation.z = (rnd() - 0.5) * 0.4; p.add(s)
        p.add(mesh(G.bud, glowMat(flora[(k + i) % flora.length]), ox + s.rotation.z * -h * 0.5, h, oz))
      }
    } else if (kind === 3) { // Kisten mit Leuchtband
      p.add(mesh(G.box, M.dark)); p.add(mesh(G.band, gl))
      const b2 = mesh(G.box, M.dark, 0.1, 0, 0.12); b2.scale.setScalar(0.7); p.add(b2)
    } else if (kind === 4) { // Kristallgruppe
      for (let k = 0; k < 3; k++) { const s = mesh(G.shard, crystalMat(k ? district : accent), (rnd() - 0.5) * 0.16, 0.1 + k * 0.03, (rnd() - 0.5) * 0.16); s.scale.set(0.7, 1.6 + rnd(), 0.7); p.add(s) }
    } else { // kleine Schüssel, die sich langsam dreht
      p.add(mesh(G.disc, M.dark)); const d = mesh(G.dish, crystalMat(district), 0, 0.12, 0); d.rotation.x = Math.PI; d.position.y = 0.2; p.add(d)
      d.userData.live = true; const sp = 2500 + rnd() * 2000; anim.push((t) => { d.rotation.z = t / sp })
    }
    g.add(p)
  }
  // Stufen-Lichter: je 5 Stufen ein Leuchtstein vorn am Rand (bis 6)
  const pips = Math.min(6, Math.floor(level / 5))
  for (let i = 0; i < pips; i++) {
    const a = Math.PI / 2 + (i - (pips - 1) / 2) * 0.16, r = size * 0.5
    g.add(mesh(G.pip, glowMat(accent), Math.cos(a) * r, 0.14, Math.sin(a) * r))
  }
  return mergeStatic(g)
}

/** Statische Teile je Material zu einem Mesh zusammenfassen (spart Draw-Calls); bewegte Teile (userData.live) bleiben einzeln. */
function mergeStatic(g: THREE.Group): THREE.Group {
  g.updateMatrixWorld(true)
  const buckets = new Map<THREE.Material, THREE.BufferGeometry[]>(), drop: THREE.Mesh[] = []
  g.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh || m.userData.live) return
    const geo = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld)
    for (const a of Object.keys(geo.attributes)) if (a !== 'position' && a !== 'normal') geo.deleteAttribute(a)
    const mat = m.material as THREE.Material
    const list = buckets.get(mat) ?? []; list.push(geo); buckets.set(mat, list); drop.push(m)
  })
  for (const m of drop) m.removeFromParent()
  for (const [mat, list] of buckets) { const geo = mergeGeometries(list); if (geo) g.add(new THREE.Mesh(geo, mat)) }
  return g
}

/** Aufsteigende Sporenwolke über der Stadt (eine Punktwolke, ein Draw-Call). */
export function makeSpores(seed: number, count: number, spanX: number, spanZ: number, topY: (x: number, z: number) => number, color: number): { points: THREE.Points; update: (t: number) => void } {
  const r = rng(seed)
  const pos = new Float32Array(count * 3), base = new Float32Array(count * 4)
  for (let i = 0; i < count; i++) { base[i * 4] = (r() * 2 - 1) * spanX; base[i * 4 + 1] = (r() * 2 - 1) * spanZ; base[i * 4 + 2] = r(); base[i * 4 + 3] = 0.6 + r() * 0.8 }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.09, transparent: true, opacity: 0.75, depthWrite: false, sizeAttenuation: true }))
  points.frustumCulled = false
  const update = (t: number) => {
    for (let i = 0; i < count; i++) {
      const k = (t / 14000 * base[i * 4 + 3] + base[i * 4 + 2]) % 1
      const x = base[i * 4] + Math.sin(t / 2300 + i) * 0.35, z = base[i * 4 + 1] + Math.cos(t / 2700 + i * 1.7) * 0.35
      pos[i * 3] = x; pos[i * 3 + 1] = topY(x, z) + 0.2 + k * 3.2; pos[i * 3 + 2] = z
    }
    geo.attributes.position.needsUpdate = true
  }
  return { points, update }
}
