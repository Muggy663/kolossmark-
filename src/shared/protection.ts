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
