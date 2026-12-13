// Ranglisten und Admin-Werkzeuge (Community-Tafel pflegen, Chat moderieren).
import { onCall, HttpsError, type CallableRequest } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { resolve } from '../../src/shared/economy'
import { playerScore, type RankHerd, type RankPlayer, type Rankings } from '../../src/shared/ranking'
import { FEEDBACK_STATUS } from '../../src/shared/community'
import type { Colossus } from '../../src/shared/world'
import type { Herd } from '../../src/shared/herds'
import { db, belts, worldRef, herdRef, requireAuth, type PlayerDoc } from './common'
import { ensureRufTarget } from './sternenruf'

/** Admins (Google-Konto des Betreibers). E-Mail muss verifiziert sein; im Emulator genügt die Adresse. */
const ADMIN_EMAILS = ['rwkleiterksve@gmail.com', 'marcel.buenger@gmx.de', 'admin@kolossmark.test']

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
  for (const p of players.docs) {
    const doc = p.data() as PlayerDoc & { stats?: { raidsWon?: number } }
    const col = cols.get(p.id)
    if (!col || !doc.buildings) continue
    const sc = playerScore(resolve(doc, col, belts, now))
    list.push({
      uid: p.id, name: doc.name, colossus: col.name, herdTag: col.herdTag ?? null, herdId: doc.herdId ?? null,
      active: (doc.lastUpdate ?? 0) > now - 3 * 24 * 3_600_000, herz: doc.buildings.nervenzentrum ?? 1,
      score: sc.total, build: sc.build, genes: sc.genes, army: sc.army, raids: doc.stats?.raidsWon ?? 0,
    })
  }
  list.sort((a, b) => b.score - a.score)
  const herdList: RankHerd[] = herds.docs.map((h) => {
    const d = h.data() as Herd
    const score = list.filter((p) => p.herdId === h.id).reduce((a, p) => a + p.score, 0) + (d.bossKills ?? 0) * 100
    const mem = list.filter((p) => p.herdId === h.id)
    // Kennzahlen für Herden-Empfehlungen direkt an der Herde speichern
    void h.ref.update({ stats: { score, active: mem.filter((m) => m.active).length, topHerz: Math.max(1, ...mem.map((m) => m.herz)), at: now } })
    return { id: h.id, name: d.name, tag: d.tag, members: d.memberCount, score, bossKills: d.bossKills ?? 0 }
  }).sort((a, b) => b.score - a.score)
  const r: Rankings = {
    updatedAt: now,
    players: list.slice(0, 100).map(({ herdId: _h, active: _a, herz: _z, ...p }) => p),
    herds: herdList.slice(0, 50),
  }
  await rankingsRef.set(r)
  // Sternenruf: Wochenziel nach Zahl aktiver Spieler festlegen
  await ensureRufTarget(list.filter((p) => p.active).length, now).catch((e) => console.error('Sternenruf-Ziel fehlgeschlagen', e))
  return r
}

export const rankingsTick = onSchedule({ schedule: 'every 15 minutes', region: 'europe-west3' }, async () => {
  await computeRankings()
})

export const refreshRankings = onCall(async (req) => {
  requireAdmin(req)
  const r = await computeRankings()
  return { ok: true, players: r.players.length }
})

export const adminStatus = onCall(async (req) => {
  requireAuth(req)
  const email = String(req.auth?.token.email ?? '').toLowerCase()
  const listed = ADMIN_EMAILS.includes(email)
  return { admin: isAdmin(req), needsVerify: listed && !isAdmin(req) }
})

/** Piratenüberfall auf einen Spieler auslösen (zum Testen und für Events). */
export const adminSpawnPirates = onCall(async (req) => {
  requireAdmin(req)
  const uid = String(req.data?.uid || req.auth!.uid)
  const { spawnPirates } = await import('./index.js')
  return { ok: await spawnPirates(uid, true) }
})

export const adminSetFeedback = onCall(async (req) => {
  requireAdmin(req)
  const id = String(req.data?.id ?? '')
  const status = String(req.data?.status ?? '')
  const reply = typeof req.data?.reply === 'string' ? req.data.reply.trim().slice(0, 600) : undefined
  if (!FEEDBACK_STATUS[status]) throw new HttpsError('invalid-argument', 'Unbekannter Status.')
  const ref = db.collection('feedback').doc(id)
  if (!(await ref.get()).exists) throw new HttpsError('not-found', 'Beitrag nicht gefunden.')
  await ref.update({ status, ...(reply !== undefined ? { reply, repliedAt: Date.now() } : {}) })
  return { ok: true }
})

export const adminDeleteFeedback = onCall(async (req) => {
  requireAdmin(req)
  await db.collection('feedback').doc(String(req.data?.id ?? '')).delete()
  return { ok: true }
})

/** Herden mit ihren letzten Chatnachrichten (zur Moderation). */
export const adminListChats = onCall(async (req) => {
  requireAdmin(req)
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
})

export const adminDeleteMessage = onCall(async (req) => {
  requireAdmin(req)
  await herdRef(String(req.data?.herdId ?? '')).collection('messages').doc(String(req.data?.msgId ?? '')).delete()
  return { ok: true }
})
