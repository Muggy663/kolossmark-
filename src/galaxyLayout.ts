// Gemeinsames Layout der Galaxie-Ansicht (2D und 3D): sichtbarer Bereich neben bzw. über dem Basisfenster und Platzierung der Schilder.
export interface GalaxySys { id: string; name: string; sub: string; r: number; a: number; hue: number; state: 'home' | 'open' | 'locked' | 'unknown' }
export type LabelPos = Record<string, { x: number; y: number }>

/** Freier Bildbereich für die Galaxie: Handy hoch über dem Basisfenster, quer rechts daneben, PC rechts vom Seitenfenster. */
export function galaxyRegion(w: number, h: number) {
  let x0 = 0, x1 = w, y0 = 110, y1 = h - 70
  if (w <= 760) { const bs = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--base-space')) || 0; y0 = 180; y1 = h - bs - 60 }
  else if (h <= 520) { x0 = w * 0.48; y0 = 46; y1 = h - 10 }
  else x0 = 340
  if (y1 - y0 < 140) y1 = y0 + 140
  return { x0, x1, y0, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 }
}

/** Schilder nicht über den Rand laufen lassen und solche ausblenden, die ins Basisfenster ragen würden. */
export function placeLabels(p: LabelPos, w: number, h: number): LabelPos {
  const { y1 } = galaxyRegion(w, h)
  const out: LabelPos = {}
  const limit = w <= 760 ? y1 + 20 : h - 60
  for (const id in p) {
    const x = p[id].x, y = p[id].y
    if (y + 40 > limit || y < 0 || x < 0 || x > w) continue
    out[id] = { x, y }
  }
  return out
}
