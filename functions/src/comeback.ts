// Rückkehr-Erinnerung: zweimal am Tag prüfen, wer 24 bis 48 Stunden (und noch einmal 5 bis 6 Tage) fehlt, und höchstens je einmal je Abwesenheit anstupsen.
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { logger } from 'firebase-functions/v2'
import { shouldRemind, shouldRemindLate, comebackText, LATE_TEXT, COMEBACK_FROM, COMEBACK_UNTIL, COMEBACK_LATE_FROM, COMEBACK_LATE_UNTIL } from '../../src/shared/comeback'
import { db, playerRef } from './common'
import { sendPushes, type Push } from './push'
type Doc = { session?: { at?: number }; remindedAt?: number; remindedLateAt?: number; pushTokens?: string[]; dormant?: string | null; cloakedSince?: number | null; name?: string }
export async function sendComebacks(now = Date.now()): Promise<number> {
  const [snap, late] = await Promise.all([
    db.collection('players').where('session.at', '>=', now - COMEBACK_UNTIL).where('session.at', '<', now - COMEBACK_FROM).limit(300).get(),
    db.collection('players').where('session.at', '>=', now - COMEBACK_LATE_UNTIL).where('session.at', '<', now - COMEBACK_LATE_FROM).limit(300).get(),
  ])
  const list: Push[] = []
  for (const s of snap.docs) {
    const d = s.data() as Doc
    if (!shouldRemind({ sessionAt: d.session?.at, remindedAt: d.remindedAt, tokens: d.pushTokens?.length ?? 0, dormant: d.dormant, cloaked: !!d.cloakedSince }, now)) continue
    // Ein fehlgeschlagenes Update (z. B. gerade gelöschtes Konto) darf nicht den ganzen Lauf samt aller Meldungen kippen
    if (!(await playerRef(s.id).update({ remindedAt: now }).then(() => true, () => false))) continue
    list.push({ uid: s.id, title: `${d.name ?? 'Kommandant'}, dein Wal wartet`, body: comebackText(s.id), tag: 'comeback' })
  }
  for (const s of late.docs) {
    const d = s.data() as Doc
    if (!shouldRemindLate({ sessionAt: d.session?.at, remindedLateAt: d.remindedLateAt, tokens: d.pushTokens?.length ?? 0, dormant: d.dormant, cloaked: !!d.cloakedSince }, now)) continue
    if (!(await playerRef(s.id).update({ remindedLateAt: now }).then(() => true, () => false))) continue
    list.push({ uid: s.id, title: `${d.name ?? 'Kommandant'}, komm zurück`, body: LATE_TEXT, tag: 'comeback-late' })
  }
  await sendPushes(list)
  return list.length
}
export const comebackTick = onSchedule({ schedule: '0 10,17 * * *', timeZone: 'Europe/Berlin', region: 'europe-west3' }, async () => {
  const n = await sendComebacks()
  if (n) logger.info(`Rückkehr-Erinnerung: ${n} Nachrichten`)
})