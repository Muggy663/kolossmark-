// Geplanter Welt-Wipe am 31.12.2026 um 23:59 Uhr (Europe/Berlin): „Ein neues Zeitalter beginnt“.
// Ablauf: Schalter prüfen → Sicherung in Cloud Storage → Wartung an → Weltzustand löschen → alle Spieler neu starten → fertig.
// Jeder Schritt ist wiederholbar (Sperre, Fortschritt in meta/config.wipe), damit Wiederholungen und Doppelstarts nichts kaputtmachen.
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { logger } from 'firebase-functions/v2'
import { getStorage } from 'firebase-admin/storage'
import { FieldPath, Timestamp, GeoPoint, DocumentReference, type CollectionReference, type QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { newPlayerState } from '../../src/shared/economy'
import { makePlayerColossus, WORLD_SEED } from '../../src/shared/world'
import { PROTECTION_MS } from '../../src/shared/missions'
import { emptyStats } from '../../src/shared/quests'
import { WIPE_AT, WIPE_TITLE, WIPE_TITLE_STAT, WIPE_WINDOW_MS, wipeBackupPath, wipeWindowOpen } from '../../src/shared/wipe'
import { db, worldRef, playerRef, colossusRef, configRef, requireAuth } from './common'
import { isAdmin } from './admin'

const REGION = 'europe-west3'
const BUCKET = process.env.WIPE_BUCKET || 'kolossmark.firebasestorage.app'
const isEmulator = () => process.env.FUNCTIONS_EMULATOR === 'true'
const noticeRef = worldRef.collection('meta').doc('wipe')
const fameRef = worldRef.collection('meta').doc('fame')

/** Fortschritt und Schalter, gespeichert in world/seraph7/meta/config unter `wipe`. */
export interface WipeState {
  enabled?: boolean; at?: number; doneAt?: number | null
  status?: 'running' | 'paused' | 'done'; lockUntil?: number; epoch?: number; startedAt?: number
  backupDoneAt?: number; backupPath?: string | null; backupCounts?: Record<string, number>
  maintenanceBefore?: boolean; clearedAt?: number; cursor?: string | null; index?: number
  resetCount?: number; error?: string | null
}

/** Welche Spielerfelder den Wipe überstehen (Konto-Ebene). Alles andere beginnt neu wie bei joinWorld. */
const KEEP_PLAYER_FIELDS = ['pushTokens', 'tester', 'session', 'lang', 'language', 'settings', 'consent', 'consentAt', 'notify', 'notifications']
/** Dokumente unter world/seraph7/meta, die bleiben (fame wird gesondert archiviert). */
const KEEP_META = new Set(['config', 'usage', 'wipe', 'fame', 'fameEra1'])
/** Top-Level-Sammlungen, die vollständig geleert werden (inkl. Untersammlungen: Herdenchat, Beitrittsanfragen, Raubzüge). */
const DELETE_TOP = ['fleets', 'rallies', 'market', 'reports', 'herds', 'herdTags', 'herdNames', 'herdInvites', 'minigameTop']
/** Sammlungen ohne Untersammlungen (spart beim Sichern die Abfrage je Dokument). */
const FLAT = new Set(['reports', 'fleets', 'herds/messages', 'herds/raids', 'herds/requests', 'names', 'herdTags', 'herdNames', 'herdInvites', 'market', 'world/ticker'])

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ───────── Sicherung ─────────
function ser(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return v
  if (v instanceof Timestamp) return { __ts: v.toMillis() }
  if (v instanceof GeoPoint) return { __geo: [v.latitude, v.longitude] }
  if (v instanceof DocumentReference) return { __ref: v.path }
  if (v instanceof Uint8Array) return { __bytes: Buffer.from(v).toString('base64') }
  if (Array.isArray(v)) return v.map(ser)
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).map(([k, x]) => [k, ser(x)]))
}

interface LineOut { write(line: string): Promise<void>; end(): Promise<void> }
interface Sink { open(name: string): LineOut; finish(manifest: unknown): Promise<void> }

/** Zählt nur (Emulator/Test und Vorschau): geht alles durch, schreibt aber nichts. */
const nullSink: Sink = { open: () => ({ write: async () => {}, end: async () => {} }), finish: async () => {} }

function storageSink(dir: string): Sink {
  const bucket = getStorage().bucket(BUCKET)
  const names: string[] = []
  return {
    open(name) {
      names.push(name)
      const s = bucket.file(`${dir}/${name}`).createWriteStream({ resumable: false, contentType: 'application/x-ndjson' })
      let err: unknown = null
      s.on('error', (e) => { err = e })
      return {
        async write(line) {
          if (err) throw err
          if (!s.write(`${line}\n`)) await new Promise<void>((res, rej) => { s.once('drain', res); s.once('error', rej) })
        },
        end: () => new Promise<void>((res, rej) => { if (err) return rej(err); s.once('finish', res); s.once('error', rej); s.end() }),
      }
    },
    async finish(manifest) {
      for (const n of names) { if (!(await bucket.file(`${dir}/${n}`).exists())[0]) throw new Error(`Sicherung unvollständig: ${n} fehlt`) }
      await bucket.file(`${dir}/manifest.json`).save(JSON.stringify(manifest, null, 2), { contentType: 'application/json', resumable: false })
    },
  }
}

/** Schreibt jede Sammlung (und Untersammlung) als NDJSON: eine Zeile je Dokument {path, data}. */
export async function backupAll(sink: Sink, extend: () => Promise<void> = async () => {}): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  const outs = new Map<string, LineOut>()
  const out = (pattern: string) => {
    let o = outs.get(pattern)
    if (!o) { o = sink.open(`${pattern.replace(/\//g, '__')}.ndjson`); outs.set(pattern, o) }
    return o
  }
  let docs = 0
  async function walk(col: CollectionReference, pattern: string) {
    let last: QueryDocumentSnapshot | undefined
    for (;;) {
      let q = col.orderBy(FieldPath.documentId()).limit(300)
      if (last) q = q.startAfter(last)
      const snap = await q.get()
      if (snap.empty) break
      for (const d of snap.docs) {
        await out(pattern).write(JSON.stringify({ path: d.ref.path, data: ser(d.data()) }))
        counts[pattern] = (counts[pattern] ?? 0) + 1
        if (++docs % 2000 === 0) await extend()
        if (!FLAT.has(pattern)) for (const sub of await d.ref.listCollections()) await walk(sub, `${pattern}/${sub.id}`)
      }
      last = snap.docs[snap.docs.length - 1]
    }
  }
  try {
    for (const c of await db.listCollections()) await walk(c, c.id)
  } finally {
    for (const o of outs.values()) await o.end().catch((e) => logger.error('Sicherungsdatei nicht geschlossen', e))
  }
  await sink.finish({ kind: 'kolossmark-wipe-backup', createdAt: Date.now(), format: 'NDJSON, eine Zeile je Dokument: {path, data}; Timestamps als {__ts: ms}', counts })
  return counts
}

// ───────── Zurücksetzen ─────────
async function clearWorldState(extend: () => Promise<void>) {
  for (const name of DELETE_TOP) { await db.recursiveDelete(db.collection(name)); await extend() }
  for (const col of await worldRef.listCollections()) {
    if (col.id === 'meta' || col.id === 'colossi') continue
    await db.recursiveDelete(col); await extend()
  }
  // meta: Betriebsdaten bleiben, Ruhmeshalle wird als „Ära 1“ archiviert, alles andere (Ranglisten usw.) fällt weg
  for (const ref of await worldRef.collection('meta').listDocuments()) {
    if (!KEEP_META.has(ref.id)) await db.recursiveDelete(ref)
  }
}

/** Neuer Spielstand wie bei joinWorld (gleiche Funktion newPlayerState), dazu Konto-Felder und der Titel „Pionier“. */
export function freshPlayerDoc(old: Record<string, unknown>, name: string, uid: string, now: number, epoch: number) {
  const keep: Record<string, unknown> = {}
  for (const k of KEEP_PLAYER_FIELDS) if (old[k] !== undefined) keep[k] = old[k]
  return {
    ...keep,
    name, colossusId: uid, protectedUntil: now + PROTECTION_MS, joinedAt: now,
    firstJoinedAt: (old.firstJoinedAt as number | undefined) ?? (old.joinedAt as number | undefined) ?? now,
    ...(typeof old.source === 'string' ? { source: old.source } : {}),
    era: 2, wipeEpoch: epoch, title: WIPE_TITLE, stats: { ...emptyStats(), [WIPE_TITLE_STAT]: 1 },
    ...newPlayerState(now),
  }
}

const PAGE = 100
async function resetPlayers(w: WipeState, epoch: number, now: number, deadline: number, extend: (p: Partial<WipeState>) => Promise<void>): Promise<{ done: boolean; index: number; count: number }> {
  let cursor = w.cursor ?? null
  let index = w.index ?? 0
  let count = w.resetCount ?? 0
  for (;;) {
    let q = db.collection('players').orderBy(FieldPath.documentId()).limit(PAGE)
    if (cursor) q = q.startAfter(cursor)
    const page = await q.get()
    if (page.empty) return { done: true, index, count }
    const ids = page.docs.map((d) => d.id)
    const [cols, names] = await Promise.all([
      db.getAll(...ids.map((id) => colossusRef(id))),
      db.getAll(...page.docs.map((d) => db.doc(`names/${String(d.data().name ?? '').toLowerCase() || '_'}`))),
    ])
    const batch = db.batch()
    const subDeletes: Promise<unknown>[] = []
    page.docs.forEach((d, i) => {
      const myIndex = index + i
      const old = d.data() as Record<string, unknown>
      if (old.wipeEpoch === epoch || !old.name) return        // schon erledigt (Wiederholung) bzw. kaputtes Dokument
      let name = String(old.name)
      const nd = names[i]
      if (nd.exists && nd.data()?.uid !== d.id) name = `${name.slice(0, 15)}_${d.id.slice(0, 4)}`   // Name inzwischen anderweitig belegt
      const cOld = cols[i].exists ? (cols[i].data() as { name?: string }) : ((old.archivedColossus as { name?: string } | null | undefined) ?? null)
      const cname = String(cOld?.name ?? name)
      batch.set(playerRef(d.id), freshPlayerDoc(old, name, d.id, now, epoch))
      batch.set(colossusRef(d.id), { ...makePlayerColossus(myIndex, d.id, cname, name), protectedUntil: now + PROTECTION_MS, herz: 1, title: WIPE_TITLE, wipeEpoch: epoch })
      batch.set(db.doc(`names/${name.toLowerCase()}`), { uid: d.id })
      subDeletes.push(d.ref.listCollections().then((subs) => Promise.all(subs.map((s) => db.recursiveDelete(s)))))
      count++
    })
    await batch.commit()      // höchstens 3 Schreibvorgänge je Spieler, also ≤ 300 je Stapel
    await Promise.all(subDeletes)
    index += page.size
    cursor = page.docs[page.size - 1].id
    await extend({ cursor, index, resetCount: count })
    if (Date.now() > deadline) return { done: false, index, count }
  }
}

/** Koloss-Dokumente ohne Spieler (oder aus der alten Zeit) entfernen. */
async function dropStaleColossi(epoch: number): Promise<number> {
  let n = 0
  for (const ref of await worldRef.collection('colossi').listDocuments()) {
    const s = await ref.get()
    if (s.data()?.wipeEpoch !== epoch) { await ref.delete(); n++ }
  }
  return n
}

// ───────── Ablauf ─────────
export interface WipeOpts { now?: number; test?: boolean }
export interface WipeResult { ran: boolean; reason?: string; paused?: boolean; players?: number; backup?: Record<string, number> }

/** Kern des Wipes. Läuft nur bei aktivem Schalter im Zeitfenster (ausgenommen `test`, nur im Emulator). */
export async function runWipe(o: WipeOpts = {}): Promise<WipeResult> {
  const now = o.now ?? Date.now()
  const test = !!o.test && isEmulator()
  const startedMs = Date.now()
  const deadline = startedMs + 470_000
  // 1. Sperre holen (in einer Transaktion: Doppelstarts und Wiederholungen sind harmlos)
  const lock = await db.runTransaction(async (tx) => {
    const w = (((await tx.get(configRef)).data() as { wipe?: WipeState } | undefined)?.wipe ?? {}) as WipeState
    if (w.doneAt) return { skip: 'done' as const }
    if (!test) {
      if (!w.enabled) return { skip: 'disabled' as const }
      if (!wipeWindowOpen(now, w.at ?? WIPE_AT)) return { skip: 'window' as const }
    }
    if (w.status === 'running' && (w.lockUntil ?? 0) > now) return { skip: 'running' as const }
    const next: WipeState = { ...w, status: 'running', lockUntil: now + 10 * 60_000, epoch: w.epoch ?? (test ? now : WIPE_AT), startedAt: w.startedAt ?? now, error: null, at: w.at ?? WIPE_AT }
    tx.set(configRef, { wipe: next }, { merge: true })
    return { w: next }
  })
  if ('skip' in lock) { if (lock.skip !== 'disabled' && lock.skip !== 'window') logger.info(`Wipe übersprungen: ${lock.skip}`); return { ran: false, reason: lock.skip } }
  let w = lock.w
  const epoch = w.epoch!
  const save = async (p: Partial<WipeState>) => { w = { ...w, ...p }; await configRef.set({ wipe: { lockUntil: Date.now() + 10 * 60_000, ...p } }, { merge: true }) }
  const touch = () => save({})
  try {
    // 2. Sicherung zuerst – und nie ein zweites Mal (sonst würde ein halb zurückgesetzter Stand die Sicherung überschreiben)
    let backup = w.backupCounts
    if (!w.backupDoneAt) {
      const dir = wipeBackupPath(w.at ?? WIPE_AT)
      logger.info(`Wipe: Sicherung nach gs://${BUCKET}/${dir}`)
      backup = await backupAll(test || isEmulator() ? nullSink : storageSink(dir), touch)
      await save({ backupDoneAt: Date.now(), backupPath: test || isEmulator() ? null : `gs://${BUCKET}/${dir}`, backupCounts: backup })
    }
    // 3. Wartung an (Aufrufe von Spielern werden abgewiesen) und kurz warten, bis alle Instanzen es wissen
    if (!test && w.maintenanceBefore === undefined) {
      const before = !!((await configRef.get()).data() as { maintenance?: boolean } | undefined)?.maintenance
      await configRef.set({ maintenance: true }, { merge: true })
      await save({ maintenanceBefore: before })
      await sleep(isEmulator() ? 0 : 70_000)
    }
    // 4. Weltzustand löschen
    if (!w.clearedAt) {
      await clearWorldState(touch)
      await save({ clearedAt: Date.now() })
    }
    // 5. Spieler neu starten
    const r = await resetPlayers(w, epoch, now, deadline, save)
    if (!r.done) { await save({ status: 'paused', lockUntil: 0 }); logger.warn('Wipe pausiert, setzt beim nächsten Lauf fort'); return { ran: true, paused: true, players: r.count, backup } }
    // 6. Abschluss
    await dropStaleColossi(epoch)
    const doneAt = Date.now()
    const fame = await fameRef.get()
    if (fame.exists) {
      const era1 = worldRef.collection('meta').doc('fameEra1')
      if (!(await era1.get()).exists) await era1.set({ era: 1, closedAt: doneAt, ...fame.data() })
    }
    await fameRef.set({ firsts: {}, era: 2 })
    await worldRef.collection('meta').doc('rankings').set({ updatedAt: doneAt, players: [], herds: [] })
    await worldRef.set({ playerCount: r.index, seed: WORLD_SEED, wipeEpoch: epoch, wipeAt: doneAt }, { merge: true })
    await worldRef.collection('ticker').add({ text: '🌠 Ein neues Zeitalter beginnt', at: doneAt })
    await noticeRef.set({ enabled: false, at: w.at ?? WIPE_AT, doneAt })
    await db.collection('adminLog').add({ kind: 'wipe', at: doneAt, epoch, players: r.count, backup: w.backupPath ?? null, backupCounts: backup ?? null, test })
    if (!test) await configRef.set({ maintenance: w.maintenanceBefore ?? false }, { merge: true })
    await configRef.set({ wipe: { status: 'done', doneAt, enabled: false, lockUntil: 0 } }, { merge: true })
    logger.info(`Wipe fertig: ${r.count} Spieler neu gestartet`)
    return { ran: true, players: r.count, backup }
  } catch (e) {
    logger.error('Wipe fehlgeschlagen (wird beim nächsten Lauf fortgesetzt)', e)
    await configRef.set({ wipe: { status: 'paused', lockUntil: 0, error: String((e as Error)?.message ?? e).slice(0, 300) } }, { merge: true }).catch(() => {})
    return { ran: true, paused: true, reason: 'error' }
  }
}

const SCHEDULE = { region: REGION, timeZone: 'Europe/Berlin', timeoutSeconds: 540, memory: '1GiB' as const, retryCount: 0 }
/** Löst den Wipe aus: jedes Jahr am 31.12. um 23:59 Uhr; der Datumsschutz lässt nur 2026 durch. */
export const wipeTick = onSchedule({ ...SCHEDULE, schedule: '59 23 31 12 *' }, async () => { await runWipe() })
/** Setzt einen unterbrochenen Wipe in der Nacht fort (1.1., 0:10 bis 5:50 Uhr alle 20 Minuten; ohne laufenden oder offenen Wipe ein Nichtstun). */
export const wipeResume = onSchedule({ ...SCHEDULE, schedule: '10,30,50 0-5 1 1 *' }, async () => { await runWipe() })

// ───────── Admin ─────────
function requireAdmin(req: CallableRequest) {
  requireAuth(req)
  if (!isAdmin(req)) throw new HttpsError('permission-denied', 'Nur für Admins.')
}
const countOf = async (q: { count(): { get(): Promise<{ data(): { count: number } }> } }) => (await q.count().get()).data().count

/** Trockenlauf: zählt, was gesichert, zurückgesetzt und gelöscht würde. Schreibt nichts. */
export const adminWipePreview = onCall({ timeoutSeconds: 120 }, async (req) => {
  requireAdmin(req)
  const now = Date.now()
  const w = (((await configRef.get()).data() as { wipe?: WipeState } | undefined)?.wipe ?? {}) as WipeState
  const tops = await db.listCollections()
  const backup: Record<string, number> = {}
  for (const c of tops) backup[c.id] = await countOf(c)
  for (const g of ['messages', 'requests', 'raids']) backup[`herds/${g}`] = await countOf(db.collectionGroup(g))
  const worldCols = await worldRef.listCollections()
  for (const c of worldCols) backup[`world/${c.id}`] = await countOf(c)
  const del: Record<string, number> = {}
  for (const n of DELETE_TOP) del[n] = backup[n] ?? 0
  for (const g of ['messages', 'requests', 'raids']) del[`herds/${g}`] = backup[`herds/${g}`] ?? 0
  for (const c of worldCols) if (c.id !== 'meta' && c.id !== 'colossi') del[`world/${c.id}`] = backup[`world/${c.id}`] ?? 0
  let bucket: { name: string; ok: boolean; note?: string } = { name: BUCKET, ok: false, note: 'Emulator: keine Sicherung' }
  if (!isEmulator()) {
    try { bucket = { name: BUCKET, ok: (await getStorage().bucket(BUCKET).exists())[0] } } catch (e) { bucket = { name: BUCKET, ok: false, note: String((e as Error)?.message ?? e).slice(0, 160) } }
  }
  const total = Object.values(backup).reduce((a, b) => a + b, 0)
  return {
    now, at: w.at ?? WIPE_AT, enabled: !!w.enabled, status: w.status ?? null, doneAt: w.doneAt ?? null, error: w.error ?? null, windowOpen: wipeWindowOpen(now),
    backup: { path: `gs://${BUCKET}/${wipeBackupPath(WIPE_AT)}`, bucket, total, counts: backup },
    reset: { players: backup.players ?? 0, colossi: backup['world/colossi'] ?? 0 },
    delete: del, deleteTotal: Object.values(del).reduce((a, b) => a + b, 0),
    keep: ['Spielerkonto (Name, Koloss-Name, Push-Schlüssel, Testkonto-Flag, Sitzung)', 'Namensreservierungen (names)', 'Community-Tafel (feedback)', 'Betriebseinstellungen und Nutzungszahlen (meta/config, meta/usage)', 'Ruhmeshalle als „Ära 1“ (meta/fameEra1)'],
    writes: 0, estimatedWrites: (backup.players ?? 0) * 3 + total,
  }
})

/** Schalter für den Wipe. Ohne Angabe nur den Stand zurückgeben. Standard ist AUS. */
export const adminWipeConfig = onCall(async (req) => {
  requireAdmin(req)
  const now = Date.now()
  const want = typeof req.data?.enabled === 'boolean' ? (req.data.enabled as boolean) : null
  const res = await db.runTransaction(async (tx) => {
    const w = (((await tx.get(configRef)).data() as { wipe?: WipeState } | undefined)?.wipe ?? {}) as WipeState
    if (want === null) return { w }
    if (w.doneAt) throw new HttpsError('failed-precondition', 'Der Wipe ist bereits gelaufen.')
    if (want && now >= WIPE_AT + WIPE_WINDOW_MS) throw new HttpsError('failed-precondition', 'Der Zeitpunkt liegt in der Vergangenheit.')
    if (!want && w.status === 'running' && (w.lockUntil ?? 0) > now) throw new HttpsError('failed-precondition', 'Der Wipe läuft gerade.')
    const next: WipeState = { ...w, enabled: want, at: WIPE_AT }
    tx.set(configRef, { wipe: next }, { merge: true })
    tx.set(noticeRef, { enabled: want, at: WIPE_AT, doneAt: null })
    tx.set(db.collection('adminLog').doc(), { kind: 'wipe-switch', at: now, enabled: want, by: req.auth?.uid ?? null })
    return { w: next }
  })
  return { ok: true, enabled: !!res.w.enabled, at: res.w.at ?? WIPE_AT, status: res.w.status ?? null, doneAt: res.w.doneAt ?? null }
})

/** NUR Emulator (Tests): führt den Wipe-Kern ohne Datumsschutz aus. In Produktion gesperrt. */
export const adminWipeRunTest = onCall({ timeoutSeconds: 300 }, async (req) => {
  requireAdmin(req)
  if (!isEmulator()) throw new HttpsError('failed-precondition', 'Nur im Emulator.')
  // mode 'guard': Datumsschutz und Schalter prüfen wie im Betrieb (mit frei wählbarer Uhrzeit), nie ein Testlauf
  if (req.data?.mode === 'guard') return await runWipe({ now: Number(req.data?.now) || Date.now() })
  return await runWipe({ test: true })
})
