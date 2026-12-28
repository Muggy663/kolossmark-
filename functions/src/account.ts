// Konto: Daten herunterladen (DSGVO Art. 15/20) und Konto löschen (Art. 17). Wird auch für die Bereinigung alter Archive genutzt.
import { logId, logErr } from '../../src/shared/harden104r6'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { logger } from 'firebase-functions/v2'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, FieldPath } from 'firebase-admin/firestore'
import { db, worldRef, playerRef, colossusRef, herdRef, requireAuth } from './common'
import { getHerd, removeMember } from './herds'
import { outpostRef } from './outposts'
import { outpostId, type Outpost } from '../../src/shared/outposts'
import { chunk, drainQuery } from '../../src/shared/harden103'

type AnyDoc = Record<string, unknown> & { name?: string; herdId?: string | null; colonies?: { id: string }[]; archivedColonies?: { id: string }[]; outposts?: Outpost[]; archivedOutposts?: Outpost[] }

const BATCH = 400
/** Dokumente in Stapeln löschen (Firestore erlaubt höchstens 500 Schreibvorgänge je Stapel). */
async function dropDocs(refs: FirebaseFirestore.DocumentReference[]) {
  for (const part of chunk(refs, BATCH)) { const b = db.batch(); for (const r of part) b.delete(r); await b.commit() }
}
/** Löscht alle Daten eines Spielers (Spielstand, Koloss, Name, Außenposten, Flotten, Berichte-Zuordnung, Feedback, Marktangebote) und das Anmeldekonto. */
export async function deleteAccountData(uid: string): Promise<void> {
  const d = (await playerRef(uid).get()).data() as AnyDoc | undefined
  const colossusExists = (await colossusRef(uid).get()).exists
  // Herde verlassen (Anführung geht weiter, eine leere Herde löst sich auf); eigene Chatnachrichten entfernen
  if (d?.herdId && colossusExists) {
    // In Runden bis nichts mehr übrig ist (früher blieben bei mehr als 500 Nachrichten Reste in der Herde)
    const mq = herdRef(d.herdId).collection('messages').where('uid', '==', uid).limit(BATCH)
    await drainQuery(async () => (await mq.get()).docs, (docs) => dropDocs(docs.map((m) => m.ref)), BATCH)
    await db.runTransaction(async (tx) => {
      const herd = await getHerd(tx, d.herdId as string).catch(() => null)
      if (herd) removeMember(tx, herd, uid)
    })
  }
  // Kolonien wieder freigeben
  for (const c of [...(d?.colonies ?? []), ...(d?.archivedColonies ?? [])]) {
    await worldRef.collection('wild').doc(c.id).set({ tamedBy: FieldValue.delete(), tamedName: FieldValue.delete(), tamedAt: FieldValue.delete() }, { merge: true }).catch(() => {})
  }
  // Flotten: eigene löschen, Besatzungen anderer an den eigenen Außenposten heimschicken
  const fq = db.collection('fleets').where('owner', '==', uid).limit(BATCH)
  await drainQuery(async () => (await fq.get()).docs, (docs) => dropDocs(docs.map((f) => f.ref)), BATCH)
  const guards = await db.collection('fleets').where('target', '>=', `op:${uid}:`).where('target', '<', `op:${uid};`).get()
  for (const f of guards.docs.filter((x) => x.data().status === 'stationed')) await f.ref.update({ nextAt: Date.now() }).catch(() => {})
  // Berichte: nur noch für die übrigen Beteiligten sichtbar, reine Eigenberichte werden gelöscht
  const rq = db.collection('reports').where('participants', 'array-contains', uid).limit(BATCH)
  await drainQuery(async () => (await rq.get()).docs, async (docs) => {
    const b = db.batch()
    for (const r of docs) {
      const rest = ((r.data().participants ?? []) as string[]).filter((p) => p !== uid)
      if (rest.length) b.update(r.ref, { participants: rest }); else b.delete(r.ref)
    }
    await b.commit()
  }, BATCH)
  for (const f of (await db.collection('feedback').where('author', '==', uid).get()).docs) await db.recursiveDelete(f.ref)
  // Eigene Angebote: Höchstgebote anderer Spieler zurückgeben, dann löschen
  for (const o of (await db.collection('market').where('seller', '==', uid).get()).docs) {
    const bid = (o.data().auction?.bid ?? null) as { uid: string; amount: number } | null
    const key = String(o.data().want?.key ?? '')
    if (bid && bid.uid !== uid && key) {
      const field = /^(erz|kristall|plasma)$/.test(key) ? 'res' : key.startsWith('frag:') ? 'fragments' : 'goods'
      await playerRef(bid.uid).update(new FieldPath(field, key), FieldValue.increment(bid.amount)).catch(() => {})
    }
    await o.ref.delete()
  }
  // Eigene Höchstgebote auf fremden Auktionen entfernen, damit die Auktion weiterläuft
  for (const o of (await db.collection('market').where('auction.bid.uid', '==', uid).get()).docs) await o.ref.update({ 'auction.bid': null }).catch(() => {})
  // Name, öffentliche Außenposten, Koloss, Spielstand
  if (d?.name) {
    const n = db.doc(`names/${d.name.toLowerCase()}`)
    if ((await n.get()).data()?.uid === uid) await n.delete()
  }
  for (const o of [...(d?.outposts ?? []), ...(d?.archivedOutposts ?? [])]) await outpostRef(outpostId(uid, o.belt)).delete().catch(() => {})
  await colossusRef(uid).delete().catch(() => {})
  await db.recursiveDelete(playerRef(uid))
  await getAuth().deleteUser(uid).catch((e) => { if (e?.code !== 'auth/user-not-found') logger.warn(`Auth-Konto ${logId(uid)} nicht gelöscht`, logErr(e)) })
}

export const deleteMyAccount = onCall(async (req) => {
  const uid = requireAuth(req)
  if (String(req.data?.confirm ?? '').trim().toUpperCase() !== 'LÖSCHEN') throw new HttpsError('invalid-argument', 'Bitte bestätige mit dem Wort LÖSCHEN.')
  await deleteAccountData(uid)
  return { ok: true }
})

/** Alle zu dir gespeicherten Daten als Auskunft (ohne Push-Schlüssel). */
export const exportMyData = onCall(async (req) => {
  const uid = requireAuth(req)
  const [p, c] = await Promise.all([playerRef(uid).get(), colossusRef(uid).get()])
  const player = (p.data() ?? {}) as Record<string, unknown>
  delete player.pushTokens
  const reps = await db.collection('reports').where('participants', 'array-contains', uid).limit(200).get()
  const fb = await db.collection('feedback').where('author', '==', uid).limit(200).get()
  return {
    ok: true,
    exportedAt: Date.now(),
    hinweis: 'Alle zu deinem Konto gespeicherten Daten (Kolossmark). Fragen an muggy89@gmx.de.',
    uid,
    konto: { email: req.auth?.token.email ?? null },
    spielstand: player,
    koloss: c.data() ?? null,
    berichte: reps.docs.map((r) => ({ id: r.id, ...r.data() })),
    feedback: fb.docs.map((r) => ({ id: r.id, ...r.data() })),
    // Auskunft ehrlich kennzeichnen, wenn die Obergrenze erreicht wurde (weitere Einträge auf Anfrage)
    gekuerzt: { berichte: reps.size >= 200, feedback: fb.size >= 200 },
  }
})
