// Push-Benachrichtigungen über Firebase Cloud Messaging.
import { FieldValue } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import * as logger from 'firebase-functions/logger'
import { db, playerRef, requireAuth } from './common'

export const registerPush = onCall(async (req) => {
  const uid = requireAuth(req)
  const token = String(req.data?.token ?? '')
  if (token.length < 20 || token.length > 4096) throw new HttpsError('invalid-argument', 'Ungültiges Token.')
  const ref = playerRef(uid)
  // Ein Gerät gehört zu einem Konto: Wechselt jemand das Konto am selben Gerät, bekommt das alte keine Meldungen des neuen mehr
  const others = await db.collection('players').where('pushTokens', 'array-contains', token).limit(10).get()
  for (const o of others.docs) if (o.id !== uid) await o.ref.update({ pushTokens: FieldValue.arrayRemove(token) })
  const tokens = (((await ref.get()).data()?.pushTokens ?? []) as string[]).filter((t) => t !== token)
  await ref.update({ pushTokens: [...tokens.slice(-4), token] })
  return { ok: true }
})

export interface Push { uid: string; title: string; body: string; tag?: string }

/** Sendet Pushes (best effort). Ungültige Tokens werden entfernt. */
export async function sendPushes(list: Push[]) {
  if (!list.length || process.env.FUNCTIONS_EMULATOR === 'true') return
  for (const p of list) {
    if (p.uid.startsWith('npc:')) continue
    try {
      const snap = await playerRef(p.uid).get()
      const tokens = (snap.data()?.pushTokens ?? []) as string[]
      if (!tokens.length) continue
      const res = await getMessaging().sendEachForMulticast({
        tokens,
        notification: { title: p.title, body: p.body },
        webpush: { notification: { icon: '/icon-192.png', badge: '/badge.png', tag: p.tag }, fcmOptions: { link: '/' } },
      })
      const bad = res.responses.map((r, i) => (!r.success ? tokens[i] : null)).filter(Boolean) as string[]
      if (bad.length) await playerRef(p.uid).update({ pushTokens: FieldValue.arrayRemove(...bad) })
    } catch (e) { logger.warn('Push fehlgeschlagen', p.uid, e) }
  }
  void db
}
