// Sammelangriff der Herde (Rally): Flotten sammeln sich am Koloss des Organisators und fliegen gemeinsam los.
// Beim Start entstehen normale Flotten mit gemeinsamem Einschlag (jointId, wie beim Herdenangriff), der Kampf läuft über die bestehende Logik.
import { FieldValue, type Transaction } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import * as logger from 'firebase-functions/logger'
import { BOSSES, effectiveBoss, isBossAlive, bossKey, bossInstanceId, type BossId, type BossState } from '../../src/shared/boss'
import { baseFleetMults } from '../../src/shared/fleetMults'
import { motherBossMult, roleOf, goalAdd, goalOf, GOAL_POINTS, type Herd } from '../../src/shared/herds'
import { k2RallyMax } from '../../src/shared/k2herd'
import { RALLY_HOURS, RALLY_MAX_FLEETS, RALLY_BOSSES, RALLY_KEEP_MS, RALLY_MIN_SHIPS, rallyCounts, liveContribs, type Rally, type RallyContrib } from '../../src/shared/rally'
import { SHIP_KEYS, UNITS, countUnits, emptyShips, type Ships } from '../../src/shared/units'
import { type PlayerState } from '../../src/shared/economy'
import { wildMaxOf, wildUnlocked, wildBelow, wildRingOf, wildEff } from '../../src/shared/wild'
import { wildLevel } from '../../src/shared/colonies'
import { planFlight } from '../../src/shared/missions'
import { maxFleets, usesSlot } from '../../src/shared/fleetslots'
import { weekId } from '../../src/shared/sternenruf'
import { colossusPos, type Colossus } from '../../src/shared/world'
import { db, system, worldRef, colossusRef, playerRef, herdRef, requireAuth, stateFields, loadPlayer, checkSession, docIdOf, type PlayerDoc } from './common'
import { sendPushes, type Push } from './push'
import { getHerd, pushLog } from './herds'

const rallies = db.collection('rallies')
const fleets = db.collection('fleets')
const JOINT_FALLBACK_MS = 10 * 60_000
const wildIds = new Map(system.colossi.map((c) => [c.id, c]))

type Contribs = Record<string, RallyContrib>
const str = (v: unknown, max = 100) => String(v ?? '').trim().slice(0, max)

function parseShips(raw: unknown): Partial<Ships> {
  const o = (raw ?? {}) as Record<string, unknown>
  const out: Partial<Ships> = {}
  for (const k of SHIP_KEYS) {
    const n = Number(o[k] ?? 0)
    if (!Number.isInteger(n) || n < 0 || n > 10_000_000) throw new HttpsError('invalid-argument', 'Ungültige Schiffszahl.')
    if (n > 0) out[k] = n
  }
  return out
}

/** Werte der Flotte beim Einzahlen (spiegeln die Rechnung in launchFleet, ohne Kommandant und Nachbrenner). */
function mults(state: PlayerState, doc: PlayerDoc, herd: Herd | null, ships: Partial<Ships>): RallyContrib['mults'] {
  const droneOnly = SHIP_KEYS.every((k) => k === 'spaeher' || !ships[k])
  return baseFleetMults(state, { droneOnly, herdProjects: herd?.projects, berufung: (doc as { berufung?: string }).berufung })
}

const bossDocRef = (id: BossId, key: string) => worldRef.collection('boss').doc(bossInstanceId(id, key))
const isRallyBoss = (id: string): id is BossId => (RALLY_BOSSES as readonly string[]).includes(id)

/** Gibt Schiffe an einen Spieler zurück (ohne seinen Stand neu zu rechnen). */
function refund(tx: Transaction, uid: string, ships: Partial<Ships>) {
  const upd: Record<string, FieldValue> = {}
  for (const k of SHIP_KEYS) if ((ships[k] ?? 0) > 0) upd[`ships.${k}`] = FieldValue.increment(ships[k]!)
  if (Object.keys(upd).length) tx.update(playerRef(uid), upd)
}
const addShips = (a: Partial<Ships>, b: Partial<Ships>) => { const o: Partial<Ships> = { ...a }; for (const k of SHIP_KEYS) if (b[k]) o[k] = (o[k] ?? 0) + b[k]!; return o }

/** Darf dieser Spieler mit diesen Schiffen auf das Ziel fliegen? Wirft sonst. */
function checkEligible(state: PlayerState, doc: PlayerDoc, r: Pick<Rally, 'target' | 'targetKind'>, now: number) {
  if (state.cloakedSince) throw new HttpsError('failed-precondition', 'Im Tarnnebel kannst du keine Flotten starten.')
  const dv = (doc as { dive?: { over: unknown; until: number } }).dive
  if (dv && dv.over == null && dv.until > now) throw new HttpsError('failed-precondition', 'Dein Wal ist im Riss und kann keine Flotten starten.')
  if (r.targetKind === 'boss') {
    const b = BOSSES[r.target as BossId]
    if (state.buildings.nervenzentrum < b.minHerz) throw new HttpsError('failed-precondition', `Für ${b.colossus.name} brauchst du mindestens Kolossherz ${b.minHerz}.`)
  } else {
    const wc = wildIds.get(r.target)!
    const wMax = wildMaxOf((doc as { wildWins?: Record<string, number> }).wildWins)
    const wl = wildEff(wildLevel(wc), wildRingOf(wMax))
    if (!wildUnlocked(wl, wMax)) throw new HttpsError('failed-precondition', `Dieser Wal ist für dich noch gesperrt. Besiege erst einen Wal der Stufe ${wildBelow(wl)}.`)
  }
}

async function loadRally(tx: Transaction, id: string): Promise<Rally> {
  const s = await tx.get(rallies.doc(id))
  if (!s.exists) throw new HttpsError('not-found', 'Dieser Sammelangriff existiert nicht mehr.')
  return { ...(s.data() as Omit<Rally, 'id'>), id: s.id }
}

/** Eröffnet einen Sammelangriff auf einen Uralten oder wilden Koloss. */
export const openRally = onCall(async (req) => {
  const uid = requireAuth(req)
  const target = str(req.data?.target)
  const hours = Number(req.data?.hours)
  if (!RALLY_HOURS.includes(hours)) throw new HttpsError('invalid-argument', 'Ungültige Sammeldauer.')
  const isBoss = isRallyBoss(target)
  const wc = wildIds.get(target)
  if (!isBoss && !wc) throw new HttpsError('invalid-argument', 'Auf dieses Ziel gibt es keinen Sammelangriff.')
  const ref = rallies.doc()
  let pushes: Push[] = []
  let herdId = '', text = ''
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    pushes = []
    const { doc, herd, state } = await loadPlayer(tx, uid, now, req)
    if (!doc.herdId || !herd) throw new HttpsError('failed-precondition', 'Sammelangriffe gibt es nur in einer Herde.')
    herdId = doc.herdId
    const mine = await tx.get(rallies.where('herdId', '==', herdId))
    const list = mine.docs.map((d) => ({ ref: d.ref, r: d.data() as Rally }))
    if (list.some((x) => x.r.status === 'open')) throw new HttpsError('failed-precondition', 'Eure Herde sammelt schon für einen Angriff. Starte oder beende ihn zuerst.')
    let name: string
    if (isBoss) {
      const key = bossKey(target as BossId, herdId, uid)
      const b = effectiveBoss((await tx.get(bossDocRef(target as BossId, key))).data() as BossState | undefined, now, target as BossId)
      if (!isBossAlive(b)) throw new HttpsError('failed-precondition', `${BOSSES[target as BossId].colossus.name} ruht. Er erwacht bald wieder.`)
      name = BOSSES[target as BossId].colossus.name
    } else {
      const tamed = (await tx.get(worldRef.collection('wild').doc(target))).data()?.tamedBy as string | undefined
      if (tamed) throw new HttpsError('failed-precondition', 'Dieser Koloss ist gezähmt und gehört einem Kommandanten.')
      name = wc!.name
    }
    checkEligible(state, doc, { target, targetKind: isBoss ? 'boss' : 'wild' }, now)
    // Abgeschlossene alte Einträge aufräumen
    for (const x of list) {
      if (x.r.status === 'open') continue
      if ((x.r.arriveAt ?? x.r.createdAt) + RALLY_KEEP_MS < now) tx.delete(x.ref)
    }
    const r: Omit<Rally, 'id'> = {
      herdId, organizer: uid, organizerName: doc.name, target, targetName: name, targetKind: isBoss ? 'boss' : 'wild',
      createdAt: now, closesAt: now + hours * 3_600_000, openUntil: now + hours * 3_600_000, status: 'open', contrib: {},
    }
    tx.set(ref, r)
    text = `⚔ ${doc.name} ruft zum Sammelangriff auf ${name}! Schickt eure Flotten im Tab „Herde“, Start in ${hours < 1 ? `${hours * 60} Minuten` : `${hours} h`}.`
    tx.set(herdRef(herdId).collection('messages').doc(), { uid: 'system', name: 'Sammelangriff', text, createdAt: FieldValue.serverTimestamp() })
    tx.update(herdRef(herdId), { log: pushLog(herd, `${doc.name} eröffnet einen Sammelangriff auf ${name}`, now) })
    pushes = herd.members.filter((m) => m !== uid).map((m) => ({ uid: m, title: '⚔ Sammelangriff', body: `${doc.name} sammelt die Herde gegen ${name}.`, tag: 'rally' }))
  })
  if (pushes.length) await sendPushes(pushes).catch((e) => logger.warn('Sammelangriff-Push fehlgeschlagen', e))
  return { ok: true, rallyId: ref.id }
})

/** Schiffe in den Sammelpunkt geben (mehrfach möglich, addiert sich). */
export const joinRally = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.rallyId, 'Der Sammelangriff')
  const give = parseShips(req.data?.ships)
  if (countUnits(give) < RALLY_MIN_SHIPS) throw new HttpsError('invalid-argument', 'Wähle mindestens ein Schiff.')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const r = await loadRally(tx, id)
    const { doc, state, herd } = await loadPlayer(tx, uid, now, req)
    const myFleets = (await tx.get(fleets.where('owner', '==', uid))).docs.map((d) => d.data() as { mission?: string })
    if (!doc.herdId || doc.herdId !== r.herdId) throw new HttpsError('failed-precondition', 'Dieser Sammelangriff gehört zu einer anderen Herde.')
    if (r.status !== 'open' || r.closesAt <= now) throw new HttpsError('failed-precondition', 'Das Sammelfenster ist geschlossen.')
    const had = r.contrib[uid]
    const maxFl = k2RallyMax(herd)
    if (!had && Object.keys(r.contrib).length >= maxFl) throw new HttpsError('failed-precondition', `Ein Sammelangriff hat höchstens ${maxFl} Flotten.`)
    checkEligible(state, doc, r, now)
    if (!had) {
      const busy = myFleets.filter((d) => usesSlot(d)).length
      const maxF = maxFleets((doc as { fleetSlots?: number[] }).fleetSlots, now)
      if (busy >= maxF) throw new HttpsError('failed-precondition', `Maximal ${maxF} Flotten gleichzeitig. Für den Sammelangriff muss ein Flottenslot frei sein.`)
    }
    for (const k of SHIP_KEYS) if ((give[k] ?? 0) > state.ships[k]) throw new HttpsError('failed-precondition', `Nicht genug ${UNITS[k].name}.`)
    for (const k of SHIP_KEYS) state.ships[k] -= give[k] ?? 0
    const ships = addShips(had?.ships ?? {}, give)
    const c: RallyContrib = { name: doc.name, ships, at: had?.at ?? now, mults: mults(state, doc, herd, ships) }
    tx.update(rallies.doc(id), { [`contrib.${uid}`]: c })
    tx.update(playerRef(uid), stateFields(state))
  })
  return { ok: true }
})

/** Eigene Schiffe vor dem Start wieder aus dem Sammelpunkt holen. */
export const withdrawRally = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.rallyId, 'Der Sammelangriff')
  await db.runTransaction(async (tx) => {
    const r = await loadRally(tx, id)
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc | undefined
    if (!doc) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
    checkSession(doc, req)
    if (r.status !== 'open') throw new HttpsError('failed-precondition', 'Der Sammelangriff ist schon gestartet.')
    const c = r.contrib[uid]
    if (!c) throw new HttpsError('failed-precondition', 'Du hast keine Schiffe im Sammelpunkt.')
    refund(tx, uid, c.ships)
    tx.update(rallies.doc(id), { [`contrib.${uid}`]: FieldValue.delete() })
  })
  return { ok: true }
})

/** Sammelangriff abbrechen: Organisator, Offiziere und Anführer. Alle Schiffe gehen zurück. */
export const cancelRally = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.rallyId, 'Der Sammelangriff')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const r = await loadRally(tx, id)
    const h = await getHerd(tx, r.herdId)
    if (!h.members.includes(uid)) throw new HttpsError('permission-denied', 'Das ist nicht deine Herde.')
    if (r.status !== 'open') throw new HttpsError('failed-precondition', 'Der Sammelangriff ist schon gestartet.')
    if (r.organizer !== uid && roleOf(h, uid) === 'member') throw new HttpsError('permission-denied', 'Nur der Organisator, Offiziere und der Anführer brechen ab.')
    // Gelöschte Konten überspringen: ein Update auf ein fehlendes Dokument ließe den Abbruch scheitern
    const ids = Object.keys(r.contrib)
    const snaps = ids.length ? await tx.getAll(...ids.map((u) => playerRef(u))) : []
    const gone = new Set(snaps.filter((s) => !s.exists).map((s) => s.id))
    cancelTx(tx, { ...r, contrib: liveContribs(r.contrib, gone) }, h, now, 'abgebrochen')
  })
  return { ok: true }
})

function cancelTx(tx: Transaction, r: Rally, h: Herd | null, now: number, why: string) {
  for (const [u, c] of Object.entries(r.contrib)) refund(tx, u, c.ships)
  tx.update(rallies.doc(r.id), { status: 'cancelled', openUntil: FieldValue.delete(), contrib: {}, note: why })
  if (h) {
    tx.set(herdRef(h.id).collection('messages').doc(), { uid: 'system', name: 'Sammelangriff', text: `Der Sammelangriff auf ${r.targetName} wurde ${why}. Alle Schiffe sind zurück.`, createdAt: FieldValue.serverTimestamp() })
    tx.update(herdRef(h.id), { log: pushLog(h, `Sammelangriff auf ${r.targetName} ${why}`, now) })
  }
}

/** Startet den Sammelangriff in einer Transaktion. Gibt zurück, ob geflogen wird. */
async function launchTx(id: string, by: string | null, force: boolean): Promise<{ launched: boolean; note: string }> {
  let result = { launched: false, note: '' }
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    result = { launched: false, note: '' }
    const r = await loadRally(tx, id)
    if (r.status !== 'open') throw new HttpsError('failed-precondition', 'Der Sammelangriff ist schon gestartet oder beendet.')
    const hs = await tx.get(herdRef(r.herdId))
    const herd = hs.exists ? { ...(hs.data() as Omit<Herd, 'id'>), id: hs.id } : null
    if (by) {
      if (!herd || !herd.members.includes(by)) throw new HttpsError('permission-denied', 'Das ist nicht deine Herde.')
      if (!force && r.closesAt > now && r.organizer !== by && roleOf(herd, by) === 'member') throw new HttpsError('permission-denied', 'Vor Ablauf des Sammelfensters starten nur Organisator, Offiziere und Anführer.')
    }
    const orgSnap = await tx.get(colossusRef(r.organizer))
    const isBoss = r.targetKind === 'boss'
    const key = isBoss ? bossKey(r.target as BossId, r.herdId, r.organizer) : ''
    const bossSnap = isBoss ? await tx.get(bossDocRef(r.target as BossId, key)) : null
    const wildSnap = !isBoss ? await tx.get(worldRef.collection('wild').doc(r.target)) : null
    // Alle Lesezugriffe vor den Schreibzugriffen: Spielerdokumente der Beteiligten und ihre belegten Flottenslots
    const everyone = Object.keys(r.contrib)
    const psnaps = everyone.length ? await tx.getAll(...everyone.map((u) => playerRef(u))) : []
    const gone = new Set(psnaps.filter((s) => !s.exists).map((s) => s.id))
    // Wer inzwischen im Tarnnebel liegt, fliegt nicht mit (launchFleet verbietet Starts im Tarnnebel, der Sammelangriff darf das nicht umgehen)
    const cloaked = new Set(psnaps.filter((s) => s.exists && (s.data() as { cloakedSince?: number | null }).cloakedSince).map((s) => s.id))
    const slotFull = new Set<string>()
    for (const s of psnaps) {
      if (!s.exists || !herd?.members.includes(s.id)) continue
      const busy = (await tx.get(fleets.where('owner', '==', s.id))).docs.filter((d) => usesSlot(d.data() as { mission?: string })).length
      if (busy >= maxFleets((s.data() as { fleetSlots?: number[] }).fleetSlots, now)) slotFull.add(s.id)
    }
    // Wer nicht mehr in der Herde ist oder inzwischen keinen freien Flottenslot hat, bekommt die Schiffe zurück
    const entries = Object.entries(r.contrib).filter(([u]) => herd?.members.includes(u) && !gone.has(u) && !slotFull.has(u) && !cloaked.has(u))
    for (const [u, c] of Object.entries(r.contrib)) if (!gone.has(u) && (!herd?.members.includes(u) || slotFull.has(u) || cloaked.has(u))) refund(tx, u, c.ships)
    const noSlot = Object.entries(r.contrib).filter(([u]) => slotFull.has(u) && !gone.has(u)).map(([, c]) => c.name)
    let blocked = ''
    if (!herd) blocked = 'abgebrochen, weil die Herde nicht mehr besteht'
    else if (!orgSnap.exists) blocked = 'abgebrochen, weil der Organisator fehlt'
    else if (!entries.length) blocked = 'abgebrochen, weil keine Flotte im Sammelpunkt lag'
    else if (isBoss && !isBossAlive(effectiveBoss(bossSnap!.data() as BossState | undefined, now, r.target as BossId))) blocked = 'abgebrochen, weil das Ziel ruht'
    else if (wildSnap?.data()?.tamedBy) blocked = 'abgebrochen, weil das Ziel gezähmt wurde'
    if (blocked) { cancelTx(tx, { ...r, contrib: Object.fromEntries(entries) }, herd, now, blocked); result = { launched: false, note: blocked }; return }
    const origin = orgSnap.data() as Colossus
    const target: Colossus = isBoss ? BOSSES[r.target as BossId].colossus : wildIds.get(r.target)!
    // Flugplan je Flotte; der Einschlag richtet sich nach der langsamsten
    const plans = entries.map(([u, c]) => ({ u, c, plan: planFlight(origin, target, c.ships, now, c.mults.speed) }))
    for (const p of plans) if (!p.plan) refund(tx, p.u, p.c.ships)
    const ok = plans.filter((p) => p.plan) as (typeof plans[number] & { plan: NonNullable<typeof plans[number]['plan']> })[]
    if (!ok.length) { cancelTx(tx, { ...r, contrib: {} }, herd, now, 'abgebrochen, weil das Ziel nicht erreichbar ist'); result = { launched: false, note: 'Ziel nicht erreichbar' }; return }
    const slow = ok.reduce((a, b) => (b.plan.arriveAt > a.plan.arriveAt ? b : a))
    const arriveAt = slow.plan.arriveAt, point = slow.plan.point
    const leader = ok.find((p) => p.u === r.organizer) ?? ok[0]
    const leaderRef = fleets.doc()
    const mother = herd!.mothership?.level ? motherBossMult(herd!.mothership.level) : 1
    const others: string[] = []
    let total = 0
    for (const p of ok) {
      const isLeader = p === leader
      const fref = isLeader ? leaderRef : fleets.doc()
      const ships = { ...emptyShips(), ...p.c.ships }
      total += countUnits(ships)
      tx.set(fref, {
        owner: p.u, ownerName: p.c.name, ownerHerd: r.herdId, ships, speedMult: p.c.mults.speed, hullMult: p.c.mults.hull,
        attackMult: p.c.mults.attack * (isBoss ? mother : 1), shieldMult: p.c.mults.shield, cargoMult: p.c.mults.cargo,
        launchAt: now, status: 'outbound', returnAt: null, loot: null, reportId: null, mission: 'attack',
        target: r.target, targetKind: r.targetKind, targetName: r.targetName,
        speed: p.plan.speed, arriveAt, point, from: colossusPos(origin, now),
        nextAt: isLeader ? arriveAt : arriveAt + JOINT_FALLBACK_MS, ...(isLeader ? {} : { jointId: leaderRef.id }),
        ...(isBoss ? { bossKey: key } : {}), rallyId: r.id,
      })
      if (!isLeader) others.push(p.c.name)
    }
    tx.set(herdRef(r.herdId).collection('raids').doc(leaderRef.id), {
      leaderId: leaderRef.id, owner: leader.u, ownerName: leader.c.name, target: r.target, targetName: r.targetName, targetKind: r.targetKind,
      arriveAt, system: null, members: others, ships: total, createdAt: now, rally: true,
    })
    let goal = goalOf(herd!.goal, weekId(now))
    for (const p of ok) if (rallyCounts(p.c.ships)) { goal = goalAdd(goal, weekId(now), p.u, GOAL_POINTS.rally); tx.update(playerRef(p.u), { 'stats.rallies': FieldValue.increment(1) }) }
    const names = ok.map((p) => p.c.name).join(', ')
    tx.update(herdRef(r.herdId), { goal, 'k2.cnt.rallies': FieldValue.increment(1), log: pushLog(herd!, `Sammelangriff auf ${r.targetName}: ${ok.length} Flotten fliegen gemeinsam (${names})`, now) })
    tx.set(herdRef(r.herdId).collection('messages').doc(), { uid: 'system', name: 'Sammelangriff', text: `🚀 ${ok.length} Flotten (${total.toLocaleString('de-DE')} Schiffe) fliegen gemeinsam auf ${r.targetName}. Einschlag um ${new Date(arriveAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })} Uhr.${noSlot.length ? ` Ohne freien Flottenslot, Schiffe zurück: ${noSlot.join(', ')}.` : ''}`, createdAt: FieldValue.serverTimestamp() })
    tx.update(rallies.doc(r.id), { status: 'launched', openUntil: FieldValue.delete(), arriveAt, leaderId: leaderRef.id, contrib: Object.fromEntries(ok.map((p) => [p.u, { ...p.c }])) })
    result = { launched: true, note: '' }
  })
  return result
}

/** Startet den Sammelangriff früh (Organisator, Offiziere, Anführer) oder nach Ablauf des Fensters (jedes Mitglied). */
export const launchRally = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.rallyId, 'Der Sammelangriff')
  const r = await launchTx(id, uid, false)
  return { ok: true, ...r }
})

/** Wird von der Minutenuhr aufgerufen: startet abgelaufene Sammelangriffe (eine einfache Abfrage, meist leer). */
export async function rallySweep(now = Date.now()) {
  const due = await rallies.where('openUntil', '<=', now).limit(10).get()
  for (const d of due.docs) {
    try { await launchTx(d.id, null, true) } catch (e) { logger.warn('Sammelangriff konnte nicht starten', d.id, e) }
  }
}
