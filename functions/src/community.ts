// Sitzungen (ein aktives Gerät pro Konto) und Community-Feedback.
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db, playerRef, herdRef, requireAuth, docIdOf, type PlayerDoc } from './common'
import { herdDailyChronit, type Herd } from '../../src/shared/herds'
import { cleanText } from '../../src/shared/guards'
import { welcomeGift, catchUpFor, CATCHUP_DAYS, type WelcomeGift, type CatchUp } from '../../src/shared/welcome'
import { seasonId, seasonSnapOf, type SeasonSnap } from '../../src/shared/season'
import { weekId } from '../../src/shared/sternenruf'
import {
  FEEDBACK_CATEGORIES, FEEDBACK_TITLE_MAX, FEEDBACK_TEXT_MAX, FEEDBACK_PER_DAY,
} from '../../src/shared/community'
import { newReturnMark } from '../../src/shared/p3onboard'
import { wakeDormant } from './dormant'
import { syncPublicOutposts } from './outposts'
import { dayOf, loginStreakBonus } from '../../src/shared/daily'

/** Macht dieses Gerät zum aktiven Gerät. Andere Geräte werden dadurch abgemeldet. */
export const claimSession = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.session ?? '')
  if (!/^[a-z0-9-]{8,64}$/i.test(id)) throw new HttpsError('invalid-argument', 'Ungültige Sitzung.')
  const device = cleanText(req.data?.device, 60).replace(/\n/g, ' ')
  const ref = playerRef(uid)
  const woke = await wakeDormant(uid)   // Winterschlaf beenden bzw. Archiv wiederherstellen
  await syncPublicOutposts(uid).catch(() => {})   // Außenposten aus älteren Versionen öffentlich eintragen
  let bonus: { streak: number; chronit: number; erz: number; herd: number } | null = null
  let welcome: WelcomeGift | null = null
  let review: Record<string, number> | null = null
  let catchUp: CatchUp | null = null
  let awaySince: number | null = null
  await db.runTransaction(async (tx) => {
    welcome = null; bonus = null; review = null; catchUp = null; awaySince = null   // bei Wiederholung der Transaktion neu bestimmen
    const snap = await tx.get(ref)
    if (!snap.exists) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
    const d = snap.data() as PlayerDoc & { streak?: { day: string; count: number } }
    const herd = d.herdId ? (await tx.get(herdRef(d.herdId))).data() as Herd | undefined : undefined
    // Rückkehr-Bericht: letzter Besuch vor dieser Anmeldung (der Client fasst die Berichte seitdem zusammen)
    awaySince = d.session?.at ?? null
    const update: { [k: string]: object | number | string } = { session: { id, at: Date.now(), device } }
    // Wochenrückblick: beim ersten Besuch einer neuen Woche die Taten der Vorwoche zusammenfassen
    const wk = weekId(Date.now())
    const ws = (d as typeof d & { weekSnap?: { week: string; stats: Record<string, number> } }).weekSnap
    const cur = ((d as typeof d & { stats?: Record<string, number> }).stats ?? {}) as Record<string, number>
    if (!ws || ws.week !== wk) {
      if (ws) {
        const diff: Record<string, number> = {}
        for (const k of Object.keys(cur)) { const v = (cur[k] ?? 0) - (ws.stats[k] ?? 0); if (v > 0) diff[k] = v }
        review = Object.keys(diff).length ? diff : null
      }
      update.weekSnap = { week: wk, stats: { ...cur } }
    }
    // Saison: Startstand beim ersten Besuch im Monat (gezählt wird, was danach dazukommt)
    const sid = seasonId(Date.now())
    if ((d as typeof d & { seasonSnap?: SeasonSnap }).seasonSnap?.id !== sid) update.seasonSnap = seasonSnapOf(sid, cur)
    // Willkommen zurück nach längerer Pause (gemessen an der letzten Anmeldung)
    const gift = welcomeGift(Date.now() - (d.session?.at ?? Date.now()), d.buildings?.nervenzentrum ?? 1)
    // v0.105 p3: Rückkehrer-Paket je Pause (ab 7 Tagen) vormerken, abgeholt wird es über claimReturnPack
    const rMark = newReturnMark(d.session?.at, Date.now())
    if (rMark) update.returnPack = rMark
    if (gift) {
      welcome = gift
      update.chronit = FieldValue.increment(gift.chronit)
      update['res.erz'] = FieldValue.increment(gift.erz)
      update['res.kristall'] = FieldValue.increment(gift.kristall)
      update['res.plasma'] = FieldValue.increment(gift.plasma)
    }
    // Rückenwind: festhängende Kolosse bis Kolossherz 4 (nach dem Jungtier-Schub, höchstens alle 14 Tage).
    // Der Schub gilt ab jetzt; die Zeit seit dem letzten Stand wird beim nächsten Abgleich mit verrechnet (kleines Geschenk obendrauf).
    const dd = d as typeof d & { catchUpAt?: number; boostUntil?: number }
    const shipCount = Object.values(d.ships ?? {}).reduce<number>((a, b) => a + (Number(b) || 0), 0)
    const cu = catchUpFor({ herz: d.buildings?.nervenzentrum ?? 1, boostUntil: dd.boostUntil, catchUpAt: dd.catchUpAt, shipCount }, Date.now())
    const cuChronit = cu?.chronit ?? 0
    if (cu) {
      catchUp = cu
      update.boostUntil = Date.now() + CATCHUP_DAYS * 86_400_000
      update.catchUpAt = Date.now()
      if (cu.ships) for (const [k, n] of Object.entries(cu.ships)) update[`ships.${k}`] = FieldValue.increment(n)
      update.chronit = FieldValue.increment(cuChronit + ((welcome as WelcomeGift | null)?.chronit ?? 0))
    }
    // Tagesserie: erster Besuch des Tages bringt einen wachsenden Bonus.
    // Ein verpasster Tag halbiert die Serie nur (kein harter Neustart).
    const today = dayOf(Date.now())
    const prev = d.streak
    if (prev?.day !== today) {
      const yesterday = dayOf(Date.now() - 24 * 3_600_000)
      const count = !prev ? 1 : prev.day === yesterday ? prev.count + 1 : Math.max(1, Math.floor(prev.count / 2))
      const herdChronit = herdDailyChronit(herd?.projects)
      const base = loginStreakBonus(count)
      const chronit = base.chronit + herdChronit
      const erz = base.erz
      update.streak = { day: today, count }
      update.chronit = FieldValue.increment(chronit + ((welcome as WelcomeGift | null)?.chronit ?? 0) + cuChronit)
      update['res.erz'] = FieldValue.increment(erz + (welcome?.erz ?? 0))
      bonus = { streak: count, chronit, erz, herd: herdChronit }
    }
    tx.update(ref, update)
  })
  return { ok: true, now: Date.now(), bonus, welcome, review, woke, catchUp, awaySince }
})

const feedback = db.collection('feedback')

/** Reicht Feedback oder eine Idee ein (max. 5 pro Tag). */
export const submitFeedback = onCall(async (req) => {
  const uid = requireAuth(req)
  const category = String(req.data?.category ?? '')
  const title = cleanText(req.data?.title, FEEDBACK_TITLE_MAX).replace(/\n/g, ' ')
  const text = cleanText(req.data?.text, FEEDBACK_TEXT_MAX)
  const version = cleanText(req.data?.version, 20).replace(/\n/g, ' ')
  const device = cleanText(req.data?.device, 120).replace(/\n/g, ' ')
  if (!FEEDBACK_CATEGORIES.some((c) => c.key === category)) throw new HttpsError('invalid-argument', 'Unbekannte Kategorie.')
  if (title.length < 4) throw new HttpsError('invalid-argument', 'Der Titel braucht mindestens 4 Zeichen.')
  if (text.length < 10) throw new HttpsError('invalid-argument', 'Beschreibe dein Anliegen in mindestens 10 Zeichen.')

  const p = (await playerRef(uid).get()).data() as PlayerDoc | undefined
  const since = Date.now() - 24 * 3_600_000
  const recent = await feedback.where('author', '==', uid).where('createdAt', '>', since).count().get()
  if (recent.data().count >= FEEDBACK_PER_DAY) {
    throw new HttpsError('resource-exhausted', `Maximal ${FEEDBACK_PER_DAY} Beiträge pro Tag. Danke für deinen Eifer!`)
  }
  // Öffentlich nur die Geräteart („PC“, „Handy/Tablet“); den Browser-Kennstring liest nur der Admin (private/meta)
  const ref = feedback.doc()
  const batch = db.batch()
  batch.set(ref, {
    author: uid, authorName: p?.name ?? 'Unbekannt', category, title, text, version, device: device.split(' · ')[0].slice(0, 30),
    status: 'neu', votes: 1, voters: [uid], createdAt: Date.now(),
  })
  batch.set(ref.collection('private').doc('meta'), { device })
  await batch.commit()
  return { ok: true, id: ref.id }
})

/** Stimme für eine Idee abgeben oder zurückziehen. */
export const voteFeedback = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.id, 'Der Beitrag')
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
