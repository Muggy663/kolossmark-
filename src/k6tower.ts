// v0.106 k6: Bild je Turmwächter. Wächter stehen auf jeder 5. Etage; zehn Bilder wiederholen sich alle 50 Etagen.
export const GUARDIAN_IMAGES = 10
/** Nummer 1…10 des Wächterbilds der Etage (Etage 5 → 1, 50 → 10, 55 → 1 …). Für Nicht-Wächter-Etagen: nächster Wächter darüber. */
export const guardianNo = (floor: number): number => {
  const g = Math.max(1, Math.ceil(Math.max(1, Math.floor(floor)) / 5))
  return ((g - 1) % GUARDIAN_IMAGES) + 1
}
/** Pfad des Wächterbilds (public/img/enemies/turmwaechter-<n>.webp, 512×512). */
export const guardianImage = (floor: number): string => `/img/enemies/turmwaechter-${guardianNo(floor)}.webp`
