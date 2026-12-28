// Sternenruf: gemeinsames Wochenziel aller Kommandanten.
import { weekKey } from '../../src/shared/harden104r6'
import { FieldValue, type Transaction } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS } from '../../src/shared/economy'
import { dailyReward } from '../../src/shared/daily'
import {
  weekId, weekIndex, weekTheme, rufTarget, rufClaimable, RUF_CHRONIT, RUF_TIER_NAMES, type RufKind, type RufDoc,
} from '../../src/shared/sternenruf'
import { db, worldRef, playerRef, requireAuth, stateFields, loadPlayer } from './common'

export const rufRef = (id: string) => worldRef.collection('ruf').doc(id)

/** Beitrag zum Wochenziel verbuchen (nur Schreibzugriff, darf nach allen Lesezugriffen der Transaktion stehen). */
export function rufBump(tx: Transaction, uid: string, name: string, kind: RufKind, n: number, now: number) {
  if (!(n > 0) || weekTheme(now).kind !== kind) return
  // Konten des automatischen Live-Tests (scripts/live-check.mjs) zählen nicht
  if (/^testpilot[a-z0-9]{1,5}$/i.test(name)) return
  tx.set(rufRef(weekId(now)), {
    kind, total: FieldValue.increment(n), contrib: { [uid]: FieldValue.increment(n) }, names: { [uid]: name },
  }, { merge: true })
}

/** Beitrag zurücknehmen (z. B. abgebrochener Auftrag). Höchstens so viel, wie der Spieler beigetragen hat. */
export function rufUnbump(tx: Transaction, snap: FirebaseFirestore.DocumentSnapshot, uid: string, kind: RufKind, n: number, now: number) {
  const d = snap.data() as RufDoc | undefined
  if (!d || d.kind !== kind || weekTheme(now).kind !== kind) return
  const take = Math.min(n, d.contrib?.[uid] ?? 0)
  if (!(take > 0)) return
  tx.set(snap.ref, { total: FieldValue.increment(-take), contrib: { [uid]: FieldValue.increment(-take) } }, { merge: true })
}

/** Ziel der laufenden Woche festlegen (einmal, nach Zahl der aktiven Spieler). */
export async function ensureRufTarget(activePlayers: number, now = Date.now()) {
  const ref = rufRef(weekId(now))
  const snap = await ref.get()
  if (snap.exists && snap.data()?.target) return
  const kind = weekTheme(now).kind
  await ref.set({ kind, target: rufTarget(kind, activePlayers), ...(snap.exists ? {} : { total: 0 }) }, { merge: true })
}

/** Belohnungen der erreichten Stufen abholen (laufende oder letzte Woche). */
export const claimRuf = onCall(async (req) => {
  const uid = requireAuth(req)
  const week = weekKey(req.data?.week) ?? ''
  const now = Date.now()
  const idx = Number(week.slice(1))
  if (!week || idx > weekIndex(now) || idx < weekIndex(now) - 1) throw new HttpsError('invalid-argument', 'Diese Woche ist vorbei.')
  let got: number[] = []
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const rSnap = await tx.get(rufRef(week))
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const claimed = ((doc as typeof doc & { ruf?: Record<string, number> }).ruf ?? {})[week] ?? -1
    const rd = rSnap.data() as RufDoc | undefined
    if (rd && !rd.target) throw new HttpsError('failed-precondition', 'Das Wochenziel wird gerade berechnet. Versuch es in ein paar Minuten noch einmal.')
    got = rufClaimable(rd, uid, claimed)
    if (!got.length) throw new HttpsError('failed-precondition', 'Gerade gibt es keine Stufe abzuholen. Trage etwas bei oder warte, bis die nächste Stufe erreicht ist.')
    for (const t of got) {
      const r = dailyReward(state, true)
      for (const k of RESOURCE_KEYS) state.res[k] += r[k] * (t + 1)
      state.chronit += RUF_CHRONIT[t]
    }
    tx.update(playerRef(uid), { ...(written = stateFields(state)), [`ruf.${week}`]: got[got.length - 1] })
  })
  return { ok: true, tiers: got.map((t) => RUF_TIER_NAMES[t]), state: written }
})
