// Fenster mit 3D-Charakter (v0.105 p13): reine Logik für die Zeigerneigung.
// Die Oberfläche selbst ist CSS (Block "v0.105 p13" in style.css); windowfx.ts ruft diese Funktionen auf.

export const TILT_MAX_X = 2.6 // Grad, Drehung um die senkrechte Achse (links/rechts)
export const TILT_MAX_Y = 2.0 // Grad, Drehung um die waagerechte Achse (oben/unten)

export interface TiltContext {
  pointerType: string
  lessMotion: boolean
  perf: string
  /** html hat die Klasse akku-lite oder akku-spar */
  akku: boolean
  /** Gerät hat grobe Zeiger (Touch) */
  coarse: boolean
}

/** Neigung nur mit Maus, nie bei weniger Bewegung, Sparstufe oder Akku-Modus. */
export function tiltActive(c: TiltContext): boolean {
  if (c.pointerType !== 'mouse') return false
  if (c.lessMotion || c.coarse || c.akku) return false
  return c.perf !== 'sparsam'
}

export interface TiltVars { kx: number; ky: number; lx: number; ly: number }

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v)

/** Zeigerposition (0…1 im Fenster) → Neigungswinkel in Grad und Lichtfleck in Prozent. */
export function tiltVars(fx: number, fy: number): TiltVars {
  const nx = clamp(fx, 0, 1) * 2 - 1
  const ny = clamp(fy, 0, 1) * 2 - 1
  const r = (n: number) => Math.round(n * 100) / 100
  return { kx: r(nx * TILT_MAX_X), ky: r(-ny * TILT_MAX_Y), lx: Math.round(clamp(fx, 0, 1) * 100), ly: Math.round(clamp(fy, 0, 1) * 100) }
}
