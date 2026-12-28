// v0.105 p3: „Neulingsbucht“, serverseitig verwaltete Einsteiger-Herden (bis zu 20 Mitglieder je Bucht, 3 Tage).
// Die Buchten sind normale Herden-Dokumente mit `newbie: true` und dem Platzhalter-Anführer `p3-bay` (kein Spieler). Dadurch gibt es
// keinen Anführer, der Mitglieder werfen oder die Herde umbauen könnte. Chat, Herdenhilfe und Alarm laufen wie bei jeder Herde.
// Ausnahmen (Rangliste, Wochenziel, Spenden) stehen in admin.ts und herds.ts. Das Verlassen läuft ohne Zeitplan: beim nächsten Login ruft der Client `check` auf.
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { db, herdRef, playerRef, colossusRef, requireAuth, checkSession, type PlayerDoc } from './common'
import { getHerd, removeMember } from './herds'
import { HERD_MAX_MEMBERS, type Herd } from '../../src/shared/herds'
import { BAY_COUNT, BAY_DAYS, BAY_LEADER, bayEligible, bayExpired, bayId, isBayId, pickBay } from '../../src/shared/p3onboard'

type BayDoc = PlayerDoc & { joinedAt?: number; newbieBay?: { herdId: string; since: number; until: number } }

export const p3NewbieBay = onCall(async (req) => {
  const uid = requireAuth(req)
  const check = req.data?.action === 'check'
  let result: { joined?: boolean; left?: boolean; herdId?: string; until?: number } = {}
  await db.runTransaction(async (tx) => {
    result = {}
    const now = Date.now()
    const me = (await tx.get(playerRef(uid))).data() as BayDoc | undefined
    if (!me) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
    checkSession(me, req)
    if (check) {
      // Aufenthalt vorbei: still austragen (die Herde löst sich auf, wenn sie leer wird)
      if (!isBayId(me.herdId) || !bayExpired(me.newbieBay?.until, now)) return
      const h = await getHerd(tx, me.herdId as string).catch(() => null)
      if (h) removeMember(tx, h, uid)
      else { tx.update(playerRef(uid), { herdId: null }); tx.update(colossusRef(uid), { herdId: null, herdTag: null }) }
      result = { left: true }
      return
    }
    const why = bayEligible({ herz: me.buildings?.nervenzentrum ?? 1, joinedAt: me.joinedAt, herdId: me.herdId, used: !!me.newbieBay }, now)
    if (why) throw new HttpsError('failed-precondition', why)
    const snaps = await tx.getAll(...Array.from({ length: BAY_COUNT }, (_, i) => herdRef(bayId(i + 1))))
    const counts = snaps.map((s) => (s.exists ? ((s.data() as Herd).members?.length ?? 0) : null))
    const n = pickBay(counts, HERD_MAX_MEMBERS)
    if (n < 0) throw new HttpsError('resource-exhausted', 'Alle Neulingsbuchten sind gerade voll. Such dir eine offene Herde in der Liste.')
    const id = bayId(n)
    const until = now + BAY_DAYS * 86_400_000
    if (counts[n - 1] === null) {
      const herd: Omit<Herd, 'id'> = {
        name: `Neulingsbucht ${n}`, tag: 'NEU', description: 'Ruhige Bucht für die ersten Tage. Frag, hilf, lerne. Danach suchst du dir eine echte Herde.',
        open: true, leader: BAY_LEADER, officers: [], members: [uid], memberNames: { [uid]: me.name }, memberCount: 1, createdAt: now, newbie: true,
      }
      tx.set(herdRef(id), herd)
    } else {
      tx.update(herdRef(id), { members: FieldValue.arrayUnion(uid), [`memberNames.${uid}`]: me.name, memberCount: (counts[n - 1] as number) + 1 })
    }
    tx.update(playerRef(uid), { herdId: id, newbieBay: { herdId: id, since: now, until } })
    tx.update(colossusRef(uid), { herdId: id, herdTag: 'NEU' })
    result = { joined: true, herdId: id, until }
  })
  return { ok: true, ...result }
})
