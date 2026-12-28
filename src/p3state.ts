import { ref } from 'vue'
/** Letzter Besuch vor dieser Anmeldung (aus claimSession). undefined = Anmeldung läuft noch, null = erster Besuch. */
export const p3Away = ref<number | null | undefined>(undefined)
