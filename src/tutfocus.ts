// Zeigepfeil der Einweisung: Welches Gebäude oder welche Einheit gerade gesucht ist.
// MissionTracker setzt den Wert, Bauliste und Werft heben die passende Karte hervor.
import { ref } from 'vue'

export const tutFocus = ref<string | null>(null)
