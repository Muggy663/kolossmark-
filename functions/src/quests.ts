// Missionen und Tagesmissionen einlösen. Der Server prüft die Bedingung selbst.
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS } from '../../src/shared/economy'
import { SHIP_KEYS } from '../../src/shared/units'
import { QUEST_BY_ID, canClaim, currentTutorial, emptyStats, type PlayerStats } from '../../src/shared/quests'
import { wildMaxOf } from '../../src/shared/wild'
import { DAILY_BONUS, WEEKLY_BONUS, canClaimDaily, canClaimWeekly, canReroll, dailyReward, dailyChronit, dailyState, isWeeklyId, weeklyChronit, weeklyReward } from '../../src/shared/daily'
import { db, playerRef, colossusRef, requireAuth, stateFields, loadPlayer } from './common'
import { TITLE_BY_ID, titleEarned } from '../../src/shared/titles'
import { CAREER_BY_ID, careerReady, careerReward, careerTier } from '../../src/shared/careers'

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
    const err = canClaim(id, claimed, { s: state, stats: { ...emptyStats(), ...(d.stats ?? {}) }, inHerd: !!doc.herdId, wild: wildMaxOf((doc as typeof doc & { wildWins?: Record<string, number> }).wildWins), berufung: (doc as typeof doc & { berufung?: string }).berufung ?? null, now })
    if (err) throw new HttpsError('failed-precondition', ERR[err])
    const r = QUEST_BY_ID.get(id)!.reward
    for (const k of RESOURCE_KEYS) state.res[k] += r[k] ?? 0       // darf das Lager überschreiten
    for (const k of SHIP_KEYS) state.ships[k] += r.ships?.[k] ?? 0
    state.chronit += r.chronit ?? 0
    tx.update(playerRef(uid), { ...stateFields(state), quests: FieldValue.arrayUnion(id) })
  })
  return { ok: true }
})

/** Karriere-Stufe einlösen: Der Server prüft Fortschritt und Stufe selbst und zahlt Rohstoffe, Chronit und gegebenenfalls Tiefenmarken. */
export const claimCareer = onCall(async (req) => {
  const uid = requireAuth(req)
  const c = CAREER_BY_ID.get(String(req.data?.id ?? ''))
  if (!c) throw new HttpsError('invalid-argument', 'Unbekannte Karriere.')
  let tierOut = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (currentTutorial(doc.quests ?? [])) throw new HttpsError('failed-precondition', 'Karrieren gibt es nach der Einweisung.')
    const d = doc as typeof doc & { stats?: PlayerStats; careers?: Record<string, number>; wildWins?: Record<string, number>; berufung?: string }
    const ctx = { s: state, stats: { ...emptyStats(), ...(d.stats ?? {}) }, inHerd: !!doc.herdId, wild: wildMaxOf(d.wildWins), berufung: d.berufung ?? null }
    const tier = careerTier(d.careers, c.id)
    if (!careerReady(c, ctx, tier)) throw new HttpsError('failed-precondition', 'Dieses Ziel ist noch nicht erreicht.')
    const r = careerReward(state, c, tier)
    for (const k of RESOURCE_KEYS) state.res[k] += r.res[k]
    state.chronit += r.chronit
    if (r.marken) state.marken = (state.marken ?? 0) + r.marken
    tierOut = tier + 1
    tx.update(playerRef(uid), { ...stateFields(state), [`careers.${c.id}`]: tier + 1 })
  })
  return { ok: true, tier: tierOut }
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

/** Tagesmission, Wochenauftrag oder eine der Truhen einlösen. Erst nach der Einweisung verfügbar.
 */
export const claimDaily = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  const weekly = isWeeklyId(id)
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (currentTutorial(doc.quests ?? [])) throw new HttpsError('failed-precondition', 'Tagesmissionen gibt es nach der Einweisung.')
    const daily = dailyState(doc.daily, now)
    const err = weekly ? canClaimWeekly(uid, daily, id) : canClaimDaily(uid, daily, id)
    if (err) throw new HttpsError('failed-precondition', ERR[err])
    const r = weekly ? weeklyReward(state, id === WEEKLY_BONUS) : dailyReward(state, id === DAILY_BONUS)
    for (const k of RESOURCE_KEYS) state.res[k] += r[k]
    state.chronit += weekly ? weeklyChronit(id === WEEKLY_BONUS) : dailyChronit(id === DAILY_BONUS)
    if (weekly) daily.wclaimed!.push(id); else daily.claimed.push(id)
    tx.update(playerRef(uid), { ...stateFields(state), daily })
  })
  return { ok: true }
})
/** Ehrentitel tragen (rein kosmetisch, sichtbar auf der Karte). Leerer Titel = keiner. */
export const setTitle = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  const def = id ? TITLE_BY_ID.get(id) : null
  if (id && !def) throw new HttpsError('invalid-argument', 'Unbekannter Titel.')
  await db.runTransaction(async (tx) => {
    const { doc, state } = await loadPlayer(tx, uid, Date.now(), req)
    const d = doc as typeof doc & { stats?: PlayerStats }
    if (def && !titleEarned(def, { s: state, stats: { ...emptyStats(), ...(d.stats ?? {}) }, inHerd: !!doc.herdId, wild: wildMaxOf((doc as typeof doc & { wildWins?: Record<string, number> }).wildWins) })) {
      throw new HttpsError('failed-precondition', `Den Titel „${def.name}“ hast du noch nicht verdient (${def.desc}).`)
    }
    tx.update(playerRef(uid), { title: def ? def.name : null })
    tx.update(colossusRef(uid), { title: def ? def.name : null })
  })
  return { ok: true }
})
