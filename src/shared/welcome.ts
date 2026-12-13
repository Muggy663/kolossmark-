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
