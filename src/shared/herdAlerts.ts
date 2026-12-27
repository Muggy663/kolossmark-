// Herden-Alarm: Angriffe auf Herdenmitglieder, die alle Mitglieder sehen und abfangen oder verstärken können.
import { planToField } from './fields'
import { fleetPos } from './missions'
import { SHIP_KEYS, UNITS, emptyShips, type Ships } from './units'
import type { Vec } from './world'

/** Kompakte Warnung unter herds/{id}/alerts/{Angriffsflotte}. Nur Größenklasse, keine genauen Zahlen. */
export interface HerdAlert {
  fleetId: string
  /** UID des Angegriffenen und Art des Ziels. */
  victim: string; victimName: string; kind: 'player' | 'outpost'
  /** Ziel für die Verstärkung: Spieler-UID oder Außenposten-ID (fehlt bei alten Alarmen, dann gilt victim). */
  target?: string
  attackerName: string
  /** Größenklasse 0 bis 3 (klein, mittel, groß, gewaltig). */
  size: number
  from: Vec; point: Vec
  launchAt: number; arriveAt: number
  /** Gemeinsamer Herdenangriff: so viele Flotten haben sich angeschlossen. */
  joined?: number
  /** So oft wurde die Flotte schon abgefangen. */
  intercepted?: number
  /** Nur Flüge im Seraph-System lassen sich abfangen. */
  interceptable: boolean
  createdAt: number
}

export const SIZE_LABEL = ['klein', 'mittel', 'groß', 'gewaltig'] as const
/** Grenzen der Größenklassen in Schiffen. */
export const SIZE_STEPS = [20, 100, 500]
export const alertSize = (units: number): number => SIZE_STEPS.filter((s) => units >= s).length
/** Der Server verlangt dieselbe Reserve beim Abfangen (Ankunft vor Einschlag minus 20 s). */
export const INTERCEPT_MARGIN_MS = 20_000
/** Verstärkung soll mindestens so früh ankommen, damit sie beim Einschlag schon mitkämpft. */
export const REINFORCE_MARGIN_MS = 10_000
/** Mindestgröße einer Flotte, damit ein Abfangsieg in die Statistik zählt (gegen Selbstabschüsse mit Zweitkonten). */
export const INTERCEPT_STAT_MIN_UNITS = 5
/** Mindestabstand zwischen zwei Herden-Pushes. */
export const ALERT_PUSH_GAP_MS = 3 * 60_000

/** Ziel für launchFleet(defend): Außenposten haben eine eigene ID, ältere Alarme nur die UID des Besitzers. */
export const reinforceTarget = (a: Pick<HerdAlert, 'victim' | 'target'>): string => a.target || a.victim
export const alertActive = (a: HerdAlert, now: number) => a.arriveAt > now

/** Aktive Alarme, die nicht dich selbst betreffen, nach Einschlag sortiert. */
export function activeAlerts(list: HerdAlert[], now: number): HerdAlert[] {
  return list.filter((a) => alertActive(a, now)).sort((a, b) => a.arriveAt - b.arriveAt)
}

/** Position der Angriffsflotte zur Zeit t (geradliniger Hinflug). */
export function attackerPos(a: Pick<HerdAlert, 'from' | 'point' | 'launchAt' | 'arriveAt'>, t: number): Vec {
  return fleetPos({ launchAt: a.launchAt, arriveAt: a.arriveAt, returnAt: null, point: a.point, status: 'outbound', from: a.from }, null, t).pos
}

/** Ankunft einer Abfangflotte (gleiche Rechnung wie der Server). */
export function interceptPlan(a: HerdAlert, myPos: Vec, now: number, speed: number): { arriveAt: number; point: Vec } | null {
  if (!a.interceptable) return null
  return planToField(myPos, now, speed, (t) => attackerPos(a, t))
}
export const canInterceptInTime = (a: Pick<HerdAlert, 'arriveAt'>, myArriveAt: number | null) =>
  myArriveAt !== null && myArriveAt <= a.arriveAt - INTERCEPT_MARGIN_MS
export const canReinforceInTime = (a: Pick<HerdAlert, 'arriveAt'>, myArriveAt: number | null) =>
  myArriveAt !== null && myArriveAt <= a.arriveAt - REINFORCE_MARGIN_MS

/** Differenz zwischen Einschlag und eigener Ankunft (positiv: rechtzeitig). */
export const slackMs = (a: Pick<HerdAlert, 'arriveAt'>, myArriveAt: number) => a.arriveAt - myArriveAt

/**
 * Vorauswahl: so viele Schiffstypen wie möglich (schnellste zuerst), solange die Flotte noch rechtzeitig ankommt.
 * `ok` prüft eine Auswahl (z. B. Ankunft vor Einschlag). Späher fliegen nie mit. Leer, wenn schon die schnellste Art zu spät kommt.
 */
export function pickFastest(avail: Partial<Ships>, ok: (s: Ships) => boolean): Ships {
  const keys = SHIP_KEYS.filter((k) => k !== 'spaeher' && (UNITS[k].attack ?? 0) >= 5 && (avail[k] ?? 0) > 0).sort((a, b) => (UNITS[b].speed ?? 0) - (UNITS[a].speed ?? 0))
  let best = emptyShips()
  const cur = emptyShips()
  for (const k of keys) {
    cur[k] = Math.floor(avail[k] ?? 0)
    if (!ok({ ...cur })) break
    best = { ...cur }
  }
  return best
}
