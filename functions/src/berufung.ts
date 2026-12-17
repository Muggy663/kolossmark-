// Berufung wählen (Bollwerk, Quellwal, Klingenwal, Seher). Die erste Wahl ist frei, ein Wechsel erst nach einer Woche.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { berufungBlock, isBerufung } from '../../src/shared/berufung'
import { db, playerRef, colossusRef, requireAuth } from './common'

export const chooseBerufung = onCall(async (req) => {
  const uid = requireAuth(req)
  const want = req.data?.berufung
  if (!isBerufung(want)) throw new HttpsError('invalid-argument', 'Unbekannte Berufung.')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const snap = await tx.get(playerRef(uid))
    if (!snap.exists) throw new HttpsError('failed-precondition', 'Kein Spielstand vorhanden.')
    const d = snap.data() as { buildings?: Record<string, number>; berufung?: string; berufungAt?: number }
    const block = berufungBlock(d.buildings?.nervenzentrum ?? 1, d.berufung, d.berufungAt, now, want)
    if (block) throw new HttpsError('failed-precondition', block)
    tx.update(playerRef(uid), { berufung: want, berufungAt: now })
    tx.update(colossusRef(uid), { berufung: want })
  })
  return { ok: true, berufung: want }
})
