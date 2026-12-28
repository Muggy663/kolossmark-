// Ranglisten und Admin-Werkzeuge (Community-Tafel pflegen, Chat moderieren).
import { boundedKey, hasOwnKey, strictInt, nameLookup, hasAnyAmount, logErr } from '../../src/shared/harden104r6'
import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { resolve } from '../../src/shared/economy'
import { playerScore, herdScore, type RankHerd, type RankPlayer, type Rankings } from '../../src/shared/ranking'
import { FEEDBACK_STATUS } from '../../src/shared/community'
import type { Colossus } from '../../src/shared/world'
import type { Herd } from '../../src/shared/herds'
import { HERD_BOSS_IDS, bossKey, bossInstanceId, herdBossTier, type BossState } from '../../src/shared/boss'
import { db, belts, worldRef, herdRef, requireAuth, docIdOf, ADMIN_EMAILS, usageDay, usageRef, configRef, playerRef, type PlayerDoc, type OpsConfig } from './common'
import { FieldValue } from 'firebase-admin/firestore'
import { ensureRufTarget } from './sternenruf'
import { writeTeamRank, type TeamPlayerStat } from './p6herd'
import { funnelOf, funnelReached, FUNNEL_STEPS, type FunnelKey } from '../../src/shared/funnel'
import { shouldRecomputeRankings, RANKINGS_MIN_AGE_MS, cleanText } from '../../src/shared/guards'
import { validDailyLimit } from '../../src/shared/harden103'
import { isAdminAction, shortHash } from '../../src/shared/p11ops'
import { costReportImpl, abuseReportImpl } from './p11ops'
import { wipePreviewImpl, wipeConfigImpl } from './wipe'

/** Admins (Google-Konto des Betreibers). E-Mail muss verifiziert sein; im Emulator genügt die Adresse. */

export function isAdmin(req: CallableRequest): boolean {
  const t = req.auth?.token
  if (!t?.email || !ADMIN_EMAILS.includes(String(t.email).toLowerCase())) return false
  if (t.email === 'admin@kolossmark.test') return process.env.FUNCTIONS_EMULATOR === 'true'
  return t.email_verified === true || process.env.FUNCTIONS_EMULATOR === 'true'
}
function requireAdmin(req: CallableRequest) {
  requireAuth(req)
  if (!isAdmin(req)) throw new HttpsError('permission-denied', 'Nur für Admins.')
}

const rankingsRef = worldRef.collection('meta').doc('rankings')

/** Berechnet die Ranglisten aus allen Spielständen. */
export async function computeRankings(): Promise<Rankings> {
  const now = Date.now()
  const [players, colossi, herds] = await Promise.all([
    db.collection('players').get(), worldRef.collection('colossi').get(), db.collection('herds').get(),
  ])
  const cols = new Map(colossi.docs.map((d) => [d.id, d.data() as Colossus]))
  const list: (RankPlayer & { herdId: string | null; active: boolean; herz: number })[] = []
  const teamStat = new Map<string, TeamPlayerStat>()
  for (const p of players.docs) {
    const doc = p.data() as PlayerDoc & { stats?: { raidsWon?: number; towerFloor?: number; helps?: number; rallies?: number; donated?: number }; newbie?: boolean }
    const col = cols.get(p.id)
    if (!col || !doc.buildings) continue
    // p6 Teamrang: nur Zahlen aus dem schon geladenen Dokument
    teamStat.set(p.id, { herdId: doc.herdId ?? null, helps: doc.stats?.helps ?? 0, rallies: doc.stats?.rallies ?? 0, donated: doc.stats?.donated ?? 0, newbie: doc.newbie === true })
    const sc = playerScore(resolve(doc, col, belts, now))
    list.push({
      uid: p.id, name: doc.name, colossus: col.name, herdTag: col.herdTag ?? null, herdId: doc.herdId ?? null,
      active: (doc.lastUpdate ?? 0) > now - 3 * 24 * 3_600_000, herz: doc.buildings.nervenzentrum ?? 1,
      score: sc.total, build: sc.build, genes: sc.genes, army: sc.army, raids: doc.stats?.raidsWon ?? 0, tower: doc.stats?.towerFloor ?? 0,
    })
  }
  list.sort((a, b) => b.score - a.score)
  // Leitern der Herden-Uralten (je Herde ein Dokument je Uralten): Die Herdenwertung zählt bezwungene Stufen statt Erlegungen
  const bossIds = herds.docs.flatMap((h) => HERD_BOSS_IDS.map((id) => worldRef.collection('boss').doc(bossInstanceId(id, bossKey(id, h.id, '')))))
  const bossSnaps = bossIds.length ? await db.getAll(...bossIds) : []
  const tierOf = new Map<string, number>()
  herds.docs.forEach((h, i) => {
    const mine = bossSnaps.slice(i * HERD_BOSS_IDS.length, (i + 1) * HERD_BOSS_IDS.length)
    tierOf.set(h.id, herdBossTier(mine.map((s) => (s.exists ? (s.data() as BossState) : null))))
  })
  const writes: Promise<unknown>[] = []
  const herdList: RankHerd[] = herds.docs.filter((h) => !(h.data() as Herd).newbie).map((h) => {
    const d = h.data() as Herd & { stats?: { score?: number; active?: number; topHerz?: number; at?: number } }
    const mem = list.filter((p) => p.herdId === h.id)
    const bossTier = tierOf.get(h.id) ?? 0
    const score = herdScore(mem.reduce((a, p) => a + p.score, 0), d.bossKills ?? 0, bossTier)
    // Kennzahlen für Herden-Empfehlungen direkt an der Herde speichern, aber nur bei Änderung (oder alle 6 Stunden zum Auffrischen)
    const next = { score, active: mem.filter((m) => m.active).length, topHerz: Math.max(1, ...mem.map((m) => m.herz)) }
    const old = d.stats
    if (!old || old.score !== next.score || old.active !== next.active || old.topHerz !== next.topHerz || (old.at ?? 0) < now - 6 * 3_600_000) writes.push(h.ref.update({ stats: { ...next, at: now } }))
    return { id: h.id, name: d.name, tag: d.tag, members: d.memberCount, score, bossKills: d.bossKills ?? 0, bossTier, ...(d.banner ? { banner: d.banner } : {}) }
  }).sort((a, b) => b.score - a.score)
  // p6: Teamrang (Wochenziel, Herdenhilfe, Sammelangriffe, Spenden, Bauwerk) mitberechnen; ein Fehler hier stoppt die Rangliste nicht
  await writeTeamRank(now, herds.docs.map((h) => ({ id: h.id, data: h.data() as Herd })), teamStat).catch((e) => console.error('Teamrang fehlgeschlagen', logErr(e)))
  await Promise.all(writes).catch((e) => console.error('Herdenkennzahlen', logErr(e)))
  const r: Rankings = {
    updatedAt: now,
    players: list.slice(0, 100).map(({ herdId: _h, active: _a, herz: _z, ...p }) => p),
    herds: herdList.slice(0, 50),
  }
  await rankingsRef.set(r)
  // Sternenruf: Wochenziel nach Zahl aktiver Spieler festlegen
  await ensureRufTarget(list.filter((p) => p.active).length, now).catch((e) => console.error('Sternenruf-Ziel fehlgeschlagen', logErr(e)))
  return r
}

export const rankingsTick = onSchedule({ schedule: 'every 15 minutes', region: 'europe-west3' }, async () => {
  // Kosten: Die Berechnung liest alle Spielstände. Ohne neue Aktivität (1 Lesezugriff zur Prüfung) und mit frischem Ergebnis entfällt sie.
  const last = (await rankingsRef.get()).data() as { updatedAt?: number } | undefined
  const since = last?.updatedAt ?? 0
  // Bei frischem Ergebnis entf?llt auch die Aktivit?tsabfrage
  const fresh = since > 0 && Date.now() >= since && Date.now() - since < RANKINGS_MIN_AGE_MS
  const moved = since > 0 && !fresh && !(await db.collection('players').where('lastUpdate', '>', since).limit(1).get()).empty
  if (shouldRecomputeRankings(since, Date.now(), moved, RANKINGS_MIN_AGE_MS)) await computeRankings().catch((e) => console.error('Ranglisten fehlgeschlagen', logErr(e)))
  // Kostenbremse: Tagesgrenze an Aufrufen überschritten → bis Mitternacht bremsen
  const cfg = ((await configRef.get()).data() as OpsConfig | undefined) ?? {}
  const today = usageDay()
  const used = ((await usageRef(today).get()).data()?.total as number | undefined) ?? 0
  const limit = cfg.dailyCallLimit ?? DEFAULT_DAILY_LIMIT
  if (used > limit && cfg.brakeDay !== today) await configRef.set({ brakeDay: today }, { merge: true })
})
/** Standard-Tagesgrenze an Aufrufen (weit über dem, was eine kleine Community braucht; schützt vor Fehlern und Bots). */
const DEFAULT_DAILY_LIMIT = 300_000

/** Betriebszahlen der letzten 14 Tage (Aufrufe je Funktion, aktive Spieler). */
async function usageImpl(req: CallableRequest) {
  // Die letzten 14 Tage gezielt lesen (keine absteigende Schlüsselsuche nötig)
  const ids = Array.from({ length: 14 }, (_, i) => usageDay(Date.now() - i * 86_400_000))
  const snap = { docs: (await db.getAll(...ids.map((d) => usageRef(d)))).filter((d) => d.exists) }
  const cfg = ((await configRef.get()).data() as OpsConfig | undefined) ?? {}
  return {
    config: { maintenance: !!cfg.maintenance, dailyCallLimit: cfg.dailyCallLimit ?? DEFAULT_DAILY_LIMIT, brakeDay: cfg.brakeDay ?? null },
    days: snap.docs.map((d) => { const x = d.data() as { total?: number; calls?: Record<string, number>; users?: Record<string, boolean> }; return { day: d.id, total: x.total ?? 0, users: Object.keys(x.users ?? {}).length, calls: x.calls ?? {} } }),
  }
}
/** Wartung, Tagesgrenze und Bremse einstellen. */
async function configImpl(req: CallableRequest) {
  const u: Record<string, unknown> = {}
  if (typeof req.data?.maintenance === 'boolean') u.maintenance = req.data.maintenance
  if (req.data?.dailyCallLimit !== undefined && !validDailyLimit(req.data.dailyCallLimit)) throw new HttpsError('invalid-argument', 'Die Tagesgrenze muss zwischen 1.000 und 5.000.000 liegen.')
  if (validDailyLimit(req.data?.dailyCallLimit)) u.dailyCallLimit = req.data.dailyCallLimit
  if (req.data?.releaseBrake) u.brakeDay = null
  await configRef.set(u, { merge: true })
  return { ok: true }
}
/** Spieler entschädigen (Rohstoffe, Chronit) – z. B. nach einem Fehler. */
async function grantImpl(req: CallableRequest) {
  const name = nameLookup(req.data?.name) ?? ''
  const n = (k: string) => { const v = strictInt(req.data?.[k] ?? 0, 0, 10_000_000); if (v === null) throw new HttpsError('invalid-argument', 'Ungültige Menge.'); return v }
  const g = { erz: n('erz'), kristall: n('kristall'), plasma: n('plasma'), chronit: n('chronit') }
  if (!hasAnyAmount(g)) throw new HttpsError('invalid-argument', 'Keine Menge angegeben.')
  const uid = name ? (await db.doc(`names/${name}`).get()).data()?.uid as string | undefined : undefined
  if (!uid) throw new HttpsError('not-found', 'Diesen Spieler gibt es nicht.')
  // update statt set+merge: Ein Konto ohne Spielerdokument bekommt so kein halbes Dokument
  await playerRef(uid).update({ 'res.erz': FieldValue.increment(g.erz), 'res.kristall': FieldValue.increment(g.kristall), 'res.plasma': FieldValue.increment(g.plasma), chronit: FieldValue.increment(g.chronit) }).catch((e) => { if (e?.code === 5) throw new HttpsError('not-found', 'Diesen Spieler gibt es nicht.'); throw e })
  await db.collection('reports').add({ kind: 'market', participants: [uid], createdAt: Date.now(), text: `🎁 Geschenk vom Kolossmark-Team: ${g.erz} Erz, ${g.kristall} Kristall, ${g.plasma} Plasma, ${g.chronit} Chronit. ${cleanText(req.data?.reason, 200)}` })
  return { ok: true }
}
/** Meldung an alle im Ereignis-Ticker. */
async function tickerImpl(req: CallableRequest) {
  const text = cleanText(req.data?.text, 160).replace(/\n/g, ' ')
  if (text.length < 3) throw new HttpsError('invalid-argument', 'Text zu kurz.')
  await worldRef.collection('ticker').add({ text: `📣 ${text}`, at: Date.now() })
  return { ok: true }
}

async function refreshRankingsImpl(req: CallableRequest) {
  const r = await computeRankings()
  return { ok: true, players: r.players.length }
}

export const adminStatus = onCall(async (req) => {
  requireAuth(req)
  const email = String(req.auth?.token.email ?? '').toLowerCase()
  const listed = ADMIN_EMAILS.includes(email)
  return { admin: isAdmin(req), needsVerify: listed && !isAdmin(req) }
})

/** Piratenüberfall auf einen Spieler auslösen (zum Testen und für Events). */
async function spawnPiratesImpl(req: CallableRequest) {
  const uid = req.data?.uid ? docIdOf(req.data.uid, 'Der Spieler') : req.auth!.uid
  const { spawnPirates } = await import('./index.js')
  return { ok: await spawnPirates(uid, true) }
}

async function setFeedbackImpl(req: CallableRequest) {
  const id = docIdOf(req.data?.id, 'Der Beitrag')
  const status = boundedKey(req.data?.status, 30)
  const reply = typeof req.data?.reply === 'string' ? cleanText(req.data.reply, 600) : undefined
  if (!status || !hasOwnKey(FEEDBACK_STATUS, status) || !FEEDBACK_STATUS[status]) throw new HttpsError('invalid-argument', 'Unbekannter Status.')
  const ref = db.collection('feedback').doc(id)
  if (!(await ref.get()).exists) throw new HttpsError('not-found', 'Beitrag nicht gefunden.')
  await ref.update({ status, ...(reply !== undefined ? { reply, repliedAt: Date.now() } : {}) })
  return { ok: true }
}

async function deleteFeedbackImpl(req: CallableRequest) {
  await db.collection('feedback').doc(docIdOf(req.data?.id, 'Der Beitrag')).delete()
  return { ok: true }
}

/** Herden mit ihren letzten Chatnachrichten (zur Moderation). */
async function listChatsImpl(req: CallableRequest) {
  const herds = await db.collection('herds').orderBy('memberCount', 'desc').limit(30).get()
  const out = await Promise.all(herds.docs.map(async (h) => {
    const msgs = await herdRef(h.id).collection('messages').orderBy('createdAt', 'desc').limit(30).get()
    const d = h.data() as Herd
    return {
      id: h.id, name: d.name, tag: d.tag, members: d.memberCount,
      messages: msgs.docs.map((m) => {
        const x = m.data()
        return { id: m.id, uid: x.uid, name: x.name, text: x.text, at: x.createdAt?.toMillis?.() ?? 0 }
      }),
    }
  }))
  return { herds: out }
}

async function deleteMessageImpl(req: CallableRequest) {
  await herdRef(docIdOf(req.data?.herdId, 'Die Herde')).collection('messages').doc(docIdOf(req.data?.msgId, 'Die Nachricht')).delete()
  return { ok: true }
}

/** Einsteiger-Trichter: Spieler der letzten 60 Tage und wie weit sie gekommen sind (nur Spielname, keine E-Mail). */
async function funnelImpl(req: CallableRequest) {
  const since = Date.now() - 60 * 86_400_000
  const snap = await db.collection('players').where('joinedAt', '>=', since)
    .select('name', 'joinedAt', 'session', 'buildings', 'queue', 'buildQueue', 'quests', 'source', 'dormant').get()
  const counts = Object.fromEntries(FUNNEL_STEPS.map((x) => [x.key, 0])) as Record<FunnelKey, number>
  const rows = snap.docs.map((d) => {
    const p = d.data() as { name?: string; joinedAt?: number; session?: { at?: number } | null; source?: string; dormant?: string }
    const f = funnelOf(p as never)
    for (const k of FUNNEL_STEPS) if (f[k.key]) counts[k.key]++
    return { name: p.name ?? '?', joinedAt: p.joinedAt ?? 0, lastAt: p.session?.at ?? p.joinedAt ?? 0, source: p.source ?? null, reached: funnelReached(p as never), dormant: p.dormant ?? null }
  }).sort((a, b) => b.joinedAt - a.joinedAt)
  return { total: rows.length, counts, rows }
}

/**
 * p11: Gebündelter Admin-Aufruf (spart rund 13 Cloud Functions beim Deploy). Eingabe: { action, ...Daten }.
 * Admin-Prüfung, App Check und Aufruf-Bremse laufen einmal hier; jede Aktion bekommt dieselben Daten wie früher die Einzelfunktion.
 */
export const adminCall = onCall({ timeoutSeconds: 120 }, async (req) => {
  requireAdmin(req)
  const action = req.data?.action
  if (!isAdminAction(action)) throw new HttpsError('invalid-argument', 'Unbekannte Admin-Aktion.')
  console.log('adminCall', action, shortHash(req.auth?.uid ?? ''))
  switch (action) {
    case 'usage': return usageImpl(req)
    case 'config': return configImpl(req)
    case 'grant': return grantImpl(req)
    case 'ticker': return tickerImpl(req)
    case 'setFeedback': return setFeedbackImpl(req)
    case 'deleteFeedback': return deleteFeedbackImpl(req)
    case 'listChats': return listChatsImpl(req)
    case 'deleteMessage': return deleteMessageImpl(req)
    case 'funnel': return funnelImpl(req)
    case 'spawnPirates': return spawnPiratesImpl(req)
    case 'refreshRankings': return refreshRankingsImpl(req)
    case 'wipePreview': return wipePreviewImpl(req)
    case 'wipeConfig': return wipeConfigImpl(req)
    case 'costReport': return costReportImpl()
    case 'abuseReport': return abuseReportImpl()
  }
})
