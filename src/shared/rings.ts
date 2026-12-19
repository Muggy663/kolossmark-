// Wal-Ringe (ohne Abhängigkeiten, damit Kampf- und Missionscode sie ohne Kreisimporte nutzen kann).
/** Stufen je Ring: gleich der höchsten Wal-Stufe (siehe Test in wild.test.ts). */
export const RING_SIZE = 20
/** Stufe, die ein Wal mit Grundstufe `base` im Ring `ring` zeigt. */
export const wildEff = (base: number, ring: number) => base + RING_SIZE * Math.max(0, ring)
/** Je Stufe über dem Grundring wächst die Kampfkraft der Wale um diesen Faktor (nach Stufe 20: 1,5 hoch Stufe − 20). */
export const RING_Q = 1.5
/** Multiplikator für Hülle und Angriff der Wal-Verteidigung (beide je Wurzel, zusammen ergibt das RING_Q je Stufe). Bis Stufe 20: 1. */
export const wildRingMult = (eff: number) => (eff > RING_SIZE ? Math.pow(RING_Q, (eff - RING_SIZE) / 2) : 1)
/** Wie viele Ringe sind abgeschlossen? (Höchststand 20 → 1, 40 → 2 …) Alle Wale zeigen dann die Stufe + Ring · 20. */
export const wildRingOf = (max: number) => Math.floor(Math.max(0, max) / RING_SIZE)
