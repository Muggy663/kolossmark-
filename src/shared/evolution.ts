// Koloss-Evolution: Der Koloss verändert sichtbar seine Gestalt – je nachdem, wohin er sich entwickelt.
// Wiedergeburt: Wer ganz oben ist, kann freiwillig neu schlüpfen und behält einen dauerhaften Bonus.
import { BRANCHES, type BranchKey, type Genes } from './genome'

export interface FormDef { key: BranchKey | 'jung'; name: string; desc: string }
export const FORMS: Record<BranchKey | 'jung', FormDef> = {
  jung: { key: 'jung', name: 'Jungtier', desc: 'Noch ohne eigene Gestalt.' },
  bergbau: { key: 'bergbau', name: 'Felsrücken', desc: 'Steinplatten und Erzadern wachsen aus dem Rücken.' },
  wirtschaft: { key: 'wirtschaft', name: 'Brutwal', desc: 'Ein mächtiger, leuchtender Bauch voller Kammern.' },
  kampf: { key: 'kampf', name: 'Dornenkoloss', desc: 'Stacheln und Hörner säumen den Leib.' },
  navigation: { key: 'navigation', name: 'Segelwal', desc: 'Lange Flossen wie Sonnensegel.' },
  technik: { key: 'technik', name: 'Sternenfahrer', desc: 'Leuchtende Bahnen wie Schaltkreise ziehen über die Haut.' },
  verteidigung: { key: 'verteidigung', name: 'Panzerkoloss', desc: 'Ein schimmernder Schild umgibt den Koloss.' },
}
/** Ab so vielen Genstufen in einem Zweig zeigt sich die Gestalt (Stufe I–IV). */
export const FORM_STEPS = [5, 15, 30, 50]
/** Gestalt nach dem Zweig mit den meisten Genstufen. */
export function evolutionOf(genes: Partial<Genes>): { form: BranchKey | 'jung'; stage: number } {
  let best: BranchKey | null = null, bestN = 0
  for (const b of BRANCHES) {
    const n = b.genes.reduce((a, g) => a + (genes[g] ?? 0), 0)
    if (n > bestN) { bestN = n; best = b.key }
  }
  let stage = 0
  FORM_STEPS.forEach((s, i) => { if (bestN >= s) stage = i + 1 })
  return stage && best ? { form: best, stage } : { form: 'jung', stage: 0 }
}
export const formLabel = (form: string | undefined, stage: number | undefined) =>
  !form || form === 'jung' || !stage ? 'Jungtier' : `${FORMS[form as BranchKey]?.name ?? form} ${['', 'I', 'II', 'III', 'IV'][stage] ?? ''}`.trim()

// ── Wiedergeburt
export const REBIRTH_HERZ = 15
/** Dauerhafter Produktionsbonus je Wiedergeburt (höchstens +50 %). */
export const rebirthMult = (n = 0) => 1 + Math.min(0.5, 0.1 * (n || 0))
export const REBIRTH_CHRONIT = 100
