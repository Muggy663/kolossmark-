// Freunde und Geschenke (v0.105, Paket p7). Daten liegen in `p7friends/{uid}` und `p7codes/{code}` (nur der Server liest und schreibt).
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { FieldValue, getFirestore, type Transaction } from 'firebase-admin/firestore'
import { docIdOf, playerRef, requireAuth, usageDay } from './common'
import {
  FRIEND_MAX, FRIEND_REQ_MAX, GIFT, GIFT_RECV_DAILY, parseFriendQuery, makeFriendCode, showCode, activityOf, giftBlock, giftsLeft, recvAfter,
  type FriendsDoc,
} from '../../src/shared/p7friends'
import { lastSeenOf } from '../../src/shared/dormant'

const db = getFirestore()
export const friendsRef = (uid: string) => db.doc(`p7friends/${uid}`)
const codeRef = (code: string) => db.doc(`p7codes/${code}`)
type PDoc = { name?: string; joinedAt?: number; session?: { at?: number }; lastUpdate?: number; dormant?: string }

const has = (o: object | undefined, k: string) => !!o && Object.prototype.hasOwnProperty.call(o, k)

/** Freundesdokument lesen; legt beim ersten Mal einen Code an (alle Lesezugriffe zuerst, dann Schreiben). */
async function ensureDoc(tx: Transaction, uid: string): Promise<FriendsDoc> {
  const s = await tx.get(friendsRef(uid))
  const d = (s.data() ?? {}) as FriendsDoc
  if (d.code) return d
  let code = ''
  for (let i = 0; i < 6; i++) {
    const c = makeFriendCode(Math.random)
    if (!(await tx.get(codeRef(c))).exists) { code = c; break }
  }
  if (!code) throw new HttpsError('unavailable', 'Der Freundescode konnte nicht angelegt werden. Versuche es gleich noch einmal.')
  tx.set(codeRef(code), { uid })
  tx.set(friendsRef(uid), { code }, { merge: true })
  return { ...d, code }
}

export const p7FriendsGet = onCall(async (req) => {
  const uid = requireAuth(req)
  const now = Date.now()
  const d = await db.runTransaction((tx) => ensureDoc(tx, uid))
  const ids = Object.keys(d.friends ?? {}).slice(0, FRIEND_MAX)
  const snaps = ids.length ? await db.getAll(...ids.map((i) => playerRef(i))) : []
  const player = new Map(snaps.map((s) => [s.id, s.data() as PDoc | undefined]))
  const day = usageDay(now)
  const friends = ids.map((id) => {
    const p = player.get(id)
    const f = d.friends![id]
    return { uid: id, name: p?.name ?? f.name, since: f.since, activity: p ? activityOf(lastSeenOf(p), now) : 'longer', gifted: f.sent === day }
  }).sort((a, b) => a.name.localeCompare(b.name))
  return {
    ok: true, code: showCode(d.code!), friends,
    incoming: Object.entries(d.inc ?? {}).map(([id, v]) => ({ uid: id, name: v.name, at: v.at })),
    outgoing: Object.entries(d.out ?? {}).map(([id, v]) => ({ uid: id, name: v.name, at: v.at })),
    giftsLeft: giftsLeft(d.recv, now), giftMax: GIFT_RECV_DAILY, gift: GIFT,
    receivedToday: d.recv?.day === day ? (d.recv.from ?? []) : [],
  }
})

/** Spieler-ID aus Name oder Code. */
async function resolveTarget(tx: Transaction, raw: unknown): Promise<string> {
  const q = parseFriendQuery(raw)
  if (!q) throw new HttpsError('invalid-argument', 'Gib einen Spielernamen oder einen Freundescode (KM-XXXXXXXX) ein.')
  let target: string | undefined
  if (q.kind === 'code') target = (await tx.get(codeRef(q.code))).data()?.uid as string | undefined
  if (!target) {
    const nm = /^[a-z0-9äöüß _-]{3,20}$/.test(String(raw).trim().toLowerCase()) ? String(raw).trim().toLowerCase() : null
    if (nm) target = (await tx.get(db.doc(`names/${nm}`))).data()?.uid as string | undefined
  }
  if (!target) throw new HttpsError('not-found', 'Diesen Spieler oder Code gibt es nicht.')
  return docIdOf(target, 'Der Spieler')
}

export const p7FriendRequest = onCall(async (req) => {
  const uid = requireAuth(req)
  const now = Date.now()
  let result: 'sent' | 'friends' = 'sent'
  await db.runTransaction(async (tx) => {
    result = 'sent'
    const target = await resolveTarget(tx, req.data?.q)
    if (target === uid) throw new HttpsError('invalid-argument', 'Du kannst dich nicht selbst als Freund eintragen.')
    const [meS, youS, myP, yourP] = await Promise.all([tx.get(friendsRef(uid)), tx.get(friendsRef(target)), tx.get(playerRef(uid)), tx.get(playerRef(target))])
    const me = (meS.data() ?? {}) as FriendsDoc, you = (youS.data() ?? {}) as FriendsDoc
    if (!yourP.exists) throw new HttpsError('not-found', 'Dieser Spieler existiert nicht mehr.')
    const mine = (myP.data() as PDoc | undefined)?.name ?? 'Kommandant', theirs = (yourP.data() as PDoc).name ?? 'Kommandant'
    if (has(me.friends, target)) throw new HttpsError('failed-precondition', `${theirs} ist schon dein Freund.`)
    if (has(me.out, target)) throw new HttpsError('failed-precondition', 'Du hast schon eine Anfrage geschickt.')
    if (Object.keys(me.friends ?? {}).length >= FRIEND_MAX) throw new HttpsError('failed-precondition', `Du kannst höchstens ${FRIEND_MAX} Freunde haben.`)
    if (has(me.inc, target)) {
      // Die andere Seite hat zuerst gefragt: sofort Freunde
      if (Object.keys(you.friends ?? {}).length >= FRIEND_MAX) throw new HttpsError('failed-precondition', `${theirs} hat schon ${FRIEND_MAX} Freunde.`)
      tx.set(friendsRef(uid), { friends: { [target]: { name: theirs, since: now } }, inc: { [target]: FieldValue.delete() } }, { merge: true })
      tx.set(friendsRef(target), { friends: { [uid]: { name: mine, since: now } }, out: { [uid]: FieldValue.delete() } }, { merge: true })
      result = 'friends'
      return
    }
    if (Object.keys(me.out ?? {}).length >= FRIEND_REQ_MAX) throw new HttpsError('failed-precondition', 'Du hast schon sehr viele offene Anfragen.')
    if (Object.keys(you.inc ?? {}).length >= FRIEND_REQ_MAX) throw new HttpsError('failed-precondition', `${theirs} hat gerade zu viele offene Anfragen.`)
    tx.set(friendsRef(uid), { out: { [target]: { name: theirs, at: now } } }, { merge: true })
    tx.set(friendsRef(target), { inc: { [uid]: { name: mine, at: now } } }, { merge: true })
  })
  return { ok: true, result }
})

export const p7FriendRespond = onCall(async (req) => {
  const uid = requireAuth(req)
  const other = docIdOf(req.data?.uid, 'Der Spieler')
  const accept = req.data?.accept === true
  const now = Date.now()
  await db.runTransaction(async (tx) => {
    const [me, you, myP, yourP] = await Promise.all([tx.get(friendsRef(uid)), tx.get(friendsRef(other)), tx.get(playerRef(uid)), tx.get(playerRef(other))])
    const m = (me.data() ?? {}) as FriendsDoc, y = (you.data() ?? {}) as FriendsDoc
    if (!has(m.inc, other)) throw new HttpsError('failed-precondition', 'Diese Anfrage gibt es nicht mehr.')
    tx.set(friendsRef(uid), { inc: { [other]: FieldValue.delete() } }, { merge: true })
    tx.set(friendsRef(other), { out: { [uid]: FieldValue.delete() } }, { merge: true })
    if (!accept) return
    if (!yourP.exists) throw new HttpsError('not-found', 'Dieser Spieler existiert nicht mehr.')
    if (Object.keys(m.friends ?? {}).length >= FRIEND_MAX) throw new HttpsError('failed-precondition', `Du kannst höchstens ${FRIEND_MAX} Freunde haben.`)
    if (Object.keys(y.friends ?? {}).length >= FRIEND_MAX) throw new HttpsError('failed-precondition', 'Diese Person hat schon die Höchstzahl an Freunden.')
    tx.set(friendsRef(uid), { friends: { [other]: { name: (yourP.data() as PDoc).name ?? m.inc![other].name, since: now } } }, { merge: true })
    tx.set(friendsRef(other), { friends: { [uid]: { name: (myP.data() as PDoc | undefined)?.name ?? 'Kommandant', since: now } } }, { merge: true })
  })
  return { ok: true }
})

export const p7FriendRemove = onCall(async (req) => {
  const uid = requireAuth(req)
  const other = docIdOf(req.data?.uid, 'Der Spieler')
  // Löscht Freundschaft und offene Anfragen in beide Richtungen (Schreiben auch bei fehlendem Dokument unschädlich)
  await db.runTransaction(async (tx) => {
    const gone = { friends: { [other]: FieldValue.delete() }, inc: { [other]: FieldValue.delete() }, out: { [other]: FieldValue.delete() } }
    const back = { friends: { [uid]: FieldValue.delete() }, inc: { [uid]: FieldValue.delete() }, out: { [uid]: FieldValue.delete() } }
    const [a, b] = await Promise.all([tx.get(friendsRef(uid)), tx.get(friendsRef(other))])
    if (a.exists) tx.set(friendsRef(uid), gone, { merge: true })
    if (b.exists) tx.set(friendsRef(other), back, { merge: true })
  })
  return { ok: true }
})

/** Einmal täglich je Freund ein kleines Geschenk (neu erzeugt), höchstens GIFT_RECV_DAILY empfangene Geschenke je Tag. */
export const p7FriendGift = onCall(async (req) => {
  const uid = requireAuth(req)
  const other = docIdOf(req.data?.uid, 'Der Freund')
  if (other === uid) throw new HttpsError('invalid-argument', 'Das geht nur an andere.')
  const now = Date.now()
  let name = ''
  await db.runTransaction(async (tx) => {
    const [me, you, myP, yourP] = await Promise.all([tx.get(friendsRef(uid)), tx.get(friendsRef(other)), tx.get(playerRef(uid)), tx.get(playerRef(other))])
    const m = (me.data() ?? {}) as FriendsDoc, y = (you.data() ?? {}) as FriendsDoc
    if (!myP.exists) throw new HttpsError('not-found', 'Spielstand fehlt.')
    if (!yourP.exists) throw new HttpsError('not-found', 'Dieser Spieler existiert nicht mehr.')
    const mp = myP.data() as PDoc, yp = yourP.data() as PDoc
    if (!has(y.friends, uid)) throw new HttpsError('failed-precondition', 'Ihr seid keine Freunde mehr.')
    if (mp.dormant === 'archived') throw new HttpsError('failed-precondition', 'Dein Konto ruht gerade.')
    if (yp.dormant === 'archived') throw new HttpsError('failed-precondition', 'Dieses Konto ruht gerade.')
    const why = giftBlock({ senderAge: typeof mp.joinedAt === 'number' ? now - mp.joinedAt : undefined, friend: m.friends?.[other], recv: y.recv, now })
    if (why) throw new HttpsError('failed-precondition', why)
    name = yp.name ?? 'Freund'
    tx.set(friendsRef(uid), { friends: { [other]: { sent: usageDay(now) } } }, { merge: true })
    tx.set(friendsRef(other), { recv: recvAfter(y.recv, now, mp.name ?? 'Ein Freund') }, { merge: true })
    tx.set(playerRef(other), { res: { erz: FieldValue.increment(GIFT.erz), kristall: FieldValue.increment(GIFT.kristall), plasma: FieldValue.increment(GIFT.plasma) } }, { merge: true })
  })
  return { ok: true, name, gift: GIFT }
})
