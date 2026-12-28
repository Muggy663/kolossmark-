// Paket k2 (v0.106): Herde ausbauen. Forschung, Herdenlager, Kalender, Umfragen, Erfolge, Aushang, Rechte, Kartenziel.
// Alles liegt im Feld `k2` des Herdendokuments. Jede Funktion prüft die Eingabe, läuft in einer Transaktion und ist idempotent
// (Forschung über die Zielstufe, Lager über eine Anfrage-Kennung, Zusagen und Stimmen setzen nur einen Wert).
// Die Neulingsbucht (newbie) ist ausgenommen. Die Aufruf-Bremse steckt in requireAuth.
import { FieldValue, type Transaction } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS, capacity } from '../../src/shared/economy'
import { motherPending, type Herd, type HerdRes } from '../../src/shared/herds'
import { cleanText } from '../../src/shared/r3herd'
import { weekId } from '../../src/shared/sternenruf'
import {
  K2_ACH, K2_TECH, K2_EVENTS_MAX, K2_POLL_HOURS, K2_POLLS_OPEN_MAX, K2_RECRUITS_MAX, K2_RIGHT_NAME, K2_EVENT_NAME,
  achNew, buildReport, eventsPrune, inNeed, isRsvp, isTechKey, k2Can, k2Lv, k2Of, k2Rank, k2TechCost, parseEvent, parsePerms, parsePoll, parseRecruit,
  parseReqId, parseStoreRes, pollOpen, pollsPrune, storeCap, storeDeposit, storeGive, storeGiveGiver, storeGiveTarget, storeToday, STORE_DEPOSIT_DAY,
  type K2Event, type K2Poll, type K2Right, type K2Report,
} from '../../src/shared/k2herd'
import { db, herdRef, playerRef, colossusRef, usageDay, requireAuth, docIdOf, loadPlayer, checkSession, stateFields, type PlayerDoc } from './common'
import { getHerd, pushLog } from './herds'

const fmtN = (n: number) => n.toLocaleString('de-DE')
const resText = (r: HerdRes) => RESOURCE_KEYS.filter((k) => r[k] > 0).map((k) => `${fmtN(r[k])} ${k === 'erz' ? 'Erz' : k === 'kristall' ? 'Kristall' : 'Plasma'}`).join(', ')
const fail = (msg: string, code: 'failed-precondition' | 'invalid-argument' | 'permission-denied' | 'resource-exhausted' | 'not-found' = 'failed-precondition'): never => { throw new HttpsError(code, msg) }
const NEWBIE_TEXT = 'Die Neulingsbucht wird vom Spiel verwaltet. Dafür brauchst du eine echte Herde.'

/** Mitglied samt Herde laden (nur Lesezugriffe). */
async function loadMember(tx: Transaction, uid: string, req: Parameters<typeof checkSession>[1]) {
  const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
  if (!doc?.herdId) return fail('Du bist in keiner Herde.')
  checkSession(doc, req)
  const h = await getHerd(tx, doc.herdId)
  if (h.newbie) return fail(NEWBIE_TEXT)
  return { doc, h }
}
const need = (h: Herd, uid: string, right: K2Right) => {
  if (!k2Can(h, uid, right)) fail(`Dafür fehlt dir das Recht „${K2_RIGHT_NAME[right]}“. Der Anführer stellt die Rechte der Herde ein.`, 'permission-denied')
}
/** Herdenschatz inklusive Mutterschiff-Produktion (wie in herds.ts). */
const treasuryOf = (h: Herd, now: number): HerdRes => {
  const tr = { erz: 0, kristall: 0, plasma: 0, ...(h.treasury ?? {}) }
  const p = motherPending(h.mothership, now)
  for (const k of RESOURCE_KEYS) tr[k] += p[k]
  return tr
}
const berlin = (t: number) => new Date(t).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })
const sysMsg = (tx: Transaction, herdId: string, name: string, text: string) =>
  tx.set(herdRef(herdId).collection('messages').doc(), { uid: 'system', name, text, createdAt: FieldValue.serverTimestamp() })

/** Herdenforschung: eine Stufe aus dem Herdenschatz bezahlen. `level` ist die gewünschte Zielstufe (Wiederholung ist unschädlich). */
export const k2Tech = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = String(req.data?.key ?? '')
  const level = Math.floor(Number(req.data?.level))
  if (!isTechKey(key)) throw new HttpsError('invalid-argument', 'Unbekannte Forschung.')
  if (!Number.isInteger(level) || level < 1 || level > K2_TECH[key].max) throw new HttpsError('invalid-argument', 'Ungültige Stufe.')
  let done = level, dup = false
  await db.runTransaction(async (tx) => {
    dup = false
    const now = Date.now()
    const { doc, h } = await loadMember(tx, uid, req)
    need(h, uid, 'tech')
    const cur = k2Lv(h, key)
    if (cur >= level) { dup = true; done = cur; return }
    if (level !== cur + 1) fail('Erforsche die Stufen der Reihe nach.')
    const cost = k2TechCost(key, cur)
    const tr = treasuryOf(h, now)
    if (RESOURCE_KEYS.some((k) => tr[k] < cost[k])) fail(`Im Herdenschatz fehlt etwas. Nötig: ${resText(cost)}.`)
    for (const k of RESOURCE_KEYS) tr[k] -= cost[k]
    tx.update(herdRef(h.id), {
      treasury: tr, mothership: h.mothership ? { ...h.mothership, lastCollect: now } : null, [`k2.tech.${key}`]: level,
      log: pushLog(h, `${doc.name} erforscht ${K2_TECH[key].name} Stufe ${level}`, now),
    })
  })
  return { ok: true, level: done, dup }
})

/** Herdenlager: Rohstoffe einlegen (alle) oder an ein Mitglied in Not verteilen (Recht „Lager verteilen“). */
export const k2Store = onCall(async (req) => {
  const uid = requireAuth(req)
  const op = String(req.data?.op ?? '')
  if (op !== 'deposit' && op !== 'give') throw new HttpsError('invalid-argument', 'Unbekannte Aktion.')
  const res = parseStoreRes(req.data?.res)
  if (!res) throw new HttpsError('invalid-argument', 'Gib gültige Mengen an (ganze Zahlen, höchstens 50.000 je Rohstoff).')
  const reqId = parseReqId(req.data?.reqId)
  if (!reqId) throw new HttpsError('invalid-argument', 'Ungültige Anfrage. Bitte lade das Spiel neu.')
  const to = op === 'give' ? docIdOf(req.data?.to, 'Das Mitglied') : ''
  let dup = false
  await db.runTransaction(async (tx) => {
    dup = false
    const now = Date.now(), day = usageDay(now)
    if (op === 'deposit') {
      const { doc, state, herd } = await loadPlayer(tx, uid, now, req)
      if (!doc.herdId || !herd) return fail('Du bist in keiner Herde.')
      if (herd.newbie) return fail(NEWBIE_TEXT)
      // Wiederholte Anfrage: nur bestätigen, nichts mehr prüfen oder buchen
      if (storeToday(k2Of(herd).store, day).ids.includes(reqId)) { dup = true; return }
      if (RESOURCE_KEYS.some((k) => state.res[k] < res[k])) return fail('So viel hast du nicht.')
      const r = storeDeposit(k2Of(herd).store, { day, now, uid, name: doc.name, give: res, recruit: k2Rank(herd, uid) === 0, cap: storeCap(herd), reqId })
      if (!r.ok) return fail(r.err, 'resource-exhausted')
      if (r.dup) { dup = true; return }
      for (const k of RESOURCE_KEYS) state.res[k] -= res[k]
      const total = res.erz + res.kristall + res.plasma
      tx.update(playerRef(uid), stateFields(state))
      tx.update(herdRef(herd.id), { 'k2.store': r.next, 'k2.cnt.stored': FieldValue.increment(total) })
      return
    }
    const { doc, h } = await loadMember(tx, uid, req)
    need(h, uid, 'give')
    if (storeToday(k2Of(h).store, day).ids.includes(reqId)) { dup = true; return }
    if (to === uid) return fail('Du kannst dir nicht selbst etwas auszahlen.', 'invalid-argument')
    if (!h.members.includes(to)) return fail('Ungültiges Mitglied.', 'invalid-argument')
    const target = await loadPlayer(tx, to, now)
    const cap = capacity(target.state.buildings.lager)
    if (!inNeed(target.state.res, res, cap)) return fail(`${h.memberNames[to] ?? 'Dieses Mitglied'} ist gerade nicht in Not (ein Rohstoff muss unter 30 % des Lagers liegen).`)
    if (RESOURCE_KEYS.some((k) => res[k] > 0 && target.state.res[k] + res[k] > cap)) return fail(`Das Lager von ${h.memberNames[to] ?? 'diesem Mitglied'} fasst nur ${fmtN(cap)} je Rohstoff.`)
    const r = storeGive(k2Of(h).store, { day, now, giver: uid, giverName: doc.name, to, toName: h.memberNames[to] ?? 'einem Mitglied', give: res, targetMax: storeGiveTarget(h), giverMax: storeGiveGiver(h), reqId })
    if (!r.ok) return fail(r.err, 'resource-exhausted')
    if (r.dup) { dup = true; return }
    for (const k of RESOURCE_KEYS) target.state.res[k] += res[k]
    tx.update(playerRef(to), stateFields(target.state))
    tx.update(herdRef(h.id), { 'k2.store': r.next })
  })
  return { ok: true, dup, depositMax: STORE_DEPOSIT_DAY.member }
})

/** Kalender: Termin anlegen, löschen oder zusagen. */
export const k2Event = onCall(async (req) => {
  const uid = requireAuth(req)
  const op = String(req.data?.op ?? '')
  if (!['add', 'del', 'rsvp'].includes(op)) throw new HttpsError('invalid-argument', 'Unbekannte Aktion.')
  const id = op === 'add' ? '' : docIdOf(req.data?.id, 'Der Termin')
  const v = req.data?.v
  if (op === 'rsvp' && !isRsvp(v)) throw new HttpsError('invalid-argument', 'Unbekannte Zusage.')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, h } = await loadMember(tx, uid, req)
    const list = eventsPrune(k2Of(h).events, now)
    if (op === 'add') {
      need(h, uid, 'event')
      const p = parseEvent(req.data, now)
      if (typeof p === 'string') return fail(p, 'invalid-argument')
      if (list.length >= K2_EVENTS_MAX) return fail(`Der Kalender hat höchstens ${K2_EVENTS_MAX} Termine. Lösche zuerst einen.`, 'resource-exhausted')
      const ev: K2Event = { id: herdRef(h.id).collection('messages').doc().id, kind: p.kind, title: p.title, at: p.at, by: uid, byName: doc.name, rsvp: { [uid]: 'y' } }
      tx.update(herdRef(h.id), { 'k2.events': eventsPrune([...list, ev], now), log: pushLog(h, `${doc.name} plant: ${p.title} (${K2_EVENT_NAME[p.kind]})`, now) })
      sysMsg(tx, h.id, 'Kalender', `📅 ${p.title} (${K2_EVENT_NAME[p.kind]}) am ${berlin(p.at)} Uhr. Zusagen im Tab „Herde“, Bereich „Planer“.`)
      return
    }
    const ev = list.find((e) => e.id === id)
    if (!ev) return fail('Diesen Termin gibt es nicht mehr.', 'not-found')
    if (op === 'del') {
      if (ev.by !== uid) need(h, uid, 'event')
      tx.update(herdRef(h.id), { 'k2.events': list.filter((e) => e.id !== id) })
      return
    }
    if ((ev.rsvp ?? {})[uid] === v) return
    tx.update(herdRef(h.id), { 'k2.events': list.map((e) => e.id === id ? { ...e, rsvp: { ...(e.rsvp ?? {}), [uid]: v as 'y' | 'm' | 'n' } } : e) })
  })
  return { ok: true }
})

/** Umfragen: stellen, abstimmen (Stimme ändern erlaubt) oder vorzeitig beenden. */
export const k2Poll = onCall(async (req) => {
  const uid = requireAuth(req)
  const op = String(req.data?.op ?? '')
  if (!['create', 'vote', 'close'].includes(op)) throw new HttpsError('invalid-argument', 'Unbekannte Aktion.')
  const id = op === 'create' ? '' : docIdOf(req.data?.id, 'Die Umfrage')
  const choice = Math.floor(Number(req.data?.choice))
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, h } = await loadMember(tx, uid, req)
    const list = pollsPrune(k2Of(h).polls, now)
    if (op === 'create') {
      need(h, uid, 'poll')
      const p = parsePoll(req.data)
      if (typeof p === 'string') return fail(p, 'invalid-argument')
      if (list.filter((x) => pollOpen(x, now)).length >= K2_POLLS_OPEN_MAX) return fail(`Es laufen schon ${K2_POLLS_OPEN_MAX} Umfragen. Beende zuerst eine.`, 'resource-exhausted')
      const poll: K2Poll = { id: herdRef(h.id).collection('messages').doc().id, q: p.q, opts: p.opts, by: uid, byName: doc.name, at: now, until: now + K2_POLL_HOURS * 3_600_000, votes: {} }
      tx.update(herdRef(h.id), { 'k2.polls': pollsPrune([poll, ...list], now) })
      sysMsg(tx, h.id, 'Umfrage', `📊 ${p.q} (${p.opts.join(' / ')}). Abstimmen im Tab „Herde“, Bereich „Planer“. Läuft ${K2_POLL_HOURS} Stunden.`)
      return
    }
    const poll = list.find((x) => x.id === id)
    if (!poll) return fail('Diese Umfrage gibt es nicht mehr.', 'not-found')
    if (op === 'close') {
      if (poll.by !== uid) need(h, uid, 'poll')
      if (!pollOpen(poll, now)) return
      tx.update(herdRef(h.id), { 'k2.polls': list.map((x) => x.id === id ? { ...x, closed: true } : x) })
      return
    }
    if (!pollOpen(poll, now)) return fail('Diese Umfrage ist beendet.')
    if (!Number.isInteger(choice) || choice < 0 || choice >= poll.opts.length) return fail('Unbekannte Antwort.', 'invalid-argument')
    if (poll.votes?.[uid] === choice) return
    tx.update(herdRef(h.id), { 'k2.polls': list.map((x) => x.id === id ? { ...x, votes: { ...(x.votes ?? {}), [uid]: choice } } : x) })
  })
  return { ok: true }
})

/** Anführer stellt die Rechte der Ränge ein und vergibt den Rang „Rekrut“. */
export const k2Perms = onCall(async (req) => {
  const uid = requireAuth(req)
  const perms = req.data?.perms === undefined ? undefined : parsePerms(req.data.perms)
  if (perms === null) throw new HttpsError('invalid-argument', 'Ungültige Rechte.')
  const rec = req.data?.recruit as { uid?: unknown; on?: unknown } | undefined
  if (perms === undefined && !rec) throw new HttpsError('invalid-argument', 'Nichts zu ändern.')
  const target = rec ? docIdOf(rec.uid, 'Das Mitglied') : ''
  await db.runTransaction(async (tx) => {
    const { doc, h } = await loadMember(tx, uid, req)
    if (h.leader !== uid) return fail('Nur der Anführer stellt Rechte und Ränge ein.', 'permission-denied')
    const upd: Record<string, string | number | object | null | FieldValue> = {}
    if (perms !== undefined) upd['k2.perms'] = perms
    if (rec) {
      if (!h.members.includes(target) || target === h.leader || h.officers.includes(target)) return fail('Rekrut kann nur ein einfaches Mitglied sein.', 'invalid-argument')
      const cur = (k2Of(h).recruits ?? []).filter((m) => h.members.includes(m) && !h.officers.includes(m))
      const next = rec.on === true ? [...cur.filter((m) => m !== target), target] : cur.filter((m) => m !== target)
      if (next.length > K2_RECRUITS_MAX) return fail(`Höchstens ${K2_RECRUITS_MAX} Rekruten.`, 'resource-exhausted')
      upd['k2.recruits'] = next
    }
    if (perms !== undefined) upd.log = pushLog(h, `${doc.name} ändert die Rechte der Herde`, Date.now())
    tx.update(herdRef(h.id), upd)
  })
  return { ok: true }
})

/** Rekrutierungs-Aushang der Herde (Sprache, Aktivität, Ziel, kurzer Text). */
export const k2Recruit = onCall(async (req) => {
  const uid = requireAuth(req)
  const ad = parseRecruit(req.data, Date.now())
  if (typeof ad === 'string') throw new HttpsError('invalid-argument', ad)
  await db.runTransaction(async (tx) => {
    const { h } = await loadMember(tx, uid, req)
    need(h, uid, 'ad')
    tx.update(herdRef(h.id), { 'k2.recruit': ad })
  })
  return { ok: true }
})

/** Gemeinsames Kartenziel: ein Koloss wird für alle Mitglieder auf der Karte markiert (oder die Markierung entfernt). */
export const k2Target = onCall(async (req) => {
  const uid = requireAuth(req)
  const clear = req.data?.clear === true
  const id = clear ? '' : docIdOf(req.data?.id, 'Das Ziel')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, h } = await loadMember(tx, uid, req)
    need(h, uid, 'target')
    if (clear) { if (k2Of(h).target) tx.update(herdRef(h.id), { 'k2.target': null }); return }
    const c = await tx.get(colossusRef(id))
    if (!c.exists) return fail('Dieses Ziel gibt es nicht.', 'not-found')
    const label = cleanText((c.data() as { name?: string }).name, 40) || 'Ziel'
    if (k2Of(h).target?.id === id) return
    tx.update(herdRef(h.id), { 'k2.target': { id, label, by: doc.name, at: now }, log: pushLog(h, `${doc.name} markiert ${label} als Herdenziel`, now) })
    sysMsg(tx, h.id, 'Herdenziel', `🎯 Neues Herdenziel: ${label}. Du siehst es als Markierung auf der Karte.`)
  })
  return { ok: true }
})

/** Trägt erreichte Meilensteine als Erfolge ein (der Server rechnet nach; Wiederholung ist unschädlich). */
export const k2Achieve = onCall(async (req) => {
  const uid = requireAuth(req)
  let added: string[] = []
  await db.runTransaction(async (tx) => {
    added = []
    const now = Date.now()
    const { h } = await loadMember(tx, uid, req)
    added = achNew(h)
    if (!added.length) return
    const upd: Record<string, string | number | object | null | FieldValue> = {}
    for (const k of added) upd[`k2.ach.${k}`] = now
    upd.log = pushLog(h, `Erfolg: ${added.map((k) => K2_ACH.find((a) => a.key === k)?.name ?? k).join(', ')}`, now)
    tx.update(herdRef(h.id), upd)
  })
  return { ok: true, added }
})

// ───────── Wochenbericht (läuft im Ranglisten-Zeitplan mit, keine zusätzlichen Lesezugriffe) ─────────
/** Sichert den Bericht der Vorwoche einmal je Herde und Woche (solange das Wochenziel der Vorwoche noch im Dokument liegt). */
export async function writeWeekReports(now: number, herdDocs: { id: string; data: Herd }[]): Promise<number> {
  const wk = weekId(now - 7 * 86_400_000)
  const todo: { id: string; rep: K2Report }[] = []
  for (const h of herdDocs) {
    if (h.data.newbie || h.data.k2?.rep?.week === wk) continue
    const rep = buildReport(h.data, now)
    if (rep) todo.push({ id: h.id, rep })
  }
  for (let i = 0; i < todo.length; i += 20) {
    await Promise.all(todo.slice(i, i + 20).map((t) => herdRef(t.id).update({ 'k2.rep': t.rep }).catch(() => undefined)))
  }
  return todo.length
}
