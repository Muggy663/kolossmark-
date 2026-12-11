import { initializeApp } from 'firebase-admin/app'
import { getFirestore, type Transaction } from 'firebase-admin/firestore'
import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { setGlobalOptions } from 'firebase-functions/v2'
import {
  generateSystem, makePlayerColossus, WORLD_ID, WORLD_SEED, type Colossus,
} from '../../src/shared/world'
import {
  newPlayerState, resolve, startBuild, BUILDING_KEYS,
  type BuildingKey, type PlayerState,
} from '../../src/shared/economy'

initializeApp()
const db = getFirestore()
setGlobalOptions({ region: 'europe-west3', maxInstances: 10 })

const { belts } = generateSystem(WORLD_SEED)
const worldRef = db.doc(`world/${WORLD_ID}`)
const colossusRef = (uid: string) => worldRef.collection('colossi').doc(uid)
const playerRef = (uid: string) => db.doc(`players/${uid}`)

function requireAuth(req: CallableRequest): string {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Bitte zuerst anmelden.')
  return req.auth.uid
}

const NAME_RE = /^[A-Za-z0-9ÄÖÜäöüß _-]{3,20}$/

/** Spieler betritt die Welt: Name reservieren, Koloss erzeugen, Startzustand anlegen. */
export const joinWorld = onCall(async (req) => {
  const uid = requireAuth(req)
  const name = String(req.data?.name ?? '').trim()
  const colossusName = String(req.data?.colossusName ?? '').trim()
  if (!NAME_RE.test(name)) throw new HttpsError('invalid-argument', 'Name: 3–20 Zeichen, Buchstaben, Ziffern, Leerzeichen, _ oder -.')
  if (!NAME_RE.test(colossusName)) throw new HttpsError('invalid-argument', 'Kolossname: 3–20 Zeichen, Buchstaben, Ziffern, Leerzeichen, _ oder -.')

  const nameRef = db.doc(`names/${name.toLowerCase()}`)
  await db.runTransaction(async (tx: Transaction) => {
    const [player, nameDoc, world] = await Promise.all([tx.get(playerRef(uid)), tx.get(nameRef), tx.get(worldRef)])
    if (player.exists) throw new HttpsError('already-exists', 'Du bist dieser Welt bereits beigetreten.')
    if (nameDoc.exists) throw new HttpsError('already-exists', 'Dieser Name ist vergeben.')

    const index = (world.data()?.playerCount ?? 0) as number
    const now = Date.now()
    const colossus = makePlayerColossus(index, uid, colossusName, name)
    tx.set(worldRef, { playerCount: index + 1, seed: WORLD_SEED }, { merge: true })
    tx.set(nameRef, { uid })
    tx.set(colossusRef(uid), colossus)
    tx.set(playerRef(uid), { name, colossusId: uid, ...newPlayerState(now) })
  })
  return { ok: true }
})

async function loadAndResolve(tx: Transaction, uid: string, now: number) {
  const [p, c] = await Promise.all([tx.get(playerRef(uid)), tx.get(colossusRef(uid))])
  if (!p.exists || !c.exists) throw new HttpsError('failed-precondition', 'Kein Spielstand vorhanden.')
  const state = p.data() as PlayerState
  return resolve(state, c.data() as Colossus, belts, now)
}

function stateFields(s: PlayerState) {
  return { res: s.res, buildings: s.buildings, queue: s.queue, lastUpdate: s.lastUpdate }
}

/** Bringt den Spielstand auf den aktuellen Zeitpunkt (z. B. nach Bauende). */
export const sync = onCall(async (req) => {
  const uid = requireAuth(req)
  await db.runTransaction(async (tx) => {
    const s = await loadAndResolve(tx, uid, Date.now())
    tx.update(playerRef(uid), stateFields(s))
  })
  return { ok: true }
})

/** Startet den Ausbau eines Gebäudes. */
export const build = onCall(async (req) => {
  const uid = requireAuth(req)
  const b = String(req.data?.building ?? '') as BuildingKey
  if (!BUILDING_KEYS.includes(b)) throw new HttpsError('invalid-argument', 'Unbekanntes Gebäude.')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const s = await loadAndResolve(tx, uid, now)
    const r = startBuild(s, b, now)
    if (r === 'busy') throw new HttpsError('failed-precondition', 'Es wird bereits gebaut.')
    if (r === 'resources') throw new HttpsError('failed-precondition', 'Nicht genug Rohstoffe.')
    if (r === 'unknown') throw new HttpsError('invalid-argument', 'Unbekanntes Gebäude.')
    tx.update(playerRef(uid), stateFields(r))
  })
  return { ok: true }
})
