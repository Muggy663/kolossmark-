// Handelsaufträge zwischen Spielern (v0.105, Paket p9). Regeln in src/shared/p9trade.ts.
// Kein Zeitplan: Abgelaufene Aufträge werden beim Abruf der Ausstellerin zurückgegeben (p9OrderList mit mine=true) oder von ihr abgebrochen.
import { FieldPath, type Transaction } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { boundedKey, strictInt } from '../../src/shared/harden104r6'
import { GOOD_KEYS, type GoodKey } from '../../src/shared/frontier'
import { RESOURCE_KEYS, type PlayerState, type ResourceKey } from '../../src/shared/economy'
import { marketLabel } from '../../src/shared/market'
import { specOrderFee } from '../../src/shared/p9branch'
import {
  ORDER_ERRORS, ORDER_FEE, ORDER_MAX_OPEN, ORDER_TTL_MS, afterFee, bumpOrderDaily, checkNewOrder, checkTake, orderExpired, orderView, pageLimit, sideValue,
  type OrderDaily, type OrderError, type OrderSide, type TradeOrder,
} from '../../src/shared/p9trade'
import { db, playerRef, requireAuth, stateFields, loadPlayer, docIdOf, usageDay } from './common'
import { sendPushes, type Push } from './push'

const orders = db.collection('tradeOrders')
type OrderDoc = TradeOrder
const fail = (e: OrderError) => new HttpsError(e === 'gone' ? 'not-found' : 'failed-precondition', ORDER_ERRORS[e])
const haveOf = (s: PlayerState, k: string) => (GOOD_KEYS.includes(k as GoodKey) ? s.goods[k as GoodKey] : s.res[k as ResourceKey])
function addTo(s: PlayerState, k: string, n: number) {
  if (GOOD_KEYS.includes(k as GoodKey)) s.goods[k as GoodKey] += n
  else s.res[k as ResourceKey] += n
  for (const r of RESOURCE_KEYS) s.res[r] = Math.max(0, s.res[r])
}
const joinedOf = (d: object) => (d as { joinedAt?: number }).joinedAt
const dailyOf = (d: object) => (d as { p9od?: OrderDaily }).p9od
const sideText = (s: OrderSide) => `${s.amount.toLocaleString('de-DE')} ${marketLabel(s.key)}`
function parseSide(raw: unknown): OrderSide {
  const o = (raw ?? {}) as Record<string, unknown>
  const key = boundedKey(o.key, 40)
  const amount = strictInt(o.amount, 1, 2_000_000)
  if (!key || amount === null) throw fail(!key ? 'key' : 'amount')
  return { key: key as OrderSide['key'], amount }
}
async function loadIf(tx: Transaction, uid: string, now: number) {
  const p = await tx.get(playerRef(uid))
  return p.exists ? loadPlayer(tx, uid, now).catch(() => null) : null
}

/** Auftrag einstellen. Die angebotene Ware geht sofort in Treuhand. Wiederholter Aufruf mit derselben `nonce` legt nichts doppelt an. */
export const p9OrderCreate = onCall(async (req) => {
  const uid = requireAuth(req)
  const give = parseSide(req.data?.give)
  const want = parseSide(req.data?.want)
  const nonce = boundedKey(req.data?.nonce, 24)
  if (!/^[A-Za-z0-9]{6,24}$/.test(nonce)) throw new HttpsError('invalid-argument', 'Ungültige Anfrage.')
  const ref = orders.doc(`${uid}_${nonce}`)
  let written: ReturnType<typeof stateFields> | null = null
  let dup = false
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    written = null; dup = false
    const [existing, mine] = await Promise.all([tx.get(ref), tx.get(orders.where('maker', '==', uid).limit(ORDER_MAX_OPEN + 1))])
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (existing.exists) { dup = true; return }
    const bad = checkNewOrder(give, want, joinedOf(doc), now)
    if (bad) throw fail(bad)
    if (mine.size >= ORDER_MAX_OPEN) throw fail('open')
    const daily = bumpOrderDaily(dailyOf(doc), usageDay(now), sideValue(give))
    if (!daily) throw fail('daily')
    if (haveOf(state, give.key) < give.amount) throw fail('funds')
    addTo(state, give.key, -give.amount)
    const o: OrderDoc = { maker: uid, makerName: doc.name, makerHerd: doc.herdId ?? null, give, want, createdAt: now, expiresAt: now + ORDER_TTL_MS }
    tx.set(ref, o)
    written = stateFields(state)
    tx.update(playerRef(uid), { ...written, p9od: daily })
  })
  return { ok: true, id: ref.id, dup, state: written }
})

/** Auftrag annehmen: zahlt `want`, bekommt `give` (nach Gebühr). Der Auftrag wird in derselben Transaktion gelöscht, ein zweiter Aufruf findet ihn nicht mehr. */
export const p9OrderTake = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.id, 'Der Auftrag')
  let written: ReturnType<typeof stateFields> | null = null
  const pushes: Push[] = []
  let got = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    pushes.length = 0
    const snap = await tx.get(orders.doc(id))
    if (!snap.exists) throw fail('gone')
    const o = snap.data() as OrderDoc
    const taker = await loadPlayer(tx, uid, now, req)
    const bad = checkTake(o, { uid, joinedAt: joinedOf(taker.doc), herd: taker.doc.herdId ?? null }, now)
    if (bad) throw fail(bad)
    const maker = await loadIf(tx, o.maker, now)
    if (!maker) throw fail('gone')
    // Herden können sich ändern: gilt die Herdengrenze jetzt, wird nach dem aktuellen Stand der Ausstellerin geprüft
    const bad2 = checkTake({ ...o, makerHerd: maker.doc.herdId ?? null }, { uid, joinedAt: joinedOf(taker.doc), herd: taker.doc.herdId ?? null }, now)
    if (bad2) throw fail(bad2)
    const daily = bumpOrderDaily(dailyOf(taker.doc), usageDay(now), sideValue(o.want))
    if (!daily) throw fail('daily')
    if (haveOf(taker.state, o.want.key) < o.want.amount) throw fail('funds')
    got = afterFee(o.give.amount, specOrderFee(taker.state.spec, ORDER_FEE))
    const makerGets = afterFee(o.want.amount, specOrderFee(maker.state.spec, ORDER_FEE))
    addTo(taker.state, o.want.key, -o.want.amount)
    addTo(taker.state, o.give.key, got)
    addTo(maker.state, o.want.key, makerGets)
    written = stateFields(taker.state)
    tx.update(playerRef(uid), { ...written, p9od: daily })
    tx.update(playerRef(o.maker), stateFields(maker.state))
    tx.delete(snap.ref)
    pushes.push({ uid: o.maker, title: '⚖ Handelsauftrag erfüllt', body: `${taker.doc.name} hat ${sideText(o.give)} übernommen. Du bekommst ${makerGets.toLocaleString('de-DE')} ${marketLabel(o.want.key)}.`, tag: 'market' })
  })
  await sendPushes(pushes)
  return { ok: true, got, state: written }
})

/** Rückgabe der Treuhandware in einer eigenen Transaktion. `onlyExpired`: nur wenn der Auftrag abgelaufen ist. */
async function refund(uid: string, id: string, onlyExpired: boolean, req?: Parameters<typeof loadPlayer>[3]) {
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    written = null
    const snap = await tx.get(orders.doc(id))
    if (!snap.exists) { if (!onlyExpired) throw fail('gone'); return }
    const o = snap.data() as OrderDoc
    if (o.maker !== uid) throw new HttpsError('permission-denied', 'Das ist nicht dein Auftrag.')
    if (onlyExpired && !orderExpired(o, Date.now())) return
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    addTo(state, o.give.key, o.give.amount)
    written = stateFields(state)
    tx.update(playerRef(uid), written)
    tx.delete(snap.ref)
  })
  return written
}

/** Eigenen Auftrag zurückziehen (jederzeit). Die Ware kommt vollständig zurück. */
export const p9OrderCancel = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.id, 'Der Auftrag')
  return { ok: true, state: await refund(uid, id, false, req) }
})

/**
 * Liste der Aufträge. `mine`: eigene Aufträge, abgelaufene werden dabei zurückgegeben (höchstens 5 je Aufruf).
 * Sonst offene Aufträge anderer, nach Ablaufzeit sortiert, mit `after` ({ expiresAt, id }) und `limit` (1 bis 30) blätterbar.
 */
export const p9OrderList = onCall(async (req) => {
  const uid = requireAuth(req)
  const now = Date.now()
  if (req.data?.mine) {
    const snap = await orders.where('maker', '==', uid).limit(ORDER_MAX_OPEN + 5).get()
    const expired = snap.docs.filter((d) => orderExpired(d.data() as OrderDoc, now)).slice(0, 5)
    let state: ReturnType<typeof stateFields> | null = null
    for (const d of expired) state = (await refund(uid, d.id, true, req)) ?? state
    const left = snap.docs.filter((d) => !expired.includes(d))
    return { ok: true, state, returned: expired.length, orders: left.map((d) => orderView(d.id, d.data() as OrderDoc, uid, now)) }
  }
  const limit = pageLimit(req.data?.limit)
  const afterExp = strictInt(req.data?.after?.expiresAt, 0, 9e15)
  const afterId = boundedKey(req.data?.after?.id, 80)
  let q = orders.where('expiresAt', '>', now).orderBy('expiresAt').orderBy(FieldPath.documentId()).limit(limit + 1)
  if (afterExp !== null && afterId) q = q.startAfter(afterExp, afterId)
  const snap = await q.get()
  const page = snap.docs.slice(0, limit)
  const last = page[page.length - 1]
  return {
    ok: true,
    orders: page.map((d) => orderView(d.id, d.data() as OrderDoc, uid, now)),
    next: snap.docs.length > limit && last ? { expiresAt: (last.data() as OrderDoc).expiresAt, id: last.id } : null,
  }
})
