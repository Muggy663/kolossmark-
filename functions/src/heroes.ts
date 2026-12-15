// Kommandanten anwerben: Plätze hängen am Kolossherz, der erste ist kostenlos.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS } from '../../src/shared/economy'
import { HEROES, HERO_KEYS, HERO_UNLOCK_HERZ, isHeroKey, heroSlots, recruitCost, canPay, type Heroes } from '../../src/shared/heroes'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'

export const recruitHero = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = req.data?.hero
  if (!isHeroKey(key)) throw new HttpsError('invalid-argument', 'Unbekannter Kommandant.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { doc, state } = await loadPlayer(tx, uid, Date.now(), req)
    const heroes = ((doc as typeof doc & { heroes?: Heroes }).heroes ?? {}) as Heroes
    if (heroes[key]) throw new HttpsError('failed-precondition', `${HEROES[key].name} fliegt schon für dich.`)
    const owned = HERO_KEYS.filter((k) => heroes[k]).length
    const slots = heroSlots(state.buildings.nervenzentrum)
    if (!slots) throw new HttpsError('failed-precondition', `Kommandanten gibt es ab Kolossherz ${HERO_UNLOCK_HERZ}.`)
    if (owned >= slots) throw new HttpsError('failed-precondition', 'Dein Kolossherz trägt gerade keine weiteren Kommandanten. Baue es weiter aus.')
    const c = recruitCost(owned)
    if (!canPay(state.res, state.goods.splitter, c)) throw new HttpsError('failed-precondition', 'Dafür fehlen Rohstoffe oder Sternensplitter.')
    if (c) { for (const k of RESOURCE_KEYS) state.res[k] -= c.res[k]; state.goods.splitter -= c.splitter }
    written = stateFields(state)
    tx.update(playerRef(uid), { ...written, [`heroes.${key}`]: { xp: 0 } })
  })
  return { ok: true, state: written }
})
