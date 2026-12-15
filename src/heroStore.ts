// Kommandanten des Spielers und wer gerade mit einer Flotte unterwegs ist (aus App.vue befüllt).
import { ref } from 'vue'
import type { HeroKey, Heroes } from './shared/heroes'

export const myHeroes = ref<Heroes>({})
export const busyHeroes = ref<HeroKey[]>([])
