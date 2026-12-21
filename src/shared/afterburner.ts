// Plasma-Nachbrenner: Eine Flotte verbrennt beim Start Plasma und fliegt hin und zurück schneller.
// Gedacht als sinnvolle Ausgabe für Plasma, das sich bei fortgeschrittenen Kolossen sonst stapelt.
import { armyValue } from './boss'
import type { Army } from './combat'

/** Tempo-Faktor mit Nachbrenner (gilt für Hin- und Rückflug). */
export const AFTERBURNER_MULT = 1.3
/** Plasma-Kosten: Anteil am Rohstoffwert der Flotte, mindestens AFTERBURNER_MIN. */
export const AFTERBURNER_SHARE = 0.02
export const AFTERBURNER_MIN = 100
export const afterburnerCost = (ships: Army) => Math.max(AFTERBURNER_MIN, Math.round(armyValue(ships) * AFTERBURNER_SHARE))
/** Expeditionen haben eine feste Dauer, dort bringt der Nachbrenner nichts. */
export const afterburnerAllowed = (mission: string) => mission !== 'expedition'
