// Außenposten in den Gürteln: bauen und ausbauen (sofort, gegen Rohstoffe).
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS } from '../../src/shared/economy'
import { outpostBuildBlock, outpostCap, outpostCost } from '../../src/shared/outposts'
import { db, system, playerRef, requireAuth, stateFields, loadPlayer } from './common'

export const buildOutpost = onCall(async (req) => {
  const uid = requireAuth(req)
  const belt = String(req.data?.belt ?? '')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { state } = await loadPlayer(tx, uid, now, req)
    const block = outpostBuildBlock(state.outposts, belt, state.buildings.nervenzentrum, system.belts)
    if (block) throw new HttpsError('failed-precondition', block + '.')
    const cost = outpostCost(1)
    if (RESOURCE_KEYS.some((k) => state.res[k] < cost[k])) throw new HttpsError('failed-precondition', 'Nicht genug Rohstoffe.')
    for (const k of RESOURCE_KEYS) state.res[k] -= cost[k]
    state.outposts = [...(state.outposts ?? []), { belt, level: 1, builtAt: now }]
    written = stateFields(state)
    tx.update(playerRef(uid), written)
  })
  return { ok: true, state: written }
})

export const upgradeOutpost = onCall(async (req) => {
  const uid = requireAuth(req)
  const belt = String(req.data?.belt ?? '')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const list = state.outposts ?? []
    const o = list.find((x) => x.belt === belt)
    if (!o) throw new HttpsError('not-found', 'Außenposten nicht gefunden.')
    const capL = outpostCap(state.buildings.nervenzentrum)
    if (o.level >= capL) throw new HttpsError('failed-precondition', capL >= 10 ? 'Dieser Außenposten ist voll ausgebaut.' : `Baue zuerst dein Kolossherz aus (Außenposten höchstens Stufe ${capL}).`)
    const cost = outpostCost(o.level + 1)
    if (RESOURCE_KEYS.some((k) => state.res[k] < cost[k])) throw new HttpsError('failed-precondition', 'Nicht genug Rohstoffe.')
    for (const k of RESOURCE_KEYS) state.res[k] -= cost[k]
    state.outposts = list.map((x) => x.belt === belt ? { ...x, level: x.level + 1 } : x)
    written = stateFields(state)
    tx.update(playerRef(uid), written)
  })
  return { ok: true, state: written }
})
