// Sammelangriff der Herde: Mitglieder sammeln Flotten am Koloss des Organisators und fliegen gemeinsam los.
import type { Ships } from './units'

/** Dauer des Sammelfensters (Stunden). */
export const RALLY_HOURS = [0.5, 1, 2, 4, 8]
/** Höchstens so viele Flotten (je Mitglied eine) in einem Sammelangriff. */
export const RALLY_MAX_FLEETS = 8
/** Uralte, auf die ein Sammelangriff geht (Herden-Uralte im Seraph-System). Dazu kommen wilde Kolosse. */
export const RALLY_BOSSES = ['urkoloss', 'sternfresser'] as const
/** Mindestflottenstärke (Anzahl Schiffe) je Beitrag. */
export const RALLY_MIN_SHIPS = 1
/** Ab so vielen Schiffen zählt ein Beitrag für das Herden-Wochenziel und das Saisonziel (verhindert Ein-Schiff-Sammelangriffe als Punktequelle). */
export const RALLY_GOAL_MIN_SHIPS = 10
export const rallyCounts = (ships: Partial<Ships> | null | undefined) =>
  Object.values(ships ?? {}).reduce<number>((a, n) => a + (Number(n) || 0), 0) >= RALLY_GOAL_MIN_SHIPS
/** Aufräumen: abgeschlossene Sammelangriffe bleiben so lange sichtbar (nach Einschlag). */
export const RALLY_KEEP_MS = 60 * 60_000

export interface RallyContrib {
  name: string
  ships: Partial<Ships>
  at: number
  /** Beim Einzahlen eingefrorene Werte der Flotte (Gene, Relikte, Ausrüstung …). */
  mults: { speed: number; hull: number; attack: number; shield: number; cargo: number }
}

export interface Rally {
  id: string
  herdId: string
  organizer: string
  organizerName: string
  target: string
  targetName: string
  targetKind: 'boss' | 'wild'
  createdAt: number
  /** Ende des Sammelfensters. */
  closesAt: number
  /** Nur solange offen gesetzt (für die Abfrage des Zeitplans), danach entfernt. */
  openUntil?: number
  status: 'open' | 'launched' | 'cancelled'
  contrib: Record<string, RallyContrib>
  /** Nach dem Start: gemeinsamer Einschlag. */
  arriveAt?: number
  leaderId?: string
  note?: string
}

/** Wie viele Schiffe liegen insgesamt im Sammelpunkt? */
export const rallyShipCount = (r: Pick<Rally, 'contrib'>) =>
  Object.values(r.contrib).reduce((a, c) => a + Object.values(c.ships).reduce((x, n) => x + (n ?? 0), 0), 0)

/** Darf der Sammelangriff jetzt starten (Frist abgelaufen)? */
export const rallyDue = (r: Pick<Rally, 'status' | 'closesAt'>, now: number) => r.status === 'open' && r.closesAt <= now

/** Einlagen ohne gelöschte Konten (deren Schiffe gibt es nicht zurück, ein Schreiben würde ein halbes Spielerdokument anlegen). */
export const liveContribs = <T>(contrib: Record<string, T>, gone: ReadonlySet<string>): Record<string, T> => Object.fromEntries(Object.entries(contrib).filter(([u]) => !gone.has(u)))

