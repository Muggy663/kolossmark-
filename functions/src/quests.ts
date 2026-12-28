// Missionen und Tagesmissionen einlösen. Der Server prüft die Bedingung selbst.
import { boundedKey, strictInt } from '../../src/shared/harden104r6'
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS } from '../../src/shared/economy'
import { SHIP_KEYS } from '../../src/shared/units'
import { QUEST_BY_ID, canClaim, currentStory, currentTutorial, emptyStats, type PlayerStats } from '../../src/shared/quests'
import { CHAPTER_BY_NO, CHAPTER_COUNT, FIRST_GATED_CHAPTER, STORY_TITLE_BY_ID, chapterNoOf, chapterOfId, chosenOption, isFinaleId, nextChapterStart } from '../../src/shared/storyChapters'
import { consequenceBonus } from '../../src/shared/p5side'
import { wildMaxOf } from '../../src/shared/wild'
import { DAILY_BONUS, WEEKLY_BONUS, canClaimDaily, canClaimWeekly, canReroll, dailyReward, dailyChronit, dailyState, isWeeklyId, weeklyChronit, weeklyReward } from '../../src/shared/daily'
import { db, playerRef, colossusRef, requireAuth, stateFields, loadPlayer } from './common'
import { gearDropWrite } from './heroes'
import { TITLE_BY_ID, titleEarned } from '../../src/shared/titles'
import { CAREER_BY_ID, careerReady, careerReward, careerTier } from '../../src/shared/careers'

const ERR: Record<string, string> = {
  unknown: 'Unbekannte Mission.',
  claimed: 'Belohnung bereits abgeholt.',
  locked: 'Diese Mission ist noch gesperrt. Schließe zuerst die Einweisung der Reihe nach ab.',
  notDone: 'Die Mission ist noch nicht erfüllt.',
  wait: 'Dieses Kapitel hat noch nicht begonnen. Die Geschichte braucht Zeit.',
  choice: 'Triff zuerst deine Entscheidung für dieses Kapitel.',
  season: 'Dieses Saisonkapitel ist gerade nicht aktiv.',
}
type StoryFields = { storyStart?: Record<string, number>; storyChoices?: Record<string, string> }

export const claimQuest = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = boundedKey(req.data?.id, 60)
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const d = doc as typeof doc & { stats?: PlayerStats } & StoryFields
    const claimed = d.quests ?? []
    const err = canClaim(id, claimed, { s: state, stats: { ...emptyStats(), ...(d.stats ?? {}) }, inHerd: !!doc.herdId, wild: wildMaxOf((doc as typeof doc & { wildWins?: Record<string, number> }).wildWins), berufung: (doc as typeof doc & { berufung?: string }).berufung ?? null, now, storyStart: d.storyStart ?? null, choices: d.storyChoices ?? null })
    if (err) throw new HttpsError('failed-precondition', ERR[err])
    const r = QUEST_BY_ID.get(id)!.reward
    const chapter = chapterOfId(id)
    // Kapitelfinale: Bonus der gewählten Option
    const bonus = chapter && isFinaleId(id) ? chosenOption(chapter, d.storyChoices)?.bonus : undefined
    // Folge früherer Entscheidungen (klein, am Finale des späteren Kapitels)
    const folge = chapter && isFinaleId(id) ? consequenceBonus(chapter.no, d.storyChoices) : undefined
    for (const k of RESOURCE_KEYS) state.res[k] += (r[k] ?? 0) + (bonus?.[k] ?? 0) + (folge?.[k] ?? 0)       // darf das Lager überschreiten
    for (const k of SHIP_KEYS) state.ships[k] += r.ships?.[k] ?? 0
    state.chronit += (r.chronit ?? 0) + (bonus?.chronit ?? 0) + (folge?.chronit ?? 0)
    const upd: Record<string, unknown> = { ...stateFields(state), quests: FieldValue.arrayUnion(id) }
    if (chapter) {
      // Neue Kapitel (ab 8) merken sich ihren Beginn bei der ersten Mission; ältere Spielstände bleiben ohne Zeitschranke.
      if (chapter.no >= FIRST_GATED_CHAPTER && !d.storyStart?.[chapter.no]) upd[`storyStart.${chapter.no}`] = now
      // Kapitelabschluss: Das nächste Kapitel beginnt frühestens nach der Mindestdauer dieses Kapitels.
      if (isFinaleId(id) && chapter.no < CHAPTER_COUNT) {
        const own = d.storyStart?.[chapter.no] ?? (chapter.no >= FIRST_GATED_CHAPTER ? now : undefined)
        upd[`storyStart.${chapter.no + 1}`] = nextChapterStart(chapter.no, own ? { [chapter.no]: own } : null, now)
      }
    }
    tx.update(playerRef(uid), upd as never)
  })
  return { ok: true }
})

/** Entscheidung eines Kapitels treffen (einmalig, nur im aktuellen und begonnenen Kapitel). */
export const chooseStory = onCall(async (req) => {
  const uid = requireAuth(req)
  const no = strictInt(req.data?.chapter, 1, 9999) ?? 0
  const key = boundedKey(req.data?.key, 40)
  const ch = CHAPTER_BY_NO.get(no)
  if (!ch?.choice || !ch.choice.options.some((o) => o.key === key)) throw new HttpsError('invalid-argument', 'Diese Entscheidung gibt es nicht.')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc } = await loadPlayer(tx, uid, now, req)
    const d = doc as typeof doc & StoryFields
    const claimed = doc.quests ?? []
    if (d.storyChoices?.[no]) throw new HttpsError('failed-precondition', 'Du hast dich schon entschieden.')
    const cur = currentStory(claimed)
    if (!cur || chapterNoOf(cur.id) !== no) throw new HttpsError('failed-precondition', 'Diese Entscheidung steht gerade nicht an.')
    const start = d.storyStart?.[no]
    if (start && now < start) throw new HttpsError('failed-precondition', ERR.wait)
    tx.update(playerRef(uid), { [`storyChoices.${no}`]: key })
  })
  return { ok: true }
})

/** Karriere-Stufe einlösen: Der Server prüft Fortschritt und Stufe selbst und zahlt Rohstoffe, Chronit und gegebenenfalls Tiefenmarken. */
export const claimCareer = onCall(async (req) => {
  const uid = requireAuth(req)
  const c = CAREER_BY_ID.get(boundedKey(req.data?.id, 60))
  if (!c) throw new HttpsError('invalid-argument', 'Unbekannte Karriere.')
  let tierOut = 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (currentTutorial(doc.quests ?? [])) throw new HttpsError('failed-precondition', 'Karrieren gibt es nach der Einweisung.')
    const d = doc as typeof doc & { stats?: PlayerStats; careers?: Record<string, number>; wildWins?: Record<string, number>; berufung?: string }
    const ctx = { s: state, stats: { ...emptyStats(), ...(d.stats ?? {}) }, inHerd: !!doc.herdId, wild: wildMaxOf(d.wildWins), berufung: d.berufung ?? null }
    const tier = careerTier(d.careers, c.id)
    if (!careerReady(c, ctx, tier)) throw new HttpsError('failed-precondition', 'Dieses Ziel ist noch nicht erreicht.')
    const r = careerReward(state, c, tier)
    for (const k of RESOURCE_KEYS) state.res[k] += r.res[k]
    state.chronit += r.chronit
    if (r.marken) state.marken = (state.marken ?? 0) + r.marken
    tierOut = tier + 1
    tx.update(playerRef(uid), { ...stateFields(state), [`careers.${c.id}`]: tier + 1 })
  })
  return { ok: true, tier: tierOut }
})
/** Tagesmissionen einmal pro Tag neu auswürfeln (nur solange nichts eingelöst wurde). */
export const rerollDaily = onCall(async (req) => {
  const uid = requireAuth(req)
  await db.runTransaction(async (tx) => {
    const { doc } = await loadPlayer(tx, uid, Date.now(), req)
    const daily = dailyState(doc.daily, Date.now())
    if (!canReroll(daily)) throw new HttpsError('failed-precondition', 'Heute kannst du nicht mehr neu würfeln.')
    daily.rerolls = (daily.rerolls ?? 0) + 1
    tx.update(playerRef(uid), { daily })
  })
  return { ok: true }
})

/** Tagesmission, Wochenauftrag oder eine der Truhen einlösen. Erst nach der Einweisung verfügbar.
 */
export const claimDaily = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = boundedKey(req.data?.id, 60)
  if (!id) throw new HttpsError('invalid-argument', ERR.unknown)
  const weekly = isWeeklyId(id)
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    if (currentTutorial(doc.quests ?? [])) throw new HttpsError('failed-precondition', 'Tagesmissionen gibt es nach der Einweisung.')
    const daily = dailyState(doc.daily, now)
    const err = weekly ? canClaimWeekly(uid, daily, id) : canClaimDaily(uid, daily, id)
    if (err) throw new HttpsError('failed-precondition', ERR[err])
    const r = weekly ? weeklyReward(state, id === WEEKLY_BONUS) : dailyReward(state, id === DAILY_BONUS)
    for (const k of RESOURCE_KEYS) state.res[k] += r[k]
    state.chronit += weekly ? weeklyChronit(id === WEEKLY_BONUS) : dailyChronit(id === DAILY_BONUS)
    if (weekly) daily.wclaimed!.push(id); else daily.claimed.push(id)
    gearDropWrite(tx, uid, doc, weekly ? 'weekly' : 'daily', { now })
    tx.update(playerRef(uid), { ...stateFields(state), daily })
  })
  return { ok: true }
})
/** Ehrentitel tragen (rein kosmetisch, sichtbar auf der Karte). Leerer Titel = keiner. */
export const setTitle = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = String(req.data?.id ?? '')
  const def = id ? TITLE_BY_ID.get(id) : null
  const story = id ? STORY_TITLE_BY_ID.get(id) : null
  if (id && !def && !story) throw new HttpsError('invalid-argument', 'Unbekannter Titel.')
  await db.runTransaction(async (tx) => {
    const { doc, state } = await loadPlayer(tx, uid, Date.now(), req)
    const d = doc as typeof doc & { stats?: PlayerStats }
    if (story) {
      // Kapiteltitel: verdient, sobald das Finale des Kapitels abgeholt ist
      if (!(doc.quests ?? []).includes(story.finale)) throw new HttpsError('failed-precondition', `Den Titel „${story.name}“ bekommst du mit dem Finale von Kapitel ${story.chapter}.`)
      tx.update(playerRef(uid), { title: story.name })
      tx.update(colossusRef(uid), { title: story.name })
      return
    }
    if (def && !titleEarned(def, { s: state, stats: { ...emptyStats(), ...(d.stats ?? {}) }, inHerd: !!doc.herdId, wild: wildMaxOf((doc as typeof doc & { wildWins?: Record<string, number> }).wildWins) })) {
      throw new HttpsError('failed-precondition', `Den Titel „${def.name}“ hast du noch nicht verdient (${def.desc}).`)
    }
    tx.update(playerRef(uid), { title: def ? def.name : null })
    tx.update(colossusRef(uid), { title: def ? def.name : null })
  })
  return { ok: true }
})
