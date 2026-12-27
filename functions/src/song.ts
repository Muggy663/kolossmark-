// Kolossgesang: ein Lied anstimmen und das Liederbuch lesen (Regeln in src/shared/song.ts).
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { SONGS, SONG_MIN_HERZ, songCost, songReady, startSong, isSongKey, songLearned, songbookOf, masteryLevel, type SongKnowledge } from '../../src/shared/song'
import { isCloaked } from '../../src/shared/protection'
import { db, playerRef, colossusRef, requireAuth, stateFields, loadPlayer } from './common'

/** Was der Spieler schon erlebt hat (nur aus dem eigenen Spielerdokument). */
function knowledgeOf(doc: unknown, relics: string[] | undefined): SongKnowledge {
  const st = ((doc as { stats?: Record<string, number> }).stats ?? {}) as Record<string, number | undefined>
  return { songs: st.songs, raidsWon: st.raidsWon, bossHits: st.bossHits, towerFloor: st.towerFloor, divesWon: st.divesWon, defends: st.defends, relics: relics ?? (doc as { relics?: string[] }).relics ?? [] }
}
const countsOf = (doc: unknown) => ((doc as { songbook?: Record<string, number> }).songbook ?? {})

export const singSong = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = req.data?.song
  if (!isSongKey(key)) throw new HttpsError('invalid-argument', 'Dieses Lied kennt dein Koloss nicht.')
  const now = Date.now()
  let out: { song: ReturnType<typeof startSong>; state: ReturnType<typeof stateFields>; level: number; count: number } | null = null
  await db.runTransaction(async (tx) => {
    const { doc, colossus, state } = await loadPlayer(tx, uid, now, req)
    if (state.buildings.nervenzentrum < SONG_MIN_HERZ) throw new HttpsError('failed-precondition', `Der Kolossgesang erwacht ab Kolossherz ${SONG_MIN_HERZ}.`)
    if (isCloaked(colossus, now)) throw new HttpsError('failed-precondition', 'Im Tarnnebel oder im Riss hört niemand deinen Gesang.')
    if (!songReady(colossus, now)) throw new HttpsError('failed-precondition', 'Dein Koloss muss sich vom letzten Lied erholen.')
    if (!songLearned(key, knowledgeOf(doc, state.relics))) throw new HttpsError('failed-precondition', `Dieses Lied kennst du noch nicht. ${SONGS[key].learn}`)
    const cost = songCost(state.buildings.nervenzentrum)
    if (state.res.plasma < cost) throw new HttpsError('failed-precondition', `Für das Lied brauchst du ${cost.toLocaleString('de-DE')} Plasma.`)
    state.res.plasma -= cost
    // Die Meisterstufe gilt beim Anstimmen; dieses Singen zählt erst für das nächste Mal.
    const before = Math.max(0, Math.floor(Number(countsOf(doc)[key]) || 0))
    const level = masteryLevel(before)
    const song = startSong(key, now, level)
    tx.update(colossusRef(uid), { song })
    tx.update(playerRef(uid), { ...stateFields(state), 'stats.songs': FieldValue.increment(1), [`songbook.${key}`]: FieldValue.increment(1) })
    out = { song, state: stateFields(state), level, count: before + 1 }
  })
  return { ok: true, name: SONGS[key].name, ...out! }
})

/** Das Liederbuch: welche Lieder bekannt sind und wie oft sie gesungen wurden. */
export const getSongbook = onCall(async (req) => {
  const uid = requireAuth(req)
  const p = await playerRef(uid).get()
  if (!p.exists) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
  const doc = p.data()
  return { ok: true, songs: songbookOf(knowledgeOf(doc, undefined), countsOf(doc)) }
})
