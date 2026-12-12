// Minispiel „Splitterjagd“: Belohnung einlösen (begrenzt pro Tag und mit Mindestabstand).
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { baseProduction, RESOURCE_KEYS } from '../../src/shared/economy'
import { productionMult } from '../../src/shared/genome'
import { dayOf } from '../../src/shared/daily'
import {
  MINIGAME_COOLDOWN_MS, MINIGAME_MAX_SCORE, MINIGAME_SECONDS, minigameReward, playsLeft, type MinigameState,
} from '../../src/shared/minigame'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'

export const claimMinigame = onCall(async (req) => {
  const uid = requireAuth(req)
  const score = Number(req.data?.score)
  if (!Number.isFinite(score) || score < 0 || score > MINIGAME_MAX_SCORE * 3) throw new HttpsError('invalid-argument', 'Ungültige Punktzahl.')
  let out: ReturnType<typeof minigameReward> | null = null
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const today = dayOf(now)
    const m = (doc as typeof doc & { minigame?: MinigameState }).minigame
    if (playsLeft(m, today) <= 0) throw new HttpsError('failed-precondition', 'Für heute sind alle Runden gespielt. Morgen geht es weiter!')
    if (m && now - m.lastAt < MINIGAME_SECONDS * 1000 + MINIGAME_COOLDOWN_MS - 20_000) throw new HttpsError('failed-precondition', 'Kurz durchatmen – die nächste Runde geht gleich.')
    const prod = baseProduction(state.buildings)
    const g = productionMult(state.genes)
    for (const k of RESOURCE_KEYS) prod[k] *= g
    out = minigameReward(score, prod)
    for (const k of RESOURCE_KEYS) state.res[k] += out.res[k]
    state.chronit += out.chronit
    written = stateFields(state)
    tx.update(playerRef(uid), {
      ...written,
      minigame: { day: today, plays: (m?.day === today ? m.plays : 0) + 1, lastAt: now },
    })
  })
  return { ok: true, reward: out, state: written }
})
