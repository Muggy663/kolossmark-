// Kolonien: gezähmte wilde Kolosse. Sie ziehen weiter ihre eigene Bahn und liefern Rohstoffe in dein Lager.
export interface Colony {
  /** ID des ehemals wilden Kolosses. */
  id: string
  name: string
  level: number
  /** Größenstufe des Kolosses (größere liefern mehr). */
  tier: number
  tamedAt: number
  /** Kolonie-Gebäude (Stufe je Modul). */
  modules?: Partial<Record<ColonyModuleKey, number>>
}
export type ColonyModuleKey = 'erzader' | 'kristallgarten' | 'plasmaquelle' | 'brutstation' | 'speicherkammer' | 'handelsposten' | 'sonarboje'
/** Die ersten drei Gebäude steigern die Förderung der eigenen Kolonie (res), die übrigen wirken auf das ganze Reich. */
export const COLONY_MODULES: Record<ColonyModuleKey, { name: string; icon: string; res?: 'erz' | 'kristall' | 'plasma'; desc: string }> = {
  erzader: { name: 'Erzader-Bohrer', icon: '⛏', res: 'erz', desc: '+25 % Erz dieser Kolonie je Stufe' },
  kristallgarten: { name: 'Kristallgarten', icon: '💎', res: 'kristall', desc: '+25 % Kristall dieser Kolonie je Stufe' },
  plasmaquelle: { name: 'Plasmaquelle', icon: '🔥', res: 'plasma', desc: '+25 % Plasma dieser Kolonie je Stufe' },
  brutstation: { name: 'Brutstation', icon: '🥚', desc: "−2 % Zuchtzeit je Stufe (alle Kolonien zusammen, höchstens −15 %)" },
  speicherkammer: { name: 'Speicherkammer', icon: '📦', desc: "+1.000 Lagerplatz je Stufe (alle Kolonien zusammen)" },
  handelsposten: { name: 'Handelsposten', icon: '🤝', desc: "+1 % beim Nomadentausch je Stufe (alle Kolonien zusammen, höchstens +10 %)" },
  sonarboje: { name: 'Sonarboje', icon: '📡', desc: "+4 % Sonar-Reichweite je Stufe (alle Kolonien zusammen, höchstens +40 %, nur mit Sonar)" },
}
export const COLONY_MODULE_KEYS = Object.keys(COLONY_MODULES) as ColonyModuleKey[]
export const COLONY_MODULE_MAX = 5
/** Summe aller Modulstufen einer Kolonie – höchstens so hoch wie die Kolonie-Stufe. */
export const colonyModuleSum = (c: Pick<Colony, 'modules'>) => COLONY_MODULE_KEYS.reduce((s, k) => s + (c.modules?.[k] ?? 0), 0)
export function colonyModuleCost(next: number): ColonyRes {
  const f = Math.pow(1.8, next - 1)
  return { erz: Math.round(3000 * f), kristall: Math.round(2200 * f), plasma: Math.round(900 * f) }
}
/** Warum das Modul nicht ausgebaut werden kann (oder null). */
export function colonyModuleBlock(c: Pick<Colony, 'level' | 'modules'>, k: ColonyModuleKey): string | null {
  if ((c.modules?.[k] ?? 0) >= COLONY_MODULE_MAX) return 'Höchststufe erreicht'
  if (colonyModuleSum(c) >= c.level) return `Alle Bauplätze belegt (Modulstufen gesamt höchstens Kolonie-Stufe ${c.level})`
  return null
}
export interface ColonyRes { erz: number; kristall: number; plasma: number }

/** Siege über denselben wilden Koloss, bevor er sich zähmen lässt. */
export const TAME_WINS = 3
export const COLONY_MAX_LEVEL = 12
/** Ab dieser Kolonie-Stufe öffnet sich eine Brutbucht: Flotten können von der Kolonie aus starten. */
export const COLONY_LAUNCH_LEVEL = 3
/** Kolonien, von denen Flotten starten dürfen. */
export const launchColonies = (list: Colony[] | null | undefined) => (list ?? []).filter((c) => c.level >= COLONY_LAUNCH_LEVEL)
export const TAME_COST = { res: { erz: 8000, kristall: 6000, plasma: 3000 }, splitter: 8, perlen: 3 }

/** Wie viele Kolonien das Kolossherz erlaubt. */
/** Kolossherz-Stufe für die erste Kolonie. */
export const COLONY_FIRST_HERZ = 8
export function colonySlots(herz: number) {
  return herz >= 18 ? 4 : herz >= 14 ? 3 : herz >= 11 ? 2 : herz >= COLONY_FIRST_HERZ ? 1 : 0
}
/** Kolossherz-Stufen, ab denen sich ein Kolonieplatz öffnet (Platz 1, 2, 3, 4). */
export const COLONY_SLOT_HERZ = [COLONY_FIRST_HERZ, 11, 14, 18]
/** Kolossherz-Stufe für den n-ten Kolonieplatz (1-basiert) oder null, wenn es ihn nicht gibt. */
export const herzForColonySlot = (n: number): number | null => COLONY_SLOT_HERZ[n - 1] ?? null
/** Ab welcher Kolossherz-Stufe sich der nächste Kolonieplatz öffnet (null: alle Plätze offen). */
export const nextColonySlotHerz = (herz: number): number | null => COLONY_SLOT_HERZ.find((h) => h > herz) ?? null
export const wildTier = (size: number) => Math.max(0, Math.floor((size - 10) / 2.5))
/**
 * Stufe eines wilden Kolosses (1–10): je größer, desto stärker die Verteidigung und desto reicher die Beute.
 * Seraph-7 (Größe 10–20) deckt 1–10 ab, Vorrh-12 (Größe 20–27) hat die Stufen 10–20. Die Leiter reicht bewusst weit über den aktuellen Spielstand hinaus.
 */
export function wildLevel(c: { id: string; size: number }): number {
  if (c.id.startsWith('v-')) return Math.max(10, Math.min(20, 10 + Math.round((c.size - 20) * 1.5)))   // Vorrh-Wale sind 20–26,7 groß
  return Math.max(1, Math.min(10, Math.round(1 + (c.size - 10) * 0.9)))
}

/** Produktion einer Kolonie pro Stunde. */
export function colonyOutput(c: Pick<Colony, 'level' | 'tier'> & Partial<Pick<Colony, 'modules'>>): ColonyRes {
  const f = c.level * Math.pow(1.12, c.level) * (1 + c.tier * 0.25)
  const m = (k: ColonyModuleKey) => 1 + 0.25 * (c.modules?.[k] ?? 0)
  return { erz: Math.round(260 * f * m('erzader')), kristall: Math.round(170 * f * m('kristallgarten')), plasma: Math.round(70 * f * m('plasmaquelle')) }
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
/** Summe einer Gebäudestufe über alle Kolonien. */
export const colonyModuleLevels = (list: Colony[] | null | undefined, k: ColonyModuleKey) => (list ?? []).reduce((s, c) => s + (c.modules?.[k] ?? 0), 0)
export const COLONY_BREED_PER = 0.02
export const COLONY_BREED_MAX = 0.15
export const COLONY_STORAGE_PER = 1000
export const COLONY_TRADE_PER = 0.01
export const COLONY_TRADE_MAX = 0.1
export const COLONY_SONAR_PER = 0.04
export const COLONY_SONAR_MAX = 0.4
/** Faktor auf die Zuchtzeit (1 ohne Brutstation). */
export const colonyBreedMult = (list: Colony[] | null | undefined) => 1 - Math.min(COLONY_BREED_MAX, COLONY_BREED_PER * colonyModuleLevels(list, 'brutstation'))
/** Zusätzlicher Lagerplatz je Rohstoff (0 ohne Speicherkammer). */
export const colonyStorageBonus = (list: Colony[] | null | undefined) => COLONY_STORAGE_PER * colonyModuleLevels(list, 'speicherkammer')
/** Faktor auf den Nomadentausch (1 ohne Handelsposten). */
export const colonyTradeMult = (list: Colony[] | null | undefined) => 1 + Math.min(COLONY_TRADE_MAX, COLONY_TRADE_PER * colonyModuleLevels(list, 'handelsposten'))
/** Faktor auf die Sonar-Reichweite (1 ohne Sonarboje). */
export const colonySonarMult = (list: Colony[] | null | undefined) => 1 + Math.min(COLONY_SONAR_MAX, COLONY_SONAR_PER * colonyModuleLevels(list, 'sonarboje'))
/** Kolonie-Name: 2–24 Zeichen, keine Steuerzeichen, keine Links. Gibt den bereinigten Namen oder null zurück. */
export function cleanColonyName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const s = raw.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim()
  if (s.length < 2 || s.length > 24) return null
  if (/https?:|www\.|\.(de|com|net|org)\b/i.test(s)) return null
  return s
}