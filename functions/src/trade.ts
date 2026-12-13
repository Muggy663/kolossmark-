// Handel mit den Nomaden an den Stationen.
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS, replicate as replicateState, type ResourceKey } from '../../src/shared/economy'
import { GOOD_KEYS, TRADE_KEYS, BAZAAR_RANGE, tradeQuote, type GoodKey, type TradeKey } from '../../src/shared/frontier'
import { colossusPos, dist } from '../../src/shared/world'
import { bumpDaily, dayOf } from '../../src/shared/daily'
import { db, system, playerRef, requireAuth, stateFields, loadPlayer } from './common'

export const trade = onCall(async (req) => {
  const uid = requireAuth(req)
  const stationId = String(req.data?.station ?? '')
  const from = String(req.data?.from ?? '') as TradeKey
  const to = String(req.data?.to ?? '') as TradeKey
  const amount = Number(req.data?.amount)
  const station = system.stations.find((s) => s.id === stationId)
  if (!station) throw new HttpsError('invalid-argument', 'Unbekannte Station.')
  if (!TRADE_KEYS.includes(from) || !TRADE_KEYS.includes(to) || from === to) throw new HttpsError('invalid-argument', 'Ungültiger Tausch.')
  if (!Number.isInteger(amount) || amount < 1 || amount > 10_000_000) throw new HttpsError('invalid-argument', 'Ungültige Menge.')

  let got = 0
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, colossus, state } = await loadPlayer(tx, uid, now, req)
    const have = (k: TradeKey) => GOOD_KEYS.includes(k as GoodKey) ? state.goods[k as GoodKey] : state.res[k as ResourceKey]
    if (have(from) < amount) throw new HttpsError('failed-precondition', 'Davon hast du nicht genug.')
    const atBazaar = dist(colossusPos(colossus, now), station.pos) <= BAZAAR_RANGE
    got = tradeQuote(stationId, from, to, amount, dayOf(now), atBazaar)
    if (got < 1) throw new HttpsError('failed-precondition', 'Dafür bekommst du nicht einmal eine Einheit.')
    const add = (k: TradeKey, n: number) => {
      if (GOOD_KEYS.includes(k as GoodKey)) state.goods[k as GoodKey] += n
      else state.res[k as ResourceKey] += n
    }
    add(from, -amount); add(to, got)
    for (const k of RESOURCE_KEYS) state.res[k] = Math.max(0, state.res[k])
    tx.update(playerRef(uid), { ...(written = stateFields(state)), daily: bumpDaily(doc.daily, now, 'trades'), 'stats.trades': FieldValue.increment(1) })
  })
  return { ok: true, got, state: written }
})
/** Replikator: Rohstoffe an Bord umwandeln (fester Kurs nach Wert, Verlust je nach Stufe). */
export const replicate = onCall(async (req) => {
  const uid = requireAuth(req)
  const from = String(req.data?.from ?? '') as ResourceKey
  const to = String(req.data?.to ?? '') as ResourceKey
  const amount = Number(req.data?.amount)
  if (!RESOURCE_KEYS.includes(from) || !RESOURCE_KEYS.includes(to)) throw new HttpsError('invalid-argument', 'Ungültiger Rohstoff.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const r = replicateState(state, from, to, amount)
    if (r === 'level') throw new HttpsError('failed-precondition', 'Du brauchst zuerst einen Replikator.')
    if (r === 'same') throw new HttpsError('invalid-argument', 'Wähle zwei verschiedene Rohstoffe.')
    if (r === 'amount') throw new HttpsError('invalid-argument', `Ungültige Menge (höchstens ${(state.buildings.replikator ?? 0) * 5000} je Vorgang).`)
    if (r === 'resources') throw new HttpsError('failed-precondition', 'Davon hast du nicht genug.')
    tx.update(playerRef(uid), (written = stateFields(r)))
  })
  return { ok: true, state: written }
})
