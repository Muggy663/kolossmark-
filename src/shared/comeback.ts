// Sanfte Erinnerung nach einem Tag Pause: genau eine Push-Nachricht je Abwesenheit, nur für Spieler, die Benachrichtigungen erlaubt haben.
import { HOUR } from './world'
export const COMEBACK_FROM = 24 * HOUR
export const COMEBACK_UNTIL = 48 * HOUR
export interface ComebackInfo { sessionAt?: number; remindedAt?: number; tokens?: number; dormant?: string | null; cloaked?: boolean }
/** Soll jetzt eine Erinnerung raus? Nur im Fenster zwischen 24 und 48 Stunden nach dem letzten Besuch und nur einmal je Abwesenheit. */
export function shouldRemind(p: ComebackInfo, now: number): boolean {
  const seen = p.sessionAt ?? 0
  if (!seen || !(p.tokens && p.tokens > 0) || p.dormant || p.cloaked) return false
  const idle = now - seen
  if (idle < COMEBACK_FROM || idle >= COMEBACK_UNTIL) return false
  return (p.remindedAt ?? 0) < seen
}
const TEXTS = [
  'Deine Wale haben Neuigkeiten: Lager füllen sich, Bauten warten auf neue Befehle.',
  'Ein ruhiger Moment? Dein Koloss wartet im All auf dich.',
  'Kleiner Besuch gefällig? Ein Auftrag ist schnell erledigt und bringt Chronit.',
]
export const comebackText = (seed: string) => TEXTS[[...seed].reduce((a, c) => a + c.charCodeAt(0), 0) % TEXTS.length]
