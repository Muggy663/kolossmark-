// Mentoren: Erfahrene Kommandanten begleiten Neulinge. Wächst der Schützling, profitieren beide.
export const MENTOR_WINDOW_MS = 7 * 86_400_000   // so lange nach dem Start darf man einen Mentor wählen
export const MENTOR_MIN_HERZ = 5                 // Mentor braucht dieses Kolossherz
export const MENTOR_MAX = 10                     // höchstens so viele Schützlinge
/** Meilensteine des Schützlings (Kolossherz) und die Belohnung für den Mentor. */
// Erst ab Kolossherz 5 – das dauert echte Spieltage, damit sich Zweitkonten nicht lohnen
export const MENTOR_STEPS = [
  { herz: 5, chronit: 25, res: 30000 },
  { herz: 8, chronit: 50, res: 80000 },
]
/** Startgeschenk für den Schützling beim Wählen eines Mentors. */
export const MENTEE_GIFT = { chronit: 20, erz: 3000, kristall: 2000, plasma: 800 }
export interface MenteeInfo { name: string; paid: number }   // paid = Anzahl ausgezahlter Meilensteine
/** Welche Meilensteine sind bei Herz `herz` neu fällig (Indizes)? */
export function mentorDue(herz: number, paid: number): number[] {
  const out: number[] = []
  MENTOR_STEPS.forEach((s, i) => { if (i >= paid && herz >= s.herz) out.push(i) })
  return out
}
