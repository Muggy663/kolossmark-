// Saison (Endspiel ab Kolossherz 8): Ziele des Monats einlösen und die Monatswertung am Monatsanfang auszahlen.
import { seasonKey } from '../../src/shared/harden104r6'
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import * as logger from 'firebase-functions/logger'
import { RESOURCE_KEYS } from '../../src/shared/economy'
import { currentTutorial, type PlayerStats } from '../../src/shared/quests'
import {
  seasonId, prevSeasonId, seasonDef, seasonClaimable, seasonReward, seasonAllGold, seasonTop, seasonPrize, SEASON_MIN_HERZ, SEASON_TIER_NAMES,
  type SeasonSnap, type SeasonGot, type SeasonDoc,
} from '../../src/shared/season'
import { db, worldRef, playerRef, requireAuth, stateFields, loadPlayer, existingPlayers, docIdOf } from './common'
import { isAdmin } from './admin'
import { seasonOver } from '../../src/shared/harden103'

export const seasonRef = (id: string) => worldRef.collection('season').doc(id)
const ERR: Record<string, string> = {
  herz: `Die Saison gibt es ab Kolossherz ${SEASON_MIN_HERZ}.`,
  start: 'Deine Saison beginnt mit deinem nächsten Besuch. Lade das Spiel einmal neu.',
  unknown: 'Dieses Saisonziel gibt es in diesem Monat nicht.',
  done: 'Dieses Ziel hast du schon auf Gold.',
  notDone: 'Dieses Ziel ist noch nicht erreicht.',
}

/** Eine Stufe eines Saisonziels einlösen. Der Server prüft Fortschritt und Stufe selbst. */
export const claimSeason = onCall(async (req) => {
  const uid = requireAuth(req)
  const goalId = docIdOf(req.data?.goal, 'Das Ziel')
  let out = { tier: 0, gold: false }
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const id = seasonId(now)
    const boardRef = seasonRef(id)
    await tx.get(boardRef)   // Lesen vor dem Schreiben (Transaktion)
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (currentTutorial(doc.quests ?? [])) throw new HttpsError('failed-precondition', 'Die Saison gibt es nach der Einweisung.')
    const d = doc as typeof doc & { stats?: PlayerStats; seasonSnap?: SeasonSnap; seasonGot?: SeasonGot }
    const tier = seasonClaimable(id, goalId, state.buildings.nervenzentrum, d.stats, d.seasonSnap, d.seasonGot)
    if (typeof tier === 'string') throw new HttpsError('failed-precondition', ERR[tier] ?? 'Nicht möglich.')
    const r = seasonReward(state, tier)
    for (const k of RESOURCE_KEYS) state.res[k] += r.res[k]
    state.chronit += r.chronit
    state.marken = (state.marken ?? 0) + r.marken
    const got: SeasonGot = { ...(d.seasonGot ?? {}), [id]: { ...(d.seasonGot?.[id] ?? {}), [goalId]: tier + 1 } }
    const gold = seasonAllGold(id, got)
    tx.update(playerRef(uid), { ...stateFields(state), [`seasonGot.${id}.${goalId}`]: tier + 1, ...(gold ? { 'stats.seasonsGold': FieldValue.increment(1) } : {}) })
    tx.set(boardRef, { points: { [uid]: FieldValue.increment(r.points) }, names: { [uid]: doc.name } }, { merge: true })
    out = { tier: tier + 1, gold }
  })
  return { ok: true, ...out, tierName: SEASON_TIER_NAMES[out.tier - 1] ?? '' }
})

/** Zahlt die Monatswertung aus (nur einmal). Gibt die Zahl der Belohnten zurück. */
export async function paySeason(id: string): Promise<number> {
  return db.runTransaction(async (tx) => {
    const ref = seasonRef(id)
    const d = (await tx.get(ref)).data() as SeasonDoc | undefined
    if (!d || d.paid) return 0
    const top = seasonTop(d, 3)
    let n = 0
    const alive = await existingPlayers(tx, top.filter((t, i) => seasonPrize(i, t.points)).map((t) => t.uid))
    top.forEach((t, i) => {
      const c = seasonPrize(i, t.points)
      if (!c || !alive.has(t.uid)) return   // gelöschte Konten bekommen nichts
      n++
      tx.update(playerRef(t.uid), { chronit: FieldValue.increment(c) })
    })
    tx.update(ref, { paid: true, paidAt: Date.now() })
    if (top[0]) tx.set(worldRef.collection('ticker').doc(), { text: `🏆 Die Saison „${seasonDef(id).name}“ ist vorbei. Saisonsieger: ${top[0].name} mit ${top[0].points} Punkten`, at: Date.now() })
    return n
  })
}

// Am Ersten des Monats um 02:15 Berliner Zeit: Der Vormonat ist dann sicher vorbei
export const seasonPayout = onSchedule({ schedule: '15 2 1 * *', timeZone: 'Europe/Berlin', region: 'europe-west3', retryCount: 3 }, async () => {
  const id = prevSeasonId(Date.now())
  const n = await paySeason(id)
  logger.info(`Saison ${id}: ${n} Kommandanten belohnt`)
})

/** Admin: einen Monat sofort abrechnen (für Tests und Nachholen). */
export const adminPaySeason = onCall(async (req) => {
  requireAuth(req)
  if (!isAdmin(req)) throw new HttpsError('permission-denied', 'Nur für Admins.')
  const id = seasonKey(req.data?.season) ?? ''
  if (!id) throw new HttpsError('invalid-argument', 'Monat fehlt (z. B. s2027-01).')
  if (!seasonOver(id, seasonId(Date.now()))) throw new HttpsError('failed-precondition', 'Dieser Monat läuft noch. Abrechnen geht erst nach Monatsende.')
  return { ok: true, paid: await paySeason(id) }
})
