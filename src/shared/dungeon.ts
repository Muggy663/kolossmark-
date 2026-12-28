// Tauchgang-Engine: Gruppenkampf mit Rollen (Wächter, Heiler, Schaden, Seher).
// Rein rechnerisch und ohne Zufall: gleiche Eingabe, gleiches Ergebnis. Server und Oberfläche nutzen dieselbe Logik.
// Werte sind dimensionslos (ein Platz hat etwa 1000 Hülle). Die Flottenstärke des Spielers verschiebt sie nur um etwa +40 % oder −15 %,
// damit Rollen, Karten und Mechaniken wichtiger sind als nackte Zahlen. Alle Zahlen sind Startwerte (Prüfung in src/shared/dungeon.test.ts, Spieltest steht aus).
import { UNITS, type UnitKey } from './units'
import { zeichenMods, type ZeichenSet, type Zeichen } from './walzeichen'
import { armyValue } from './boss'
import type { BerufungKey } from './berufung'
import { RIFT_EVENTS_R7 } from './content104r7'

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
/** `phase`: Boss mit zweiter Phase (unter der Hälfte seiner Lebenskraft schlägt er 15 % härter). */
export interface ActDef { name: string; lore: string; hp: number; atk: number; mech: Mech[]; phase?: boolean }
export interface Orders { card: string; ability: boolean }
export type OrdersById = Record<string, Orders>
export interface SlotStat { id: string; dmg: number; heal: number; taken: number }
/** Eine Runde im Rückblick: Schaden der Gruppe, Lebenskraft des Gegners danach (in %), Treffer auf Plätze, Heilung. */
export interface RoundInfo { r: number; dealt: number; foe: number; hits: { id: string; dmg: number }[]; heal: number }
export interface ActResult {
  won: boolean
  rounds: number
  log: string[]
  stats: SlotStat[]
  slots: Slot[]
  /** Welche Fähigkeiten in diesem Akt verbraucht wurden (Rollen). */
  used: Role[]
  bossHpLeft: number
  /** Was Karten und Fähigkeiten bewirkt haben (Schlüssel siehe FX_NAME). Fehlt bei alten Läufen. */
  fx?: Record<string, number>
  /** Runde für Runde (fehlt bei alten Läufen). */
  tl?: RoundInfo[]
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
  acts: (ActResult & { orders: Orders; actName: string; /** Gewählte Antwort auf das Ereignis vor diesem Akt. */ event?: { key: string; opt: string } })[]
  /** Ereignis, das vor dem nächsten Akt wartet (Antwort kommt mit dem Befehl). */
  event?: string | null
  startedAt: number
  until: number
  over: 'won' | 'lost' | 'left' | 'timeout' | null
  reward?: { chronit: number; marken: number; titel: string | null; first: boolean; best: boolean; zeichen?: (Zeichen & { equipped: boolean; scrap: number }) | null; allyMarken?: number } | null
  /** Echo eines Herdenmitglieds in der Gruppe (bekommt bei einem Sieg einen Anteil der Marken). */
  ally?: { uid: string; name: string; /** v0.105 p7: Begleiter ist ein Freund (kleinerer Anteil) */ friend?: boolean } | null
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
  const fx: Record<string, number> = {}
  const tl: RoundInfo[] = []
  let cur: RoundInfo = { r: 0, dealt: 0, foe: 100, hits: [], heal: 0 }
  let phased = false
  const addFx = (k: string, v: number) => { if (v > 0) { fx[k] = (fx[k] ?? 0) + v; if (k === 'dauerheilung' || k === 'notfall' || k === 'lebensstrom') cur.heal += v } }
  const threat = new Map<string, number>(slots.map((s) => [s.id, s.role === 'waechter' ? 3 : 1]))
  let round = 0
  log.push(`${act.name}: ${act.lore}`)
  for (const m of act.mech) log.push(`⚠ ${MECH_NAME[m]}`)
  while (round < MAX_ROUNDS && bossHp > 0 && slots.some((s) => s.alive)) {
    round++
    cur = { r: round, dealt: 0, foe: 100, hits: [], heal: 0 }; tl.push(cur)
    const alive = () => slots.filter((s) => s.alive)
    // Fähigkeiten
    for (const s of alive()) {
      if (!wants(s)) continue
      if (s.role === 'waechter') { kuppel = 0.15 * slots.reduce((a, x) => a + x.maxHull, 0); kuppelUntil = round + 1; spent.add('waechter'); fired.push('waechter'); log.push(`R${round}: ${s.name} errichtet die Schildkuppel.`) }
      if (s.role === 'seher') { exposed = true; mech.delete('panzer'); mech.delete('wut'); wutAt = 99; spent.add('seher'); fired.push('seher'); log.push(`R${round}: ${s.name} sendet den Sonar-Puls. Die Schwäche liegt offen.`) }
      if (s.role === 'heiler' && avg(alive()) < 0.7) { for (const a of alive()) { const h = Math.min(a.maxHull - a.hull, a.maxHull * 0.25 * s.healMult); a.hull += h; st(s).heal += h; addFx('lebensstrom', h) }; spent.add('heiler'); fired.push('heiler'); log.push(`R${round}: ${s.name} entfesselt den Lebensstrom.`) }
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
      if (s.role === 'schaden' && wants(s) && round === 2) { addFx('sternenstoss', d * 2); d *= 3; spent.add('schaden'); fired.push('schaden'); log.push(`R${round}: ${s.name} landet den Sternenstoß.`) }
      if (exposed) { const em = slots.some((x) => x.role === 'seher' && !x.npc) ? 1.5 : 1.4; addFx('schwaeche', d * (em - 1)); d *= em }
      dealt += d; st(s).dmg += d
      threat.set(s.id, (threat.get(s.id) ?? 0) + d * (s.role === 'waechter' ? 3 : 1) * (s.role === 'waechter' && (c === 'provokation' || c === 'rammen') ? (c === 'provokation' ? 2 : 1.5) : 1))
    }
    bossHp -= dealt
    cur.dealt = Math.round(dealt); cur.foe = Math.max(0, Math.round(bossHp / act.hp * 100))
    if (bossHp <= 0) { log.push(`R${round}: Der Gegner fällt.`); break }
    if (act.phase && !phased && bossHp <= act.hp * 0.5) { phased = true; log.push(`R${round}: Zweite Phase! Der Gegner schlägt jetzt 15 % härter.`) }
    // Gegner greift an
    const target = alive().sort((a, b) => (threat.get(b.id) ?? 0) - (threat.get(a.id) ?? 0))[0]
    let hit = act.atk * (mech.has('wut') && round >= wutAt ? 2 : 1) * (phased ? 1.15 : 1)
    if (round === wutAt && mech.has('wut')) log.push(`R${round}: Der Gegner tobt!`)
    const guard = (t: Slot, dmg: number) => {
      let d = dmg
      if (t.role === 'waechter' && card(t) === 'schildwall') { addFx('schildwall', d * 0.3); d *= 0.7 }
      if (card(t) === 'allin') d *= 1.3
      if (hasCard('heiler', 'barriere') && round % 2 === 0) { addFx('barriere', d); log.push(`R${round}: Die Schildbarriere fängt den Treffer ab.`); return 0 }
      if (kuppel > 0 && round <= kuppelUntil) { const a = Math.min(kuppel, d); kuppel -= a; d -= a; addFx('kuppel', a) }
      return d
    }
    const hurt = (t: Slot, d: number) => {
      t.hull -= d; st(t).taken += d
      if (d > 0) { const h = cur.hits.find((x) => x.id === t.id); if (h) h.dmg += Math.round(d); else cur.hits.push({ id: t.id, dmg: Math.round(d) }) }
      if (t.hull <= 0) {
        if (rescue) { rescue = false; addFx('rueckzug', 1); t.hull = t.maxHull * 0.2; log.push(`R${round}: Der Rückzug rettet ${t.name}.`) }
        else { t.hull = 0; t.alive = false; log.push(`R${round}: ${t.name} ist ausgefallen.`) }
      }
    }
    if (target) hurt(target, guard(target, hit))
    if (mech.has('doppel')) { const t2 = alive().filter((x) => x !== target).sort((a, b) => (threat.get(b.id) ?? 0) - (threat.get(a.id) ?? 0))[0]; if (t2) hurt(t2, guard(t2, hit * 0.6)) }
    if (mech.has('larven') && hasCard('schaden', 'larven')) addFx('larvenfokus', act.atk * 0.35)
    if (mech.has('larven') && !hasCard('schaden', 'larven')) {
      const t = alive().find((s) => s.role === 'heiler') ?? alive().sort((a, b) => a.hull - b.hull)[0]
      if (t) hurt(t, guard(t, act.atk * 0.35))
    }
    if (mech.has('gift')) for (const s of alive()) { if (hasCard('seher', 'stoerfeld')) addFx('stoerfeld', s.maxHull * 0.01); hurt(s, s.maxHull * (hasCard('seher', 'stoerfeld') ? 0.01 : 0.02)) }
    if (mech.has('regen') && bossHp > 0) { bossHp = Math.min(act.hp, bossHp + act.hp * 0.05); cur.foe = Math.round(bossHp / act.hp * 100) }
    // Heilung
    for (const h of alive().filter((x) => x.role === 'heiler')) {
      const c = card(h)
      if (c === 'dauerheilung') for (const a of alive()) { const v = Math.min(a.maxHull - a.hull, a.maxHull * 0.06 * h.healMult); a.hull += v; st(h).heal += v; addFx('dauerheilung', v) }
      if (c === 'notfall') { const w = alive().sort((a, b) => a.hull / a.maxHull - b.hull / b.maxHull)[0]; if (w) { const v = Math.min(w.maxHull - w.hull, w.maxHull * 0.2 * h.healMult); w.hull += v; st(h).heal += v; addFx('notfall', v) } }
    }
  }
  const won = bossHp <= 0
  if (!won) log.push(slots.some((s) => s.alive) ? 'Die Zeit ist abgelaufen. Der Gegner steht noch.' : 'Die Gruppe ist gefallen.')
  for (const s of stats) { s.dmg = Math.round(s.dmg); s.heal = Math.round(s.heal); s.taken = Math.round(s.taken) }
  for (const k of Object.keys(fx)) fx[k] = Math.round(fx[k])
  for (const x of tl) x.heal = Math.round(x.heal)
  return { won, rounds: round, log, stats, slots, used: fired, bossHpLeft: Math.max(0, Math.round(bossHp)), fx, tl }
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
const C_SPLITTER = act('Der Splitterschwarm', 'Er zerfällt in tausend Splitter, die zwei Schiffe zugleich treffen.', 1900, 300, ['doppel', 'larven'])
const C_SCHATTEN = act('Der Schattenjäger', 'Er schlägt aus dem Dunkel zu und tobt früh, heilt sich aber nur langsam.', 1800, 300, ['wut', 'regen'])
const MID = [B_NESSEL, B_KESSEL, B_SCHLUND, C_SPLITTER, C_SCHATTEN]
/** Regeneration der Brutmutter ab Tiefe 7 (eine Tiefe vor der zweiten Phase), und die erste Phasen-Tiefe bekommt etwas weniger Angriff: so gibt es keinen Sprung von Tiefe 7 auf 8. */
export const DIVE_MOTHER_REGEN_FROM = 7
/** Angriffsfaktor der Brutmutter in den Tiefen 8, 9 und 10: Die zweite Phase (+15 %) kommt in Tiefe 8, der Ausgleich klingt über drei Tiefen ab (kein Sprung, auch nicht eine Tiefe später). */
export const DIVE_PHASE_EASE = [0.94, 0.96, 0.98]
export const diveBossEase = (depth: number) => (depth >= 8 && depth < 8 + DIVE_PHASE_EASE.length ? DIVE_PHASE_EASE[depth - 8] : 1)
const mutterMech = (depth: number): Mech[] => ['larven', 'gift', 'wut', ...(depth >= 3 ? (['doppel'] as Mech[]) : []), ...(depth >= DIVE_MOTHER_REGEN_FROM ? (['regen'] as Mech[]) : []), ...(depth >= 12 ? (['panzer'] as Mech[]) : [])]
/** Anzahl Akte: Tiefe 1 und 2 haben 3, danach alle zwei Tiefen einen mehr, höchstens 8. */
/** Ab Tiefe 8 hat die Brutmutter eine zweite Phase. */
const withPhase = (d: number, a: ActDef): ActDef => (d >= 8 ? { ...a, phase: true } : a)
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
  // Ab Tiefe 3 wechselt die Reihenfolge der mittleren Gegner mit der Tiefe (Tiefe 3 wie bisher mit der Nesselkönigin).
  const off = Math.max(0, d - 3)
  const mids = MID.map((_, i) => MID[(i + off) % MID.length])
  const seq = [A1, d >= 3 ? { ...A2, mech: ['panzer', 'doppel'] as Mech[] } : A2, ...mids]
  const boss = d === 1 ? A3 : withPhase(d, act(d >= 8 ? 'Die Brutmutter' : 'Die Brutwächterin', d >= 8 ? 'Die Uralte selbst. Sie vereint alles, was du bisher gesehen hast.' : 'Sie ruft Larven und speit Gift. Lang darf der Kampf nicht dauern.', 2200, 330, mutterMech(d)))
  const base = [...seq.slice(0, n - 1), boss]
  const f = Math.pow(pm, DIVE_SCALE.pmExp)
  const hpF = f * (DIVE_SCALE.base + DIVE_SCALE.perDepth * (d - 1)), atkF = f * (DIVE_SCALE.atkBase + DIVE_SCALE.atkPerDepth * (d - 1))
  const acts = base.map((a, i) => ({ ...a, hp: Math.round(a.hp * hpF), atk: Math.round(a.atk * atkF * (i === base.length - 1 ? diveBossEase(d) : 1)) }))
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
/** v0.105 p7: Ein Freund (nicht aus der Herde) als Begleiter bekommt ein Drittel der Tiefenmarken. */
export const friendAllyShare = (marken: number) => Math.max(1, Math.floor(marken / 3))
/** Anteil des Begleiters je nach Art. */
export const companionShare = (marken: number, friend: boolean) => (friend ? friendAllyShare(marken) : allyMarkenShare(marken))

// ── Gegner-Katalog, Zonen, Hinweise, Ereignisse ──
export interface FoeInfo { key: string; name: string; tag: string; img: string; /** Zwei bis drei Zeilen Hintergrund aus der Geschichte (Lexikon und Akt-Ansicht). */ lore: string[] }
export const FOES: Record<string, FoeInfo> = {
  'Wächter der Brut': { key: 'brutwaechter', name: 'Wächter der Brut', tag: 'Ein starker Einzelgänger. Gut zum Aufwärmen.', img: 'brutwaechter', lore: ['Brutwächter sind die Torhüter der Uralten. Sie sind nicht böse, sie sind pflichtbewusst.', 'Saia Lume sagt: „Wer einen von ihnen schlägt, hat den Riss zum ersten Mal ernst genommen.“'] },
  'Der Panzerschwarm': { key: 'panzerschwarm', name: 'Der Panzerschwarm', tag: 'Gepanzert: Leichte Schiffe prallen ab.', img: 'panzerschwarm', lore: ['Der Schwarm trägt Schalen aus den Wracks derer, die vor dir kamen. Auf einer steht noch ein Sternenfahrer-Zeichen.', 'Iria Calvane nannte ihn in ihrem Logbuch „das Mahnmal, das zurückschießt“.'] },
  'Die Nesselkönigin': { key: 'nesselkoenigin', name: 'Die Nesselkönigin', tag: 'Sie wächst nach, ruft Larven und bestraft Zögern.', img: 'nesselkoenigin', lore: ['Sie ist die Amme der Larven. Was du ihr nimmst, wächst nach, weil der Riss ihr Gedächtnis füllt.', 'Tamsin Oru fand ihr Lied in den Aufnahmen: ein Wiegenlied, rückwärts gespielt.'] },
  'Der Giftkessel': { key: 'giftkessel', name: 'Der Giftkessel', tag: 'Sein Nebel zehrt an allen, die Wut kommt früh.', img: 'giftkessel', lore: ['Der Kessel kocht, seit Hael Verran den Riss verschloss. Das Gift ist der Rest dessen, was damals nicht hinein passte.', 'Kira Vell hat dort eine Sonde verloren. Sie sagt, sie sei nicht zerstört worden, sondern aufgelöst, beinahe höflich.'] },
  'Der Tiefenschlund': { key: 'tiefenschlund', name: 'Der Tiefenschlund', tag: 'Panzer, Gift und Selbstheilung in einem.', img: 'tiefenschlund', lore: ['Der Schlund frisst Licht, Schall und Reue. Wer ihn berührt, erinnert sich plötzlich an alles, was er vergessen wollte.', 'Ysra nennt ihn den Magen der Wiege. Er verdaut, was die Tiefe nicht behalten will.'] },
  'Die Brutwächterin': { key: 'brutwaechterin', name: 'Die Brutwächterin', tag: 'Larven, Gift, Wut: Der Kampf muss kurz bleiben.', img: 'brutwaechterin', lore: ['Sie ist die Mutter der Wächter und die Tochter der Brutmutter. Sie führt jeden Kampf, als wäre es der erste.', 'Brak Dunn sagt, ihr Schreien klinge wie eine Werft bei Schichtwechsel, nur trauriger.'] },
  'Die Brutmutter': { key: 'brutmutter', name: 'Die Brutmutter', tag: 'Die Uralte. Sie vereint alles, was du bisher sahst.', img: 'brutmutter', lore: ['Die Brutmutter ist die letzte Wächterin vor der Wiege. Sie ruft die Brut zurück, wenn ein Uralter erwacht.', 'Vhaal nennt sie „meine Zweite“. Ysra nennt sie „meine Schwester“. Beide sagen es leiser, als sie müssten.', 'Kor’thal hat sie nie angefasst. Er kennt ihren Hunger, weil es auch seiner ist.'] },
  'Der Splitterschwarm': { key: 'splitterschwarm', name: 'Der Splitterschwarm', tag: 'Trifft zwei Plätze zugleich und streut Larven.', img: 'splitterschwarm', lore: ['Er war einmal ein Schiff der Zweiten Flotte, bevor der Riss ihn zerlegte. Die Splitter fliegen noch nach Plan.', 'Admiral Karn soll gesagt haben, er wolle ihn nie wiedersehen. Man hat ihm nicht geglaubt.'] },
  'Der Schattenjäger': { key: 'schattenjaeger', name: 'Der Schattenjäger', tag: 'Tobt früh und heilt sich langsam.', img: 'schattenjaeger', lore: ['Er jagt allein und nur, wenn es dunkel ist. Er tobt früh, weil er weiß, dass er nicht lange aushält.', 'Zahns Mannschaft nennt ihn „den höflichen Tod“. Er grüßt, bevor er zuschlägt.'] },
}
export const FOE_ORDER = Object.keys(FOES)
export const foeOf = (act: Pick<ActDef, 'name'>): FoeInfo => FOES[act.name] ?? { key: 'unbekannt', name: act.name, tag: '', img: 'brutwaechter', lore: [] }
/** Erste Tiefe, in der ein Gegner auftaucht (für das Lexikon). */
const firstDepthCache = new Map<string, number | null>()
export function foeFirstDepth(name: string): number | null {
  if (firstDepthCache.has(name)) return firstDepthCache.get(name)!
  let r: number | null = null
  for (let d = 1; d <= 30 && r == null; d++) if (diveDef(d, 1).acts.some((a) => a.name === name)) r = d
  firstDepthCache.set(name, r)
  return r
}
/** Gegner, denen man in den Tiefen 1 bis `best` begegnet ist. */
export const foesSeen = (best: number): string[] => FOE_ORDER.filter((n) => { const f = foeFirstDepth(n); return f != null && f <= best })

export interface Zone { key: 'zone1' | 'zone2' | 'zone3' | 'zone4'; name: string; lore: string; /** Einleitung beim Betreten der Zone (Geschichte). */ intro: string; from: number }
export const ZONES: Zone[] = [
  { key: 'zone1', name: 'Randzone', lore: 'Hell und noch ruhig. Hier lernst du den Riss kennen.', intro: 'Saia Lume nennt die Randzone den Vorhof. Hier hat Hael Verran damals den Riss verschlossen, und die Narbe leuchtet noch. Die Brut kennt jeden, der hier eintritt, an seinem Takt.', from: 1 },
  { key: 'zone2', name: 'Brutkammern', lore: 'Das Licht wird grün. Die Brut nistet hier.', intro: 'In den Brutkammern wachsen die Larven der Wächter. Iria Calvane schrieb: „Das Licht ist grün, weil die Wände atmen.“ Hier gibt es keinen Platz für Eile.', from: 3 },
  { key: 'zone3', name: 'Der Schlund', lore: 'Strömungen und Stille. Alles schluckt Licht.', intro: 'Der Schlund beginnt dort, wo Kiras Sonden verstummten. Strömungen ziehen nach unten, und der Gesang der Wale wird leiser. Ysra sagt, hier hört man zum ersten Mal die Wiege.', from: 6 },
  { key: 'zone4', name: 'Der Abgrund', lore: 'Dort leuchtet nur noch die Brutmutter.', intro: 'Der Abgrund gehört der Brutmutter. Unter ihm schläft Vhaal, und Kor’thal hält den Riss zu. Hier unten ist jeder Schritt eine Frage an die Uralten.', from: 10 },
]
export const zoneOf = (depth: number): Zone => [...ZONES].reverse().find((z) => depth >= z.from) ?? ZONES[0]

/** Wie man jeder Mechanik begegnet (kurz und konkret, für den Moment der Entscheidung). */
export const MECH_TIP: Record<Mech, string> = {
  panzer: 'Schwere Schiffe wirken voll, leichte kaum. Der Sonar-Puls des Sehers hebt die Panzerung auf.',
  larven: 'Larven treffen den Heiler. „Fokus Larven“ des Schadens-Platzes schaltet sie aus.',
  gift: 'Das Gift trifft alle. Dauerheilung oder das Störfeld des Sehers halten die Gruppe oben.',
  wut: 'Ab Runde 6 trifft der Gegner doppelt so hart. Früh fertig werden oder Störfeld und Sonar-Puls nutzen.',
  regen: 'Er heilt sich jede Runde. Nur hoher Schaden zählt: Schwachstelle und Sternenstoß helfen.',
  doppel: 'Zwei Plätze werden zugleich getroffen. Schildwall und Schildbarriere fangen das auf.',
}
/** Was der Gegner vorhat, Runde für Runde (Absichten, sichtbar vor dem Akt). */
export function foeIntent(act: ActDef): string[] {
  const out = [`Trifft jede Runde den Platz mit der meisten Aufmerksamkeit, Wächter ziehen sie an (${act.atk} Schaden je Treffer).`]
  if (act.mech.includes('larven')) out.push('Jede Runde greifen Larven den Heiler an.')
  if (act.mech.includes('doppel')) out.push('Trifft zusätzlich einen zweiten Platz mit 60 % Schaden.')
  if (act.mech.includes('gift')) out.push('Giftnebel: Alle verlieren jede Runde 2 % Hülle.')
  if (act.mech.includes('regen')) out.push('Heilt jede Runde 5 % seiner Lebenskraft.')
  if (act.mech.includes('wut')) out.push(`Ab Runde ${WUT_ROUND} tobt er: doppelter Schaden.`)
  if (act.mech.includes('panzer')) out.push('Panzerphase: Leichte Schiffe wirken nur zu 30 %.')
  if (act.phase) out.push('Zweite Phase: Unter der Hälfte seiner Lebenskraft schlägt er 15 % härter.')
  return out
}
export const FX_NAME: Record<string, string> = {
  schildwall: 'Schildwall: Schaden verhindert', barriere: 'Schildbarriere: Schaden abgefangen', kuppel: 'Schildkuppel: Schaden abgefangen',
  rueckzug: 'Rückzug: Plätze gerettet', schwaeche: 'Entdeckte Schwäche: Zusatzschaden', sternenstoss: 'Sternenstoß: Zusatzschaden',
  larvenfokus: 'Fokus Larven: Larvenschaden verhindert', stoerfeld: 'Störfeld: Giftschaden verhindert',
  dauerheilung: 'Dauerheilung: Hülle geheilt', notfall: 'Notfallreparatur: Hülle geheilt', lebensstrom: 'Lebensstrom: Hülle geheilt',
}
/** Warum der Akt verloren ging und was man ändern kann. */
export function lossTip(act: ActDef, r: ActResult): string {
  const left = r.bossHpLeft / Math.max(1, act.hp)
  const dead = !r.slots.some((s) => s.alive)
  if (dead && act.mech.includes('wut') && r.rounds >= WUT_ROUND) return 'Die Wut ab Runde 6 hat euch erwischt. Störfeld oder Sonar-Puls (Seher) schieben sie hinaus, schneller Schaden beendet den Kampf davor.'
  if (dead && act.mech.includes('gift')) return 'Das Gift hat die Gruppe zermürbt. Dauerheilung oder Störfeld halten sie länger oben.'
  if (dead && act.mech.includes('larven')) return 'Die Larven haben den Heiler ausgeschaltet. Ein Schadens-Platz mit „Fokus Larven“ nimmt ihnen den Druck.'
  if (dead) return 'Die Gruppe fiel vor dem Gegner. Schildwall, Provokation und die Schildkuppel (Wächter) lenken Treffer auf den Stärksten.'
  if (left > 0.5) return 'Nach 8 Runden war der Gegner kaum angekratzt. Mehr Schaden: Fokus-Karten, Sternenstoß in Runde 2, Schwachstelle. Eine stärkere Flotte hilft auch.'
  return 'Der Gegner stand nur knapp. Ein anderer Befehl, ein früherer Sonar-Puls oder Sternenstoß reichen oft.'
}
/** Beispiel und Einsatz je Karte (für den Moment der Entscheidung). */
export const CARD_USE: Record<string, string> = {
  provokation: 'Gut, wenn Heiler oder Schaden schwach sind: Alle Treffer landen bei dir. Beispiel: Bei 260 Schaden je Treffer trägst du ihn allein, die anderen bleiben heil.',
  schildwall: 'Gut gegen harte Treffer (ab etwa 280 Schaden). Beispiel: Bei 300 Schaden je Treffer sparst du 90 Hülle pro Runde.',
  rammen: 'Für kurze Kämpfe: Mehr Schaden, dafür ziehst du mehr Aufmerksamkeit an. Beispiel: Gegen Gegner mit Regeneration beendet es den Kampf früher.',
  dauerheilung: 'Gut gegen Gift und Larven, weil der Schaden alle trifft. Beispiel: Bei 1000 Hülle heilt jeder Platz 60 pro Runde.',
  notfall: 'Gut gegen einzelne harte Treffer: Der Schwächste bekommt 20 % zurück. Beispiel: Fällt der Wächter auf 40 %, steht er in der nächsten Runde bei 60 %.',
  barriere: 'Gut gegen Doppelschlag: Jeder zweite Treffer (Runde 2, 4, 6, 8) prallt ab.',
  boss: 'Die sichere Wahl: Mehr Schaden auf den Gegner. Beispiel: Aus 150 Schaden je Runde werden 165.',
  larven: 'Nur gegen Brutlarven sinnvoll: Der Heiler bleibt verschont, dafür fehlen dir 20 % Schaden.',
  allin: 'Für starke Gruppen mit Heiler: Viel Schaden, aber du fällst schneller. Beispiel: 150 Schaden werden 210, du erleidest 30 % mehr.',
  schwachstelle: 'Fast immer gut: Ab Runde 2 nimmt der Gegner 40 % mehr Schaden von allen.',
  stoerfeld: 'Gegen Wut und Giftnebel: Die Wut kommt in Runde 9 statt 6, das Gift wirkt nur halb.',
  rueckzug: 'Versicherung für riskante Akte: Der erste fallende Platz kehrt mit 20 % Hülle zurück.',
}
/** Was die Rolle tut, mit Beispiel (Start-Ansicht). */
export const ROLE_INFO: Record<Role, { job: string; example: string }> = {
  waechter: { job: 'Hält die Treffer des Gegners aus.', example: 'Beispiel: Mit „Provokation“ trifft jeder Schlag dich, nicht den schwachen Heiler.' },
  heiler: { job: 'Hält die Gruppe am Leben.', example: 'Beispiel: Gegen Giftnebel gleicht „Dauerheilung“ den Schaden an allen aus.' },
  schaden: { job: 'Erledigt den Gegner, bevor die Wut kommt.', example: 'Beispiel: Der Sternenstoß in Runde 2 bringt den dreifachen Schaden auf einmal.' },
  seher: { job: 'Deckt Schwächen auf und schwächt die Mechaniken des Gegners.', example: 'Beispiel: Der Sonar-Puls hebt die Panzerphase auf, dann wirken auch leichte Schiffe voll.' },
}
/** Belohnung für eine Tiefe, gerechnet aus der Belohnung der Tiefe und der bisher besten Tiefe (Server und Vorschau teilen sich das). */
export function diveRewardFor(rw: { chronit: number; marken: number; titel: string | null }, depth: number, best: number): { chronit: number; marken: number; titel: string | null; first: boolean; best: boolean } {
  const isBest = depth > best
  return { chronit: isBest ? rw.chronit : 0, marken: isBest || depth === best ? rw.marken : Math.max(1, Math.floor(rw.marken / 3)), titel: isBest ? rw.titel : null, first: isBest, best: isBest }
}
/** Vorschau: Belohnung der nächsten Tiefen bei einem Sieg (ohne Zeichen, die sind zufällig). */
export function diveRewardPreview(best: number, count = 3): { depth: number; marken: number; chronit: number; titel: string | null; acts: number }[] {
  return Array.from({ length: count }, (_, i) => { const depth = best + 1 + i; const r = diveRewardFor({ chronit: diveChronit(depth), marken: diveMarken(depth), titel: DIVE_TITLES.find((x) => x.depth === depth)?.titel ?? null }, depth, best); return { depth, marken: r.marken, chronit: r.chronit, titel: r.titel, acts: diveActCount(depth) } })
}
/** Autopilot-Prognose für die Vorschau: wie weit käme die Gruppe ohne eigene Befehle? */
export function forecast(def: DiveDef, party: Slot[]): { won: boolean; reached: number; total: number } {
  const r = playDive(def, party)
  return { won: r.won, reached: r.won ? def.acts.length : r.reachedAct, total: def.acts.length }
}

// ── Ereignisse zwischen den Akten ──
/** foeHp / foeAtk: Faktor auf Lebenskraft / Schaden des nächsten Gegners. */
export interface EventEffect { heal?: number; hullCost?: number; foeHp?: number; foeAtk?: number; recharge?: boolean }
export interface EventOption { key: string; name: string; desc: string; fx: EventEffect }
export interface RiftEvent { key: string; name: string; text: string; options: [EventOption, EventOption] }
export const RIFT_EVENTS: RiftEvent[] = [
  { key: 'wrack', name: 'Wrack im Strom', text: 'Ein altes Schiff treibt vorbei, mit Sternenfahrer-Zeichen am Rumpf. Vielleicht war es einer von Iria Calvanes Begleitern. Noch ist etwas daran zu holen.', options: [
    { key: 'a', name: 'Ersatzteile bergen', desc: 'Alle +20 % Hülle.', fx: { heal: 0.2 } },
    { key: 'b', name: 'Waffen ausbauen', desc: 'Der nächste Gegner hat 10 % weniger Lebenskraft, alle verlieren 10 % Hülle.', fx: { foeHp: 0.9, hullCost: 0.1 } }] },
  { key: 'stimme', name: 'Stimme im Rauschen', text: 'Ein Ruf aus der Tiefe. Drei Töne, dann Pause: das Rufzeichen von Vorrh-12. Er klingt vertraut und ist es nicht.', options: [
    { key: 'a', name: 'Ruhe bewahren', desc: 'Alle +15 % Hülle.', fx: { heal: 0.15 } },
    { key: 'b', name: 'Dem Ruf folgen', desc: 'Alle Fähigkeiten laden sich sofort auf, alle verlieren 15 % Hülle.', fx: { recharge: true, hullCost: 0.15 } }] },
  { key: 'nest', name: 'Verlassenes Brutnest', text: 'Leere Kammern, noch warm. Die Brutwächter sind fort, als hätte Vhaal im Schlaf gerufen. Etwas ist gerade erst gegangen.', options: [
    { key: 'a', name: 'Vorsichtig umgehen', desc: 'Alle +10 % Hülle.', fx: { heal: 0.1 } },
    { key: 'b', name: 'Das Nest ausräuchern', desc: 'Der nächste Gegner hat 15 % weniger Lebenskraft, alle verlieren 10 % Hülle.', fx: { foeHp: 0.85, hullCost: 0.1 } }] },
  { key: 'strom', name: 'Strömung im Riss', text: 'Eine Strömung zieht die Gruppe seitwärts. Kira Vell liest die Werte ab: Sie führt entweder in ruhiges Wasser oder dicht an den Gegner heran.', options: [
    { key: 'a', name: 'Ruhiges Wasser suchen', desc: 'Alle +12 % Hülle.', fx: { heal: 0.12 } },
    { key: 'b', name: 'Die Strömung nutzen', desc: 'Der nächste Gegner schlägt 15 % schwächer zu, alle verlieren 12 % Hülle.', fx: { foeAtk: 0.85, hullCost: 0.12 } }] },
  { key: 'bake', name: 'Sternenfahrer-Bake', text: 'Eine Bake blinkt im alten Takt der Sternenfahrer. Brak Dunn sagt, sie sei noch an, weil niemand sie abgeschaltet hat. Ein Handgriff genügt.', options: [
    { key: 'a', name: 'Bake sichern', desc: 'Alle +15 % Hülle.', fx: { heal: 0.15 } },
    { key: 'b', name: 'Bake überladen', desc: 'Alle Fähigkeiten laden sich auf, der nächste Gegner schlägt 10 % schwächer zu, alle verlieren 10 % Hülle.', fx: { recharge: true, foeAtk: 0.9, hullCost: 0.1 } }] },
  { key: 'schrein', name: 'Vergessener Schrein', text: 'Zwischen den Wänden steht ein Schrein der Ersten Flotte. Wer etwas opfert, bekommt etwas zurück. Tamsin Oru zögert. Sie sagt, es klinge nach einem Handel.', options: [
    { key: 'a', name: 'Still gedenken', desc: 'Alle +10 % Hülle.', fx: { heal: 0.1 } },
    { key: 'b', name: 'Ein Opfer bringen', desc: 'Der nächste Gegner hat 20 % weniger Lebenskraft, alle verlieren 20 % Hülle.', fx: { foeHp: 0.8, hullCost: 0.2 } }] },
  { key: 'flotte', name: 'Funkspruch der Zweiten Flotte', text: 'Ein Funkspruch bricht durch das Rauschen: „Haltet die Linie.“ Admiral Karns Stimme, Jahre alt. Niemand weiß, ob er noch antwortet.', options: [
    { key: 'a', name: 'Antworten', desc: 'Alle +18 % Hülle.', fx: { heal: 0.18 } },
    { key: 'b', name: 'Stillhalten und lauschen', desc: 'Der nächste Gegner schlägt 20 % schwächer zu, alle verlieren 15 % Hülle.', fx: { foeAtk: 0.8, hullCost: 0.15 } }] },
]
RIFT_EVENTS.push(...RIFT_EVENTS_R7)
const hash32 = (n: number) => { let x = (n ^ 0x9e3779b9) >>> 0; x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0; x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0; return (x ^ (x >>> 16)) >>> 0 }
/** Welches Ereignis nach Akt `actIdx` wartet (festgelegt durch Start und Akt, ohne Zufall zur Laufzeit). */
export const eventFor = (startedAt: number, actIdx: number): RiftEvent => RIFT_EVENTS[hash32(Math.floor(startedAt / 1000) + actIdx * 7919) % RIFT_EVENTS.length]
export const eventOption = (ev: RiftEvent, opt?: string | null): EventOption => ev.options.find((o) => o.key === opt) ?? ev.options[0]
/** Wendet eine Antwort an: verändert Hülle der Gruppe, Lebenskraft des nächsten Gegners und die verbrauchten Fähigkeiten. Schlüsselloser Aufruf wählt die sichere Antwort. */
export function applyEvent(slots: Slot[], act: ActDef, used: Role[], o: EventOption): { slots: Slot[]; act: ActDef; used: Role[] } {
  const f = o.fx
  const ns = slots.map((s) => {
    let hull = s.hull
    if (f.heal) hull = Math.min(s.maxHull, hull + s.maxHull * f.heal)
    if (f.hullCost) hull = Math.max(1, hull - s.maxHull * f.hullCost)
    return { ...s, hull: Math.round(hull) }
  })
  const na = { ...act, ...(f.foeHp ? { hp: Math.round(act.hp * f.foeHp) } : {}), ...(f.foeAtk ? { atk: Math.round(act.atk * f.foeAtk) } : {}) }
  return { slots: ns, act: na, used: f.recharge ? [] : used }
}
