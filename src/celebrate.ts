// Feier-Effekte für große Momente (Kolossherz steigt, erster Sieg, Mission abgeschlossen, Bau fertig).
// Ein Aufruf von celebrate() genügt, die Darstellung übernimmt CelebrateHost.vue.
import { ref } from 'vue'

export type CelebrateKind = 'level' | 'win' | 'mission' | 'build'
export interface Celebration { kind: CelebrateKind; id: number; title?: string; sub?: string }
export const celebration = ref<Celebration | null>(null)
let n = 0
let lastAt = 0
/** Feier auslösen. Mehrere Aufrufe in kurzer Zeit werden zusammengefasst, damit es nie nervt. */
export function celebrate(kind: CelebrateKind, title?: string, sub?: string) {
  const now = Date.now()
  if (kind !== 'level' && now - lastAt < 2500) return
  lastAt = now
  celebration.value = { kind, id: ++n, title, sub }
}
