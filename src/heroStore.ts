// Kommandanten des Spielers und wer gerade mit einer Flotte unterwegs ist (aus App.vue befüllt).
import { ref } from 'vue'
import type { HeroKey, Heroes } from './shared/heroes'

export const myHeroes = ref<Heroes>({})
export const busyHeroes = ref<HeroKey[]>([])

// Ausrüstungslager, Material und letzter Wechsel (vom Heldenfenster live aus dem Spielerdokument gelesen)
import type { GearState } from './shared/gear'
export const gearState = ref<GearState>({})
export const heroSwapAt = ref(0)