// Inhalte v0.103 (Paket q7): Meilensteine der Anmeldeserie und Sternenfahrer-Händler (Regeln in src/shared/content103q7.ts).
import { boundedKey, strictInt } from '../../src/shared/harden104r6'
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import {
  STREAK_MILESTONES, streakReady, traderOffers, traderOfferById, traderApply, TRADER_WEEK_ID, zeichenLogCount, ZEICHEN_LOG_TOTAL,
} from '../../src/shared/content103q7'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'

interface Q7Doc {
  streak?: { day: string; count: number }
  streakClaimed?: number[]
  trader?: { week: string; id: string }
  stats?: Record<string, number | undefined>
  zeichenLog?: Record<string, number>
}
/** Stand der neuen Inhalte (nur lesen): Serie, Meilensteine, Händlerangebote, Sammelbuch. */
export const getContent103q7 = onCall(async (req) => {
  const uid = requireAuth(req)
  const p = await playerRef(uid).get()
  if (!p.exists) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
  const d = p.data() as Q7Doc
  const now = Date.now(), week = TRADER_WEEK_ID(now)
  return {
    ok: true,
    streak: d.streak?.count ?? 0,
    claimed: d.streakClaimed ?? [],
    milestones: STREAK_MILESTONES,
    offers: traderOffers(now),
    bought: d.trader?.week === week ? d.trader.id : null,
    traderBuys: d.stats?.traderBuys ?? 0,
    zeichenFound: zeichenLogCount(d.zeichenLog), zeichenTotal: ZEICHEN_LOG_TOTAL,
  }
})
/** Meilenstein der Anmeldeserie abholen (einmalig je Meilenstein). */
export const claimStreakMilestone = onCall(async (req) => {
  const uid = requireAuth(req)
  const days = strictInt(req.data?.days, 1, 100_000) ?? 0
  const m = STREAK_MILESTONES.find((x) => x.days === days)
  if (!m) throw new HttpsError('invalid-argument', 'Unbekannter Meilenstein.')
  await db.runTransaction(async (tx) => {
    const { doc, state } = await loadPlayer(tx, uid, Date.now(), req)
    const d = doc as typeof doc & Q7Doc
    if (!streakReady(d.streak?.count ?? 0, d.streakClaimed).some((x) => x.days === days)) throw new HttpsError('failed-precondition', 'Diesen Meilenstein hast du entweder schon geholt oder noch nicht erreicht.')
    state.res.erz += m.erz
    state.res.kristall += m.kristall
    state.chronit += m.chronit
    tx.update(playerRef(uid), {
      ...stateFields(state), streakClaimed: FieldValue.arrayUnion(days),
      'stats.streakBest': Math.max(d.stats?.streakBest ?? 0, days),
    })
  })
  return { ok: true, days }
})
/** Ein Angebot des Sternenfahrer-Händlers annehmen (eines pro Woche, zum festen fairen Kurs). */
export const buyTraderOffer = onCall(async (req) => {
  const uid = requireAuth(req)
  const now = Date.now()
  const offer = traderOfferById(now, boundedKey(req.data?.id, 60))
  if (!offer) throw new HttpsError('invalid-argument', 'Dieses Angebot gibt es diese Woche nicht.')
  await db.runTransaction(async (tx) => {
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const d = doc as typeof doc & Q7Doc
    if (d.trader?.week === TRADER_WEEK_ID(now)) throw new HttpsError('failed-precondition', 'Du hast diese Woche schon mit dem Händler gehandelt.')
    const r = traderApply(state.res, offer)
    if (!r) throw new HttpsError('failed-precondition', 'Dafür fehlen dir Rohstoffe.')
    state.res = r.res
    state.chronit += r.chronit
    tx.update(playerRef(uid), { ...stateFields(state), trader: { week: TRADER_WEEK_ID(now), id: offer.id }, 'stats.traderBuys': FieldValue.increment(1) })
  })
  return { ok: true, id: offer.id }
})
