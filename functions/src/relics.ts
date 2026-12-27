// Relikte vollenden: je ein Fragment aller sechs Teile wird verbraucht.
// Fragmente tauschen: doppelte Teile gegen ein fehlendes Teil (ohne Marktpartner).
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RELICS, RELIC_KEYS, RELIC_PIECES, fragKey, hasAllPieces, swapFragment, upgradeRelic as upgradeRelicPure, type RelicKey } from '../../src/shared/relics'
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

const SWAP_MSG = {
  unknown: 'Unbekanntes Fragment.',
  owned: 'Dieses Relikt hast du schon vollendet.',
  have: 'Dieses Teil besitzt du schon.',
  poor: 'Dafür hast du nicht genug doppelte Fragmente.',
} as const

export const swapFragments = onCall(async (req) => {
  const uid = requireAuth(req)
  const want = String(req.data?.want ?? '')
  let written: ReturnType<typeof stateFields> | null = null
  let paid: Record<string, number> = {}
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const r = swapFragment(state.fragments, state.relics, want)
    if ('error' in r) throw new HttpsError(r.error === 'unknown' ? 'invalid-argument' : 'failed-precondition', SWAP_MSG[r.error])
    state.fragments = r.fragments
    paid = r.paid
    written = stateFields(state)
    tx.update(playerRef(uid), written)
  })
  return { ok: true, paid, state: written }
})

const UPGRADE_MSG = {
  unknown: 'Unbekanntes Relikt.',
  missing: 'Dieses Relikt hast du noch nicht vollendet.',
  max: 'Dieses Relikt hat schon die höchste Stufe.',
  poor: 'Dafür hast du nicht genug doppelte Fragmente dieses Relikts.',
} as const
/** Relikt-Stufe erhöhen: bezahlt mit doppelten Fragmenten desselben Relikts (transaktional, Server rechnet). */
export const upgradeRelic = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = String(req.data?.relic ?? '')
  let written: ReturnType<typeof stateFields> | null = null
  let level = 0, paid = 0
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const r = upgradeRelicPure(state.fragments, state.relics, key)
    if ('error' in r) throw new HttpsError(r.error === 'unknown' ? 'invalid-argument' : 'failed-precondition', UPGRADE_MSG[r.error])
    state.fragments = r.fragments
    state.relics = r.relics
    level = r.level; paid = r.paid
    written = stateFields(state)
    tx.update(playerRef(uid), { ...written, 'stats.relicUps': FieldValue.increment(1) })
  })
  return { ok: true, level, paid, state: written }
})
