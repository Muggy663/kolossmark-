// Kolossherz und Tiefenmarken: Ab einer Stufe braucht der Ausbau des Kolossherzens zusätzlich Tiefenmarken aus dem Riss.
// So ist der Riss kein Nebenspiel, sondern der Weg zu mehr Herzen. Die Kosten wachsen schneller als die Vorräte (exponentiell).
/** Schalter: Tauchgänge sind für alle Spieler sichtbar (und die Marken-Sperre gilt für alle). Solange sie im Test sind: false. */
export const DIVE_PUBLIC = false
/** Ab dieser Zielstufe kostet das Kolossherz Tiefenmarken. */
export const HERZ_MARKEN_FROM = 8
/** Tiefenmarken für den Ausbau des Kolossherzens auf `level`. Beispiele: Stufe 8: 76, 9: 145, 10: 230, 12: 440, 15: 840, 20: 1.700, 30: 4.000. */
export const herzMarken = (level: number) => level < HERZ_MARKEN_FROM ? 0 : Math.round(25 * Math.pow(level - 6, 1.6))
/** Gilt die Sperre für diesen Spieler? Öffentlich für alle, vorher nur für Testkonten. */
export const herzGateOn = (tester?: boolean | null) => DIVE_PUBLIC || tester === true
