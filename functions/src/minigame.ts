// Minispiel „Splitterjagd“: Belohnung einlösen (begrenzt pro Tag und mit Mindestabstand).
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { baseProduction, RESOURCE_KEYS } from '../../src/shared/economy'
import { productionMult } from '../../src/shared/genome'
import { dayOf } from '../../src/shared/daily'
import { isP10, p10Check, roundSeed, type P10Key } from '../../src/shared/p10games'
import {
  MINIGAME_MIN_GAP_MS, MINIGAME_MAX_SCORE, minigameReward, playsLeft, boardScore, gameOfDay, type MinigameState,
} from '../../src/shared/minigame'
import { cleanScore } from '../../src/shared/harden103'
import { rollFragment, firstFragmentSure, FRAGMENT_CHANCE } from '../../src/shared/relics'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'
import { gearDropWrite, gearOutOf, type GearOut } from './heroes'

/** Von der Runde gemerkt (Paket p10): welches Spiel, Seed vom Server, Startzeit. Wird beim Einlösen verbraucht. */
interface P10Session { game: P10Key; seed: number; at: number }

/** Startet eine Runde der neuen Minispiele (Walgesang, Sternbild-Rätsel, Nebelfahrt, Bergung): Der Server vergibt den Seed und merkt sich den Start. */
export const p10StartRound = onCall(async (req) => {
  const uid = requireAuth(req)
  const game = req.data?.game
  if (!isP10(game)) throw new HttpsError('invalid-argument', 'Unbekanntes Minispiel.')
  let seed = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const today = dayOf(now)
    const { doc } = await loadPlayer(tx, uid, now, req)
    if (gameOfDay(today).key !== game) throw new HttpsError('failed-precondition', 'Dieses Minispiel ist heute nicht dran.')
    const m = (doc as typeof doc & { minigame?: MinigameState }).minigame
    if (playsLeft(m, today) <= 0) throw new HttpsError('failed-precondition', 'Für heute sind alle Runden gespielt. Morgen geht es weiter!')
    seed = roundSeed(game, today, Math.random())
    const session: P10Session = { game, seed, at: now }
    tx.update(playerRef(uid), { 'minigame.session': session })
  })
  return { ok: true, seed, game }
})

export const claimMinigame = onCall(async (req) => {
  const uid = requireAuth(req)
  // Nur echte Zahlen: Text, Wahrheitswerte und Listen (Number([5]) wäre 5) werden abgelehnt
  const score = cleanScore(req.data?.score, MINIGAME_MAX_SCORE * 4)
  if (score === null) throw new HttpsError('invalid-argument', 'Ungültige Punktzahl.')
  const gameArg = req.data?.game
  if (gameArg !== undefined && typeof gameArg !== 'string') throw new HttpsError('invalid-argument', 'Ungültiges Minispiel.')
  let out: ReturnType<typeof minigameReward> | null = null
  let frag: string | null = null
  let firstSure = false
  let gearOut: GearOut = null
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    gearOut = null
    const now = Date.now()
    const today = dayOf(now)
    const topRef = db.doc(`minigameTop/${today}`)
    const topSnap = await tx.get(topRef)
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const m = (doc as typeof doc & { minigame?: MinigameState }).minigame
    if (playsLeft(m, today) <= 0) throw new HttpsError('failed-precondition', 'Für heute sind alle Runden gespielt. Morgen geht es weiter!')
    if (m && now - m.lastAt < MINIGAME_MIN_GAP_MS) throw new HttpsError('failed-precondition', 'Kurz durchatmen – die nächste Runde geht gleich.')
    // Neue Spiele (p10): Nur das Spiel des Tages zählt, und nur mit einer vom Server gestarteten Runde. Die Punktzahl muss zur Laufzeit passen.
    const daily = gameOfDay(today).key
    if (gameArg !== undefined && gameArg !== daily) throw new HttpsError('failed-precondition', 'Heute ist ein anderes Minispiel dran.')
    if (isP10(daily)) {
      const ses = (m as (MinigameState & { session?: P10Session }) | undefined)?.session
      if (!ses || ses.game !== daily || gameArg !== daily) throw new HttpsError('failed-precondition', 'Starte die Runde zuerst neu (Seite neu laden).')
      const chk = p10Check(daily, score, now - ses.at)
      if (chk === 'expired') throw new HttpsError('failed-precondition', 'Die Runde ist abgelaufen. Starte eine neue.')
      if (chk === 'tooFast') throw new HttpsError('invalid-argument', 'Punktzahl passt nicht zur Spielzeit.')
    }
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
    if (score >= 20) gearOut = gearOutOf(gearDropWrite(tx, uid, doc, 'minigame', { now }))
    tx.update(playerRef(uid), {
      ...written,
      ...(firstSure ? { fragFirst: true } : {}),
      minigame: { day: today, plays: (m?.day === today ? m.plays : 0) + 1, lastAt: now },
    })
    // Tagesbestenliste (beste Runde je Kommandant, Top 10)
    // Die Bestenliste zählt die echte Punktzahl (die Belohnung ist bei MINIGAME_MAX_SCORE gedeckelt)
    const s = boardScore(score)
    const before = (topSnap.data()?.list ?? []) as { uid: string; name: string; score: number }[]
    const list = before.filter((e) => e.uid !== uid || e.score > s)
    if (!list.some((e) => e.uid === uid)) list.push({ uid, name: doc.name, score: s })
    list.sort((a, b) => b.score - a.score)
    const top = list.slice(0, 10)
    // Nur schreiben, wenn sich die Bestenliste wirklich ändert (die meisten Runden schaffen es nicht in die Top 10)
    if (!topSnap.exists || JSON.stringify(top) !== JSON.stringify(before)) tx.set(topRef, { day: today, list: top })
  })
  return { ok: true, reward: out, fragment: frag, gear: gearOut, state: written }
})
