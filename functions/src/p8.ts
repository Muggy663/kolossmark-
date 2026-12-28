// Paket p8 (v0.105): Standard-Verteidigungsformation und Tagesrätsel.
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { dayOf } from '../../src/shared/daily'
import { isFormation, formationOf, isFocus } from '../../src/shared/combat'
import { dailyPuzzle, playPuzzle, PUZZLE_REWARD } from '../../src/shared/p8battle'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'

/** Speichert die Formation, mit der dein Koloss und deine Verstärkungen sich verteidigen. */
export const setDefFormation = onCall(async (req) => {
  const uid = requireAuth(req)
  const raw: unknown = req.data?.formation
  const rawFocus: unknown = req.data?.focus
  // k3: Zielwahl der Verteidigung. Ohne focus gilt wie bisher nur die Formation.
  if (rawFocus !== undefined && !isFocus(rawFocus)) throw new HttpsError('invalid-argument', 'Unbekannte Zielwahl.')
  if (!(raw === undefined && rawFocus !== undefined) && !isFormation(raw)) throw new HttpsError('invalid-argument', 'Unbekannte Formation.')
  await db.runTransaction(async (tx) => {
    await loadPlayer(tx, uid, Date.now(), req)
    tx.update(playerRef(uid), { ...(isFormation(raw) ? { defFormation: raw } : {}), ...(isFocus(rawFocus) ? { defFocus: rawFocus } : {}) })
  })
  return { ok: true, formation: isFormation(raw) ? raw : undefined, focus: isFocus(rawFocus) ? rawFocus : undefined }
})

/** Tagesrätsel: Der Server rechnet den Kampf mit der gewählten Formation nach. Belohnung einmal je Tag, nur bei erreichtem Ziel. */
export const claimDailyPuzzle = onCall(async (req) => {
  const uid = requireAuth(req)
  const formation = formationOf(req.data?.formation)
  if (req.data?.formation !== undefined && !isFormation(req.data.formation)) throw new HttpsError('invalid-argument', 'Unbekannte Formation.')
  type PuzzleOut = { ok: boolean; won: boolean; lossShare: number; rewarded: boolean; already: boolean }
  let out: PuzzleOut | null = null
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    written = null
    const now = Date.now()
    const day = dayOf(now)
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const mine = (doc as typeof doc & { puzzle?: { day?: string; done?: boolean } }).puzzle
    const res = playPuzzle(dailyPuzzle(day), formation)
    if (mine?.day === day && mine.done) { out = { ...res, rewarded: false, already: true }; return }
    if (!res.ok) { out = { ...res, rewarded: false, already: false }; return }
    state.res.erz += PUZZLE_REWARD.erz
    state.res.kristall += PUZZLE_REWARD.kristall
    state.chronit += PUZZLE_REWARD.chronit
    written = stateFields(state)
    tx.update(playerRef(uid), { ...written, puzzle: { day, done: true, formation } })
    out = { ...res, rewarded: true, already: false }
  })
  const r = out as unknown as PuzzleOut
  return { ...r, reward: PUZZLE_REWARD, state: written }
})
