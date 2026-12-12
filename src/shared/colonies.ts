// Kolonien: gezähmte wilde Kolosse. Sie ziehen weiter ihre eigene Bahn und liefern Rohstoffe in dein Lager.
export interface Colony {
  /** ID des ehemals wilden Kolosses. */
  id: string
  name: string
  level: number
  /** Größenstufe des Kolosses (größere liefern mehr). */
  tier: number
  tamedAt: number
}
export interface ColonyRes { erz: number; kristall: number; plasma: number }

/** Siege über denselben wilden Koloss, bevor er sich zähmen lässt. */
export const TAME_WINS = 3
export const COLONY_MAX_LEVEL = 12
export const TAME_COST = { res: { erz: 8000, kristall: 6000, plasma: 3000 }, splitter: 8, perlen: 3 }

/** Wie viele Kolonien das Kolossherz erlaubt. */
export function colonySlots(herz: number) {
  return herz >= 12 ? 4 : herz >= 8 ? 3 : herz >= 5 ? 2 : herz >= 3 ? 1 : 0
}
export const wildTier = (size: number) => Math.max(0, Math.floor((size - 10) / 2.5))

/** Produktion einer Kolonie pro Stunde. */
export function colonyOutput(c: Pick<Colony, 'level' | 'tier'>): ColonyRes {
  const f = c.level * Math.pow(1.12, c.level) * (1 + c.tier * 0.25)
  return { erz: Math.round(260 * f), kristall: Math.round(170 * f), plasma: Math.round(70 * f) }
}
export function colonyTotal(list: Colony[] | null | undefined): ColonyRes {
  const s = { erz: 0, kristall: 0, plasma: 0 }
  for (const c of list ?? []) { const o = colonyOutput(c); s.erz += o.erz; s.kristall += o.kristall; s.plasma += o.plasma }
  return s
}
/** Kosten für die nächste Stufe (level = aktuelle Stufe). */
export function colonyUpgradeCost(level: number): ColonyRes {
  const f = Math.pow(1.75, level - 1)
  return { erz: Math.round(5000 * f), kristall: Math.round(3500 * f), plasma: Math.round(1500 * f) }
}
