// Ruhmeshalle: Erstleistungen bleiben für immer stehen. Wiedergeburt: freiwillig neu schlüpfen.
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { newPlayerState } from '../../src/shared/economy'
import { REBIRTH_HERZ, REBIRTH_CHRONIT } from '../../src/shared/evolution'
import { outpostRef } from './outposts'
import { outpostId } from '../../src/shared/outposts'
import { db, worldRef, playerRef, colossusRef, requireAuth, stateFields, loadPlayer } from './common'

const fameRef = worldRef.collection('meta').doc('fame')
/** Erstleistung eintragen – nur, wenn es sie noch nicht gibt. */
export async function fameFirst(key: string, text: string) {
  try {
    await db.runTransaction(async (tx) => {
      const s = await tx.get(fameRef)
      if ((s.data()?.firsts ?? {})[key]) return
      tx.set(fameRef, { firsts: { [key]: { text, at: Date.now() } } }, { merge: true })
      tx.set(worldRef.collection('ticker').doc(), { text: `🏛 Ruhmeshalle: ${text}`, at: Date.now() })
    })
  } catch { /* Ruhmeshalle ist nicht spielentscheidend */ }
}

/** Wiedergeburt: Kolossherz ab 15 – alles beginnt neu, mit dauerhaftem Bonus. */
export const rebirth = onCall(async (req) => {
  const uid = requireAuth(req)
  if (req.data?.confirm !== 'NEU SCHLÜPFEN') throw new HttpsError('invalid-argument', 'Bitte bestätige die Wiedergeburt.')
  let n = 0, name = ''
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    // In der Transaktion prüfen, damit kein paralleler Flottenstart durch die Wiedergeburt rutscht
    if (!(await tx.get(db.collection('fleets').where('owner', '==', uid).limit(1))).empty) throw new HttpsError('failed-precondition', 'Hole zuerst alle Flotten heim.')
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (state.buildings.nervenzentrum < REBIRTH_HERZ) throw new HttpsError('failed-precondition', `Wiedergeburt erst ab Kolossherz ${REBIRTH_HERZ}.`)
    n = (state.rebirths ?? 0) + 1; name = doc.name
    const fresh = newPlayerState(now)
    // Bleibt: Chronit (+Bonus), Sondergüter, Relikte, Ruf, Kolonien (auf Stufe 1), Wiedergeburten
    fresh.chronit = state.chronit + REBIRTH_CHRONIT
    fresh.goods = { ...state.goods }
    fresh.relics = [...(state.relics ?? [])]
    fresh.fragments = { ...(state.fragments ?? {}) }
    fresh.rep = { ...(state.rep ?? {}) }
    fresh.colonies = (state.colonies ?? []).map((c) => ({ ...c, level: 1, modules: {} }))
    fresh.rebirths = n
    fresh.boostUntil = 0
    // Die Außenposten gehen mit dem alten Leben verloren: auch die öffentlichen Einträge entfernen (sonst blieben Geister-Posten auf der Karte)
    for (const o of state.outposts ?? []) tx.delete(outpostRef(outpostId(uid, o.belt)))
    tx.update(playerRef(uid), { ...stateFields(fresh), 'stats.rebirths': FieldValue.increment(1) })
    tx.update(colossusRef(uid), { form: 'jung', formStage: 0, rebirths: n })
  })
  await fameFirst(`rebirth-${n}`, `🔥 Erste ${n}. Wiedergeburt: ${name}`)
  return { ok: true, rebirths: n }
})
