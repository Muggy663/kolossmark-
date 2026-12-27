// Schildkuppel und Tarnnebel.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { SHIELDS, SHIELD_COOLDOWN, CLOAK_MIN } from '../../src/shared/protection'
import { db, playerRef, colossusRef, requireAuth, stateFields, loadPlayer } from './common'

/** Schildkuppel kaufen (Chronit). */
export const buyShield = onCall(async (req) => {
  const uid = requireAuth(req)
  const opt = SHIELDS.find((s) => s.hours === Number(req.data?.hours))
  if (!opt) throw new HttpsError('invalid-argument', 'Unbekannte Schilddauer.')
  let until = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, colossus, state } = await loadPlayer(tx, uid, now, req)
    if (state.buildings.nervenzentrum < opt.herz) throw new HttpsError('failed-precondition', `Dieser Schild benötigt Kolossherz ${opt.herz}.`)
    if (state.cloakedSince) throw new HttpsError('failed-precondition', 'Im Tarnnebel brauchst du keinen Schild.')
    if ((colossus.shieldUntil ?? 0) > now) throw new HttpsError('failed-precondition', 'Deine Schildkuppel ist noch aktiv.')
    if ((doc.shieldCooldownUntil ?? 0) > now) throw new HttpsError('failed-precondition', 'Die Schildkuppel lädt sich noch auf.')
    if (state.chronit < opt.chronit) throw new HttpsError('failed-precondition', `Dafür brauchst du ${opt.chronit} Chronit.`)
    state.chronit -= opt.chronit
    until = now + opt.hours * 3_600_000
    tx.update(playerRef(uid), { ...stateFields(state), shieldUntil: until, shieldCooldownUntil: until + SHIELD_COOLDOWN })
    tx.update(colossusRef(uid), { shieldUntil: until })
  })
  return { ok: true, until }
})

/** Tarnnebel aktivieren (Urlaubsmodus). Nur ohne Flotten unterwegs. */
export const startCloak = onCall(async (req) => {
  const uid = requireAuth(req)
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    if (!(await tx.get(db.collection('fleets').where('owner', '==', uid).limit(1))).empty) throw new HttpsError('failed-precondition', 'Hole erst alle Flotten heim.')
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (state.cloakedSince) throw new HttpsError('failed-precondition', 'Der Tarnnebel ist bereits aktiv.')
    // Schiffe im Sammelpunkt der Herde zählen wie Flotten unterwegs (sonst startet der Sammelangriff aus dem Tarnnebel)
    if (doc.herdId) {
      const open = await tx.get(db.collection('rallies').where('herdId', '==', doc.herdId))
      if (open.docs.some((d) => d.data().status === 'open' && d.data().contrib?.[uid])) throw new HttpsError('failed-precondition', 'Deine Schiffe liegen im Sammelpunkt der Herde. Hole sie erst zurück.')
    }
    { const dv = (doc as { dive?: { over: unknown; until: number } }).dive; if (dv && dv.over == null && dv.until > now) throw new HttpsError('failed-precondition', 'Dein Wal ist im Riss. Der Tarnnebel geht erst danach.') }
    state.cloakedSince = now
    tx.update(playerRef(uid), stateFields(state))
    tx.update(colossusRef(uid), { cloakedSince: now, shieldUntil: 0 })
  })
  return { ok: true }
})

/** Tarnnebel beenden (frühestens nach 48 h). */
export const endCloak = onCall(async (req) => {
  const uid = requireAuth(req)
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { state } = await loadPlayer(tx, uid, now, req)
    if (!state.cloakedSince) throw new HttpsError('failed-precondition', 'Der Tarnnebel ist nicht aktiv.')
    if (now < state.cloakedSince + CLOAK_MIN) throw new HttpsError('failed-precondition', 'Der Tarnnebel hält mindestens 48 Stunden.')
    state.cloakedSince = null
    tx.update(playerRef(uid), stateFields(state))
    tx.update(colossusRef(uid), { cloakedSince: null })
  })
  return { ok: true }
})
