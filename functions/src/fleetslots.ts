// Zusätzliche Flottenslots für 24 Stunden gegen Chronit.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { buyFleetSlot as buy, FLEET_SLOT_COST, FLEET_SLOT_MAX } from '../../src/shared/fleetslots'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'
export const buyFleetSlot = onCall(async (req) => {
  const uid = requireAuth(req)
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const r = buy((doc as typeof doc & { fleetSlots?: number[] }).fleetSlots, state.chronit, now)
    if (r === 'max') throw new HttpsError('failed-precondition', `Es laufen schon ${FLEET_SLOT_MAX} Zusatz-Slots.`)
    if (r === 'chronit') throw new HttpsError('failed-precondition', `Dafür brauchst du ${FLEET_SLOT_COST} Chronit.`)
    state.chronit = r.chronit
    tx.update(playerRef(uid), { ...stateFields(state), fleetSlots: r.list })
  })
  return { ok: true }
})
