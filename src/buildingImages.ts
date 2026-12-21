// Bilder der Gebäude (Blender-Renderings in public/img/b, erzeugt mit scripts/blender/render_icons.py).
// Je Gebäude gibt es ein Bild für Stufe 1 und für jede Ausbaustufe, ab der das Modell neue Teile bekommt.
import type { BuildingKey } from './shared/economy'

export const BUILDING_STAGES: Record<BuildingKey, number[]> = {
  erzbohrer: [1, 3, 6, 10, 15], kristallsieb: [1, 3, 6, 10, 15], plasmazapfer: [1, 3, 6, 10, 15], lager: [1, 3, 6, 9, 12, 15, 18],
  nervenzentrum: [1, 5, 10, 15, 20, 25], genlabor: [1, 5, 10, 15], heilnest: [1, 3, 6, 10, 15], werft: [1, 3, 6, 10, 15],
  hangar: [1, 3, 5, 6, 10, 15], sonar: [1, 4, 8, 12], replikator: [1, 4, 8, 12, 16], traktor: [1, 4, 8, 12],
  warpkern: [1, 5, 10, 15], subraum: [1, 4, 8, 12, 14], deflektor: [1, 4, 8, 12], holokammer: [1, 4, 8, 12], tresor: [1, 3, 6, 10, 15],
}
/** Bild passend zur Stufe (nicht gebaut: das Bild von Stufe 1). */
export function buildingImage(b: BuildingKey, level: number) {
  const st = BUILDING_STAGES[b] ?? [1]
  const lv = Math.max(1, level)
  const s = [...st].reverse().find((x) => x <= lv) ?? 1
  return `/img/b/${b}-${s}.webp`
}
