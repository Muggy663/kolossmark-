// Handel mit den Nomaden an den Stationen.
import { boundedKey, strictInt } from '../../src/shared/harden104r6'
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS, replicate as replicateState, type ResourceKey } from '../../src/shared/economy'
import { GOOD_KEYS, TRADE_KEYS, BAZAAR_RANGE, tradeQuote, tradeValue, TRADE_FEE, tradeNeed, type GoodKey, type TradeKey } from '../../src/shared/frontier'
import { nomadBonus, tradeRep, tradeCounts, tributeRep, TRIBUTE_MIN } from '../../src/shared/factions'
import { colossusPos, dist } from '../../src/shared/world'
import { specTradeRate } from '../../src/shared/p9branch'
import { colonyTradeMult } from '../../src/shared/colonies'
import { bumpDaily, dayOf } from '../../src/shared/daily'
import { db, system, playerRef, requireAuth, stateFields, loadPlayer } from './common'

export const trade = onCall(async (req) => {
  const uid = requireAuth(req)
  const stationId = boundedKey(req.data?.station, 40)
  const from = boundedKey(req.data?.from, 40) as TradeKey
  const to = boundedKey(req.data?.to, 40) as TradeKey
  // „Ich brauche …“: statt des Einsatzes wird die Wunschmenge geschickt, der Server rechnet den Einsatz selbst aus
  const want = req.data?.want == null ? 0 : strictInt(req.data.want, 0, 10_000_000)
  let amount = want === 0 ? strictInt(req.data?.amount, 1, 10_000_000) ?? 0 : 0
  const station = system.stations.find((s) => s.id === stationId)
  if (!station) throw new HttpsError('invalid-argument', 'Unbekannte Station.')
  if (!TRADE_KEYS.includes(from) || !TRADE_KEYS.includes(to) || from === to) throw new HttpsError('invalid-argument', 'Ungültiger Tausch.')
  if (want === null || (want === 0 && amount < 1)) throw new HttpsError('invalid-argument', 'Ungültige Menge.')

  let got = 0
  let paid = 0
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, colossus, state } = await loadPlayer(tx, uid, now, req)
    const have = (k: TradeKey) => GOOD_KEYS.includes(k as GoodKey) ? state.goods[k as GoodKey] : state.res[k as ResourceKey]
    const atBazaar = dist(colossusPos(colossus, now), station.pos) <= BAZAAR_RANGE
    const gotFor = (n: number) => Math.floor(tradeQuote(stationId, from, to, n, dayOf(now), atBazaar) * nomadBonus(state.rep, atBazaar, TRADE_FEE) * specTradeRate(state.spec) * colonyTradeMult(state.colonies))
    if (want) {
      const need = tradeNeed(want, gotFor)
      if (need == null) throw new HttpsError('failed-precondition', 'Diese Menge ist in einem Tausch nicht zu bekommen.')
      amount = need
    }
    if (have(from) < amount) throw new HttpsError('failed-precondition', 'Davon hast du nicht genug.')
    got = gotFor(amount); paid = amount
    // Nomaden-Ruf wächst mit dem Wert des Tauschs
    const worth = amount * tradeValue(stationId, from, dayOf(now))
    const counts = tradeCounts(worth)
    if (counts) state.rep = { ...(state.rep ?? {}), nomaden: (state.rep?.nomaden ?? 0) + tradeRep(worth) }
    if (got < 1) throw new HttpsError('failed-precondition', 'Dafür bekommst du nicht einmal eine Einheit.')
    const add = (k: TradeKey, n: number) => {
      if (GOOD_KEYS.includes(k as GoodKey)) state.goods[k as GoodKey] += n
      else state.res[k as ResourceKey] += n
    }
    add(from, -amount); add(to, got)
    for (const k of RESOURCE_KEYS) state.res[k] = Math.max(0, state.res[k])
    tx.update(playerRef(uid), { ...(written = stateFields(state)), ...(counts ? { daily: bumpDaily(doc.daily, now, 'trades'), 'stats.trades': FieldValue.increment(1) } : {}) })
  })
  return { ok: true, got, paid, state: written }
})
/** Replikator: Rohstoffe an Bord umwandeln (fester Kurs nach Wert, Verlust je nach Stufe). */
export const replicate = onCall(async (req) => {
  const uid = requireAuth(req)
  const from = boundedKey(req.data?.from, 40) as ResourceKey
  const to = boundedKey(req.data?.to, 40) as ResourceKey
  const amount = strictInt(req.data?.amount, 1, 10_000_000) ?? 0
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
/** Tribut an die Leerenpiraten: kostet Rohstoffe, bringt Ruf – und damit Ruhe vor Überfällen. */
export const payTribute = onCall(async (req) => {
  const uid = requireAuth(req)
  const pay = { erz: strictInt(req.data?.erz ?? 0, 0, 10_000_000) ?? -1, kristall: strictInt(req.data?.kristall ?? 0, 0, 10_000_000) ?? -1, plasma: strictInt(req.data?.plasma ?? 0, 0, 10_000_000) ?? -1 }
  if (RESOURCE_KEYS.some((k) => !Number.isInteger(pay[k]) || pay[k] < 0 || pay[k] > 10_000_000)) throw new HttpsError('invalid-argument', 'Ungültige Menge.')
  const value = pay.erz + pay.kristall * 1.6 + pay.plasma * 3
  if (value < TRIBUTE_MIN) throw new HttpsError('invalid-argument', `Unter ${TRIBUTE_MIN} Erz Wert lachen die Piraten nur.`)
  let gained = 0
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    if (RESOURCE_KEYS.some((k) => state.res[k] < pay[k])) throw new HttpsError('failed-precondition', 'Davon hast du nicht genug.')
    for (const k of RESOURCE_KEYS) state.res[k] -= pay[k]
    gained = tributeRep(value)
    state.rep = { ...(state.rep ?? {}), piraten: (state.rep?.piraten ?? 0) + gained }
    tx.update(playerRef(uid), (written = stateFields(state)))
  })
  return { ok: true, gained, state: written }
})

