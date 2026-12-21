// Kolossgesang: ein Lied anstimmen (Regeln in src/shared/song.ts).
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { SONGS, SONG_MIN_HERZ, songCost, songReady, startSong, isSongKey } from '../../src/shared/song'
import { isCloaked } from '../../src/shared/protection'
import { db, playerRef, colossusRef, requireAuth, stateFields, loadPlayer } from './common'

export const singSong = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = req.data?.song
  if (!isSongKey(key)) throw new HttpsError('invalid-argument', 'Dieses Lied kennt dein Koloss nicht.')
  const now = Date.now()
  let out: { song: ReturnType<typeof startSong>; state: ReturnType<typeof stateFields> } | null = null
  await db.runTransaction(async (tx) => {
    const { colossus, state } = await loadPlayer(tx, uid, now, req)
    if (state.buildings.nervenzentrum < SONG_MIN_HERZ) throw new HttpsError('failed-precondition', `Der Kolossgesang erwacht ab Kolossherz ${SONG_MIN_HERZ}.`)
    if (isCloaked(colossus, now)) throw new HttpsError('failed-precondition', 'Im Tarnnebel oder im Riss hört niemand deinen Gesang.')
    if (!songReady(colossus, now)) throw new HttpsError('failed-precondition', 'Dein Koloss muss sich vom letzten Lied erholen.')
    const cost = songCost(state.buildings.nervenzentrum)
    if (state.res.plasma < cost) throw new HttpsError('failed-precondition', `Für das Lied brauchst du ${cost.toLocaleString('de-DE')} Plasma.`)
    state.res.plasma -= cost
    const song = startSong(key, now)
    tx.update(colossusRef(uid), { song })
    tx.update(playerRef(uid), { ...stateFields(state), 'stats.songs': FieldValue.increment(1) })
    out = { song, state: stateFields(state) }
  })
  return { ok: true, name: SONGS[key].name, ...out! }
})
