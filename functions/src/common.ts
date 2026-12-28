// Gemeinsame Helfer für alle Cloud Functions.
import { initializeApp, getApps } from 'firebase-admin/app'
import { getFirestore, FieldValue, type Transaction } from 'firebase-admin/firestore'
import { HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { generateSystem, WORLD_ID, WORLD_SEED, type Colossus } from '../../src/shared/world'
import { resolve, type PlayerState } from '../../src/shared/economy'
import type { Herd } from '../../src/shared/herds'
import { monumentMult } from '../../src/shared/p6herd'
import { k2FoerderMult } from '../../src/shared/k2herd'
import type { DailyState } from '../../src/shared/daily'
import { isDocId, pruneWindows, slidingWindow } from '../../src/shared/guards'
import { shortHash } from '../../src/shared/p11ops'
import { p9Fields } from '../../src/shared/p9plan'
import { callLimit, DEFAULT_CALL_LIMIT, retryAfterSec, rateLimitText } from '../../src/shared/harden103'

if (!getApps().length) initializeApp()
export const db = getFirestore()
// Fehlende optionale Felder (z. B. Güter bei Wildkolossen) nicht als Fehler werten
db.settings({ ignoreUndefinedProperties: true })

export const system = generateSystem(WORLD_SEED)
export const belts = system.belts
export const worldRef = db.doc(`world/${WORLD_ID}`)
export const colossusRef = (uid: string) => worldRef.collection('colossi').doc(uid)
export const playerRef = (uid: string) => db.doc(`players/${uid}`)
export const herdRef = (id: string) => db.doc(`herds/${id}`)

export type PlayerDoc = PlayerState & {
  name: string; colossusId: string; protectedUntil?: number; herdId?: string | null
  session?: { id: string; at: number; device: string } | null
  daily?: DailyState | null
  quests?: string[]
  shieldUntil?: number
  shieldCooldownUntil?: number
}

/** Nur das zuletzt angemeldete Gerät darf handeln. Ohne registrierte Sitzung (z. B. Tests) keine Prüfung. */
export function checkSession(doc: PlayerDoc, req: CallableRequest) {
  const active = doc.session?.id
  if (active && req.data?.session !== active) {
    throw new HttpsError('failed-precondition', 'SESSION: Du spielst gerade auf einem anderen Gerät.')
  }
}

// ───────── Betrieb: Nutzungszahlen, Kostenbremse, Wartung ─────────
/** Admins (Google-Konto des Betreibers). */
export const ADMIN_EMAILS = ['rwkleiterksve@gmail.com', 'marcel.buenger@gmx.de', 'admin@kolossmark.test']
// Nur bestätigte Adressen zählen (sonst könnte sich jemand mit einer Admin-Adresse registrieren); die Testadresse nur im Emulator
// (gleiche Regel wie isAdmin in admin.ts)
const isAdminToken = (req: CallableRequest) => {
  const email = String(req.auth?.token.email ?? '').toLowerCase()
  if (!ADMIN_EMAILS.includes(email)) return false
  if (process.env.FUNCTIONS_EMULATOR === 'true') return true
  return !email.endsWith('.test') && req.auth?.token.email_verified === true
}
export const usageDay = (t = Date.now()) => new Date(t + 3_600_000).toISOString().slice(0, 10)
export const usageRef = (day: string) => worldRef.collection('meta').doc('usage').collection('days').doc(day)
export const configRef = worldRef.collection('meta').doc('config')
export interface OpsConfig { maintenance?: boolean; dailyCallLimit?: number; brakeDay?: string | null }
let config: OpsConfig = {}
let configAt = 0
function refreshConfig() {
  if (Date.now() - configAt < 60_000) return
  configAt = Date.now()
  void configRef.get().then((s) => { config = (s.data() as OpsConfig | undefined) ?? {} }).catch(() => {})
}
// Aufrufe je Funktion sammeln und gebündelt schreiben (alle 25 Aufrufe oder 60 s) – kostet kaum Schreibzugriffe
const buf = new Map<string, number>()
const seen = new Set<string>()
let bufCount = 0, lastFlush = Date.now()
function track(uid: string) {
  const fn = process.env.K_SERVICE ?? process.env.FUNCTION_TARGET ?? 'lokal'
  buf.set(fn, (buf.get(fn) ?? 0) + 1); bufCount++
  if (seen.size > 5000) seen.clear()   // Speicher begrenzen (nur für die Zählung „neuer Spieler heute“)
  const fresh = !seen.has(uid); if (fresh) seen.add(uid)
  if (bufCount < 25 && Date.now() - lastFlush < 60_000 && !fresh) return
  const calls: Record<string, FieldValue> = {}
  for (const [k, n] of buf) calls[k] = FieldValue.increment(n)
  const total = bufCount
  buf.clear(); bufCount = 0; lastFlush = Date.now()
  void usageRef(usageDay()).set({ calls, total: FieldValue.increment(total), ...(fresh ? { users: { [uid]: true } } : {}) }, { merge: true }).catch(() => {})
}
// p11: Abgewiesene Aufrufe (Bremse-Treffer) je Funktion und je Konto (nur Kurz-Hash) sammeln, höchstens alle 5 Minuten gebündelt schreiben
const hitFn = new Map<string, number>(), hitUser = new Map<string, number>()
let hitLast = Date.now()
function noteHit(uid: string, fn: string) {
  if (hitFn.size < 200) hitFn.set(fn || '?', (hitFn.get(fn || '?') ?? 0) + 1)
  const h = shortHash(uid); if (hitUser.size < 200 || hitUser.has(h)) hitUser.set(h, (hitUser.get(h) ?? 0) + 1)
  if (Date.now() - hitLast < 300_000) return
  hitLast = Date.now()
  const hits: Record<string, FieldValue> = {}, hitUsers: Record<string, FieldValue> = {}
  for (const [k, n] of hitFn) hits[k] = FieldValue.increment(n)
  for (const [k, n] of hitUser) hitUsers[k] = FieldValue.increment(n)
  hitFn.clear(); hitUser.clear()
  void usageRef(usageDay()).set({ hits, hitUsers }, { merge: true }).catch(() => {})
}
// Schutz vor Dauerfeuer: höchstens 40 Aufrufe in 10 Sekunden je Spieler und Instanz
const rate = new Map<string, number[]>()
function rateLimit(uid: string) {
  const now = Date.now()
  pruneWindows(rate, now, 10_000)   // Speicher begrenzen: stille Spieler fliegen raus
  const w = slidingWindow(rate.get(uid), now, 10_000, 40)
  rate.set(uid, w.list)
  // Teure Funktionen (Turmkampf, Markt, Konto) haben zusätzlich eine eigene, engere Grenze je Spieler
  const fn = (process.env.K_SERVICE ?? process.env.FUNCTION_TARGET ?? '').toLowerCase()
  const fnLimit = callLimit(fn)
  let fw: { list: number[]; ok: boolean } | null = null
  if (fnLimit < DEFAULT_CALL_LIMIT) { fw = slidingWindow(rate.get(uid + '|' + fn), now, 10_000, fnLimit); rate.set(uid + '|' + fn, fw.list) }
  if (process.env.FUNCTIONS_EMULATOR === 'true') return   // Tests feuern absichtlich schnell
  if (!w.ok) { noteHit(uid, fn); throw new HttpsError('resource-exhausted', rateLimitText(retryAfterSec(w.list, now, 10_000, DEFAULT_CALL_LIMIT))) }
  if (fw && !fw.ok) { noteHit(uid, fn); throw new HttpsError('resource-exhausted', rateLimitText(retryAfterSec(fw.list, now, 10_000, fnLimit))) }
}
/** Dokument-ID aus Client-Daten prüfen (leer oder mit „/“ würde sonst als interner Fehler enden). */
export function docIdOf(raw: unknown, _what = 'Eintrag'): string {
  const id = String(raw ?? '').trim()
  if (!isDocId(id)) throw new HttpsError('invalid-argument', 'Ungültige Angabe. Bitte lade das Spiel neu und versuche es noch einmal.')
  return id
}
export function requireAuth(req: CallableRequest): string {
  if (!req.auth) throw new HttpsError('unauthenticated', 'Bitte zuerst anmelden.')
  const uid = req.auth.uid
  refreshConfig()
  if (!isAdminToken(req)) {
    if (config.maintenance) throw new HttpsError('unavailable', 'Kolossmark wird gerade gewartet. Gleich geht es weiter!')
    if (config.brakeDay && config.brakeDay === usageDay()) throw new HttpsError('unavailable', 'Die Tagesgrenze des Servers ist erreicht (Kostenbremse). Morgen geht es weiter – danke für dein Verständnis!')
    rateLimit(uid)
  }
  track(uid)
  return uid
}

export function stateFields(s: PlayerState) {
  return {
    res: s.res, buildings: s.buildings, queue: s.queue, queue2: s.queue2 ?? null, slot2Until: s.slot2Until ?? 0, buildQueue: s.buildQueue ?? [], ...p9Fields(s), ships: s.ships, defense: s.defense,
    unitQueue: s.unitQueue, genes: s.genes, research: s.research, research2: s.research2 ?? null, lab2Until: s.lab2Until ?? 0, colonies: s.colonies ?? [], outposts: s.outposts ?? [], relics: s.relics ?? [], rep: s.rep ?? {}, fragments: s.fragments ?? {}, equipment: s.equipment ?? {}, goods: s.goods, chronit: s.chronit, ...(s.marken != null ? { marken: s.marken } : {}), cloakedSince: s.cloakedSince ?? null, boostUntil: s.boostUntil ?? 0, rebirths: s.rebirths ?? 0, lastUpdate: s.lastUpdate,
  }
}

/** Kolosse der übrigen Herdenmitglieder (für die Schwarmresonanz). */
async function loadAllies(tx: Transaction, uid: string, herdId: string | null | undefined): Promise<{ allies: Colossus[]; herd: Herd | null }> {
  if (!herdId) return { allies: [], herd: null }
  const h = await tx.get(herdRef(herdId))
  const herd = h.exists ? { ...(h.data() as Omit<Herd, 'id'>), id: h.id } : null
  const members = (herd?.members ?? []).filter((m) => m !== uid)
  if (!members.length) return { allies: [], herd }
  // Nur für den Schwarmbonus gelesen: ohne Transaktion, damit Aktionen von Herdenmitgliedern sich nicht gegenseitig sperren (die Kolosse der anderen schreibt hier niemand)
  const snaps = await db.getAll(...members.map((m) => colossusRef(m)))
  return { allies: snaps.filter((s) => s.exists).map((s) => s.data() as Colossus), herd }
}

/**
 * Lädt einen Spieler und bringt seinen Stand auf `now`. Nur Lesezugriffe (vor allen Schreibzugriffen aufrufen).
 * Mit `req` wird geprüft, dass die Aktion vom aktuell aktiven Gerät kommt.
 */
export async function loadPlayer(tx: Transaction, uid: string, now: number, req?: CallableRequest) {
  const [p, c] = await Promise.all([tx.get(playerRef(uid)), tx.get(colossusRef(uid))])
  if (!p.exists || !c.exists) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
  const doc = p.data() as PlayerDoc
  if (req) checkSession(doc, req)
  const colossus = c.data() as Colossus
  const { allies, herd } = await loadAllies(tx, uid, doc.herdId)
  return { doc, colossus, allies, herd, state: resolve(doc, colossus, belts, now, allies, monumentMult(herd?.monument) * k2FoerderMult(herd)) }
}

/** Welche dieser Spieler-IDs haben noch ein Spielerdokument? Vor Belohnungen mit set+merge lesen, sonst entstehen halbe Dokumente gelöschter Konten. */
export async function existingPlayers(tx: Transaction, uids: string[]): Promise<Set<string>> {
  if (!uids.length) return new Set()
  return new Set((await tx.getAll(...uids.map((u) => playerRef(u)))).filter((s) => s.exists).map((s) => s.id))
}

