// Relikte vollenden: je ein Fragment aller sechs Teile wird verbraucht.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RELICS, RELIC_KEYS, RELIC_PIECES, fragKey, hasAllPieces, type RelicKey } from '../../src/shared/relics'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'

export const completeRelic = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = String(req.data?.relic ?? '') as RelicKey
  if (!RELIC_KEYS.includes(key)) throw new HttpsError('invalid-argument', 'Unbekanntes Relikt.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    if ((state.relics ?? []).includes(key)) throw new HttpsError('failed-precondition', 'Dieses Relikt besitzt du schon.')
    if (!hasAllPieces(state.fragments, key)) throw new HttpsError('failed-precondition', `Dir fehlen noch Teile von „${RELICS[key].name}“.`)
    const f = { ...(state.fragments ?? {}) }
    for (let i = 1; i <= RELIC_PIECES; i++) f[fragKey(key, i)] -= 1
    state.fragments = f
    state.relics = [...(state.relics ?? []), key]
    written = stateFields(state)
    tx.update(playerRef(uid), written)
  })
  return { ok: true, state: written }
})
