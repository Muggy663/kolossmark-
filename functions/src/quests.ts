// Missionen und Tagesmissionen einlösen. Der Server prüft die Bedingung selbst.
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS } from '../../src/shared/economy'
import { SHIP_KEYS } from '../../src/shared/units'
import { QUEST_BY_ID, canClaim, currentTutorial, emptyStats, type PlayerStats } from '../../src/shared/quests'
import { DAILY_BONUS, canClaimDaily, canReroll, dailyReward, dailyChronit, dailyState } from '../../src/shared/daily'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'

const ERR: Record<string, string> = {
  unknown: 'Unbekannte Mission.',
  claimed: 'Belohnung bereits abgeholt.',
  locked: 'Diese Mission ist noch gesperrt. Schließe zuerst die Einweisung der Reihe nach ab.',
  notDone: 'Die Mission ist noch nicht erfüllt.',
}

export const claimQuest = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const d = doc as typeof doc & { stats?: PlayerStats }
    const claimed = d.quests ?? []
    const err = canClaim(id, claimed, { s: state, stats: { ...emptyStats(), ...(d.stats ?? {}) }, inHerd: !!doc.herdId })
    if (err) throw new HttpsError('failed-precondition', ERR[err])
    const r = QUEST_BY_ID.get(id)!.reward
    for (const k of RESOURCE_KEYS) state.res[k] += r[k] ?? 0       // darf das Lager überschreiten
    for (const k of SHIP_KEYS) state.ships[k] += r.ships?.[k] ?? 0
    state.chronit += r.chronit ?? 0
    tx.update(playerRef(uid), { ...stateFields(state), quests: FieldValue.arrayUnion(id) })
  })
  return { ok: true }
})

/** Tagesmissionen einmal pro Tag neu auswürfeln (nur solange nichts eingelöst wurde). */
export const rerollDaily = onCall(async (req) => {
  const uid = requireAuth(req)
  await db.runTransaction(async (tx) => {
    const { doc } = await loadPlayer(tx, uid, Date.now(), req)
    const daily = dailyState(doc.daily, Date.now())
    if (!canReroll(daily)) throw new HttpsError('failed-precondition', 'Heute kannst du nicht mehr neu würfeln.')
    daily.rerolls = (daily.rerolls ?? 0) + 1
    tx.update(playerRef(uid), { daily })
  })
  return { ok: true }
})

/** Tagesmission oder Tagestruhe einlösen. Erst nach der Einweisung verfügbar. */
export const claimDaily = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (currentTutorial(doc.quests ?? [])) throw new HttpsError('failed-precondition', 'Tagesmissionen gibt es nach der Einweisung.')
    const daily = dailyState(doc.daily, now)
    const err = canClaimDaily(uid, daily, id)
    if (err) throw new HttpsError('failed-precondition', ERR[err])
    const r = dailyReward(state, id === DAILY_BONUS)
    for (const k of RESOURCE_KEYS) state.res[k] += r[k]
    state.chronit += dailyChronit(id === DAILY_BONUS)
    daily.claimed.push(id)
    tx.update(playerRef(uid), { ...stateFields(state), daily })
  })
  return { ok: true }
})
