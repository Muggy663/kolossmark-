// Cloud Functions für Herden (Gilden). Der Chat läuft direkt über Firestore-Regeln.
import { FieldValue, type Transaction } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS, capacity } from '../../src/shared/economy'
import {
  HERD_COST, HERD_MAX_MEMBERS, HERD_NAME_RE, HERD_TAG_RE, HERD_DESC_MAX, roleOf, type Herd,
  HERD_PROJECTS, HERD_PROJECT_KEYS, HERD_PROJECT_MAX, HERD_LOG_MAX, DONATE_MAX, herdProjectCost,
  type HerdProjectKey, type HerdRes, type HerdLogEntry,
  MOTHER_MAX, motherCost, motherPending,
  HELP_MAX_PER_JOB, helpCut, goalAdd, goalDone, donatePoints, GOAL_POINTS, GOAL_CHRONIT, GOAL_RES_DAYS,
} from '../../src/shared/herds'
import { dailyReward } from '../../src/shared/daily'
import { cleanText, parseHerdLang, REQUESTS_MAX } from '../../src/shared/r3herd'
import { weekId } from '../../src/shared/sternenruf'
import { k2Can, k2HelpDaily, k2HelpMult } from '../../src/shared/k2herd'
import { db, herdRef, playerRef, colossusRef, usageDay, requireAuth, stateFields, loadPlayer, checkSession, type PlayerDoc } from './common'

const herds = db.collection('herds')
const tagRef = (tag: string) => db.doc(`herdTags/${tag}`)
const herdNameRef = (name: string) => db.doc(`herdNames/${name.toLowerCase()}`)
const requestRef = (herdId: string, uid: string) => herdRef(herdId).collection('requests').doc(uid)

export async function getHerd(tx: Transaction, id: string): Promise<Herd> {
  const s = await tx.get(herdRef(id))
  if (!s.exists) throw new HttpsError('not-found', 'Herde nicht gefunden.')
  return { ...(s.data() as Omit<Herd, 'id'>), id: s.id }
}

/** Eingaben säubern (Steuer- und Richtungszeichen raus, Leerraum straffen, Länge begrenzen). */
function str(v: unknown, max = 100) { return cleanText(v, max) }

/** Schreibt Mitgliedschaft in Spieler- und Kolossdokument. */
function setMembership(tx: Transaction, uid: string, herd: Pick<Herd, 'id' | 'tag'> | null) {
  tx.update(playerRef(uid), { herdId: herd?.id ?? null })
  tx.update(colossusRef(uid), { herdId: herd?.id ?? null, herdTag: herd?.tag ?? null })
}

function addMember(tx: Transaction, h: Herd, uid: string, name: string) {
  if (h.members.length >= HERD_MAX_MEMBERS) throw new HttpsError('failed-precondition', 'Die Herde ist voll.')
  tx.update(herdRef(h.id), {
    members: FieldValue.arrayUnion(uid),
    [`memberNames.${uid}`]: name,
    memberCount: h.members.length + 1,
  })
  tx.delete(requestRef(h.id, uid))
  setMembership(tx, uid, h)
}

/** Entfernt ein Mitglied. Gibt die Führung weiter oder löst die Herde auf, wenn sie leer wird. */
export function removeMember(tx: Transaction, h: Herd, uid: string) {
  const rest = h.members.filter((m) => m !== uid)
  setMembership(tx, uid, null)
  if (!rest.length) {
    tx.delete(herdRef(h.id))
    tx.delete(tagRef(h.tag))
    tx.delete(herdNameRef(h.name))
    return
  }
  const officers = h.officers.filter((o) => o !== uid)
  let leader = h.leader
  if (leader === uid) {
    leader = officers[0] ?? rest[0]
  }
  tx.update(herdRef(h.id), {
    members: rest,
    officers: officers.filter((o) => o !== leader),
    leader,
    [`memberNames.${uid}`]: FieldValue.delete(),
    memberCount: rest.length,
  })
}

/** Gründet eine neue Herde. */
export const createHerd = onCall(async (req) => {
  const uid = requireAuth(req)
  const name = str(req.data?.name, 40)
  const tag = str(req.data?.tag, 10).toUpperCase()
  const description = cleanText(req.data?.description, HERD_DESC_MAX, true)
  const open = req.data?.open !== false
  const lang = parseHerdLang(req.data?.lang)
  if (!HERD_NAME_RE.test(name)) throw new HttpsError('invalid-argument', 'Herdenname: 3–24 Zeichen, Buchstaben, Ziffern, Leerzeichen, _ oder -.')
  if (!HERD_TAG_RE.test(tag)) throw new HttpsError('invalid-argument', 'Kürzel: 2–5 Großbuchstaben oder Ziffern.')

  const ref = herds.doc()
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const [tagDoc, nameDoc] = await Promise.all([tx.get(tagRef(tag)), tx.get(herdNameRef(name))])
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (doc.herdId) throw new HttpsError('failed-precondition', 'Du bist bereits in einer Herde.')
    if (tagDoc.exists) throw new HttpsError('already-exists', 'Dieses Kürzel ist vergeben.')
    if (nameDoc.exists) throw new HttpsError('already-exists', 'Dieser Herdenname ist vergeben.')
    if (RESOURCE_KEYS.some((k) => state.res[k] < HERD_COST[k])) {
      throw new HttpsError('failed-precondition', `Eine Herde kostet ${HERD_COST.erz} Erz und ${HERD_COST.kristall} Kristall.`)
    }
    for (const k of RESOURCE_KEYS) state.res[k] -= HERD_COST[k]

    const herd: Omit<Herd, 'id'> = {
      name, tag, description, open, leader: uid, officers: [], members: [uid],
      memberNames: { [uid]: doc.name }, memberCount: 1, createdAt: now, ...(lang ? { lang } : {}),
    }
    tx.set(ref, herd)
    tx.set(tagRef(tag), { herdId: ref.id })
    tx.set(herdNameRef(name), { herdId: ref.id })
    tx.update(playerRef(uid), stateFields(state))
    setMembership(tx, uid, { id: ref.id, tag })
  })
  return { ok: true, herdId: ref.id }
})

/** Tritt einer offenen Herde bei oder stellt eine Aufnahmeanfrage. */
export const joinHerd = onCall(async (req) => {
  const uid = requireAuth(req)
  const herdId = str(req.data?.herdId)
  if (!herdId) throw new HttpsError('invalid-argument', 'Keine Herde angegeben.')
  let joined = false
  await db.runTransaction(async (tx) => {
    const [h, p] = await Promise.all([getHerd(tx, herdId), tx.get(playerRef(uid))])
    const doc = p.data() as PlayerDoc | undefined
    if (!doc) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
    checkSession(doc, req)
    if (doc.herdId) throw new HttpsError('failed-precondition', 'Du bist bereits in einer Herde.')
    if (h.members.length >= HERD_MAX_MEMBERS) throw new HttpsError('failed-precondition', 'Die Herde ist voll.')
    if (h.open) {
      addMember(tx, h, uid, doc.name)
      joined = true
    } else {
      const mine = await tx.get(requestRef(herdId, uid))
      if (!mine.exists) {
        const pending = await tx.get(herdRef(herdId).collection('requests').limit(REQUESTS_MAX))
        if (pending.size >= REQUESTS_MAX) throw new HttpsError('resource-exhausted', 'Bei dieser Herde warten schon sehr viele Anfragen. Versuch es später noch einmal.')
        tx.set(requestRef(herdId, uid), { uid, name: doc.name, at: Date.now() })
      }
    }
  })
  return { ok: true, joined }
})

const inviteRef = (uid: string, herdId: string) => db.doc(`herdInvites/${uid}_${herdId}`)

/** Anführer/Offiziere laden einen Kommandanten per Name ein. */
export const inviteToHerd = onCall(async (req) => {
  const uid = requireAuth(req)
  const name = str(req.data?.name, 40)
  if (!name) throw new HttpsError('invalid-argument', 'Kein Name angegeben.')
  await db.runTransaction(async (tx) => {
    const me = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!me?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(me, req)
    const nameDoc = await tx.get(db.doc(`names/${name.toLowerCase()}`))
    if (!nameDoc.exists) throw new HttpsError('not-found', 'Diesen Kommandanten gibt es nicht.')
    const target = nameDoc.data()!.uid as string
    if (target === uid) throw new HttpsError('invalid-argument', 'Du kannst dich nicht selbst einladen.')
    const [h, t] = await Promise.all([getHerd(tx, me.herdId), tx.get(playerRef(target))])
    if (!k2Can(h, uid, 'invite')) throw new HttpsError('permission-denied', 'Dir fehlt das Recht zum Einladen. Der Anführer stellt die Rechte der Herde ein.')
    if ((t.data() as PlayerDoc | undefined)?.herdId) throw new HttpsError('failed-precondition', 'Dieser Kommandant ist bereits in einer Herde.')
    if (h.members.length >= HERD_MAX_MEMBERS) throw new HttpsError('failed-precondition', 'Die Herde ist voll.')
    tx.set(inviteRef(target, h.id), { uid: target, herdId: h.id, herdName: h.name, tag: h.tag, fromName: me.name, at: Date.now() })
  })
  return { ok: true }
})

/** Einladung annehmen (auch bei geschlossenen Herden) oder ablehnen. */
export const answerInvite = onCall(async (req) => {
  const uid = requireAuth(req)
  const herdId = str(req.data?.herdId)
  const accept = req.data?.accept === true
  if (!herdId) throw new HttpsError('invalid-argument', 'Keine Herde angegeben.')
  await db.runTransaction(async (tx) => {
    const inv = await tx.get(inviteRef(uid, herdId))
    if (!inv.exists) throw new HttpsError('not-found', 'Einladung nicht gefunden.')
    if (!accept) { tx.delete(inv.ref); return }
    const [h, p] = await Promise.all([getHerd(tx, herdId), tx.get(playerRef(uid))])
    const doc = p.data() as PlayerDoc | undefined
    if (!doc) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
    checkSession(doc, req)
    if (doc.herdId) throw new HttpsError('failed-precondition', 'Du bist bereits in einer Herde.')
    addMember(tx, h, uid, doc.name)
    tx.delete(inv.ref)
  })
  return { ok: true }
})

/** Anführer/Offiziere nehmen eine Anfrage an oder lehnen sie ab. */
export const respondHerdRequest = onCall(async (req) => {
  const uid = requireAuth(req)
  const herdId = str(req.data?.herdId)
  const target = str(req.data?.uid)
  const accept = req.data?.accept === true
  if (!herdId || !target) throw new HttpsError('invalid-argument', 'Ungültige Angabe.')
  await db.runTransaction(async (tx) => {
    const [h, r, p] = await Promise.all([getHerd(tx, herdId), tx.get(requestRef(herdId, target)), tx.get(playerRef(target))])
    if (roleOf(h, uid) === 'member' || !h.members.includes(uid)) throw new HttpsError('permission-denied', 'Nur Anführer und Offiziere dürfen Anfragen bearbeiten.')
    if (!r.exists) throw new HttpsError('not-found', 'Anfrage nicht gefunden.')
    const doc = p.data() as PlayerDoc | undefined
    if (!accept || !doc || doc.herdId) { tx.delete(requestRef(herdId, target)); return }
    addMember(tx, h, target, doc.name)
  })
  return { ok: true }
})

/** Verlässt die eigene Herde. */
export const leaveHerd = onCall(async (req) => {
  const uid = requireAuth(req)
  await db.runTransaction(async (tx) => {
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const h = await getHerd(tx, doc.herdId)
    removeMember(tx, h, uid)
  })
  return { ok: true }
})

/** Wirft ein Mitglied aus der Herde. */
export const kickHerdMember = onCall(async (req) => {
  const uid = requireAuth(req)
  const target = str(req.data?.uid)
  if (!target) throw new HttpsError('invalid-argument', 'Kein Mitglied angegeben.')
  await db.runTransaction(async (tx) => {
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const h = await getHerd(tx, doc.herdId)
    if (!h.members.includes(target) || target === uid) throw new HttpsError('invalid-argument', 'Ungültiges Mitglied.')
    const me = roleOf(h, uid), them = roleOf(h, target)
    if (me === 'member' || them === 'leader' || (me === 'officer' && them === 'officer')) {
      throw new HttpsError('permission-denied', 'Dazu fehlt dir der Rang.')
    }
    removeMember(tx, h, target)
  })
  return { ok: true }
})

/** Anführer vergibt Ränge oder übergibt die Führung. */
export const setHerdRole = onCall(async (req) => {
  const uid = requireAuth(req)
  const target = str(req.data?.uid)
  const role = str(req.data?.role)
  if (!['leader', 'officer', 'member'].includes(role)) throw new HttpsError('invalid-argument', 'Unbekannter Rang.')
  await db.runTransaction(async (tx) => {
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const h = await getHerd(tx, doc.herdId)
    if (h.leader !== uid) throw new HttpsError('permission-denied', 'Nur der Anführer vergibt Ränge.')
    if (!h.members.includes(target) || target === uid) throw new HttpsError('invalid-argument', 'Ungültiges Mitglied.')
    let officers = h.officers.filter((o) => o !== target)
    let leader = h.leader
    if (role === 'officer') officers.push(target)
    if (role === 'leader') { leader = target; officers = [...officers.filter((o) => o !== uid), uid] }
    tx.update(herdRef(h.id), { officers, leader })
  })
  return { ok: true }
})

/** Anführer ändert Beschreibung und Beitrittsmodus. */
export const updateHerd = onCall(async (req) => {
  const uid = requireAuth(req)
  await db.runTransaction(async (tx) => {
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const h = await getHerd(tx, doc.herdId)
    if (h.leader !== uid) throw new HttpsError('permission-denied', 'Nur der Anführer kann die Herde bearbeiten.')
    const upd: Record<string, string | boolean> = {}
    if (typeof req.data?.open === 'boolean' && req.data.open !== h.open) upd.open = req.data.open
    if (typeof req.data?.description === 'string') {
      const d = cleanText(req.data.description, HERD_DESC_MAX, true)
      if (d !== (h.description ?? '')) upd.description = d
    }
    const lang = parseHerdLang(req.data?.lang)
    if (lang && lang !== h.lang) upd.lang = lang
    if (!Object.keys(upd).length) return
    tx.update(herdRef(h.id), upd)
  })
  return { ok: true }
})

// ---- Herdenschatz und Herdenprojekte ----
const fmtN = (n: number) => n.toLocaleString('de-DE')
const resText = (r: HerdRes) => RESOURCE_KEYS.filter((k) => r[k] > 0).map((k) => `${fmtN(r[k])} ${k === 'erz' ? 'Erz' : k === 'kristall' ? 'Kristall' : 'Plasma'}`).join(', ')
function parseRes(raw: unknown): HerdRes {
  const o = (raw ?? {}) as Record<string, unknown>
  const r: HerdRes = { erz: 0, kristall: 0, plasma: 0 }
  for (const k of RESOURCE_KEYS) {
    const n = Number(o[k] ?? 0)
    if (!Number.isInteger(n) || n < 0 || n > DONATE_MAX) throw new HttpsError('invalid-argument', 'Ungültige Menge.')
    r[k] = n
  }
  if (r.erz + r.kristall + r.plasma <= 0) throw new HttpsError('invalid-argument', 'Gib eine Menge an.')
  return r
}
export function pushLog(h: Herd, text: string, now: number): HerdLogEntry[] {
  return [{ at: now, text }, ...(h.log ?? [])].slice(0, HERD_LOG_MAX)
}
/** Herdenschatz inklusive der seit dem letzten Abholen angefallenen Mutterschiff-Produktion. */
const treasuryOf = (h: Herd, now = Date.now()): HerdRes => {
  const tr = { erz: 0, kristall: 0, plasma: 0, ...(h.treasury ?? {}) }
  const p = motherPending(h.mothership, now)
  for (const k of RESOURCE_KEYS) tr[k] += p[k]
  return tr
}
const motherAfter = (h: Herd, now: number) => h.mothership ? { ...h.mothership, lastCollect: now } : null

/** Rohstoffe in den Herdenschatz spenden. */
export const donateToHerd = onCall(async (req) => {
  const uid = requireAuth(req)
  const give = parseRes(req.data?.res)
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (!doc.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    const h = await getHerd(tx, doc.herdId)
    if (h.newbie) throw new HttpsError('failed-precondition', 'In der Neulingsbucht gibt es keinen Herdenschatz. Spenden kannst du in einer echten Herde.')
    if (RESOURCE_KEYS.some((k) => state.res[k] < give[k])) throw new HttpsError('failed-precondition', 'So viel hast du nicht.')
    const tr = treasuryOf(h, now)
    for (const k of RESOURCE_KEYS) { state.res[k] -= give[k]; tr[k] += give[k] }
    tx.update(playerRef(uid), { ...stateFields(state), 'stats.donated': FieldValue.increment(give.erz + give.kristall + give.plasma) })
    tx.update(herdRef(h.id), {
      treasury: tr, mothership: motherAfter(h, now), log: pushLog(h, `${doc.name} spendet ${resText(give)}`, now),
      goal: goalAdd(h.goal, weekId(now), uid, donatePoints(give.erz + give.kristall + give.plasma)),
    })
  })
  return { ok: true }
})

/**
 * Herdenhilfe: verkürzt laufende Bau- und Forschungsaufträge der anderen Mitglieder ein wenig.
 * Je Auftrag helfen höchstens HELP_MAX_PER_JOB verschiedene Mitglieder, je Helfer und Tag höchstens HELP_DAILY_MAX Aufträge.
 */
export const herdHelp = onCall(async (req) => {
  const uid = requireAuth(req)
  let helped = 0, savedMs = 0, members = 0, left = 0
  await db.runTransaction(async (tx) => {
    helped = 0; savedMs = 0; members = 0; left = 0
    const now = Date.now()
    const me = (await tx.get(playerRef(uid))).data() as (PlayerDoc & { helpDay?: { day: string; n: number } }) | undefined
    if (!me?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(me, req)
    const h = await getHerd(tx, me.herdId)
    const day = usageDay(now)
    const dailyMax = k2HelpDaily(h)
    let used = me.helpDay?.day === day ? me.helpDay.n : 0
    if (used >= dailyMax) throw new HttpsError('resource-exhausted', `Du hast heute schon ${dailyMax} Aufträge verkürzt. Morgen geht es weiter.`)
    const others = h.members.filter((m) => m !== uid)
    if (!others.length) throw new HttpsError('failed-precondition', 'Deine Herde hat noch keine anderen Mitglieder.')
    const snaps = await tx.getAll(...others.map((m) => playerRef(m)))
    type Job = { building?: string; level?: number; gene?: string; finishAt: number; startAt?: number }
    const writes: { uid: string; upd: Record<string, number | string[]> }[] = []
    for (const s of snaps) {
      const t = s.data() as (PlayerDoc & { queue?: Job | null; queue2?: Job | null; research?: Job | null; research2?: Job | null; helps?: Record<string, string[]> }) | undefined
      if (!t) continue
      const upd: Record<string, number | string[]> = {}
      const helps = { ...(t.helps ?? {}) }
      for (const slot of ['queue', 'queue2', 'research', 'research2'] as const) {
        const j = t[slot]
        if (!j || j.finishAt <= now + 10_000 || used >= dailyMax) continue
        const jobKey = `${slot}:${j.building ?? j.gene}:${j.level}`
        const by = helps[slot]?.[0] === jobKey ? helps[slot].slice(1) : []
        if (by.includes(uid) || by.length >= HELP_MAX_PER_JOB) continue
        const total = j.startAt ? j.finishAt - j.startAt : j.finishAt - now
        const cut = Math.max(0, Math.min(Math.round(helpCut(total, j.finishAt - now) * k2HelpMult(h)), j.finishAt - now - 10_000))
        if (cut <= 0) continue
        upd[`${slot}.finishAt`] = j.finishAt - cut
        helps[slot] = [jobKey, ...by, uid]
        upd[`helps.${slot}`] = helps[slot]
        used++; helped++; savedMs += cut
      }
      if (Object.keys(upd).length) writes.push({ uid: s.id, upd })
    }
    if (!helped) throw new HttpsError('failed-precondition', 'Gerade gibt es nichts zu verkürzen. Aufträge der Mitglieder, denen du schon geholfen hast, zählen nicht doppelt.')
    for (const w of writes) tx.update(playerRef(w.uid), w.upd)
    members = writes.length; left = Math.max(0, dailyMax - used)
    tx.update(playerRef(uid), { helpDay: { day, n: used }, 'stats.helps': FieldValue.increment(helped) })
    tx.update(herdRef(h.id), { goal: goalAdd(h.goal, weekId(now), uid, helped * GOAL_POINTS.help) })
  })
  return { ok: true, helped, savedMs, members, left }
})

/** Belohnung für das Wochenziel der Herde abholen (wer mindestens einen Punkt beigetragen hat, einmal je Woche). */
export const claimHerdGoal = onCall(async (req) => {
  const uid = requireAuth(req)
  const got = { erz: 0, kristall: 0, plasma: 0 }
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc: pd, state } = await loadPlayer(tx, uid, now, req)
    const doc = pd as PlayerDoc & { goalClaimed?: string }
    if (!doc.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    const h = await getHerd(tx, doc.herdId)
    if (h.newbie) throw new HttpsError('failed-precondition', 'Die Neulingsbucht hat kein Wochenziel.')
    const wk = weekId(now)
    if (!goalDone(h.goal, wk, h.memberCount)) throw new HttpsError('failed-precondition', 'Das Wochenziel ist noch nicht erreicht.')
    if ((h.goal!.by[uid] ?? 0) < 1) throw new HttpsError('failed-precondition', 'Für die Belohnung musst du etwas zum Wochenziel beitragen.')
    if (doc.goalClaimed === wk) throw new HttpsError('failed-precondition', 'Du hast die Belohnung dieser Woche schon abgeholt.')
    // Chronit und dazu Rohstoffe in Höhe von zwei Tagesbelohnungen (wächst mit dem Ausbau, ohne Lagergrenze zu sprengen)
    const base = dailyReward(state)
    const cap = capacity(state.buildings.lager)
    for (const k of RESOURCE_KEYS) { const after = Math.max(state.res[k], Math.min(cap, state.res[k] + Math.round(base[k] * GOAL_RES_DAYS))); got[k] = after - state.res[k]; state.res[k] = after }
    state.chronit += GOAL_CHRONIT
    tx.update(playerRef(uid), { ...stateFields(state), goalClaimed: wk })
  })
  return { ok: true, chronit: GOAL_CHRONIT, res: got }
})

/** Anführer oder Offiziere bauen ein Herdenprojekt aus dem Schatz aus. */
export const buyHerdProject = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = str(req.data?.project) as HerdProjectKey
  if (!HERD_PROJECT_KEYS.includes(key)) throw new HttpsError('invalid-argument', 'Unbekanntes Projekt.')
  let level = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const h = await getHerd(tx, doc.herdId)
    if (roleOf(h, uid) === 'member') throw new HttpsError('permission-denied', 'Nur Anführer und Offiziere starten Projekte.')
    const lv = h.projects?.[key] ?? 0
    if (lv >= HERD_PROJECT_MAX) throw new HttpsError('failed-precondition', 'Dieses Projekt ist vollendet.')
    const cost = herdProjectCost(key, lv)
    const tr = treasuryOf(h, now)
    if (RESOURCE_KEYS.some((k) => tr[k] < cost[k])) throw new HttpsError('failed-precondition', `Im Herdenschatz fehlt etwas. Nötig: ${resText(cost)}.`)
    for (const k of RESOURCE_KEYS) tr[k] -= cost[k]
    level = lv + 1
    tx.update(herdRef(h.id), {
      treasury: tr, mothership: motherAfter(h, now), [`projects.${key}`]: level,
      log: pushLog(h, `${doc.name} vollendet ${HERD_PROJECTS[key].name} Stufe ${level}`, now),
    })
  })
  return { ok: true, level }
})

/** Anführer zahlt einem Mitglied Rohstoffe aus dem Schatz aus. */
export const grantFromHerd = onCall(async (req) => {
  const uid = requireAuth(req)
  const to = str(req.data?.to)
  const give = parseRes(req.data?.res)
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const h = await getHerd(tx, doc.herdId)
    if (h.leader !== uid) throw new HttpsError('permission-denied', 'Nur der Anführer zahlt aus.')
    if (!h.members.includes(to)) throw new HttpsError('invalid-argument', 'Ungültiges Mitglied.')
    if (to === uid) throw new HttpsError('invalid-argument', 'Der Anführer kann sich nicht selbst auszahlen.')
    const target = await loadPlayer(tx, to, now)
    const tr = treasuryOf(h, now)
    if (RESOURCE_KEYS.some((k) => tr[k] < give[k])) throw new HttpsError('failed-precondition', 'So viel liegt nicht im Herdenschatz.')
    // Auszahlungen nur bis zur Lagergrenze des Empfängers (kein Umweg zum Verschieben großer Mengen)
    const cap = capacity(target.state.buildings.lager)
    if (RESOURCE_KEYS.some((k) => give[k] > 0 && target.state.res[k] + give[k] > cap)) {
      throw new HttpsError('failed-precondition', `Das Lager von ${h.memberNames[to] ?? 'diesem Mitglied'} fasst nur ${fmtN(cap)} je Rohstoff.`)
    }
    for (const k of RESOURCE_KEYS) { tr[k] -= give[k]; target.state.res[k] += give[k] }
    // Zurückgezahlte Spenden zählen nicht mehr für Missionen
    const donated = ((target.doc as PlayerDoc & { stats?: { donated?: number } }).stats?.donated ?? 0)
    const total = give.erz + give.kristall + give.plasma
    tx.update(playerRef(to), { ...stateFields(target.state), 'stats.donated': Math.max(0, donated - total) })
    tx.update(herdRef(h.id), { treasury: tr, mothership: motherAfter(h, now), log: pushLog(h, `${doc.name} zahlt ${h.memberNames[to] ?? 'einem Mitglied'} ${resText(give)} aus`, now) })
  })
  return { ok: true }
})

/** Anführer oder Offiziere bauen das Herden-Mutterschiff aus dem Schatz (Bau = Stufe 1). */
export const buildMothership = onCall(async (req) => {
  const uid = requireAuth(req)
  let level = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc?.herdId) throw new HttpsError('failed-precondition', 'Du bist in keiner Herde.')
    checkSession(doc, req)
    const h = await getHerd(tx, doc.herdId)
    if (roleOf(h, uid) === 'member') throw new HttpsError('permission-denied', 'Nur Anführer und Offiziere bauen das Mutterschiff.')
    const lv = h.mothership?.level ?? 0
    if (lv >= MOTHER_MAX) throw new HttpsError('failed-precondition', 'Das Mutterschiff ist voll ausgebaut.')
    const cost = motherCost(lv + 1)
    const tr = treasuryOf(h, now)
    if (RESOURCE_KEYS.some((k) => tr[k] < cost[k])) throw new HttpsError('failed-precondition', `Im Herdenschatz fehlt etwas. Nötig: ${resText(cost)}.`)
    for (const k of RESOURCE_KEYS) tr[k] -= cost[k]
    level = lv + 1
    tx.update(herdRef(h.id), {
      treasury: tr, mothership: { level, lastCollect: now },
      log: pushLog(h, lv ? `${doc.name} baut das Mutterschiff auf Stufe ${level} aus` : `${doc.name} lässt das Herden-Mutterschiff erwachen!`, now),
    })
  })
  return { ok: true, level }
})