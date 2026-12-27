// Prozedurale Planetenoberflächen für die 3D-Sternenkarte (Canvas, equirektangular, nahtlos in Längsrichtung).
// Typen: Wüste/Fels, Ozeanwelt mit Kontinenten und Polkappen, Gasriese mit Bändern und Sturmauge, Eis, Lava.
import * as THREE from 'three'

export type PlanetKind = 'rock' | 'ocean' | 'gas' | 'ice' | 'lava'
export interface PlanetLook { kind: PlanetKind; rings: boolean; clouds: boolean; atmo: string }

/** Feste Zuordnung für Seraph-7 (Reihenfolge wie generateSystem), sonst aus der Kennung abgeleitet. */
const SERAPH: Record<string, PlanetLook> = {
  p0: { kind: 'rock', rings: false, clouds: false, atmo: '#ffb27a' },   // Varek
  p1: { kind: 'ocean', rings: false, clouds: true, atmo: '#7fc4ff' },   // Ossim
  p2: { kind: 'ocean', rings: false, clouds: true, atmo: '#9effc0' },   // Thalune
  p3: { kind: 'lava', rings: false, clouds: false, atmo: '#ff7a5a' },   // Krym
  p4: { kind: 'gas', rings: true, clouds: false, atmo: '#ffe2a0' },     // Aurelis
  p5: { kind: 'gas', rings: true, clouds: false, atmo: '#c9b0ff' },     // Nebbon
  p6: { kind: 'ice', rings: false, clouds: false, atmo: '#bdf4ff' },    // Ysmere
  p7: { kind: 'lava', rings: true, clouds: false, atmo: '#ffb06a' },    // Kaldrun
}
const hashOf = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7)
export function planetLook(id: string): PlanetLook {
  if (SERAPH[id]) return SERAPH[id]
  const h = hashOf(id), kinds: PlanetKind[] = ['rock', 'ice', 'gas', 'ocean', 'lava']
  const kind = kinds[h % kinds.length]
  return { kind, rings: kind === 'gas' || h % 7 === 0, clouds: kind === 'ocean', atmo: kind === 'ice' ? '#bdf4ff' : kind === 'lava' ? '#ff8a5a' : '#a9c4ff' }
}

// ── Wertrauschen, in x periodisch (damit die Kugel keine Naht hat) ──
function noise(seed: number) {
  const P = 64, g = new Float32Array(P * P)
  let s = seed || 1
  for (let i = 0; i < g.length; i++) { s = (s * 16807) % 2147483647; g[i] = s / 2147483647 }
  const at = (x: number, y: number) => g[((y % P + P) % P) * P + ((x % P + P) % P)]
  const sm = (t: number) => t * t * (3 - 2 * t)
  /** u in [0,1) läuft einmal um den Planeten (periodisch mit `per` Zellen), v frei. */
  return (u: number, v: number, per: number) => {
    const x = u * per, y = v, xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi)
    const w = (k: number) => ((k % per) + per) % per
    const a = at(w(xi), yi), b = at(w(xi + 1), yi), c = at(w(xi), yi + 1), d = at(w(xi + 1), yi + 1)
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy
  }
}
function fbm(n: ReturnType<typeof noise>, u: number, v: number, base: number, oct: number) {
  let sum = 0, amp = 0.5, f = 1, norm = 0
  for (let o = 0; o < oct; o++) { sum += amp * n(u, v * f * base, Math.round(base * f)); norm += amp; amp *= 0.5; f *= 2 }
  return sum / norm
}
const hexRgb = (hex: string) => { const c = new THREE.Color(hex); return [c.r * 255, c.g * 255, c.b * 255] }
const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const shade = (c: number[], k: number) => [c[0] * k, c[1] * k, c[2] * k]
const clamp = (x: number) => Math.max(0, Math.min(1, x))

/** Oberfläche (und bei Ozeanwelten eine Wolkenschicht) als Texturen. */
export function planetTextures(id: string, color: string, mobile: boolean) {
  const look = planetLook(id), W = mobile ? 256 : 512, H = W / 2, seed = hashOf(id) % 100000 + 11
  const n = noise(seed), n2 = noise(seed * 7 + 3)
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H
  const ctx = cv.getContext('2d')!, img = ctx.createImageData(W, H), d = img.data
  const base = hexRgb(color)
  for (let y = 0; y < H; y++) {
    const v = y / H, lat = Math.abs(v - 0.5) * 2
    for (let x = 0; x < W; x++) {
      const u = x / W
      let c: number[]
      if (look.kind === 'gas') {
        // Bänder, vom Rauschen verwirbelt
        const warp = fbm(n, u, v, 6, 4) * 0.08
        const band = Math.sin((v + warp) * Math.PI * 14) * 0.5 + 0.5, fine = Math.sin((v + warp * 2) * Math.PI * 41) * 0.5 + 0.5
        c = mix(shade(base, 0.62), mix(base, [255, 245, 225], 0.35), band * 0.75 + fine * 0.25)
        // Sturmauge
        const du = Math.min(Math.abs(u - 0.3), 1 - Math.abs(u - 0.3)) * 2.2, dv = (v - 0.62) * 4.2, r = Math.hypot(du, dv)
        if (r < 1) c = mix(c, mix(base, [255, 255, 255], 0.5), (1 - r) * 0.8)
      } else {
        const h = fbm(n, u, v, 5, 5), detail = fbm(n2, u, v, 16, 3)
        if (look.kind === 'ocean') {
          const land = h > 0.53
          const sea = mix([18, 52, 120], mix(base, [30, 90, 170], 0.5), clamp((h - 0.3) * 3))
          const ground = mix([70, 120, 60], [150, 130, 90], clamp((h - 0.53) * 6 + detail * 0.4 - 0.2))
          c = land ? ground : sea
          if (lat > 0.82 - detail * 0.1) c = mix(c, [240, 248, 255], clamp((lat - 0.78) * 8))
        } else if (look.kind === 'ice') {
          c = mix([170, 200, 225], [245, 250, 255], clamp(h * 1.4 - 0.2 + detail * 0.3))
          c = mix(c, base, 0.25)
        } else if (look.kind === 'lava') {
          const crust = mix([40, 22, 22], shade(base, 0.55), clamp(h * 1.2))
          const crack = Math.abs(detail - 0.5) < 0.035 + (1 - h) * 0.02
          c = crack ? [255, 150 + detail * 80, 60] : crust
        } else {
          c = mix(shade(base, 0.55), mix(base, [255, 230, 200], 0.3), clamp(h * 1.3 - 0.15 + (detail - 0.5) * 0.5))
          // Krater: dunkle Flecken
          if (detail > 0.72) c = shade(c, 0.78)
        }
      }
      const i = (y * W + x) * 4
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
  const surface = new THREE.CanvasTexture(cv); surface.colorSpace = THREE.SRGBColorSpace; surface.wrapS = THREE.RepeatWrapping
  let clouds: THREE.CanvasTexture | null = null
  if (look.clouds) {
    const cc = document.createElement('canvas'); cc.width = W; cc.height = H
    const c2 = cc.getContext('2d')!, im2 = c2.createImageData(W, H), e = im2.data, n3 = noise(seed * 13 + 5)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const a = clamp((fbm(n3, x / W, y / H, 7, 5) - 0.5) * 3.2), i = (y * W + x) * 4
      e[i] = 255; e[i + 1] = 255; e[i + 2] = 255; e[i + 3] = a * 230
    }
    c2.putImageData(im2, 0, 0)
    clouds = new THREE.CanvasTexture(cc); clouds.colorSpace = THREE.SRGBColorSpace; clouds.wrapS = THREE.RepeatWrapping
  }
  return { surface, clouds, look }
}

/** Ringtextur: feine Ringe mit Lücken (u läuft von innen nach außen). */
export function ringTexture(color: string) {
  const W = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = 4
  const ctx = cv.getContext('2d')!, n = noise(91), base = hexRgb(color)
  for (let x = 0; x < W; x++) {
    const u = x / W, a = clamp(0.25 + n(u, 0.5, 40) * 0.9 - (u > 0.55 && u < 0.6 ? 0.8 : 0)) * Math.sin(u * Math.PI) ** 0.5
    const c = mix(base, [255, 245, 230], 0.45)
    ctx.fillStyle = `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a.toFixed(3)})`; ctx.fillRect(x, 0, 1, 4)
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t
}

/** Leuchtender Rand der Atmosphäre (Fresnel, für orthografische Kamera mit Blick entlang −z im Kameraraum). */
export function atmosphereMaterial(color: string, strength = 1.1) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uK: { value: strength } },
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uColor; uniform float uK; varying vec3 vN; void main(){ float f = pow(1.0 - abs(vN.z), 2.6) * uK; gl_FragColor = vec4(uColor * f, f); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide,
  })
}
