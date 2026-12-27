// Kommandanten-Ausrüstung: sechs Plätze je Kommandant, sechs Seltenheiten (grau bis rot).
// Beute fällt in kleinen Mengen aus vielen Quellen. Verstärken und Schmieden kosten Material, das über Monate zusammenkommt.
// Reine Spiellogik: Client zeigt Vorschauen, der Server würfelt, bucht und prüft.
import type { HeroStat } from './heroes'

export type GearSlot = 'kompass' | 'harpune' | 'panzerweste' | 'funkgeraet' | 'siegel' | 'talisman'
export const GEAR_SLOTS: GearSlot[] = ['kompass', 'harpune', 'panzerweste', 'funkgeraet', 'siegel', 'talisman']
export const isGearSlot = (s: unknown): s is GearSlot => typeof s === 'string' && (GEAR_SLOTS as string[]).includes(s)

export interface GearItem { id: string; slot: GearSlot; tier: number; lv: number }
export type GearMat = 'schrott' | 'kern' | 'essenz' | 'prisma'
export const GEAR_MATS: GearMat[] = ['schrott', 'kern', 'essenz', 'prisma']
export type GearMats = Record<GearMat, number>
export const emptyMats = (): GearMats => ({ schrott: 0, kern: 0, essenz: 0, prisma: 0 })
export const MAT_LABEL: Record<GearMat, string> = { schrott: 'Wrackschrott', kern: 'Resonanzkern', essenz: 'Leviathan-Essenz', prisma: 'Sternenprisma' }
export const MAT_HINT: Record<GearMat, string> = {
  schrott: 'Häufig. Zum Verstärken.', kern: 'Selten. Zum Verstärken ab Grün.', essenz: 'Sehr selten. Zum Schmieden.', prisma: 'Extrem selten. Zum Schmieden ab Blau.',
}
/** Spielerdokument: gear. Angelegte Stücke liegen unter heroes.<key>.gear. */
export interface GearState { inv?: GearItem[]; mats?: Partial<GearMats>; day?: { d: string | number; n: number }; seq?: number }
export type Worn = Partial<Record<GearSlot, GearItem>>

export interface SlotDef { key: GearSlot; name: string; blurb: string; stats: [HeroStat | 'main', number][] }
export const SLOT_DEF: Record<GearSlot, SlotDef> = {
  kompass: { key: 'kompass', name: 'Kompass', blurb: 'Tempo und etwas Laderaum', stats: [['speed', 1], ['cargo', 0.4]] },
  harpune: { key: 'harpune', name: 'Harpune', blurb: 'Angriff und etwas Tempo', stats: [['attack', 1], ['speed', 0.4]] },
  panzerweste: { key: 'panzerweste', name: 'Panzerweste', blurb: 'Hülle und etwas Angriff', stats: [['hull', 1], ['attack', 0.4]] },
  funkgeraet: { key: 'funkgeraet', name: 'Funkgerät', blurb: 'Laderaum und etwas Hülle', stats: [['cargo', 1], ['hull', 0.4]] },
  siegel: { key: 'siegel', name: 'Siegel', blurb: 'Stärkt den Hauptwert des Kommandanten', stats: [['main', 1]] },
  talisman: { key: 'talisman', name: 'Talisman', blurb: 'Alle vier Werte ein wenig', stats: [['attack', 0.5], ['speed', 0.5], ['cargo', 0.5], ['hull', 0.5]] },
}

export const TIER_NAMES = ['Grau', 'Grün', 'Blau', 'Lila', 'Gold', 'Rot']
export const TIER_COLORS = ['#9aa3b8', '#5fe08a', '#5aa8ff', '#b47cff', '#ffcf5a', '#ff5a6e']
export const TIER_MAX = TIER_NAMES.length - 1
/** Höchste Verstärkungsstufe je Seltenheit. */
export const LV_CAP = [10, 20, 30, 40, 50, 60]
export const levelCap = (tier: number) => LV_CAP[Math.max(0, Math.min(TIER_MAX, tier))]
/** Grundwert in Prozentpunkten je Seltenheit; mit voller Verstärkung verdoppelt. */
const BASE_PCT = [0.6, 1.2, 2.1, 3.3, 4.8, 6.6]
export const gearPct = (it: { tier: number; lv: number }) => BASE_PCT[it.tier] * (1 + it.lv / levelCap(it.tier))
export const itemName = (it: { slot: GearSlot; tier: number }) => `${SLOT_DEF[it.slot].name} (${TIER_NAMES[it.tier]})`

/** Satzbonus auf alle Werte (Prozentpunkte): n Stücke mindestens der Seltenheit minTier. */
export const SET_BONUS: { n: number; minTier: number; pct: number }[] = [
  { n: 3, minTier: 2, pct: 2 }, { n: 6, minTier: 2, pct: 3 }, { n: 6, minTier: 3, pct: 4 }, { n: 6, minTier: 4, pct: 6 }, { n: 6, minTier: 5, pct: 8 },
]
export function setBonusPct(worn: Worn | undefined): number {
  const items = GEAR_SLOTS.map((s) => worn?.[s]).filter(Boolean) as GearItem[]
  let best = 0
  for (const b of SET_BONUS) if (items.filter((i) => i.tier >= b.minTier).length >= b.n) best = Math.max(best, b.pct)
  return best
}
/** Zuwachs eines Wertes durch Ausrüstung als Bruchteil (0,1 = +10 %). */
export function gearBonus(worn: Worn | undefined, mainStat: HeroStat, stat: HeroStat): number {
  if (!worn) return 0
  let p = 0
  for (const s of GEAR_SLOTS) {
    const it = worn[s]
    if (!it) continue
    for (const [st, share] of SLOT_DEF[s].stats) if ((st === 'main' ? mainStat : st) === stat) p += gearPct(it) * share
  }
  return (p + setBonusPct(worn)) / 100
}

// ---- Kosten -------------------------------------------------------------------------------------------------
export interface GearCost { schrott: number; kern: number; essenz: number; prisma: number }
const cost = (c: Partial<GearCost>): GearCost => ({ schrott: 0, kern: 0, essenz: 0, prisma: 0, ...c })
/** Kosten für die nächste Verstärkungsstufe; null auf der Höchststufe der Seltenheit (dann schmieden). */
export function enhanceCost(it: { tier: number; lv: number }): GearCost | null {
  if (it.lv >= levelCap(it.tier)) return null
  const s = Math.ceil((2 + it.lv * 0.6) * (1 + it.tier * 0.5))
  const k = it.tier >= 1 && it.lv % 3 === 2 ? 1 + (it.tier >= 4 ? 1 : 0) : 0
  return cost({ schrott: s, kern: k })
}
const FORGE_ESSENZ = [2, 3, 5, 8, 60]
const FORGE_PRISMA = [0, 0, 1, 1, 6]
const FORGE_SCHROTT = [20, 50, 100, 200, 400]
/** Kosten, um auf die nächste Seltenheit zu schmieden; null, wenn noch nicht auf Höchststufe oder schon Rot. */
export function forgeCost(it: { tier: number; lv: number }): GearCost | null {
  if (it.tier >= TIER_MAX || it.lv < levelCap(it.tier)) return null
  return cost({ schrott: FORGE_SCHROTT[it.tier], essenz: FORGE_ESSENZ[it.tier], prisma: FORGE_PRISMA[it.tier] })
}
export const canAfford = (m: Partial<GearMats> | undefined, c: GearCost | null) => !c || GEAR_MATS.every((k) => (m?.[k] ?? 0) >= c[k])
/** Beim Zerlegen zurück: ein Teil des Materials. */
export function salvageValue(it: { tier: number; lv: number }): GearCost {
  const spent = { schrott: 0, kern: 0 }
  for (let t = 0; t <= it.tier; t++) for (let l = 0; l < (t < it.tier ? levelCap(t) : it.lv); l++) { const c = enhanceCost({ tier: t, lv: l })!; spent.schrott += c.schrott; spent.kern += c.kern }
  return cost({ schrott: 4 + Math.floor(spent.schrott * 0.4), kern: Math.floor(spent.kern * 0.4), essenz: it.tier >= 2 ? it.tier - 1 : 0 })
}

// ---- Beute --------------------------------------------------------------------------------------------------
export type GearSource = 'raid' | 'ancient' | 'swarm' | 'tower' | 'dive' | 'daily' | 'weekly' | 'minigame'
export const SOURCE_LABEL: Record<GearSource, string> = {
  raid: 'Raubzüge auf wilde Wale', ancient: 'Uralte (Ahnenleiter)', swarm: 'Piratenschwärme', tower: 'Leerenturm', dive: 'Tauchgänge', daily: 'Tagesmissionen', weekly: 'Wochenmissionen', minigame: 'Splitterjagd',
}
interface DropDef { schrott: [number, number]; kern: number; essenz: number; prisma: number; piece: number; odds: [number, number, number] }
export const DROPS: Record<GearSource, DropDef> = {
  raid: { schrott: [8, 18], kern: 0.2, essenz: 0.08, prisma: 0, piece: 0.1, odds: [60, 32, 8] },
  ancient: { schrott: [16, 34], kern: 0.4, essenz: 0.25, prisma: 0.03, piece: 0.22, odds: [30, 50, 20] },
  swarm: { schrott: [8, 20], kern: 0.25, essenz: 0.1, prisma: 0, piece: 0.12, odds: [50, 38, 12] },
  tower: { schrott: [6, 14], kern: 0.3, essenz: 0.1, prisma: 0.01, piece: 0.1, odds: [40, 45, 15] },
  dive: { schrott: [20, 44], kern: 0.8, essenz: 0.5, prisma: 0.1, piece: 0.3, odds: [20, 50, 30] },
  daily: { schrott: [8, 16], kern: 0.25, essenz: 0.08, prisma: 0, piece: 0.08, odds: [60, 32, 8] },
  weekly: { schrott: [30, 60], kern: 1, essenz: 0.9, prisma: 0.25, piece: 0.5, odds: [20, 50, 30] },
  minigame: { schrott: [3, 8], kern: 0.08, essenz: 0.02, prisma: 0, piece: 0.04, odds: [70, 25, 5] },
}
/** Abschlag nach vielen Funden am selben Tag (Zähler n = bisherige Funde heute). Tauchgänge und Wochenmissionen zählen nicht mit. */
export const dayFactor = (n: number) => (n < 8 ? 1 : n < 14 ? 0.6 : n < 24 ? 0.3 : 0.1)
export const COUNTS_TO_DAY: Record<GearSource, boolean> = { raid: true, ancient: true, swarm: true, tower: true, dive: false, daily: true, weekly: false, minigame: true }
export const INV_MAX = 40
export interface GearDrop { mats: Partial<GearMats>; pieces: { slot: GearSlot; tier: number }[] }
/** Würfelt eine Beute. power 0 … 1 hebt Menge und Chancen leicht (höhere Stufe der Quelle), count = Anzahl gleichwertiger Funde auf einmal. */
export function rollDrop(source: GearSource, power: number, rng: () => number, dayN = 0, count = 1): GearDrop {
  const d = DROPS[source], f = dayFactor(dayN), up = 1 + Math.max(0, Math.min(1, power)) * 0.6
  const out: GearDrop = { mats: {}, pieces: [] }
  const add = (k: GearMat, n: number) => { if (n > 0) out.mats[k] = (out.mats[k] ?? 0) + n }
  for (let i = 0; i < Math.max(1, Math.min(5, count)); i++) {
    add('schrott', Math.max(1, Math.round((d.schrott[0] + rng() * (d.schrott[1] - d.schrott[0])) * f * up)))
    if (rng() < d.kern * f * up) add('kern', 1 + (d.kern >= 1 ? Math.floor(rng() * 2) : 0))
    if (rng() < d.essenz * f * up) add('essenz', 1)
    if (rng() < d.prisma * f * up) add('prisma', 1)
    if (rng() < d.piece * f * up) {
      const r = rng() * 100
      const tier = r < d.odds[0] ? 0 : r < d.odds[0] + d.odds[1] ? 1 : 2
      out.pieces.push({ slot: GEAR_SLOTS[Math.floor(rng() * GEAR_SLOTS.length) % GEAR_SLOTS.length], tier })
    }
  }
  return out
}
/** Zähler für den Tagesabschlag fortschreiben. */
export function bumpGearDay(g: GearState | undefined, day: string | number, by = 1): { d: string | number; n: number } {
  const n = g?.day && g.day.d === day ? g.day.n : 0
  return { d: day, n: n + by }
}
export const dayCount = (g: GearState | undefined, day: string | number) => (g?.day && g.day.d === day ? g.day.n : 0)
export function dropText(d: GearDrop): string {
  const p: string[] = []
  for (const k of GEAR_MATS) if (d.mats[k]) p.push(`${d.mats[k]} ${MAT_LABEL[k]}`)
  for (const i of d.pieces) p.push(itemName(i))
  return p.join(', ')
}

// ---- Tempo-Modell -------------------------------------------------------------------------------------------
/** Erwartete Funde je aktivem Tag: sechs Beuteereignisse in typischer Mischung. */
export const ACTIVE_DAY: GearSource[] = ['raid', 'ancient', 'swarm', 'tower', 'daily', 'minigame']
/** Spielt eine Ausrüstung für einen Kommandanten nach, bis alle sechs Plätze Gold (Stufe 4) bzw. Rot (5) auf Höchststufe sind. */
export function simulatePacing(rng: () => number, opt: { events?: GearSource[]; dive?: number; weekly?: number; maxDays?: number } = {}): { gold: number; red: number; first: number } {
  const events = opt.events ?? ACTIVE_DAY, maxDays = opt.maxDays ?? 900
  const worn: Partial<Record<GearSlot, { tier: number; lv: number }>> = {}
  const mats = emptyMats()
  let gold = 0, red = 0, first = 0
  const take = (d: GearDrop) => {
    for (const k of GEAR_MATS) mats[k] += d.mats[k] ?? 0
    for (const p of d.pieces) {
      const have = worn[p.slot]
      if (!have) { worn[p.slot] = { tier: p.tier, lv: 0 }; if (!first && Object.keys(worn).length === GEAR_SLOTS.length) first = day }
      else { const s = salvageValue({ tier: p.tier, lv: 0 }); for (const k of GEAR_MATS) mats[k] += s[k] }
    }
  }
  let day = 0
  for (day = 1; day <= maxDays; day++) {
    let n = 0
    for (const e of events) { take(rollDrop(e, 0.4, rng, n)); if (COUNTS_TO_DAY[e]) n++ }
    if (opt.dive && day % opt.dive === 0) take(rollDrop('dive', 0.4, rng, n))
    if (opt.weekly && day % 7 === 0) take(rollDrop('weekly', 0.4, rng, n))
    // Ausgeben: immer das schwächste Stück zuerst, solange es sich lohnt
    for (let guard = 0; guard < 400; guard++) {
      const list = GEAR_SLOTS.map((s) => worn[s]).filter(Boolean) as { tier: number; lv: number }[]
      list.sort((a, b) => a.tier * 100 + a.lv - (b.tier * 100 + b.lv))
      let did = false
      for (const it of list) {
        const e = enhanceCost(it), fc = e ? null : forgeCost(it)
        const c = e ?? fc
        if (!c || !canAfford(mats, c)) continue
        for (const k of GEAR_MATS) mats[k] -= c[k]
        if (e) it.lv++; else { it.tier++; }
        did = true; break
      }
      if (!did) break
    }
    const all = GEAR_SLOTS.map((s) => worn[s])
    if (!gold && all.every((i) => i && (i.tier > 4 || (i.tier === 4 && i.lv >= levelCap(4))))) gold = day
    if (!red && all.every((i) => i && i.tier === 5 && i.lv >= levelCap(5))) { red = day; break }
  }
  return { gold, red, first }
}
