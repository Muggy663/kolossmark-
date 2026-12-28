// Minispiel „Splitterjagd“: kurze Runde für die Wartezeit. Belohnung skaliert mit der eigenen Produktion.
import type { Resources } from './economy'

export const MINIGAME_SECONDS = 30
export const MINIGAME_PLAYS = 5
export const MINIGAME_MAX_SCORE = 45
export const MINIGAME_COOLDOWN_MS = 30_000
/** Eine Runde dauert 30 s: Zwei Einlösungen müssen mindestens 28 s auseinanderliegen (vorher 20 s). */
export const MINIGAME_MIN_GAP_MS = MINIGAME_SECONDS * 1000 - 2000
/** Die Tagesbestenliste vertraut der Punktzahl des Browsers: Sie zählt höchstens das Doppelte der Belohnungsgrenze und nur ganze Zahlen. */
export const MINIGAME_BOARD_MAX = MINIGAME_MAX_SCORE * 2
export const boardScore = (score: number) => Math.max(0, Math.min(MINIGAME_BOARD_MAX, Math.floor(Number.isFinite(score) ? score : 0)))

export interface MinigameState { day: string; plays: number; lastAt: number }
export const playsLeft = (m: MinigameState | null | undefined, today: string) => MINIGAME_PLAYS - (m?.day === today ? m.plays : 0)

/** Jeder Punkt bringt etwa eine Minute der eigenen Produktion (mindestens 25 je Rohstoff). */
export function minigameReward(score: number, prodPerHour: Resources): { res: Resources; chronit: number } {
  const s = Math.max(0, Math.min(MINIGAME_MAX_SCORE, Math.floor(score)))
  const per = (k: keyof Resources, min: number) => Math.round(Math.max(min, prodPerHour[k] / 60) * s)
  return { res: { erz: per('erz', 25), kristall: per('kristall', 18), plasma: per('plasma', 6) }, chronit: s >= 30 ? 2 : s >= 18 ? 1 : 0 }
}

// ───────── 19 Minispiele, jeden Tag ein anderes (15 Klassiker, 4 neue aus Paket p10) ─────────
export type MinigameKey =
  | 'splitterjagd' | 'goldrausch' | 'quallenfang' | 'farbwechsel' | 'sturmlauf'
  | 'kettenreaktion' | 'riesenkristalle' | 'sternschnuppen' | 'schwarmsog' | 'zahlenfolge'
  | 'memory' | 'reaktion' | 'asteroiden' | 'herzschlag' | 'sternbild'
  | 'walgesang' | 'sternraetsel' | 'nebelfahrt' | 'bergung'
export interface MinigameDef { key: MinigameKey; name: string; icon: string; rules: string }
const CLASSIC: MinigameDef[] = [
  { key: 'splitterjagd', name: 'Splitterjagd', icon: '✴', rules: 'Tippe die leuchtenden Splitter an (+1), goldene zählen +3. Meide die Leerenquallen (−3). Ab 8 Treffern in Folge gibt es Combo-Punkte.' },
  { key: 'goldrausch', name: 'Goldrausch', icon: '🪙', rules: 'Nur goldene Splitter zählen (+2). Blaue Splitter kosten einen Punkt – hier zählt Genauigkeit.' },
  { key: 'quallenfang', name: 'Quallenfang', icon: '🪼', rules: 'Heute umgekehrt: Fang die Leerenquallen (+1, sie geben Plasma). Splitter sind heute Gift (−2).' },
  { key: 'farbwechsel', name: 'Farbwechsel', icon: '🎨', rules: 'Oben steht die Zielfarbe. Tippe nur Splitter dieser Farbe (+1), falsche kosten 2 Punkte. Die Farbe wechselt alle 6 Sekunden.' },
  { key: 'sturmlauf', name: 'Sturmlauf', icon: '⚡', rules: 'Ein Leerensturm treibt alles doppelt so schnell. Jeder Splitter +1, keine Strafen – nur Tempo zählt.' },
  { key: 'kettenreaktion', name: 'Kettenreaktion', icon: '💥', rules: 'Ein Treffer lässt den Splitter platzen und reißt Nachbarn mit. Jeder mitgerissene Splitter +1. Warte auf dichte Gruppen!' },
  { key: 'riesenkristalle', name: 'Riesenkristalle', icon: '💎', rules: 'Große, langsame Kristalle brauchen 3 Treffer. Jeder geknackte Kristall +3.' },
  { key: 'sternschnuppen', name: 'Sternschnuppen', icon: '🌠', rules: 'Blitzschnelle Sternschnuppen ziehen über den Himmel. Jede erwischte +2.' },
  { key: 'schwarmsog', name: 'Schwarzes Loch', icon: '🕳', rules: 'Splitter treiben in ein schwarzes Loch. Rette sie vorher (+1). Jeder verschluckte Splitter beendet deine Combo.' },
  { key: 'zahlenfolge', name: 'Sternenfolge', icon: '🔢', rules: 'Tippe die nummerierten Sterne der Reihe nach an: je richtig +1, ganze Folge +3 Bonus. Falsch kostet 1 Punkt.' },
  { key: 'memory', name: 'Gen-Memory', icon: '🧬', rules: 'Decke zwei Karten auf. Gleiche Gene bilden ein Paar (+3). Sind alle gefunden, wird neu gemischt.' },
  { key: 'reaktion', name: 'Reflex', icon: '🎯', rules: 'Warte, bis der Kern aufleuchtet – dann so schnell wie möglich tippen. Unter 0,3 s gibt 5 Punkte. Zu früh getippt: −2.' },
  { key: 'asteroiden', name: 'Asteroidenfeld', icon: '☄', rules: 'Steuere deinen Jäger mit Finger oder Maus. Sammle Splitter (+1) und weiche den Asteroiden aus (−3).' },
  { key: 'herzschlag', name: 'Herzschlag', icon: '💓', rules: 'Ringe ziehen sich zum Kolossherz zusammen. Tippe genau, wenn sie es berühren: perfekt +2, gut +1.' },
  { key: 'sternbild', name: 'Sternbild', icon: '✨', rules: 'Merke dir die Reihenfolge, in der die Sterne aufleuchten, und tippe sie nach. Jede richtige Folge bringt so viele Punkte, wie sie lang ist.' },
]
const NEW_GAMES: MinigameDef[] = [
  { key: 'walgesang', name: 'Walgesang', icon: '🐋', rules: 'Ein Lied des Kolossgesangs läuft: Tippe die Noten, wenn sie die Linie erreichen (Bahnen links, Mitte, rechts; Tasten A S D oder Pfeile). Perfekt +2, gut +1, Serien geben Bonus.' },
  { key: 'sternraetsel', name: 'Sternbild-Rätsel', icon: '🌌', rules: 'Verbinde die Sterne so, dass jeder Stern genau so viele Linien hat wie seine Zahl. Linien dürfen sich nicht kreuzen, am Ende hängt alles zusammen. Drei Rätsel, für alle heute gleich. Nach Fehlern gibt es einen Hinweis.' },
  { key: 'nebelfahrt', name: 'Nebelfahrt', icon: '🌫', rules: 'Steuere den Wal durch den Nebel. Weiche Trümmern aus (drei Leben), sammle Glühfische (+2). Im Nebelfeld siehst du nur nah. Überleben bringt Punkte.' },
  { key: 'bergung', name: 'Bergung', icon: '⚙', rules: 'Tippe Gruppen von mindestens drei gleichen Trümmerteilen: Sie verschmelzen zur nächsten Stufe (Schrott, Platte, Zahnrad, Bauteil). Ein Bauteil tippst du zum Einbauen. Nur 20 Züge: Plane voraus.' },
]
/** Die neuen Spiele sind über den Zyklus verteilt, damit nie zwei neue direkt aufeinander folgen. */
export const MINIGAMES: MinigameDef[] = (() => {
  const out: MinigameDef[] = []
  let c = 0, n = 0
  for (let i = 0; i < CLASSIC.length + NEW_GAMES.length; i++) {
    if (i % 5 === 3 && n < NEW_GAMES.length) out.push(NEW_GAMES[n++])
    else out.push(CLASSIC[c++])
  }
  return out
})()/** Minispiel des Tages – an aufeinanderfolgenden Tagen immer ein anderes. */
export function gameOfDay(day: string): MinigameDef {
  const n = Math.floor(Date.parse(day + 'T12:00:00Z') / 86_400_000)
  return MINIGAMES[((n % MINIGAMES.length) + MINIGAMES.length) % MINIGAMES.length]
}