// Berichte löschen: einzeln, alle eigenen, und automatisch nach 48 Stunden.
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import * as logger from 'firebase-functions/logger'
import { worldRef, db, requireAuth, docIdOf } from './common'
import { chunk, drainQuery } from '../../src/shared/harden103'

export const REPORT_TTL_MS = 48 * 3_600_000
const reports = db.collection('reports')

/** Entfernt den Spieler aus den Teilnehmern; ohne Teilnehmer wird der Bericht gelöscht. */
async function leave(ref: FirebaseFirestore.DocumentReference, uid: string) {
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref)
    if (!s.exists) return
    const parts = (s.data()?.participants ?? []) as string[]
    if (!parts.includes(uid)) throw new HttpsError('permission-denied', 'Das ist nicht dein Bericht.')
    if (parts.length <= 1) tx.delete(ref)
    else tx.update(ref, { participants: FieldValue.arrayRemove(uid) })
  })
}

export const deleteReports = onCall(async (req) => {
  const uid = requireAuth(req)
  if (req.data?.all === true) {
    const snap = await reports.where('participants', 'array-contains', uid).limit(200).get()
    // Je 20 gleichzeitig (eine Transaktion je Bericht): schneller als nacheinander und ohne Lawine
    for (const part of chunk(snap.docs, 20)) await Promise.all(part.map((d) => leave(d.ref, uid).catch(() => {})))
    return { ok: true, removed: snap.size }
  }
  const id = docIdOf(req.data?.id, 'Der Bericht')
  if (!id) throw new HttpsError('invalid-argument', 'Welcher Bericht?')
  await leave(reports.doc(id), uid)
  return { ok: true, removed: 1 }
})

/** Stündlich: Berichte älter als 48 Stunden entfernen. */
export const reportsCleanup = onSchedule({ schedule: 'every 60 minutes', region: 'europe-west3' }, async () => {
  // Verglühte Trümmerfelder und alte Ticker-Meldungen
  const now = Date.now()
  // Gestapelt und in Runden: Bei einem Rückstau (mehr als 450 alte Berichte) räumt ein Lauf bis zu 2250 weg statt nur 450
  const sweep = (q: FirebaseFirestore.Query, size: number, rounds: number) => drainQuery(async () => (await q.limit(size).get()).docs, async (docs) => {
    const batch = db.batch()
    for (const d of docs) batch.delete(d.ref)
    await batch.commit()
  }, size, rounds)
  await sweep(worldRef.collection('fields').where('until', '<', now), 200, 2)
  await sweep(worldRef.collection('ticker').where('at', '<', now - 48 * 3_600_000), 200, 2)
  const n = await sweep(reports.where('createdAt', '<', Date.now() - REPORT_TTL_MS), 450, 5)
  if (n) logger.info(`reportsCleanup: ${n} alte Berichte gelöscht`)
})
