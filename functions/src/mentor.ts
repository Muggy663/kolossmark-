// Mentoren: Neulinge wählen in den ersten Tagen einen erfahrenen Kommandanten.
import { nameLookup } from '../../src/shared/harden104r6'
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import {
  MENTOR_WINDOW_MS, MENTOR_MIN_HERZ, MENTOR_MAX, MENTOR_STEPS, MENTEE_GIFT, MENTOR_PAYOUT_MIN_AGE_MS, mentorDue, type MenteeInfo,
} from '../../src/shared/mentor'
import { mentorOldEnough, staleMentees, MENTOR_MIN_ACCOUNT_AGE_MS } from '../../src/shared/harden103'
import { db, playerRef, requireAuth, checkSession, type PlayerDoc } from './common'

type MentorDoc = PlayerDoc & { joinedAt?: number; mentor?: string | null; mentees?: Record<string, MenteeInfo> }

/** Schützling wählt seinen Mentor (per Spielername). */
export const setMentor = onCall(async (req) => {
  const uid = requireAuth(req)
  const name = nameLookup(req.data?.name) ?? ''
  if (!/^[a-z0-9äöüß _-]{3,20}$/.test(name)) throw new HttpsError('invalid-argument', 'Bitte den Spielernamen deines Mentors eingeben.')
  await db.runTransaction(async (tx) => {
    const nameSnap = await tx.get(db.doc(`names/${name}`))
    const mentorUid = nameSnap.data()?.uid as string | undefined
    if (!mentorUid) throw new HttpsError('not-found', 'Diesen Kommandanten gibt es nicht.')
    if (mentorUid === uid) throw new HttpsError('invalid-argument', 'Du kannst nicht dein eigener Mentor sein.')
    const [meSnap, mSnap] = await Promise.all([tx.get(playerRef(uid)), tx.get(playerRef(mentorUid))])
    const me = meSnap.data() as MentorDoc | undefined
    const m = mSnap.data() as MentorDoc | undefined
    if (!me || !m) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
    checkSession(me, req)
    if (me.mentor) throw new HttpsError('failed-precondition', 'Du hast schon einen Mentor.')
    if (!me.joinedAt || Date.now() - me.joinedAt > MENTOR_WINDOW_MS) throw new HttpsError('failed-precondition', 'Einen Mentor wählt man in den ersten 7 Tagen.')
    if ((m.buildings?.nervenzentrum ?? 1) < MENTOR_MIN_HERZ) throw new HttpsError('failed-precondition', `Ein Mentor braucht mindestens Kolossherz ${MENTOR_MIN_HERZ}.`)
    if (!mentorOldEnough(m.joinedAt, Date.now())) throw new HttpsError('failed-precondition', `Dieses Konto ist noch zu jung für einen Mentor (mindestens ${Math.round(MENTOR_MIN_ACCOUNT_AGE_MS / 86_400_000)} Tage).`)
    // Gelöschte oder abgewanderte Schützlinge halten keinen Platz besetzt
    const menteeIds = Object.keys(m.mentees ?? {})
    let staleIds: string[] = []
    if (menteeIds.length >= MENTOR_MAX) {
      const snaps = await tx.getAll(...menteeIds.map((id) => playerRef(id)))
      staleIds = staleMentees(menteeIds, new Set(snaps.filter((s) => s.exists && (s.data() as MentorDoc).mentor === mentorUid).map((s) => s.id)))
    }
    if (menteeIds.length - staleIds.length >= MENTOR_MAX) throw new HttpsError('failed-precondition', 'Dieser Mentor betreut schon genug Schützlinge.')
    if (m.mentor === uid) throw new HttpsError('failed-precondition', 'Ihr könnt nicht gegenseitig Mentor sein.')
    tx.update(playerRef(uid), {
      mentor: mentorUid, mentorName: m.name,
      chronit: FieldValue.increment(MENTEE_GIFT.chronit),
      'res.erz': FieldValue.increment(MENTEE_GIFT.erz), 'res.kristall': FieldValue.increment(MENTEE_GIFT.kristall), 'res.plasma': FieldValue.increment(MENTEE_GIFT.plasma),
    })
    tx.update(playerRef(mentorUid), { [`mentees.${uid}`]: { name: me.name, paid: 0 }, ...Object.fromEntries(staleIds.map((id) => [`mentees.${id}`, FieldValue.delete()])) })
  })
  return { ok: true }
})

/** Mentor holt die Belohnungen für die Meilensteine seiner Schützlinge ab. */
export const claimMentor = onCall(async (req) => {
  const uid = requireAuth(req)
  let chronit = 0, res = 0
  let tooYoung = false
  await db.runTransaction(async (tx) => {
    const meSnap = await tx.get(playerRef(uid))
    const me = meSnap.data() as MentorDoc | undefined
    if (!me) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
    checkSession(me, req)
    tooYoung = false
    chronit = 0; res = 0
    const ids = Object.keys(me.mentees ?? {})
    if (!ids.length) throw new HttpsError('failed-precondition', 'Du hast noch keine Schützlinge.')
    const snaps = await Promise.all(ids.map((id) => tx.get(playerRef(id))))
    const update: Record<string, unknown> = {}
    const gone = new Set<string>()
    snaps.forEach((s, i) => {
      const d = s.data() as MentorDoc | undefined
      const info = me.mentees![ids[i]]
      if (!d || d.mentor !== uid) { gone.add(ids[i]); return }
      const age = typeof d.joinedAt === 'number' ? Date.now() - d.joinedAt : undefined
      const due = mentorDue(d.buildings?.nervenzentrum ?? 1, info.paid, age)
      if (!due.length) {
        if (age !== undefined && age < MENTOR_PAYOUT_MIN_AGE_MS && mentorDue(d.buildings?.nervenzentrum ?? 1, info.paid).length) tooYoung = true
        return
      }
      for (const k of due) { chronit += MENTOR_STEPS[k].chronit; res += MENTOR_STEPS[k].res }
      update[`mentees.${ids[i]}.paid`] = due[due.length - 1] + 1
    })
    if (!chronit && tooYoung) throw new HttpsError('failed-precondition', 'Deine Schützlinge sind noch zu neu. Die Belohnung gibt es, sobald ihr Konto 3 Tage alt ist.')
    if (!chronit) throw new HttpsError('failed-precondition', 'Gerade ist nichts fällig. Deine Schützlinge müssen erst wachsen.')
    // Verschwundene Schützlinge bei dieser Gelegenheit austragen
    for (const id of staleMentees(ids, new Set(ids.filter((x) => !gone.has(x))))) update[`mentees.${id}`] = FieldValue.delete()
    tx.update(playerRef(uid), {
      ...update, chronit: FieldValue.increment(chronit),
      'res.erz': FieldValue.increment(res), 'res.kristall': FieldValue.increment(Math.round(res * 0.7)), 'res.plasma': FieldValue.increment(Math.round(res * 0.3)),
    })
  })
  return { ok: true, chronit, res }
})
