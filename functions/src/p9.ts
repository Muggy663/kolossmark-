// Wirtschaft und Fortschritt (v0.105, Paket p9): Forschungszweig, Nachtliste, Lager-Warnung per Push.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import * as logger from 'firebase-functions/logger'
import { boundedKey } from '../../src/shared/harden104r6'
import { logErr } from '../../src/shared/harden104r6'
import { BUILDING_KEYS, type BuildingKey } from '../../src/shared/economy'
import { chooseSpec, SPEC_ERRORS } from '../../src/shared/p9branch'
import { addNight, removeNight, NIGHT_ERRORS } from '../../src/shared/p9plan'
import { strictInt } from '../../src/shared/harden104r6'
import { storageWarnDue, STORAGE_WARN_LEAD_MS, STORAGE_WARN_BODY, STORAGE_WARN_TITLE } from '../../src/shared/p9push'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'
import { sendPushes, type Push } from './push'

/** Forschungszweig im Genlabor wählen oder (gegen Chronit und Wartezeit) wechseln. */
export const p9SetSpec = onCall(async (req) => {
  const uid = requireAuth(req)
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { state } = await loadPlayer(tx, uid, now, req)
    const r = chooseSpec(state.spec, state.chronit, state.buildings.genlabor ?? 0, req.data?.key, now)
    if (typeof r === 'string') throw new HttpsError(r === 'unknown' ? 'invalid-argument' : 'failed-precondition', SPEC_ERRORS[r])
    state.spec = r.spec
    state.chronit = r.chronit
    tx.update(playerRef(uid), (written = stateFields(state)))
  })
  return { ok: true, state: written }
})

/** Ausbau für die Nacht vormerken (bis zu 3). Bezahlt wird erst beim Start. */
export const p9NightAdd = onCall(async (req) => {
  const uid = requireAuth(req)
  const b = boundedKey(req.data?.building, 40) as BuildingKey
  if (!BUILDING_KEYS.includes(b)) throw new HttpsError('invalid-argument', NIGHT_ERRORS.unknown)
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { state } = await loadPlayer(tx, uid, now, req)
    const r = addNight(state, b, now)
    if (typeof r === 'string') throw new HttpsError('failed-precondition', NIGHT_ERRORS[r])
    tx.update(playerRef(uid), (written = stateFields(r)))
  })
  return { ok: true, state: written }
})

/** Vorgemerkten Ausbau streichen. */
export const p9NightRemove = onCall(async (req) => {
  const uid = requireAuth(req)
  const i = strictInt(req.data?.index ?? -1, -1, 1000) ?? -1
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const r = removeNight(state, i)
    if (r === 'none') throw new HttpsError('failed-precondition', NIGHT_ERRORS.none)
    tx.update(playerRef(uid), (written = stateFields(r)))
  })
  return { ok: true, state: written }
})

/** Lager-Warnung ein- oder ausschalten (gilt für alle Geräte dieses Kontos). */
export const p9PushPref = onCall(async (req) => {
  const uid = requireAuth(req)
  if (typeof req.data?.storage !== 'boolean') throw new HttpsError('invalid-argument', 'Ungültige Einstellung.')
  await playerRef(uid).update({ p9PushOff: !req.data.storage })
  return { ok: true }
})

/**
 * Stündlich: Spieler, deren Lager in der nächsten Stunde voll läuft (Feld `fullAt` wird beim Speichern des Spielstands berechnet), bekommen eine Meldung.
 * Kosten: eine Abfrage auf einem Einzelfeld-Index (höchstens 300 Dokumente) plus ein Schreibzugriff je Meldung. Bei einigen hundert Spielern sind das wenige hundert Lesezugriffe am Tag.
 */
export const p9StorageWarn = onSchedule({ schedule: 'every 60 minutes', region: 'europe-west3' }, async () => {
  const now = Date.now()
  const snap = await db.collection('players').where('fullAt', '>', now).where('fullAt', '<=', now + STORAGE_WARN_LEAD_MS).orderBy('fullAt').limit(300).get()
  const pushes: Push[] = []
  const marks: Promise<unknown>[] = []
  for (const d of snap.docs) {
    const p = d.data() as { fullAt?: number; fullPushedAt?: number; p9PushOff?: boolean; pushTokens?: string[] }
    if (!storageWarnDue(p, now)) continue
    pushes.push({ uid: d.id, title: STORAGE_WARN_TITLE, body: STORAGE_WARN_BODY, tag: 'storage' })
    marks.push(d.ref.update({ fullPushedAt: p.fullAt }).catch((e) => logger.warn('Lager-Warnung: Markierung fehlgeschlagen', logErr(e))))
  }
  await Promise.all(marks)
  await sendPushes(pushes)
  if (pushes.length) logger.info(`p9StorageWarn: ${pushes.length} Meldungen`)
})
