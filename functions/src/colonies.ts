// Kolonien: wilde Kolosse zähmen und ausbauen.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { FieldValue } from 'firebase-admin/firestore'
import { RESOURCE_KEYS } from '../../src/shared/economy'
import {
  TAME_WINS, TAME_COST, COLONY_MAX_LEVEL, colonySlots, colonyUpgradeCost, wildTier, type Colony,
  COLONY_MODULES, colonyModuleBlock, colonyModuleCost, cleanColonyName, type ColonyModuleKey,
} from '../../src/shared/colonies'
import { VORRH_COLOSSI } from '../../src/shared/vorrh'
import { db, system, worldRef, playerRef, requireAuth, stateFields, loadPlayer } from './common'

const wildById = new Map([...system.colossi, ...VORRH_COLOSSI].map((c) => [c.id, c]))
const wildRef = (id: string) => worldRef.collection('wild').doc(id)

/** Wilden Koloss zähmen: nach mehreren Siegen und gegen Rohstoffe und Güter. */
export const tameColossus = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.wildId ?? '')
  const wild = wildById.get(id)
  if (!wild) throw new HttpsError('invalid-argument', 'Unbekannter Koloss.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const wSnap = await tx.get(wildRef(id))
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const tamedBy = wSnap.data()?.tamedBy as string | undefined
    if (tamedBy) throw new HttpsError('failed-precondition', tamedBy === uid ? 'Dieser Koloss gehört schon zu dir.' : 'Diesen Koloss hat schon ein anderer Kommandant gezähmt.')
    const wins = ((doc as typeof doc & { wildWins?: Record<string, number> }).wildWins ?? {})[id] ?? 0
    if (wins < TAME_WINS) throw new HttpsError('failed-precondition', `Erst nach ${TAME_WINS} Siegen über diesen Koloss (bisher ${wins}).`)
    const list = state.colonies ?? []
    const slots = colonySlots(state.buildings.nervenzentrum)
    if (list.length >= slots) throw new HttpsError('failed-precondition', slots ? `Dein Kolossherz trägt höchstens ${slots} Kolonie(n). Baue es weiter aus.` : 'Kolonien gibt es ab Kolossherz 8.')
    if (RESOURCE_KEYS.some((k) => state.res[k] < TAME_COST.res[k]) || state.goods.splitter < TAME_COST.splitter || state.goods.perlen < TAME_COST.perlen) {
      throw new HttpsError('failed-precondition', `Zum Zähmen brauchst du ${TAME_COST.res.erz} Erz, ${TAME_COST.res.kristall} Kristall, ${TAME_COST.res.plasma} Plasma, ${TAME_COST.splitter} Sternensplitter und ${TAME_COST.perlen} Leerenperlen.`)
    }
    for (const k of RESOURCE_KEYS) state.res[k] -= TAME_COST.res[k]
    state.goods.splitter -= TAME_COST.splitter
    state.goods.perlen -= TAME_COST.perlen
    const colony: Colony = { id, name: wild.name, level: 1, tier: wildTier(wild.size), tamedAt: now }
    state.colonies = [...list, colony]
    written = stateFields(state)
    tx.update(playerRef(uid), written)
    tx.set(wildRef(id), { tamedBy: uid, tamedName: doc.name, tamedAt: now }, { merge: true })
  })
  return { ok: true, state: written }
})

/**
 * Kolonie auflösen: Der Koloss wird wieder wild und zieht frei weiter, der Platz wird frei.
 * Keine Erstattung. Die Siege über ihn bleiben gezählt, er lässt sich also später erneut zähmen (wieder ab Stufe 1).
 */
export const releaseColony = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  if (!id || id.length > 64) throw new HttpsError('invalid-argument', 'Unbekannte Kolonie.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const wSnap = await tx.get(wildRef(id))
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const list = state.colonies ?? []
    if (!list.some((x) => x.id === id)) throw new HttpsError('not-found', 'Kolonie nicht gefunden.')
    state.colonies = list.filter((x) => x.id !== id)
    written = stateFields(state)
    tx.update(playerRef(uid), written)
    if (wSnap.data()?.tamedBy === uid) tx.set(wildRef(id), { tamedBy: FieldValue.delete(), tamedName: FieldValue.delete(), tamedAt: FieldValue.delete() }, { merge: true })
  })
  return { ok: true, state: written }
})

/** Kolonie eine Stufe ausbauen. */
export const upgradeColony = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const list = state.colonies ?? []
    const c = list.find((x) => x.id === id)
    if (!c) throw new HttpsError('not-found', 'Kolonie nicht gefunden.')
    if (c.level >= COLONY_MAX_LEVEL) throw new HttpsError('failed-precondition', 'Diese Kolonie ist voll ausgebaut.')
    if (c.level >= state.buildings.nervenzentrum + 2) throw new HttpsError('failed-precondition', 'Baue zuerst dein Kolossherz aus (Kolonien höchstens Herz + 2).')
    const cost = colonyUpgradeCost(c.level + 1)
    if (RESOURCE_KEYS.some((k) => state.res[k] < cost[k])) throw new HttpsError('failed-precondition', 'Nicht genug Rohstoffe.')
    for (const k of RESOURCE_KEYS) state.res[k] -= cost[k]
    state.colonies = list.map((x) => x.id === id ? { ...x, level: x.level + 1 } : x)
    written = stateFields(state)
    tx.update(playerRef(uid), written)
  })
  return { ok: true, state: written }
})
/** Kolonie-Gebäude eine Stufe ausbauen (sofort, Modulstufen gesamt ≤ Kolonie-Stufe). */
export const upgradeColonyModule = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  const mod = String(req.data?.module ?? '') as ColonyModuleKey
  if (!Object.prototype.hasOwnProperty.call(COLONY_MODULES, mod)) throw new HttpsError('invalid-argument', 'Unbekanntes Kolonie-Gebäude.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const list = state.colonies ?? []
    const c = list.find((x) => x.id === id)
    if (!c) throw new HttpsError('not-found', 'Kolonie nicht gefunden.')
    const block = colonyModuleBlock(c, mod)
    if (block) throw new HttpsError('failed-precondition', block + '.')
    const next = (c.modules?.[mod] ?? 0) + 1
    const cost = colonyModuleCost(next)
    if (RESOURCE_KEYS.some((k) => state.res[k] < cost[k])) throw new HttpsError('failed-precondition', 'Nicht genug Rohstoffe.')
    for (const k of RESOURCE_KEYS) state.res[k] -= cost[k]
    state.colonies = list.map((x) => x.id === id ? { ...x, modules: { ...(x.modules ?? {}), [mod]: next } } : x)
    written = stateFields(state)
    tx.update(playerRef(uid), written)
  })
  return { ok: true, state: written }
})
/** Kolonie umbenennen (2–24 Zeichen, keine Links). Der wilde Koloss und andere Spieler sehen den Namen nicht. */
export const renameColony = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  const name = cleanColonyName(req.data?.name)
  if (!name) throw new HttpsError('invalid-argument', 'Der Name braucht 2 bis 24 Zeichen und darf keine Links enthalten.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const list = state.colonies ?? []
    if (!list.some((x) => x.id === id)) throw new HttpsError('not-found', 'Kolonie nicht gefunden.')
    state.colonies = list.map((x) => x.id === id ? { ...x, name } : x)
    written = stateFields(state)
    tx.update(playerRef(uid), written)
  })
  return { ok: true, state: written }
})