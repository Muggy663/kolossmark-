// Minispiel „Splitterjagd“: kurze Runde für die Wartezeit. Belohnung skaliert mit der eigenen Produktion.
import type { Resources } from './economy'

export const MINIGAME_SECONDS = 30
export const MINIGAME_PLAYS = 5
export const MINIGAME_MAX_SCORE = 45
export const MINIGAME_COOLDOWN_MS = 30_000

export interface MinigameState { day: string; plays: number; lastAt: number }
export const playsLeft = (m: MinigameState | null | undefined, today: string) => MINIGAME_PLAYS - (m?.day === today ? m.plays : 0)

/** Jeder Punkt bringt etwa eine Minute der eigenen Produktion (mindestens 25 je Rohstoff). */
export function minigameReward(score: number, prodPerHour: Resources): { res: Resources; chronit: number } {
  const s = Math.max(0, Math.min(MINIGAME_MAX_SCORE, Math.floor(score)))
  const per = (k: keyof Resources, min: number) => Math.round(Math.max(min, prodPerHour[k] / 60) * s)
  return { res: { erz: per('erz', 25), kristall: per('kristall', 18), plasma: per('plasma', 6) }, chronit: s >= 30 ? 2 : s >= 18 ? 1 : 0 }
}
