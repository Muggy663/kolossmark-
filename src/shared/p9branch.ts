// Forschungszweige im Genlabor (v0.105, Paket p9): „Händlerin“ (Handel und Förderung) oder „Kriegerin“ (Kampf und Tempo).
// Kleine, faire Boni. Ohne Wahl ändert sich nichts: alle Faktoren sind dann exakt 1, Kampf und Produktion bleiben bitgleich.
// Reine Helfer ohne Abhängigkeit von economy.ts (economy.ts importiert diese Datei).

export type SpecKey = 'haendlerin' | 'kriegerin'
export interface SpecState {
  key: SpecKey
  /** Wann der Zweig gewählt wurde. */
  at: number
}
export const SPEC_KEYS: SpecKey[] = ['haendlerin', 'kriegerin']
export const isSpecKey = (v: unknown): v is SpecKey => v === 'haendlerin' || v === 'kriegerin'

/** Ab dieser Genlabor-Stufe ist die Entscheidung möglich. */
export const SPEC_MIN_GENLABOR = 3
/** Erste Wahl ist kostenlos. Ein Wechsel kostet Chronit und sperrt für eine Wartezeit. */
export const SPEC_SWITCH_CHRONIT = 25
export const SPEC_SWITCH_WAIT_MS = 3 * 86_400_000

export interface SpecDef { name: string; icon: string; desc: string; perks: string[] }
export const SPECS: Record<SpecKey, SpecDef> = {
  haendlerin: {
    name: 'Händlerin', icon: '⚖', desc: 'Der Koloss lebt vom Austausch: mehr Förderung, bessere Kurse.',
    perks: ['+5 % Produktion', '+3 % beim Tausch mit Nomaden', '4 % statt 5 % Gebühr bei Handelsaufträgen'],
  },
  kriegerin: {
    name: 'Kriegerin', icon: '⚔', desc: 'Der Koloss ist auf Kampf gebaut: schärfere Waffen, schnellere Flotten.',
    perks: ['+5 % Angriff aller Schiffe und Türme', '+6 % Flottentempo'],
  },
}

export const specKeyOf = (s?: Pick<SpecState, 'key'> | null): SpecKey | null => (s && isSpecKey(s.key) ? s.key : null)
/** Produktionsfaktor (Händlerin). */
export const specProd = (s?: Pick<SpecState, 'key'> | null) => (specKeyOf(s) === 'haendlerin' ? 1.05 : 1)
/** Kurs-Faktor beim Tausch mit Nomaden (Händlerin). */
export const specTradeRate = (s?: Pick<SpecState, 'key'> | null) => (specKeyOf(s) === 'haendlerin' ? 1.03 : 1)
/** Gebühr auf Handelsaufträge zwischen Spielern. */
export const specOrderFee = (s: Pick<SpecState, 'key'> | null | undefined, base: number) => (specKeyOf(s) === 'haendlerin' ? Math.max(0, base - 0.01) : base)
/** Kampf-Multiplikator auf den Angriff (Kriegerin). Wird in Flottenwerte und Verteidigung eingerechnet. */
export const specAttack = (s?: Pick<SpecState, 'key'> | null) => (specKeyOf(s) === 'kriegerin' ? 1.05 : 1)
/** Tempo-Multiplikator der Flotten (Kriegerin). */
export const specSpeed = (s?: Pick<SpecState, 'key'> | null) => (specKeyOf(s) === 'kriegerin' ? 1.06 : 1)

export type SpecError = 'unknown' | 'lab' | 'same' | 'wait' | 'chronit'
export interface SpecChange { spec: SpecState; chronit: number }
/** Wie lange (ms) ein Wechsel noch gesperrt ist. */
export const specWaitMs = (s: SpecState | undefined, now: number) => (s ? Math.max(0, s.at + SPEC_SWITCH_WAIT_MS - now) : 0)
/** Kosten der nächsten Wahl in Chronit (0 bei der ersten Wahl). */
export const specCost = (s?: SpecState) => (s ? SPEC_SWITCH_CHRONIT : 0)
/**
 * Wählt oder wechselt den Zweig. Gibt die neue Wahl und den Chronit-Stand zurück oder einen Fehlercode.
 * Der Aufrufer schreibt das Ergebnis in den Spielstand (Server ist die Wahrheit).
 */
export function chooseSpec(cur: SpecState | undefined, chronit: number, genlabor: number, key: unknown, now: number): SpecChange | SpecError {
  if (!isSpecKey(key)) return 'unknown'
  if (genlabor < SPEC_MIN_GENLABOR) return 'lab'
  if (cur && cur.key === key) return 'same'
  if (cur && specWaitMs(cur, now) > 0) return 'wait'
  const price = specCost(cur)
  if (chronit < price) return 'chronit'
  return { spec: { key, at: now }, chronit: chronit - price }
}
export const SPEC_ERRORS: Record<SpecError, string> = {
  unknown: 'Diesen Zweig gibt es nicht.',
  lab: `Dafür brauchst du Genlabor Stufe ${SPEC_MIN_GENLABOR}.`,
  same: 'Diesen Zweig hast du schon gewählt.',
  wait: 'Du hast gerade erst gewechselt. Warte, bis die Sperre abläuft.',
  chronit: `Ein Wechsel kostet ${SPEC_SWITCH_CHRONIT} Chronit.`,
}
