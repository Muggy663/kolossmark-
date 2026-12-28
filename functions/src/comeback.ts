// Rückkehr-Erinnerung: zweimal am Tag prüfen, wer 24 bis 48 Stunden (und noch einmal 5 bis 6 Tage) fehlt, und höchstens je einmal je Abwesenheit anstupsen.
import { mapInChunks } from '../../src/shared/harden104r6'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { logger } from 'firebase-functions/v2'
import { shouldRemind, shouldRemindLate, comebackText, LATE_TEXT, COMEBACK_FROM, COMEBACK_UNTIL, COMEBACK_LATE_FROM, COMEBACK_LATE_UNTIL } from '../../src/shared/comeback'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { FieldValue } from 'firebase-admin/firestore'
import { returnPackFor } from '../../src/shared/p3onboard'
import { db, playerRef, requireAuth, checkSession, type PlayerDoc } from './common'
import { sendPushes, type Push } from './push'
type Doc = { session?: { at?: number }; remindedAt?: number; remindedLateAt?: number; pushTokens?: string[]; dormant?: string | null; cloakedSince?: number | null; name?: string }
export async function sendComebacks(now = Date.now()): Promise<number> {
  const [snap, late] = await Promise.all([
    db.collection('players').where('session.at', '>=', now - COMEBACK_UNTIL).where('session.at', '<', now - COMEBACK_FROM).limit(300).get(),
    db.collection('players').where('session.at', '>=', now - COMEBACK_LATE_UNTIL).where('session.at', '<', now - COMEBACK_LATE_FROM).limit(300).get(),
  ])
  const list: Push[] = []
  // Die Merker werden je 15 gleichzeitig gesetzt (statt nacheinander): kürzere Laufzeit, gleiche Zahl an Schreibzugriffen
  const first = snap.docs.filter((s) => {
    const d = s.data() as Doc
    return shouldRemind({ sessionAt: d.session?.at, remindedAt: d.remindedAt, tokens: d.pushTokens?.length ?? 0, dormant: d.dormant, cloaked: !!d.cloakedSince }, now)
  })
  // Ein fehlgeschlagenes Update (z. B. gerade gelöschtes Konto) darf nicht den ganzen Lauf samt aller Meldungen kippen
  const ok1 = await mapInChunks(first, 15, (s) => playerRef(s.id).update({ remindedAt: now }).then(() => true, () => false))
  first.forEach((s, i) => {
    if (ok1[i]) list.push({ uid: s.id, title: `${(s.data() as Doc).name ?? 'Kommandant'}, dein Wal wartet`, body: comebackText(s.id), tag: 'comeback' })
  })
  const second = late.docs.filter((s) => {
    const d = s.data() as Doc
    return shouldRemindLate({ sessionAt: d.session?.at, remindedLateAt: d.remindedLateAt, tokens: d.pushTokens?.length ?? 0, dormant: d.dormant, cloaked: !!d.cloakedSince }, now)
  })
  const ok2 = await mapInChunks(second, 15, (s) => playerRef(s.id).update({ remindedLateAt: now }).then(() => true, () => false))
  second.forEach((s, i) => {
    if (ok2[i]) list.push({ uid: s.id, title: `${(s.data() as Doc).name ?? 'Kommandant'}, komm zurück`, body: LATE_TEXT, tag: 'comeback-late' })
  })
  await sendPushes(list)
  return list.length
}
/**
 * v0.105 p3: Rückkehrer-Paket nach mindestens 7 Tagen Pause. claimSession merkt die Pause vor (`returnPack.since`),
 * hier wird sie genau einmal eingelöst (idempotent je Pause).
 */
export const claimReturnPack = onCall(async (req) => {
  const uid = requireAuth(req)
  let out = { chronit: 0, res: 0 }
  await db.runTransaction(async (tx) => {
    out = { chronit: 0, res: 0 }
    const d = (await tx.get(playerRef(uid))).data() as (PlayerDoc & { returnPack?: { since: number; claimed: boolean } }) | undefined
    if (!d) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
    checkSession(d, req)
    if (!d.returnPack || d.returnPack.claimed) throw new HttpsError('failed-precondition', 'Das Rückkehr-Paket ist schon abgeholt.')
    const pack = returnPackFor(d.buildings as never)
    tx.update(playerRef(uid), {
      'returnPack.claimed': true, 'returnPack.at': Date.now(),
      chronit: FieldValue.increment(pack.chronit),
      'res.erz': FieldValue.increment(pack.res.erz), 'res.kristall': FieldValue.increment(pack.res.kristall), 'res.plasma': FieldValue.increment(pack.res.plasma),
    })
    out = { chronit: pack.chronit, res: pack.res.erz + pack.res.kristall + pack.res.plasma }
  })
  return { ok: true, ...out }
})
export const comebackTick = onSchedule({ schedule: '0 10,17 * * *', timeZone: 'Europe/Berlin', region: 'europe-west3' }, async () => {
  const n = await sendComebacks()
  if (n) logger.info(`Rückkehr-Erinnerung: ${n} Nachrichten`)
})