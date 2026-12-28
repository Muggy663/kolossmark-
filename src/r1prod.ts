// Förderung pro Stunde, wie sie das Basisfenster berechnet (mit Ort, Genen, Kolonien). Das Basisfenster schreibt sie her,
// die Rohstoffleiste oben liest sie. Ohne Basisfenster (null) schätzt die Leiste selbst.
import { ref } from 'vue'
export const sharedProd = ref<{ erz: number; kristall: number; plasma: number } | null>(null)
