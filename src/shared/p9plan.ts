// Planung und Vormerkliste (v0.105, Paket p9): „Was kann ich in X Stunden bauen?“, Nachtliste und Zeitpunkt „Lager voll“.
// Reine Rechnung auf Basis des Spielstands. Die Produktion wird ohne Gürtelbonus und Resonanz geschätzt (vorsichtig).
import {
  BUILDINGS, BUILDING_KEYS, BUILDING_UNLOCK, NIGHT_PLAN_MAX, NEWBIE_BOOST, RESOURCE_KEYS, baseProduction, buildTime, buildingCap, capacity, cloneState, cost, missingRequirement, plannedLevel, startNight,
  type BuildingKey, type PlayerState, type Resources,
} from './economy'
import { HOUR } from './world'
import { productionMult, resGeneMult, emptyGenes } from './genome'
import { relicProd, relicBuild } from './relics'
import { rebirthMult } from './evolution'
import { colonyTotal } from './colonies'
import { herzMarken } from './herzgate'
import { specProd } from './p9branch'

/** Auswahl der Planungsfenster in Stunden. */
export const PLAN_HOURS = [2, 4, 8, 12] as const
export const PLAN_MAX_STEPS = 8

/** Geschätzte Produktion je Stunde (ohne Gürtelbonus, Resonanz und Sturm). */
export function hourlyRates(s: PlayerState, at = s.lastUpdate): Resources {
  const base = baseProduction(s.buildings)
  const genes = s.genes ?? emptyGenes()
  const gene = productionMult(genes) * relicProd(s.relics) * rebirthMult(s.rebirths) * specProd(s.spec) * (at < (s.boostUntil ?? 0) ? NEWBIE_BOOST : 1)
  const col = colonyTotal(s.colonies)
  const out: Resources = { erz: 0, kristall: 0, plasma: 0 }
  for (const k of RESOURCE_KEYS) out[k] = base[k] * gene * resGeneMult(genes, k) + (s.cloakedSince ? 0 : col[k])
  return out
}

/**
 * Zeitpunkt, an dem das erste Lager voll läuft (Rohstoff erreicht die Kapazität). 0, wenn schon voll,
 * nichts produziert wird oder es länger als 7 Tage dauert. Wird beim Speichern des Spielstands berechnet.
 */
export function storageFullAt(s: PlayerState): number {
  const cap = capacity(s.buildings.lager)
  const r = hourlyRates(s)
  let best = Infinity
  for (const k of RESOURCE_KEYS) {
    if (s.res[k] >= cap) return 0
    if (r[k] <= 0) continue
    best = Math.min(best, (cap - s.res[k]) / r[k])
  }
  if (!Number.isFinite(best) || best > 7 * 24) return 0
  return Math.round(s.lastUpdate + best * HOUR)
}

/** Zusatzfelder, die mit dem Spielstand gespeichert werden (Nachtliste, Zweig, Zeitpunkt „Lager voll“). */
export function p9Fields(s: PlayerState) {
  return { nightPlan: s.nightPlan ?? [], ...(s.spec ? { spec: s.spec } : {}), fullAt: storageFullAt(s) }
}

// ───────── Planer ─────────
export interface PlanStep { building: BuildingKey; level: number; cost: Resources; startH: number; endH: number; durH: number }
export interface BuildPlan { hours: number; steps: PlanStep[]; /** Rohstoffe am Ende des Fensters (geschätzt). */ left: Resources }
const PRODUCERS: BuildingKey[] = ['erzbohrer', 'kristallsieb', 'plasmazapfer']
const classOf = (b: BuildingKey) => (PRODUCERS.includes(b) ? 0 : b === 'lager' ? 1 : b === 'nervenzentrum' ? 3 : 2)

/** Darf diese Stufe geplant werden? (Freischaltung, Grenze, Voraussetzung, kein Marken-Ausbau.) */
function plannable(s: PlayerState, b: BuildingKey, level: number): boolean {
  if (!BUILDINGS[b]) return false
  if (s.buildings.nervenzentrum < (BUILDING_UNLOCK[b] ?? 0)) return false
  if (level > buildingCap(b, s.buildings.nervenzentrum)) return false
  if (b === 'nervenzentrum' && herzMarken(level) > 0) return false
  return !missingRequirement(s, b, level)
}

/**
 * Welche Ausbauten sind in `hours` Stunden machbar? Ein Bauplatz, nacheinander. Zuerst Förderung, dann Lager, dann der Rest;
 * unter gleich guten zuerst das Günstigste. Wartet die Rechnung auf Rohstoffe, steht der Beginn entsprechend später.
 * Nur Aufträge, die innerhalb des Fensters fertig werden. Laufende und wartende Bauten zählen mit.
 */
export function planBuilds(state: PlayerState, hours: number, now: number): BuildPlan {
  const horizon = Math.max(0, hours)
  const sim = cloneState(state)
  const res: Resources = { ...sim.res }
  let tRes = 0
  const cap = () => capacity(sim.buildings.lager)
  let rate = hourlyRates(sim, now)
  const advance = (to: number) => {
    const dt = Math.max(0, to - tRes)
    for (const k of RESOURCE_KEYS) res[k] = res[k] >= cap() ? res[k] : Math.min(cap(), res[k] + rate[k] * dt)
    tRes = Math.max(tRes, to)
  }
  const finish = (b: BuildingKey, level: number) => { sim.buildings[b] = Math.max(sim.buildings[b], level); rate = hourlyRates(sim, now) }
  // Laufender Bau und bezahlte Warteschlange stehen schon fest
  let slotFree = 0
  const fixed = [sim.queue, sim.queue2].filter((q): q is NonNullable<typeof q> => !!q).sort((a, b) => a.finishAt - b.finishAt)
  for (const q of fixed) {
    const at = Math.max(0, (q.finishAt - now) / HOUR)
    if (at <= horizon) { advance(at); finish(q.building, q.level) }
    if (q === sim.queue) slotFree = Math.max(slotFree, at)
  }
  for (const q of sim.buildQueue ?? []) {
    const dur = (buildTime(q.building, q.level, sim.buildings.nervenzentrum, sim.genes) * relicBuild(sim.relics)) / HOUR
    slotFree += dur
    if (slotFree <= horizon) { advance(slotFree); finish(q.building, q.level) }
  }
  sim.queue = null; sim.queue2 = null; sim.buildQueue = []
  const steps: PlanStep[] = []
  for (let n = 0; n < PLAN_MAX_STEPS; n++) {
    type Cand = { b: BuildingKey; level: number; c: Resources; start: number; dur: number; end: number }
    const cands: Cand[] = []
    for (const b of BUILDING_KEYS) {
      const level = sim.buildings[b] + 1
      if (!plannable(sim, b, level)) continue
      const c = cost(b, level)
      const dur = (buildTime(b, level, sim.buildings.nervenzentrum, sim.genes) * relicBuild(sim.relics)) / HOUR
      // Wartezeit auf Rohstoffe ab dem Zeitpunkt, an dem der Bauplatz frei ist
      advance(slotFree)
      let wait = 0
      let ok = true
      for (const k of RESOURCE_KEYS) {
        const d = c[k] - res[k]
        if (d <= 0) continue
        if (c[k] > cap() || rate[k] <= 0) { ok = false; break }
        wait = Math.max(wait, d / rate[k])
      }
      if (!ok) continue
      const start = slotFree + wait
      if (start + dur > horizon + 1e-9) continue
      cands.push({ b, level, c, start, dur, end: start + dur })
    }
    if (!cands.length) break
    const soon = cands.filter((x) => x.start - slotFree < 0.25)
    const pool = soon.length ? soon : cands
    const pick = pool.sort((x, y) => (soon.length ? classOf(x.b) - classOf(y.b) || x.c.erz + x.c.kristall - y.c.erz - y.c.kristall : x.start - y.start))[0]
    advance(pick.start)
    for (const k of RESOURCE_KEYS) res[k] = Math.max(0, res[k] - pick.c[k])
    steps.push({ building: pick.b, level: pick.level, cost: pick.c, startH: pick.start, endH: pick.end, durH: pick.dur })
    advance(pick.end); finish(pick.b, pick.level)
    slotFree = pick.end
  }
  advance(horizon)
  return { hours: horizon, steps, left: { erz: Math.floor(res.erz), kristall: Math.floor(res.kristall), plasma: Math.floor(res.plasma) } }
}

// ───────── Nachtliste ─────────
export type NightError = 'unknown' | 'full' | 'cap' | 'locked' | 'marken'
/** Stufe, die ein neuer Eintrag für `b` bauen würde (laufende, wartende und vorgemerkte Aufträge zählen mit). */
export const nightLevel = (s: PlayerState, b: BuildingKey) => plannedLevel(s, b) + (s.nightPlan ?? []).filter((x) => x === b).length
/**
 * Merkt einen Ausbau vor (höchstens 3). Es wird nichts bezahlt: erst beim Start, wenn der Bauplatz frei ist und die Rohstoffe reichen.
 * Ist der Bauplatz sofort frei, startet der erste Eintrag gleich. Voraussetzungen werden erst beim Start geprüft (ein früherer Eintrag kann sie erfüllen).
 */
export function addNight(s: PlayerState, b: BuildingKey, now: number): PlayerState | NightError {
  if (!BUILDINGS[b]) return 'unknown'
  if ((s.nightPlan ?? []).length >= NIGHT_PLAN_MAX) return 'full'
  if (s.buildings.nervenzentrum < (BUILDING_UNLOCK[b] ?? 0)) return 'locked'
  const level = nightLevel(s, b)
  if (level > buildingCap(b, s.buildings.nervenzentrum)) return 'cap'
  if (b === 'nervenzentrum' && herzMarken(level) > 0) return 'marken'
  const n = cloneState(s)
  n.nightPlan = [...(n.nightPlan ?? []), b]
  if (!n.queue) startNight(n, now)
  return n
}
/** Streicht einen Eintrag samt späteren Einträgen desselben Gebäudes (sie bauen auf ihm auf). */
export function removeNight(s: PlayerState, i: number): PlayerState | 'none' {
  const plan = s.nightPlan ?? []
  const b = plan[i]
  if (!b) return 'none'
  const n = cloneState(s)
  n.nightPlan = plan.filter((x, j) => j < i || (x !== b && j > i))
  return n
}
export const NIGHT_ERRORS: Record<NightError | 'none', string> = {
  unknown: 'Unbekanntes Gebäude.', full: `Die Nachtliste ist voll (höchstens ${NIGHT_PLAN_MAX}).`, cap: 'Diese Stufe ist noch nicht erlaubt. Baue zuerst das Kolossherz aus.',
  locked: 'Dieses Gebäude schaltet erst ein höheres Kolossherz frei.', marken: 'Das Kolossherz kostet Tiefenmarken und lässt sich nicht vormerken.', none: 'Diesen Eintrag gibt es nicht mehr.',
}
