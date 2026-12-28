// Herdenduell (v0.105, Paket p7). Kampf-Ereignisse schreibt index.ts über p7DuelEvents (nur Schreiben, 1 kleines Dokument je Angriff
// eines Herdenmitglieds auf ein anderes Mitglied einer Herde bzw. je Urkoloss-Angriff). Ausgewertet wird erst beim Abholen des Ergebnisses.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { FieldValue, getFirestore, type Transaction } from 'firebase-admin/firestore'
import { requireAuth, docIdOf, herdRef, playerRef } from './common'
import { playerScore } from '../../src/shared/ranking'
import type { PlayerState } from '../../src/shared/economy'
import { pushLog } from './herds'
import type { Herd } from '../../src/shared/herds'
import {
  DUEL_RESPOND_MS, DUEL_WINDOW_MS, DUEL_COOLDOWN_MS, DUEL_DECLINE_COOLDOWN_MS, DUEL_CHRONIT,
  duelPhase, duelOpen, duelOptions, duelEarliest, pickStart, duelBlock, herdPower, herdsSimilar, scoreDuel, duelWinner, duelChronit, duelTitle,
  type DuelDoc, type DuelEvent, type DuelPhase, type DuelResult,
} from '../../src/shared/p7war'

const db = getFirestore()
const duels = db.collection('p7duels')
const events = db.collection('p7ev')

type DHerd = Herd & { p7duel?: string | null; p7cool?: number; p7wins?: number; p7badge?: string | null; p7last?: { vs: string; r: string; at: number } | null }

// ───────── Ereignisse aus Kämpfen (von index.ts aufgerufen, nur Schreibzugriffe) ─────────
export interface BattleNote {
  fleetId: string; at: number; targetKind: string; npc: boolean
  owner: string; ownerHerd: string | null; defUid: string | null; won: boolean
  /** Urkoloss-Schaden insgesamt und die Anteile der Beteiligten (Anführer zuerst, dann angeschlossene). */
  bossDealt: number
  parts: { uid: string; herd: string | null; share: number }[]
}
export function p7DuelEvents(tx: Transaction, n: BattleNote): void {
  try {
    if (n.targetKind === 'player' && !n.npc && n.ownerHerd && n.defUid && n.defUid !== n.owner) {
      const e: DuelEvent = { at: n.at, k: 'atk', a: n.owner, ah: n.ownerHerd, d: n.defUid, won: n.won }
      tx.set(events.doc(n.fleetId), e)
    } else if (n.targetKind === 'boss' && n.bossDealt > 0) {
      for (const p of n.parts) {
        if (!p.herd || !(p.share > 0)) continue
        const e: DuelEvent = { at: n.at, k: 'boss', a: p.uid, ah: p.herd, dmg: Math.round(n.bossDealt * p.share) }
        tx.set(events.doc(`${n.fleetId}_${p.uid}`), e)
      }
    }
  } catch { /* Punkte sind nur Zugabe: ein Fehler hier darf den Kampf nie verhindern */ }
}

// ───────── Hilfen ─────────
const err = (m: string, code: 'failed-precondition' | 'permission-denied' | 'not-found' | 'invalid-argument' = 'failed-precondition') => new HttpsError(code, m)

async function myHerdOf(tx: Transaction, uid: string): Promise<DHerd> {
  const p = (await tx.get(playerRef(uid))).data() as { herdId?: string | null } | undefined
  if (!p?.herdId) throw err('Du bist in keiner Herde.')
  const h = await tx.get(herdRef(p.herdId))
  if (!h.exists) throw err('Deine Herde gibt es nicht mehr.', 'not-found')
  return { ...(h.data() as Herd), id: h.id } as DHerd
}
async function duelOf(tx: Transaction, id: string): Promise<DuelDoc | null> {
  const s = await tx.get(duels.doc(id))
  return s.exists ? ({ ...(s.data() as Omit<DuelDoc, 'id'>), id: s.id }) : null
}
const phaseOf = (d: DuelDoc | null, now: number): DuelPhase | null => (d ? duelPhase(d, now) : null)
const infoOf = (h: DHerd, open: DuelPhase | null) => ({ memberCount: h.members?.length ?? 0, createdAt: h.createdAt ?? 0, newbie: h.newbie, p7cool: h.p7cool, open })
const safeScore = (d: unknown) => { try { return playerScore(d as PlayerState).total } catch { return 0 } }
async function powerOf(tx: Transaction, h: DHerd): Promise<number> {
  const ids = (h.members ?? []).slice(0, 20)
  if (!ids.length) return 0
  const snaps = await tx.getAll(...ids.map((i) => playerRef(i)))
  return herdPower(snaps.map((s) => safeScore(s.data())))
}
const clearPointer = (tx: Transaction, h: string, id: string, extra: Record<string, unknown> = {}) => tx.update(herdRef(h), { p7duel: null, ...extra })

// ───────── Herausfordern ─────────
export const p7DuelChallenge = onCall(async (req) => {
  const uid = requireAuth(req)
  const q = String(req.data?.target ?? '').trim()
  if (!q || q.length > 60) throw err('Welche Herde?', 'invalid-argument')
  let newId = ''
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const mine = await myHerdOf(tx, uid)
    if (mine.leader !== uid) throw err('Nur die Anführerin oder der Anführer kann eine Herde herausfordern.', 'permission-denied')
    // Ziel: Herden-ID, Kürzel (z. B. „ABC“) oder Name
    let targetId = ''
    const asTag = q.toUpperCase(), asName = q.toLowerCase()
    if (/^[A-Z0-9]{2,5}$/.test(asTag)) targetId = ((await tx.get(db.doc(`herdTags/${asTag}`))).data()?.herdId as string | undefined) ?? ''
    if (!targetId && /^[a-z0-9äöüß _-]{3,24}$/.test(asName)) targetId = ((await tx.get(db.doc(`herdNames/${asName}`))).data()?.herdId as string | undefined) ?? ''
    if (!targetId && /^[A-Za-z0-9]{10,40}$/.test(q)) targetId = q
    if (!targetId) throw err('Diese Herde gibt es nicht. Gib ihren Namen oder ihr Kürzel ein.', 'not-found')
    if (targetId === mine.id) throw err('Die eigene Herde kannst du nicht herausfordern.', 'invalid-argument')
    const ts = await tx.get(herdRef(targetId))
    if (!ts.exists) throw err('Diese Herde gibt es nicht.', 'not-found')
    const target = { ...(ts.data() as Herd), id: ts.id } as DHerd
    const [md, td] = await Promise.all([mine.p7duel ? duelOf(tx, mine.p7duel) : null, target.p7duel ? duelOf(tx, target.p7duel) : null])
    const mb = duelBlock(infoOf(mine, phaseOf(md, now)), now, true)
    if (mb) throw err(mb)
    const tb = duelBlock(infoOf(target, phaseOf(td, now)), now, false)
    if (tb) throw err(tb)
    const [pm, pt] = await Promise.all([powerOf(tx, mine), powerOf(tx, target)])
    if (!herdsSimilar({ members: mine.members.length, power: pm }, { members: target.members.length, power: pt })) throw err('Die Herden sind zu unterschiedlich stark. Ein Duell soll fair sein.')
    const ref = duels.doc()
    newId = ref.id
    const d: Omit<DuelDoc, 'id'> = {
      a: mine.id, b: target.id, aName: mine.name, bName: target.name, aTag: mine.tag, bTag: target.tag, aLeader: mine.leader, bLeader: target.leader,
      status: 'proposed', createdAt: now, respondBy: now + DUEL_RESPOND_MS, options: duelOptions(duelEarliest(now)),
    }
    tx.set(ref, d)
    tx.update(herdRef(mine.id), { p7duel: ref.id, log: pushLog(mine, `Herdenduell: ${mine.name} fordert ${target.name} heraus.`, now) })
    tx.update(herdRef(target.id), { p7duel: ref.id, log: pushLog(target, `Herdenduell: ${mine.name} fordert euch heraus. Die Anführung wählt ein Zeitfenster.`, now) })
  })
  return { ok: true, id: newId }
})

// ───────── Antworten / Zurückziehen ─────────
export const p7DuelRespond = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.id, 'Das Duell')
  const decline = req.data?.pick === 'decline'
  let start = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const d = await duelOf(tx, id)
    if (!d) throw err('Dieses Duell gibt es nicht.', 'not-found')
    if (d.bLeader !== uid) throw err('Nur die Anführung der herausgeforderten Herde kann antworten.', 'permission-denied')
    const ph = duelPhase(d, now)
    if (ph === 'expired') throw err('Die Antwortfrist ist abgelaufen.')
    if (ph !== 'proposed') throw err('Dieses Duell ist nicht mehr offen.')
    const hb = await tx.get(herdRef(d.b))
    const ha = await tx.get(herdRef(d.a))
    if (!hb.exists || (hb.data() as DHerd).leader !== uid) throw err('Du führst diese Herde nicht mehr.', 'permission-denied')
    if (decline) {
      tx.update(duels.doc(id), { status: 'declined' })
      if (hb.exists) clearPointer(tx, d.b, id)
      if (ha.exists) clearPointer(tx, d.a, id, { p7cool: now + DUEL_DECLINE_COOLDOWN_MS })
      return
    }
    const s = pickStart(d, req.data?.pick, now)
    if (s == null) throw err('Dieses Zeitfenster geht nicht (mehr).', 'invalid-argument')
    start = s
    tx.update(duels.doc(id), { status: 'scheduled', start: s, end: s + DUEL_WINDOW_MS })
  })
  return { ok: true, start }
})

export const p7DuelCancel = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.id, 'Das Duell')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const d = await duelOf(tx, id)
    if (!d) throw err('Dieses Duell gibt es nicht.', 'not-found')
    if (d.aLeader !== uid) throw err('Nur die Anführung des Herausforderers kann zurückziehen.', 'permission-denied')
    if (duelPhase(d, now) !== 'proposed') throw err('Dieses Duell ist nicht mehr offen.')
    const [ha, hb] = await Promise.all([tx.get(herdRef(d.a)), tx.get(herdRef(d.b))])
    tx.update(duels.doc(id), { status: 'cancelled' })
    if (ha.exists) clearPointer(tx, d.a, id)
    if (hb.exists) clearPointer(tx, d.b, id)
  })
  return { ok: true }
})

// ───────── Stand ─────────
async function liveScore(d: DuelDoc, a: DHerd | null, b: DHerd | null) {
  const [ea, eb] = await Promise.all([
    events.where('ah', '==', d.a).where('at', '>=', d.start!).where('at', '<', d.end!).limit(300).get(),
    events.where('ah', '==', d.b).where('at', '>=', d.start!).where('at', '<', d.end!).limit(300).get(),
  ])
  const list = [...ea.docs, ...eb.docs].map((x) => x.data() as DuelEvent)
  return scoreDuel(list, d.start!, d.end!, { id: d.a, members: a?.members ?? [] }, { id: d.b, members: b?.members ?? [] })
}

export const p7DuelStatus = onCall(async (req) => {
  const uid = requireAuth(req)
  const now = Date.now()
  const p = (await playerRef(uid).get()).data() as { herdId?: string | null } | undefined
  if (!p?.herdId) return { ok: true, inHerd: false }
  const hs = await herdRef(p.herdId).get()
  if (!hs.exists) return { ok: true, inHerd: false }
  const h = { ...(hs.data() as Herd), id: hs.id } as DHerd
  const base = {
    ok: true, inHerd: true, isLeader: h.leader === uid, herdId: h.id, cool: h.p7cool && h.p7cool > now ? h.p7cool : 0,
    wins: h.p7wins ?? 0, title: duelTitle(h.p7wins ?? 0)?.name ?? null, last: h.p7last ?? null,
    eligible: duelBlock(infoOf(h, null), now, true), chronit: DUEL_CHRONIT,
  }
  if (!h.p7duel) return { ...base, duel: null }
  const ds = await duels.doc(h.p7duel).get()
  if (!ds.exists) return { ...base, duel: null }
  const d = { ...(ds.data() as Omit<DuelDoc, 'id'>), id: ds.id } as DuelDoc
  const phase = duelPhase(d, now)
  if (!duelOpen(phase)) return { ...base, duel: null }   // verfallen, abgelehnt, zurückgezogen: die Herde ist wieder frei
  const side: 'a' | 'b' = d.a === h.id ? 'a' : 'b'
  let score: { a: number; b: number; mine: number } | null = null
  if ((phase === 'running' || phase === 'ended') && d.start && d.end) {
    const [oa, ob] = await Promise.all([d.a === h.id ? h : herdRef(d.a).get().then((s) => (s.exists ? ({ ...(s.data() as Herd) } as DHerd) : null)), d.b === h.id ? h : herdRef(d.b).get().then((s) => (s.exists ? ({ ...(s.data() as Herd) } as DHerd) : null))])
    const sc = await liveScore(d, oa, ob)
    score = { a: sc.a, b: sc.b, mine: sc.by[uid] ?? 0 }
  }
  return {
    ...base,
    duel: { id: d.id, phase, side, aName: d.aName, bName: d.bName, aTag: d.aTag, bTag: d.bTag, options: d.options, respondBy: d.respondBy, start: d.start ?? null, end: d.end ?? null, result: d.result ?? null, score },
  }
})

// ───────── Ergebnis abholen ─────────
export const p7DuelClaim = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.id, 'Das Duell')
  let out: { winner: DuelResult['winner']; a: number; b: number; mine: number; chronit: number; side: 'a' | 'b' } | null = null
  await db.runTransaction(async (tx) => {
    out = null
    const now = Date.now()
    const d = await duelOf(tx, id)
    if (!d) throw err('Dieses Duell gibt es nicht.', 'not-found')
    const [ha, hb] = await Promise.all([tx.get(herdRef(d.a)), tx.get(herdRef(d.b))])
    const A = ha.exists ? ({ ...(ha.data() as Herd), id: ha.id } as DHerd) : null
    const B = hb.exists ? ({ ...(hb.data() as Herd), id: hb.id } as DHerd) : null
    const side: 'a' | 'b' | null = A?.members.includes(uid) ? 'a' : B?.members.includes(uid) ? 'b' : null
    if (!side) throw err('Das ist nicht das Duell deiner Herde.', 'permission-denied')
    if (d.status === 'done' && d.result) {
      out = { winner: d.result.winner, a: d.result.a, b: d.result.b, mine: d.result.by[uid] ?? 0, chronit: 0, side }
      return
    }
    if (duelPhase(d, now) !== 'ended') throw err('Das Duell ist noch nicht vorbei.')
    const [qa, qb] = await Promise.all([
      tx.get(events.where('ah', '==', d.a).where('at', '>=', d.start!).where('at', '<', d.end!).limit(500)),
      tx.get(events.where('ah', '==', d.b).where('at', '>=', d.start!).where('at', '<', d.end!).limit(500)),
    ])
    const sc = scoreDuel([...qa.docs, ...qb.docs].map((x) => x.data() as DuelEvent), d.start!, d.end!, { id: d.a, members: A?.members ?? [] }, { id: d.b, members: B?.members ?? [] })
    const winner = duelWinner(sc.a, sc.b)
    const result: DuelResult = { a: sc.a, b: sc.b, winner, settledAt: now, by: sc.by }
    tx.update(duels.doc(id), { status: 'done', result })
    // Chronit je Mitglied mit mindestens einem Punkt (kein Raub, nur diese Belohnung)
    let mine = 0
    for (const [m, pts] of Object.entries(sc.by)) {
      const s: 'a' | 'b' = A?.members.includes(m) ? 'a' : 'b'
      const c = duelChronit(winner, s, pts)
      if (c > 0) tx.set(playerRef(m), { chronit: FieldValue.increment(c) }, { merge: true })
      if (m === uid) mine = c
    }
    const cool = Math.max(now, d.end!) + DUEL_COOLDOWN_MS
    const fin = (H: DHerd | null, s: 'a' | 'b', other: string) => {
      if (!H) return
      const won = winner === s
      const wins = (H.p7wins ?? 0) + (won ? 1 : 0)
      const t = duelTitle(wins)
      const word = winner === 'void' ? 'ohne Ergebnis' : winner === 'draw' ? 'Unentschieden' : won ? 'Sieg' : 'Niederlage'
      tx.update(herdRef(H.id), {
        p7duel: null, p7cool: cool, p7wins: wins, p7badge: t?.key ?? H.p7badge ?? null,
        p7last: { vs: other, r: word, at: now },
        log: pushLog(H, `Herdenduell gegen ${other}: ${word} (${s === 'a' ? sc.a : sc.b} : ${s === 'a' ? sc.b : sc.a}).`, now),
      })
    }
    fin(A, 'a', d.bName); fin(B, 'b', d.aName)
    out = { winner, a: sc.a, b: sc.b, mine: sc.by[uid] ?? 0, chronit: mine, side }
  })
  // Alte Ereignisse wegräumen (höchstens 100 je Abholung, ältere als 10 Tage)
  try {
    const old = await events.where('at', '<', Date.now() - 10 * 86_400_000).limit(100).get()
    if (!old.empty) { const b = db.batch(); old.docs.forEach((x) => b.delete(x.ref)); await b.commit() }
  } catch { /* nächste Abholung räumt weiter */ }
  return { ok: true, ...(out as unknown as Record<string, unknown>) }
})
