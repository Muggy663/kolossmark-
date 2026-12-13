// Sternenruf: ein Wochenziel für alle Kommandanten zusammen – egal ob in einer Herde oder allein.
// Jede Woche ein anderes Thema. Das Ziel wächst mit der Zahl aktiver Spieler,
// damit es auch mit wenigen Spielern erreichbar bleibt.
export type RufKind = 'raids' | 'boss' | 'units' | 'builds' | 'loot'
export interface RufTheme { kind: RufKind; title: string; desc: string; unit: string; perPlayer: number }
export const RUF_THEMES: RufTheme[] = [
  { kind: 'raids', title: 'Jagdwoche', desc: 'Gewinnt gemeinsam Raubzüge gegen wilde Kolosse.', unit: 'Raubzüge', perPlayer: 25 },
  { kind: 'units', title: 'Brutwelle', desc: 'Züchtet gemeinsam Schiffe und Türme.', unit: 'Einheiten', perPlayer: 400 },
  { kind: 'loot', title: 'Beuteflut', desc: 'Bringt gemeinsam Beute nach Hause (in Tausend Rohstoffen).', unit: 'Tsd. Beute', perPlayer: 120 },
  { kind: 'builds', title: 'Baufieber', desc: 'Startet gemeinsam Ausbauten.', unit: 'Ausbauten', perPlayer: 30 },
  { kind: 'boss', title: 'Uraltenhatz', desc: 'Fügt den Uralten gemeinsam Schaden zu (in Tausend Punkten).', unit: 'Tsd. Schaden', perPlayer: 120 },
]
/** Stufen in Anteilen des Ziels: Bronze, Silber, Gold. */
export const RUF_TIERS = [0.34, 0.67, 1]
export const RUF_TIER_NAMES = ['Bronze', 'Silber', 'Gold']
export const RUF_CHRONIT = [10, 20, 40]
/** Mindestbeitrag, um belohnt zu werden (Anteil am Ziel, mindestens 1). */
export const RUF_MIN_SHARE = 0.02
/** Wer so wenig beiträgt, bekommt nichts. */
export const rufMin = (target: number) => Math.max(1, Math.ceil(target * RUF_MIN_SHARE))
const WEEK = 7 * 86_400_000
// Wochen beginnen montags 00:00 MEZ (Montag 1.1.2024 = Woche 0)
const EPOCH = Date.UTC(2024, 0, 1) - 3_600_000
export const weekIndex = (t: number) => Math.floor((t - EPOCH) / WEEK)
export const weekId = (t: number) => `w${weekIndex(t)}`
export const weekEndAt = (t: number) => EPOCH + (weekIndex(t) + 1) * WEEK
export const weekTheme = (t: number) => RUF_THEMES[((weekIndex(t) % RUF_THEMES.length) + RUF_THEMES.length) % RUF_THEMES.length]
export const themeOf = (kind: RufKind) => RUF_THEMES.find((x) => x.kind === kind) ?? RUF_THEMES[0]
/** Wochenziel bei `players` aktiven Spielern (mindestens für zwei gerechnet). */
export const rufTarget = (kind: RufKind, players: number) => themeOf(kind).perPlayer * Math.max(2, players)
export interface RufDoc {
  kind: RufKind
  total: number
  target?: number
  contrib?: Record<string, number>
  names?: Record<string, string>
}
/** Erreichte Stufe (−1 = noch keine). */
export function rufTier(total: number, target: number): number {
  let t = -1
  RUF_TIERS.forEach((f, i) => { if (total >= target * f) t = i })
  return t
}
/** Welche Stufen darf ein Spieler noch abholen? Gibt die Liste der Stufen-Indizes zurück. */
export function rufClaimable(doc: RufDoc | null | undefined, uid: string, claimedUpTo: number): number[] {
  if (!doc) return []
  const target = doc.target ?? rufTarget(doc.kind, 2)
  if ((doc.contrib?.[uid] ?? 0) < rufMin(target)) return []
  const tier = rufTier(doc.total ?? 0, target)
  const out: number[] = []
  for (let i = claimedUpTo + 1; i <= tier; i++) out.push(i)
  return out
}
