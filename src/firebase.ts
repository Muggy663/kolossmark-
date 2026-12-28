import type { Fleet } from './shared/types'
import type { P9OrderRow } from './shared/p9trade'
import { ref } from 'vue'
import { initializeApp } from 'firebase/app'
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check'
import { getAuth, connectAuthEmulator } from 'firebase/auth'
import { initializeFirestore, connectFirestoreEmulator } from 'firebase/firestore'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'
import { setServerTime } from './clock'
import type { P7DuelStatus, P7Friends } from './p7types'
import { toast } from './toast'
import { t } from './i18n'
import { offlineGate, registerReplay, setReplayReporters, OfflineError } from './p2offline'

// Öffentliche Web-Konfiguration (kein Geheimnis, Zugriff wird über Security Rules geregelt).
export const app = initializeApp({
  apiKey: 'AIzaSyCY8J75upznAhp_UGtWM1-sktcd2Ws-_Cg',
  authDomain: 'kolossmark.firebaseapp.com',
  projectId: 'kolossmark',
  storageBucket: 'kolossmark.firebasestorage.app',
  messagingSenderId: '135941693324',
  appId: '1:135941693324:web:9c019137f8a3c7b8f380a9',
})

// App Check (Schutz vor Bots): nur aktiv, wenn beim Build VITE_APPCHECK_KEY (reCAPTCHA-Enterprise-Websitekey aus Google Cloud „Fraud Defense“) gesetzt ist
const appCheckKey = import.meta.env.VITE_APPCHECK_KEY as string | undefined
let appCheckOn = false
/** Startet App Check (lädt reCAPTCHA, rund 360 KB). Firestore und Functions übernehmen es auch nachträglich.
 *  Muss vor der ersten Firestore- oder Function-Anfrage laufen. Mehrfacher Aufruf ist harmlos. */
export function startAppCheck() {
  if (appCheckOn || !appCheckKey || import.meta.env.MODE === 'emu') return
  appCheckOn = true
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(appCheckKey), isTokenAutoRefreshEnabled: true })
}
/** Merker „war schon angemeldet“: dann App Check sofort, sonst erst, wenn die Startseite steht (v0.99). */
export const SIGNED_KEY = 'km-signed'
try { if (localStorage.getItem(SIGNED_KEY)) startAppCheck() } catch { startAppCheck() }

export const auth = getAuth(app)
// Long-Polling-Erkennung: stabiler in Mobilfunknetzen und nach App-Wechseln
export const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true })

/** Wird nach jeder erfolgreichen Server-Aktion aufgerufen (Spielstand nachladen). */
/** Wird nach jeder erfolgreichen Aktion mit der Server-Antwort aufgerufen. */
export const afterMutation: Array<(data: unknown) => void> = []
const functions = getFunctions(app, 'europe-west3')

// Lokale Entwicklung gegen Emulatoren: `npm run dev:local` (Vite-Modus "emu")
if (import.meta.env.MODE === 'emu') {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
  connectFirestoreEmulator(db, '127.0.0.1', 8080)
  connectFunctionsEmulator(functions, '127.0.0.1', 5001)
}

/** Kennung dieses Browser-Tabs. Nur das zuletzt aktivierte Gerät darf handeln. */
export const SESSION_ID = crypto.randomUUID()
export const DEVICE = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'Handy/Tablet' : 'PC'
/** Wird true, sobald der Server meldet, dass ein anderes Gerät aktiv ist. */
export const sessionLost = ref(false)

/** Callable mit automatischer Sitzungskennung und Serverzeit-Abgleich. */
function fn<Req extends object | void, Res>(name: string) {
  const callable = httpsCallable<Record<string, unknown>, Res>(functions, name)
  const run = async (data?: Req) => {
    const t0 = Date.now()
    try {
      const r = await callable({ ...(data ?? {}), session: SESSION_ID })
      const serverNow = (r.data as { now?: number } | null)?.now
      if (typeof serverNow === 'number') setServerTime(serverNow, t0, Date.now())
      if (name !== 'adminStatus' && name !== 'adminCall' && name !== 'adminListChats' && name !== 'sonarScan' && name !== 'deleteReports') afterMutation.forEach((h) => h(r.data))
      return r
    } catch (e) {
      if (String((e as Error).message).startsWith('SESSION:')) sessionLost.value = true
      throw e
    }
  }
  // Offline (v0.105, p2): sichere Aktionen vormerken, alles andere freundlich ablehnen
  registerReplay(name, run as (d?: unknown) => Promise<unknown>)
  return async (data?: Req) => { offlineGate(name, data); return run(data) }
}
/** p11: Admin-Aktionen laufen gebündelt über die eine Funktion adminCall (weniger Funktionen beim Deploy). */
function adm<Req extends object | void, Res>(action: string) {
  const call = fn<Record<string, unknown>, Res>('adminCall')
  return (data?: Req) => call({ ...((data ?? {}) as Record<string, unknown>), action })
}
setReplayReporters(
  (e) => { failMsg(e) },
  (r) => { if (r.ok) toast('Wieder online', r.ok === 1 ? 'Eine wartende Aktion wurde nachgereicht.' : `${r.ok} wartende Aktionen wurden nachgereicht.`, 'success', 3500) },
)

export const api = {
  joinWorld: fn<{ name: string; colossusName: string; source?: string }, { ok: true }>('joinWorld'),
  claimSession: fn<{ device: string }, { ok: true; now: number; bonus: { streak: number; chronit: number; erz: number; herd?: number } | null; welcome?: { days: number; chronit: number; erz: number; kristall: number; plasma: number } | null; review?: Record<string, number> | null; woke?: 'sleep' | 'archived' | null; catchUp?: { days: number; chronit: number; ships: Record<string, number> | null } | null ; awaySince?: number | null }>('claimSession'),
  donateToHerd: fn<{ res: Record<string, number> }, { ok: true }>('donateToHerd'),
  buyHerdProject: fn<{ project: string }, { ok: true; level: number }>('buyHerdProject'),
  buildMothership: fn<void, { ok: true; level: number }>('buildMothership'),
  grantFromHerd: fn<{ to: string; res: Record<string, number> }, { ok: true }>('grantFromHerd'),
  build: fn<{ building: string }, { ok: true }>('build'),
  research: fn<{ gene: string }, { ok: true }>('research'),
  openRally: fn<{ target: string; hours: number }, { ok: true; rallyId: string }>('openRally'),
  joinRally: fn<{ rallyId: string; ships: Record<string, number> }, { ok: true }>('joinRally'),
  withdrawRally: fn<{ rallyId: string }, { ok: true }>('withdrawRally'),
  cancelRally: fn<{ rallyId: string }, { ok: true }>('cancelRally'),
  launchRally: fn<{ rallyId: string }, { ok: true; launched: boolean; note: string }>('launchRally'),
  herdHelp: fn<void, { ok: true; helped: number; savedMs: number }>('herdHelp'),
  claimHerdGoal: fn<void, { ok: true; chronit: number }>('claimHerdGoal'),
  // v0.105 p7: Herdenduell und Freunde
  p7DuelStatus: fn<void, P7DuelStatus>('p7DuelStatus'),
  p7DuelChallenge: fn<{ target: string }, { ok: true; id: string }>('p7DuelChallenge'),
  p7DuelRespond: fn<{ id: string; pick: number | 'decline' }, { ok: true; start: number }>('p7DuelRespond'),
  p7DuelCancel: fn<{ id: string }, { ok: true }>('p7DuelCancel'),
  p7DuelClaim: fn<{ id: string }, { ok: true; winner: 'a' | 'b' | 'draw' | 'void'; a: number; b: number; mine: number; chronit: number; side: 'a' | 'b' }>('p7DuelClaim'),
  p7FriendsGet: fn<void, P7Friends>('p7FriendsGet'),
  p7FriendRequest: fn<{ q: string }, { ok: true; result: 'sent' | 'friends' }>('p7FriendRequest'),
  p7FriendRespond: fn<{ uid: string; accept: boolean }, { ok: true }>('p7FriendRespond'),
  p7FriendRemove: fn<{ uid: string }, { ok: true }>('p7FriendRemove'),
  p7FriendGift: fn<{ uid: string }, { ok: true; name: string; gift: { erz: number; kristall: number; plasma: number } }>('p7FriendGift'),
  donateMonument: fn<{ res: Record<string, number> }, { ok: true; level: number; ups: number }>('donateMonument'),
  setHerdBanner: fn<{ c: number; c2: number; i: string; p: string }, { ok: true }>('setHerdBanner'),
  pickHerdRole: fn<{ role: string }, { ok: true }>('pickHerdRole'),
  syncHerdRole: fn<void, { ok: true; contrib: number }>('syncHerdRole'),
  claimHerdRole: fn<void, { ok: true; chronit: number }>('claimHerdRole'),
  reactChat: fn<{ msgId: string; emoji: string }, { ok: true }>('reactChat'),
  pinChat: fn<{ msgId: string; pin: boolean }, { ok: true }>('pinChat'),
  // v0.106 k2
  k2Tech: fn<{ key: string; level: number }, { ok: true; level: number; dup: boolean }>('k2Tech'),
  k2Store: fn<{ op: 'deposit' | 'give'; res: Record<string, number>; reqId: string; to?: string }, { ok: true; dup: boolean }>('k2Store'),
  k2Event: fn<{ op: 'add' | 'del' | 'rsvp'; id?: string; v?: string; kind?: string; title?: string; at?: number }, { ok: true }>('k2Event'),
  k2Poll: fn<{ op: 'create' | 'vote' | 'close'; id?: string; choice?: number; q?: string; opts?: string[] }, { ok: true }>('k2Poll'),
  k2Perms: fn<{ perms?: Record<string, string>; recruit?: { uid: string; on: boolean } }, { ok: true }>('k2Perms'),
  k2Recruit: fn<{ on: boolean; lang: string; act: string; goal: string; text: string }, { ok: true }>('k2Recruit'),
  k2Target: fn<{ id?: string; clear?: boolean }, { ok: true }>('k2Target'),
  k2Achieve: fn<void, { ok: true; added: string[] }>('k2Achieve'),
  inviteToHerd: fn<{ name: string }, { ok: true }>('inviteToHerd'),
  answerInvite: fn<{ herdId: string; accept: boolean }, { ok: true }>('answerInvite'),
  registerPush: fn<{ token: string }, { ok: true }>('registerPush'),
  buyShield: fn<{ hours: number }, { ok: true; until: number }>('buyShield'),
  startCloak: fn<void, { ok: true }>('startCloak'),
  endCloak: fn<void, { ok: true }>('endCloak'),
  cancelQueue: fn<{ kind: string; index?: number }, { ok: true }>('cancelQueue'),
  speedUpQueue: fn<{ kind: string }, { ok: true; paid: number }>('speedUpQueue'),
  claimCareer: fn<{ id: string }, { ok: true; tier: number }>('claimCareer'),
  claimQuest: fn<{ id: string }, { ok: true }>('claimQuest'),
  chooseStory: fn<{ chapter: number; key: string }, { ok: true }>('chooseStory'),
  claimDaily: fn<{ id: string }, { ok: true }>('claimDaily'),
  startDive: fn<{ depth?: number; ally?: string }, { ok: true }>('startDive'),
  diveAllies: fn<void, { ok: true; allies: { uid: string; name: string; berufung: string | null; herz: number; pm: number; why: string | null; friend?: boolean }[] }>('diveAllies'),
  claimSeason: fn<{ goal: string }, { ok: true; tier: number; gold: boolean; tierName: string }>('claimSeason'),
  diveAct: fn<{ act?: number; orders?: { card: string; ability: boolean }; auto?: boolean; choice?: string }, { ok: true; won: boolean; over: string | null; gear?: { mats?: Record<string, number>; pieces?: { slot: string; tier: number }[] } | null }>('diveAct'),
  leaveDive: fn<void, { ok: true }>('leaveDive'),
  adminSetTester: fn<{ email: string; on?: boolean }, { ok: true; uid: string }>('adminSetTester'),
  adminStatus: fn<void, { admin: boolean; needsVerify?: boolean }>('adminStatus'),
  adminSpawnPirates: adm<{ uid?: string }, { ok: boolean }>('spawnPirates'),
  rerollDaily: fn<void, { ok: true }>('rerollDaily'),
  trade: fn<{ station: string; from: string; to: string; amount?: number; want?: number }, { ok: true; got: number; paid: number }>('trade'),
  refreshRankings: adm<void, { ok: true; players: number }>('refreshRankings'),
  adminFunnel: adm<void, { total: number; counts: Record<string, number>; rows: { name: string; joinedAt: number; lastAt: number; source: string | null; reached: string; dormant: string | null }[] }>('funnel'),
  adminSetFeedback: adm<{ id: string; status: string; reply?: string }, { ok: true }>('setFeedback'),
  adminDeleteFeedback: adm<{ id: string }, { ok: true }>('deleteFeedback'),
  adminListChats: adm<void, { herds: AdminHerdChat[] }>('listChats'),
  adminDeleteMessage: adm<{ herdId: string; msgId: string }, { ok: true }>('deleteMessage'),
  sync: fn<void, { ok: true; now: number }>('sync'),
  buildUnits: fn<{ unit: string; count: number }, { ok: true }>('buildUnits'),
  createHerd: fn<{ name: string; tag: string; open: boolean; description: string }, { ok: true; herdId: string }>('createHerd'),
  joinHerd: fn<{ herdId: string }, { ok: true; joined: boolean }>('joinHerd'),
  respondHerdRequest: fn<{ herdId: string; uid: string; accept: boolean }, { ok: true }>('respondHerdRequest'),
  leaveHerd: fn<void, { ok: true }>('leaveHerd'),
  kickHerdMember: fn<{ uid: string }, { ok: true }>('kickHerdMember'),
  setHerdRole: fn<{ uid: string; role: string }, { ok: true }>('setHerdRole'),
  updateHerd: fn<{ open?: boolean; description?: string }, { ok: true }>('updateHerd'),
  launchFleet: fn<{ target?: string; ships: Record<string, number>; mission?: 'attack' | 'scout' | 'expedition' | 'defend' | 'harvest'; hours?: number; from?: string; joinFleet?: string; hero?: string; boost?: boolean; formation?: string; focus?: string }, { ok: true; fleetId: string }>('launchFleet'),
  recruitHero: fn<{ hero: string }, { ok: true }>('recruitHero'),
  choosePerk: fn<{ hero: string; tier: number; pick: number }, { ok: true; perk: string }>('choosePerk'),
  setHeroActive: fn<{ hero: string; active: boolean }, { ok: true; at: number }>('setHeroActive'),
  respecPerks: fn<{ hero: string }, { ok: true }>('respecPerks'),
  equipGear: fn<{ hero: string; itemId?: string; slot?: string }, { ok: true }>('equipGear'),
  enhanceGear: fn<{ itemId?: string; hero?: string; slot?: string; steps?: number }, { ok: true; lv: number; tier: number; done: number }>('enhanceGear'),
  forgeGear: fn<{ itemId?: string; hero?: string; slot?: string }, { ok: true; tier: number; name: string }>('forgeGear'),
  salvageGear: fn<{ itemIds: string[] }, { ok: true; got: Record<string, number> }>('salvageGear'),
  recallFleet: fn<{ fleetId: string }, { ok: true }>('recallFleet'),
  deleteMyAccount: fn<{ confirm: string }, { ok: true }>('deleteMyAccount'),
  chooseBerufung: fn<{ berufung: string }, { ok: true; berufung: string }>('chooseBerufung'),
  singSong: fn<{ song: string }, { ok: true; name: string; level: number; count: number }>('singSong'),
  getContent103q7: fn<void, { ok: true; streak: number; claimed: number[]; milestones: { days: number; chronit: number; erz: number; kristall: number }[]; offers: { id: string; text: string; give: Record<string, number>; get: Record<string, number> }[]; bought: string | null; traderBuys: number; zeichenFound: number; zeichenTotal: number }>('getContent103q7'),
  claimStreakMilestone: fn<{ days: number }, { ok: true; days: number }>('claimStreakMilestone'),
  buyTraderOffer: fn<{ id: string }, { ok: true; id: string }>('buyTraderOffer'),
  getSongbook: fn<void, { ok: true; songs: { key: string; learned: boolean; count: number; level: number }[] }>('getSongbook'),
  exportMyData: fn<void, Record<string, unknown>>('exportMyData'),
  speedUpFleet: fn<{ fleetId: string }, { ok: true; paid: number }>('speedUpFleet'),
  deleteReports: fn<{ id?: string; all?: boolean }, { ok: true; removed: number }>('deleteReports'),
  buyBuildSlot: fn<void, { ok: true }>('buyBuildSlot'),
  buyLabSlot: fn<void, { ok: true }>('buyLabSlot'),
  buyFleetSlot: fn<void, { ok: true }>('buyFleetSlot'),
  tameColossus: fn<{ wildId: string }, { ok: true }>('tameColossus'),
  upgradeColony: fn<{ id: string }, { ok: true }>('upgradeColony'),
  releaseColony: fn<{ id: string }, { ok: true }>('releaseColony'),
  buildOutpost: fn<{ belt: string }, { ok: true }>('buildOutpost'),
  upgradeOutpost: fn<{ belt: string }, { ok: true }>('upgradeOutpost'),
  upgradeColonyModule: fn<{ id: string; module: string }, { ok: true }>('upgradeColonyModule'),
  renameColony: fn<{ id: string; name: string }, { ok: true }>('renameColony'),
  adminCostReport: adm<void, CostReport>('costReport'),
  adminAbuseReport: adm<void, AbuseReport>('abuseReport'),
  adminUsage: adm<void, { config: { maintenance: boolean; dailyCallLimit: number; brakeDay: string | null }; days: { day: string; total: number; users: number; calls: Record<string, number> }[] }>('usage'),
  adminConfig: adm<{ maintenance?: boolean; dailyCallLimit?: number; releaseBrake?: boolean }, { ok: true }>('config'),
  adminWipePreview: adm<void, WipePreview>('wipePreview'),
  adminWipeConfig: adm<{ enabled?: boolean }, { ok: true; enabled: boolean; at: number; status: string | null; doneAt: number | null }>('wipeConfig'),
  adminGrant: adm<{ name: string; erz: number; kristall: number; plasma: number; chronit: number; reason?: string }, { ok: true }>('grant'),
  adminTicker: adm<{ text: string }, { ok: true }>('ticker'),
  rebirth: fn<{ confirm: string }, { ok: true; rebirths: number }>('rebirth'),
  setMentor: fn<{ name: string }, { ok: true }>('setMentor'),
  claimMentor: fn<void, { ok: true; chronit: number; res: number }>('claimMentor'),
  suggestMentors: fn<void, { ok: true; list: { name: string; herz: number; free: number }[] }>('suggestMentors'),
  claimReturnPack: fn<void, { ok: true; chronit: number; res: number }>('claimReturnPack'),
  p3NewbieBay: fn<{ action: 'join' | 'check' }, { ok: true; joined?: boolean; left?: boolean; herdId?: string; until?: number }>('p3NewbieBay'),
  setTitle: fn<{ id: string }, { ok: true }>('setTitle'),
  towerFight: fn<{ count: number }, { ok: true; cleared: number[]; floor: number; won: boolean; battle: import('./shared/combat').BattleResult; best: number; reward: { erz: number; kristall: number; plasma: number; chronit: number } }>('towerFight'),
  claimTowerSold: fn<void, { ok: true; erz: number; kristall: number; plasma: number; chronit: number }>('claimTowerSold'),
  claimRuf: fn<{ week: string }, { ok: true; tiers: string[] }>('claimRuf'),
  payTribute: fn<{ erz: number; kristall: number; plasma: number }, { ok: true; gained: number }>('payTribute'),
  replicate: fn<{ from: string; to: string; amount: number }, { ok: true }>('replicate'),
  createOffer: fn<{ give: { key: string; amount: number }; want: { key: string; amount: number }; auction?: { minBid: number; hours: number } | null }, { ok: true; id: string }>('createOffer'),
  bidOffer: fn<{ id: string; amount: number }, { ok: true }>('bidOffer'),
  completeRelic: fn<{ relic: string }, { ok: true }>('completeRelic'),
  swapFragments: fn<{ want: string }, { ok: true; paid: Record<string, number> }>('swapFragments'),
  upgradeRelic: fn<{ relic: string }, { ok: true; level: number; paid: number }>('upgradeRelic'),
  upgradeModule: fn<{ module: string }, { ok: true }>('upgradeModule'),
  queueBuild: fn<{ building: string }, { ok: true }>('queueBuild'),
  p9SetSpec: fn<{ key: string }, { ok: true }>('p9SetSpec'),
  p9NightAdd: fn<{ building: string }, { ok: true }>('p9NightAdd'),
  p9NightRemove: fn<{ index: number }, { ok: true }>('p9NightRemove'),
  p9PushPref: fn<{ storage: boolean }, { ok: true }>('p9PushPref'),
  p9OrderCreate: fn<{ give: { key: string; amount: number }; want: { key: string; amount: number }; nonce: string }, { ok: true; id: string; dup: boolean }>('p9OrderCreate'),
  p9OrderTake: fn<{ id: string }, { ok: true; got: number }>('p9OrderTake'),
  p9OrderCancel: fn<{ id: string }, { ok: true }>('p9OrderCancel'),
  p9OrderList: fn<{ mine?: boolean; limit?: number; after?: { expiresAt: number; id: string } | null }, { ok: true; state?: unknown; returned?: number; orders: P9OrderRow[]; next?: { expiresAt: number; id: string } | null }>('p9OrderList'),
  challengePirates: fn<void, { ok: boolean }>('challengePirates'),
  unqueueBuild: fn<{ index: number }, { ok: true }>('unqueueBuild'),
  acceptOffer: fn<{ id: string }, { ok: true }>('acceptOffer'),
  cancelOffer: fn<{ id: string }, { ok: true }>('cancelOffer'),
  sonarScan: fn<void, { ok: true; range: number; contacts: (Omit<Fleet, 'ships'> & { size: number })[] }>('sonarScan'),
  setDefFormation: fn<{ formation?: string; focus?: string }, { ok: true; formation?: string; focus?: string }>('setDefFormation'),
  claimDailyPuzzle: fn<{ formation?: string }, { ok: boolean; won: boolean; lossShare: number; rewarded: boolean; already: boolean; reward: { erz: number; kristall: number; chronit: number } }>('claimDailyPuzzle'),
  p10StartRound: fn<{ game: string }, { ok: true; seed: number; game: string }>('p10StartRound'),
  claimMinigame: fn<{ score: number; game?: string }, { ok: true; fragment?: string | null; reward: { res: { erz: number; kristall: number; plasma: number }; chronit: number } }>('claimMinigame'),
  submitFeedback: fn<{ category: string; title: string; text: string; version: string; device: string }, { ok: true; id: string }>('submitFeedback'),
  voteFeedback: fn<{ id: string }, { ok: true; voted: boolean }>('voteFeedback'),
}

export interface WipePreview {
  now: number; at: number; enabled: boolean; status: string | null; doneAt: number | null; error: string | null; windowOpen: boolean
  backup: { path: string; bucket: { name: string; ok: boolean; note?: string }; total: number; counts: Record<string, number> }
  reset: { players: number; colossi: number }
  delete: Record<string, number>; deleteTotal: number; keep: string[]; writes: number; estimatedWrites: number
}
export interface CostWeek { week: string; days: number; total: number; maxUsers: number; reads: number; writes: number; eur: { firestore: number; functions: number; total: number }; rows: { fn: string; calls: number; reads: number; writes: number }[]; top: { fn: string; calls: number; reads: number; writes: number }[] }
export interface CostReport { now: CostWeek; prev: CostWeek; note: string }
export interface AbuseReport { at: number; flags: { kind: string; who: string; hash: string; detail: string; level: number }[] }
export interface AdminHerdChat {
  id: string; name: string; tag: string; members: number
  messages: { id: string; uid: string; name: string; text: string; at: number }[]
}

/** Lesbare Fehlermeldung aus Firebase-Fehlern. */
export function errMsg(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e)
  // Erst übersetzen (Schlüssel enthalten das Präfix), dann das Präfix entfernen
  return t(m.replace(/^Firebase: /, '').replace(/\s*\(.*\)\.?$/, '')).replace(/^SESSION ?: /, '')
}

/** Fehler sofort sichtbar machen (Meldung oben), statt nur unten im Fenster, wo man nicht hinscrollt. Gibt den Text zurück. */
export function failMsg(e: unknown): string {
  const m = errMsg(e)
  if (e instanceof OfflineError && e.result !== 'refused') { toast('Offline', m, 'info', 4500); return m } // p2: vorgemerkt, kein Fehler
  toast('⚠ Das hat nicht geklappt', m, 'warn', 6500)
  return m
}
