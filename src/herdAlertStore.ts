// Aktuelle Herden-Alarme der eigenen Herde. Wird in App.vue gepflegt und von HerdTab gelesen.
import { ref } from 'vue'
import type { HerdAlert } from './shared/herdAlerts'
export const herdAlerts = ref<HerdAlert[]>([])
