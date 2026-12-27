// Bilder der Gebäude (Blender-Renderings in public/img/b, erzeugt mit scripts/blender/render_icons.py).
// Je Gebäude gibt es ein Bild für Stufe 1 und für jede Ausbaustufe, ab der das Modell neue Teile bekommt.
import type { BuildingKey } from './shared/economy'

export const BUILDING_STAGES: Record<BuildingKey, number[]> = {
  erzbohrer: [1, 3, 6, 8, 10, 12, 15],
  kristallsieb: [1, 3, 6, 7, 9, 10, 15, 18],
  plasmazapfer: [1, 3, 6, 8, 9, 10, 15, 18],
  lager: [1, 3, 5, 6, 9, 12, 15, 18],
  nervenzentrum: [1, 5, 10, 15, 20, 25],
  genlabor: [1, 5, 7, 9, 10, 15, 18],
  heilnest: [1, 3, 6, 8, 9, 10, 15, 18],
  werft: [1, 3, 6, 8, 9, 10, 15, 18],
  hangar: [1, 3, 4, 5, 6, 9, 10, 15, 18],
  sonar: [1, 4, 6, 8, 9, 12, 18],
  replikator: [1, 4, 6, 8, 9, 12, 16, 18],
  traktor: [1, 4, 6, 8, 9, 12, 18],
  warpkern: [1, 5, 8, 9, 10, 15, 18],
  subraum: [1, 4, 6, 8, 9, 12, 14, 18],
  deflektor: [1, 4, 6, 8, 9, 12, 18],
  holokammer: [1, 4, 6, 8, 9, 12, 18],
  tresor: [1, 3, 5, 6, 9, 10, 15, 18],
}
/** Bild passend zur Stufe (nicht gebaut: das Bild von Stufe 1). */
export function buildingImage(b: BuildingKey, level: number) {
  const st = BUILDING_STAGES[b] ?? [1]
  const lv = Math.max(1, level)
  const s = [...st].reverse().find((x) => x <= lv) ?? 1
  return `/img/b/${b}-${s}.webp`
}
