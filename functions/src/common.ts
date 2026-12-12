// Gemeinsame Helfer für alle Cloud Functions.
import { initializeApp, getApps } from 'firebase-admin/app'
import { getFirestore, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { generateSystem, WORLD_ID, WORLD_SEED, type Colossus } from '../../src/shared/world'
import { resolve, type PlayerState } from '../../src/shared/economy'
import type { Herd } from '../../src/shared/herds'
import type { DailyState } from '../../src/shared/daily'

if (!getApps().length) initializeApp()
export const db = getFirestore()

export const system = generateSystem(WORLD_SEED)
export const belts = system.belts
export const worldRef = db.doc(`world/${WORLD_ID}`)
export const colossusRef = (uid: string) => worldRef.collection('colossi').doc(uid)
export const playerRef = (uid: string) => db.doc(`players/${uid}`)
export const herdRef = (id: string) => db.doc(`herds/${id}`)

export type PlayerDoc = PlayerState & {
  name: string; colossusId: string; protectedUntil?: number; herdId?: string | null
  session?: { id: string; at: number; device: string } | null
  daily?: DailyState | null
  quests?: string[]
  shieldUntil?: number
  shieldCooldownUntil?: number
}

/** Nur das zuletzt angemeldete Gerät darf handeln. Ohne registrierte Sitzung (z. B. Tests) keine Prüfung. */
export function checkSession(doc: PlayerDoc, req: CallableRequest) {
  const active = doc.session?.id
  if (active && req.data?.session !== active) {
    throw new HttpsError('failed-precondition', 'SESSION: Du spielst gerade auf einem anderen Gerät.')
  }
}

export function requireAuth(req: CallableRequest): string {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Bitte zuerst anmelden.')
  return req.auth.uid
}

export function stateFields(s: PlayerState) {
  return {
    res: s.res, buildings: s.buildings, queue: s.queue, ships: s.ships, defense: s.defense,
    unitQueue: s.unitQueue, genes: s.genes, research: s.research, goods: s.goods, chronit: s.chronit, cloakedSince: s.cloakedSince ?? null, lastUpdate: s.lastUpdate,
  }
}

/** Kolosse der übrigen Herdenmitglieder (für die Schwarmresonanz). */
async function loadAllies(tx: Transaction, uid: string, herdId: string | null | undefined): Promise<Colossus[]> {
  if (!herdId) return []
  const h = await tx.get(herdRef(herdId))
  const members = ((h.data() as Herd | undefined)?.members ?? []).filter((m) => m !== uid)
  if (!members.length) return []
  const snaps = await tx.getAll(...members.map((m) => colossusRef(m)))
  return snaps.filter((s) => s.exists).map((s) => s.data() as Colossus)
}

/**
 * Lädt einen Spieler und bringt seinen Stand auf `now`. Nur Lesezugriffe (vor allen Schreibzugriffen aufrufen).
 * Mit `req` wird geprüft, dass die Aktion vom aktuell aktiven Gerät kommt.
 */
export async function loadPlayer(tx: Transaction, uid: string, now: number, req?: CallableRequest) {
  const [p, c] = await Promise.all([tx.get(playerRef(uid)), tx.get(colossusRef(uid))])
  if (!p.exists || !c.exists) throw new HttpsError('failed-precondition', 'Kein Spielstand vorhanden.')
  const doc = p.data() as PlayerDoc
  if (req) checkSession(doc, req)
  const colossus = c.data() as Colossus
  const allies = await loadAllies(tx, uid, doc.herdId)
  return { doc, colossus, allies, state: resolve(doc, colossus, belts, now, allies) }
}
