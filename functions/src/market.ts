// Spielermarkt: Angebote einstellen, annehmen, zurückziehen. Alles in Transaktionen, Ware liegt treuhänderisch beim Angebot.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { GOOD_KEYS, type GoodKey, type TradeKey } from '../../src/shared/frontier'
import { RESOURCE_KEYS, type ResourceKey, type PlayerState } from '../../src/shared/economy'
import {
  MARKET_FEE, MARKET_HOURS, MARKET_MAX_AMOUNT, MARKET_MAX_OPEN, isTradeKey, offerValid, type MarketOffer,
} from '../../src/shared/market'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'
import { sendPushes } from './push'

const market = db.collection('market')
const have = (s: PlayerState, k: TradeKey) => GOOD_KEYS.includes(k as GoodKey) ? s.goods[k as GoodKey] : s.res[k as ResourceKey]
function add(s: PlayerState, k: TradeKey, n: number) {
  if (GOOD_KEYS.includes(k as GoodKey)) s.goods[k as GoodKey] += n
  else s.res[k as ResourceKey] += n
  for (const r of RESOURCE_KEYS) s.res[r] = Math.max(0, s.res[r])
}
function parseSide(raw: unknown): { key: TradeKey; amount: number } {
  const o = (raw ?? {}) as Record<string, unknown>
  const key = String(o.key ?? '')
  const amount = Number(o.amount)
  if (!isTradeKey(key)) throw new HttpsError('invalid-argument', 'Unbekannte Ware.')
  if (!Number.isInteger(amount) || amount < 1 || amount > MARKET_MAX_AMOUNT) throw new HttpsError('invalid-argument', 'Ungültige Menge.')
  return { key, amount }
}

/** Angebot einstellen: Die angebotene Ware wird sofort abgezogen (Treuhand). */
export const createOffer = onCall(async (req) => {
  const uid = requireAuth(req)
  const give = parseSide(req.data?.give)
  const want = parseSide(req.data?.want)
  if (!offerValid(give, want)) throw new HttpsError('invalid-argument', 'Das Verhältnis ist unrealistisch. Die Nomaden erlauben höchstens das 2,5-Fache bzw. 40 % des üblichen Werts.')
  const ref = market.doc()
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const open = (doc as typeof doc & { marketOpen?: number }).marketOpen ?? 0
    if (open >= MARKET_MAX_OPEN) throw new HttpsError('failed-precondition', `Höchstens ${MARKET_MAX_OPEN} offene Angebote.`)
    if (have(state, give.key) < give.amount) throw new HttpsError('failed-precondition', 'Davon hast du nicht genug.')
    add(state, give.key, -give.amount)
    const offer: Omit<MarketOffer, 'id'> = { seller: uid, sellerName: doc.name, give, want, createdAt: now, expiresAt: now + MARKET_HOURS * 3_600_000 }
    tx.set(ref, offer)
    written = stateFields(state)
    tx.update(playerRef(uid), { ...written, marketOpen: open + 1 })
  })
  return { ok: true, id: ref.id, state: written }
})

/** Angebot annehmen: Käufer zahlt den Gegenwert, Verkäufer erhält ihn abzüglich 5 % Nomadengebühr. */
export const acceptOffer = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  let written: ReturnType<typeof stateFields> | null = null
  let seller = '', title = ''
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const snap = await tx.get(market.doc(id))
    if (!snap.exists) throw new HttpsError('not-found', 'Das Angebot gibt es nicht mehr.')
    const o = snap.data() as Omit<MarketOffer, 'id'>
    if (o.seller === uid) throw new HttpsError('failed-precondition', 'Eigene Angebote kannst du nicht annehmen.')
    if (o.expiresAt < now) throw new HttpsError('failed-precondition', 'Das Angebot ist abgelaufen.')
    const buyer = await loadPlayer(tx, uid, now, req)
    const sell = await loadPlayer(tx, o.seller, now)
    if (have(buyer.state, o.want.key) < o.want.amount) throw new HttpsError('failed-precondition', 'Dir fehlt der Gegenwert.')
    add(buyer.state, o.want.key, -o.want.amount)
    add(buyer.state, o.give.key, o.give.amount)
    add(sell.state, o.want.key, Math.floor(o.want.amount * (1 - MARKET_FEE)))
    written = stateFields(buyer.state)
    tx.update(playerRef(uid), written)
    const open = (sell.doc as typeof sell.doc & { marketOpen?: number }).marketOpen ?? 1
    tx.update(playerRef(o.seller), { ...stateFields(sell.state), marketOpen: Math.max(0, open - 1) })
    tx.delete(snap.ref)
    seller = o.seller; title = `${buyer.doc.name} hat dein Angebot angenommen`
  })
  if (seller) await sendPushes([{ uid: seller, title: '⚖ Handel auf dem Markt', body: title, tag: 'market' }])
  return { ok: true, state: written }
})

/** Eigenes Angebot zurückziehen: Die Ware kommt vollständig zurück. */
export const cancelOffer = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const snap = await tx.get(market.doc(id))
    if (!snap.exists) throw new HttpsError('not-found', 'Das Angebot gibt es nicht mehr.')
    const o = snap.data() as Omit<MarketOffer, 'id'>
    if (o.seller !== uid) throw new HttpsError('permission-denied', 'Nur der Anbieter kann es zurückziehen.')
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    add(state, o.give.key, o.give.amount)
    written = stateFields(state)
    tx.update(playerRef(uid), { ...written, marketOpen: Math.max(0, ((doc as typeof doc & { marketOpen?: number }).marketOpen ?? 1) - 1) })
    tx.delete(snap.ref)
  })
  return { ok: true, state: written }
})
