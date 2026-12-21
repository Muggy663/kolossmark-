// Willkommen zurück: Wer länger weg war, bekommt einen Starthilfe-Gruß, damit die Pause nicht abschreckt.
export const WELCOME_MIN_DAYS = 3
export const WELCOME_MAX_DAYS = 10
export interface WelcomeGift { days: number; chronit: number; erz: number; kristall: number; plasma: number }
/** Geschenk nach `awayMs` Abwesenheit (null = zu kurz). Skaliert mit Kolossherz und Tagen (gedeckelt). */
export function welcomeGift(awayMs: number, herz: number): WelcomeGift | null {
  const days = Math.floor(awayMs / 86_400_000)
  if (days < WELCOME_MIN_DAYS) return null
  const d = Math.min(WELCOME_MAX_DAYS, days), h = Math.max(1, herz)
  return { days, chronit: Math.min(40, 4 * d), erz: 1200 * h * d, kristall: 800 * h * d, plasma: 300 * h * d }
}

// Rückenwind: Wer bis Kolossherz 4 festhängt und den Jungtier-Schub schon hinter sich hat, bekommt beim nächsten Besuch
// drei Tage +50 % Produktion, etwas Chronit und eine kleine Flotte, falls kaum Schiffe da sind. Höchstens alle 14 Tage.
export const CATCHUP_MAX_HERZ = 4
export const CATCHUP_DAYS = 3
export const CATCHUP_EVERY_DAYS = 14
export const CATCHUP_CHRONIT = 20
export const CATCHUP_SHIPS = { jaeger: 20, frachter: 4, lanze: 4 }
export interface CatchUp { days: number; chronit: number; ships: typeof CATCHUP_SHIPS | null }
export function catchUpFor(p: { herz: number; boostUntil?: number | null; catchUpAt?: number | null; shipCount: number }, now: number): CatchUp | null {
  if (p.herz > CATCHUP_MAX_HERZ) return null
  if ((p.boostUntil ?? 0) > now) return null
  if ((p.catchUpAt ?? 0) + CATCHUP_EVERY_DAYS * 86_400_000 > now) return null
  return { days: CATCHUP_DAYS, chronit: CATCHUP_CHRONIT, ships: p.shipCount < 20 ? CATCHUP_SHIPS : null }
}
