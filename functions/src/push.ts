// Push-Benachrichtigungen über Firebase Cloud Messaging.
import { logId, logErr, mapInChunks } from '../../src/shared/harden104r6'
import { FieldValue } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import * as logger from 'firebase-functions/logger'
import { isPushToken, capPushes } from '../../src/shared/harden103'
import { db, playerRef, requireAuth } from './common'

export const registerPush = onCall(async (req) => {
  const uid = requireAuth(req)
  const token = req.data?.token
  if (!isPushToken(token)) throw new HttpsError('invalid-argument', 'Ungültiges Token.')
  const ref = playerRef(uid)
  // Ein Gerät gehört zu einem Konto: Wechselt jemand das Konto am selben Gerät, bekommt das alte keine Meldungen des neuen mehr
  const others = await db.collection('players').where('pushTokens', 'array-contains', token).limit(10).get()
  await mapInChunks(others.docs.filter((o) => o.id !== uid), 5, (o) => o.ref.update({ pushTokens: FieldValue.arrayRemove(token) }).catch(() => {}))
  const mine = await ref.get()
  if (!mine.exists) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
  const tokens = ((mine.data()?.pushTokens ?? []) as string[]).filter((t) => t !== token)
  await ref.update({ pushTokens: [...tokens.slice(-4), token] })
  return { ok: true }
})

export interface Push { uid: string; title: string; body: string; tag?: string }

/** Sendet Pushes (best effort). Ungültige Tokens werden entfernt. */
export async function sendPushes(list: Push[]) {
  if (!list.length || process.env.FUNCTIONS_EMULATOR === 'true') return
  // Höchstens drei Meldungen je Empfänger und Aufruf (Marktabrechnung, Kampfberichte): spart Lesezugriffe und Spam
  const tokenCache = new Map<string, string[]>()
  for (const p of capPushes(list, 3)) {
    if (p.uid.startsWith('npc:')) continue
    try {
      let tokens = tokenCache.get(p.uid)
      if (!tokens) { tokens = (((await playerRef(p.uid).get()).data()?.pushTokens ?? []) as string[]); tokenCache.set(p.uid, tokens) }
      if (!tokens.length) continue
      const res = await getMessaging().sendEachForMulticast({
        tokens,
        notification: { title: p.title, body: p.body },
        webpush: { notification: { icon: '/icon-192.png', badge: '/badge.png', tag: p.tag }, fcmOptions: { link: '/' } },
      })
      const bad = res.responses.map((r, i) => (!r.success ? tokens[i] : null)).filter(Boolean) as string[]
      if (bad.length) { await playerRef(p.uid).update({ pushTokens: FieldValue.arrayRemove(...bad) }); tokenCache.set(p.uid, tokens.filter((t) => !bad.includes(t))) }
    } catch (e) { logger.warn('Push fehlgeschlagen', logId(p.uid), logErr(e)) }
  }
  void db
}
