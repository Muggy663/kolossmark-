// Schutzmechanismen: Schildkuppel (auf Zeit, kostet Chronit) und Tarnnebel (Urlaubsmodus).
import { HOUR, type Colossus } from './world'

export interface ShieldOption { hours: number; chronit: number; herz: number }
export const SHIELDS: ShieldOption[] = [
  { hours: 8, chronit: 15, herz: 1 },
  { hours: 24, chronit: 35, herz: 3 },
  { hours: 72, chronit: 80, herz: 5 },
]
/** Nach Ablauf eines Schilds dauert es so lange, bis ein neuer gekauft werden kann. */
export const SHIELD_COOLDOWN = 12 * HOUR

/** Tarnnebel: mindestens 48 h, Produktion nur 25 %, keine Flotten. */
export const CLOAK_MIN = 48 * HOUR
export const CLOAK_PRODUCTION = 0.25

export const isShielded = (c: Pick<Colossus, 'shieldUntil'>, t: number) => (c.shieldUntil ?? 0) > t
/** Neulingsschutz (3 Tage nach dem Start, endet früher, sobald der Spieler selbst einen Spieler angreift). */
export const isNewbie = (c: Pick<Colossus, 'protectedUntil'>, t: number) => (c.protectedUntil ?? 0) > t
/** Unsichtbar: im Tarnnebel oder gerade in einem Tauchgang. */
export const isCloaked = (c: Pick<Colossus, 'cloakedSince'> & { divingUntil?: number | null }, now = Date.now()) => (c.cloakedSince != null && c.cloakedSince > 0) || (c.divingUntil != null && c.divingUntil > now)
export const cloakEndsEarliest = (since: number) => since + CLOAK_MIN

/**
 * Stärkeschutz: Spieler können nur Ziele angreifen, die mindestens 1/5 ihrer Ranglistenpunkte haben.
 * Ausnahmen: Das Ziel hat dich in den letzten 48 h angegriffen (Vergeltung) oder war 7 Tage nicht mehr da.
 */
export const STRENGTH_RATIO = 0.2
export const REVENGE_WINDOW = 48 * HOUR
export const INACTIVE_AFTER = 7 * 24 * HOUR
/** Unter dieser Punktzahl (beide Seiten noch klein) greift der Schutz nicht, damit Einsteiger sich messen können. */
export const STRENGTH_MIN_SCORE = 20
export interface StrengthCheck { myScore: number; targetScore: number; now: number; revengeAt?: number; targetLastSeen?: number }
export const isWeakTarget = (myScore: number, targetScore: number) => myScore >= STRENGTH_MIN_SCORE && targetScore < myScore * STRENGTH_RATIO
/** Liefert den Grund als deutschen Text, wenn der Angriff gesperrt ist, sonst null. */
export function strengthBlock(c: StrengthCheck): string | null {
  if (!isWeakTarget(c.myScore, c.targetScore)) return null
  if ((c.revengeAt ?? 0) > c.now - REVENGE_WINDOW) return null
  if (c.targetLastSeen != null && c.targetLastSeen > 0 && c.now - c.targetLastSeen >= INACTIVE_AFTER) return null
  return `Stärkeschutz: Dieser Kommandant hat weniger als ein Fünftel deiner Punkte (${c.targetScore} gegen ${c.myScore}). Angreifen kannst du ihn nur, wenn er dich in den letzten 48 h angegriffen hat oder seit 7 Tagen nicht mehr da war.`
}
/** Vergeltungs-Merker auf dem Opfer kürzen: nur Einträge der letzten 48 h behalten. */
export function pruneFoes(foes: Record<string, number> | undefined, now: number): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, t] of Object.entries(foes ?? {})) if (t > now - REVENGE_WINDOW) out[k] = t
  return out
}
