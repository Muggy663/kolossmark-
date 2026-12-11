import { initializeApp } from 'firebase-admin/app'
import { getFirestore, type Transaction } from 'firebase-admin/firestore'
import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { setGlobalOptions } from 'firebase-functions/v2'
import * as logger from 'firebase-functions/logger'
import {
  generateSystem, makePlayerColossus, WORLD_ID, WORLD_SEED, type Colossus, type Vec,
} from '../../src/shared/world'
import {
  newPlayerState, resolve, startBuild, orderUnits, BUILDING_KEYS, RESOURCE_KEYS,
  type BuildingKey, type PlayerState, type Resources,
} from '../../src/shared/economy'
import {
  SHIP_KEYS, DEFENSE_KEYS, UNIT_KEYS, UNITS, fleetCargo, fleetSpeed, countUnits, emptyShips,
  type Ships, type UnitKey,
} from '../../src/shared/units'
import { simulate, plunder, hashSeed, type Army } from '../../src/shared/combat'
import {
  planFlight, planReturn, wildDefense, wildResources, PROTECTION_MS,
} from '../../src/shared/missions'

initializeApp()
const db = getFirestore()
setGlobalOptions({ region: 'europe-west3', maxInstances: 10 })

const system = generateSystem(WORLD_SEED)
const { belts } = system
const wildById = new Map(system.colossi.map((c) => [c.id, c]))
const worldRef = db.doc(`world/${WORLD_ID}`)
const colossusRef = (uid: string) => worldRef.collection('colossi').doc(uid)
const wildRef = (id: string) => worldRef.collection('wild').doc(id)
const playerRef = (uid: string) => db.doc(`players/${uid}`)
const fleets = db.collection('fleets')
const reports = db.collection('reports')

const MAX_FLEETS = 5

type PlayerDoc = PlayerState & { name: string; colossusId: string; protectedUntil?: number }

interface FleetDoc {
  owner: string
  ownerName: string
  target: string               // Spieler-UID oder Wild-ID
  targetKind: 'player' | 'wild'
  targetName: string
  ships: Ships
  speed: number
  launchAt: number
  arriveAt: number
  point: Vec
  status: 'outbound' | 'returning'
  returnAt: number | null
  loot: Resources | null
  nextAt: number
  reportId: string | null
}

function requireAuth(req: CallableRequest): string {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Bitte zuerst anmelden.')
  return req.auth.uid
}

const NAME_RE = /^[A-Za-z0-9ÄÖÜäöüß _-]{3,20}$/

function stateFields(s: PlayerState) {
  return {
    res: s.res, buildings: s.buildings, queue: s.queue, ships: s.ships, defense: s.defense,
    unitQueue: s.unitQueue, lastUpdate: s.lastUpdate,
  }
}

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
    const protectedUntil = now + PROTECTION_MS
    const colossus = makePlayerColossus(index, uid, colossusName, name)
    tx.set(worldRef, { playerCount: index + 1, seed: WORLD_SEED }, { merge: true })
    tx.set(nameRef, { uid })
    tx.set(colossusRef(uid), { ...colossus, protectedUntil })
    tx.set(playerRef(uid), { name, colossusId: uid, protectedUntil, ...newPlayerState(now) })
  })
  return { ok: true }
})

async function loadPlayer(tx: Transaction, uid: string, now: number) {
  const [p, c] = await Promise.all([tx.get(playerRef(uid)), tx.get(colossusRef(uid))])
  if (!p.exists || !c.exists) throw new HttpsError('failed-precondition', 'Kein Spielstand vorhanden.')
  const doc = p.data() as PlayerDoc
  const colossus = c.data() as Colossus
  return { doc, colossus, state: resolve(doc, colossus, belts, now) }
}

/** Startet den Ausbau eines Gebäudes. */
export const build = onCall(async (req) => {
  const uid = requireAuth(req)
  const b = String(req.data?.building ?? '') as BuildingKey
  if (!BUILDING_KEYS.includes(b)) throw new HttpsError('invalid-argument', 'Unbekanntes Gebäude.')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { state } = await loadPlayer(tx, uid, now)
    const r = startBuild(state, b, now)
    if (r === 'busy') throw new HttpsError('failed-precondition', 'Es wird bereits gebaut.')
    if (r === 'resources') throw new HttpsError('failed-precondition', 'Nicht genug Rohstoffe.')
    if (r === 'unknown') throw new HttpsError('invalid-argument', 'Unbekanntes Gebäude.')
    tx.update(playerRef(uid), stateFields(r))
  })
  return { ok: true }
})

const UNIT_ERRORS: Record<string, string> = {
  unknown: 'Unbekannte Einheit.',
  count: 'Ungültige Anzahl (1–500).',
  werft: 'Deine Brutwerft ist dafür zu klein.',
  resources: 'Nicht genug Rohstoffe.',
  queue: 'Die Zuchtschleife ist voll (max. 5 Aufträge).',
}

/** Gibt Schiffe oder Türme in der Brutwerft in Auftrag. */
export const buildUnits = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = String(req.data?.unit ?? '') as UnitKey
  const count = Number(req.data?.count)
  if (!UNIT_KEYS.includes(key)) throw new HttpsError('invalid-argument', UNIT_ERRORS.unknown)
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { state } = await loadPlayer(tx, uid, now)
    const r = orderUnits(state, key, count, now)
    if (typeof r === 'string') throw new HttpsError('failed-precondition', UNIT_ERRORS[r])
    tx.update(playerRef(uid), stateFields(r))
  })
  return { ok: true }
})

function parseShips(raw: unknown): Ships {
  const ships = emptyShips()
  const obj = (raw ?? {}) as Record<string, unknown>
  for (const k of SHIP_KEYS) {
    const n = Number(obj[k] ?? 0)
    if (!Number.isInteger(n) || n < 0 || n > 100_000) throw new HttpsError('invalid-argument', 'Ungültige Schiffsanzahl.')
    ships[k] = n
  }
  if (!countUnits(ships)) throw new HttpsError('invalid-argument', 'Wähle mindestens ein Schiff.')
  return ships
}

/** Schickt eine Flotte auf Abfangkurs zu einem Koloss. */
export const launchFleet = onCall(async (req) => {
  const uid = requireAuth(req)
  const targetId = String(req.data?.target ?? '')
  const ships = parseShips(req.data?.ships)
  if (targetId === uid) throw new HttpsError('invalid-argument', 'Du kannst deinen eigenen Koloss nicht angreifen.')

  const active = await fleets.where('owner', '==', uid).count().get()
  if (active.data().count >= MAX_FLEETS) throw new HttpsError('failed-precondition', `Maximal ${MAX_FLEETS} Flotten gleichzeitig.`)

  const fleetRef = fleets.doc()
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const wild = wildById.get(targetId)
    const targetCol = wild ? null : await tx.get(colossusRef(targetId))
    const { doc, colossus, state } = await loadPlayer(tx, uid, now)

    let target: Colossus
    if (wild) {
      target = wild
    } else {
      if (!targetCol?.exists) throw new HttpsError('not-found', 'Ziel nicht gefunden.')
      target = targetCol.data() as Colossus & { protectedUntil?: number }
      if (((target as { protectedUntil?: number }).protectedUntil ?? 0) > now) {
        throw new HttpsError('failed-precondition', 'Dieser Koloss steht noch unter Neulingsschutz.')
      }
    }

    for (const k of SHIP_KEYS) {
      if (ships[k] > state.ships[k]) throw new HttpsError('failed-precondition', `Nicht genug ${UNITS[k].name}.`)
    }
    const plan = planFlight(colossus, target, ships, now)
    if (!plan) throw new HttpsError('failed-precondition', 'Ziel ist innerhalb von 48 h nicht erreichbar.')

    for (const k of SHIP_KEYS) state.ships[k] -= ships[k]
    const fleet: FleetDoc = {
      owner: uid, ownerName: doc.name,
      target: targetId, targetKind: wild ? 'wild' : 'player', targetName: target.name,
      ships, speed: plan.speed, launchAt: now, arriveAt: plan.arriveAt, point: plan.point,
      status: 'outbound', returnAt: null, loot: null, nextAt: plan.arriveAt, reportId: null,
    }
    tx.set(fleetRef, fleet)
    const update: { [k: string]: object | number | null } = stateFields(state)
    // Wer andere Spieler angreift, verliert seinen Neulingsschutz
    if (!wild && (doc.protectedUntil ?? 0) > now) {
      update.protectedUntil = 0
      tx.update(colossusRef(uid), { protectedUntil: 0 })
    }
    tx.update(playerRef(uid), update)
  })
  return { ok: true, fleetId: fleetRef.id }
})

function armyOf(s: PlayerState): Army {
  const a: Army = {}
  for (const k of SHIP_KEYS) if (s.ships[k]) a[k] = s.ships[k]
  for (const k of DEFENSE_KEYS) if (s.defense[k]) a[k] = s.defense[k]
  return a
}

/** Löst ein fälliges Flottenereignis auf (Kampf oder Rückkehr). Idempotent. */
async function processFleet(fleetId: string) {
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const fSnap = await tx.get(fleets.doc(fleetId))
    if (!fSnap.exists) return
    const f = fSnap.data() as FleetDoc
    if (f.nextAt > now) return

    if (f.status === 'returning') {
      const { state } = await loadPlayer(tx, f.owner, now)
      for (const k of SHIP_KEYS) state.ships[k] += f.ships[k] ?? 0
      if (f.loot) for (const k of RESOURCE_KEYS) state.res[k] += f.loot[k]   // Beute darf das Lager überschreiten
      tx.update(playerRef(f.owner), stateFields(state))
      tx.delete(fSnap.ref)
      return
    }

    // Ankunft: Kampf
    const attackerCol = (await tx.get(colossusRef(f.owner))).data() as Colossus | undefined
    let defenderArmy: Army
    let defenderRes: Resources
    let defenderName = f.targetName
    let applyDefender: (end: Army, rebuilt: Army, loot: Resources) => void

    if (f.targetKind === 'wild') {
      const wild = wildById.get(f.target)!
      const wSnap = await tx.get(wildRef(f.target))
      const lastRaidAt = (wSnap.data()?.lastRaidAt as number | undefined) ?? 0
      defenderArmy = wildDefense(wild)
      defenderRes = wildResources(wild, lastRaidAt, f.arriveAt)
      applyDefender = (_end, _rebuilt, loot) => {
        const total = defenderRes.erz || 1
        const left = Math.max(0, 1 - loot.erz / total)
        const since = Math.min(f.arriveAt - lastRaidAt, 30 * 24 * 3_600_000)
        tx.set(wildRef(f.target), { lastRaidAt: f.arriveAt - since * left }, { merge: true })
      }
    } else {
      const d = await loadPlayer(tx, f.target, now)
      defenderName = `${d.colossus.name} (${d.doc.name})`
      defenderArmy = armyOf(d.state)
      defenderRes = d.state.res
      applyDefender = (end, rebuilt, loot) => {
        for (const k of SHIP_KEYS) d.state.ships[k] = end[k] ?? 0
        for (const k of DEFENSE_KEYS) d.state.defense[k] = (end[k] ?? 0) + (rebuilt[k] ?? 0)
        for (const k of RESOURCE_KEYS) d.state.res[k] = Math.max(0, d.state.res[k] - loot[k])
        tx.update(playerRef(f.target), stateFields(d.state))
      }
    }

    const battle = simulate({ ...f.ships }, defenderArmy, hashSeed(fleetId))
    const survivors = { ...emptyShips(), ...battle.attackerEnd } as Ships
    const loot = battle.winner === 'attacker' ? plunder(defenderRes, fleetCargo(survivors)) : { erz: 0, kristall: 0, plasma: 0 }
    applyDefender(battle.defenderEnd, battle.defenderRebuilt, loot)

    const reportRef = reports.doc()
    tx.set(reportRef, {
      participants: f.targetKind === 'player' ? [f.owner, f.target] : [f.owner],
      createdAt: f.arriveAt,
      attackerName: f.ownerName,
      defenderName,
      targetKind: f.targetKind,
      battle,
      loot,
    })

    if (countUnits(survivors) > 0 && attackerCol) {
      const returnAt = planReturn(f.point, attackerCol, fleetSpeed(survivors), f.arriveAt)
      tx.update(fSnap.ref, {
        status: 'returning', ships: survivors, loot, returnAt, nextAt: returnAt, reportId: reportRef.id,
      })
    } else {
      tx.delete(fSnap.ref)
    }
  })
}

async function processDue(query: FirebaseFirestore.Query) {
  const snap = await query.where('nextAt', '<=', Date.now()).limit(50).get()
  for (const d of snap.docs) {
    try { await processFleet(d.id) } catch (e) { logger.error('Flotte fehlgeschlagen', d.id, e) }
  }
  return snap.size
}

/** Bringt den Spielstand auf den aktuellen Zeitpunkt und löst fällige Flotten auf. */
export const sync = onCall(async (req) => {
  const uid = requireAuth(req)
  await processDue(fleets.where('owner', '==', uid))
  await processDue(fleets.where('target', '==', uid))
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now())
    tx.update(playerRef(uid), stateFields(state))
  })
  return { ok: true }
})

/** Löst jede Minute alle fälligen Flotten auf, auch wenn niemand online ist. */
export const tick = onSchedule({ schedule: 'every 1 minutes', region: 'europe-west3' }, async () => {
  const n = await processDue(fleets)
  if (n) logger.info(`tick: ${n} Flotten verarbeitet`)
})
