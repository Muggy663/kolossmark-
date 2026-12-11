// Sitzungen (ein aktives Gerät pro Konto) und Community-Feedback.
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db, playerRef, requireAuth, type PlayerDoc } from './common'
import {
  FEEDBACK_CATEGORIES, FEEDBACK_TITLE_MAX, FEEDBACK_TEXT_MAX, FEEDBACK_PER_DAY,
} from '../../src/shared/community'

/** Macht dieses Gerät zum aktiven Gerät. Andere Geräte werden dadurch abgemeldet. */
export const claimSession = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.session ?? '')
  if (!/^[a-z0-9-]{8,64}$/i.test(id)) throw new HttpsError('invalid-argument', 'Ungültige Sitzung.')
  const device = String(req.data?.device ?? '').slice(0, 60)
  const ref = playerRef(uid)
  const snap = await ref.get()
  if (!snap.exists) throw new HttpsError('failed-precondition', 'Kein Spielstand vorhanden.')
  await ref.update({ session: { id, at: Date.now(), device } })
  return { ok: true, now: Date.now() }
})

const feedback = db.collection('feedback')

/** Reicht Feedback oder eine Idee ein (max. 5 pro Tag). */
export const submitFeedback = onCall(async (req) => {
  const uid = requireAuth(req)
  const category = String(req.data?.category ?? '')
  const title = String(req.data?.title ?? '').trim().slice(0, FEEDBACK_TITLE_MAX)
  const text = String(req.data?.text ?? '').trim().slice(0, FEEDBACK_TEXT_MAX)
  const version = String(req.data?.version ?? '').slice(0, 20)
  const device = String(req.data?.device ?? '').slice(0, 120)
  if (!FEEDBACK_CATEGORIES.some((c) => c.key === category)) throw new HttpsError('invalid-argument', 'Unbekannte Kategorie.')
  if (title.length < 4) throw new HttpsError('invalid-argument', 'Der Titel braucht mindestens 4 Zeichen.')
  if (text.length < 10) throw new HttpsError('invalid-argument', 'Beschreibe dein Anliegen in mindestens 10 Zeichen.')

  const p = (await playerRef(uid).get()).data() as PlayerDoc | undefined
  const since = Date.now() - 24 * 3_600_000
  const recent = await feedback.where('author', '==', uid).where('createdAt', '>', since).count().get()
  if (recent.data().count >= FEEDBACK_PER_DAY) {
    throw new HttpsError('resource-exhausted', `Maximal ${FEEDBACK_PER_DAY} Beiträge pro Tag. Danke für deinen Eifer!`)
  }
  const ref = await feedback.add({
    author: uid, authorName: p?.name ?? 'Unbekannt', category, title, text, version, device,
    status: 'neu', votes: 1, voters: [uid], createdAt: Date.now(),
  })
  return { ok: true, id: ref.id }
})

/** Stimme für eine Idee abgeben oder zurückziehen. */
export const voteFeedback = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  if (!id) throw new HttpsError('invalid-argument', 'Kein Beitrag angegeben.')
  let voted = false
  await db.runTransaction(async (tx) => {
    const ref = feedback.doc(id)
    const s = await tx.get(ref)
    if (!s.exists) throw new HttpsError('not-found', 'Beitrag nicht gefunden.')
    const voters = (s.data()!.voters ?? []) as string[]
    voted = !voters.includes(uid)
    tx.update(ref, {
      voters: voted ? FieldValue.arrayUnion(uid) : FieldValue.arrayRemove(uid),
      votes: voters.length + (voted ? 1 : -1),
    })
  })
  return { ok: true, voted }
})
