// Berufung wählen (Bollwerk, Quellwal, Klingenwal, Seher). Die erste Wahl ist frei, ein Wechsel nach einer Woche kostenlos, früher gegen Chronit.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { berufungBlock, berufungWechselKosten, isBerufung } from '../../src/shared/berufung'
import { db, playerRef, colossusRef, requireAuth } from './common'

export const chooseBerufung = onCall(async (req) => {
  const uid = requireAuth(req)
  const want = req.data?.berufung
  if (!isBerufung(want)) throw new HttpsError('invalid-argument', 'Unbekannte Berufung.')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const snap = await tx.get(playerRef(uid))
    if (!snap.exists) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
    const d = snap.data() as { buildings?: Record<string, number>; berufung?: string; berufungAt?: number; chronit?: number; dive?: { over: unknown; until: number } }
    if (d.dive && d.dive.over == null && d.dive.until > now) throw new HttpsError('failed-precondition', 'Dein Wal ist gerade im Riss. Wechsle die Berufung nach dem Tauchgang.')
    const block = berufungBlock(d.buildings?.nervenzentrum ?? 1, d.berufung, d.berufungAt, now, want)
    if (block) throw new HttpsError('failed-precondition', block)
    const kosten = berufungWechselKosten(d.berufung, d.berufungAt, now)
    if (kosten > 0 && (d.chronit ?? 0) < kosten) throw new HttpsError('failed-precondition', `Ein früherer Wechsel kostet ${kosten} Chronit.`)
    tx.update(playerRef(uid), { berufung: want, berufungAt: now, ...(kosten > 0 ? { chronit: (d.chronit ?? 0) - kosten } : {}) })
    tx.update(colossusRef(uid), { berufung: want })
  })
  return { ok: true, berufung: want }
})
