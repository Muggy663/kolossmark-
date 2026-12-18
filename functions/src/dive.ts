// Tauchgänge: der Wal taucht in einen Riss und kämpft sich mit seinen Begleitern durch mehrere Akte.
// Der Server rechnet jeden Akt mit der gemeinsamen Engine (src/shared/dungeon.ts). Der Wal ist währenddessen unsichtbar.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'
import { getAuth } from 'firebase-admin/auth'
import { isBerufung, type BerufungKey } from '../../src/shared/berufung'
import {
  DIVES, DIVE_MAX_MS, DIVE_MAX_PER_DAY, CARDS, autopilot, usedBefore, buildPruefungParty, playAct, recover,
  type DiveState, type Orders, type OrdersById, type Role,
} from '../../src/shared/dungeon'
import { isAdmin } from './admin'
import { loadPlayer, playerRef, colossusRef, requireAuth, stateFields, usageDay } from './common'

type DiveDoc = { berufung?: string; tester?: boolean; dive?: DiveState; diveDay?: { day: string; n: number }; diveDone?: Record<string, number>; marken?: number; stats?: Record<string, number> }

const active = (d: DiveState | undefined, now: number) => !!d && d.over == null && d.until > now

/** Beta-Schalter: Admins und Testkonten (Feld `tester`). */
const allowed = (req: Parameters<typeof isAdmin>[0], d: DiveDoc) => isAdmin(req) || d.tester === true

export const startDive = onCall(async (req) => {
  const uid = requireAuth(req)
  const def = DIVES[String(req.data?.id ?? 'pruefung')]
  if (!def) throw new HttpsError('invalid-argument', 'Unbekannter Tauchgang.')
  await getFirestore().runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const d = doc as typeof doc & DiveDoc
    if (!allowed(req, d)) throw new HttpsError('permission-denied', 'Die Tauchgänge sind noch im Test.')
    if (state.buildings.nervenzentrum < def.minHerz) throw new HttpsError('failed-precondition', `Tauchgänge gibt es ab Kolossherz ${def.minHerz}.`)
    if (def.needs && !d.diveDone?.[def.needs]) throw new HttpsError('failed-precondition', `Bestehe zuerst „${DIVES[def.needs]?.name ?? def.needs}“.`)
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
    const slots = buildPruefungParty({ uid, name: doc.name ?? 'Kommandant', berufung, ships: state.ships, herz: state.buildings.nervenzentrum })
    const until = now + DIVE_MAX_MS
    const dive: DiveState = { id: def.id, act: 0, slots, used: [], acts: [], startedAt: now, until, over: null }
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
  await getFirestore().runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const d = doc as typeof doc & DiveDoc
    const dive = d.dive
    if (!dive || dive.over != null) throw new HttpsError('failed-precondition', 'Dein Wal ist gerade nicht im Riss.')
    if (typeof req.data?.act === 'number' && req.data.act !== dive.act) throw new HttpsError('failed-precondition', 'Dieser Akt ist schon gespielt. Die Ansicht wird aktualisiert.')
    const def = DIVES[dive.id]
    if (!def) throw new HttpsError('failed-precondition', 'Unbekannter Tauchgang.')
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
    const orders: OrdersById = {}
    for (const s of dive.slots) orders[s.id] = autopilot(s.role, act, dive.act)
    const own = req.data?.auto === true ? null : cleanOrders(mine.role, req.data?.orders)
    const used: Role[] = usedBefore(def, dive.act, dive.used)
    const ownOrders = own ?? orders[uid]
    orders[uid] = ownOrders
    const r = playAct(dive.slots, act, orders, used)
    dive.acts.push({ ...r, orders: ownOrders, actName: act.name })
    dive.used = [...used, ...r.used]
    let reward: DiveState['reward'] = null
    if (!r.won) { dive.over = 'lost'; dive.slots = r.slots }
    else if (dive.act + 1 >= def.acts.length) {
      dive.over = 'won'; dive.slots = r.slots
      const first = !d.diveDone?.[def.id]
      reward = { chronit: first ? def.reward.chronit : 0, marken: def.reward.marken, titel: first ? def.reward.titel : null, first }
      dive.reward = reward
    } else { dive.slots = recover(r.slots); dive.act++ }
    const upd: Record<string, unknown> = { dive }
    if (reward) {
      state.chronit += reward.chronit
      Object.assign(upd, stateFields(state), { marken: FieldValue.increment(reward.marken), [`diveDone.${def.id}`]: FieldValue.increment(1), 'stats.divesWon': FieldValue.increment(1), ...(def.tier === 2 ? { 'stats.divesH': FieldValue.increment(1) } : {}), ...(def.tier === 3 ? { 'stats.divesM': FieldValue.increment(1) } : {}) })
    }
    tx.update(playerRef(uid), upd as never)
    if (dive.over) tx.update(colossusRef(uid), { divingUntil: 0 })
    out = { won: r.won, over: dive.over }
  })
  return { ok: true, ...out }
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
  const email = String(req.data?.email ?? '').trim().toLowerCase()
  if (!email) throw new HttpsError('invalid-argument', 'E-Mail fehlt.')
  const user = await getAuth().getUserByEmail(email).catch(() => null)
  if (!user) throw new HttpsError('not-found', 'Kein Konto mit dieser E-Mail.')
  const snap = await playerRef(user.uid).get()
  if (!snap.exists) throw new HttpsError('failed-precondition', 'Dieses Konto hat noch keinen Spielstand. Erst beitreten, dann freischalten.')
  await playerRef(user.uid).update({ tester: req.data?.on !== false })
  return { ok: true, uid: user.uid }
})
