// Winterschlaf und Archiv für Spieler, die nicht mehr kommen (Regeln in src/shared/dormant.ts).
import { logId, logErr } from '../../src/shared/harden104r6'
import { FieldValue } from 'firebase-admin/firestore'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { logger } from 'firebase-functions/v2'
import { HttpsError } from 'firebase-functions/v2/https'
import type { Colony } from '../../src/shared/colonies'
import { HIBERNATE_AFTER, ARCHIVE_AFTER, PURGE_AFTER_ARCHIVE, WAKE_PROTECTION, RESTORE_PROTECTION, dormantStage, lastSeenOf, altName } from '../../src/shared/dormant'
import { db, worldRef, playerRef, colossusRef, stateFields, loadPlayer, type PlayerDoc } from './common'
import { getHerd, removeMember } from './herds'
import { outpostRef, writePublicOutposts } from './outposts'
import { outpostId, type Outpost } from '../../src/shared/outposts'
import { deleteAccountData } from './account'

type Dormant = PlayerDoc & {
  dormant?: 'sleep' | 'archived'; dormantAt?: number; archivedAt?: number
  archivedColossus?: Record<string, unknown>; archivedColonies?: Colony[]; archivedSession?: unknown
  colonies?: Colony[]; protectedUntil?: number
  outposts?: Outpost[]; archivedOutposts?: Outpost[]
}
const nameRef = (name: string) => db.doc(`names/${name.toLowerCase()}`)
const wildRef = (id: string) => worldRef.collection('wild').doc(id)
const hasFleets = async (uid: string) => (await db.collection('fleets').where('owner', '==', uid).count().get()).data().count > 0

/** Winterschlaf: Koloss verschwindet im Tarnnebel. Unterwegs befindliche Flotten werden abgewartet. */
export async function hibernatePlayer(uid: string, now: number): Promise<boolean> {
  if (await hasFleets(uid)) return false
  let did = false
  try {
    await db.runTransaction(async (tx) => {
      did = false
      const { doc, state } = await loadPlayer(tx, uid, now)
      if (state.cloakedSince || (doc as Dormant).dormant) return
      state.cloakedSince = now
      tx.update(playerRef(uid), { ...stateFields(state), dormant: 'sleep', dormantAt: now })
      tx.update(colossusRef(uid), { cloakedSince: now, shieldUntil: 0, hibernating: true })
      did = true
    })
  } catch (e) { logger.warn(`Winterschlaf für ${logId(uid)} fehlgeschlagen`, logErr(e)) }
  return did
}

/** Archiv: Koloss und Name verschwinden von der Karte, der Spielstand bleibt im Spielerdokument. */
export async function archivePlayer(uid: string, now: number): Promise<boolean> {
  if (await hasFleets(uid)) return false
  let did = false
  try {
    await db.runTransaction(async (tx) => {
      did = false
      const [pSnap, cSnap] = await Promise.all([tx.get(playerRef(uid)), tx.get(colossusRef(uid))])
      if (!pSnap.exists) return
      const d = pSnap.data() as Dormant
      if (d.dormant === 'archived') return
      const nSnap = await tx.get(nameRef(d.name))
      const herd = d.herdId && cSnap.exists ? await getHerd(tx, d.herdId).catch(() => null) : null
      if (herd) removeMember(tx, herd, uid)            // Führung geht weiter oder die leere Herde löst sich auf
      for (const c of d.colonies ?? []) tx.set(wildRef(c.id), { tamedBy: FieldValue.delete(), tamedName: FieldValue.delete(), tamedAt: FieldValue.delete() }, { merge: true })
      if (nSnap.exists && nSnap.data()?.uid === uid) tx.delete(nameRef(d.name))
      for (const o of d.outposts ?? []) tx.delete(outpostRef(outpostId(uid, o.belt)))
      tx.update(playerRef(uid), {
        dormant: 'archived', archivedAt: now, archivedColossus: cSnap.exists ? cSnap.data() : null, archivedColonies: d.colonies ?? [],
        archivedSession: d.session ?? null, session: FieldValue.delete(), colonies: [], herdId: null,
        archivedOutposts: d.outposts ?? [], outposts: [],
      })
      if (cSnap.exists) tx.delete(colossusRef(uid))
      did = true
    })
    if (did) {
      // Besatzungen an den Außenposten kehren heim
      const snap = await db.collection('fleets').where('target', '>=', `op:${uid}:`).where('target', '<', `op:${uid};`).get()
      for (const f of snap.docs.filter((x) => x.data().status === 'stationed')) await f.ref.update({ nextAt: Date.now() }).catch(() => {})
    }
  } catch (e) { logger.warn(`Archivierung für ${logId(uid)} fehlgeschlagen`, logErr(e)) }
  return did
}

/** Prüft alle Spieler mit alter Sitzung. Gibt zurück, wie viele neu schlafen bzw. archiviert wurden. */
export async function sweepDormant(now = Date.now()): Promise<{ slept: number; archived: number; purged: number }> {
  const [old, mid] = await Promise.all([
    db.collection('players').where('session.at', '<', now - ARCHIVE_AFTER).limit(300).get(),
    db.collection('players').where('session.at', '>=', now - ARCHIVE_AFTER).where('session.at', '<', now - HIBERNATE_AFTER).limit(300).get(),
  ])
  let slept = 0, archived = 0, purged = 0
  for (const s of old.docs) { if (await archivePlayer(s.id, now)) archived++ }
  for (const s of mid.docs) {
    const d = s.data() as Dormant
    if (d.dormant || dormantStage(lastSeenOf(d), now) !== 'sleep') continue
    if (await hibernatePlayer(s.id, now)) slept++
  }
  // Archivierte Konten nach zwölf Monaten endgültig löschen
  const dead = await db.collection('players').where('archivedAt', '<', now - PURGE_AFTER_ARCHIVE).limit(20).get()
  for (const s of dead.docs) {
    try { await deleteAccountData(s.id); purged++ } catch (e) { logger.warn(`Löschung von ${logId(s.id)} fehlgeschlagen`, logErr(e)) }
  }
  return { slept, archived, purged }
}

export const dormantTick = onSchedule({ schedule: 'every 6 hours', region: 'europe-west3' }, async () => {
  const r = await sweepDormant()
  if (r.slept || r.archived || r.purged) logger.info(`Winterschlaf: ${r.slept} schlafen, ${r.archived} archiviert, ${r.purged} gelöscht`)
})

/**
 * Beim Login: Winterschlaf beenden bzw. Archivierten wiederherstellen. Gibt zurück, was passiert ist.
 * Im Winterschlaf wird zuerst bis jetzt gerechnet, damit die Produktion nicht rückwirkend voll läuft.
 */
export async function wakeDormant(uid: string): Promise<'sleep' | 'archived' | null> {
  const first = (await playerRef(uid).get()).data() as Dormant | undefined
  if (!first?.dormant) return null
  let result: 'sleep' | 'archived' | null = null
  await db.runTransaction(async (tx) => {
    result = null
    const now = Date.now()
    if (first.dormant === 'sleep') {
      const { doc, state } = await loadPlayer(tx, uid, now)
      if (!(doc as Dormant).dormant) return
      state.cloakedSince = null
      const until = Math.max((doc as Dormant).protectedUntil ?? 0, now + WAKE_PROTECTION)
      tx.update(playerRef(uid), { ...stateFields(state), dormant: FieldValue.delete(), dormantAt: FieldValue.delete(), protectedUntil: until })
      tx.update(colossusRef(uid), { cloakedSince: null, hibernating: false, protectedUntil: until })
      result = 'sleep'
      return
    }
    // Archiv: Koloss wiederherstellen, Namen neu belegen (falls vergeben, mit Zahl), frei gebliebene Kolonien zurückholen
    const pSnap = await tx.get(playerRef(uid))
    const d = pSnap.data() as Dormant
    if (d.dormant !== 'archived') return
    if (!d.archivedColossus) throw new HttpsError('failed-precondition', 'Der archivierte Spielstand hat keinen Koloss.')
    const cands = [d.name, ...[1, 2, 3, 4].map((i) => altName(d.name, 10 + i * 17))]
    const nameSnaps = await Promise.all(cands.map((n) => tx.get(nameRef(n))))
    const free = cands.find((_, i) => !nameSnaps[i].exists || nameSnaps[i].data()?.uid === uid)
    if (!free) throw new HttpsError('already-exists', 'Dein Name ist inzwischen vergeben. Melde dich beim Support.')
    const colonies = d.archivedColonies ?? []
    const wildSnaps = await Promise.all(colonies.map((c) => tx.get(wildRef(c.id))))
    const kept = colonies.filter((_, i) => !wildSnaps[i].data()?.tamedBy)
    const until = now + RESTORE_PROTECTION
    tx.set(colossusRef(uid), { ...d.archivedColossus, name: free, owner: free, herdId: null, herdTag: null, cloakedSince: null, hibernating: false, shieldUntil: 0, protectedUntil: until })
    tx.set(nameRef(free), { uid })
    writePublicOutposts(tx, uid, free, d.archivedOutposts ?? [])
    for (const c of kept) tx.set(wildRef(c.id), { tamedBy: uid, tamedName: free, tamedAt: now }, { merge: true })
    tx.update(playerRef(uid), {
      outposts: d.archivedOutposts ?? [], archivedOutposts: FieldValue.delete(),
      name: free, colonies: kept, cloakedSince: null, lastUpdate: now, protectedUntil: until,
      // Letzte Sitzung zurückholen: Nur so kennt claimSession die Dauer der Pause (Willkommensgeschenk, Rückkehr-Bericht)
      ...(d.archivedSession ? { session: d.archivedSession } : {}),
      dormant: FieldValue.delete(), archivedAt: FieldValue.delete(), archivedColossus: FieldValue.delete(), archivedColonies: FieldValue.delete(), archivedSession: FieldValue.delete(),
    })
    result = 'archived'
  })
  return result
}
