// Leerenturm: Etagen bezwingen (Echo-Kämpfe ohne eigene Verluste) und täglichen Turmsold abholen.
import { FieldValue } from 'firebase-admin/firestore'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { RESOURCE_KEYS, type Resources } from '../../src/shared/economy'
import { simulate, type BattleResult } from '../../src/shared/combat'
import { bumpDaily, dayOf, type DailyState } from '../../src/shared/daily'
import {
  allShips, towerFloor, towerArmy, towerMods, towerSeed, towerState, floorReward, towerSold, soldReady, FAME_FLOORS, TOWER_TRIES,
  type TowerState,
} from '../../src/shared/tower'
import { db, playerRef, requireAuth, stateFields, loadPlayer } from './common'
import { fameFirst } from './fame'
import { gearDropWrite, gearOutOf, type GearOut } from './heroes'

/** Höchstens so viele Etagen in einem Sturmlauf. */
const MAX_RUN = 10

export const towerFight = onCall(async (req) => {
  const uid = requireAuth(req)
  const want = Math.max(1, Math.min(MAX_RUN, Math.floor(Number(req.data?.count ?? 1)) || 1))
  const now = Date.now()
  let name = ''
  let best = 0
  let last: BattleResult | null = null
  let lastFloor = 0
  let gearOut: GearOut = null
  const cleared: number[] = []
  const gain: Resources = { erz: 0, kristall: 0, plasma: 0 }
  let chronit = 0
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    // Bei einem Neuversuch der Transaktion von vorn zählen
    cleared.length = 0; chronit = 0; gearOut = null
    for (const k of RESOURCE_KEYS) gain[k] = 0
    // Ganze Flotte: auch Schiffe, die gerade unterwegs sind (in der Transaktion, damit eine landende Flotte nicht doppelt zählt)
    const away = (await tx.get(db.collection('fleets').where('owner', '==', uid))).docs.map((d) => d.data() as { ships?: Record<string, number> })
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    name = doc.name
    const t = towerState((doc as typeof doc & { tower?: TowerState }).tower, now)
    if (t.losses >= TOWER_TRIES) throw new HttpsError('resource-exhausted', 'Für heute sind alle Versuche verbraucht. Morgen öffnet sich der Turm wieder.')
    const army = towerArmy(allShips(state.ships, away))
    if (!Object.keys(army).length) throw new HttpsError('failed-precondition', 'Du hast noch keine Kampfschiffe.')
    let lost = false
    for (let i = 0; i < want && !lost; i++) {
      const f = towerFloor(t.best + 1)
      const b = simulate(army, f.army, towerSeed(uid, f.floor, t.day, t.losses), towerMods(state, f))
      last = b; lastFloor = f.floor
      if (b.winner === 'attacker') {
        t.best = f.floor
        cleared.push(f.floor)
        const r = floorReward(state, f.floor)
        for (const k of RESOURCE_KEYS) { state.res[k] += r.res[k]; gain[k] += r.res[k] }
        state.chronit += r.chronit; chronit += r.chronit
      } else { t.losses++; lost = true }
    }
    best = t.best
    if (cleared.length) gearOut = gearOutOf(gearDropWrite(tx, uid, doc, 'tower', { now, power: Math.min(1, t.best / 150), count: Math.min(3, Math.ceil(cleared.length / 2)) }))
    const daily: DailyState | undefined = cleared.length ? bumpDaily(doc.daily, now, 'tower', cleared.length) : undefined
    tx.update(playerRef(uid), {
      ...(cleared.length ? (written = stateFields(state)) : {}),
      tower: { best: t.best, day: t.day, losses: t.losses, soldDay: t.soldDay },
      'stats.towerFloor': t.best,
      ...(daily ? { daily } : {}),
    })
  })
  for (const fl of FAME_FLOORS) if (cleared.includes(fl)) await fameFirst(`tower-${fl}`, `🗼 Als Erste(r) auf Etage ${fl} des Leerenturms: ${name}`)
  return { ok: true, cleared, floor: lastFloor, won: last!.winner === 'attacker', battle: last, best, reward: { ...gain, chronit }, gear: gearOut, state: written }
})

export const claimTowerSold = onCall(async (req) => {
  const uid = requireAuth(req)
  const now = Date.now()
  let got = { res: { erz: 0, kristall: 0, plasma: 0 } as Resources, chronit: 0 }
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    const raw = (doc as typeof doc & { tower?: TowerState }).tower
    if (!soldReady(raw, now)) throw new HttpsError('failed-precondition', 'Den Turmsold gibt es einmal am Tag – sobald du mindestens eine Etage bezwungen hast.')
    got = towerSold(state, raw!.best)
    for (const k of RESOURCE_KEYS) state.res[k] += got.res[k]
    state.chronit += got.chronit
    tx.update(playerRef(uid), { ...(written = stateFields(state)), 'tower.soldDay': dayOf(now), 'stats.towerSold': FieldValue.increment(1) })
  })
  return { ok: true, ...got.res, chronit: got.chronit, state: written }
})
