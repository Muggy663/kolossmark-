// Spielermarkt: Festpreis, Auktionen mit Sofortkauf, Treuhand und automatische Abrechnung.
import { logErr } from '../../src/shared/harden104r6'
import { boundedKey, strictInt } from '../../src/shared/harden104r6'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import type { Transaction } from 'firebase-admin/firestore'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import * as logger from 'firebase-functions/logger'
import { GOOD_KEYS, type GoodKey } from '../../src/shared/frontier'
import { RESOURCE_KEYS, type ResourceKey, type PlayerState } from '../../src/shared/economy'
import { parseFrag } from '../../src/shared/relics'
import {
  MARKET_FEE, MARKET_HOURS, AUCTION_HOURS, MARKET_MAX_AMOUNT, MARKET_MAX_OPEN, MARKET_RATIO_MAX,
  isMarketKey, offerValid, offerRatio, nextMinBid, marketLabel, newbieTransfer, NEWBIE_MARKET_TEXT, type MarketOffer, type MarketSide,
} from '../../src/shared/market'
import { db, playerRef, requireAuth, stateFields, loadPlayer, docIdOf } from './common'
import { sendPushes, type Push } from './push'

const market = db.collection('market')
const reports = db.collection('reports')
type Offer = Omit<MarketOffer, 'id'>

function have(s: PlayerState, k: string): number {
  if (parseFrag(k)) return s.fragments?.[k] ?? 0
  return GOOD_KEYS.includes(k as GoodKey) ? s.goods[k as GoodKey] : s.res[k as ResourceKey]
}
function add(s: PlayerState, k: string, n: number) {
  if (parseFrag(k)) s.fragments = { ...(s.fragments ?? {}), [k]: Math.max(0, (s.fragments?.[k] ?? 0) + n) }
  else if (GOOD_KEYS.includes(k as GoodKey)) s.goods[k as GoodKey] += n
  else s.res[k as ResourceKey] += n
  for (const r of RESOURCE_KEYS) s.res[r] = Math.max(0, s.res[r])
}
function parseSide(raw: unknown): MarketSide {
  const o = (raw ?? {}) as Record<string, unknown>
  const key = boundedKey(o.key, 60)
  const amount = strictInt(o.amount, 1, MARKET_MAX_AMOUNT)
  if (!isMarketKey(key)) throw new HttpsError('invalid-argument', 'Unbekannte Ware.')
  if (amount === null) throw new HttpsError('invalid-argument', 'Ungültige Menge.')
  return { key, amount }
}
const sideText = (s: MarketSide) => `${s.amount.toLocaleString('de-DE')} ${marketLabel(s.key)}`
const openOf = (d: object) => (d as { marketOpen?: number }).marketOpen ?? 0
/** Alter des Kontos (ohne Angabe gilt es als alt, z. B. Testkonten ohne joinedAt). */
const ageOf = (d: object, now: number) => { const j = (d as { joinedAt?: number }).joinedAt; return typeof j === 'number' ? now - j : Infinity }
/** Wie loadPlayer, aber null statt Fehler, wenn das Konto inzwischen gelöscht ist (sonst hängt das Angebot fest). */
async function loadIf(tx: Transaction, uid: string, now: number) {
  const p = await tx.get(playerRef(uid))
  return p.exists ? loadPlayer(tx, uid, now).catch(() => null) : null
}

/** Angebot einstellen (Festpreis oder Auktion). Die angebotene Ware geht sofort in Treuhand. */
export const createOffer = onCall(async (req) => {
  const uid = requireAuth(req)
  const give = parseSide(req.data?.give)
  const want = parseSide(req.data?.want)
  const minBid = req.data?.auction ? (strictInt(req.data.auction.minBid, 1, MARKET_MAX_AMOUNT) ?? NaN) : 0
  const hours = req.data?.auction ? Number(req.data.auction.hours ?? 24) : MARKET_HOURS
  if (!offerValid(give, want)) throw new HttpsError('invalid-argument', 'Der Preis ist unrealistisch. Erlaubt sind 40 % bis 250 % des üblichen Werts.')
  if (req.data?.auction) {
    if (!AUCTION_HOURS.includes(hours)) throw new HttpsError('invalid-argument', 'Ungültige Auktionsdauer.')
    if (!Number.isInteger(minBid) || minBid < 1 || minBid >= want.amount) throw new HttpsError('invalid-argument', 'Das Mindestgebot muss unter dem Sofortkaufpreis liegen.')
    if (offerRatio(give, { key: want.key, amount: minBid }) > MARKET_RATIO_MAX) throw new HttpsError('invalid-argument', 'Mindestgebot zu hoch.')
  }
  const ref = market.doc()
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (newbieTransfer(offerRatio(give, want), ageOf(doc, now), Infinity) === 'seller') throw new HttpsError('failed-precondition', NEWBIE_MARKET_TEXT)
    if (openOf(doc) >= MARKET_MAX_OPEN) throw new HttpsError('failed-precondition', `Höchstens ${MARKET_MAX_OPEN} offene Angebote.`)
    if (have(state, give.key) < give.amount) throw new HttpsError('failed-precondition', 'Davon hast du nicht genug.')
    add(state, give.key, -give.amount)
    const offer: Offer = {
      seller: uid, sellerName: doc.name, give, want, createdAt: now, expiresAt: now + hours * 3_600_000,
      auction: req.data?.auction ? { minBid, bid: null } : null,
    }
    tx.set(ref, offer)
    written = stateFields(state)
    tx.update(playerRef(uid), { ...written, marketOpen: openOf(doc) + 1 })
  })
  return { ok: true, id: ref.id, state: written }
})

/** Sofortkauf (auch bei Auktionen). Ein bestehendes Höchstgebot wird zurückerstattet. */
export const acceptOffer = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.id, 'Das Angebot')
  let written: ReturnType<typeof stateFields> | null = null
  const pushes: Push[] = []
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const snap = await tx.get(market.doc(id))
    if (!snap.exists) throw new HttpsError('not-found', 'Das Angebot gibt es nicht mehr.')
    const o = snap.data() as Offer
    if (o.seller === uid) throw new HttpsError('failed-precondition', 'Eigene Angebote kannst du nicht kaufen.')
    if (o.expiresAt < now) throw new HttpsError('failed-precondition', 'Das Angebot ist abgelaufen.')
    const buyer = await loadPlayer(tx, uid, now, req)
    const sell = await loadIf(tx, o.seller, now)
    if (!sell) throw new HttpsError('not-found', 'Den Anbieter gibt es nicht mehr.')
    if (newbieTransfer(offerRatio(o.give, o.want), ageOf(sell.doc, now), ageOf(buyer.doc, now))) throw new HttpsError('failed-precondition', NEWBIE_MARKET_TEXT)
    const prevBid = o.auction?.bid && o.auction.bid.uid !== uid ? o.auction.bid : null
    const prev = prevBid ? await loadIf(tx, prevBid.uid, now) : null
    // Eigenes Gebot wird angerechnet
    const own = o.auction?.bid?.uid === uid ? o.auction.bid.amount : 0
    if (have(buyer.state, o.want.key) + own < o.want.amount) throw new HttpsError('failed-precondition', 'Dir fehlt der Kaufpreis.')
    add(buyer.state, o.want.key, own - o.want.amount)
    add(buyer.state, o.give.key, o.give.amount)
    add(sell.state, o.want.key, Math.floor(o.want.amount * (1 - MARKET_FEE)))
    written = stateFields(buyer.state)
    tx.update(playerRef(uid), written)
    tx.update(playerRef(o.seller), { ...stateFields(sell.state), marketOpen: Math.max(0, openOf(sell.doc) - 1) })
    if (prev && prevBid) {
      add(prev.state, o.want.key, prevBid.amount)
      tx.update(playerRef(prevBid.uid), stateFields(prev.state))
      tx.set(reports.doc(), { kind: 'market', participants: [prevBid.uid], createdAt: now, attackerName: buyer.doc.name, defenderName: o.sellerName, give: o.give, want: o.want, text: `Jemand hat ${sideText(o.give)} sofort gekauft. Dein Gebot von ${prevBid.amount.toLocaleString('de-DE')} ${marketLabel(o.want.key)} kam zurück.` })
    }
    tx.delete(snap.ref)
    tx.set(reports.doc(), { kind: 'market', participants: [o.seller], createdAt: now, attackerName: buyer.doc.name, defenderName: o.sellerName, give: o.give, want: o.want, got: Math.floor(o.want.amount * (1 - MARKET_FEE)) })
    pushes.push({ uid: o.seller, title: '⚖ Verkauft!', body: `${buyer.doc.name} hat ${sideText(o.give)} gekauft`, tag: 'market' })
  })
  await sendPushes(pushes)
  return { ok: true, state: written }
})

/** Gebot abgeben. Das Gebot geht in Treuhand, das bisherige Höchstgebot wird zurückerstattet. */
export const bidOffer = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.id, 'Das Angebot')
  const amount = strictInt(req.data?.amount, 1, MARKET_MAX_AMOUNT)
  if (amount === null) throw new HttpsError('invalid-argument', 'Ungültiges Gebot.')
  let written: ReturnType<typeof stateFields> | null = null
  const pushes: Push[] = []
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const snap = await tx.get(market.doc(id))
    if (!snap.exists) throw new HttpsError('not-found', 'Die Auktion gibt es nicht mehr.')
    const o = snap.data() as Offer
    if (!o.auction) throw new HttpsError('failed-precondition', 'Das ist keine Auktion – hier gilt der Festpreis.')
    if (o.seller === uid) throw new HttpsError('failed-precondition', 'Auf eigene Auktionen kannst du nicht bieten.')
    if (o.expiresAt < now) throw new HttpsError('failed-precondition', 'Die Auktion ist vorbei.')
    if (amount < nextMinBid(o)) throw new HttpsError('failed-precondition', `Das Gebot muss mindestens ${nextMinBid(o).toLocaleString('de-DE')} betragen.`)
    if (amount >= o.want.amount) throw new HttpsError('failed-precondition', 'So viel? Dann nimm lieber den Sofortkauf.')
    const bidder = await loadPlayer(tx, uid, now, req)
    if (newbieTransfer(offerRatio(o.give, { key: o.want.key, amount }), Infinity, ageOf(bidder.doc, now)) === 'buyer') throw new HttpsError('failed-precondition', NEWBIE_MARKET_TEXT)
    const prevBid = o.auction.bid ?? null
    const same = prevBid?.uid === uid
    const prev = prevBid && !same ? await loadIf(tx, prevBid.uid, now) : null
    const need = amount - (same ? prevBid!.amount : 0)
    if (have(bidder.state, o.want.key) < need) throw new HttpsError('failed-precondition', 'So viel hast du nicht.')
    add(bidder.state, o.want.key, -need)
    written = stateFields(bidder.state)
    tx.update(playerRef(uid), written)
    if (prev && prevBid) {
      add(prev.state, o.want.key, prevBid.amount)
      tx.update(playerRef(prevBid.uid), stateFields(prev.state))
      tx.set(reports.doc(), { kind: 'market', participants: [prevBid.uid], createdAt: now, attackerName: bidder.doc.name, defenderName: o.sellerName, give: o.give, want: o.want, text: `Du wurdest bei ${sideText(o.give)} überboten. Dein Gebot kam zurück.` })
      pushes.push({ uid: prevBid.uid, title: '⚖ Überboten!', body: `${bidder.doc.name} bietet mehr für ${sideText(o.give)}`, tag: 'market' })
    }
    tx.update(snap.ref, { 'auction.bid': { uid, name: bidder.doc.name, amount } })
  })
  await sendPushes(pushes)
  return { ok: true, state: written }
})

/** Eigenes Angebot zurückziehen (Auktionen nur ohne Gebot). Die Ware kommt vollständig zurück. */
export const cancelOffer = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.id, 'Das Angebot')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const snap = await tx.get(market.doc(id))
    if (!snap.exists) throw new HttpsError('not-found', 'Das Angebot gibt es nicht mehr.')
    const o = snap.data() as Offer
    if (o.seller !== uid) throw new HttpsError('permission-denied', 'Nur der Anbieter kann es zurückziehen.')
    if (o.auction?.bid) throw new HttpsError('failed-precondition', 'Es gibt schon ein Gebot – die Auktion läuft bis zum Ende.')
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    add(state, o.give.key, o.give.amount)
    written = stateFields(state)
    tx.update(playerRef(uid), { ...written, marketOpen: Math.max(0, openOf(doc) - 1) })
    tx.delete(snap.ref)
  })
  return { ok: true, state: written }
})

/** Alle 10 Minuten: abgelaufene Angebote abrechnen (Auktion an Höchstbietenden, sonst Ware zurück). */
export const marketSettle = onSchedule({ schedule: 'every 10 minutes', region: 'europe-west3' }, async () => {
  const due = await market.where('expiresAt', '<', Date.now()).limit(100).get()
  let n = 0
  const pushes: Push[] = []
  for (const d of due.docs) {
    try {
      await db.runTransaction(async (tx) => {
        const now = Date.now()
        const snap = await tx.get(d.ref)
        if (!snap.exists) return
        const o = snap.data() as Offer
        const sell = await loadIf(tx, o.seller, now)
        const bid = o.auction?.bid
        const win = bid ? await loadIf(tx, bid.uid, now) : null
        // Anbieter gelöscht: Gebot zurück, Angebot weg
        if (!sell) {
          if (bid && win) { add(win.state, o.want.key, bid.amount); tx.update(playerRef(bid.uid), stateFields(win.state)) }
          tx.delete(snap.ref)
          return
        }
        if (bid && win) {
          add(win.state, o.give.key, o.give.amount)
          add(sell.state, o.want.key, Math.floor(bid.amount * (1 - MARKET_FEE)))
          tx.update(playerRef(bid.uid), stateFields(win.state))
          tx.set(reports.doc(), { kind: 'market', participants: [bid.uid], createdAt: now, attackerName: bid.name, defenderName: o.sellerName, give: o.give, want: { key: o.want.key, amount: bid.amount }, text: `Auktion gewonnen: ${sideText(o.give)} für ${bid.amount.toLocaleString('de-DE')} ${marketLabel(o.want.key)}.` })
          tx.set(reports.doc(), { kind: 'market', participants: [o.seller], createdAt: now, attackerName: bid.name, defenderName: o.sellerName, give: o.give, want: { key: o.want.key, amount: bid.amount }, got: Math.floor(bid.amount * (1 - MARKET_FEE)) })
          pushes.push({ uid: o.seller, title: '⚖ Auktion beendet', body: `${bid.name} ersteigert ${sideText(o.give)}`, tag: 'market' })
          pushes.push({ uid: bid.uid, title: '⚖ Auktion gewonnen!', body: sideText(o.give), tag: 'market' })
        } else {
          add(sell.state, o.give.key, o.give.amount)
          tx.set(reports.doc(), { kind: 'market', participants: [o.seller], createdAt: now, attackerName: '', defenderName: o.sellerName, give: o.give, want: o.want, text: `Niemand hat ${sideText(o.give)} gekauft. Die Ware ist zurück in deinem Lager.` })
        }
        tx.update(playerRef(o.seller), { ...stateFields(sell.state), marketOpen: Math.max(0, openOf(sell.doc) - 1) })
        tx.delete(snap.ref)
      })
      n++
    } catch (e) { logger.error('Markt-Abrechnung', d.id, logErr(e)) }
  }
  await sendPushes(pushes)
  if (n) logger.info(`marketSettle: ${n} Angebote abgerechnet`)
})
