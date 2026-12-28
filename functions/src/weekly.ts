// Wochenwal: Abrechnung der Wochenwertung (Chronit für die besten Kommandanten).
import { weekKey } from '../../src/shared/harden104r6'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { logger } from 'firebase-functions'
import { FieldValue } from 'firebase-admin/firestore'
import { db, worldRef, playerRef, requireAuth, existingPlayers } from './common'
import { isAdmin } from './admin'
import { weekId } from '../../src/shared/sternenruf'
import { weekOver } from '../../src/shared/harden103'
import { weeklyDefOf, weeklyPrize, weeklyTop, type WeeklyDoc } from '../../src/shared/weekly'

/** Zahlt die Preise einer abgelaufenen Woche aus (nur einmal). Gibt die Zahl der Belohnten zurück. */
export async function payWeekly(week: string): Promise<number> {
  return db.runTransaction(async (tx) => {
    const ref = worldRef.collection('weekly').doc(week)
    const s = await tx.get(ref)
    const d = s.data() as WeeklyDoc | undefined
    if (!d || d.paid) return 0
    const top = weeklyTop(d, 1000)
    let n = 0
    const alive = await existingPlayers(tx, top.filter((t, i) => weeklyPrize(i, t.points)).map((t) => t.uid))
    top.forEach((t, i) => {
      const c = weeklyPrize(i, t.points)
      if (!c || !alive.has(t.uid)) return   // gelöschte Konten bekommen nichts
      n++
      tx.update(playerRef(t.uid), { chronit: FieldValue.increment(c) })
    })
    tx.update(ref, { paid: true, paidAt: Date.now() })
    if (top[0]) tx.set(worldRef.collection('ticker').doc(), { text: `🐋 ${weeklyDefOf(d.key).name} ist weitergezogen. Wochensieger: ${top[0].name} mit ${top[0].points} Punkten`, at: Date.now() })
    return n
  })
}

// Montags 01:30 Berliner Zeit: Die Woche (Montag 00:00 MEZ) ist dann in Sommer und Winter sicher vorbei
export const weeklyPayout = onSchedule({ schedule: '30 1 * * 1', timeZone: 'Europe/Berlin', region: 'europe-west3', retryCount: 3 }, async () => {
  const n = await payWeekly(weekId(Date.now() - 2 * 3_600_000))
  logger.info(`Wochenwal: ${n} Kommandanten belohnt`)
})

/** Admin: eine Woche sofort abrechnen (für Tests und Nachholen). */
export const adminPayWeekly = onCall(async (req) => {
  requireAuth(req)
  if (!isAdmin(req)) throw new HttpsError('permission-denied', 'Nur für Admins.')
  const week = weekKey(req.data?.week) ?? ''
  if (!week) throw new HttpsError('invalid-argument', 'Woche fehlt.')
  if (!weekOver(week, weekId(Date.now()))) throw new HttpsError('failed-precondition', 'Diese Woche läuft noch. Abrechnen geht erst nach dem Wochenende.')
  return { ok: true, paid: await payWeekly(week) }
})
