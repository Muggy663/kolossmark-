// Minispiel „Splitterjagd“: Belohnung einlösen (begrenzt pro Tag und mit Mindestabstand).
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { baseProduction, RESOURCE_KEYS } from '../../src/shared/economy'
import { productionMult } from '../../src/shared/genome'
import { dayOf } from '../../src/shared/daily'
import {
  MINIGAME_COOLDOWN_MS, MINIGAME_MAX_SCORE, minigameReward, playsLeft, type MinigameState,
} from '../../src/shared/minigame'
import { rollFragment, firstFragmentSure, FRAGMENT_CHANCE } from '../../src/shared/relics'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'
import { gearDropWrite } from './heroes'

export const claimMinigame = onCall(async (req) => {
  const uid = requireAuth(req)
  const score = Number(req.data?.score)
  if (!Number.isFinite(score) || score < 0 || score > MINIGAME_MAX_SCORE * 4) throw new HttpsError('invalid-argument', 'Ungültige Punktzahl.')
  let out: ReturnType<typeof minigameReward> | null = null
  let frag: string | null = null
  let firstSure = false
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const today = dayOf(now)
    const topRef = db.doc(`minigameTop/${today}`)
    const topSnap = await tx.get(topRef)
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const m = (doc as typeof doc & { minigame?: MinigameState }).minigame
    if (playsLeft(m, today) <= 0) throw new HttpsError('failed-precondition', 'Für heute sind alle Runden gespielt. Morgen geht es weiter!')
    if (m && now - m.lastAt < 20_000 + MINIGAME_COOLDOWN_MS - 30_000) throw new HttpsError('failed-precondition', 'Kurz durchatmen – die nächste Runde geht gleich.')
    const prod = baseProduction(state.buildings)
    const g = productionMult(state.genes)
    for (const k of RESOURCE_KEYS) prod[k] *= g
    out = minigameReward(score, prod)
    for (const k of RESOURCE_KEYS) state.res[k] += out.res[k]
    state.chronit += out.chronit
    // Ab 20 Punkten kann ein Relikt-Fragment fallen. Das allererste ist sicher (damit man das System früh kennenlernt).
    const fragSeen = (doc as typeof doc & { fragFirst?: boolean }).fragFirst
    if (score >= 20) {
      const sure = firstFragmentSure(state.fragments, state.relics, fragSeen)
      frag = rollFragment(`${uid}:${now}`, sure ? 1 : FRAGMENT_CHANCE.minigame)
      if (sure) firstSure = true
      if (frag) state.fragments = { ...(state.fragments ?? {}), [frag]: ((state.fragments ?? {})[frag] ?? 0) + 1 }
    }
    written = stateFields(state)
    if (score >= 20) gearDropWrite(tx, uid, doc, 'minigame', { now })
    tx.update(playerRef(uid), {
      ...written,
      ...(firstSure ? { fragFirst: true } : {}),
      minigame: { day: today, plays: (m?.day === today ? m.plays : 0) + 1, lastAt: now },
    })
    // Tagesbestenliste (beste Runde je Kommandant, Top 10)
    // Die Bestenliste zählt die echte Punktzahl (die Belohnung ist bei MINIGAME_MAX_SCORE gedeckelt)
    const s = Math.floor(score)
    const list = ((topSnap.data()?.list ?? []) as { uid: string; name: string; score: number }[]).filter((e) => e.uid !== uid || e.score > s)
    if (!list.some((e) => e.uid === uid)) list.push({ uid, name: doc.name, score: s })
    list.sort((a, b) => b.score - a.score)
    tx.set(topRef, { day: today, list: list.slice(0, 10) })
  })
  return { ok: true, reward: out, fragment: frag, state: written }
})
