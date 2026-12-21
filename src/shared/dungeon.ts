// Tauchgang-Engine: Gruppenkampf mit Rollen (Wächter, Heiler, Schaden, Seher).
// Rein rechnerisch und ohne Zufall: gleiche Eingabe, gleiches Ergebnis. Server und Oberfläche nutzen dieselbe Logik.
// Werte sind dimensionslos (ein Platz hat etwa 1000 Hülle). Die Flottenstärke des Spielers verschiebt sie nur um etwa +40 % oder −15 %,
// damit Rollen, Karten und Mechaniken wichtiger sind als nackte Zahlen. Alle Zahlen sind Startwerte (Prüfung in src/shared/dungeon.test.ts, Spieltest steht aus).
import { UNITS, type UnitKey } from './units'
import { zeichenMods, type ZeichenSet, type Zeichen } from './walzeichen'
import { armyValue } from './boss'
import type { BerufungKey } from './berufung'

export type Role = 'waechter' | 'heiler' | 'schaden' | 'seher'
export const ROLES: Role[] = ['waechter', 'heiler', 'schaden', 'seher']
export const ROLE_NAME: Record<Role, string> = { waechter: 'Wächter', heiler: 'Heiler', schaden: 'Schaden', seher: 'Seher' }
export const BERUFUNG_ROLE: Record<BerufungKey, Role> = { bollwerk: 'waechter', quellwal: 'heiler', klingenwal: 'schaden', seher: 'seher' }
export type Mech = 'panzer' | 'larven' | 'gift' | 'wut' | 'regen' | 'doppel'
export const MECH_NAME: Record<Mech, string> = {
  panzer: 'Panzerphase: Leichte Schiffe wirken nur zu 30 %',
  larven: 'Brutlarven: Jede Runde trifft ein Schwarm den Heiler',
  gift: 'Giftnebel: Alle verlieren jede Runde 2 % Hülle',
  wut: 'Wut: Ab Runde 6 verdoppelt sich der Schaden des Gegners',
  regen: 'Regeneration: Der Gegner heilt jede Runde 5 % seiner Lebenskraft',
  doppel: 'Doppelschlag: Der Gegner trifft zwei Plätze zugleich',
}
export const MAX_ROUNDS = 8
/** Schutz vor „Verstecken auf Knopfdruck“: höchstens zwei Tauchgänge am Tag, höchstens eine Stunde je Lauf. */
export const DIVE_MAX_PER_DAY = 2
export const DIVE_MAX_MS = 60 * 60 * 1000
export const WUT_ROUND = 6

export interface CardDef { key: string; name: string; desc: string }
export const CARDS: Record<Role, CardDef[]> = {
  waechter: [
    { key: 'provokation', name: 'Provokation', desc: 'Der Gegner greift sicher dich an.' },
    { key: 'schildwall', name: 'Schildwall', desc: 'Du erleidest 30 % weniger Schaden.' },
    { key: 'rammen', name: 'Rammen', desc: '+25 % Schaden, aber der Gegner wird eher auf dich aufmerksam.' },
  ],
  heiler: [
    { key: 'dauerheilung', name: 'Dauerheilung', desc: 'Jede Runde +6 % Hülle für alle.' },
    { key: 'notfall', name: 'Notfallreparatur', desc: 'Jede Runde +20 % Hülle für den Schwächsten.' },
    { key: 'barriere', name: 'Schildbarriere', desc: 'Fängt jeden zweiten Treffer des Gegners ab.' },
  ],
  schaden: [
    { key: 'boss', name: 'Fokus Gegner', desc: '+10 % Schaden auf den Gegner.' },
    { key: 'larven', name: 'Fokus Larven', desc: 'Die Brutlarven fallen aus, dafür −20 % Schaden auf den Gegner.' },
    { key: 'allin', name: 'Alles oder nichts', desc: '+40 % Schaden, aber du erleidest 30 % mehr.' },
  ],
  seher: [
    { key: 'schwachstelle', name: 'Schwachstelle', desc: 'Ab Runde 2 nimmt der Gegner 40 % mehr Schaden.' },
    { key: 'stoerfeld', name: 'Störfeld', desc: 'Wut kommt 3 Runden später, Giftnebel wirkt nur halb.' },
    { key: 'rueckzug', name: 'Rückzug', desc: 'Der erste fallende Platz wird mit 20 % Hülle gerettet.' },
  ],
}
export const ABILITY: Record<Role, { name: string; desc: string }> = {
  waechter: { name: 'Schildkuppel', desc: 'Fängt 2 Runden lang Schaden bis 15 % der Gruppenhülle ab.' },
  heiler: { name: 'Lebensstrom', desc: 'Heilt alle um 25 %, sobald die Gruppe unter 70 % Hülle fällt.' },
  schaden: { name: 'Sternenstoß', desc: 'Ein Schlag mit dem Dreifachen deines Rundenschadens in Runde 2.' },
  seher: { name: 'Sonar-Puls', desc: 'Deckt die Schwäche sofort auf und entschärft die Panzerphase oder die Wut.' },
}

export interface Slot {
  id: string
  name: string
  role: Role
  npc: boolean
  maxHull: number
  hull: number
  atk: number
  /** Anteil des Angriffs aus schweren Schiffen (0 bis 1). Zählt in der Panzerphase. */
  heavy: number
  /** Heilfaktor (Quellwal 1,3). */
  healMult: number
  alive: boolean
}
export interface ActDef { name: string; lore: string; hp: number; atk: number; mech: Mech[] }
export interface Orders { card: string; ability: boolean }
export type OrdersById = Record<string, Orders>
export interface SlotStat { id: string; dmg: number; heal: number; taken: number }
export interface ActResult {
  won: boolean
  rounds: number
  log: string[]
  stats: SlotStat[]
  slots: Slot[]
  /** Welche Fähigkeiten in diesem Akt verbraucht wurden (Rollen). */
  used: Role[]
  bossHpLeft: number
}

export interface DiveState {
  id: string
  /** Tiefe dieses Laufs und die dafür berechneten Akte (fest, damit sich der Gegner mitten im Lauf nicht ändert). */
  depth: number
  def: DiveDef
  /** Index des nächsten Akts. */
  act: number
  slots: Slot[]
  used: Role[]
  acts: (ActResult & { orders: Orders; actName: string })[]
  startedAt: number
  until: number
  over: 'won' | 'lost' | 'left' | 'timeout' | null
  reward?: { chronit: number; marken: number; titel: string | null; first: boolean; best: boolean; zeichen?: (Zeichen & { equipped: boolean; scrap: number }) | null; allyMarken?: number } | null
  /** Echo eines Herdenmitglieds in der Gruppe (bekommt bei einem Sieg einen Anteil der Marken). */
  ally?: { uid: string; name: string } | null
}

const H0 = 1000
const A0 = 100
const ROLE_BASE: Record<Role, { hull: number; atk: number; heavy: number }> = {
  waechter: { hull: 1.6, atk: 0.5, heavy: 0.5 },
  heiler: { hull: 1.0, atk: 0.4, heavy: 0.3 },
  schaden: { hull: 0.8, atk: 1.5, heavy: 0.7 },
  seher: { hull: 0.9, atk: 0.7, heavy: 0.4 },
}

/** Vergleichswert für eine „passende“ Flotte bei einem Kolossherz. */
export const refPower = (herz: number) => 15000 * Math.pow(Math.max(1, herz), 1.5)
/** Stärkefaktor aus der Flotte: Wurzel des Verhältnisses, auf 0,85 bis 3 begrenzt. */
export function powerMult(ships: Partial<Record<UnitKey, number>>, herz: number): number {
  const v = armyValue(ships)
  return Math.min(3, Math.max(0.85, Math.sqrt(v / refPower(herz))))
}
/** Anteil schwerer Schiffe am Angriff der Flotte. */
export function heavyShare(ships: Partial<Record<UnitKey, number>>): number {
  let h = 0, t = 0
  for (const [k, n] of Object.entries(ships) as [UnitKey, number][]) {
    const u = UNITS[k]
    if (!u || u.kind !== 'ship' || !n) continue
    const a = u.attack * n
    t += a
    if (u.cls === 'schwer') h += a
  }
  return t > 0 ? h / t : 0.5
}

export function makeSlot(id: string, name: string, role: Role, opts: { pm?: number; berufung?: BerufungKey | null; heavy?: number; npc?: boolean; mods?: { hull: number; atk: number } } = {}): Slot {
  const b = ROLE_BASE[role]
  const pm = opts.pm ?? 1
  let hull = H0 * b.hull * pm * (opts.mods?.hull ?? 1), atk = A0 * b.atk * pm * (opts.mods?.atk ?? 1), healMult = 1
  if (opts.berufung === 'bollwerk') hull *= 1.25
  if (opts.berufung === 'klingenwal') atk *= 1.2
  if (opts.berufung === 'quellwal') healMult = 1.3
  return { id, name, role, npc: !!opts.npc, maxHull: Math.round(hull), hull: Math.round(hull), atk: Math.round(atk * 10) / 10, heavy: opts.heavy ?? b.heavy, healMult, alive: true }
}

/** Fehlende Befehle füllt der Autopilot: sinnvoll nach Rolle und Mechanik. */
export function autopilot(role: Role, act: ActDef, actIndex: number): Orders {
  const m = act.mech
  const has = (x: Mech) => m.includes(x)
  let card = CARDS[role][0].key
  if (role === 'waechter') card = act.atk >= 280 ? 'schildwall' : 'provokation'
  if (role === 'heiler') card = has('gift') || has('larven') ? 'dauerheilung' : 'notfall'
  if (role === 'schaden') card = has('larven') ? 'larven' : 'boss'
  if (role === 'seher') card = 'schwachstelle'
  const ability = role === 'seher' ? has('panzer') || has('wut') : actIndex >= 1
  return { card, ability }
}

const avg = (xs: Slot[]) => xs.reduce((s, x) => s + x.hull / x.maxHull, 0) / Math.max(1, xs.length)

/** Spielt einen Akt. `used` enthält Rollen, deren Fähigkeit im Tauchgang schon verbraucht ist. */
export function playAct(party: Slot[], act: ActDef, orders: OrdersById, used: Role[] = []): ActResult {
  const slots = party.map((s) => ({ ...s }))
  const log: string[] = []
  const stats: SlotStat[] = slots.map((s) => ({ id: s.id, dmg: 0, heal: 0, taken: 0 }))
  const st = (s: Slot) => stats.find((x) => x.id === s.id)!
  const spent = new Set<Role>(used)
  const fired: Role[] = []
  const card = (s: Slot) => orders[s.id]?.card ?? ''
  const wants = (s: Slot) => !!orders[s.id]?.ability && !spent.has(s.role)
  const hasCard = (r: Role, k: string) => slots.some((s) => s.alive && s.role === r && card(s) === k)
  let bossHp = act.hp
  let exposed = false
  let mech = new Set<Mech>(act.mech)
  let wutAt = WUT_ROUND + (hasCard('seher', 'stoerfeld') ? 3 : 0)
  let kuppel = 0, kuppelUntil = 0
  let rescue = hasCard('seher', 'rueckzug')
  const threat = new Map<string, number>(slots.map((s) => [s.id, s.role === 'waechter' ? 3 : 1]))
  let round = 0
  log.push(`${act.name}: ${act.lore}`)
  for (const m of act.mech) log.push(`⚠ ${MECH_NAME[m]}`)
  while (round < MAX_ROUNDS && bossHp > 0 && slots.some((s) => s.alive)) {
    round++
    const alive = () => slots.filter((s) => s.alive)
    // Fähigkeiten
    for (const s of alive()) {
      if (!wants(s)) continue
      if (s.role === 'waechter') { kuppel = 0.15 * slots.reduce((a, x) => a + x.maxHull, 0); kuppelUntil = round + 1; spent.add('waechter'); fired.push('waechter'); log.push(`R${round}: ${s.name} errichtet die Schildkuppel.`) }
      if (s.role === 'seher') { exposed = true; mech.delete('panzer'); mech.delete('wut'); wutAt = 99; spent.add('seher'); fired.push('seher'); log.push(`R${round}: ${s.name} sendet den Sonar-Puls. Die Schwäche liegt offen.`) }
      if (s.role === 'heiler' && avg(alive()) < 0.7) { for (const a of alive()) { const h = Math.min(a.maxHull - a.hull, a.maxHull * 0.25 * s.healMult); a.hull += h; st(s).heal += h }; spent.add('heiler'); fired.push('heiler'); log.push(`R${round}: ${s.name} entfesselt den Lebensstrom.`) }
    }
    if (round >= 2 && hasCard('seher', 'schwachstelle') && !exposed) { exposed = true; log.push(`R${round}: Die Schwachstelle ist erkannt.`) }
    // Schaden der Gruppe
    let dealt = 0
    for (const s of alive()) {
      let mult = 1
      const c = card(s)
      if (s.role === 'waechter' && c === 'rammen') mult *= 1.25
      if (s.role === 'schaden' && c === 'boss') mult *= 1.1
      if (s.role === 'schaden' && c === 'larven') mult *= 0.8
      if (s.role === 'schaden' && c === 'allin') mult *= 1.4
      const panzer = mech.has('panzer') ? s.heavy + (1 - s.heavy) * 0.3 : 1
      let d = s.atk * mult * panzer
      if (s.role === 'schaden' && wants(s) && round === 2) { d *= 3; spent.add('schaden'); fired.push('schaden'); log.push(`R${round}: ${s.name} landet den Sternenstoß.`) }
      if (exposed) d *= slots.some((x) => x.role === 'seher' && !x.npc) ? 1.5 : 1.4
      dealt += d; st(s).dmg += d
      threat.set(s.id, (threat.get(s.id) ?? 0) + d * (s.role === 'waechter' ? 3 : 1) * (s.role === 'waechter' && (c === 'provokation' || c === 'rammen') ? (c === 'provokation' ? 2 : 1.5) : 1))
    }
    bossHp -= dealt
    if (bossHp <= 0) { log.push(`R${round}: Der Gegner fällt.`); break }
    // Gegner greift an
    const target = alive().sort((a, b) => (threat.get(b.id) ?? 0) - (threat.get(a.id) ?? 0))[0]
    let hit = act.atk * (mech.has('wut') && round >= wutAt ? 2 : 1)
    if (round === wutAt && mech.has('wut')) log.push(`R${round}: Der Gegner tobt!`)
    const guard = (t: Slot, dmg: number) => {
      let d = dmg
      if (t.role === 'waechter' && card(t) === 'schildwall') d *= 0.7
      if (card(t) === 'allin') d *= 1.3
      if (hasCard('heiler', 'barriere') && round % 2 === 0) { log.push(`R${round}: Die Schildbarriere fängt den Treffer ab.`); return 0 }
      if (kuppel > 0 && round <= kuppelUntil) { const a = Math.min(kuppel, d); kuppel -= a; d -= a }
      return d
    }
    const hurt = (t: Slot, d: number) => {
      t.hull -= d; st(t).taken += d
      if (t.hull <= 0) {
        if (rescue) { rescue = false; t.hull = t.maxHull * 0.2; log.push(`R${round}: Der Rückzug rettet ${t.name}.`) }
        else { t.hull = 0; t.alive = false; log.push(`R${round}: ${t.name} ist ausgefallen.`) }
      }
    }
    if (target) hurt(target, guard(target, hit))
    if (mech.has('doppel')) { const t2 = alive().filter((x) => x !== target).sort((a, b) => (threat.get(b.id) ?? 0) - (threat.get(a.id) ?? 0))[0]; if (t2) hurt(t2, guard(t2, hit * 0.6)) }
    if (mech.has('larven') && !hasCard('schaden', 'larven')) {
      const t = alive().find((s) => s.role === 'heiler') ?? alive().sort((a, b) => a.hull - b.hull)[0]
      if (t) hurt(t, guard(t, act.atk * 0.35))
    }
    if (mech.has('gift')) for (const s of alive()) hurt(s, s.maxHull * (hasCard('seher', 'stoerfeld') ? 0.01 : 0.02))
    if (mech.has('regen') && bossHp > 0) bossHp = Math.min(act.hp, bossHp + act.hp * 0.05)
    // Heilung
    for (const h of alive().filter((x) => x.role === 'heiler')) {
      const c = card(h)
      if (c === 'dauerheilung') for (const a of alive()) { const v = Math.min(a.maxHull - a.hull, a.maxHull * 0.06 * h.healMult); a.hull += v; st(h).heal += v }
      if (c === 'notfall') { const w = alive().sort((a, b) => a.hull / a.maxHull - b.hull / b.maxHull)[0]; if (w) { const v = Math.min(w.maxHull - w.hull, w.maxHull * 0.2 * h.healMult); w.hull += v; st(h).heal += v } }
    }
  }
  const won = bossHp <= 0
  if (!won) log.push(slots.some((s) => s.alive) ? 'Die Zeit ist abgelaufen. Der Gegner steht noch.' : 'Die Gruppe ist gefallen.')
  for (const s of stats) { s.dmg = Math.round(s.dmg); s.heal = Math.round(s.heal); s.taken = Math.round(s.taken) }
  return { won, rounds: round, log, stats, slots, used: fired, bossHpLeft: Math.max(0, Math.round(bossHp)) }
}

/** Zwischen zwei Akten: Alle erholen sich um 30 %, Ausgefallene kehren mit 25 % zurück. */
export function recover(slots: Slot[]): Slot[] {
  return slots.map((s) => {
    const hull = s.alive ? Math.min(s.maxHull, s.hull + s.maxHull * 0.3) : s.maxHull * 0.25
    return { ...s, hull: Math.round(hull), alive: true }
  })
}

// ── Der Riss: Tiefen, die mit der Spielerstärke mitwachsen ──
export interface DiveDef {
  id: string; name: string; lore: string
  /** Tiefe 1, 2, 3 … Jede Tiefe ist schwerer. Man darf nur eine Tiefe über seiner besten wählen. */
  depth: number
  acts: ActDef[]
  /** Alle so viele Akte laden sich die Wal-Fähigkeiten wieder auf. */
  recharge: number
  reward: { chronit: number; marken: number; titel: string | null }
}
export const DIVE_MIN_HERZ = 4
export const DIVE_ID = 'riss'
const act = (name: string, lore: string, hp: number, atk: number, mech: Mech[] = []): ActDef => ({ name, lore, hp, atk, mech })
const A1 = act('Wächter der Brut', 'Ein einzelner Brutwächter versperrt den Weg.', 1500, 260)
const A2 = act('Der Panzerschwarm', 'Schwere Panzer schützen den Schwarm vor leichten Waffen.', 2000, 330, ['panzer'])
const A3 = act('Die Brutwächterin', 'Sie ruft Larven und speit Gift. Lang darf der Kampf nicht dauern.', 2200, 340, ['larven', 'gift', 'wut'])
const B_NESSEL = act('Die Nesselkönigin', 'Was du ihr nimmst, wächst nach. Nur schneller Schaden zählt.', 2000, 300, ['regen', 'larven'])
const B_KESSEL = act('Der Giftkessel', 'Der Nebel frisst an allen, und die Wut kommt früh.', 2200, 320, ['gift', 'wut', 'doppel'])
const B_SCHLUND = act('Der Tiefenschlund', 'Ein gepanzerter Schlund, der sich selbst heilt.', 2300, 320, ['panzer', 'regen', 'gift'])
const mutterMech = (depth: number): Mech[] => ['larven', 'gift', 'wut', ...(depth >= 3 ? (['doppel'] as Mech[]) : []), ...(depth >= 8 ? (['regen'] as Mech[]) : []), ...(depth >= 12 ? (['panzer'] as Mech[]) : [])]
/** Anzahl Akte: Tiefe 1 und 2 haben 3, danach alle zwei Tiefen einen mehr, höchstens 8. */
export const diveActCount = (depth: number) => Math.min(8, 3 + Math.floor((depth - 1) / 2))
export const diveRecharge = (depth: number) => depth <= 1 ? 99 : depth <= 4 ? 3 : 2
/** Belohnung: Tiefenmarken wachsen mit der Tiefe. Marken braucht man ab Kolossherz 8 für den Ausbau des Kolossherzens. */
export const diveMarken = (depth: number) => 8 + 4 * depth
export const diveChronit = (depth: number) => 5 + 2 * depth
/** Titel für Tiefen (nur beim ersten Erreichen). */
export const DIVE_TITLES: { depth: number; titel: string }[] = [{ depth: 1, titel: 'Tiefenläufer' }, { depth: 5, titel: 'Tiefenmeister' }, { depth: 10, titel: 'Herr der Tiefe' }]
/** Gegnerstärke relativ zur Spielerstärke. Je Tiefe etwas mehr. Die eigene Stärke zählt, hebt die Herausforderung aber mit an. */
export const DIVE_SCALE = { base: 0.6, perDepth: 0.05, atkBase: 0.7, atkPerDepth: 0.035, pmExp: 0.8 }
export function diveDef(depth: number, pm: number): DiveDef {
  const d = Math.max(1, Math.floor(depth))
  const n = diveActCount(d)
  const seq = [A1, d >= 3 ? { ...A2, mech: ['panzer', 'doppel'] as Mech[] } : A2, B_NESSEL, B_KESSEL, B_SCHLUND]
  const boss = d === 1 ? A3 : act(d >= 8 ? 'Die Brutmutter' : 'Die Brutwächterin', d >= 8 ? 'Die Uralte selbst. Sie vereint alles, was du bisher gesehen hast.' : 'Sie ruft Larven und speit Gift. Lang darf der Kampf nicht dauern.', 2200, 330, mutterMech(d))
  const base = [...seq.slice(0, n - 1), boss]
  const f = Math.pow(pm, DIVE_SCALE.pmExp)
  const hpF = f * (DIVE_SCALE.base + DIVE_SCALE.perDepth * (d - 1)), atkF = f * (DIVE_SCALE.atkBase + DIVE_SCALE.atkPerDepth * (d - 1))
  const acts = base.map((a) => ({ ...a, hp: Math.round(a.hp * hpF), atk: Math.round(a.atk * atkF) }))
  const t = DIVE_TITLES.filter((x) => x.depth === d)[0]
  return { id: DIVE_ID, name: d === 1 ? 'Die Prüfung' : `Der Riss · Tiefe ${d}`, lore: d === 1 ? 'Ein Riss im All. Dahinter wartet die Brut, die niemand je zählte.' : 'Der Riss führt tiefer. Die Brut hat dazugelernt.', depth: d, acts, recharge: diveRecharge(d), reward: { chronit: diveChronit(d), marken: diveMarken(d), titel: t?.titel ?? null } }
}
/** Verbrauchte Fähigkeiten vor einem Akt: Bei langen Tauchgängen laden sie sich alle `recharge` Akte wieder auf. */
export const usedBefore = (def: Pick<DiveDef, 'recharge'>, actIdx: number, used: Role[]): Role[] => (actIdx > 0 && actIdx % def.recharge === 0 ? [] : used)
export const NPC_FOR: Record<Role, { id: string; name: string }> = {
  waechter: { id: 'saia', name: 'Saia Lume' },
  heiler: { id: 'brak', name: 'Brak Dunn' },
  schaden: { id: 'kira', name: 'Kira Vell' },
  seher: { id: 'tamsin', name: 'Tamsin Oru' },
}

export interface PartyMember { uid: string; name: string; berufung: BerufungKey; ships: Partial<Record<UnitKey, number>>; herz: number; zeichen?: ZeichenSet | null }
/** Platz für einen Spieler (eigener Wal oder Echo eines Herdenmitglieds). */
const memberSlot = (m: PartyMember) => makeSlot(m.uid, m.name, BERUFUNG_ROLE[m.berufung], { pm: powerMult(m.ships, m.herz), berufung: m.berufung, heavy: heavyShare(m.ships), mods: zeichenMods(m.zeichen) })
/**
 * Gruppe für den Riss: Der Spieler übernimmt die Rolle seiner Berufung, Kommandanten füllen den Rest.
 * Mit `ally` übernimmt das Echo eines Herdenmitglieds den Platz seiner Rolle (nur bei anderer Rolle als der eigenen).
 */
export function buildPruefungParty(player: PartyMember, ally?: PartyMember | null): Slot[] {
  const role = BERUFUNG_ROLE[player.berufung]
  const allyRole = ally && BERUFUNG_ROLE[ally.berufung] !== role ? BERUFUNG_ROLE[ally.berufung] : null
  const pm = powerMult(player.ships, player.herz)
  const npcPm = Math.min(2.4, Math.max(0.85, pm * 0.85))
  return ROLES.map((r) => r === role ? memberSlot(player)
    : r === allyRole ? memberSlot(ally!)
      : makeSlot(NPC_FOR[r].id, NPC_FOR[r].name, r, { pm: npcPm, npc: true }))
}

/** Spielt einen ganzen Tauchgang mit Befehlen je Akt (fehlende füllt der Autopilot). */
export function playDive(def: DiveDef, party: Slot[], ordersByAct: OrdersById[] = []): { won: boolean; acts: ActResult[]; reachedAct: number } {
  let slots = party
  const acts: ActResult[] = []
  const used: Role[] = []
  for (let i = 0; i < def.acts.length; i++) {
    const act = def.acts[i]
    const orders: OrdersById = {}
    for (const s of slots) orders[s.id] = ordersByAct[i]?.[s.id] ?? autopilot(s.role, act, i)
    const r = playAct(slots, act, orders, usedBefore(def, i, used))
    if (i > 0 && i % def.recharge === 0) used.length = 0
    used.push(...r.used)
    acts.push(r)
    if (!r.won) return { won: false, acts, reachedAct: i }
    slots = recover(r.slots)
  }
  return { won: true, acts, reachedAct: def.acts.length - 1 }
}
/** So oft am Tag darf das Echo eines Herdenmitglieds mittauchen. */
export const DIVE_ASSIST_MAX = 2
/** Anteil der Marken, den das mittauchende Herdenmitglied bei einem Sieg bekommt. */
export const allyMarkenShare = (marken: number) => Math.max(1, Math.floor(marken / 2))
