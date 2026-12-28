// Paket p6 (v0.105): Herde A, Zusammenarbeit. Herdenbauwerk, Banner, Rollenquests, Chat-Reaktionen und angeheftete Nachrichten, Teamrang.
// Alle Änderungen laufen über Callables mit Eingabeprüfung und Transaktion. Der Aufruf-Bremse (requireAuth) unterliegen sie ebenfalls.
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS, capacity } from '../../src/shared/economy'
import { roleOf, goalAdd, donatePoints, GOAL_RES_DAYS, type HerdRes, type Herd } from '../../src/shared/herds'
import { dailyReward } from '../../src/shared/daily'
import { cleanText } from '../../src/shared/r3herd'
import { weekId } from '../../src/shared/sternenruf'
import {
  MONUMENT_DONATE_MAX, MONUMENT_MAX, monumentApply, monumentCost, monumentPoints, monumentTotal,
  parseBanner, ROLE_KEYS, ROLE_CHRONIT, roleScore, roleContribution, roleViews, rolesOf,
  isReaction, toggleReaction, pinsApply, teamPoints, teamWeek, type ChatPin, type HerdRoleKind, type TeamRow, type TeamRank,
} from '../../src/shared/p6herd'
import { db, herdRef, playerRef, requireAuth, docIdOf, loadPlayer, checkSession, stateFields, worldRef, type PlayerDoc } from './common'
import { getHerd, pushLog } from './herds'
import { k2Can, k2MonumentFactor } from '../../src/shared/k2herd'
import { writeWeekReports } from './k2herd'

type Stats = Record<string, number | undefined>
const statsOf = (d: unknown): Stats => ((d as { stats?: Stats } | undefined)?.stats ?? {}) as Stats
const fmtN = (n: number) => n.toLocaleString('de-DE')

function parseRes(raw: unknown): HerdRes {
  const o = (raw ?? {}) as Record<string, unknown>
  const r: HerdRes = { erz: 0, kristall: 0, plasma: 0 }
  for (const k of RESOURCE_KEYS) {
    const n = Number(o[k] ?? 0)
    if (!Number.isInteger(n) || n < 0 || n > MONUMENT_DONATE_MAX) throw new HttpsError('invalid-argument', 'Ungültige Menge.')
    r[k] = n
  }
  if (r.erz + r.kristall + r.plasma <= 0) throw new HttpsError('invalid-argument', 'Gib eine Menge an.')
  return r
}

/** Rohstoffe in das Herdenbauwerk spenden. Jede Stufe gibt allen Mitgliedern +1 % Förderung (bis +10 %). */
export const donateMonument = onCall(async (req) => {
  const uid = requireAuth(req)
  const give = parseRes(req.data?.res)
  const pts0 = monumentPoints(give)
  let level = 0, ups = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (!doc.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    const h = await getHerd(tx, doc.herdId)
    if ((h.monument?.level ?? 0) >= MONUMENT_MAX) throw new HttpsError('failed-precondition', 'Das Herdenbauwerk ist vollendet.')
    // k2: Die Forschung Steinmetzgilde wertet Spenden auf (-5 % Kosten je Stufe)
    const pts = Math.floor(pts0 * k2MonumentFactor(h))
    let all = 0
    for (let l = 1; l <= MONUMENT_MAX; l++) all += monumentCost(l)
    const left = all - monumentTotal(h.monument)
    if (pts > left) throw new HttpsError('failed-precondition', `Das Bauwerk braucht nur noch ${fmtN(left)} Punkte (Erz zählt 1, Kristall 1,5, Plasma 3).`)
    if (RESOURCE_KEYS.some((k) => state.res[k] < give[k])) throw new HttpsError('failed-precondition', 'So viel hast du nicht.')
    for (const k of RESOURCE_KEYS) state.res[k] -= give[k]
    const r = monumentApply(h.monument, uid, pts)
    level = r.next.level; ups = r.ups
    const total = give.erz + give.kristall + give.plasma
    tx.update(playerRef(uid), { ...stateFields(state), 'stats.donated': FieldValue.increment(total) })
    tx.update(herdRef(h.id), {
      monument: r.next,
      goal: goalAdd(h.goal, weekId(now), uid, donatePoints(total)),
      ...(ups ? { log: pushLog(h, `${doc.name} baut das Herdenbauwerk auf Stufe ${level} aus`, now) } : {}),
    })
  })
  return { ok: true, level, ups }
})

/** Anführung (Anführer und Offiziere) stellt das Banner der Herde ein. */
export const setHerdBanner = onCall(async (req) => {
  const uid = requireAuth(req)
  const banner = parseBanner(req.data)
  if (!banner) throw new HttpsError('invalid-argument', 'Ungültiges Banner.')
  await db.runTransaction(async (tx) => {
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const h = await getHerd(tx, doc.herdId)
    if (roleOf(h, uid) === 'member') throw new HttpsError('permission-denied', 'Nur Anführer und Offiziere stellen das Banner ein.')
    tx.update(herdRef(h.id), { banner })
  })
  return { ok: true }
})

/** Mitglied wählt die Rolle für diese Woche (einmal je Woche, danach fest). */
export const pickHerdRole = onCall(async (req) => {
  const uid = requireAuth(req)
  const role = String(req.data?.role ?? '') as HerdRoleKind
  if (!ROLE_KEYS.includes(role)) throw new HttpsError('invalid-argument', 'Unbekannte Rolle.')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const h = await getHerd(tx, doc.herdId)
    const wk = weekId(now)
    const cur = rolesOf(h.roles, wk)
    if (cur.picks[uid]) throw new HttpsError('failed-precondition', 'Du hast diese Woche schon eine Rolle gewählt.')
    // Alte Wochen werden beim Schreiben verworfen (rolesOf liefert dann ein leeres Dokument)
    tx.update(herdRef(h.id), { roles: { ...cur, week: wk, picks: { ...cur.picks, [uid]: { role, base: roleScore(role, statsOf(doc)) } } } })
  })
  return { ok: true }
})

/** Meldet den eigenen Beitrag zur Rollenquest (liest nur das eigene Spielerdokument). */
export const syncHerdRole = onCall(async (req) => {
  const uid = requireAuth(req)
  let contrib = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    const h = await getHerd(tx, doc.herdId)
    const cur = rolesOf(h.roles, weekId(now))
    const pick = cur.picks[uid]
    if (!pick) return
    contrib = roleContribution(pick.role, pick.base, statsOf(doc))
    if ((cur.prog[uid] ?? 0) === contrib) return
    tx.update(herdRef(h.id), { [`roles.prog.${uid}`]: contrib })
  })
  return { ok: true, contrib }
})

/** Belohnung der Rollenquest abholen: wenn das Rollenziel erreicht ist und du etwas beigetragen hast (einmal je Woche). */
export const claimHerdRole = onCall(async (req) => {
  const uid = requireAuth(req)
  const got = { erz: 0, kristall: 0, plasma: 0 }
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc: pd, state } = await loadPlayer(tx, uid, now, req)
    const doc = pd as PlayerDoc & { roleClaimed?: string }
    if (!doc.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    const h = await getHerd(tx, doc.herdId)
    const wk = weekId(now)
    const cur = rolesOf(h.roles, wk)
    const pick = cur.picks[uid]
    if (!pick) throw new HttpsError('failed-precondition', 'Du hast diese Woche keine Rolle gewählt.')
    if (doc.roleClaimed === wk) throw new HttpsError('failed-precondition', 'Du hast die Belohnung dieser Woche schon abgeholt.')
    const mine = roleContribution(pick.role, pick.base, statsOf(doc))
    if (mine < 1) throw new HttpsError('failed-precondition', 'Trage zuerst etwas zu deiner Rolle bei.')
    const view = roleViews({ ...cur, prog: { ...cur.prog, [uid]: mine } }, wk, h.members).find((v) => v.role === pick.role)
    if (!view?.done) throw new HttpsError('failed-precondition', 'Das Rollenziel ist noch nicht erreicht.')
    const base = dailyReward(state)
    const cap = capacity(state.buildings.lager)
    for (const k of RESOURCE_KEYS) { const after = Math.max(state.res[k], Math.min(cap, state.res[k] + Math.round(base[k] * GOAL_RES_DAYS / 2))); got[k] = after - state.res[k]; state.res[k] = after }
    state.chronit += ROLE_CHRONIT
    tx.update(playerRef(uid), { ...stateFields(state), roleClaimed: wk })
    if ((cur.prog[uid] ?? 0) !== mine) tx.update(herdRef(h.id), { [`roles.prog.${uid}`]: mine })
  })
  return { ok: true, chronit: ROLE_CHRONIT, res: got }
})

/** Reaktion auf eine Chatnachricht ein- oder ausschalten (5 feste Reaktionen). */
export const reactChat = onCall(async (req) => {
  const uid = requireAuth(req)
  const msgId = docIdOf(req.data?.msgId, 'Die Nachricht')
  const kind = req.data?.emoji
  if (!isReaction(kind)) throw new HttpsError('invalid-argument', 'Unbekannte Reaktion.')
  let map: ReturnType<typeof toggleReaction> = {}
  await db.runTransaction(async (tx) => {
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const ref = herdRef(doc.herdId).collection('messages').doc(msgId)
    const m = await tx.get(ref)
    if (!m.exists) throw new HttpsError('not-found', 'Diese Nachricht gibt es nicht mehr.')
    map = toggleReaction((m.data() as { react?: Record<string, string[]> }).react, kind, uid)
    tx.update(ref, { react: map })
  })
  return { ok: true, react: map }
})

/** Anführung (Anführer und Offiziere) heftet eine Nachricht an (höchstens drei) oder löst sie. */
export const pinChat = onCall(async (req) => {
  const uid = requireAuth(req)
  const msgId = docIdOf(req.data?.msgId, 'Die Nachricht')
  const pin = req.data?.pin !== false
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const h = await getHerd(tx, doc.herdId)
    if (!k2Can(h, uid, 'pin')) throw new HttpsError('permission-denied', 'Dir fehlt das Recht zum Anheften. Der Anführer stellt die Rechte der Herde ein.')
    let entry: ChatPin | null = null
    if (pin) {
      const m = await tx.get(herdRef(h.id).collection('messages').doc(msgId))
      if (!m.exists) throw new HttpsError('not-found', 'Diese Nachricht gibt es nicht mehr.')
      const d = m.data() as { uid?: string; name?: string; text?: string }
      entry = { id: msgId, uid: String(d.uid ?? ''), name: cleanText(d.name, 40), text: cleanText(d.text, 300), at: now }
    }
    const next = pinsApply(h.pins, entry, pin ? null : msgId)
    if (!next) throw new HttpsError('resource-exhausted', 'Es sind schon drei Nachrichten angeheftet. Löse zuerst eine.')
    tx.update(herdRef(h.id), { pins: next })
  })
  return { ok: true }
})

// ───────── Teamrang (läuft im Ranglisten-Zeitplan mit) ─────────
export interface TeamPlayerStat { herdId: string | null; helps: number; rallies: number; donated: number; newbie: boolean }
/** Berechnet den Teamrang aus bereits geladenen Daten (keine zusätzlichen Lesezugriffe) und speichert ihn. */
export async function writeTeamRank(now: number, herdDocs: { id: string; data: Herd }[], stats: Map<string, TeamPlayerStat>): Promise<TeamRank> {
  const wk = weekId(now)
  const rows: TeamRow[] = []
  const by = new Map<string, TeamPlayerStat[]>()
  for (const s of stats.values()) if (s.herdId) by.set(s.herdId, [...(by.get(s.herdId) ?? []), s])
  for (const h of herdDocs) {
    const d = h.data
    if (d.newbie) continue
    const mem = (by.get(h.id) ?? []).filter((s) => !s.newbie)
    if (!mem.length) continue
    const goal = d.goal && d.goal.week === wk ? d.goal.pts : 0
    const helps = mem.reduce((a, s) => a + s.helps, 0)
    const rallies = mem.reduce((a, s) => a + s.rallies, 0)
    const donated = mem.reduce((a, s) => a + s.donated, 0)
    const monument = d.monument?.level ?? 0
    rows.push({
      id: h.id, name: d.name, tag: d.tag, members: d.memberCount, goal, helps, rallies, donated, monument,
      pts: teamPoints({ goalPts: goal, helps, rallies, donated, monumentLevel: monument }),
      ...(d.banner ? { banner: d.banner } : {}),
    })
  }
  rows.sort((a, b) => b.pts - a.pts)
  const out: TeamRank = { updatedAt: now, week: teamWeek(now), herds: rows.slice(0, 50) }
  await worldRef.collection('meta').doc('teamRank').set(out)
  // k2: Wochenbericht der Herden sichern (einmal je Herde und Woche, nutzt die schon geladenen Herdendokumente)
  await writeWeekReports(now, herdDocs).catch((e) => console.error('Wochenbericht fehlgeschlagen', e))
  return out
}
