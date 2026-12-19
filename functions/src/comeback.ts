// Rückkehr-Erinnerung: zweimal am Tag prüfen, wer 24 bis 48 Stunden fehlt, und höchstens einmal je Abwesenheit anstupsen.
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { logger } from 'firebase-functions/v2'
import { shouldRemind, comebackText, COMEBACK_FROM, COMEBACK_UNTIL } from '../../src/shared/comeback'
import { db, playerRef } from './common'
import { sendPushes, type Push } from './push'
export async function sendComebacks(now = Date.now()): Promise<number> {
  const snap = await db.collection('players').where('session.at', '>=', now - COMEBACK_UNTIL).where('session.at', '<', now - COMEBACK_FROM).limit(300).get()
  const list: Push[] = []
  for (const s of snap.docs) {
    const d = s.data() as { session?: { at?: number }; remindedAt?: number; pushTokens?: string[]; dormant?: string | null; cloakedSince?: number | null; name?: string }
    if (!shouldRemind({ sessionAt: d.session?.at, remindedAt: d.remindedAt, tokens: d.pushTokens?.length ?? 0, dormant: d.dormant, cloaked: !!d.cloakedSince }, now)) continue
    list.push({ uid: s.id, title: `${d.name ?? 'Kommandant'}, dein Wal wartet`, body: comebackText(s.id), tag: 'comeback' })
    await playerRef(s.id).update({ remindedAt: now })
  }
  await sendPushes(list)
  return list.length
}
export const comebackTick = onSchedule({ schedule: '0 10,17 * * *', timeZone: 'Europe/Berlin', region: 'europe-west3' }, async () => {
  const n = await sendComebacks()
  if (n) logger.info(`Rückkehr-Erinnerung: ${n} Nachrichten`)
})
