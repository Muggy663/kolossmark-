// Tauchgänge: der Wal taucht in einen Riss und kämpft sich mit seinen Begleitern durch mehrere Akte.
// Der Server rechnet jeden Akt mit der gemeinsamen Engine (src/shared/dungeon.ts). Der Wal ist währenddessen unsichtbar.
import { cleanEmail, logId } from '../../src/shared/harden104r6'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { getAuth } from 'firebase-admin/auth'
import * as logger from 'firebase-functions/logger'
import { isBerufung, type BerufungKey } from '../../src/shared/berufung'
import {
  DIVE_ID, DIVE_MIN_HERZ, DIVE_MAX_MS, DIVE_MAX_PER_DAY, DIVE_ASSIST_MAX, BERUFUNG_ROLE, CARDS, autopilot, usedBefore, buildPruefungParty, diveDef, powerMult, playAct, recover, companionShare, diveRewardFor, RIFT_EVENTS, eventFor, eventOption, applyEvent,
  type DiveState, type Orders, type OrdersById, type Role, type PartyMember,
} from '../../src/shared/dungeon'
import { DIVE_PUBLIC } from '../../src/shared/herzgate'
import { rollZeichen, zeichenBetter, zeichenName, ZEICHEN_SCRAP, type ZeichenSet } from '../../src/shared/walzeichen'
import { bumpDaily } from '../../src/shared/daily'
import { zeichenLogKey } from '../../src/shared/content103q7'
import { friendsRef } from './p7friends'
import { friendDuoBlock, type FriendsDoc } from '../../src/shared/p7friends'
import { isAdmin } from './admin'
import { loadPlayer, playerRef, colossusRef, requireAuth, stateFields, usageDay, herdRef, docIdOf } from './common'
import { gearDropWrite, gearOutOf, type GearOut } from './heroes'
import { sendPushes, type Push } from './push'
import type { Herd } from '../../src/shared/herds'

type DiveDoc = { name?: string; berufung?: string; tester?: boolean; dive?: DiveState; diveDay?: { day: string; n: number }; diveBest?: number; marken?: number; stats?: Record<string, number>
  walzeichen?: ZeichenSet; zeichenPity?: number; herdId?: string | null; dormant?: string; diveAssist?: { day: string; n: number }; buildings?: { nervenzentrum?: number }; ships?: Record<string, number> }

const active = (d: DiveState | undefined, now: number) => !!d && d.over == null && d.until > now

/** Für alle offen, sobald DIVE_PUBLIC gesetzt ist. Vorher nur Admins und Testkonten (Feld `tester`). */
const allowed = (req: Parameters<typeof isAdmin>[0], d: DiveDoc) => DIVE_PUBLIC || isAdmin(req) || d.tester === true
/** Warum ein Herdenmitglied nicht mittauchen kann (null = es kann). */
function allyBlock(a: DiveDoc, myRole: Role | null, day: string): string | null {
  const herz = a.buildings?.nervenzentrum ?? 1
  if (a.dormant === 'archived' || a.dormant === 'sleep') return 'ruht gerade'
  if (herz < DIVE_MIN_HERZ) return `erst ab Kolossherz ${DIVE_MIN_HERZ}`
  if (!isBerufung(a.berufung)) return 'hat noch keine Berufung'
  if (myRole && BERUFUNG_ROLE[a.berufung as BerufungKey] === myRole) return 'hat dieselbe Rolle wie du'
  if ((a.diveAssist?.day === day ? a.diveAssist.n : 0) >= DIVE_ASSIST_MAX) return `war heute schon ${DIVE_ASSIST_MAX}-mal dabei`
  return null
}

export const startDive = onCall(async (req) => {
  const uid = requireAuth(req)
  const depth = Math.floor(Number(req.data?.depth ?? 1))
  if (!Number.isFinite(depth) || depth < 1 || depth > 99) throw new HttpsError('invalid-argument', 'Unbekannte Tiefe.')
  const allyUid = typeof req.data?.ally === 'string' && req.data.ally ? docIdOf(req.data.ally, 'Der Verbündete') : null
  if (allyUid === uid) throw new HttpsError('invalid-argument', 'Mit dir selbst kannst du nicht tauchen.')
  await getFirestore().runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state, herd } = await loadPlayer(tx, uid, now, req)
    const d = doc as typeof doc & DiveDoc
    if (!allowed(req, d)) throw new HttpsError('permission-denied', 'Die Tauchgänge sind noch im Test.')
    if (state.buildings.nervenzentrum < DIVE_MIN_HERZ) throw new HttpsError('failed-precondition', `Tauchgänge gibt es ab Kolossherz ${DIVE_MIN_HERZ}.`)
    if (depth > (d.diveBest ?? 0) + 1) throw new HttpsError('failed-precondition', `Du kannst höchstens bis Tiefe ${(d.diveBest ?? 0) + 1} tauchen. Bestehe erst die Tiefe davor.`)
    if (!isBerufung(d.berufung)) throw new HttpsError('failed-precondition', 'Wähle zuerst eine Berufung für deinen Wal.')
    if (state.cloakedSince) throw new HttpsError('failed-precondition', 'Im Tarnnebel kannst du nicht tauchen.')
    if (active(d.dive, now)) throw new HttpsError('failed-precondition', 'Dein Wal ist schon im Riss.')
    // Kein Abtauchen vor einem anfliegenden Angriff
    const inc = await tx.get(getFirestore().collection('fleets').where('target', '==', uid))
    if (inc.docs.some((x) => { const f = x.data() as { status?: string; mission?: string; owner?: string }; return f.status === 'outbound' && f.mission !== 'defend' && f.owner !== uid })) throw new HttpsError('failed-precondition', 'Es ist ein Angriff auf dich unterwegs. Jetzt kannst du nicht abtauchen.')
    const day = usageDay(now)
    const n = d.diveDay?.day === day ? d.diveDay.n : 0
    if (n >= DIVE_MAX_PER_DAY) throw new HttpsError('failed-precondition', `Heute hast du schon ${DIVE_MAX_PER_DAY} Tauchgänge unternommen. Morgen geht es weiter.`)
    const berufung = d.berufung as BerufungKey
    // Echo eines Herdenmitglieds: kämpft mit dem Autopiloten auf dem Platz seiner Rolle (statt eines Kommandanten)
    let ally: PartyMember | null = null
    let allyIsFriend = false
    if (allyUid) {
      // v0.105 p7: Begleiter ist ein Herdenmitglied (wie bisher) oder ein Freund (kleinerer Anteil, mindestens 24 h befreundet)
      const inHerd = !!herd && !!(herd as Herd).members?.includes(allyUid)
      if (!inHerd) {
        const fr = ((await tx.get(friendsRef(uid))).data() ?? {}) as FriendsDoc
        const why = friendDuoBlock(fr.friends?.[allyUid], now)
        if (why) throw new HttpsError('failed-precondition', why === 'ist kein Freund' ? 'Mittauchen können Mitglieder deiner Herde und Freunde.' : `Dieser Freund ${why}. Versuche es morgen.`)
        allyIsFriend = true
      }
      const ad = (await tx.get(playerRef(allyUid))).data() as DiveDoc | undefined
      if (!ad) throw new HttpsError('not-found', 'Dieses Herdenmitglied gibt es nicht mehr.')
      const why = allyBlock(ad, BERUFUNG_ROLE[berufung], day)
      if (why) throw new HttpsError('failed-precondition', `${ad.name ?? 'Dieses Mitglied'} kann nicht mittauchen: ${why}.`)
      ally = { uid: allyUid, name: ad.name ?? 'Herdenmitglied', berufung: ad.berufung as BerufungKey, ships: ad.ships ?? {}, herz: ad.buildings?.nervenzentrum ?? 1, zeichen: ad.walzeichen ?? null }
      const an = ad.diveAssist?.day === day ? ad.diveAssist.n : 0
      tx.update(playerRef(allyUid), { diveAssist: { day, n: an + 1 } })
    }
    const slots = buildPruefungParty({ uid, name: doc.name ?? 'Kommandant', berufung, ships: state.ships, herz: state.buildings.nervenzentrum, zeichen: d.walzeichen ?? null }, ally)
    const until = now + DIVE_MAX_MS
    const def = diveDef(depth, powerMult(state.ships, state.buildings.nervenzentrum))
    const dive: DiveState = { id: DIVE_ID, depth, def, act: 0, slots, used: [], acts: [], startedAt: now, until, over: null, ally: ally ? { uid: ally.uid, name: ally.name, ...(allyIsFriend ? { friend: true } : {}) } : null }
    tx.update(playerRef(uid), { dive, diveDay: { day, n: n + 1 } })
    tx.update(colossusRef(uid), { divingUntil: until })
  })
  return { ok: true }
})

function cleanOrders(role: Role, raw: unknown): Orders | null {
  const r = raw as { card?: unknown; ability?: unknown } | null
  if (!r || typeof r.card !== 'string') return null
  if (!CARDS[role].some((c) => c.key === r.card)) throw new HttpsError('invalid-argument', 'Diese Karte gehört nicht zu deiner Rolle.')
  return { card: r.card, ability: r.ability === true }
}

export const diveAct = onCall(async (req) => {
  const uid = requireAuth(req)
  let out: { won: boolean; over: DiveState['over'] } = { won: false, over: null }
  let gearOut: GearOut = null
  let allyPush: Push | null = null
  await getFirestore().runTransaction(async (tx) => {
    allyPush = null; gearOut = null
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const d = doc as typeof doc & DiveDoc
    const dive = d.dive
    if (!dive || dive.over != null) throw new HttpsError('failed-precondition', 'Dein Wal ist gerade nicht im Riss.')
    if (typeof req.data?.act === 'number' && req.data.act !== dive.act) throw new HttpsError('failed-precondition', 'Dieser Akt ist schon gespielt. Die Ansicht wird aktualisiert.')
    const def = dive.def
    if (!def?.acts?.length) {
      // Lauf aus einer älteren Version: sauber beenden
      dive.over = 'left'
      tx.update(playerRef(uid), { dive }); tx.update(colossusRef(uid), { divingUntil: 0 })
      out = { won: false, over: 'left' }
      return
    }
    if (dive.until <= now) {
      dive.over = 'timeout'
      tx.update(playerRef(uid), { dive })
      tx.update(colossusRef(uid), { divingUntil: 0 })
      out = { won: false, over: 'timeout' }
      return
    }
    const act = def.acts[dive.act]
    const mine = dive.slots.find((s) => s.id === uid)
    if (!act || !mine) throw new HttpsError('failed-precondition', 'Der Tauchgang ist beschädigt.')
    // Mittaucher nur beim letzten Akt prüfen (gelöschte Konten bekommen nichts, set+merge würde ein halbes Dokument anlegen)
    const allySnap = dive.ally && dive.act + 1 >= def.acts.length ? await tx.get(playerRef(dive.ally.uid)) : null
    const orders: OrdersById = {}
    for (const s of dive.slots) orders[s.id] = autopilot(s.role, act, dive.act)
    const own = req.data?.auto === true ? null : cleanOrders(mine.role, req.data?.orders)
    let used: Role[] = usedBefore(def, dive.act, dive.used)
    const ownOrders = own ?? orders[uid]
    orders[uid] = ownOrders
    // Ereignis vor diesem Akt: Antwort anwenden (ohne Angabe gilt die erste, sichere Antwort)
    let actNow = act, slotsNow = dive.slots
    let eventRec: { key: string; opt: string } | undefined
    const ev = dive.event ? RIFT_EVENTS.find((e) => e.key === dive.event) : null
    if (ev) {
      const choice = typeof req.data?.choice === 'string' ? req.data.choice : null
      if (choice && !ev.options.some((o) => o.key === choice)) throw new HttpsError('invalid-argument', 'Diese Antwort gibt es nicht.')
      const opt = eventOption(ev, choice)
      const a = applyEvent(dive.slots, act, used, opt)
      slotsNow = a.slots; actNow = a.act; used = a.used
      eventRec = { key: ev.key, opt: opt.key }
    }
    dive.event = null
    const r = playAct(slotsNow, actNow, orders, used)
    dive.acts.push({ ...r, orders: ownOrders, actName: act.name, ...(eventRec ? { event: eventRec } : {}) })
    dive.used = [...used, ...r.used]
    let reward: DiveState['reward'] = null
    if (!r.won) { dive.over = 'lost'; dive.slots = r.slots }
    else if (dive.act + 1 >= def.acts.length) {
      dive.over = 'won'; dive.slots = r.slots
      // Neue Bestleistung: volle Belohnung. Wiederholungen darunter bringen ein Drittel der Marken und kein Chronit.
      reward = diveRewardFor(def.reward, dive.depth, d.diveBest ?? 0)
      dive.reward = reward
    } else { dive.slots = recover(r.slots); dive.act++; dive.event = eventFor(dive.startedAt, dive.act).key }
    const upd: Record<string, unknown> = { dive }
    if (reward) {
      // Walzeichen: persönliche Beute mit Pech-Schutz. Besser als das angelegte wird angelegt, sonst eingeschmolzen.
      const pity = d.zeichenPity ?? 0
      const found = rollZeichen(`wz:${uid}:${dive.startedAt}`, dive.depth, pity)
      let scrap = 0
      if (found) {
        const equip = zeichenBetter(found, d.walzeichen?.[found.slot])
        scrap = equip ? 0 : ZEICHEN_SCRAP[found.rarity] ?? 0
        reward.zeichen = { ...found, equipped: equip, scrap }
        if (equip) upd[`walzeichen.${found.slot}`] = found
      } else reward.zeichen = null
      upd.zeichenPity = found ? 0 : pity + 1
      // Mitgetauchtes Herdenmitglied bekommt einen Anteil der Marken
      if (dive.ally && allySnap?.exists) {
        const share = companionShare(reward.marken, dive.ally.friend === true)
        reward.allyMarken = share
        tx.update(playerRef(dive.ally.uid), { marken: FieldValue.increment(share), 'stats.diveAssists': FieldValue.increment(1) })
        allyPush = { uid: dive.ally.uid, title: '🌊 Dein Echo hat mitgekämpft', body: `${doc.name ?? 'Ein Herdenmitglied'} hat Tiefe ${dive.depth} geschafft. Du bekommst ${share} Tiefenmarken.`, tag: 'dive' }
      }
      dive.reward = reward
      state.chronit += reward.chronit
      gearOut = gearOutOf(gearDropWrite(tx, uid, d, 'dive', { now, power: Math.min(1, dive.depth / 20) }))
      Object.assign(upd, stateFields(state), { marken: FieldValue.increment(reward.marken + scrap), 'stats.divesWon': FieldValue.increment(1), daily: bumpDaily(d.daily, now, 'dives'), ...(found ? { [`zeichenLog.${zeichenLogKey(found.slot, found.rarity)}`]: FieldValue.increment(1) } : {}), ...(reward.best ? { diveBest: dive.depth, 'stats.diveBest': dive.depth } : {}) })
      if (found) logger.info(`Walzeichen für ${logId(uid)}: ${zeichenName(found)} (${reward.zeichen?.equipped ? 'angelegt' : 'eingeschmolzen'})`)
    }
    tx.update(playerRef(uid), upd as never)
    if (dive.over) tx.update(colossusRef(uid), { divingUntil: 0 })
    out = { won: r.won, over: dive.over }
  })
  const p = allyPush as Push | null   // im Callback gesetzt
  if (p) await sendPushes([p]).catch(() => {})
  return { ok: true, ...out, gear: gearOut }
})

/** Herdenmitglieder, deren Echo mittauchen kann (mit Grund, falls nicht). Liest die Spielstände serverseitig. */
export const diveAllies = onCall(async (req) => {
  const uid = requireAuth(req)
  const me = (await playerRef(uid).get()).data() as DiveDoc | undefined
  if (!me) return { ok: true, allies: [] }
  const h = me.herdId ? (await herdRef(me.herdId).get()).data() as Herd | undefined : undefined
  const herdIds = (h?.members ?? []).filter((m) => m !== uid).slice(0, 40)
  // v0.105 p7: Freunde außerhalb der Herde kommen dazu
  const fr = ((await friendsRef(uid).get()).data() ?? {}) as FriendsDoc
  const friendIds = Object.keys(fr.friends ?? {}).filter((m) => m !== uid && !herdIds.includes(m)).slice(0, 30)
  const ids = [...herdIds, ...friendIds]
  if (!ids.length) return { ok: true, allies: [] }
  const snaps = await getFirestore().getAll(...ids.map((m) => playerRef(m)))
  const day = usageDay(Date.now())
  const myRole = isBerufung(me.berufung) ? BERUFUNG_ROLE[me.berufung as BerufungKey] : null
  const allies = snaps.filter((s) => s.exists).map((s) => {
    const a = s.data() as DiveDoc
    const herz = a.buildings?.nervenzentrum ?? 1
    const friend = !herdIds.includes(s.id)
    const fwhy = friend ? friendDuoBlock(fr.friends?.[s.id], Date.now()) : null
    return { uid: s.id, name: a.name ?? '?', berufung: isBerufung(a.berufung) ? a.berufung : null, herz, pm: Math.round(powerMult(a.ships ?? {}, herz) * 10) / 10, why: (fwhy ? `ist erst seit kurzem dein Freund` : null) ?? allyBlock(a, myRole, day), ...(friend ? { friend: true } : {}) }
  })
  return { ok: true, allies }
})

/** Früher auftauchen. Kostet nichts, der Tauchgang zählt aber für das Tageslimit. */
export const leaveDive = onCall(async (req) => {
  const uid = requireAuth(req)
  await getFirestore().runTransaction(async (tx) => {
    const snap = await tx.get(playerRef(uid))
    const d = snap.data() as DiveDoc | undefined
    if (!d?.dive || d.dive.over != null) return
    tx.update(playerRef(uid), { 'dive.over': 'left' })
    tx.update(colossusRef(uid), { divingUntil: 0 })
  })
  return { ok: true }
})

/** Admin: Testkonto für die Tauchgänge freischalten (per E-Mail-Adresse). */
export const adminSetTester = onCall(async (req) => {
  requireAuth(req)
  if (!isAdmin(req)) throw new HttpsError('permission-denied', 'Nur für Admins.')
  const email = cleanEmail(req.data?.email)
  if (!email) throw new HttpsError('invalid-argument', 'E-Mail fehlt.')
  const user = await getAuth().getUserByEmail(email).catch(() => null)
  if (!user) throw new HttpsError('not-found', 'Kein Konto mit dieser E-Mail.')
  const snap = await playerRef(user.uid).get()
  if (!snap.exists) throw new HttpsError('failed-precondition', 'Dieses Konto hat noch keinen Spielstand. Erst beitreten, dann freischalten.')
  await playerRef(user.uid).update({ tester: req.data?.on !== false })
  return { ok: true, uid: user.uid }
})
