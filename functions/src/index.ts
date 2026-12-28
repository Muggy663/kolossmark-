import './options'
import { boundedKey, strictInt, logErr, logId } from '../../src/shared/harden104r6'
import { FieldValue, type Transaction } from 'firebase-admin/firestore'
import {
  BOSSES, isBossId, type BossId, effectiveBoss, isBossAlive, armyValue, bossHealth, liveDamagers, bossReward, bossKey, bossInstanceId, bossBonus,
  type BossState,
} from '../../src/shared/boss'
import { herdBreedMult, herdSpeedMult, motherBossMult } from '../../src/shared/herds'
import { baseFleetMults } from '../../src/shared/fleetMults'
import { specAttack } from '../../src/shared/p9branch'
import { relicSpeed, relicHull, rollFragment, FRAGMENT_CHANCE } from '../../src/shared/relics'
import { HEROES, isHeroKey, heroMult, heroXpGain, type HeroKey, type Heroes } from '../../src/shared/heroes'
import { gearDropWrite } from './heroes'
import type { GearDrop } from '../../src/shared/gear'
import { eliteToday, ELITE_FRAGMENT_CHANCE } from '../../src/shared/elite'
import { WILD_IDS, wildMaxOf, wildUnlocked, wildBelow, wildRingOf, wildEff, wildKey, wildRingMult, wildRepeatCount, wildRepeatMult, wildDayCount, WILD_DAY_SOFT, firstClearReward, type WildHit, type WildDay } from '../../src/shared/wild'
import { wildLevel, colonySonarMult, type Colony } from '../../src/shared/colonies'
import { equipHull, equipAttack, equipSpeed, equipCargo, MODULE_KEYS, MODULE_MAX, MODULES, moduleCost, moduleWerft, moduleResearchMissing, type ModuleKey } from '../../src/shared/equipment'
import { eventAt, eventBreedMult, eventRaidCargoMult, eventSplitterMult } from '../../src/shared/events'
import { SWARM_ID, SWARM_COLOSSUS, SWARM_MAX_WAVES, swarmArmy, swarmReward, swarmWins, type SwarmProgress } from '../../src/shared/swarm'
import { GENES, towerHullMult, towerAttackMult, rebuildBonus, hullMult, attackMult, shieldMult, cargoMult, fleetSpeedMult, scoutPower, GENE_KEYS, type GeneKey } from '../../src/shared/genome'
import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { onSchedule } from 'firebase-functions/v2/scheduler'
import { VORRH_COLOSSI, GATE_WARPKERN, isVorrhId, planGateFlight, planGateReturn } from '../../src/shared/vorrh'
import * as logger from 'firebase-functions/logger'
import { makePlayerColossus, colossusPos, dist, HOUR, WORLD_SEED, type Colossus, type Vec } from '../../src/shared/world'
import { TECH_BUILDINGS, warpSpeed, tractorCargo, lootableRes,
  newPlayerState, startBuild, orderUnits, startResearch, BUILDING_KEYS, RESOURCE_KEYS, resolve, isOverloaded,
  cancelBuild, cancelResearch, cancelUnits, speedUp, speedCost, repairedShips, buySlot2, SLOT2_COST, buyLab2, LAB2_COST, sonarRange, chronitCost, enqueueBuild, dequeueBuild, missingRequirement, plannedLevel, BUILDINGS, type SpeedKind,
  type BuildingKey, type PlayerState, type Resources,
} from '../../src/shared/economy'
import { requirementsMet, requirementMessage, buildingTarget, geneTarget, unitTarget } from '../../src/shared/requirements'
import {
  db, system, worldRef, colossusRef, playerRef, herdRef, requireAuth, stateFields, loadPlayer, checkSession, docIdOf,
  type PlayerDoc,
} from './common'
import { bumpDaily, dayOf } from '../../src/shared/daily'
import { TtlCache, SONAR_CACHE_MS, SONAR_MAX_FLEETS, MAX_ID_LEN, nameProblem, pirateCooldownActive } from '../../src/shared/guards'
import { challengeLeftMs } from '../../src/shared/harden103'
import { berufungAttack, berufungHull, berufungHealLevels, berufungSonar } from '../../src/shared/berufung'
import { parseOutpostId, outpostPos, outpostBaseDefense, OUTPOST_GUARD_MS, type Outpost } from '../../src/shared/outposts'
import { isShielded, isCloaked, strengthBlock, pruneFoes } from '../../src/shared/protection'
import { playerScore } from '../../src/shared/ranking'
import { songSpeed, songActive, songWirrMult, songLockMult, songHerdMult } from '../../src/shared/song'
import { winterStatAt, WINTER_GAIN } from '../../src/shared/winter'
/** Sternenwinter: Winterlichter für eine Tat (zum Zeitpunkt t, nur im Ereigniszeitraum). */
const winterLights = (t: number, n: number): Record<string, FirebaseFirestore.FieldValue> => {
  const k = winterStatAt(t)
  // v0.105 p5: Frühlingsblüte und Sommerschwarm zählen im selben Zug wie die Winterlichter
  const keys = [...(k ? [k] : []), ...seasonStatKeysAt(t)]
  return Object.fromEntries(keys.map((x) => [x, FieldValue.increment(n)]))
}
import { seasonStatKeysAt } from '../../src/shared/p5side'
import { p7DuelEvents } from './p7war'
import { lastSeenOf } from '../../src/shared/dormant'
import { tutorialDone } from '../../src/shared/quests'
import { herzGateOn, herzMarken } from '../../src/shared/herzgate'
import { maxFleets, usesSlot } from '../../src/shared/fleetslots'
import { afterburnerCost, afterburnerAllowed, AFTERBURNER_MULT } from '../../src/shared/afterburner'
import { WEEKLY_ID, WEEKLY_MIN_HERZ, WEEKLY_SAVE, WEEKLY_TRIES, weeklyArmy, weeklyColossus, weeklyDef, weeklyLoot, weeklyPoints, weeklyTriesLeft, type WeeklyMine } from '../../src/shared/weekly'
import { sendPushes, type Push } from './push'
import {
  GOOD_KEYS, EXPEDITION_HOURS, OUTCOME_TEXT, PIRATE_OWNER, PIRATE_COOLDOWN, expeditionOutcome, expeditionPoint,
  scoutLevel, estimateWin, pirateFleet, type Goods, type ScoutIntel,
} from '../../src/shared/frontier'
import {
  SHIP_KEYS, DEFENSE_KEYS, UNIT_KEYS, UNITS, fleetCargo, fleetSpeed, countUnits, emptyShips,
  type Ships, type UnitKey,
} from '../../src/shared/units'
import { simulate, plunder, hashSeed, type Army } from '../../src/shared/combat'
import { DEFEND_HOURS } from '../../src/shared/missions'
import { parseParkId, PARK_MAX_MS } from '../../src/shared/parking'
import {
  planFlight, planReturn, wildDefense, wildResources, fleetPos, PROTECTION_MS, planFirstRaid, isFastStartRaid,
} from '../../src/shared/missions'

// App Check: Aufrufe nur aus der echten App (reCAPTCHA Enterprise). Im Emulator aus, damit die Tests ohne Token laufen.
// Globale Optionen (Region, App Check) stehen in ./options und werden als erstes Modul geladen

export * from './herds'
export * from './rally'
import { rallySweep } from './rally'
export * from './community'
export * from './quests'
export * from './admin'
export * from './minigame'
export * from './colonies'
export * from './sternenruf'
export * from './mentor'
export * from './fame'
export * from './tower'
import { rufBump, rufUnbump, rufRef } from './sternenruf'
import { weekId } from '../../src/shared/sternenruf'
export * from './market'
export * from './reports'
export * from './relics'
export * from './trade'
export * from './protection'
export * from './heroes'
export * from './outposts'
export * from './dormant'
export * from './account'
export * from './berufung'
export * from './dive'
export * from './fleetslots'
export * from './comeback'
export * from './weekly'
export * from './p8'
import { formationOf as p8FormationOf, focusOf as k3FocusOf, type Formation as P8Formation, type Focus as K3Focus } from '../../src/shared/combat'
import { bossMods as p8BossMods, scoutAccuracy as p8ScoutAccuracy, fuzzArmy as p8FuzzArmy } from '../../src/shared/p8battle'
export * from './season'
export * from './song'
export * from './content103q7'
export * from './wipe'
export * from './p6herd'
export * from './p3newbie'
export { registerPush } from './push'

/** Herdenangriff: höchstens so viele Flotten, angeschlossene warten so lange auf die Anführer-Flotte. */
const JOINT_MAX = 5
const JOINT_FALLBACK_MS = 10 * 60_000
const raidRef = (herdId: string, id: string) => herdRef(herdId).collection('raids').doc(id)
/** Herden-Alarm: Angriff auf ein Herdenmitglied (siehe src/shared/herdAlerts.ts). */
const alertRef = (herdId: string, id: string) => herdRef(herdId).collection('alerts').doc(id)
const fieldRef = (id: string) => worldRef.collection('fields').doc(id)
/** Ereignis-Ticker: kurze Meldungen für alle (nach 48 h gelöscht). */
const tickerAdd = (tx: Transaction, text: string, at: number) => tx.set(worldRef.collection('ticker').doc(), { text, at })
const wildById = new Map([...system.colossi, ...VORRH_COLOSSI].map((c) => [c.id, c]))
const wildRef = (id: string) => worldRef.collection('wild').doc(id)
/** Leiter eines Uralten: je Herde (Herden-Uralte) bzw. je Spieler (Brutmutter), siehe bossKey. */
const bossRefOf = (id: BossId, key: string) => worldRef.collection('boss').doc(bossInstanceId(id, key))
const fleets = db.collection('fleets')
const reports = db.collection('reports')


interface FleetDoc {
  owner: string
  ownerName: string
  ownerHerd?: string | null
  /** Leiter des angegriffenen Uralten (bossKey), beim Start festgelegt. */
  bossKey?: string
  target: string               // Spieler-UID, Wild-ID oder 'urkoloss'
  targetKind: 'player' | 'wild' | 'boss' | 'void' | 'swarm' | 'field' | 'outpost' | 'fleet' | 'point' | 'weekly'
  wkHerz?: number              // Wochenwal: Kolossherz beim Start (bestimmt die Abwehr)
  targetName: string
  ships: Ships
  speed: number
  speedMult?: number           // Gen Sternenstrom beim Start
  songMult?: number            // Anteil des Kolossgesangs „Ruf“ an speedMult (gilt nur auf dem Hinflug)
  firstRaid?: boolean          // erster Raubzug eines Neulings (kurzer Flug hin und zurück)
  formation?: P8Formation      // Formation des Angriffs (p8); ohne Angabe ausgewogen
  focus?: K3Focus              // Zielwahl des Angriffs (k3); ohne Angabe Front zuerst
  hullMult?: number            // Gen Panzerhaut beim Start
  attackMult?: number          // Gen Klingenkiefer beim Start
  shieldMult?: number          // Gen Schildgewebe beim Start
  cargoMult?: number           // Gen Frachtmagen beim Start
  mission?: Mission            // Standard: attack
  hours?: number               // Expeditionsdauer
  from?: Vec                   // Startpunkt (NPC-Flotten oder Start an einer Kolonie)
  originId?: string            // Kolonie, von der die Flotte startete
  system?: 'vorrh'             // Ziel liegt hinter dem Sprungtor (point in Vorrh-Koordinaten)
  gateAt?: number              // Ankunft am Tor in Seraph-7 (Hinflug)
  exitAt?: number              // Austritt in Vorrh-12 (Hinflug)
  returnGateAt?: number        // Austritt in Seraph-7 (Rückflug)
  targetOwner?: string         // Besitzer des Ziels (bei Außenposten), damit er anrückende Flotten sieht
  alertHerd?: string           // Herde des Angegriffenen: dort liegt der Herden-Alarm zu dieser Flotte
  intercepted?: boolean
  jointId?: string             // Herdenangriff: ID der Anführer-Flotte, der sich diese Flotte angeschlossen hat
  hero?: HeroKey               // begleitender Kommandant
  originName?: string
  goods?: Partial<Goods> | null
  launchAt: number
  arriveAt: number
  point: Vec
  status: 'outbound' | 'returning' | 'stationed'
  returnAt: number | null
  loot: Resources | null
  nextAt: number
  reportId: string | null
}

import { COLONY_LAUNCH_LEVEL } from '../../src/shared/colonies'
import { evolutionOf } from '../../src/shared/evolution'
import { fameFirst } from './fame'
import { cometAt, cometPos, planToField, harvest, debrisOf, fieldValue, COMET_POOL, DEBRIS_MIN, DEBRIS_MS, type FieldDoc } from '../../src/shared/fields'
import { REP, pirateCooldownMult, type Reputation } from '../../src/shared/factions'
import { alertSize, ALERT_PUSH_GAP_MS, INTERCEPT_STAT_MIN_UNITS } from '../../src/shared/herdAlerts'
const NAME_RE = /^[A-Za-z0-9ÄÖÜäöüß _-]{3,20}$/

/** Spieler betritt die Welt: Name reservieren, Koloss erzeugen, Startzustand anlegen. */
export const joinWorld = onCall(async (req) => {
  const uid = requireAuth(req)
  const name = String(req.data?.name ?? '').slice(0, 64).trim()
  const colossusName = String(req.data?.colossusName ?? '').slice(0, 64).trim()
  // Herkunft (?von=…), nur für die eigene Auswertung
  const source = /^[a-z0-9-]{1,20}$/.test(String(req.data?.source ?? '')) ? String(req.data.source) : null
  if (!NAME_RE.test(name)) throw new HttpsError('invalid-argument', 'Name: 3–20 Zeichen, Buchstaben, Ziffern, Leerzeichen, _ oder -.')
  if (!NAME_RE.test(colossusName)) throw new HttpsError('invalid-argument', 'Kolossname: 3–20 Zeichen, Buchstaben, Ziffern, Leerzeichen, _ oder -.')
  const nameBad = nameProblem(name) ?? nameProblem(colossusName)
  if (nameBad) throw new HttpsError('invalid-argument', nameBad)

  const nameRef = db.doc(`names/${name.toLowerCase()}`)
  await db.runTransaction(async (tx: Transaction) => {
    const [player, nameDoc, world] = await Promise.all([tx.get(playerRef(uid)), tx.get(nameRef), tx.get(worldRef)])
    if (player.exists) throw new HttpsError('already-exists', 'Du bist dieser Welt bereits beigetreten.')
    if (nameDoc.exists) throw new HttpsError('already-exists', 'Dieser Name ist vergeben.')

    const index = (world.data()?.playerCount ?? 0) as number
    const now = Date.now()
    const protectedUntil = now + PROTECTION_MS
    const colossus = makePlayerColossus(index, uid, colossusName, name)
    tx.set(worldRef, { playerCount: index + 1, seed: WORLD_SEED }, { merge: true })
    tx.set(nameRef, { uid })
    tx.set(colossusRef(uid), { ...colossus, protectedUntil, herz: 1 })
    tx.set(playerRef(uid), { name, colossusId: uid, protectedUntil, joinedAt: now, ...(source ? { source } : {}), ...newPlayerState(now) })
    if (!/^testpilot[a-z0-9]{1,5}$/i.test(name)) tickerAdd(tx, `🐣 Ein neuer Koloss ist geschlüpft: ${colossusName} von ${name}`, now)
  })
  return { ok: true }
})

/** Startet den Ausbau eines Gebäudes. */
export const build = onCall(async (req) => {
  const uid = requireAuth(req)
  const b = boundedKey(req.data?.building, 40) as BuildingKey
  if (!BUILDING_KEYS.includes(b)) throw new HttpsError('invalid-argument', 'Unbekanntes Gebäude.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { state, doc } = await loadPlayer(tx, uid, now, req)
    const r = startBuild(state, b, now, herzGateOn((doc as { tester?: boolean }).tester))
    if (r === 'marken') throw new HttpsError('failed-precondition', `Für dieses Kolossherz brauchst du ${herzMarken(state.buildings.nervenzentrum + 1)} Tiefenmarken (du hast ${state.marken ?? 0}). Du bekommst sie im Riss (Tauchgänge).`)
    if (r === 'busy') throw new HttpsError('failed-precondition', 'Es wird bereits gebaut.')
    if (r === 'resources') throw new HttpsError('failed-precondition', 'Nicht genug Rohstoffe.')
    if (r === 'unknown') throw new HttpsError('invalid-argument', 'Unbekanntes Gebäude.')
    if (r === 'cap') throw new HttpsError('failed-precondition', 'Baue zuerst das Kolossherz aus – es begrenzt die Stufe aller Gebäude.')
    if (r === 'locked') throw new HttpsError('failed-precondition', 'Dieses Gebäude schaltet erst ein höheres Kolossherz frei.')
    if (r === 'req') throw new HttpsError('failed-precondition', requirementMessage(`${BUILDINGS[b].name} Stufe ${state.buildings[b] + 1}`, requirementsMet(state, buildingTarget(b, state.buildings[b] + 1)).missing))
    // Sternenfahrer ehren, wer ihre Technik baut
    if (TECH_BUILDINGS.includes(b)) r.rep = { ...(r.rep ?? {}), sternenfahrer: (r.rep?.sternenfahrer ?? 0) + REP.techBuild }
    tx.update(playerRef(uid), { ...(written = stateFields(r)), daily: bumpDaily(doc.daily, now, 'builds') })
    rufBump(tx, uid, doc.name, 'builds', 1, now)
  })
  return { ok: true, state: written }
})

const UNIT_ERRORS: Record<string, string> = {
  unknown: 'Unbekannte Einheit.',
  count: 'Ungültige Anzahl (1–500).',
  werft: 'Deine Brutwerft ist dafür zu klein.',
  gene: 'Dafür fehlt noch eine Genstufe (siehe Voraussetzung).',
  req: 'Dafür fehlt noch ein Gebäude oder Gen (siehe Voraussetzung).',
  resources: 'Nicht genug Rohstoffe.',
  queue: 'Die Zuchtschleife ist voll (max. 5 Aufträge).',
  hangar: 'Der Schwarmhangar ist voll – baue ihn aus (Schiffe unterwegs und in der Zucht zählen mit).',
}

/** Gibt Schiffe oder Türme in der Brutwerft in Auftrag. */
export const buildUnits = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = boundedKey(req.data?.unit, 40) as UnitKey
  const count = Number(req.data?.count)
  if (!UNIT_KEYS.includes(key)) throw new HttpsError('invalid-argument', UNIT_ERRORS.unknown)
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    // Schiffe unterwegs belegen ihren Hangarplatz weiter (in der Transaktion gelesen, damit Start und Landung nicht dazwischenfunken)
    const away = emptyShips()
    for (const d of (await tx.get(fleets.where('owner', '==', uid))).docs) for (const k of SHIP_KEYS) away[k] += (d.data() as FleetDoc).ships[k] ?? 0
    const { state, doc, herd } = await loadPlayer(tx, uid, now, req)
    const r = orderUnits(state, key, count, now, herdBreedMult(herd?.projects) * eventBreedMult(now), away)
    if (r === 'req') throw new HttpsError('failed-precondition', requirementMessage(UNITS[key].name, requirementsMet(state, unitTarget(key)).missing))
    if (typeof r === 'string') throw new HttpsError('failed-precondition', UNIT_ERRORS[r])
    tx.update(playerRef(uid), { ...(written = stateFields(r)), daily: bumpDaily(doc.daily, now, 'units', count) })
    rufBump(tx, uid, doc.name, 'units', count, now)
  })
  return { ok: true, state: written }
})

const RESEARCH_ERRORS: Record<string, string> = {
  unknown: 'Unbekannte Gensequenz.',
  busy: 'Im Genlabor läuft bereits eine Forschung.',
  lab: 'Baue zuerst ein Genlabor.',
  max: 'Für diese Stufe muss das Genlabor ausgebaut werden.',
  resources: 'Nicht genug Rohstoffe.',
  req: 'Erst muss die Voraussetzung im Forschungsbaum erforscht sein.',
}

/** Bau, Forschung oder Zuchtauftrag abbrechen (Erstattung anteilig nach Restzeit, max. 95 %). */
export const cancelQueue = onCall(async (req) => {
  const uid = requireAuth(req)
  const kind = boundedKey(req.data?.kind, 20)
  const index = strictInt(req.data?.index ?? 0, 0, 1000) ?? -1
  if (!['build', 'build2', 'research', 'research2', 'units'].includes(kind)) throw new HttpsError('invalid-argument', 'Unbekannter Auftrag.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const rufSnap = await tx.get(rufRef(weekId(now)))
    const { state, doc } = await loadPlayer(tx, uid, now, req)
    const unitsCancelled = kind === 'units' ? state.unitQueue[index]?.count ?? 0 : 0
    const r = kind === 'build' || kind === 'build2' ? cancelBuild(state, now, kind === 'build2') : kind === 'research' || kind === 'research2' ? cancelResearch(state, now, kind === 'research2') : cancelUnits(state, index, now)
    if (r === 'none') throw new HttpsError('failed-precondition', 'Da läuft nichts, was man abbrechen könnte.')
    // Tagesfortschritt zurücknehmen, sonst lässt sich die Tagesmission mit Bestellen und Abbrechen fast kostenlos erfüllen
    const daily = kind === 'build' || kind === 'build2' ? bumpDaily(doc.daily, now, 'builds', -1) : kind === 'units' && unitsCancelled ? bumpDaily(doc.daily, now, 'units', -unitsCancelled) : kind === 'research' || kind === 'research2' ? bumpDaily(doc.daily, now, 'research', -1) : null
    tx.update(playerRef(uid), { ...(written = stateFields(r)), ...(daily ? { daily } : {}) })
    if (kind === 'build' || kind === 'build2') rufUnbump(tx, rufSnap, uid, 'builds', 1, now)
    if (kind === 'units') rufUnbump(tx, rufSnap, uid, 'units', unitsCancelled, now)
  })
  return { ok: true, state: written }
})

const QUEUE_ERRORS: Record<string, string> = {
  marken: 'Das Kolossherz kostet Tiefenmarken und lässt sich nicht einreihen. Starte den Ausbau direkt, sobald der Bauplatz frei ist.', busyfree: 'Der Bauplatz ist frei – baue direkt.', full: 'Die Warteschlange ist voll (höchstens 3).',
  cap: 'Baue zuerst das Kolossherz aus – es begrenzt die Stufe.', locked: 'Dieses Gebäude schaltet erst ein höheres Kolossherz frei.',
  resources: 'Nicht genug Rohstoffe (inklusive Warteschlangen-Aufschlag).', unknown: 'Unbekanntes Gebäude.', req: 'Dafür fehlt noch ein anderes Gebäude (siehe Voraussetzung).',
}
/** Bauauftrag in die Warteschlange stellen (Aufschlag je Platz). */
export const queueBuild = onCall(async (req) => {
  const uid = requireAuth(req)
  const b = boundedKey(req.data?.building, 40) as BuildingKey
  if (!BUILDING_KEYS.includes(b)) throw new HttpsError('invalid-argument', 'Unbekanntes Gebäude.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state, doc } = await loadPlayer(tx, uid, Date.now(), req)
    const r = enqueueBuild(state, b, herzGateOn((doc as { tester?: boolean }).tester))
    if (r === 'req') throw new HttpsError('failed-precondition', requirementMessage(`${BUILDINGS[b].name} Stufe ${plannedLevel(state, b)}`, requirementsMet(state, buildingTarget(b, plannedLevel(state, b))).missing))
    if (typeof r === 'string') throw new HttpsError('failed-precondition', QUEUE_ERRORS[r])
    tx.update(playerRef(uid), (written = stateFields(r)))
  })
  return { ok: true, state: written }
})
/** Wartenden Auftrag streichen (volle Erstattung). */
export const unqueueBuild = onCall(async (req) => {
  const uid = requireAuth(req)
  const i = strictInt(req.data?.index ?? -1, -1, 1000) ?? -1
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const r = dequeueBuild(state, i)
    if (r === 'none') throw new HttpsError('failed-precondition', 'Diesen Auftrag gibt es nicht mehr.')
    tx.update(playerRef(uid), (written = stateFields(r)))
  })
  return { ok: true, state: written }
})

/** Zweiten Bauplatz für 24 h mit Chronit freischalten. */
export const buyBuildSlot = onCall(async (req) => {
  const uid = requireAuth(req)
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const r = buySlot2(state, Date.now())
    if (r === 'chronit') throw new HttpsError('failed-precondition', `Dafür brauchst du ${SLOT2_COST} Chronit.`)
    tx.update(playerRef(uid), (written = stateFields(r)))
  })
  return { ok: true, state: written }
})

/** Zweiten Forschungsplatz für 24 h mit Chronit freischalten. */
export const buyLabSlot = onCall(async (req) => {
  const uid = requireAuth(req)
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const r = buyLab2(state, Date.now())
    if (r === 'chronit') throw new HttpsError('failed-precondition', `Dafür brauchst du ${LAB2_COST} Chronit.`)
    tx.update(playerRef(uid), (written = stateFields(r)))
  })
  return { ok: true, state: written }
})

/** Mit Chronit sofort fertigstellen. */
export const speedUpQueue = onCall(async (req) => {
  const uid = requireAuth(req)
  const kind = boundedKey(req.data?.kind, 20) as SpeedKind
  if (!['build', 'build2', 'research', 'research2', 'units'].includes(kind)) throw new HttpsError('invalid-argument', 'Unbekannter Auftrag.')
  let paid = 0
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { state, colossus, allies } = await loadPlayer(tx, uid, now, req)
    paid = speedCost(state, kind, now)
    const r = speedUp(state, kind, now)
    if (r === 'none') throw new HttpsError('failed-precondition', 'Da läuft nichts, was man beschleunigen könnte.')
    if (r === 'chronit') throw new HttpsError('failed-precondition', `Dafür brauchst du ${paid} Chronit.`)
    tx.update(playerRef(uid), (written = stateFields(resolve(r, colossus, system.belts, now, allies))))
  })
  return { ok: true, state: written, paid }
})

/** Startet die Erforschung einer Gensequenz. */
export const research = onCall(async (req) => {
  const uid = requireAuth(req)
  const gene = boundedKey(req.data?.gene, 40) as GeneKey
  if (!GENE_KEYS.includes(gene)) throw new HttpsError('invalid-argument', RESEARCH_ERRORS.unknown)
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const { state, doc } = await loadPlayer(tx, uid, now, req)
    const r = startResearch(state, gene, now)
    if (r === 'req') { const m = requirementsMet(state, geneTarget(gene, (state.genes[gene] ?? 0) + 1)).missing; if (m.length) throw new HttpsError('failed-precondition', requirementMessage(`${GENES[gene].name} Stufe ${(state.genes[gene] ?? 0) + 1}`, m)) }
    if (typeof r === 'string') throw new HttpsError('failed-precondition', RESEARCH_ERRORS[r])
    if (GENES[gene].branch === 'technik') r.rep = { ...(r.rep ?? {}), sternenfahrer: (r.rep?.sternenfahrer ?? 0) + REP.techGene }
    // Gestalt des Kolosses (für alle sichtbar auf der Karte)
    const evo = evolutionOf({ ...r.genes, [gene]: (r.genes[gene] ?? 0) + 1 })
    tx.update(colossusRef(uid), { form: evo.form, formStage: evo.stage })
    tx.update(playerRef(uid), { ...(written = stateFields(r)), daily: bumpDaily(doc.daily, now, 'research') })
  })
  return { ok: true, state: written }
})

function parseShips(raw: unknown): Ships {
  const ships = emptyShips()
  const obj = (raw ?? {}) as Record<string, unknown>
  for (const k of SHIP_KEYS) {
    const n = Number(obj[k] ?? 0)
    if (!Number.isInteger(n) || n < 0 || n > 100_000) throw new HttpsError('invalid-argument', 'Ungültige Schiffsanzahl.')
    ships[k] = n
  }
  if (!countUnits(ships)) throw new HttpsError('invalid-argument', 'Wähle mindestens ein Schiff.')
  return ships
}

type Mission = 'attack' | 'scout' | 'expedition' | 'defend' | 'harvest'
const MISSIONS: Mission[] = ['attack', 'scout', 'expedition', 'defend', 'harvest']

/** Schickt eine Flotte los: Angriff oder Spionage (Abfangkurs) oder Expedition in die Leere. */
export const launchFleet = onCall(async (req) => {
  const uid = requireAuth(req)
  const mission = (MISSIONS.includes(req.data?.mission) ? req.data.mission : 'attack') as Mission
  const targetId = mission === 'expedition' ? 'leere' : String(req.data?.target ?? '')
  const ships = parseShips(req.data?.ships)
  const hours = Number(req.data?.hours ?? 0)
  const fromId = req.data?.from ? String(req.data.from) : ''
  const joinId = req.data?.joinFleet ? String(req.data.joinFleet) : ''
  const boost = req.data?.boost === true
  // Kennungen sind kurz. Überlange Werte würden in der Abfrage als interner Fehler enden.
  if (targetId.length > MAX_ID_LEN || fromId.length > MAX_ID_LEN || joinId.length > MAX_ID_LEN) throw new HttpsError('invalid-argument', 'Ungültiges Ziel.')
  if (boost && !afterburnerAllowed(mission)) throw new HttpsError('invalid-argument', 'Expeditionen haben eine feste Dauer, dort hilft der Nachbrenner nicht.')
  if (joinId && mission !== 'attack') throw new HttpsError('invalid-argument', 'Einem Herdenangriff schließt man sich nur mit einem Angriff an.')
  if (joinId) {
    const n = await fleets.where('jointId', '==', joinId).count().get()
    if (n.data().count >= JOINT_MAX - 1) throw new HttpsError('failed-precondition', `Ein Herdenangriff hat höchstens ${JOINT_MAX} Flotten.`)
  }
  if (fromId && mission === 'expedition') throw new HttpsError('invalid-argument', 'Expeditionen starten immer am eigenen Koloss.')
  if (mission === 'scout' && SHIP_KEYS.some((k) => k !== 'spaeher' && ships[k] > 0)) {
    throw new HttpsError('invalid-argument', 'Spionageflüge bestehen nur aus Späherdrohnen.')
  }
  if (mission === 'scout' && !ships.spaeher) throw new HttpsError('invalid-argument', 'Schicke mindestens eine Späherdrohne.')
  if (mission === 'expedition' && !EXPEDITION_HOURS.includes(hours)) throw new HttpsError('invalid-argument', 'Ungültige Expeditionsdauer.')
  if (mission === 'defend' && !parseOutpostId(targetId) && !targetId.startsWith('pt:') && !DEFEND_HOURS.includes(hours)) throw new HttpsError('invalid-argument', 'Ungültige Dauer für die Verstärkung.')
  if (targetId === uid) throw new HttpsError('invalid-argument', 'Du kannst deinen eigenen Koloss nicht angreifen.')

  // Kommandant: muss dir gehören und darf nicht schon mit einer anderen Flotte unterwegs sein
  const rawHero: unknown = req.data?.hero ?? null
  if (rawHero !== null && !isHeroKey(rawHero)) throw new HttpsError('invalid-argument', 'Unbekannter Kommandant.')
  const hero: HeroKey | null = isHeroKey(rawHero) ? rawHero : null
  // Formation (p8): nur bekannte Werte, sonst ausgewogen (wird dann gar nicht erst gespeichert)
  const formation = p8FormationOf(req.data?.formation)
  const focus = k3FocusOf(req.data?.focus)

  const fleetRef = fleets.doc()
  let incoming: Push | null = null
  let herdAlarm: { herdId: string; text: string } | null = null
  let alertPush: { herdId: string; victim: string; text: string } | null = null
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    // Slots und Kommandant in der Transaktion prüfen: parallele Starts sehen sonst beide noch einen freien Slot
    {
      const mine = (await tx.get(fleets.where('owner', '==', uid))).docs.map((d) => d.data() as { mission?: string; hero?: string })
      // Spionageflüge belegen keinen Slot und dürfen auch bei vollen Slots starten
      if (mission !== 'scout') {
        const busy = mine.filter((d) => usesSlot(d)).length
        const maxF = maxFleets(((await tx.get(playerRef(uid))).data() as { fleetSlots?: number[] } | undefined)?.fleetSlots, now)
        if (busy >= maxF) throw new HttpsError('failed-precondition', `Maximal ${maxF} Flotten gleichzeitig. Zusätzliche Flottenslots gibt es im Flotten-Tab für Chronit.`)
      }
      if (hero && mine.some((d) => d.hero === hero)) throw new HttpsError('failed-precondition', `${HEROES[hero].name} ist schon mit einer Flotte unterwegs.`)
    }
    const isBoss = isBossId(targetId)
    const bossDef = isBoss ? BOSSES[targetId as BossId] : null
    const wild = wildById.get(targetId)
    const isSwarm = targetId === SWARM_ID
    if (isSwarm && mission !== 'attack') throw new HttpsError('invalid-argument', 'Das Mutterschiff kann man nur angreifen.')
    if (isSwarm && eventAt(now)?.key !== 'piratenschwarm') throw new HttpsError('failed-precondition', 'Das Mutterschiff ist gerade nicht im System. Es kommt beim nächsten Piratenschwarm (montags).')
    const opT = parseOutpostId(targetId)
    if (opT && mission !== 'attack' && mission !== 'defend') throw new HttpsError('invalid-argument', 'Zu einem Außenposten gehen nur Angriffe und Besatzung.')
    // Fremde Flotte ausspähen: Ziel ist die Flotte selbst („fl-<ID>“), die Drohnen fangen sie unterwegs ab
    const isFleetT = targetId.startsWith('fl-')
    if (isFleetT && mission !== 'scout' && mission !== 'attack') throw new HttpsError('invalid-argument', 'Fremde Flotten kann man nur ausspähen oder abfangen.')
    if (isFleetT && joinId) throw new HttpsError('invalid-argument', 'Abfangen kann man nur allein.')
    const tgtFleetSnap = isFleetT ? await tx.get(fleets.doc(targetId.slice(3))) : null
    const tgtFleet = tgtFleetSnap?.data() as FleetDoc | undefined
    const tgtHomeSnap = tgtFleet && !isNpc(tgtFleet.owner) ? await tx.get(colossusRef(tgtFleet.owner)) : null
    // Parken im freien All: Ziel ist ein Punkt („pt:<x>,<y>“)
    const isParkT = targetId.startsWith('pt:')
    if (isParkT && mission !== 'defend') throw new HttpsError('invalid-argument', 'Im freien All kannst du nur parken.')
    const parkSpot = isParkT ? parseParkId(targetId) : null
    if (isParkT && !parkSpot) throw new HttpsError('invalid-argument', 'Dieser Punkt liegt zu weit draußen.')
    // Wochenwal: jeder kämpft allein, drei Kämpfe am Tag
    const isWeekly = targetId === WEEKLY_ID
    if (isWeekly && mission !== 'attack') throw new HttpsError('invalid-argument', 'Den Wochenwal kann man nur angreifen. Seine Abwehr steht offen im Zielfenster.')
    if (isWeekly && joinId) throw new HttpsError('failed-precondition', 'Den Wochenwal bekämpft jeder allein.')
    const isPlayer = mission !== 'expedition' && mission !== 'harvest' && !wild && !isBoss && !isSwarm && !opT && !isFleetT && !isParkT && !isWeekly
    // Einsammeln: Trümmerfeld oder Komet
    const fieldSnap = mission === 'harvest' && targetId.startsWith('d-') ? await tx.get(fieldRef(targetId)) : null
    if (mission === 'defend' && !isPlayer && !opT && !isParkT) throw new HttpsError('invalid-argument', 'Verstärkung geht nur an Kolosse deiner Herde.')
    const targetCol = isPlayer ? await tx.get(colossusRef(targetId)) : null
    const tgtPlayerSnap = isPlayer && mission === 'attack' ? await tx.get(playerRef(targetId)) : null
    const opOwnerSnap = opT ? await tx.get(playerRef(opT.uid)) : null
    const opColSnap = opT ? await tx.get(colossusRef(opT.uid)) : null
    const leaderSnap = joinId ? await tx.get(fleets.doc(joinId)) : null
    const { doc, colossus, state, herd } = await loadPlayer(tx, uid, now, req)
    // Eigene Leiter: beim Anschluss an einen Herdenangriff die der Anführer-Flotte
    const bossK = isBoss ? ((leaderSnap?.data() as FleetDoc | undefined)?.bossKey ?? bossKey(targetId as BossId, doc.herdId ?? null, uid)) : null
    const bossSnap = isBoss ? await tx.get(bossRefOf(targetId as BossId, bossK!)) : null
    // Stärkeschutz: vor dem Abzug der Schiffe rechnen, damit die eigene Stärke vollständig zählt
    const myFoes = (doc as { foes?: Record<string, number> }).foes
    const strengthCheck = (victim: string, vdoc: PlayerDoc | undefined) => {
      if (!vdoc) return
      const why = strengthBlock({ myScore: playerScore(state).total, targetScore: playerScore(vdoc).total, now, revengeAt: myFoes?.[victim], targetLastSeen: lastSeenOf(vdoc) })
      if (why) throw new HttpsError('failed-precondition', why)
    }
    // Herdenangriff: Anführer-Flotte prüfen
    const leader = leaderSnap?.data() as FleetDoc | undefined
    if (joinId) {
      if (!leader || leader.status !== 'outbound' || (leader.mission ?? 'attack') !== 'attack' || leader.jointId) throw new HttpsError('failed-precondition', 'Dieser Herdenangriff ist nicht mehr offen.')
      if (leader.owner === uid) throw new HttpsError('invalid-argument', 'Das ist dein eigener Angriff.')
      if (!doc.herdId || leader.ownerHerd !== doc.herdId) throw new HttpsError('failed-precondition', 'Nur Mitglieder derselben Herde können sich anschließen.')
      if (leader.target !== targetId) throw new HttpsError('invalid-argument', 'Der Herdenangriff hat ein anderes Ziel.')
      if (leader.arriveAt - now < 60_000) throw new HttpsError('failed-precondition', 'Der Herdenangriff schlägt gleich ein – zu spät zum Anschließen.')
      if (isSwarm) throw new HttpsError('failed-precondition', 'Das Mutterschiff bekämpft jeder allein.')
    }

    if (state.cloakedSince) throw new HttpsError('failed-precondition', 'Im Tarnnebel kannst du keine Flotten starten.')
    { const dv = (doc as { dive?: { over: unknown; until: number } }).dive; if (dv && dv.over == null && dv.until > now) throw new HttpsError('failed-precondition', 'Dein Wal ist im Riss und kann keine Flotten starten.') }
    if (bossDef && mission === 'attack' && bossDef.herdOnly && !doc.herdId) {
      throw new HttpsError('failed-precondition', `${bossDef.colossus.name} können nur Mitglieder einer Herde angreifen.`)
    }
    if (bossDef && mission === 'attack' && state.buildings.nervenzentrum < bossDef.minHerz) {
      throw new HttpsError('failed-precondition', `Für ${bossDef.colossus.name} brauchst du mindestens Kolossherz ${bossDef.minHerz}.`)
    }
    for (const k of SHIP_KEYS) {
      if (ships[k] > state.ships[k]) throw new HttpsError('failed-precondition', `Nicht genug ${UNITS[k].name}.`)
    }
    const droneOnly = SHIP_KEYS.every((k) => k === 'spaeher' || !ships[k])
    const myHeroes = ((doc as typeof doc & { heroes?: Heroes }).heroes ?? {}) as Heroes
    if (hero && !myHeroes[hero]) throw new HttpsError('failed-precondition', 'Diesen Kommandanten hast du noch nicht angeworben.')
    if (hero && myHeroes[hero]?.bench) throw new HttpsError('failed-precondition', 'Dieser Kommandant ist im Quartier. Setze ihn zuerst wieder ein.')
    const hxp = hero ? myHeroes[hero] : undefined
    const baseM = baseFleetMults(state, { droneOnly, herdProjects: herd?.projects, berufung: (doc as { berufung?: string }).berufung })
    let sMult = baseM.speed * heroMult(hero, hxp, 'speed')
    // Kolossgesang „Ruf“: eigene Flotten schneller, Verstärkung zu einem rufenden Verbündeten noch schneller
    // (Expeditionen haben eine feste Dauer mit Hin- und Rückweg, dort wirkt der Ruf nicht)
    const songMult = mission === 'expedition' ? 1 : songSpeed(colossus, targetCol?.data() as Colossus | undefined, mission === 'defend', now)
    sMult *= songMult
    // Plasma-Nachbrenner: kostet Plasma nach Flottenwert, beschleunigt Hin- und Rückflug
    if (boost) {
      const bc = afterburnerCost(ships)
      if (state.res.plasma < bc) throw new HttpsError('failed-precondition', `Für den Nachbrenner brauchst du ${bc.toLocaleString('de-DE')} Plasma.`)
      state.res.plasma -= bc
      sMult *= AFTERBURNER_MULT
    }
    const base = {
      owner: uid, ownerName: doc.name, ownerHerd: doc.herdId ?? null, ships, speedMult: sMult,
      hullMult: baseM.hull * heroMult(hero, hxp, 'hull'), attackMult: baseM.attack * heroMult(hero, hxp, 'attack'), shieldMult: baseM.shield, cargoMult: baseM.cargo * heroMult(hero, hxp, 'cargo'), launchAt: now, status: 'outbound' as const,
      returnAt: null, loot: null, reportId: null, mission, ...(hero ? { hero } : {}), ...(boost ? { boosted: true } : {}), ...(songMult !== 1 ? { songMult } : {}),
      ...(formation !== 'ausgewogen' && mission === 'attack' ? { formation } : {}),
      ...(focus !== 'front' && mission === 'attack' ? { focus } : {}),
    }
    let fleet: FleetDoc
    let weeklyNext: WeeklyMine | null = null

    if (mission === 'expedition') {
      const point = expeditionPoint(fleetRef.id, colossusPos(colossus, now))
      const speed = fleetSpeed(ships) * sMult
      const arriveAt = now + Math.round((dist(colossusPos(colossus, now), point) / speed) * HOUR + hours * HOUR)
      fleet = { ...base, target: 'leere', targetKind: 'void', targetName: `Expedition in die Leere (${hours} h)`,
        speed, arriveAt, point, nextAt: arriveAt, hours }
    } else if (mission === 'harvest') {
      if (fromId) throw new HttpsError('invalid-argument', 'Zum Einsammeln starten Flotten am eigenen Koloss.')
      if (fleetCargo(ships, 1) <= 0) throw new HttpsError('invalid-argument', 'Zum Einsammeln brauchst du Schiffe mit Laderaum, z. B. Frachtlarven.')
      const comet = targetId.startsWith('komet-') ? cometAt(now) : null
      const fd = fieldSnap?.data() as FieldDoc | undefined
      if (!(comet && comet.id === targetId) && !(fd && fd.until > now)) throw new HttpsError('failed-precondition', 'Dieses Feld ist verschwunden.')
      const speed = fleetSpeed(ships) * sMult
      const posAt = comet && comet.id === targetId ? (t: number) => cometPos(comet, t) : () => fd!.pos
      const hp = planToField(colossusPos(colossus, now), now, speed, posAt)
      const until = comet && comet.id === targetId ? comet.until : fd!.until
      if (!hp || hp.arriveAt > until) throw new HttpsError('failed-precondition', 'Das Feld ist verschwunden, bevor deine Flotte ankäme. Nimm schnellere Schiffe.')
      fleet = { ...base, target: targetId, targetKind: 'field', targetName: comet && comet.id === targetId ? comet.name : fd!.name,
        speed, arriveAt: hp.arriveAt, point: hp.point, nextAt: hp.arriveAt }
    } else if (isParkT) {
      if (fromId) throw new HttpsError('invalid-argument', 'Zum Parken starten Flotten am eigenen Koloss.')
      const speed = fleetSpeed(ships) * sMult
      const hp = planToField(colossusPos(colossus, now), now, speed, () => parkSpot!)
      if (!hp) throw new HttpsError('failed-precondition', 'Dieser Punkt ist von hier aus nicht erreichbar.')
      fleet = { ...base, target: targetId, targetKind: 'point', targetName: 'Parkposition im All', speed, arriveAt: hp.arriveAt, point: hp.point, nextAt: hp.arriveAt, hours: 0 }
    } else if (isFleetT) {
      if (fromId) throw new HttpsError('invalid-argument', 'Flotten spähst du vom eigenen Koloss aus.')
      if (!tgtFleet || (tgtFleet.status !== 'outbound' && tgtFleet.status !== 'returning')) throw new HttpsError('failed-precondition', 'Diese Flotte ist nicht mehr unterwegs.')
      if (tgtFleet.owner === uid) throw new HttpsError('invalid-argument', 'Das ist deine eigene Flotte.')
      const tHome = (tgtHomeSnap?.data() as Colossus | undefined) ?? null
      const probe = fleetPos(tgtFleet, tHome, now)
      if (probe.hidden) throw new HttpsError('failed-precondition', 'Diese Flotte ist hinter dem Sprungtor und für Drohnen nicht erreichbar.')
      const speed = fleetSpeed(ships) * sMult
      const hp = planToField(colossusPos(colossus, now), now, speed, (t) => fleetPos(tgtFleet, tHome, t).pos)
      if (mission === 'attack') {
        // Abfangen: nur Angriffe, die noch unterwegs sind, auf dich, deine Außenposten oder deine Herde
        if (tgtFleet.status !== 'outbound' || (tgtFleet.mission ?? 'attack') !== 'attack') throw new HttpsError('failed-precondition', 'Abfangen kannst du nur Angriffe, die noch unterwegs sind.')
        const victim = tgtFleet.targetKind === 'player' ? tgtFleet.target : tgtFleet.targetKind === 'outpost' ? parseOutpostId(tgtFleet.target)?.uid ?? null : null
        if (!victim) throw new HttpsError('failed-precondition', 'Abfangen kannst du nur Angriffe auf Kolosse und Außenposten.')
        let mineV = victim === uid
        if (!mineV && doc.herdId) mineV = ((await tx.get(colossusRef(victim))).data() as { herdId?: string | null } | undefined)?.herdId === doc.herdId
        if (!mineV) throw new HttpsError('failed-precondition', 'Abfangen kannst du nur Angriffe auf dich und deine Herde.')
      }
      if (!hp || hp.arriveAt > tgtFleet.nextAt - 20_000) throw new HttpsError('failed-precondition', mission === 'attack' ? 'Die Angreifer schlagen ein, bevor deine Flotte sie erreicht. Nimm schnellere Schiffe oder den Plasma-Nachbrenner.' : 'Die Flotte ist am Ziel, bevor deine Drohnen sie erreichen. Schicke mehr oder schnellere Drohnen.')
      fleet = { ...base, target: targetId, targetKind: 'fleet', targetName: mission === 'attack' ? `Abfangen: Flotte von ${tgtFleet.ownerName}` : `Flotte von ${tgtFleet.ownerName}`, speed, arriveAt: hp.arriveAt, point: hp.point, nextAt: hp.arriveAt }
    } else if (opT) {
      // Außenposten: fester Punkt im Gürtel. Angriff gegen fremde, Besatzung für eigene und Herdenmitglieder.
      if (fromId) throw new HttpsError('invalid-argument', 'Außenposten fliegt man nur vom eigenen Koloss aus an.')
      const od = opOwnerSnap?.data() as (PlayerDoc & { outposts?: Outpost[]; dormant?: string }) | undefined
      const oc = opColSnap?.data() as (Colossus & { protectedUntil?: number; herdId?: string | null }) | undefined
      if (!od || !oc || od.dormant === 'archived' || !od.outposts?.some((x) => x.belt === opT.belt)) throw new HttpsError('not-found', 'Dieser Außenposten existiert nicht mehr.')
      const mineOp = opT.uid === uid
      const sameHerd = !!doc.herdId && oc.herdId === doc.herdId
      if (mission === 'defend') {
        if (!mineOp && !sameHerd) throw new HttpsError('failed-precondition', 'Besatzung stationierst du nur an eigenen Außenposten und an denen deiner Herde.')
      } else {
        if (mineOp) throw new HttpsError('invalid-argument', 'Das ist dein eigener Außenposten.')
        if (sameHerd) throw new HttpsError('failed-precondition', 'Außenposten deiner eigenen Herde kannst du nicht angreifen.')
        if (isCloaked(oc)) throw new HttpsError('failed-precondition', 'Dieser Außenposten liegt im Tarnnebel.')
        if (isShielded(oc, now)) throw new HttpsError('failed-precondition', 'Eine Schildkuppel schützt diesen Außenposten.')
        if ((oc.protectedUntil ?? 0) > now) throw new HttpsError('failed-precondition', 'Dieser Außenposten steht noch unter Neulingsschutz.')
        strengthCheck(opT.uid, od)
      }
      const opPos = outpostPos(opT.uid, opT.belt, system.belts)!
      const speed = fleetSpeed(ships) * sMult
      const hp = planToField(colossusPos(colossus, now), now, speed, () => opPos)
      if (!hp) throw new HttpsError('failed-precondition', 'Der Außenposten ist von hier aus nicht erreichbar.')
      if (leader && hp.arriveAt > leader.arriveAt) throw new HttpsError('failed-precondition', 'Zu langsam: Deine Flotte käme nach dem Einschlag an.')
      fleet = { ...base, target: targetId, targetKind: 'outpost', targetOwner: opT.uid, targetName: `Außenposten von ${od.name}`, speed, arriveAt: hp.arriveAt, point: hp.point, nextAt: hp.arriveAt, ...(mission === 'defend' ? { hours: 0 } : {}) }
      if (leader) Object.assign(fleet, { arriveAt: leader.arriveAt, point: leader.point, nextAt: leader.arriveAt + JOINT_FALLBACK_MS, jointId: joinId })
    } else {
      let target: Colossus
      if (isBoss) {
        if (!isBossAlive(effectiveBoss(bossSnap?.data() as BossState | undefined, now, targetId as BossId))) {
          throw new HttpsError('failed-precondition', `${bossDef!.colossus.name} ruht. Er erwacht bald wieder.`)
        }
        target = bossDef!.colossus
      } else if (wild) {
        const wMax = wildMaxOf((doc as typeof doc & { wildWins?: Record<string, number> }).wildWins)
        const wl = wildEff(wildLevel(wild), wildRingOf(wMax))   // Ab Ring 1 zeigen alle Wale die Stufe + 20 je Ring
        if (mission === 'attack' && !wildUnlocked(wl, wMax)) throw new HttpsError('failed-precondition', `Dieser Wal ist noch gesperrt. Besiege erst einen Wal der Stufe ${wildBelow(wl)}.`)
        const tamed = (await tx.get(wildRef(targetId))).data()?.tamedBy as string | undefined
        if (tamed) throw new HttpsError('failed-precondition', tamed === uid ? 'Das ist deine eigene Kolonie.' : 'Dieser Koloss ist gezähmt und gehört einem anderen Kommandanten.')
        target = wild
      } else if (isSwarm) {
        target = SWARM_COLOSSUS
      } else if (isWeekly) {
        if (state.buildings.nervenzentrum < WEEKLY_MIN_HERZ) throw new HttpsError('failed-precondition', `Den Wochenwal greifst du ab Kolossherz ${WEEKLY_MIN_HERZ} an.`)
        const wk = weekId(now), day = dayOf(now), mineW = (doc as { weekly?: WeeklyMine }).weekly
        if (weeklyTriesLeft(mineW, wk, day) <= 0) throw new HttpsError('failed-precondition', `Heute hast du schon ${WEEKLY_TRIES} Kämpfe gegen den Wochenwal geführt. Morgen geht es weiter.`)
        const same = mineW?.week === wk
        weeklyNext = { week: wk, day, tries: same && mineW!.day === day ? mineW!.tries + 1 : 1, best: same ? mineW!.best : 0, total: same ? mineW!.total : 0 }
        target = weeklyColossus(now)
      } else {
        if (!targetCol?.exists) throw new HttpsError('not-found', 'Ziel nicht gefunden.')
        const t = targetCol.data() as Colossus & { protectedUntil?: number; herdId?: string | null }
        target = t
        if (isCloaked(t)) throw new HttpsError('failed-precondition', 'Dieser Koloss ist im Tarnnebel verschwunden.')
        if (mission === 'attack' && isShielded(t, now)) throw new HttpsError('failed-precondition', 'Eine Schildkuppel schützt diesen Koloss.')
        if (mission === 'attack' && (t.protectedUntil ?? 0) > now) {
          throw new HttpsError('failed-precondition', 'Dieser Koloss steht noch unter Neulingsschutz.')
        }
        if (mission === 'defend') {
          if (!doc.herdId || t.herdId !== doc.herdId) throw new HttpsError('failed-precondition', 'Verstärkung kannst du nur Mitgliedern deiner eigenen Herde schicken.')
        } else if (t.herdId && t.herdId === doc.herdId) {
          throw new HttpsError('failed-precondition', 'Mitglieder deiner eigenen Herde kannst du weder angreifen noch ausspionieren.')
        }
        if (mission === 'attack') strengthCheck(targetId, tgtPlayerSnap?.data() as PlayerDoc | undefined)
      }
      // Start an einer eigenen Kolonie (ab Kolonie-Stufe COLONY_LAUNCH_LEVEL)
      let origin: Colossus = colossus
      if (fromId) {
        const col = (state.colonies ?? []).find((c) => c.id === fromId)
        const wc = wildById.get(fromId)
        if (!col || !wc) throw new HttpsError('failed-precondition', 'Diese Kolonie gehört dir nicht.')
        if (col.level < COLONY_LAUNCH_LEVEL) throw new HttpsError('failed-precondition', `Flotten starten erst ab Kolonie-Stufe ${COLONY_LAUNCH_LEVEL}.`)
        if (fromId === targetId) throw new HttpsError('invalid-argument', 'Start und Ziel sind derselbe Koloss.')
        origin = wc
      }
      // Vorrh-12 liegt hinter dem Sprungtor
      const toVorrh = isVorrhId(targetId)
      const fromVorrh = !!fromId && isVorrhId(fromId)
      if (toVorrh && mission !== 'attack' && mission !== 'scout') throw new HttpsError('invalid-argument', 'Nach Vorrh-12 gehen nur Angriffe und Spionageflüge.')
      if (toVorrh && (state.buildings.warpkern ?? 0) < GATE_WARPKERN) throw new HttpsError('failed-precondition', `Für den Sprung nach Vorrh-12 brauchst du einen Warpkern der Stufe ${GATE_WARPKERN}.`)
      if (fromVorrh && !toVorrh) throw new HttpsError('failed-precondition', 'Von einer Kolonie in Vorrh-12 aus erreichst du nur Ziele in Vorrh-12.')
      const gate = toVorrh && !fromVorrh ? planGateFlight(origin, target, ships, now, sMult) : null
      const myWildMax = wildMaxOf((doc as { wildWins?: Record<string, number> }).wildWins)
      const firstRaid = !toVorrh && !fromId && !leader && isFastStartRaid({ wildMax: myWildMax, targetIsWild: !!wild, mission, tutorialDone: tutorialDone(doc.quests), level: wild ? wildEff(wildLevel(wild), wildRingOf(myWildMax)) : 99 })
      const plan = toVorrh && !fromVorrh ? gate : firstRaid ? planFirstRaid(origin, target, ships, now, sMult) : planFlight(origin, target, ships, now, sMult)
      if (!plan) throw new HttpsError('failed-precondition', 'Ziel ist innerhalb von 48 h nicht erreichbar.')
      if (leader && plan.arriveAt > leader.arriveAt) {
        throw new HttpsError('failed-precondition', `Zu langsam: Deine Flotte käme ${Math.ceil((plan.arriveAt - leader.arriveAt) / 60_000)} min nach dem Einschlag an. Nimm schnellere Schiffe oder starte von näher dran.`)
      }
      fleet = { ...base, target: targetId, targetKind: isBoss ? 'boss' : wild ? 'wild' : isSwarm ? 'swarm' : isWeekly ? 'weekly' : 'player', targetName: target.name, ...(isWeekly ? { wkHerz: state.buildings.nervenzentrum } : {}),
        speed: plan.speed, arriveAt: plan.arriveAt, point: plan.point, nextAt: plan.arriveAt, ...(mission === 'defend' ? { hours } : {}),
        ...(fromId ? { from: colossusPos(origin, now), originId: fromId, originName: origin.name } : {}),
        ...(toVorrh ? { system: 'vorrh' as const, ...(gate ? { gateAt: gate.gateAt, exitAt: gate.exitAt } : {}) } : {}) }
      // Erster Raubzug: der Rückflug (sendHome rechnet mit speedMult) ist genauso schnell wie der Hinflug
      if (firstRaid) { fleet.speedMult = plan.speed / Math.max(1e-9, fleetSpeed(ships)); fleet.firstRaid = true }
      // Angeschlossen: gemeinsamer Einschlag mit der Anführer-Flotte (sie löst den Kampf aus; nextAt ist nur die Rückfallebene)
      if (leader) Object.assign(fleet, { arriveAt: leader.arriveAt, point: leader.point, nextAt: leader.arriveAt + JOINT_FALLBACK_MS, jointId: joinId })
    }

    // Herden-Mutterschiff stärkt Angriffe auf den Urkoloss
    if (isBoss && herd?.mothership?.level) fleet.attackMult = (fleet.attackMult ?? 1) * motherBossMult(herd.mothership.level)
    if (isBoss && bossK) fleet.bossKey = bossK
    // Herden-Alarm: eine Schreibung je Angriff auf ein Herdenmitglied (Spieler oder Außenposten), Größenklasse statt genauer Zahlen
    if (mission === 'attack' && (isPlayer || !!opT) && !isFleetT) {
      if (leader) {
        if (leader.alertHerd) tx.set(alertRef(leader.alertHerd, joinId), { joined: FieldValue.increment(1) }, { merge: true })
      } else {
        const vCol = (isPlayer ? targetCol?.data() : opColSnap?.data()) as { herdId?: string | null } | undefined
        const vName = ((isPlayer ? tgtPlayerSnap?.data() : opOwnerSnap?.data()) as { name?: string } | undefined)?.name ?? '?'
        const vUid = opT ? opT.uid : targetId
        if (vCol?.herdId && vCol.herdId !== doc.herdId) {
          fleet.alertHerd = vCol.herdId
          tx.set(alertRef(vCol.herdId, fleetRef.id), {
            fleetId: fleetRef.id, victim: vUid, victimName: vName, kind: opT ? 'outpost' : 'player', target: targetId, attackerName: doc.name,
            size: alertSize(countUnits(ships)), from: fleet.from ?? colossusPos(colossus, now), point: fleet.point,
            launchAt: now, arriveAt: fleet.arriveAt, joined: 0, intercepted: 0, interceptable: fleet.system !== 'vorrh', createdAt: now,
          })
          alertPush = { herdId: vCol.herdId, victim: vUid, text: opT ? `${vName}s Außenposten wird von ${doc.name} angegriffen.` : `${vName} wird von ${doc.name} angegriffen.` }
        }
      }
    }
    for (const k of SHIP_KEYS) state.ships[k] -= ships[k]
    tx.set(fleetRef, fleet)
    // Herdenangriff ankündigen bzw. Beitritt eintragen (für die Herde sichtbar)
    if (doc.herdId && mission === 'attack' && !isSwarm && !isWeekly && !isFleetT) {
      if (leader) tx.set(raidRef(doc.herdId, joinId), { members: FieldValue.arrayUnion(doc.name), ships: FieldValue.increment(countUnits(ships)) }, { merge: true })
      else tx.set(raidRef(doc.herdId, fleetRef.id), {
        leaderId: fleetRef.id, owner: uid, ownerName: doc.name, target: targetId, targetName: fleet.targetName, targetKind: fleet.targetKind,
        arriveAt: fleet.arriveAt, system: fleet.system ?? null, members: [], ships: countUnits(ships), createdAt: now,
      })
    }
    const update: { [k: string]: object | number | null } = stateFields(state)
    if (weeklyNext) update.weekly = weeklyNext
    // Wer andere Spieler angreift, verliert seinen Neulingsschutz
    // Wer einen Spieler angreift, verliert seine Schildkuppel
    if (mission === 'attack' && (isPlayer || !!opT) && isShielded(colossus, now)) {
      update.shieldUntil = 0
      tx.update(colossusRef(uid), { shieldUntil: 0 })
    }
    // Vergeltung: Das Opfer darf den Angreifer 48 h lang trotz Stärkeschutz angreifen
    if (mission === 'attack' && (isPlayer || !!opT)) {
      const victim = opT ? opT.uid : targetId
      tx.update(playerRef(victim), { [`foes.${uid}`]: now })
      if (myFoes && Object.keys(myFoes).length) update.foes = pruneFoes(myFoes, now)
    }
    if (mission === 'attack' && (isPlayer || !!opT) && (doc.protectedUntil ?? 0) > now) {
      update.protectedUntil = 0
      tx.update(colossusRef(uid), { protectedUntil: 0 })
    }
    tx.update(playerRef(uid), update)
    if (mission === 'defend' && !isParkT && !(opT && opT.uid === uid)) incoming = { uid: opT ? opT.uid : targetId, title: opT ? '🛡 Besatzung für deinen Außenposten' : '🛡 Verstärkung im Anflug', body: `${doc.name} schickt dir Schiffe zur Verteidigung.`, tag: 'defend' }
    if (mission === 'attack' && opT) {
      incoming = { uid: opT.uid, title: '⚠ Außenposten im Visier!', body: `${doc.name} greift deinen Außenposten an.`, tag: 'attack' }
      const hid = (opColSnap?.data() as { herdId?: string | null } | undefined)?.herdId
      if (hid) {
        const at = new Date(fleet.arriveAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })
        herdAlarm = { herdId: hid, text: `⚠ Ein Außenposten von ${(opOwnerSnap?.data() as { name?: string } | undefined)?.name ?? 'der Herde'} wird von ${doc.name} angegriffen. Einschlag um ${at} Uhr.` }
      }
    }
    if (mission === 'attack' && isPlayer) {
      incoming = { uid: targetId, title: '⚠ Angriff im Anflug!', body: `Ein Kommandant greift deinen Koloss an.`, tag: 'attack' }
      const t = targetCol?.data() as (Colossus & { herdId?: string | null }) | undefined
      if (t?.herdId) {
        const at = new Date(fleet.arriveAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })
        herdAlarm = { herdId: t.herdId, text: `⚠ ${t.name}${t.owner ? ` (${t.owner})` : ''} wird von ${doc.name} angegriffen. Einschlag um ${at} Uhr.` }
      }
    }
  })
  if (incoming) await sendPushes([incoming])
  // Herdenwarnung im Chat, damit Verbündete reagieren können
  const alarm = herdAlarm as { herdId: string; text: string } | null   // im Callback gesetzt
  const aPush = alertPush as { herdId: string; victim: string; text: string } | null
  if (aPush) await pushHerdAlert(aPush.herdId, aPush.victim, uid, aPush.text).catch((e) => logger.warn('Herden-Alarm-Push fehlgeschlagen', logErr(e)))
  if (alarm) {
    await herdRef(alarm.herdId).collection('messages').add({ uid: 'system', name: 'Herdenwarnung', text: alarm.text, createdAt: FieldValue.serverTimestamp() })
      .catch((e) => logger.warn('Herdenwarnung fehlgeschlagen', logErr(e)))
  }
  return { ok: true, fleetId: fleetRef.id }
})

function armyOf(s: PlayerState): Army {
  const a: Army = {}
  for (const k of SHIP_KEYS) if (s.ships[k]) a[k] = s.ships[k]
  for (const k of DEFENSE_KEYS) if (s.defense[k]) a[k] = s.defense[k]
  return a
}

const isNpc = (owner: string) => owner.startsWith('npc:')

/** Ereignis „Beutezug“: wilde Kolosse tragen mehr Rohstoffe. */
const boostWild = (r: Resources, t: number): Resources => {
  const m = eventRaidCargoMult(t)
  return m === 1 ? r : { erz: Math.round(r.erz * m), kristall: Math.round(r.kristall * m), plasma: Math.round(r.plasma * m) }
}

/** Rückkehr zum Heimatkoloss planen oder Flotte auflösen. */
function sendHome(tx: Transaction, ref: FirebaseFirestore.DocumentReference, f: FleetDoc, home: Colossus | undefined,
  survivors: Ships, loot: Resources | null, goods: Partial<Goods> | null, reportId: string, extraMs = 0) {
  if (countUnits(survivors) > 0 && home) {
    // Der Kolossgesang „Ruf“ wirkt nur auf dem Hinflug
    const speed = fleetSpeed(survivors) * (f.speedMult ?? 1) / (f.songMult ?? 1)
    // Aus Vorrh-12 geht es zurück durchs Sprungtor
    const gate = f.system === 'vorrh' ? planGateReturn(f.point, home, speed, f.arriveAt) : null
    const returnAt = (gate ? gate.returnAt : planReturn(f.point, home, speed, f.arriveAt)) + extraMs
    tx.update(ref, { status: 'returning', ships: survivors, loot, goods, returnAt, nextAt: returnAt, reportId, ...(gate ? { returnGateAt: gate.returnGateAt + extraMs } : {}) })
  } else {
    tx.delete(ref)
  }
}

/** Abfangkampf im All: eigene Flotte gegen eine anfliegende Angriffsflotte. Überlebende Angreifer fliegen geschwächt weiter. */
async function resolveIntercept(tx: Transaction, ref: FirebaseFirestore.DocumentReference, fleetId: string, f: FleetDoc, out: Push[]) {
  const home = (await tx.get(colossusRef(f.owner))).data() as Colossus | undefined
  const tRef = fleets.doc(f.target.slice(3))
  const tf = (await tx.get(tRef)).data() as FleetDoc | undefined
  if (!tf || tf.status !== 'outbound' || tf.arriveAt < f.arriveAt) {
    const rr = reports.doc()
    tx.set(rr, { kind: 'blocked', participants: [f.owner], createdAt: f.arriveAt, attackerName: f.ownerName, defenderName: f.targetName, targetKind: 'fleet', text: 'Die Angreifer waren schon am Ziel, als deine Flotte ankam.' })
    sendHome(tx, ref, f, home, { ...emptyShips(), ...f.ships }, null, null, rr.id)
    return
  }
  const battle = simulate({ ...f.ships } as Army, { ...tf.ships } as Army, hashSeed(fleetId), {
    attackerHull: f.hullMult, attackerAttack: f.attackMult, attackerShield: f.shieldMult,
    defenderHull: tf.hullMult, defenderAttack: tf.attackMult, defenderShield: tf.shieldMult, noRebuild: true,
  })
  const mineLeft: Ships = emptyShips(), theirLeft: Ships = emptyShips()
  for (const k of SHIP_KEYS) { mineLeft[k] = battle.attackerEnd[k] ?? 0; theirLeft[k] = battle.defenderEnd[k] ?? 0 }
  const wiped = countUnits(theirLeft) === 0
  if (wiped) {
    tx.delete(tRef)
    if (tf.ownerHerd && !tf.jointId) tx.delete(raidRef(tf.ownerHerd, tRef.id))
    if (tf.alertHerd) tx.delete(alertRef(tf.alertHerd, tRef.id))
  } else {
    tx.update(tRef, { ships: theirLeft, intercepted: true })
    // Mehrere Abfangflotten der Herde kämpfen nacheinander gegen den Rest der Angreifer; der Alarm zeigt die neue Größe
    if (tf.alertHerd) tx.set(alertRef(tf.alertHerd, tRef.id), { size: alertSize(countUnits(theirLeft)), intercepted: FieldValue.increment(1) }, { merge: true })
  }
  const victim = tf.targetKind === 'outpost' ? parseOutpostId(tf.target)?.uid ?? null : tf.target
  const npcT = isNpc(tf.owner)
  const reportRef = reports.doc()
  tx.set(reportRef, {
    kind: 'battle', intercept: true,
    participants: [...new Set([f.owner, ...(npcT ? [] : [tf.owner]), ...(victim && victim !== f.owner ? [victim] : [])])],
    createdAt: f.arriveAt, attackerName: f.ownerName, defenderName: `${npcT ? 'Piraten' : 'Flotte von ' + tf.ownerName} (unterwegs zu ${tf.targetName})`,
    targetKind: 'fleet', battle, loot: { erz: 0, kristall: 0, plasma: 0 }, goods: null, boss: null,
    ...(f.hero ? { hero: f.hero } : {}),
  })
  tx.set(playerRef(f.owner), { stats: { battles: FieldValue.increment(1), ...(wiped && countUnits(tf.ships) >= INTERCEPT_STAT_MIN_UNITS ? { intercepts: FieldValue.increment(1) } : {}) } }, { merge: true })
  sendHome(tx, ref, f, home, mineLeft, null, null, reportRef.id)
  const verdict = wiped ? 'Angriff gestoppt' : battle.winner === 'attacker' ? 'Angreifer geschwächt' : 'Abfangen gescheitert'
  out.push({ uid: f.owner, title: `⚔ Abfangkampf: ${verdict}`, body: `Gegen ${npcT ? 'Piraten' : tf.ownerName}`, tag: 'report' })
  if (!npcT) out.push({ uid: tf.owner, title: '💥 Deine Flotte wurde abgefangen', body: `${f.ownerName} hat sie unterwegs gestellt${wiped ? '. Der Angriff ist vorbei.' : '. Die Überlebenden fliegen weiter.'}`, tag: 'report' })
  if (victim && victim !== f.owner && !npcT) out.push({ uid: victim, title: '🛡 Die Herde hat dich geschützt', body: `${f.ownerName} hat einen Angriff auf dich abgefangen.`, tag: 'report' })
}

/** Push an die Herde (außer Opfer und Angreifer): höchstens alle ALERT_PUSH_GAP_MS, nur wer Push eingerichtet hat (Tokens). */
async function pushHerdAlert(herdId: string, victim: string, attacker: string, text: string) {
  const hs = await herdRef(herdId).get()
  const h = hs.data() as { members?: string[]; alertPushAt?: number } | undefined
  const now = Date.now()
  if (!h?.members || now - (h.alertPushAt ?? 0) < ALERT_PUSH_GAP_MS) return
  await herdRef(herdId).update({ alertPushAt: now })
  await sendPushes(h.members.filter((m) => m !== victim && m !== attacker).map((m) => ({ uid: m, title: '🛡 Herde unter Angriff', body: `${text} Öffne die Herde-Ansicht: abfangen oder verstärken.`, tag: 'herdalert' })))
}

/** Spionage auswerten. */
async function resolveScout(tx: Transaction, ref: FirebaseFirestore.DocumentReference, f: FleetDoc, now: number, out: Push[]) {
  const home = (await tx.get(colossusRef(f.owner))).data() as Colossus | undefined
  const me = await loadPlayer(tx, f.owner, now)
  let army: Army = {}
  let res: Resources = { erz: 0, kristall: 0, plasma: 0 }
  let targetScouts = 0
  let extra: Partial<ScoutIntel> = {}
  let defGenes: PlayerState['genes'] | undefined
  let name = f.targetName
  if (f.targetKind === 'wild') {
    const w = wildById.get(f.target)!
    const last = ((await tx.get(wildRef(f.target))).data()?.lastRaidAt as number | undefined) ?? 0
    const sRing = wildRingOf(wildMaxOf((me.doc as { wildWins?: Record<string, number> }).wildWins))
    army = wildDefense(w, sRing); res = boostWild(wildResources(w, last, f.arriveAt, sRing), f.arriveAt)
  } else if (f.targetKind === 'boss') {
    const sk = f.bossKey ?? bossKey(f.target as BossId, (me.doc as { herdId?: string | null }).herdId ?? null, f.owner)
    army = effectiveBoss((await tx.get(bossRefOf(f.target as BossId, sk))).data() as BossState | undefined, now, f.target as BossId).defense
  } else if (f.targetKind === 'fleet') {
    const tf = (await tx.get(fleets.doc(f.target.slice(3)))).data() as FleetDoc | undefined
    if (!tf || (tf.status !== 'outbound' && tf.status !== 'returning')) {
      // Die Flotte ist schon angekommen oder heimgekehrt: Die Drohnen finden nichts mehr
      const rr = reports.doc()
      tx.set(rr, { kind: 'blocked', participants: [f.owner], createdAt: f.arriveAt, attackerName: f.ownerName, defenderName: f.targetName, targetKind: 'fleet', text: 'Die Flotte war schon weg, als die Drohnen ankamen.' })
      sendHome(tx, ref, f, home, emptyShips(), null, null, rr.id)
      return
    }
    army = { ...tf.ships } as Army
    res = { erz: tf.loot?.erz ?? 0, kristall: tf.loot?.kristall ?? 0, plasma: tf.loot?.plasma ?? 0 }
    name = `Flotte von ${tf.ownerName} → ${tf.targetName}`
  } else {
    const d = await loadPlayer(tx, f.target, now)
    name = `${d.colossus.name} (${d.doc.name})`
    // Im Tarnnebel gibt es nichts zu sehen
    if (isCloaked(d.colossus)) targetScouts = 1e9
    else { army = armyOf(d.state); res = d.state.res; targetScouts = d.state.ships.spaeher ?? 0 }
    defGenes = d.state.genes
    extra = { goods: d.state.goods, buildings: d.state.buildings, genes: d.state.genes }
  }
  const level = f.targetKind === 'player'
    ? scoutLevel(Math.floor(f.ships.spaeher * scoutPower(me.state.genes)), Math.floor(targetScouts * scoutPower(defGenes ?? {})))
    : f.targetKind === 'fleet' ? 2 : 3
  const intel: ScoutIntel = { level }
  if (level >= 1) { intel.res = res; if (extra.goods) intel.goods = extra.goods }
  // Spieler: was ein Sieg höchstens einbringt (plunder nimmt höchstens die Hälfte des Ungeschützten)
  if (level >= 1 && f.targetKind === 'player' && extra.buildings) {
    const l = lootableRes(res, extra.buildings)
    intel.loot = { erz: Math.floor(l.erz * 0.5), kristall: Math.floor(l.kristall * 0.5), plasma: Math.floor(l.plasma * 0.5) }
  }
  if (level >= 2) {
    // p8: Zu wenige Späher im Verhältnis zur Abwehr liefern gerundete Spannen; mit sehr vielen Spähern bleibt es exakt
    let shown = army
    if (f.targetKind === 'player') {
      const acc = p8ScoutAccuracy(Math.floor(f.ships.spaeher * scoutPower(me.state.genes)), Math.floor(targetScouts * scoutPower(defGenes ?? {})))
      if (!acc.exact) {
        const fz = p8FuzzArmy(army, acc, `${ref.id}:${f.target}`)
        shown = fz.army
        intel.armyRange = fz.ranges
        intel.fuzz = acc.band
      }
    }
    intel.army = shown
    intel.winChance = estimateWin(me.state.ships, me.state.genes, shown, defGenes)
  }
  if (level >= 3) { if (extra.buildings) intel.buildings = extra.buildings; if (extra.genes) intel.genes = extra.genes }

  const reportRef = reports.doc()
  tx.set(reportRef, {
    kind: 'scout', participants: [f.owner], createdAt: f.arriveAt, attackerName: f.ownerName,
    defenderName: name, targetKind: f.targetKind, target: f.target, intel, scouts: f.ships.spaeher,
  })
  if (f.targetKind === 'player') {
    tx.set(reports.doc(), {
      kind: 'scouted', participants: [f.target], createdAt: f.arriveAt, attackerName: f.ownerName, defenderName: name,
      targetKind: 'player', caught: level === 0, scouts: f.ships.spaeher,
    })
  }
  tx.update(playerRef(f.owner), { daily: bumpDaily(me.doc.daily, now, 'scouts'), 'stats.scouts': FieldValue.increment(1) })
  out.push({ uid: f.owner, title: '🛰 Spionagebericht', body: name, tag: 'report' })
  // Späherdrohnen sind Einwegsonden: Sie vergehen nach dem Bericht (oder werden abgefangen)
  sendHome(tx, ref, f, home, emptyShips(), null, null, reportRef.id)
}

/** Einsammeln an einem Trümmerfeld oder Kometen. */
async function resolveHarvest(tx: Transaction, ref: FirebaseFirestore.DocumentReference, f: FleetDoc, now: number, out: Push[]) {
  const home = (await tx.get(colossusRef(f.owner))).data() as Colossus | undefined
  const fSnap = await tx.get(fieldRef(f.target))
  let field = fSnap.data() as FieldDoc | undefined
  const comet = f.target.startsWith('komet-') ? cometAt(f.arriveAt) : null
  if (!field && comet && comet.id === f.target) {
    field = { kind: 'comet', name: comet.name, pos: f.point, res: { ...COMET_POOL.res }, splitter: COMET_POOL.splitter, createdAt: comet.start, until: comet.until }
  }
  const cargo = fleetCargo({ ...emptyShips(), ...f.ships }, f.cargoMult ?? 1)
  const got = field && field.until > f.arriveAt - 60_000 ? harvest(field.res, cargo) : { erz: 0, kristall: 0, plasma: 0 }
  let goods: Partial<Goods> | null = null
  if (field && fieldValue(got) > 0) {
    const share = fieldValue(got) / Math.max(1, fieldValue(field.res))
    const spl = Math.floor((field.splitter ?? 0) * share)
    if (spl > 0) goods = { splitter: spl }
    const left: FieldDoc = { ...field, res: { erz: field.res.erz - got.erz, kristall: field.res.kristall - got.kristall, plasma: field.res.plasma - got.plasma }, splitter: Math.max(0, (field.splitter ?? 0) - spl) }
    if (fieldValue(left.res) < 100) tx.delete(fieldRef(f.target)); else tx.set(fieldRef(f.target), left)
  }
  if (fieldValue(got) > 0 && (winterStatAt(f.arriveAt) || seasonStatKeysAt(f.arriveAt).length)) tx.set(playerRef(f.owner), { stats: winterLights(f.arriveAt, WINTER_GAIN.harvest) }, { merge: true })
  const reportRef = reports.doc()
  tx.set(reportRef, { kind: 'harvest', participants: [f.owner], createdAt: f.arriveAt, attackerName: f.ownerName, defenderName: f.targetName, targetKind: 'field', loot: got, goods })
  out.push({ uid: f.owner, title: '♻ Eingesammelt', body: `${f.targetName}: ${Math.round(fieldValue(got)).toLocaleString('de-DE')} Rohstoffe`, tag: 'report' })
  sendHome(tx, ref, f, home, { ...emptyShips(), ...f.ships }, got, goods, reportRef.id)
}

/** Verstärkung kommt beim Verbündeten an und bleibt dort stationiert. */
async function arriveDefend(tx: Transaction, ref: FirebaseFirestore.DocumentReference, f: FleetDoc, out: Push[]) {
  if (f.targetKind === 'point') {
    // Geparkt: wartet am Punkt, bis du sie zur?ckrufst (h?chstens 24 Stunden)
    const until = f.arriveAt + PARK_MAX_MS
    tx.update(ref, { status: 'stationed', nextAt: until, returnAt: until })
    out.push({ uid: f.owner, title: '? Flotte geparkt', body: 'Deine Flotte ist am Parkpunkt angekommen und wartet dort.', tag: 'defend' })
    return
  }
  const opT = f.targetKind === 'outpost' ? parseOutpostId(f.target) : null
  if (opT) {
    // Besatzung am Außenposten: bleibt bis zum Rückruf (höchstens 30 Tage)
    const [oSnap, uSnap, hSnap] = await Promise.all([tx.get(playerRef(opT.uid)), tx.get(playerRef(f.owner)), tx.get(colossusRef(f.owner))])
    const od = oSnap.data() as (PlayerDoc & { outposts?: Outpost[]; dormant?: string }) | undefined
    const me = uSnap.data() as PlayerDoc | undefined
    const ok = !!od && od.dormant !== 'archived' && !!od.outposts?.some((x) => x.belt === opT.belt) && (opT.uid === f.owner || (!!me?.herdId && od.herdId === me.herdId))
    if (!ok) { sendHome(tx, ref, f, hSnap.data() as Colossus | undefined, { ...emptyShips(), ...f.ships }, null, null, ''); return }
    const until = f.arriveAt + OUTPOST_GUARD_MS
    tx.update(ref, { status: 'stationed', nextAt: until, returnAt: until })
    if (opT.uid !== f.owner) out.push({ uid: opT.uid, title: '🛡 Besatzung eingetroffen', body: `${f.ownerName} sichert deinen Außenposten.`, tag: 'defend' })
    return
  }
  const [allySnap, ownerSnap, homeSnap] = await Promise.all([tx.get(playerRef(f.target)), tx.get(playerRef(f.owner)), tx.get(colossusRef(f.owner))])
  const ally = allySnap.data() as PlayerDoc | undefined
  const owner = ownerSnap.data() as PlayerDoc | undefined
  if (!ally || !owner?.herdId || ally.herdId !== owner.herdId) {
    // Nicht mehr verbündet: sofort umkehren
    sendHome(tx, ref, f, homeSnap.data() as Colossus | undefined, { ...emptyShips(), ...f.ships }, null, null, '')
    return
  }
  const until = f.arriveAt + (f.hours ?? 2) * HOUR
  tx.update(ref, { status: 'stationed', nextAt: until, returnAt: until })
  tx.set(playerRef(f.owner), { stats: { defends: FieldValue.increment(1) } }, { merge: true })
  out.push({ uid: f.target, title: '🛡 Verstärkung eingetroffen', body: `${f.ownerName} bewacht deinen Koloss ${f.hours ?? 2} h lang.`, tag: 'defend' })
}

/** Wachzeit vorbei oder zurückgerufen: vom aktuellen Ort des Verbündeten heimkehren. */
async function endGuard(tx: Transaction, ref: FirebaseFirestore.DocumentReference, f: FleetDoc, now: number) {
  const [homeSnap, allySnap] = await Promise.all([tx.get(colossusRef(f.owner)), tx.get(colossusRef(f.target))])
  const from = allySnap.exists ? colossusPos(allySnap.data() as Colossus, now) : f.point
  sendHome(tx, ref, { ...f, point: from, arriveAt: now }, homeSnap.data() as Colossus | undefined, { ...emptyShips(), ...f.ships }, null, null, f.reportId ?? '')
}

/** Flotte zurückrufen: stationierte Verstärkung oder eine Flotte auf dem Hinweg (Angriff, Spionage, Expedition). */
export const recallFleet = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.fleetId, 'Die Flotte')
  if (!id) throw new HttpsError('invalid-argument', 'Unbekannte Flotte.')
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const s = await tx.get(fleets.doc(id))
    const f = s.data() as FleetDoc | undefined
    if (!f || f.owner !== uid) throw new HttpsError('not-found', 'Flotte nicht gefunden.')
    if (f.status === 'returning') throw new HttpsError('failed-precondition', 'Die Flotte ist schon auf dem Heimweg.')
    if (f.status === 'outbound' && f.arriveAt <= now) throw new HttpsError('failed-precondition', 'Die Flotte ist schon am Ziel.')
    const doc = (await tx.get(playerRef(uid))).data() as PlayerDoc
    checkSession(doc, req)
    if (f.status === 'stationed') { await endGuard(tx, s.ref, f, now); return }
    if (f.system === 'vorrh') throw new HttpsError('failed-precondition', 'Flotten auf dem Weg durchs Sprungtor lassen sich nicht zurückrufen.')
    // Unterwegs abbrechen: von der aktuellen Position aus umkehren
    const home = (await tx.get(colossusRef(uid))).data() as Colossus | undefined
    if (!home) throw new HttpsError('failed-precondition', 'Kein Heimatkoloss.')
    // Herdenangriff abgesagt: Ankündigung entfernen (angeschlossene Flotten kämpfen dann allein)
    if (f.ownerHerd && !f.jointId) tx.delete(raidRef(f.ownerHerd, id))
    if (f.alertHerd) tx.delete(alertRef(f.alertHerd, id))
    const start = f.from ?? colossusPos(home, f.launchAt)
    const travelEnd = f.mission === 'expedition' ? f.arriveAt - (f.hours ?? 0) * HOUR : f.arriveAt
    const k = Math.min(1, Math.max(0, (now - f.launchAt) / Math.max(1, travelEnd - f.launchAt)))
    const pos = { x: start.x + (f.point.x - start.x) * k, y: start.y + (f.point.y - start.y) * k }
    sendHome(tx, s.ref, { ...f, point: pos, arriveAt: now }, home, { ...emptyShips(), ...f.ships }, null, null, '')
  })
  return { ok: true }
})

/** Flug mit Chronit beschleunigen (1 Chronit je 5 Minuten Restflug). Angriffe auf Spieler sind ausgenommen. */
export const speedUpFleet = onCall(async (req) => {
  const uid = requireAuth(req)
  const id = docIdOf(req.data?.fleetId, 'Die Flotte')
  let paid = 0
  // Herdenangriff: Anführer mit angeschlossenen Flotten darf den gemeinsamen Einschlag nicht verschieben
  const joined = id ? (await fleets.where('jointId', '==', id).count().get()).data().count : 0
  await db.runTransaction(async (tx) => {
    const now = Date.now()
    const s = await tx.get(fleets.doc(id))
    const f = s.data() as FleetDoc | undefined
    if (!f || f.owner !== uid) throw new HttpsError('not-found', 'Flotte nicht gefunden.')
    if (f.status === 'stationed') throw new HttpsError('failed-precondition', 'Stationierte Verstärkungen fliegen gerade nicht.')
    if (f.system === 'vorrh') throw new HttpsError('failed-precondition', 'Den Sprung durchs Tor kann man nicht beschleunigen.')
    if (f.status === 'outbound' && (f.jointId || joined)) throw new HttpsError('failed-precondition', 'Ein Herdenangriff schlägt gemeinsam ein – er lässt sich nicht beschleunigen.')
    if (f.status === 'outbound' && (f.targetKind === 'player' || f.targetKind === 'outpost') && f.mission !== 'defend') {
      throw new HttpsError('failed-precondition', 'Angriffe und Spionage gegen Spieler lassen sich nicht beschleunigen – der Verteidiger braucht seine Vorwarnzeit.')
    }
    const remaining = f.nextAt - now
    if (remaining <= 1000) throw new HttpsError('failed-precondition', 'Die Flotte ist gleich da.')
    const { doc, state } = await loadPlayer(tx, uid, now, req)
    void doc
    paid = chronitCost(remaining)
    if (state.chronit < paid) throw new HttpsError('failed-precondition', `Dafür brauchst du ${paid} Chronit.`)
    state.chronit -= paid
    tx.update(playerRef(uid), stateFields(state))
    if (f.status === 'returning') tx.update(s.ref, { returnAt: now, nextAt: now })
    else tx.update(s.ref, { arriveAt: now, nextAt: now })
  })
  await processFleet(id)
  return { ok: true, paid }
})

/** Ein Ausrüstungsmodul eine Stufe verbessern. */
export const upgradeModule = onCall(async (req) => {
  const uid = requireAuth(req)
  const key = String(req.data?.module ?? '') as ModuleKey
  if (!MODULE_KEYS.includes(key)) throw new HttpsError('invalid-argument', 'Unbekanntes Modul.')
  let written: ReturnType<typeof stateFields> | null = null
  await db.runTransaction(async (tx) => {
    const { state } = await loadPlayer(tx, uid, Date.now(), req)
    const lv = (state.equipment?.[key] ?? 0) + 1
    if (lv > MODULE_MAX) throw new HttpsError('failed-precondition', `${MODULES[key].name} ist voll ausgebaut.`)
    if (state.buildings.werft < moduleWerft(lv)) throw new HttpsError('failed-precondition', `Dafür brauchst du Brutwerft Stufe ${moduleWerft(lv)}.`)
    const miss = moduleResearchMissing(key, lv, state.genes)
    if (miss) throw new HttpsError('failed-precondition', `Erst erforschen: ${GENES[miss.gene as keyof typeof GENES].name} Stufe ${miss.level} (Genom).`)
    const c = moduleCost(lv)
    if (RESOURCE_KEYS.some((k) => state.res[k] < c.res[k]) || state.goods.splitter < c.splitter || state.goods.perlen < c.perlen) {
      throw new HttpsError('failed-precondition', 'Dafür fehlen Rohstoffe, Sternensplitter oder Leerenperlen.')
    }
    for (const k of RESOURCE_KEYS) state.res[k] -= c.res[k]
    state.goods.splitter -= c.splitter; state.goods.perlen -= c.perlen
    state.equipment = { ...(state.equipment ?? {}), [key]: lv }
    written = stateFields(state)
    tx.update(playerRef(uid), written)
  })
  return { ok: true, state: written }
})

/** Expedition auswerten. */
async function resolveExpedition(tx: Transaction, ref: FirebaseFirestore.DocumentReference, fleetId: string, f: FleetDoc, now: number, out: Push[]) {
  const home = (await tx.get(colossusRef(f.owner))).data() as Colossus | undefined
  const attackerDoc = (await tx.get(playerRef(f.owner))).data() as PlayerDoc | undefined
  const o = expeditionOutcome(fleetId, f.ships, f.hours ?? 1)
  let ships: Ships = { ...emptyShips(), ...f.ships }
  let loot: Resources | null = null
  let goods: Partial<Goods> | null = null
  let extraMs = 0
  if (o.kind === 'res') loot = o.res
  if (o.kind === 'goods') goods = o.goods
  if (o.kind === 'ships') for (const [k, n] of Object.entries(o.ships)) ships[k as keyof Ships] += n ?? 0
  if (o.kind === 'pirates') for (const k of SHIP_KEYS) ships[k] = Math.floor(ships[k] * (1 - o.lostShare))
  if (o.kind === 'delay') extraMs = o.extraH * HOUR
  if (o.kind === 'void') ships = emptyShips()

  // Relikt-Fragment aus der Leere (FRAGMENT_CHANCE.expedition, nicht im Strudel)
  const expFrag = o.kind !== 'void' ? rollFragment(fleetId, FRAGMENT_CHANCE.expedition) : null
  if (expFrag) tx.set(playerRef(f.owner), { fragments: { [expFrag]: FieldValue.increment(1) } }, { merge: true })
  const reportRef = reports.doc()
  tx.set(reportRef, {
    kind: 'expedition', participants: [f.owner], createdAt: f.arriveAt, attackerName: f.ownerName,
    defenderName: f.targetName, targetKind: 'void', outcome: o, text: OUTCOME_TEXT[o.kind],
    shipsBefore: f.ships, shipsAfter: ships, hours: f.hours ?? 1, ...(expFrag ? { fragment: expFrag } : {}),
  })
  tx.set(playerRef(f.owner), { stats: { expeditions: FieldValue.increment(1) } }, { merge: true })
  tx.update(playerRef(f.owner), { daily: bumpDaily(attackerDoc?.daily, now, 'expeditions') })
  out.push({ uid: f.owner, title: '🌌 Expedition beendet', body: OUTCOME_TEXT[o.kind], tag: 'report' })
  sendHome(tx, ref, f, home, ships, loot, goods, reportRef.id, extraMs)
}

/** Löst ein fälliges Flottenereignis auf (Kampf, Spionage, Expedition oder Rückkehr). Idempotent. */
async function processFleet(fleetId: string, nested = false) {
  // Erst fällige Abfangflotten auswerten: Sie treffen die Angreifer immer vor deren Einschlag
  if (!nested) {
    const ic = await fleets.where('target', '==', 'fl-' + fleetId).get()
    for (const d of ic.docs) { const x = d.data() as FleetDoc; if (x.status === 'outbound' && x.mission === 'attack' && x.nextAt <= Date.now()) await processFleet(d.id, true) }
  }
  let mine: Push[] = []
  let fameEvents: { key: string; text: string }[] = []
  await db.runTransaction(async (tx) => {
    mine = []; fameEvents = []
    const now = Date.now()
    const fSnap = await tx.get(fleets.doc(fleetId))
    if (!fSnap.exists) return
    const f = fSnap.data() as FleetDoc
    if (f.nextAt > now) return

    if (f.status === 'returning') {
      const { state } = await loadPlayer(tx, f.owner, now)
      for (const k of SHIP_KEYS) state.ships[k] += f.ships[k] ?? 0
      if (f.loot) for (const k of RESOURCE_KEYS) state.res[k] += f.loot[k]   // Beute darf das Lager überschreiten
      if (f.goods) for (const k of GOOD_KEYS) state.goods[k] += f.goods[k] ?? 0
      // Kommandant kommt mit Erfahrung heim
      tx.update(playerRef(f.owner), { ...stateFields(state), ...(f.hero ? { [`heroes.${f.hero}.xp`]: FieldValue.increment(heroXpGain(f)) } : {}) })
      tx.delete(fSnap.ref)
      return
    }
    if (f.status === 'stationed') return endGuard(tx, fSnap.ref, f, now)
    if (f.mission === 'defend') return arriveDefend(tx, fSnap.ref, f, mine)
    if (f.mission === 'scout') return resolveScout(tx, fSnap.ref, f, now, mine)
    if (f.targetKind === 'fleet') return resolveIntercept(tx, fSnap.ref, fleetId, f, mine)
    if (f.mission === 'expedition') return resolveExpedition(tx, fSnap.ref, fleetId, f, now, mine)
    if (f.mission === 'harvest') return resolveHarvest(tx, fSnap.ref, f, now, mine)

    // Ankunft: Kampf
    const npc = isNpc(f.owner)
    const attackerCol = npc ? undefined : (await tx.get(colossusRef(f.owner))).data() as Colossus | undefined
    const attackerDoc = npc ? undefined : (await tx.get(playerRef(f.owner))).data() as PlayerDoc | undefined
    // Herdenangriff: angeschlossene Flotten kämpfen gemeinsam mit dieser Anführer-Flotte
    const members: { ref: FirebaseFirestore.DocumentReference; f: FleetDoc; home?: Colossus }[] = []
    if (!npc && !f.jointId) {
      const mSnap = await tx.get(fleets.where('jointId', '==', fleetId).where('status', '==', 'outbound'))
      for (const d of mSnap.docs) members.push({ ref: d.ref, f: d.data() as FleetDoc })
      for (const m of members) m.home = (await tx.get(colossusRef(m.f.owner))).data() as Colossus | undefined
    }
    const group = [{ ref: fSnap.ref, f, home: attackerCol }, ...members]
    const fv = (x: FleetDoc) => armyValue(x.ships as Army) || 1
    const groupValue = group.reduce((a, x) => a + fv(x.f), 0)
    /** Anteil jedes Kommandanten am Angriff (nach Wert der Flotte) – für Bossschaden. */
    const attackShares: Record<string, number> = {}
    const attackNames: Record<string, string> = {}
    for (const x of group) { attackShares[x.f.owner] = (attackShares[x.f.owner] ?? 0) + fv(x.f) / groupValue; attackNames[x.f.owner] = x.f.ownerName }
    const closeRaid = () => { if (f.ownerHerd && !f.jointId) tx.delete(raidRef(f.ownerHerd, fleetId)); if (f.alertHerd) tx.delete(alertRef(f.alertHerd, fleetId)) }
    /** Kampf fällt aus: alle angeschlossenen Flotten kehren unversehrt heim. */
    const releaseMembers = (reportId: string) => { for (const m of members) sendHome(tx, m.ref, m.f, m.home, { ...emptyShips(), ...m.f.ships }, null, null, reportId) }
    let defenderArmy: Army
    let defenderRes: Resources
    let defenderName = f.targetName
    let applyDefender: (end: Army, rebuilt: Army, loot: Resources, winner: string) => void
    let defenderHull = 1
    let defUid = f.target
let wildInfo: { level: number; repeat: number; soft: boolean; elite?: string } | null = null
    let wildRing = 0
let firstClear: { level: number; chronit: number; splitter: number; perlen: number } | null = null
    let defenderAttack = 1
    let defenderShield = 1
    let towerMods: { defenderTowerHull?: number; defenderTowerAttack?: number; defenderRebuild?: number } = {}
    /** Kolossgesang „Verwirrung“ des Verteidigers schwächt die Angreifer. */
    let songAttack = 1
    /** p8: Formation des Verteidigers (am Spieler gespeichert) und Schadensbonus der Wochen-Schwäche eines Uralten. */
    let p8DefForm: P8Formation = 'ausgewogen'
let k3DefFocus: K3Focus = 'front'
    let p8KindAttack: Partial<Record<UnitKey, number>> | undefined
    let bossNote: Record<string, unknown> | null = null
    let defenderGoods: Partial<Goods> | null = null
    let repaired: Partial<Ships> = {}
    let swarmLoot: Resources | null = null
    /** Vor Plünderung geschützte Vorräte des Verteidigers (Tresorkammer, Deflektorgitter). */
    let safeRes: Resources | null = null
    let fragment: string | null = null
    let gearNote: GearDrop | null = null
    let swarmGoods: Partial<Goods> | null = null
    let guards: { ref: FirebaseFirestore.DocumentReference; f: FleetDoc; after: Partial<Ships> }[] = []

    if (f.targetKind === 'boss') {
      const bid = (isBossId(f.target) ? f.target : 'urkoloss') as BossId
      const bdef = BOSSES[bid]
      const bKey = f.bossKey ?? bossKey(bid, f.ownerHerd ?? null, f.owner)
      const bSnap = await tx.get(bossRefOf(bid, bKey))
      const boss = effectiveBoss(bSnap.data() as BossState | undefined, now, bid)
      const alive = isBossAlive(boss)
      // Gelöschte Konten bekommen keine Beute (set+merge würde halbe Spielerdokumente anlegen). Nur kurz vor dem Fall prüfen, das spart Lesungen.
      let goneIds = new Set<string>()
      if (alive && bossHealth(boss) <= 0.6) {
        const ids = Object.keys(boss.damage).filter((u) => !attackShares[u]).slice(0, 60)
        if (ids.length) goneIds = new Set((await tx.getAll(...ids.map((u) => playerRef(u)))).filter((s) => !s.exists).map((s) => s.id))
      }
      defenderArmy = alive ? { ...boss.defense } : {}
      // p8: Phase nach Lebenskraft zu Beginn des Kampfes, dazu die Schwäche der Woche (+20 % für eine Schiffsart)
      const p8b = p8BossMods(bid, bossHealth(boss), f.arriveAt)
      p8KindAttack = p8b.attackerKindAttack
      if (alive) { defenderHull = p8b.defenderHull; defenderAttack = p8b.defenderAttack }
      defenderRes = { erz: 0, kristall: 0, plasma: 0 }
      defenderName = alive ? `${bdef.colossus.name} (Stufe ${boss.generation + 1})` : `${bdef.colossus.name} (ruht)`
      applyDefender = (end) => {
        if (!alive) return
        const dealt = Math.max(0, armyValue(boss.defense) - armyValue(end))
        const damage = { ...boss.damage }
        const names = { ...boss.names }
        for (const [uid, sh] of Object.entries(attackShares)) { damage[uid] = (damage[uid] ?? 0) + dealt * sh; names[uid] = attackNames[uid] }
        const next: BossState = { ...boss, defense: end, damage, names }
        bossNote = { damage: dealt, healthAfter: bossHealth(next), phase: p8b.phase.phase, phaseName: p8b.phase.name, weak: p8b.weak }
        if (armyValue(end) <= 0) {
          // Erlegt: Belohnung nach Schadensanteil an alle Beteiligten, Urkern für jeden mit ≥ 5 %
          next.killedAt = f.arriveAt
          next.respawnAt = now + bdef.respawnMs
          next.lastKiller = f.ownerName
          // Beute wächst mit der Zahl der Beteiligten (+10 % je weiterem Kommandanten, höchstens +100 %)
          const base = bossReward(boss.generation, bid)
          const crowd = 1 + Math.min(1, 0.1 * Math.max(0, Object.keys(damage).length - 1))
          const pot = { erz: Math.round(base.erz * crowd), kristall: Math.round(base.kristall * crowd), plasma: Math.round(base.plasma * crowd) }
          const total = Object.values(damage).reduce((a, b) => a + b, 0) || 1
          const bonus = bossBonus(boss.generation, bid)
          for (const [uid, dmg] of liveDamagers(damage, goneIds)) {
            const share = dmg / total
            tx.set(playerRef(uid), {
              res: {
                erz: FieldValue.increment(Math.floor(pot.erz * share)),
                kristall: FieldValue.increment(Math.floor(pot.kristall * share)),
                plasma: FieldValue.increment(Math.floor(pot.plasma * share)),
              },
              ...(share >= 0.05 ? { ...(bonus.urkern ? { goods: { urkern: FieldValue.increment(bonus.urkern) } } : {}), chronit: FieldValue.increment(bonus.chronit) } : {}),
            }, { merge: true })
          }
          if (f.ownerHerd) tx.update(herdRef(f.ownerHerd), { bossKills: FieldValue.increment(1) })
          tickerAdd(tx, `🔥 ${bdef.colossus.name} (Stufe ${boss.generation + 1}) ist gefallen! Letzter Schlag: ${f.ownerName}`, f.arriveAt)
          // Neue Leiter (v0.100): eigene Ruhmesschlüssel, die alten Stufen waren schwächer
          fameEvents.push({ key: `boss2-${bid}-g${boss.generation}`, text: `🔥 Erstbezwinger von ${bdef.colossus.name} (Stufe ${boss.generation + 1}): ${Object.keys(damage).map((u) => names[u]).join(', ')}` })
          bossNote = { ...bossNote, killed: true, reward: pot, share: (damage[f.owner] ?? 0) / total, bonus }
        }
        tx.set(bossRefOf(bid, bKey), next)
      }
    } else if (f.targetKind === 'weekly') {
      // Wochenwal: Abwehr nach dem Kolossherz beim Start, Wertung in Prozent zerstörter Abwehr
      const wd = weeklyDef(f.launchAt), wk = weekId(f.launchAt)
      defenderArmy = weeklyArmy(f.launchAt, f.wkHerz ?? WEEKLY_MIN_HERZ)
      defenderRes = { erz: 0, kristall: 0, plasma: 0 }
      defenderName = `${wd.name} (Wochenwal)`
      defenderHull = wd.mods.defenderHull ?? 1; defenderAttack = wd.mods.defenderAttack ?? 1; defenderShield = wd.mods.defenderShield ?? 1
      towerMods = { defenderTowerHull: wd.mods.defenderTowerHull ?? 1 }
      applyDefender = (end) => {
        const pts = weeklyPoints(defenderArmy, end, battle.attackerStart, battle.attackerEnd)
        swarmLoot = weeklyLoot(defenderArmy, end)
        tx.set(worldRef.collection('weekly').doc(wk), { key: wd.key, points: { [f.owner]: FieldValue.increment(pts) }, names: { [f.owner]: f.ownerName } }, { merge: true })
        const mw = (attackerDoc as { weekly?: WeeklyMine } | undefined)?.weekly
        if (mw?.week === wk) tx.set(playerRef(f.owner), { weekly: { total: FieldValue.increment(pts), best: Math.max(mw.best ?? 0, pts) } }, { merge: true })
        if (pts > 0) tx.set(playerRef(f.owner), { stats: { weeklyPoints: FieldValue.increment(pts) } }, { merge: true })
        bossNote = { weekly: true, damage: Math.max(0, armyValue(defenderArmy) - armyValue(end)), healthAfter: 1 - Math.min(100, pts) / 100, points: pts, saved: weeklySaved }
      }
    } else if (f.targetKind === 'swarm') {
      // Piratenschwarm: Welle passend zum eigenen Fortschritt, Belohnung bei Sieg
      const wave = Math.min(SWARM_MAX_WAVES - 1, swarmWins((attackerDoc as PlayerDoc & { swarm?: SwarmProgress })?.swarm, f.arriveAt))
      defenderArmy = swarmArmy(wave)
      defenderRes = { erz: 0, kristall: 0, plasma: 0 }
      defenderName = `Piraten-Mutterschiff · Welle ${wave + 1}`
      applyDefender = (_end, _rebuilt, _loot, winner) => {
        if (winner !== 'attacker') return
        const rw = swarmReward(wave)
        swarmLoot = rw.res
        swarmGoods = { perlen: rw.perlen, ...(rw.urkern ? { urkern: rw.urkern } : {}) }
        tx.set(playerRef(f.owner), { swarm: { day: dayOf(f.arriveAt), wins: wave + 1 }, chronit: FieldValue.increment(rw.chronit), rep: { piraten: FieldValue.increment(REP.swarmWin) } }, { merge: true })
        bossNote = { swarm: true, wave: wave + 1, chronit: rw.chronit } as unknown as Record<string, unknown>
      }
    } else if (f.targetKind === 'wild') {
      const wild = wildById.get(f.target)!
      const wSnap = await tx.get(wildRef(f.target))
      const lastRaidAt = (wSnap.data()?.lastRaidAt as number | undefined) ?? 0
      if (wSnap.data()?.tamedBy) {
        // Inzwischen gezähmt: kein Kampf, Flotte kehrt um
        const rr = reports.doc()
        tx.set(rr, { kind: 'blocked', participants: [...new Set(group.map((x) => x.f.owner))], createdAt: f.arriveAt, attackerName: f.ownerName, defenderName: f.targetName, targetKind: 'wild', text: 'Dieser Koloss wurde inzwischen gezähmt.' })
        sendHome(tx, fSnap.ref, f, attackerCol, { ...emptyShips(), ...f.ships }, null, null, rr.id)
        releaseMembers(rr.id); closeRaid()
        return
      }
      wildRing = wildRingOf(wildMaxOf((attackerDoc as { wildWins?: Record<string, number> } | undefined)?.wildWins))
      defenderArmy = wildDefense(wild, wildRing)
      defenderRes = boostWild(wildResources(wild, lastRaidAt, f.arriveAt, wildRing), f.arriveAt)
      {
        // Wiederkehrer: derselbe Wal am selben Tag wieder angegriffen ist stärker; ab dem 9. Angriff am Tag gibt es nur halbe Beute
        const wd = attackerDoc as (PlayerDoc & { wildHits?: Record<string, WildHit>; wildDay?: WildDay }) | undefined
        const rep = wildRepeatCount(wd?.wildHits?.[f.target], f.arriveAt)
        const soft = wildDayCount(wd?.wildDay, dayOf(f.arriveAt)) >= WILD_DAY_SOFT
        defenderHull = defenderAttack = wildRepeatMult(rep) * wildRingMult(wildEff(wildLevel(wild), wildRing))
        if (soft) defenderRes = { erz: defenderRes.erz * 0.5, kristall: defenderRes.kristall * 0.5, plasma: defenderRes.plasma * 0.5 }
        // Elite-Wal des Tages: zäher oder wütender, aber mit mehrfacher Beute
        // Im Emulator aus, damit die Tests nicht vom Datum abhängen
        const el = process.env.FUNCTIONS_EMULATOR === 'true' ? null : eliteToday(dayOf(f.arriveAt), WILD_IDS).get(f.target) ?? null
        if (el) {
          defenderHull *= el.hull; defenderAttack *= el.attack; defenderShield = el.shield
          defenderRes = { erz: defenderRes.erz * el.loot, kristall: defenderRes.kristall * el.loot, plasma: defenderRes.plasma * el.loot }
        }
        wildInfo = { level: wildEff(wildLevel(wild), wildRing), repeat: rep, soft, ...(el ? { elite: el.id } : {}) }
      }
      applyDefender = (_end, _rebuilt, loot) => {
        const total = defenderRes.erz || 1
        const left = Math.max(0, 1 - loot.erz / total)
        const since = Math.min(f.arriveAt - lastRaidAt, 30 * 24 * 3_600_000)
        tx.set(wildRef(f.target), { lastRaidAt: f.arriveAt - since * left }, { merge: true })
      }
    } else if (f.targetKind === 'outpost') {
      const op = parseOutpostId(f.target)!
      defUid = op.uid
      const oSnap = await tx.get(playerRef(op.uid))
      const od = oSnap.data() as (PlayerDoc & { outposts?: Outpost[]; dormant?: string }) | undefined
      const gSnap = await tx.get(fleets.where('target', '==', f.target).where('status', '==', 'stationed'))
      guards = gSnap.docs.filter((g) => (g.data() as FleetDoc).mission === 'defend').map((g) => ({ ref: g.ref, f: g.data() as FleetDoc, after: {} }))
      let why: string | null = !od || od.dormant === 'archived' || !od.outposts?.some((x) => x.belt === op.belt) ? 'Dieser Außenposten existiert nicht mehr.' : null
      const d = why ? null : await loadPlayer(tx, op.uid, now)
      if (d && isCloaked(d.colossus)) why = 'Das Ziel ist im Tarnnebel verschwunden.'
      else if (d && isShielded(d.colossus, now)) why = 'Die Flotte prallte an einer Schildkuppel ab.'
      if (why || !d) {
        const rr = reports.doc()
        tx.set(rr, { kind: 'blocked', participants: [...new Set(group.map((x) => x.f.owner))], createdAt: f.arriveAt, attackerName: f.ownerName, defenderName: f.targetName, targetKind: 'outpost', text: why ?? 'Ziel nicht erreichbar.' })
        sendHome(tx, fSnap.ref, f, attackerCol, { ...emptyShips(), ...f.ships }, null, null, rr.id)
        releaseMembers(rr.id); closeRaid()
        return
      }
      const o = d.state.outposts!.find((x) => x.belt === op.belt)!
      const resKey = system.belts.find((b) => b.id === op.belt)!.resource
      defenderName = `${f.targetName} · Stufe ${o.level}`
      const baseArmy: Army = { ...outpostBaseDefense(o.level) }
      defenderArmy = { ...baseArmy }
      for (const g of guards) for (const k of SHIP_KEYS) if (g.f.ships[k]) defenderArmy[k] = (defenderArmy[k] ?? 0) + g.f.ships[k]
      defenderRes = { erz: 0, kristall: 0, plasma: 0, [resKey]: o.stock ?? 0 }
      defenderHull = hullMult(d.state.genes) * relicHull(d.state.relics) * equipHull(d.state.equipment) * berufungHull((d.doc as { berufung?: string }).berufung)
      defenderAttack = attackMult(d.state.genes) * equipAttack(d.state.equipment) * specAttack(d.state.spec)
      defenderShield = shieldMult(d.state.genes)
      applyDefender = (end, _rebuilt, loot) => {
        // Verluste: die Wachdrohnen sind kostenlos, nur die stationierten Flotten verlieren Schiffe
        for (const k of SHIP_KEYS) {
          const total = defenderArmy[k] ?? 0, left = end[k] ?? 0
          const r = total ? left / total : 0
          for (const g of guards) g.after[k] = Math.floor((g.f.ships[k] ?? 0) * r)
        }
        for (const g of guards) {
          if (countUnits(g.after)) tx.update(g.ref, { ships: { ...emptyShips(), ...g.after } })
          else tx.delete(g.ref)
        }
        o.stock = Math.max(0, (o.stock ?? 0) - loot[resKey])
        tx.update(playerRef(op.uid), stateFields(d.state))
      }
    } else {
      const d = await loadPlayer(tx, f.target, now)
      // Stationierte Verstärkungen der Herde kämpfen mit
      const gSnap = await tx.get(fleets.where('target', '==', f.target).where('status', '==', 'stationed'))
      guards = gSnap.docs.filter((g) => (g.data() as FleetDoc).mission === 'defend' && !!d.doc.herdId && (g.data() as FleetDoc).ownerHerd === d.doc.herdId).map((g) => ({ ref: g.ref, f: g.data() as FleetDoc, after: {} }))
      if (isCloaked(d.colossus) || isShielded(d.colossus, now)) {
        const why = isCloaked(d.colossus) ? 'Das Ziel ist im Tarnnebel verschwunden.' : 'Die Flotte prallte an einer Schildkuppel ab.'
        const rr = reports.doc()
        tx.set(rr, { kind: 'blocked', participants: [...new Set(group.map((x) => x.f.owner))], createdAt: f.arriveAt, attackerName: f.ownerName, defenderName: f.targetName, targetKind: 'player', text: why })
        if (npc) tx.delete(fSnap.ref)
        else sendHome(tx, fSnap.ref, f, attackerCol, { ...emptyShips(), ...f.ships }, null, null, rr.id)
        releaseMembers(rr.id); closeRaid()
        return
      }
      defenderName = `${d.colossus.name} (${d.doc.name})`
      if (songActive(d.colossus, f.arriveAt, 'wirr')) songAttack = songWirrMult(d.colossus.song)
      const ownArmy = armyOf(d.state)
      defenderArmy = { ...ownArmy }
      for (const g of guards) for (const k of SHIP_KEYS) if (g.f.ships[k]) defenderArmy[k] = (defenderArmy[k] ?? 0) + g.f.ships[k]
      // Tresorkammer und Deflektorgitter: ein Teil der Vorräte ist vor Plünderung geschützt
      defenderRes = lootableRes(d.state.res, d.state.buildings)
      safeRes = { erz: Math.floor(d.state.res.erz - defenderRes.erz), kristall: Math.floor(d.state.res.kristall - defenderRes.kristall), plasma: Math.floor(d.state.res.plasma - defenderRes.plasma) }
      defenderHull = hullMult(d.state.genes) * relicHull(d.state.relics) * equipHull(d.state.equipment) * berufungHull((d.doc as { berufung?: string }).berufung)
      defenderAttack = attackMult(d.state.genes) * equipAttack(d.state.equipment) * specAttack(d.state.spec) * (songActive(d.colossus, f.arriveAt, 'herd') ? songHerdMult(d.colossus.song) : 1)
      defenderShield = shieldMult(d.state.genes)
      towerMods = { defenderTowerHull: towerHullMult(d.state.genes), defenderTowerAttack: towerAttackMult(d.state.genes), defenderRebuild: rebuildBonus(d.state.genes) }
      p8DefForm = p8FormationOf((d.doc as { defFormation?: unknown }).defFormation)
      k3DefFocus = k3FocusOf((d.doc as { defFocus?: unknown }).defFocus)
      applyDefender = (end, rebuilt, loot, winner) => {
        // Heilnest: Reparaturschwärme flicken einen Teil der zerstörten Schiffe
        // Verluste anteilig auf eigene Schiffe und Verstärkungen verteilen
        const ownEnd: Partial<Ships> = {}
        for (const k of SHIP_KEYS) {
          const total = defenderArmy[k] ?? 0, left = end[k] ?? 0
          const r = total ? left / total : 0
          let used = 0
          for (const g of guards) { const n = Math.floor((g.f.ships[k] ?? 0) * r); g.after[k] = n; used += n }
          ownEnd[k] = Math.max(0, left - used)
        }
        for (const g of guards) {
          if (countUnits(g.after)) tx.update(g.ref, { ships: { ...emptyShips(), ...g.after } })
          else tx.delete(g.ref)
        }
        repaired = repairedShips(ownArmy as Partial<Ships>, ownEnd, (d.state.buildings.heilnest ?? 0) + berufungHealLevels((d.doc as { berufung?: string }).berufung))
        for (const k of SHIP_KEYS) d.state.ships[k] = (ownEnd[k] ?? 0) + (repaired[k] ?? 0)
        for (const k of DEFENSE_KEYS) d.state.defense[k] = (end[k] ?? 0) + (rebuilt[k] ?? 0)
        for (const k of RESOURCE_KEYS) d.state.res[k] = Math.max(0, d.state.res[k] - loot[k])
        // Piraten abgewehrt: Kopfgeld und Leerenperlen aus den Wracks
        if (npc && winner !== 'attacker') {
          const bounty = Math.round(armyValue(f.ships) * 0.15)
          d.state.res.erz += bounty; d.state.res.kristall += Math.round(bounty * 0.6)
          const perlen = 1 + (hashSeed(fleetId) % 3)
          d.state.goods.perlen += perlen
          d.state.chronit += 3
          defenderGoods = { perlen }
        }
        tx.update(playerRef(f.target), stateFields(d.state))
      }
    }

    // Vereinte Flotte: Schiffe zusammenlegen, Boni nach Flottenwert gewichten
    const atkShips = emptyShips()
    for (const x of group) for (const k of SHIP_KEYS) atkShips[k] += x.f.ships[k] ?? 0
    const wavg = (get: (x: FleetDoc) => number | undefined) => group.reduce((a, x) => a + (get(x.f) ?? 1) * fv(x.f), 0) / groupValue
    const battle = simulate({ ...atkShips }, defenderArmy, hashSeed(fleetId), {
      attackerHull: wavg((x) => x.hullMult), defenderHull, noRebuild: f.targetKind === 'boss',
      attackerAttack: wavg((x) => x.attackMult) * songAttack, attackerShield: wavg((x) => x.shieldMult), defenderAttack, defenderShield, ...towerMods,
      attackerFormation: p8FormationOf(f.formation), defenderFormation: p8DefForm, attackerFocus: k3FocusOf(f.focus), defenderFocus: k3DefFocus, ...(p8KindAttack ? { attackerKindAttack: p8KindAttack } : {}),
    })
    // Überlebende anteilig auf die Flotten verteilen (Rest an die Anführer-Flotte)
    const groupSurv: Ships[] = group.map(() => emptyShips())
    for (const k of SHIP_KEYS) {
      const total = atkShips[k], left = battle.attackerEnd[k] ?? 0
      let used = 0
      group.forEach((x, i) => { if (i === 0) return; const n = total ? Math.floor((x.f.ships[k] ?? 0) * left / total) : 0; groupSurv[i][k] = n; used += n })
      groupSurv[0][k] = Math.max(0, left - used)
    }
    // Wochenwal: Die Strömung trägt die Hälfte der Wracks heim, der Kampf soll nicht ruinieren
    let weeklySaved = 0
    if (f.targetKind === 'weekly') for (const k of SHIP_KEYS) { const n = Math.floor((atkShips[k] - (battle.attackerEnd[k] ?? 0)) * WEEKLY_SAVE); groupSurv[0][k] += n; weeklySaved += n }
    const survivors = groupSurv[0]
    const raidMult = f.targetKind === 'wild' ? eventRaidCargoMult(f.arriveAt) : 1
    const cargos = group.map((x, i) => fleetCargo(groupSurv[i], x.f.cargoMult ?? 1) * raidMult)
    const cargoAll = cargos.reduce((a, b) => a + b, 0)
    let loot = battle.winner === 'attacker' ? plunder(defenderRes, cargoAll) : { erz: 0, kristall: 0, plasma: 0 }
    const lootTotal = { ...loot }
    // Kolossgesang „Lockung“: jeder Kommandant, der selbst singt, bekommt auf seinen Anteil 25 % mehr
    const lockOf = (i: number) => f.targetKind === 'wild' && battle.winner === 'attacker' && songActive(group[i]?.home, f.arriveAt, 'lock') ? songLockMult(group[i]?.home?.song) : 1
    const lootShare = (i: number): Resources => { const s = (cargoAll ? cargos[i] / cargoAll : i === 0 ? 1 : 0) * lockOf(i); return { erz: Math.floor(lootTotal.erz * s), kristall: Math.floor(lootTotal.kristall * s), plasma: Math.floor(lootTotal.plasma * s) } }
    applyDefender(battle.defenderEnd, battle.defenderRebuilt, loot, battle.winner)
    if (members.length) loot = lootShare(0)
    else if (lockOf(0) > 1) loot = { erz: Math.floor(loot.erz * lockOf(0)), kristall: Math.floor(loot.kristall * lockOf(0)), plasma: Math.floor(loot.plasma * lockOf(0)) }
    if (swarmLoot) loot = swarmLoot   // Schwarm-Belohnung wird nicht vom Laderaum begrenzt
    const songLock = group.some((_, i) => lockOf(i) > 1)

    // Sternensplitter aus besiegten wilden Kolossen
    const won = battle.winner === 'attacker'
    const goods: Partial<Goods> | null = swarmGoods ?? (won && f.targetKind === 'wild' ? { splitter: (1 + (hashSeed(fleetId) % 3)) * eventSplitterMult(f.arriveAt) } : null)

    if (!npc) {
      // Statistik für Missionen
      const bossDealt = (bossNote as { damage?: number } | null)?.damage ?? 0
      const statKey = f.targetKind === 'weekly' ? null : f.targetKind === 'boss' ? (bossDealt > 0 ? 'bossHits' : null) : won ? (f.targetKind === 'wild' ? 'raidsWon' : f.targetKind === 'swarm' ? 'swarmWins' : f.targetKind === 'outpost' ? 'outpostRaids' : 'pvpWon') : null
      tx.set(playerRef(f.owner), {
        stats: { battles: FieldValue.increment(1), ...(statKey ? { [statKey]: FieldValue.increment(1) } : {}), ...(statKey === 'raidsWon' ? winterLights(f.arriveAt, WINTER_GAIN.raid) : {}) },
      }, { merge: true })
      // Relikt-Fragment: FRAGMENT_CHANCE (Raubzug, Piratenschwarm, Elite)
      fragment = won && (f.targetKind === 'wild' || f.targetKind === 'swarm') ? rollFragment(fleetId, f.targetKind === 'swarm' ? FRAGMENT_CHANCE.swarm : wildInfo?.elite ? ELITE_FRAGMENT_CHANCE : FRAGMENT_CHANCE.raid) : null
      if (won && f.targetKind === 'wild') tx.set(playerRef(f.owner), { wildWins: { [wildKey(f.target, wildRing)]: FieldValue.increment(1) }, ...(isVorrhId(f.target) ? { stats: { vorrhRaids: FieldValue.increment(1) }, rep: { sternenfahrer: FieldValue.increment(REP.vorrhWin) } } : {}) }, { merge: true })
      if (f.targetKind === 'wild') {
        const wd = attackerDoc as (PlayerDoc & { wildHits?: Record<string, WildHit>; wildDay?: WildDay; wildWins?: Record<string, number> }) | undefined
        const lv = wildEff(wildLevel(wildById.get(f.target)!), wildRing), day = dayOf(f.arriveAt)
        tx.set(playerRef(f.owner), { wildHits: { [f.target]: { at: f.arriveAt, n: wildRepeatCount(wd?.wildHits?.[f.target], f.arriveAt) + 1 } }, wildDay: { day, n: wildDayCount(wd?.wildDay, day) + 1 } }, { merge: true })
        if (won && lv > wildMaxOf(wd?.wildWins)) {
          const rw = firstClearReward(lv)
          firstClear = { level: lv, ...rw }
          tx.set(playerRef(f.owner), { chronit: FieldValue.increment(rw.chronit), goods: { splitter: FieldValue.increment(rw.splitter), ...(rw.perlen ? { perlen: FieldValue.increment(rw.perlen) } : {}) } }, { merge: true })
        }
      }
      if (fragment) tx.set(playerRef(f.owner), { fragments: { [fragment]: FieldValue.increment(1) } }, { merge: true })
      // Kommandanten-Ausrüstung: Beute aus Raubzügen, Uralten und Piratenschwärmen (nur mit angeworbenem Kommandanten)
      if (won && (f.targetKind === 'wild' || f.targetKind === 'swarm') && Object.keys((attackerDoc as { heroes?: Heroes } | undefined)?.heroes ?? {}).length) gearNote = gearDropWrite(tx, f.owner, attackerDoc, f.targetKind === 'swarm' ? 'swarm' : wildInfo?.elite ? 'ancient' : 'raid', { now: f.arriveAt, power: Math.min(1, (wildInfo?.level ?? 0) / 60) })
      let daily = bumpDaily(attackerDoc?.daily, now, 'battles')
      if (statKey === 'raidsWon') daily = bumpDaily(daily, now, 'raids')
      if (statKey === 'bossHits') daily = bumpDaily(daily, now, 'boss')
      tx.update(playerRef(f.owner), { daily })
      // Sternenruf: gemeinsames Wochenziel
      if (statKey === 'raidsWon') rufBump(tx, f.owner, f.ownerName, 'raids', 1, now)
      if (won && f.targetKind !== 'boss') rufBump(tx, f.owner, f.ownerName, 'loot', Math.round((loot.erz + loot.kristall + loot.plasma) / 100) / 10, now)
      if (f.targetKind === 'boss' && bossDealt > 0) rufBump(tx, f.owner, f.ownerName, 'boss', Math.round(bossDealt / 100) / 10, now)
      // Angeschlossene Kommandanten: Statistik, Zähmungsfortschritt, Sternenruf
      for (const m of members) {
        const o = m.f.owner
        tx.set(playerRef(o), {
          stats: { battles: FieldValue.increment(1), ...(statKey ? { [statKey]: FieldValue.increment(1) } : {}), ...(won && f.targetKind === 'wild' && isVorrhId(f.target) ? { vorrhRaids: FieldValue.increment(1) } : {}), ...(statKey === 'raidsWon' ? winterLights(f.arriveAt, WINTER_GAIN.raid) : {}) },
          ...(won && f.targetKind === 'wild' ? { wildWins: { [wildKey(f.target, wildRing)]: FieldValue.increment(1) } } : {}),
        }, { merge: true })
        if (statKey === 'raidsWon') rufBump(tx, o, m.f.ownerName, 'raids', 1, now)
        if (f.targetKind === 'boss' && bossDealt > 0) rufBump(tx, o, m.f.ownerName, 'boss', Math.round((bossDealt * (attackShares[o] ?? 0)) / 100) / 10, now)
      }
    } else if (!won) {
      tx.set(playerRef(f.target), { stats: { piratesRepelled: FieldValue.increment(1), ...winterLights(f.arriveAt, WINTER_GAIN.pirates) }, rep: { piraten: FieldValue.increment(REP.pirateRepelled) } }, { merge: true })
    }

    // Trümmerfeld: 30 % der zerstörten Schiffe treiben am Kampfort
    if (f.system !== 'vorrh' && f.targetKind !== 'weekly') {
      const shipsOf = (a: Army) => { const s: Partial<Ships> = {}; for (const k of SHIP_KEYS) if (a[k]) s[k] = a[k]; return s }
      const dA = debrisOf(atkShips, battle.attackerEnd as Partial<Ships>)
      const dD = debrisOf(shipsOf(defenderArmy), shipsOf(battle.defenderEnd))
      const deb = { erz: dA.erz + dD.erz, kristall: dA.kristall + dD.kristall, plasma: dA.plasma + dD.plasma }
      if (fieldValue(deb) >= DEBRIS_MIN) {
        tx.set(fieldRef(`d-${fleetId}`), { kind: 'debris', name: `Trümmer bei ${defenderName}`, pos: f.point, res: deb, createdAt: f.arriveAt, until: f.arriveAt + DEBRIS_MS } satisfies FieldDoc)
        if (fieldValue(deb) >= 50_000) tickerAdd(tx, `♻ Großes Trümmerfeld bei ${defenderName}: ${Math.round(fieldValue(deb)).toLocaleString('de-DE')} Rohstoffe`, f.arriveAt)
      }
    }
    const reportRef = reports.doc()
    tx.set(reportRef, {
      kind: 'battle',
      participants: f.targetKind === 'player' || f.targetKind === 'outpost'
        ? [...new Set([...(npc ? [] : [f.owner]), defUid, ...guards.map((g) => g.f.owner), ...members.map((m) => m.f.owner)])]
        : [...new Set([f.owner, ...members.map((m) => m.f.owner)])],
      createdAt: f.arriveAt,
      attackerName: f.ownerName,
      defenderName,
      targetKind: f.targetKind,
      pirates: npc,
      ...(f.hero ? { hero: f.hero } : {}),
      ...(songAttack < 1 ? { song: 'wirr' } : songLock ? { song: 'lock' } : {}),
      ...(wildInfo ? { wild: wildInfo } : {}),
      ...(firstClear ? { firstClear } : {}),
      battle,
      loot,
      ...(safeRes && won && safeRes.erz + safeRes.kristall + safeRes.plasma > 0 ? { safe: safeRes } : {}),
      goods: goods ?? defenderGoods,
      ...(fragment ? { fragment } : {}),
      ...(gearNote ? { gear: gearNote } : {}),
      boss: bossNote,
      ...(f.formation ? { formation: f.formation } : {}),
      ...(p8DefForm !== 'ausgewogen' ? { defFormation: p8DefForm } : {}),
      ...(f.focus ? { focus: f.focus } : {}),
      ...(k3DefFocus !== 'front' ? { defFocus: k3DefFocus } : {}),
      ...(Object.keys(repaired).length ? { repaired } : {}),
      ...(guards.length ? { allies: guards.map((g) => ({ name: g.f.ownerName, before: g.f.ships, after: g.after })) } : {}),
      ...(members.length ? { joint: group.map((x, i) => ({ name: x.f.ownerName, before: x.f.ships, after: groupSurv[i], loot: lootShare(i) })), lootTotal } : {}),
    })

    // v0.105 p7: Herdenduell-Ereignis (nur Schreiben, darf den Kampf nie stören)
    p7DuelEvents(tx, { fleetId, at: f.arriveAt, targetKind: f.targetKind, npc: !!npc, owner: f.owner, ownerHerd: f.ownerHerd ?? null, defUid: defUid ?? null, won, bossDealt: (bossNote as { damage?: number } | null)?.damage ?? 0, parts: [f.owner, ...members.map((m) => m.f.owner)].map((o, i) => ({ uid: o, herd: i === 0 ? (f.ownerHerd ?? null) : (members[i - 1].f.ownerHerd ?? null), share: attackShares[o] ?? 0 })) })
    if (npc) tx.delete(fSnap.ref)   // Piraten verschwinden nach dem Angriff mit ihrer Beute
    else sendHome(tx, fSnap.ref, f, attackerCol, survivors, loot, goods, reportRef.id)
    members.forEach((m, i) => {
      const g2: Partial<Goods> | null = won && f.targetKind === 'wild' ? { splitter: (1 + (hashSeed(m.ref.id) % 3)) * eventSplitterMult(f.arriveAt) } : null
      sendHome(tx, m.ref, m.f, m.home, groupSurv[i + 1], lootShare(i + 1), g2, reportRef.id)
    })
    closeRaid()
    const verdict = won ? 'Sieg' : battle.winner === 'draw' ? 'Unentschieden' : 'Niederlage'
    if (!npc) mine.push({ uid: f.owner, title: `⚔ Kampfbericht: ${verdict}`, body: `Gegen ${defenderName}`, tag: 'report' })
    for (const m of members) mine.push({ uid: m.f.owner, title: `⚔ Herdenangriff: ${verdict}`, body: `Mit ${f.ownerName} gegen ${defenderName}`, tag: 'report' })
    for (const g of guards) mine.push({ uid: g.f.owner, title: '🛡 Deine Verstärkung hat gekämpft', body: `Bei ${defenderName} gegen ${f.ownerName}`, tag: 'report' })
    if (f.targetKind === 'player' || f.targetKind === 'outpost') mine.push({ uid: defUid, title: won ? (f.targetKind === 'outpost' ? '💥 Dein Außenposten wurde geplündert' : '💥 Dein Koloss wurde angegriffen') : '🛡 Angriff abgewehrt!', body: `Angreifer: ${f.ownerName}`, tag: 'report' })
  })
  await sendPushes(mine)
  for (const e of fameEvents) await fameFirst(e.key, e.text)
}

async function processDue(query: FirebaseFirestore.Query) {
  const snap = await query.where('nextAt', '<=', Date.now()).limit(50).get()
  for (const d of snap.docs) {
    try { await processFleet(d.id) } catch (e) { logger.error('Flotte fehlgeschlagen', d.id, logErr(e)) }
  }
  return snap.size
}

/** Bringt den Spielstand auf den aktuellen Zeitpunkt und löst fällige Flotten auf. */
export const sync = onCall(async (req) => {
  const uid = requireAuth(req)
  await processDue(fleets.where('owner', '==', uid))
  await processDue(fleets.where('target', '==', uid))
  await db.runTransaction(async (tx) => {
    const { state, colossus } = await loadPlayer(tx, uid, Date.now(), req)
    tx.update(playerRef(uid), stateFields(state))
    // Kolossherz öffentlich machen: Größe und Aura auf der Karte wachsen mit
    const herz = state.buildings.nervenzentrum
    if ((colossus as Colossus & { herz?: number }).herz !== herz) tx.update(colossusRef(uid), { herz })
  })
  return { ok: true, now: Date.now() }
})

/** Löst jede Minute alle fälligen Flotten auf, auch wenn niemand online ist. */
export const tick = onSchedule({ schedule: 'every 1 minutes', region: 'europe-west3' }, async () => {
  const n = await processDue(fleets)
  if (n) logger.info(`tick: ${n} Flotten verarbeitet`)
  // Abgelaufene Sammelangriffe der Herden starten (eine Abfrage, meist leer)
  await rallySweep().catch((e) => logger.warn('rallySweep fehlgeschlagen', logErr(e)))
})

// ───────── Piraten ─────────

/** Schickt eine Piratenflotte gegen einen Spieler. Gibt false zurück, wenn er (noch) kein Ziel ist. */
export async function spawnPirates(uid: string, force = false, quick = false): Promise<boolean> {
  return db.runTransaction(async (tx) => {
    const now = Date.now()
    const p = await tx.get(playerRef(uid))
    const c = await tx.get(colossusRef(uid))
    if (!p.exists || !c.exists) return false
    const doc = p.data() as PlayerDoc & { lastPirateAt?: number }
    const col = c.data() as Colossus & { protectedUntil?: number }
    // Freiwillige Herausforderung: Die Sperre gilt auch hier in der Transaktion, sonst starten zwei gleichzeitige Aufrufe zwei Flotten
    if (quick && challengeLeftMs(doc.lastPirateAt, now) > 0) return false
    if (!force) {
      if ((col.protectedUntil ?? 0) > now || isShielded(col, now) || isCloaked(col)) return false
      if (!tutorialDone(doc.quests)) return false        // erst nach der Einweisung
      // Ruf bei den Piraten: Tribut macht Überfälle seltener (Legende: gar keine mehr)
      if ((doc.lastPirateAt ?? 0) > now - PIRATE_COOLDOWN * pirateCooldownMult((doc as PlayerDoc & { rep?: Reputation }).rep)) return false
    }
    const army = armyValue(armyOf(doc as PlayerState))
    const builds = Object.values(doc.buildings ?? {}).reduce((a, b) => a + b, 0)
    const ships = pirateFleet(`${uid}:${now}`, army + builds * 1500)
    // Herausgefordert: in 10–15 Minuten da, sonst 1–2 Stunden Vorwarnung
    const arriveAt = now + Math.round((quick ? 10 + Math.random() * 5 : 60 + Math.random() * 60) * 60_000)
    const point = colossusPos(col, arriveAt)
    const len = Math.hypot(point.x, point.y) || 1
    const from = { x: (point.x / len) * 1300, y: (point.y / len) * 1300 }
    const fleet: FleetDoc = {
      owner: PIRATE_OWNER, ownerName: 'Leerenpiraten', ownerHerd: null, target: uid, targetKind: 'player',
      targetName: col.name, ships, speed: fleetSpeed(ships), launchAt: now, arriveAt, point, from,
      status: 'outbound', returnAt: null, loot: null, nextAt: arriveAt, reportId: null, mission: 'attack',
    }
    tx.set(fleets.doc(), fleet)
    tx.update(playerRef(uid), { lastPirateAt: now })
    return true
  }).then(async (ok) => {
    if (ok) await sendPushes([{ uid, title: '☠ Leerenpiraten im Anflug!', body: quick ? 'Einschlag in 10–15 Minuten. Zeig ihnen, wer hier wohnt!' : 'Einschlag in 1–2 Stunden. Bereite deine Abwehr vor.', tag: 'attack' }])
    return ok
  })
}

/** Piraten freiwillig herausfordern (nach der Einweisung, höchstens alle 6 Stunden, auch im Neulingsschutz). */
export const challengePirates = onCall(async (req) => {
  const uid = requireAuth(req)
  const [p, c] = await Promise.all([playerRef(uid).get(), colossusRef(uid).get()])
  const doc = p.data() as (PlayerDoc & { lastPirateAt?: number }) | undefined
  if (!doc || !c.exists) throw new HttpsError('failed-precondition', 'Dein Spielstand wurde nicht gefunden. Lade das Spiel neu oder tritt der Welt zuerst bei.')
  checkSession(doc, req)
  const col = c.data() as Colossus
  if (!tutorialDone(doc.quests)) throw new HttpsError('failed-precondition', 'Schließe zuerst die Einweisung ab.')
  if (isCloaked(col) || isShielded(col, Date.now())) throw new HttpsError('failed-precondition', 'Mit Schildkuppel oder Tarnnebel trauen sich die Piraten nicht heran.')
  const left = challengeLeftMs(doc.lastPirateAt, Date.now())
  if (left > 0) throw new HttpsError('failed-precondition', `Die Piraten sammeln sich noch. Wieder möglich in ${Math.ceil(left / 60_000)} Minuten.`)
  const open = await fleets.where('target', '==', uid).where('owner', '==', PIRATE_OWNER).limit(1).get()
  if (!open.empty) throw new HttpsError('failed-precondition', 'Es sind schon Piraten zu dir unterwegs.')
  return { ok: await spawnPirates(uid, true, true) }
})

/** Alle 30 Minuten: aktive Kommandanten können von Piraten heimgesucht werden (max. 1× pro 20 h). */
export const piratesTick = onSchedule({ schedule: 'every 30 minutes', region: 'europe-west3' }, async () => {
  const since = Date.now() - 2 * 24 * HOUR
  const active = await db.collection('players').where('lastUpdate', '>=', since).limit(300).get()
  let n = 0
  for (const d of active.docs) {
    // Überladene Kolosse locken Piraten doppelt so oft an
    const pd = d.data() as PlayerDoc & { lastPirateAt?: number }
    // Kosten: Wer noch in der Abklingzeit ist oder die Einweisung nicht hinter sich hat, bekommt keine Transaktion (spawnPirates würde ohnehin abbrechen)
    if (pirateCooldownActive(pd.lastPirateAt, PIRATE_COOLDOWN * pirateCooldownMult((pd as PlayerDoc & { rep?: Reputation }).rep), Date.now()) || !tutorialDone(pd.quests)) continue
    const chance = pd.buildings && isOverloaded(pd as PlayerState) ? 0.24 : 0.12
    if (Math.random() > chance) continue
    try { if (await spawnPirates(d.id)) n++ } catch (e) { logger.error('Piraten', logId(d.id), logErr(e)) }
  }
  if (n) logger.info(`piratesTick: ${n} Überfälle`)
})

/** Sonar: fremde Flotten in Reichweite des eigenen Kolosses (ohne Schiffsdetails). */
const sonarCache = new TtlCache<{ ok: true; range: number; contacts: object[] }>(SONAR_CACHE_MS)
export const sonarScan = onCall(async (req) => {
  const uid = requireAuth(req)
  // Kurz zwischenspeichern: Die Abfrage liest bis zu SONAR_MAX_FLEETS Flotten, die App fragt aber alle paar Sekunden
  const cached = sonarCache.get(uid, Date.now())
  if (cached) return cached
  const [pSnap, cSnap] = await Promise.all([playerRef(uid).get(), colossusRef(uid).get()])
  const lv = ((pSnap.data() as PlayerDoc | undefined)?.buildings as Record<string, number> | undefined)?.sonar ?? 0
  if (!lv || !cSnap.exists) return { ok: true, range: 0, contacts: [] }
  const now = Date.now()
  const range = sonarRange(lv) * berufungSonar((pSnap.data() as { berufung?: string } | undefined)?.berufung) * colonySonarMult((pSnap.data() as { colonies?: Colony[] } | undefined)?.colonies)
  const me = colossusPos(cSnap.data() as Colossus, now)
  const snap = await fleets.where('status', 'in', ['outbound', 'returning']).limit(SONAR_MAX_FLEETS).get()
  if (snap.size >= SONAR_MAX_FLEETS) logger.warn(`sonarScan: Obergrenze von ${SONAR_MAX_FLEETS} Flotten erreicht, weiter entfernte Kontakte fehlen`)
  const docs = snap.docs.map((d) => ({ id: d.id, f: d.data() as FleetDoc })).filter(({ f }) => f.owner !== uid && f.target !== uid)
  const owners = [...new Set(docs.map(({ f }) => f.owner).filter((o) => !isNpc(o)))]
  const homes = new Map<string, Colossus>()
  if (owners.length) for (const s of await db.getAll(...owners.map((o) => colossusRef(o)))) if (s.exists) homes.set(s.id, s.data() as Colossus)
  const contacts = []
  for (const { id, f } of docs) {
    const home = homes.get(f.owner) ?? null
    if (!home && !f.from) continue
    const { pos, hidden } = fleetPos(f, home, now)
    if (hidden || dist(pos, me) > range) continue   // hinter dem Sprungtor unsichtbar
    contacts.push({
      id, owner: f.owner, ownerName: f.ownerName, target: f.target, targetKind: f.targetKind, targetName: f.targetName,
      mission: f.mission ?? 'attack', status: f.status, launchAt: f.launchAt, arriveAt: f.arriveAt, returnAt: f.returnAt,
      point: f.point, from: f.from ?? null, nextAt: f.nextAt, speed: f.speed, size: countUnits(f.ships),
      ...(f.system ? { system: f.system, gateAt: f.gateAt ?? null, exitAt: f.exitAt ?? null, returnGateAt: f.returnGateAt ?? null } : {}),
    })
  }
  const out = { ok: true as const, range, contacts }
  sonarCache.set(uid, out, Date.now())
  return out
})
export * from './p7war'
export * from './p7friends'
export * from './p9'
export * from './p9trade'
export * from './k2herd'
