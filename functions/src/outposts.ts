// Außenposten in den Gürteln: bauen und ausbauen (sofort, gegen Rohstoffe).
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS } from '../../src/shared/economy'
import { outpostBuildBlock, beltReachBlock, outpostCap, outpostCost, outpostId, outpostPos, type Outpost, type OutpostPublic } from '../../src/shared/outposts'
import { db, system, worldRef, playerRef, requireAuth, stateFields, loadPlayer, docIdOf } from './common'

export const outpostRef = (id: string) => worldRef.collection('outposts').doc(id)
/** Öffentlicher Eintrag eines Außenpostens (ohne Vorrat und Besatzung). */
export function publicOutpost(uid: string, ownerName: string, o: Outpost): OutpostPublic | null {
  const pos = outpostPos(uid, o.belt, system.belts)
  return pos ? { id: outpostId(uid, o.belt), owner: uid, ownerName, belt: o.belt, level: o.level, pos, builtAt: o.builtAt } : null
}
export function writePublicOutposts(tx: FirebaseFirestore.Transaction, uid: string, ownerName: string, list: Outpost[]) {
  for (const o of list) { const p = publicOutpost(uid, ownerName, o); if (p) tx.set(outpostRef(p.id), p) }
}
/** Für Außenposten aus früheren Versionen: fehlende öffentliche Einträge nachtragen (beim Anmelden). */
export async function syncPublicOutposts(uid: string) {
  const snap = await playerRef(uid).get()
  const d = snap.data() as { name?: string; outposts?: Outpost[] } | undefined
  if (!d?.outposts?.length) return
  const have = await Promise.all(d.outposts.map((o) => outpostRef(outpostId(uid, o.belt)).get()))
  const batch = db.batch()
  d.outposts.forEach((o, i) => {
    const p = publicOutpost(uid, d.name ?? '', o)
    if (p && (!have[i].exists || have[i].data()?.level !== o.level || have[i].data()?.ownerName !== d.name)) batch.set(outpostRef(p.id), p)
  })
  await batch.commit()
}

export const buildOutpost = onCall(async (req) => {
  const uid = requireAuth(req)
  const belt = docIdOf(req.data?.belt, 'Der Gürtel')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state, colossus } = await loadPlayer(tx, uid, now, req)
    const beltDef = system.belts.find((b) => b.id === belt)
    const block = outpostBuildBlock(state.outposts, belt, state.buildings.nervenzentrum, system.belts) ?? (beltDef ? beltReachBlock(colossus, beltDef) : null)
    if (block) throw new HttpsError('failed-precondition', block + '.')
    const cost = outpostCost(1)
    if (RESOURCE_KEYS.some((k) => state.res[k] < cost[k])) throw new HttpsError('failed-precondition', 'Nicht genug Rohstoffe.')
    for (const k of RESOURCE_KEYS) state.res[k] -= cost[k]
    state.outposts = [...(state.outposts ?? []), { belt, level: 1, builtAt: now }]
    written = stateFields(state)
    tx.update(playerRef(uid), written)
    writePublicOutposts(tx, uid, doc.name, state.outposts.filter((o) => o.belt === belt))
  })
  return { ok: true, state: written }
})

export const upgradeOutpost = onCall(async (req) => {
  const uid = requireAuth(req)
  const belt = docIdOf(req.data?.belt, 'Der Gürtel')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { doc, state } = await loadPlayer(tx, uid, Date.now(), req)
    const list = state.outposts ?? []
    const o = list.find((x) => x.belt === belt)
    if (!o) throw new HttpsError('not-found', 'Außenposten nicht gefunden.')
    const capL = outpostCap(state.buildings.nervenzentrum)
    if (o.level >= capL) throw new HttpsError('failed-precondition', capL >= 10 ? 'Dieser Außenposten ist voll ausgebaut.' : `Baue zuerst dein Kolossherz aus (Außenposten höchstens Stufe ${capL}).`)
    const cost = outpostCost(o.level + 1)
    if (RESOURCE_KEYS.some((k) => state.res[k] < cost[k])) throw new HttpsError('failed-precondition', 'Nicht genug Rohstoffe.')
    for (const k of RESOURCE_KEYS) state.res[k] -= cost[k]
    state.outposts = list.map((x) => x.belt === belt ? { ...x, level: x.level + 1 } : x)
    written = stateFields(state)
    tx.update(playerRef(uid), written)
    writePublicOutposts(tx, uid, doc.name, state.outposts.filter((o) => o.belt === belt))
  })
  return { ok: true, state: written }
})
