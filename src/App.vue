<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { requestJump } from './reqJump'
import { onAuthStateChanged, signOut, sendEmailVerification, type User } from 'firebase/auth'
import {
  collection, doc, getDocFromServer, limit, onSnapshot, orderBy, query, where, disableNetwork, enableNetwork, type Unsubscribe,
} from 'firebase/firestore'
import { api, auth, db, errMsg, SESSION_ID, DEVICE, sessionLost, afterMutation, startAppCheck, SIGNED_KEY } from './firebase'
import { APP_VERSION } from './version'
import { t, intlLocale } from './i18n'
import { defineAsyncComponent } from 'vue'
// Spielteile laden erst nach dem Login, die Startseite holt sie im Hintergrund vor (src/preloadGame.ts)
import type StarMapType from './components/StarMap.vue'
// Seltener geöffnete Fenster erst bei Bedarf laden (kleinerer Start)
const CommunityModal = defineAsyncComponent(() => import('./components/CommunityModal.vue'))
import ToastHost from './components/ToastHost.vue'
import P4SpeakerStage from './components/P4SpeakerStage.vue'
import { sceneTestOpen } from './voice'
import P2OfflineBar from './components/P2OfflineBar.vue'
import CelebrateHost from './components/CelebrateHost.vue'
import { celebrate } from './celebrate'
import type { BerufungKey } from './shared/berufung'
import { kolossTier } from './shared/economy'
import { toast } from './toast'
import { FileText, Download, LayoutGrid, GraduationCap, Award, Orbit, Building2, Siren, MessageSquareHeart, Trophy, Volume2, VolumeX, Music, ShieldCheck, MailCheck, CircleHelp, LogOut, Bell, BellOff, Menu, Sparkles, Castle, Waves, House, Sun, ClipboardList, Coffee, UserPlus } from 'lucide-vue-next'
import { notifyOn, notifySupported, enableNotifications, disableNotifications, registerSW, scheduleUpcoming, localNotify, type Upcoming } from './notify'
import { BUILDINGS } from './shared/economy'
import { GENES } from './shared/genome'
import { UNITS, emptyShips } from './shared/units'
import { soundOn, ambientOn, toggleSound, setAmbient } from './sound'
import { saver, setSaver, idleMs } from './powerSaver'
import { tickDelay, countTick } from './r8tick'
import { slowTickDue, shouldPauseSubs, nextPauseCheckIn } from './p1power'
import { logTick } from './p1log'
import { Leaf, Settings } from 'lucide-vue-next'
import { Fish as K1Fish } from 'lucide-vue-next'
import TutorialOverlay from './components/TutorialOverlay.vue'
import P3Hub from './components/P3Hub.vue'
import { p3Away } from './p3state'
const MissionTracker = defineAsyncComponent(() => import('./components/MissionTracker.vue'))
const RankingModal = defineAsyncComponent(() => import('./components/RankingModal.vue'))
const TitlesModal = defineAsyncComponent(() => import('./components/TitlesModal.vue'))
const MentorModal = defineAsyncComponent(() => import('./components/MentorModal.vue'))
import LegalModal from './components/LegalModal.vue'
const AccountModal = defineAsyncComponent(() => import('./components/AccountModal.vue'))
const AdminModal = defineAsyncComponent(() => import('./components/AdminModal.vue'))
const ProtectionModal = defineAsyncComponent(() => import('./components/ProtectionModal.vue'))
import type { DailyState, LoginStreak } from './shared/daily'
import { emptyStats, tutorialDone, type PlayerStats, type QuestContext } from './shared/quests'
import { WINTER_STAT } from './shared/winter'
import { awaySummary, type AwaySummary } from './shared/away'
const AwayModal = defineAsyncComponent(() => import('./components/AwayModal.vue'))
import NotifyAsk from './components/NotifyAsk.vue'
import InstallAsk from './components/InstallAsk.vue'
import { installMode, isPhone, promptInstall } from './install'
import { winterPreviewLights } from './winterView'
import type { SeasonSnap, SeasonGot } from './shared/season'
import type { ZeichenSet } from './shared/walzeichen'
import { tutorial, startTutorial } from './tutorial'
import { effectiveBoss, BOSS_IDS, BOSSES, bossKey, bossInstanceId, type BossState, type BossId } from './shared/boss'
import { generateSystem, WORLD_ID, WORLD_SEED, type Colossus } from './shared/world'
import { resolve, type PlayerState } from './shared/economy'
import { monumentMult } from './shared/p6herd'
import { k2FoerderMult } from './shared/k2herd'
import type { Fleet, Report } from './shared/types'
import type { Herd } from './shared/herds'
import { fmtDur, fmt } from './format'
import { rivalEvents, rivalsPassed } from './shared/rivals'
import { playerScore } from './shared/ranking'
import { gameNow } from './clock'
import { setAwayFrom, herdProjects } from './away'
import { swarmWins, type SwarmProgress } from './shared/swarm'
const StarMap = defineAsyncComponent(() => import('./components/StarMap.vue'))
const VorrhMap = defineAsyncComponent(() => import('./components/VorrhMap.vue'))
import { canInstall, installed, isIos, installApp } from './pwa'
import HarvestPanel, { type MapField } from './components/HarvestPanel.vue'
const OutpostPanel = defineAsyncComponent(() => import('./components/OutpostPanel.vue'))
const FleetPanel = defineAsyncComponent(() => import('./components/FleetPanel.vue'))
import { weeklyTriesLeft, WEEKLY_MIN_HERZ, type WeeklyDoc, type WeeklyMine } from './shared/weekly'
import { weekId } from './shared/sternenruf'
const ParkPanel = defineAsyncComponent(() => import('./components/ParkPanel.vue'))
import type { OutpostPublic } from './shared/outposts'
import TickerBar from './components/TickerBar.vue'
import WipeBanner from './components/WipeBanner.vue'
import type { WipeNotice } from './shared/wipe'
import { isExpert, expertFlag, setExpert } from './onboarding'
import type { HerdRaid } from './shared/raids'
import { activeAlerts, type HerdAlert } from './shared/herdAlerts'
import { herdAlerts } from './herdAlertStore'
import LoginView from './components/LoginView.vue'
import LoadingScreen from './components/LoadingScreen.vue'
import JoinView from './components/JoinView.vue'
const BasePanel = defineAsyncComponent(() => import('./components/BasePanel.vue'))
const AttackPanel = defineAsyncComponent(() => import('./components/AttackPanel.vue'))
const DefendPanel = defineAsyncComponent(() => import('./components/DefendPanel.vue'))
const MiniGame = defineAsyncComponent(() => import('./components/MiniGame.vue'))
import { playsLeft, gameOfDay, type MinigameState } from './shared/minigame'
import { dayOf } from './shared/daily'
const BattleReplay = defineAsyncComponent(() => import('./components/BattleReplay.vue'))
import ResourceHud from './components/ResourceHud.vue'
const TowerModal = defineAsyncComponent(() => import('./components/TowerModal.vue'))
// v0.106.1: Häufige Fenster im Leerlauf vorladen, damit der erste Tipp (z. B. Leerenturm) sofort öffnet statt erst nachzuladen
{
  const pre = () => { void import('./components/TowerModal.vue'); void import('./components/TowerScene.vue'); void import('./components/K1ColonyModal.vue'); void import('./components/DiveModal.vue') }
  const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }
  setTimeout(() => { if (w.requestIdleCallback) w.requestIdleCallback(pre, { timeout: 4000 }); else pre() }, 4000)
}
import { Users } from 'lucide-vue-next'
const P7Friends = defineAsyncComponent(() => import('./components/P7Friends.vue'))
const p7FriendsOpen = ref(false)
// v0.105 p8: Taktik-Fenster (Tagesrätsel, Verteidigungsformation)
const P8Tactics = defineAsyncComponent(() => import('./components/P8Tactics.vue'))
import { Swords as P8Swords } from 'lucide-vue-next'
const p8Open = ref(false)
const DiveModal = defineAsyncComponent(() => import('./components/DiveModal.vue'))
import { initUpdater } from './updater'
import { herzGateOn, DIVE_PUBLIC } from './shared/herzgate'
import { DONATE_URL } from './legal'
import type { DiveState } from './shared/dungeon'
const CityView = defineAsyncComponent(() => import('./components/CityView.vue'))
const GalaxyView = defineAsyncComponent(() => import('./components/GalaxyView.vue'))
import LangPicker from './components/LangPicker.vue'
import { mainView, type MainView } from './view'
import type { QuestNav } from './questNav'
import { myHeroes, busyHeroes } from './heroStore'
import type { HeroKey, Heroes } from './shared/heroes'
import type { BuildingKey } from './shared/economy'
import { soldReady, type TowerState } from './shared/tower'
import { wildMaxOf } from './shared/wild'

type PlayerDoc = PlayerState & {
  wipeEpoch?: number
  swarm?: SwarmProgress
  tower?: TowerState
  wildWins?: Record<string, number>
  wildHits?: Record<string, { at: number; n: number }>
  name: string; colossusId: string; protectedUntil?: number; herdId?: string | null
  session?: { id: string; at: number; device: string } | null
  quests?: string[]
  stats?: Partial<PlayerStats>
  daily?: DailyState | null
  streak?: LoginStreak | null
  shieldCooldownUntil?: number
  /** Sternenruf: höchste abgeholte Stufe je Woche. */
  ruf?: Record<string, number>
  title?: string | null
  joinedAt?: number
  mentorName?: string | null
  mentees?: Record<string, { name: string; paid: number }>
}

const { belts } = generateSystem(WORLD_SEED)
const user = ref<User | null>(null)
const authReady = ref(false)
const player = ref<PlayerDoc | null>(null)
const playerLoaded = ref(false)
const colossi = ref<Colossus[]>([])
const ownFleets = ref<Fleet[]>([])
const incomingDirect = ref<Fleet[]>([])
const incomingOp = ref<Fleet[]>([])   // Flotten zu meinen Außenposten (Angriff oder Besatzung)
const incomingFleets = computed(() => [...incomingDirect.value, ...incomingOp.value])
const reports = ref<Report[]>([])
const replay = ref<Report | null>(null)
const herd = ref<Herd | null>(null)
let unsubHerd: Unsubscribe = () => {}
let unsubRaids: Unsubscribe = () => {}
let unsubAlerts: Unsubscribe = () => {}
/** Offene Herdenangriffe der eigenen Herde. */
const herdRaids = ref<HerdRaid[]>([])
const showBase = ref(true)
const mapRef = ref<InstanceType<typeof StarMapType> | null>(null)
// Auf kleinen Bildschirmen ist immer nur ein großes Fenster offen
const isSmall = () => window.innerWidth <= 760 || window.innerHeight <= 520
/** Handy: Die Stadt hat eine eigene Ansicht, das Basisfenster zeigt sie nicht noch einmal. */
const small = ref(isSmall())
const onResize = () => { small.value = isSmall() }
window.addEventListener('resize', onResize, { passive: true })
let baseBeforeSelect: boolean | null = null
const vorrhOpen = ref(false)
const fields = ref<MapField[]>([])
const pubOutposts = ref<OutpostPublic[]>([])
const isHerdmate = (uid: string) => !!myHerdId.value && (colossi.value.find((c) => c.id === uid) as (Colossus & { herdId?: string | null }) | undefined)?.herdId === myHerdId.value
const ticker = ref<{ text: string; at: number }[]>([])
const wipeNotice = ref<WipeNotice | null>(null)
const vorrhRef = ref<{ clearSelection: () => void } | null>(null)
/** Zielfenster offen: Missionsleiste ausblenden, damit sie nicht unter dem Fenster hervorschaut. */
const hasTarget = ref(false)
function onSelect(c: Colossus | null) {
  // Eigene Kolonie antippen: Kolonie-Fenster statt Zielfenster
  if (c && live.value?.colonies?.some((x) => x.id === c.id)) { k1OpenColonies(c.id); setTimeout(() => mapRef.value?.clearSelection(), 0); return }
  hasTarget.value = !!c
  if (!isSmall()) return
  if (c && baseBeforeSelect === null) { baseBeforeSelect = showBase.value; showBase.value = false }
  else if (!c && baseBeforeSelect !== null) { showBase.value = baseBeforeSelect; baseBeforeSelect = null }
}
const loadError = ref('')
// Ladebildschirm: mindestens kurz sichtbar (kein Aufblitzen), bleibt bis Anmeldung, Spielstand und 3D-Modelle da sind
const assetsReady = ref(false)
const minShown = ref(false)
setTimeout(() => { minShown.value = true }, 700)
const bootDone = ref(false)
watch([authReady, assetsReady, minShown, user, playerLoaded, loadError], () => {
  if (authReady.value && assetsReady.value && minShown.value && (!user.value || playerLoaded.value || !!loadError.value)) bootDone.value = true
}, { immediate: true })
// Wer nie angemeldet war (keine gespeicherte Sitzung), sieht sofort die Startseite. Der Ladebildschirm gehört zum Spielstart.
const hadSession = (() => { try { return Object.keys(localStorage).some((k) => k.startsWith('firebase:authUser:')) } catch { return false } })()
const showLoading = computed(() => (hadSession && !bootDone.value) || (!!user.value && !playerLoaded.value && !loadError.value))
const bootStage = computed<0 | 1 | 2>(() => !authReady.value ? 0 : user.value && !playerLoaded.value ? 1 : 2)
const syncError = ref('')
const now = ref(gameNow())
// v0.105 p1: zweiter, langsamer Takt (15 s, im Sparmodus/Ruhe 30 s) fuer alles, was keine Sekundengenauigkeit braucht (Tag, Woche, Rivalen-Ticker)
const slowNow = ref(now.value)
const community = ref(false)
const ranking = ref(false)
const titlesOpen = ref(false)
const towerOpen = ref(false)
const diveOpen = ref(false)
const baseRef = ref<{ openFor: (b: BuildingKey | null, tab: string) => void } | null>(null)
function setView(v: MainView) { mainView.value = v; mapRef.value?.clearSelection() }
/** Aus der Stadt: Basisfenster mit passender Karte oder passendem Tab öffnen. */
function openFromCity(b: BuildingKey | null, tab: string) {
  showBase.value = true
  setTimeout(() => baseRef.value?.openFor(b, tab), 30)
}
/** Missionen: während der Einweisung immer sichtbar, danach über den Knopf „Missionen“. */
const missionsOpen = ref(false)
const mState = ref({ tut: true, ready: 0 })
function goQuest(nav: QuestNav) {
  if (nav.gate) { vorrhOpen.value = true; return }
  if (nav.tower) { towerOpen.value = true; return }
  if (nav.dive && diveShown.value) { diveOpen.value = true; return }
  if (nav.view) { setView(nav.view); if (isSmall()) showBase.value = false; if (nav.wild) setTimeout(() => mapRef.value?.focusWild?.(), 250); return }
  if (nav.tab) openFromCity(nav.building ?? null, nav.tab)
}
// Kommandanten: Stand aus dem Spielerdokument, unterwegs = in einer eigenen Flotte
watch(() => (player.value as { heroes?: Heroes } | null)?.heroes, (h) => { myHeroes.value = h ?? {} }, { immediate: true, deep: true })
watch(ownFleets, (l) => { busyHeroes.value = l.map((f) => f.hero).filter(Boolean) as HeroKey[] }, { immediate: true })
type DiveDocView = { diveBest?: number; dive?: DiveState | null; diveDay?: { day: string; n: number } | null; marken?: number; tester?: boolean; walzeichen?: ZeichenSet | null }
const diveDoc = computed(() => (player.value ?? {}) as DiveDocView)
const todayKey = computed(() => new Date(slowNow.value + 3_600_000).toISOString().slice(0, 10))
/** Tauchgänge ab Kolossherz 4 (vor der Freigabe nur für Admins und Testkonten). */
const diveShown = computed(() => (DIVE_PUBLIC || isAdmin.value || diveDoc.value.tester === true) && (live.value?.buildings.nervenzentrum ?? 0) >= 4)
const towerShown = computed(() => isExpert(live.value) || (tutDone.value && (live.value?.buildings.werft ?? 0) >= 1))
async function doInstall() {
  if (isIos) { toast('📲 Auf dem iPhone installieren', 'Unten auf „Teilen“ tippen, dann „Zum Home-Bildschirm“. Danach startet Kolossmark wie eine App.', 'info', 9000); return }
  if (await installApp()) toast('📲 Installiert', 'Kolossmark liegt jetzt auf deinem Startbildschirm.', 'success', 4000)
}
const tutDone = computed(() => tutorialDone(player.value?.quests))
/** Freiwillige Spende in neuem Tab öffnen. */
const openDonate = () => window.open(DONATE_URL, '_blank', 'noopener,noreferrer')
const mentorOpen = ref(false)
const moreOpen = ref(false)
// Offenes Menü: Meldungen treten zurück, damit sie die oberen Einträge nicht verdecken
watch(moreOpen, (o) => document.body.classList.toggle('km-menu', o))
const miniOpen = ref(false)
const todayGame = computed(() => gameOfDay(dayOf(slowNow.value)))
const gamesLeft = computed(() => playsLeft((player.value as { minigame?: MinigameState } | null)?.minigame, dayOf(slowNow.value)))
// Menü schließen, wenn außerhalb getippt wird
const onPointerDown = (e: PointerEvent) => {
  if (moreOpen.value && !(e.target as HTMLElement).closest('.tbmore, .morebtn')) moreOpen.value = false
}
window.addEventListener('pointerdown', onPointerDown, { passive: true })
const protOpen = ref(false)
const adminOpen = ref(false)
const isAdmin = ref(false)
const needsVerify = ref(false)
const accountOpen = ref(false)
const settingsOpen = ref(false)
// Kolonie-Fenster (v0.106 k1)
const K1ColonyModal = defineAsyncComponent(() => import('./components/K1ColonyModal.vue'))
const k1Open = ref(false)
const k1Focus = ref<string | null>(null)
const k1Shown = computed(() => !!live.value && ((live.value.buildings.nervenzentrum ?? 0) >= 7 || (live.value.colonies?.length ?? 0) > 0))
function k1OpenColonies(id: string | null = null) { k1Focus.value = id; k1Open.value = true; moreOpen.value = false }
function k1Heart(level: number | null) {
  k1Open.value = false; showBase.value = true
  setTimeout(() => { baseRef.value?.openFor(null, 'bauen'); requestJump({ kind: 'building', key: 'nervenzentrum', ...(level ? { level } : {}) }) }, 60)
}
function k1Map(id: string) { k1Open.value = false; setView('system'); if (isSmall()) showBase.value = false; setTimeout(() => mapRef.value?.focusColony?.(id), 250) }
const k1OnEvent = (e: Event) => k1OpenColonies(String((e as CustomEvent).detail ?? '') || null)
onMounted(() => window.addEventListener('km-colonies', k1OnEvent))
onBeforeUnmount(() => window.removeEventListener('km-colonies', k1OnEvent))
const SettingsModal105 = defineAsyncComponent(() => import('./components/SettingsModal105.vue'))
async function verifyEmail() {
  if (!auth.currentUser) return
  await sendEmailVerification(auth.currentUser)
  toast('📧 Bestätigungs-E-Mail gesendet', 'Klicke auf den Link in der Mail, melde dich danach ab und wieder an.', 'info', 9000)
}
const ALPHA_KEY = 'km-alpha-ack-0.10'
const alphaAck = ref((() => { try { return localStorage.getItem(ALPHA_KEY) === '1' } catch { return false } })())
function ackAlpha(withTutorial = false) {
  try { localStorage.setItem(ALPHA_KEY, '1') } catch { /* privat */ }
  alphaAck.value = true
  if (withTutorial) { showBase.value = true; startTutorial(true) }
}
// Erfahrene Spieler auf einem neuen Gerät: keine Begrüßung „… ist geschlüpft“ und keine Pflicht-Einweisung
watch(() => player.value?.joinedAt, (j) => {
  if (alphaAck.value || j == null) return
  if (Date.now() - j > 24 * 3_600_000) ackAlpha(false)
}, { immediate: true })
const bossRaw = ref<Partial<Record<BossId, BossState>>>({})
// Wochenwal: öffentliche Wertung der laufenden Woche (bei Wochenwechsel neu abonnieren)
const weeklyDoc = ref<WeeklyDoc | null>(null)
const weeklyMine = computed(() => (player.value as { weekly?: WeeklyMine } | null)?.weekly ?? null)
const curWeek = computed(() => weekId(slowNow.value))
const weeklyLeft = computed(() => ((live.value?.buildings.nervenzentrum ?? 0) >= WEEKLY_MIN_HERZ ? weeklyTriesLeft(weeklyMine.value, curWeek.value, dayOf(now.value)) : null))
let unsubWeekly: Unsubscribe = () => {}
function subscribeWeekly() {
  unsubWeekly(); weeklyDoc.value = null
  if (!user.value || subsPaused) return
  unsubWeekly = onSnapshot(doc(db, 'world', WORLD_ID, 'weekly', curWeek.value), (s) => { weeklyDoc.value = s.exists() ? (s.data() as WeeklyDoc) : null }, () => { weeklyDoc.value = null })
}
watch([curWeek, () => user.value?.uid], () => subscribeWeekly())
const tamed = ref<Record<string, { tamedBy: string; tamedName: string }>>({})
/** Wann ein wilder Wal zuletzt überfallen wurde (für den Beute-Tank) und wie weit der Spieler in der Wal-Kette ist. */
const wildRaid = ref<Record<string, number>>({})
const wildMax = computed(() => wildMaxOf(player.value?.wildWins))
/** Gefangene Winterlichter des laufenden Sternenwinters (Lichterstadt in der 3D-Ansicht). */
const winterLightsOf = computed(() => winterPreviewLights() ?? Number((player.value?.stats as Record<string, number> | undefined)?.[WINTER_STAT] ?? 0))
// Alle Urkolosse mit automatischem Wiedererwachen
const bosses = computed(() => Object.fromEntries(BOSS_IDS.map((id) => [id, effectiveBoss(bossRaw.value[id], now.value, id)])) as Record<BossId, BossState>)
const boss = computed(() => bosses.value.urkoloss)

// Ein aktives Gerät pro Konto: beim Laden dieses Gerät aktivieren
const claimed = ref(false)
const awayInfo = ref<AwaySummary | null>(null)
async function claim() {
  try {
    const r = await api.claimSession({ device: DEVICE })
    claimedAt.value = now.value
    claimed.value = true
    const b = r.data.bonus
    const w = r.data.welcome
    p3Away.value = r.data.awaySince ?? null
    // Rückkehr-Bericht: kurz warten, bis die Berichte geladen sind
    if (r.data.awaySince) { const since = r.data.awaySince, at = Date.now(); setTimeout(() => { awayInfo.value = awaySummary(reports.value, player.value?.name ?? '', since, at) }, 2500) }
    // Wochenrückblick
    const rv = r.data.review
    if (rv) {
      const L: Record<string, string> = { raidsWon: 'Raubzüge', pvpWon: 'Siege über Kommandanten', bossHits: 'Angriffe auf Uralte', battles: 'Kämpfe', scouts: 'Spionageflüge', expeditions: 'Expeditionen', trades: 'Handel', piratesRepelled: 'abgewehrte Piraten', defends: 'Verstärkungen', swarmWins: 'Mutterschiff-Wellen', vorrhRaids: 'Siege in Vorrh-12', donated: 'gespendet' }
      const parts = Object.entries(rv).filter(([k]) => L[k]).map(([k, v]) => `${Math.round(v).toLocaleString(intlLocale())} ${t(L[k])}`)
      if (parts.length) toast('📅 Deine Woche', parts.join(' · '), 'info', 10000)
    }
    if (r.data.woke === 'sleep') toast('🌙 Aus dem Winterschlaf erwacht', 'Dein Koloss war im Tarnnebel verborgen. Ein Tag Schutz ist aktiv.', 'epic', 9000)
    else if (r.data.woke === 'archived') toast('📦 Spielstand wiederhergestellt', 'Dein Koloss wurde aus dem Archiv geholt. Drei Tage Schutz sind aktiv.', 'epic', 10000)
    if (w) toast(`🐋 Willkommen zurück, Kommandant!`, `Du warst ${w.days} Tage weg. Die Herde hat an dich gedacht: +${w.chronit} Chronit · +${w.erz.toLocaleString(intlLocale())} Erz · +${w.kristall.toLocaleString(intlLocale())} Kristall · +${w.plasma.toLocaleString(intlLocale())} Plasma`, 'epic', 9000)
    const cu = r.data.catchUp
    if (cu) toast('🌬 Rückenwind für deinen Koloss', `${cu.days} Tage +50 % Produktion und +${cu.chronit} Chronit${cu.ships ? ` · dazu eine kleine Flotte: ${cu.ships.jaeger} Schwarmjäger, ${cu.ships.frachter} Frachtlarven, ${cu.ships.lanze} Lanzenkreuzer` : ''}. Damit kommst du schnell über Kolossherz 4.`, 'epic', 11000)
    // Am allerersten Tag kein „Willkommen zurück“ (die Belohnung wird trotzdem gutgeschrieben)
    if (b && !(b.streak === 1 && Date.now() - (player.value?.joinedAt ?? 0) < 6 * 3_600_000)) toast(b.streak === 1 ? `🔥 Tagesserie: ${b.streak} Tag` : `🔥 Tagesserie: ${b.streak} Tage`, `Willkommen zurück! +${b.chronit} Chronit${b.herd ? ` (davon ${b.herd} vom Resonanzchor)` : ''} · +${b.erz.toLocaleString(intlLocale())} Erz`, 'epic', 6000)
    // Neue Adresse: Wer noch über eine alte Adresse spielt, bekommt einmal pro Sitzung einen Hinweis
    if (/(\.web\.app|\.firebaseapp\.com|\.vercel\.app)$/.test(location.hostname)) toast('🏠 Neue Adresse: kolossmark.de', 'Kolossmark wohnt jetzt unter kolossmark.de. Dein Spielstand ist dort derselbe, du meldest dich nur einmal neu an. Wer das Spiel als App installiert hat, installiert es dort neu.', 'epic', 15000)
    api.adminStatus().then((r) => { isAdmin.value = r.data.admin; needsVerify.value = !!r.data.needsVerify }).catch(() => {})
    sessionLost.value = false
  } catch (e) { syncError.value = errMsg(e) }
}
// Beim Neustart zeigt der Spielstand kurz noch die Sitzung vom letzten Start. Ohne diese Schonfrist blitzte die Sperre „anderes Gerät“ eine Sekunde auf.
const claimedAt = ref(0)
const sessionSeen = ref(false)
watch(() => player.value?.session?.id, (id) => { if (id === SESSION_ID) sessionSeen.value = true }, { immediate: true })
const otherDevice = computed(() => sessionLost.value ||
  (claimed.value && !!player.value?.session && player.value.session.id !== SESSION_ID && (sessionSeen.value || now.value - claimedAt.value > 8000)))

let unsubs: Unsubscribe[] = []
let claiming = false
const stopListeners = () => { unsubs.forEach((u) => u()); unsubs = [] }

// App Check vor der ersten Firestore-Anfrage starten und merken, dass dieses Gerät angemeldet war
const stopAuth = onAuthStateChanged(auth, (u) => {
  if (u) { startAppCheck(); try { localStorage.setItem(SIGNED_KEY, '1') } catch { /* privat */ } } else { try { localStorage.removeItem(SIGNED_KEY) } catch { /* privat */ } }
  user.value = u; authReady.value = true
})

watch(user, (u) => {
  stopListeners()
  player.value = null
  playerLoaded.value = false
  colossi.value = []; ownFleets.value = []; incomingDirect.value = []; incomingOp.value = []; reports.value = []
  claimed.value = false
  if (u) subscribe(u)
})

/** Spielstand direkt vom Server holen (falls die Live-Verbindung hängt). */
/**
 * Übernimmt einen Spielstand nur, wenn er nicht älter ist als der angezeigte.
 * Verhindert, dass ein verspäteter Snapshot aus dem Cache einen gerade gestarteten Bau wieder ausblendet.
 */
function acceptPlayer(next: PlayerDoc) {
  const cur = player.value
  // Neues Zeitalter (Wipe): Der Spielstand wurde serverseitig zurückgesetzt, also die App frisch laden
  if (cur && (cur.wipeEpoch ?? 0) !== (next.wipeEpoch ?? 0)) { location.reload(); return }
  if (cur && (next.lastUpdate ?? 0) < (cur.lastUpdate ?? 0)) return
  player.value = next
}
async function refreshPlayer() {
  const u = user.value
  if (!u) return
  try {
    const s = await getDocFromServer(doc(db, 'players', u.uid))
    if (s.exists()) acceptPlayer(s.data() as PlayerDoc)
  } catch { /* offline */ }
}
afterMutation.push((data) => {
  // Neuen Stand aus der Antwort sofort anzeigen, danach zur Sicherheit vom Server nachladen
  const st = (data as { state?: Partial<PlayerDoc> | null } | null)?.state
  if (st && player.value) acceptPlayer({ ...player.value, ...st } as PlayerDoc)
  void refreshPlayer()
})

// Nach Rückkehr in die App (Handy): Verbindungen neu aufbauen.
// Im Standby friert das Handy die Seite ein; die Live-Verbindung zu Firestore ist danach oft tot, ohne dass sie es merkt.
// Kurz weg: Netzwerk hart neu verbinden und alle Abos neu starten. Lange weg (ab 10 Minuten): ganze App frisch laden.
let hiddenAt = 0
let resuming = false
// v0.105 p1: Abos bei verstecktem Tab pausieren (3 min mit aktivem Push, sonst 10 min). subEpoch startet die Uralten-Abos neu.
let subsPaused = false
let pauseTimer = 0
const subEpoch = ref(0)
const LONG_AWAY_MS = 10 * 60_000
const appBusy = () => (diveDoc.value.dive?.over == null && !!diveDoc.value.dive && (diveDoc.value.dive.until ?? 0) > Date.now()) || !!replay.value
async function resume(awayMs: number) {
  const u = user.value
  if (!u || resuming) return
  if (awayMs >= LONG_AWAY_MS && !appBusy()) { location.reload(); return }
  // Kurz weg (unter 20 s): Die Live-Verbindung lebt fast immer noch. Nur Spielstand und Uhr auffrischen, keine Abos neu aufbauen.
  if (awayMs > 0 && awayMs < 20_000 && !subsPaused) { void refreshPlayer(); now.value = gameNow(); slowNow.value = now.value; return }
  resuming = true
  try {
    try { await u.getIdToken(true) } catch { /* offline, Firestore holt das Token später */ }
    try { await disableNetwork(db); await enableNetwork(db) } catch { /* Abos werden trotzdem neu gestartet */ }
    stopListeners(); subscribe(u)
    subsPaused = false; subEpoch.value++
    restartHerd(myHerdId.value)
    subscribeWeekly()
    void refreshPlayer()
    lastSonar = 0
    now.value = gameNow(); slowNow.value = now.value
  } finally { resuming = false }
}
/** Alle Firestore-Abos stoppen (Tab laenger versteckt). Die Rueckkehr baut sie in resume() wieder auf und laedt den Stand. */
function pauseSubs() {
  if (subsPaused || !user.value || !document.hidden) return
  subsPaused = true
  stopListeners(); stopBoss(); unsubHerd(); unsubRaids(); unsubAlerts(); unsubWeekly()
}
function onVisibility() {
  window.clearTimeout(pauseTimer)
  if (document.hidden) {
    hiddenAt = Date.now()
    const wait = nextPauseCheckIn(notifyOn.value)
    pauseTimer = window.setTimeout(() => { if (document.hidden && shouldPauseSubs(Date.now() - hiddenAt, notifyOn.value)) pauseSubs() }, wait + 500)
    return
  }
  if (hiddenAt && Date.now() - hiddenAt > 5000) void resume(Date.now() - hiddenAt)
  hiddenAt = 0
}
document.addEventListener('visibilitychange', onVisibility)
// Beim Zurueckkehren sofort die Uhr stellen, damit Zaehler nicht eine Sekunde alte Zeiten zeigen
document.addEventListener('visibilitychange', () => { if (!document.hidden) now.value = gameNow() })
// Das iPhone meldet die Rückkehr aus dem Standby nicht immer per visibilitychange: auch pageshow und online abfangen
const onPageShow = (e: PageTransitionEvent) => { if (e.persisted) void resume(LONG_AWAY_MS) }
const onOnline = () => void resume(0)
window.addEventListener('pageshow', onPageShow)
window.addEventListener('online', onOnline)

function subscribe(u: User) {
  subsPaused = false
  const onErr = (e: Error) => { loadError.value = e.message }
  unsubs.push(onSnapshot(doc(db, 'players', u.uid), (s) => {
    if (s.exists()) acceptPlayer(s.data() as PlayerDoc)
    else player.value = null
    playerLoaded.value = true
    if (player.value && !claimed.value && !claiming) { claiming = true; claim().finally(() => { claiming = false }) }
  }, onErr))
  unsubs.push(onSnapshot(collection(db, 'world', WORLD_ID, 'colossi'), (s) => {
    colossi.value = s.docs.map((d) => d.data() as Colossus)
  }, onErr))
  // Gezähmte Kolosse (Kolonien) aller Spieler
  unsubs.push(onSnapshot(collection(db, 'world', WORLD_ID, 'wild'), (s) => {
    const m: Record<string, { tamedBy: string; tamedName: string }> = {}
    const raids: Record<string, number> = {}
    for (const d of s.docs) { const x = d.data() as { tamedBy?: string; tamedName?: string; lastRaidAt?: number }; if (x.tamedBy) m[d.id] = { tamedBy: x.tamedBy, tamedName: x.tamedName ?? '?' }; if (x.lastRaidAt) raids[d.id] = x.lastRaidAt }
    tamed.value = m; wildRaid.value = raids
  }, () => {}))
  // Trümmerfelder und Kometen-Reste
  unsubs.push(onSnapshot(collection(db, 'world', WORLD_ID, 'outposts'), (s) => { pubOutposts.value = s.docs.map((d) => d.data() as OutpostPublic) }, () => {}))
  unsubs.push(onSnapshot(collection(db, 'world', WORLD_ID, 'fields'), (s) => { fields.value = s.docs.map((d) => ({ ...(d.data() as Omit<MapField, 'id'>), id: d.id })) }, () => {}))
  // Ankündigung des Wipes (öffentlicher Hinweis, nur wenn der Admin den Schalter umgelegt hat)
  unsubs.push(onSnapshot(doc(db, 'world', WORLD_ID, 'meta', 'wipe'), (s) => { wipeNotice.value = s.exists() ? (s.data() as WipeNotice) : null }, () => {}))
  // Ereignis-Ticker
  unsubs.push(onSnapshot(query(collection(db, 'world', WORLD_ID, 'ticker'), orderBy('at', 'desc'), limit(8)), (s) => { ticker.value = s.docs.map((d) => d.data() as { text: string; at: number }) }, () => {}))
  const asFleets = (s: { docs: { id: string; data: () => unknown }[] }) =>
    s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Fleet, 'id'>) }))
  unsubs.push(onSnapshot(query(collection(db, 'fleets'), where('owner', '==', u.uid)), (s) => { ownFleets.value = asFleets(s); setAwayFrom(ownFleets.value) }, onErr))
  unsubs.push(onSnapshot(query(collection(db, 'fleets'), where('target', '==', u.uid)), (s) => { incomingDirect.value = asFleets(s) }, onErr))
  unsubs.push(onSnapshot(query(collection(db, 'fleets'), where('targetOwner', '==', u.uid)), (s) => { incomingOp.value = asFleets(s) }, onErr))
  unsubs.push(onSnapshot(query(collection(db, 'reports'), where('participants', 'array-contains', u.uid),
    orderBy('createdAt', 'desc'), limit(25)), (s) => {
    reports.value = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Report, 'id'>) }))
  }, onErr))
}

// Sonar: fremde Flotten in Reichweite (jede Minute abfragen)
const sonarFleets = ref<Fleet[]>([])
let lastSonar = 0
async function scanSonar() {
  if (!live.value?.buildings.sonar || otherDevice.value) { sonarFleets.value = []; return }
  lastSonar = Date.now()
  try {
    const r = await api.sonarScan()
    sonarFleets.value = r.data.contacts.map((c) => ({ ...c, ships: emptyShips(), sonar: true }) as Fleet)
  } catch { /* Sonar kurz gestört */ }
}
const fleets = computed(() => [...ownFleets.value, ...incomingFleets.value.filter((f) => f.owner !== user.value?.uid),
  ...sonarFleets.value.filter((s) => !ownFleets.value.some((f) => f.id === s.id) && !incomingFleets.value.some((f) => f.id === s.id))])
const myColossus = computed(() => colossi.value.find((c) => c.id === user.value?.uid) ?? null)
const myHerdId = computed(() => player.value?.herdId ?? null)
// Uralte: nur die eigene Leiter (Herden-Uralte der Herde, Brutmutter des Spielers). Neu abonnieren, wenn die Herde wechselt.
let unsubBoss: Unsubscribe[] = []
const stopBoss = () => { unsubBoss.forEach((u) => u()); unsubBoss = [] }
watch(() => [user.value?.uid ?? null, myHerdId.value, subEpoch.value] as const, ([uid, herd]) => {
  stopBoss(); bossRaw.value = {}
  if (!uid) return
  for (const id of BOSS_IDS) {
    unsubBoss.push(onSnapshot(doc(db, 'world', WORLD_ID, 'boss', bossInstanceId(id, bossKey(id, herd, uid))), (d) => {
      const prev = bossRaw.value[id], next = d.exists() ? d.data() as BossState : undefined
      bossRaw.value = { ...bossRaw.value, [id]: next }
      if (prev && !prev.killedAt && next?.killedAt) toast(`🔥 ${BOSSES[id].colossus.name} ist gefallen!`, `Erlegt von ${next.lastKiller ?? 'einer Herde'}. Die Beute wurde verteilt.`, 'epic', 8000)
    }, () => { /* noch keine Leiter */ }))
  }
}, { immediate: true })
// Verbündete = Kolosse der übrigen Herdenmitglieder
const allies = computed(() => myHerdId.value
  ? colossi.value.filter((c) => (c as Colossus & { herdId?: string }).herdId === myHerdId.value && c.id !== user.value?.uid)
  : [])

watch(myHerdId, (id) => restartHerd(id))
function restartHerd(id: string | null) {
  unsubHerd(); unsubRaids(); unsubAlerts(); herd.value = null; herdProjects.value = {}; herdRaids.value = []; herdAlerts.value = []
  if (!id) return
  unsubAlerts = onSnapshot(collection(db, 'herds', id, 'alerts'), (s) => { herdAlerts.value = s.docs.map((d) => d.data() as HerdAlert) }, () => { herdAlerts.value = [] })
  unsubRaids = onSnapshot(collection(db, 'herds', id, 'raids'), (s) => { herdRaids.value = s.docs.map((d) => d.data() as HerdRaid) }, () => { herdRaids.value = [] })
  unsubHerd = onSnapshot(doc(db, 'herds', id), (s) => {
    herd.value = s.exists() ? { ...(s.data() as Omit<Herd, 'id'>), id: s.id } : null
      herdProjects.value = herd.value?.projects ?? {}
  }, () => { herd.value = null })
}
// Lokale Vorschau. Die verbindlichen Werte berechnet der Server.
const live = computed(() => player.value && myColossus.value ? resolve(player.value, myColossus.value, belts, now.value, allies.value, monumentMult(herd.value?.monument) * k2FoerderMult(herd.value)) : null)
// ── Rivalen (KI, src/shared/rivals.ts) ──
// Punkte wie in der Rangliste (gleiche Formel wie der Server). Ticker-Meldungen werden nur hier berechnet, ohne Serverdaten.
const myRankScore = computed(() => live.value ? playerScore(live.value).total : null)
const rivalTicker = computed(() => {
  const ev = rivalEvents(Math.floor(slowNow.value / 60_000) * 60_000, 24 * 3_600_000, myRankScore.value)
  const shown = [...ev.filter((e) => e.kind === 'passed').slice(0, 1), ...ev.filter((e) => e.kind !== 'passed').slice(0, 2)]
  return shown.map((e) => ({ at: e.at, text: e.kind === 'passed' ? t(`🤖 Rivale ${t(e.rival.colossus)} hat dich in der Rangliste überholt`)
    : e.kind === 'reborn' ? t(`🤖 Rivale ${t(e.rival.colossus)} wurde wiedergeboren und beginnt von vorn`)
    : t(`🤖 Rivale ${t(e.rival.colossus)} hat ${fmt(e.score ?? 0)} Punkte erreicht`) }))
})
const tickerAll = computed(() => [...ticker.value, ...rivalTicker.value].sort((a, b) => b.at - a.at))
// Selbst einen Rivalen überholt: kurze Erfolgsmeldung
watch(myRankScore, (after, before) => {
  if (before == null || after == null) return
  const p = rivalsPassed(before, after, Date.now())[0]
  if (!p) return
  toast(`🏆 Rivale überholt: ${t(p.colossus)}`, `Du stehst jetzt in der Rangliste vor ${p.name}.`, 'epic', 5500)
  celebrate('mission')
})
const berufungOf = computed(() => (player.value as { berufung?: BerufungKey } | null)?.berufung ?? null)
const markenGate = computed(() => herzGateOn(diveDoc.value.tester))
const fleetSlotsOf = computed(() => (player.value as { fleetSlots?: number[] } | null)?.fleetSlots ?? null)
const careersOf = computed(() => (player.value as { careers?: Record<string, number> } | null)?.careers ?? null)
const berufungAtOf = computed(() => (player.value as { berufungAt?: number } | null)?.berufungAt)
// Kolossherz steigt: große Feier mit Konfetti und Druckwellen
watch(() => live.value?.buildings.nervenzentrum, (n, o) => { if (o && n && n > o) celebrate('level', `Kolossherz ${n}!`, `${kolossTier(n).icon} ${kolossTier(n).name}`) })
/** Neuester Spionagebericht zu einem Ziel. */
function intelFor(id: string) {
  const r = reports.value.find((x) => x.kind === 'scout' && x.target === id && x.intel)
  return r ? { intel: r.intel!, at: r.createdAt } : null
}
/** Saison: Startstand und eingelöste Stufen aus dem Spielstand. */
const seasonSnapOf = computed(() => (player.value as { seasonSnap?: SeasonSnap } | null)?.seasonSnap ?? null)
const seasonGotOf = computed(() => (player.value as { seasonGot?: SeasonGot } | null)?.seasonGot ?? null)
/** Spielzeit auf die Minute gerundet (für zeitgebundene Missionen, ohne die Missionen jede Sekunde neu zu berechnen). */
const minuteNow = computed(() => Math.floor(now.value / 60_000) * 60_000)
const questCtx = computed<QuestContext | null>(() => live.value
  ? { s: live.value, stats: { ...emptyStats(), ...(player.value?.stats ?? {}) }, inHerd: !!myHerdId.value, wild: wildMax.value, berufung: (player.value as { berufung?: string } | null)?.berufung ?? null, now: minuteNow.value,
      storyStart: (player.value as { storyStart?: Record<string, number> } | null)?.storyStart ?? null, choices: (player.value as { storyChoices?: Record<string, string> } | null)?.storyChoices ?? null }
  : null)
const hostile = (f: Fleet) => f.status === 'outbound' && f.mission !== 'defend' && f.owner !== user.value?.uid
const nextIncoming = computed(() => incomingFleets.value
  .filter(hostile).sort((a, b) => a.arriveAt - b.arriveAt)[0] ?? null)

// ── Benachrichtigungen ──
/** Nächster Angriff auf ein Herdenmitglied (nicht auf dich selbst, das zeigt schon der Alarm oben). */
const nextHerdAlert = computed(() => activeAlerts(herdAlerts.value, now.value).find((a) => a.victim !== user.value?.uid) ?? null)
void registerSW()
initUpdater(appBusy)
// Nach dem ersten gewonnenen Raubzug (Einweisung e6, in dieser Sitzung abgeholt) einmal fragen, ob der Koloss Bescheid geben soll
const notifyAsk = ref(false)
watch(() => (player.value?.quests ?? []).includes('e6'), (has, had) => {
  if (!has || had !== false || tutorialDone(player.value?.quests)) return
  if (!notifySupported || Notification.permission !== 'default' || notifyOn.value || localStorage.getItem('km-notify-asked')) return
  // erst nach der Belohnungs-Meldung (5,5 s), sonst überdeckt sie den Dialog
  setTimeout(() => { notifyAsk.value = true }, 6500)
})
// Handy: nach der Schwarmgeburt (Einweisung e5) einmal anbieten, Kolossmark als App zu installieren
const installAsk = ref(false)
watch(() => (player.value?.quests ?? []).includes('e5'), (has, had) => {
  if (!has || had !== false || !installMode.value || !isPhone() || localStorage.getItem('km-install-asked')) return
  setTimeout(() => { if (!notifyAsk.value) installAsk.value = true }, 6500)
})
async function answerInstall(yes: boolean) {
  installAsk.value = false
  localStorage.setItem('km-install-asked', '1')
  if (yes && await promptInstall()) toast('📲 Installiert', 'Kolossmark liegt jetzt auf deinem Startbildschirm.', 'success', 4000)
}
function answerNotify(yes: boolean) {
  notifyAsk.value = false
  localStorage.setItem('km-notify-asked', '1')
  if (yes) void toggleNotify()
}
async function toggleNotify() {
  if (notifyOn.value) { disableNotifications(); toast('🔕 Benachrichtigungen aus', '', 'info', 2500); return }
  const msg = await enableNotifications()
  if (msg) toast('🔔 Benachrichtigungen', msg, 'info', 9000)
  else toast('🔔 Benachrichtigungen an', 'Du wirst informiert, wenn Bauten fertig sind oder Angriffe drohen.', 'success', 4000)
}
// Fertigstellungen und Ankünfte planen (Meldung nur, wenn der Tab im Hintergrund ist)
watch(() => {
  const s = live.value
  if (!s) return [] as Upcoming[]
  const list: Upcoming[] = []
  if (s.queue) list.push({ at: s.queue.finishAt, title: t('🏗 Ausbau fertig'), body: t(`${BUILDINGS[s.queue.building].name} Stufe ${s.queue.level}`), tag: 'build' })
  if (s.queue2) list.push({ at: s.queue2.finishAt, title: t('🏗 Ausbau fertig (2. Bauplatz)'), body: t(`${BUILDINGS[s.queue2.building].name} Stufe ${s.queue2.level}`), tag: 'build2' })
  if (s.research) list.push({ at: s.research.finishAt, title: t('🧬 Forschung fertig'), body: t(`${GENES[s.research.gene].name} Stufe ${s.research.level}`), tag: 'research' })
  const last = s.unitQueue[s.unitQueue.length - 1]
  if (last) list.push({ at: last.startAt + last.count * last.unitMs, title: t('🐣 Zucht abgeschlossen'), body: t(`${last.count}× ${UNITS[last.key].name}`), tag: 'units' })
  for (const f of ownFleets.value) list.push({ at: f.nextAt, title: f.status === 'returning' ? t('🛬 Flotte zurück') : t('✈ Flotte am Ziel'), body: f.targetName, tag: 'fleet-' + f.id })
  for (const f of incomingFleets.value) if (hostile(f)) list.push({ at: f.arriveAt - 10 * 60_000, title: t('⚠ Einschlag in 10 Minuten'), body: t(`${f.ownerName} greift an`), tag: 'attack-' + f.id })
  return list
}, (list) => scheduleUpcoming(list, gameNow()), { deep: true })

// Neue eigene Berichte kurz melden (Spionage, Expedition, Kampf)
watch(() => reports.value.map((r) => r.id).join(), (ids, old) => {
  if (old === undefined || !old || !ids) return
  const before = new Set(old.split(','))
  for (const r of reports.value.filter((x) => !before.has(x.id)).slice(0, 3)) {
    if (r.kind === 'scout') toast(r.intel?.level ? '🛰 Spionagebericht' : '🛰 Drohnen abgefangen', `${r.defenderName} – siehe Tab „Berichte“`, r.intel?.level ? 'info' : 'warn', 5000)
    else if (r.kind === 'expedition') toast('🌌 Expedition zurückgemeldet', r.text ?? '', 'info', 5000)
    else if (r.kind === 'market') toast('⚖ Verkauft!', `${r.attackerName} hat dein Marktangebot angenommen.`, 'success', 6000)
    else if (r.kind === 'scouted') toast('👁 Du wurdest ausspioniert', `${r.attackerName} hat Drohnen geschickt.`, 'warn', 5000)
  }
})

// Neue Angriffe sofort melden
watch(() => incomingFleets.value.filter(hostile).map((f) => f.id).join(), (ids, old) => {
  if (old === undefined || !ids) return
  const fresh = ids.split(',').filter((id) => !old.split(',').includes(id))
  for (const id of fresh) {
    const f = incomingFleets.value.find((x) => x.id === id)
    if (f) {
      toast('⚠ Angriff im Anflug!', `${f.ownerName} greift an – Einschlag in ${fmtDur(f.arriveAt - gameNow())}`, 'warn', 8000)
      localNotify(t('⚠ Angriff im Anflug!'), t(`${f.ownerName} greift an – Einschlag in ${fmtDur(f.arriveAt - gameNow())}`), 'attack')
    }
  }
})

// Sekundentakt: Uhr weiterstellen und Server synchronisieren, wenn ein Ereignis fällig ist
let syncing = false
let lastSync = 0
let lastTick = Date.now()
let timer = 0
const tickBody = async () => {
  // Takt setzte länger aus (Seite war eingefroren, ohne dass ein Ereignis kam): wie eine Rückkehr behandeln
  const gap = Date.now() - lastTick; lastTick = Date.now()
  if (document.hidden) return
  countTick(); logTick()
  if (gap > 90_000) void resume(gap)
  now.value = gameNow()
  if (slowTickDue(now.value, slowNow.value, saver.value, idleMs())) slowNow.value = now.value
  if (Date.now() - lastSonar > 60_000 && live.value?.buildings.sonar) void scanSonar()
  const p = player.value
  if (!p || syncing || otherDevice.value || now.value - lastSync < 3000) return
  const due = (p.queue && p.queue.finishAt <= now.value) || (p.queue2 && p.queue2.finishAt <= now.value) || (p.research2 && p.research2.finishAt <= now.value) ||
    fleets.value.some((f) => f.nextAt <= now.value)
  if (!due) return
  syncing = true; lastSync = now.value
  try { await api.sync(); syncError.value = '' } catch (e) { syncError.value = errMsg(e) } finally { syncing = false }
}
// v0.104 r8: Takt als Zeitkette. Versteckt = angehalten (die Rueckkehr stellt Uhr und Abos), Sparmodus 2 s, Sparmodus + 3 min Ruhe 5 s.
function scheduleTick() {
  const d = tickDelay({ hidden: document.hidden, saver: saver.value, idleMs: idleMs() })
  if (d === Infinity) { timer = 0; return }
  timer = window.setTimeout(() => { void tickBody(); scheduleTick() }, d)
}
const restartTick = () => {
  if (document.hidden) return
  window.clearTimeout(timer); lastTick = Date.now() // kein falscher Langzeit-Aussetzer nach dem Verstecken
  scheduleTick()
}
document.addEventListener('visibilitychange', restartTick)
scheduleTick()

onBeforeUnmount(() => { window.clearTimeout(pauseTimer); stopAuth(); stopListeners(); stopBoss(); unsubWeekly(); unsubHerd(); unsubRaids(); unsubAlerts(); window.clearTimeout(timer); document.removeEventListener('visibilitychange', restartTick); window.removeEventListener('resize', onResize); window.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('pageshow', onPageShow); window.removeEventListener('online', onOnline) })
</script>

<template>
  <LoadingScreen v-if="showLoading" :stage="bootStage" @assets="assetsReady = true" />
  <LoginView v-else-if="!user" />
  <div v-else-if="loadError" class="screen"><p class="err">{{ $t(`Fehler: ${loadError}`) }}</p></div>
  <JoinView v-else-if="!player" />
  <StarMap v-else :herd-target="herd?.k2?.target ?? null" :weekly-left="weeklyLeft" :players="colossi" :my-id="user.uid" :fleets="fleets" :my-herd-id="myHerdId" :boss="boss" :bosses="bosses" :tamed="tamed" :wild-max="wildMax" :wild-raid="wildRaid"
    ref="mapRef" :panel-open="showBase" :rift="diveShown" :paused="vorrhOpen" :offmap="mainView !== 'system'" :fields="fields" :outposts="live?.outposts" :pub-outposts="pubOutposts" @select="onSelect" @gate="vorrhOpen = true" @rift="diveOpen = true">
    <template #toolbar>
      <button :class="['tb', 'basebtn', { on: showBase }]" :title="$t('Basis')" @click="showBase = !showBase"><Building2 :size="16" /><span class="lbl">{{ $t('Basis') }}</span></button>
      <button v-if="tutDone || isExpert(live)" class="tb game" :title="$t(`Minispiel des Tages: ${todayGame.name} (noch ${gamesLeft} Runden heute)`)" @click="miniOpen = true"><Sparkles :size="16" /><span class="lbl wide">{{ $t(todayGame.name) }}</span><span v-if="gamesLeft > 0" class="gbadge">{{ gamesLeft }}</span></button>
      <button v-if="isExpert(live) || (tutDone && (live?.buildings.nervenzentrum ?? 1) >= 3)" class="tb gate" :title="$t('Sprungtor nach Vorrh-12')" @click="vorrhOpen = true"><Orbit :size="16" /><span class="lbl wide">{{ $t('Vorrh-12') }}</span></button>
      <button v-if="diveShown" class="tb divebtn" :title="$t('Tauchgänge: Mit deinem Wal in den Riss')" @click="diveOpen = true"><Waves :size="16" /><span class="lbl wide">{{ $t('Tauchgänge') }}</span></button>
          <button v-if="towerShown" class="tb towerbtn" :title="$t('Leerenturm: Etage für Etage gegen Echo-Flotten')" @click="towerOpen = true"><Castle :size="16" /><span class="lbl wide">{{ $t('Leerenturm') }}</span><span v-if="soldReady(player.tower, now)" class="gbadge">!</span></button>
      <button v-if="!mState.tut" :class="['tb', 'missionbtn', { on: missionsOpen, ready: mState.ready > 0 }]" :title="$t('Missionen')" @click="missionsOpen = !missionsOpen"><ClipboardList :size="16" /><span class="lbl wide">{{ $t('Missionen') }}</span><span v-if="mState.ready" class="gbadge">{{ mState.ready }}</span></button>
      <span v-if="nextIncoming" class="alarm" @click="showBase = true"><Siren :size="14" /> {{ fmtDur(nextIncoming.arriveAt - now) }}</span>
      <span v-if="nextHerdAlert" class="alarm" :title="$t('Ein Herdenmitglied wird angegriffen')" @click="openFromCity(null, 'herde')"><Siren :size="14" /> {{ $t('Herde') }} {{ fmtDur(nextHerdAlert.arriveAt - now) }}</span>
      <span v-if="syncError" class="err small">{{ syncError }}</span>
      <span class="grow" />
      <button class="tb deskonly" :title="$t('Ranglisten')" @click="ranking = true"><Trophy :size="16" /></button>
      <button class="tb community deskonly" :title="$t('Feedback & Ideen')" @click="community = true"><MessageSquareHeart :size="16" /><span class="lbl wide">{{ $t('Feedback') }}</span></button>
      <button v-if="saver" class="tb akku-leaf" :title="$t('Akku-Sparmodus ist an. Tippen zum Ausschalten.')" @click="setSaver(false)"><Leaf :size="14" /></button>
      <button :class="['tb', 'morebtn', { on: moreOpen }]" :title="$t('Menü')" :aria-expanded="moreOpen" @click="moreOpen = !moreOpen"><span class="avatar">{{ player.name.slice(0, 1).toUpperCase() }}</span><Menu :size="17" /></button>
      <div :class="['tbmore', { open: moreOpen }]" role="menu" @click="moreOpen = false">
        <div class="who"><span class="avatar">{{ player.name.slice(0, 1).toUpperCase() }}</span><span class="wn"><b>{{ player.name }}</b><small>{{ myColossus?.name }}</small></span><span class="badge" :title="$t('Alpha-Version')" @click="community = true">α {{ APP_VERSION }}</span></div>
        <button class="tb monly" @click="community = true"><MessageSquareHeart :size="16" /><span class="mlbl">{{ $t('Feedback & Ideen') }}</span></button>
        <button class="tb monly" @click="ranking = true"><Trophy :size="16" /><span class="mlbl">{{ $t('Ranglisten') }}</span></button>
        <button v-if="diveShown" class="tb divemenu" @click="diveOpen = true"><Waves :size="16" /><span class="mlbl">{{ $t('Tauchgänge') }}</span></button>
          <button v-if="k1Shown" class="tb k1colmenu" @click="k1OpenColonies()"><K1Fish :size="16" /><span class="mlbl">{{ $t('Kolonien') }}</span></button>
          <button v-if="towerShown" class="tb towermenu" @click="towerOpen = true"><Castle :size="16" /><span class="mlbl">{{ $t('Leerenturm') }}</span></button>
<button class="tb p7friendsmenu" @click="p7FriendsOpen = true"><Users :size="16" /><span class="mlbl">{{ $t('Freunde') }}</span></button>
          <button v-if="tutDone || isExpert(live)" class="tb p8menu" @click="p8Open = true"><P8Swords :size="16" /><span class="mlbl">{{ $t('Taktik') }}</span></button>
        <button class="tb titlesbtn" @click="titlesOpen = true"><Award :size="16" /><span class="mlbl">{{ $t('Ehrentitel') }}</span></button>
        <button class="tb invitebtn" @click="mentorOpen = true"><UserPlus :size="16" /><span class="mlbl">{{ $t('Freunde einladen') }}</span></button>
        <button class="tb mentorbtn" @click="mentorOpen = true"><GraduationCap :size="16" /><span class="mlbl">{{ $t('Mentoren') }}</span></button>
        <button class="tb" :title="expertFlag ? $t('Einsteigeransicht') : $t('Alles anzeigen')" @click="setExpert(!expertFlag)"><LayoutGrid :size="16" /><span class="mlbl">{{ expertFlag ? $t('Einsteigeransicht') : $t('Alles anzeigen') }}</span></button>
        <hr />
        <button :class="['tb', { on: notifyOn }]" @click="toggleNotify"><Bell v-if="notifyOn" :size="16" /><BellOff v-else :size="16" /><span class="mlbl">{{ notifyOn ? $t('Benachrichtigungen an') : $t('Benachrichtigungen aus') }}</span></button>
        <button class="tb" @click="toggleSound"><Volume2 v-if="soundOn" :size="16" /><VolumeX v-else :size="16" /><span class="mlbl">{{ soundOn ? $t('Ton an') : $t('Ton aus') }}</span></button>
        <button v-if="soundOn" :class="['tb', { amb: ambientOn }]" :title="$t('Klangteppich: Gesang der Kolosse')" @click="setAmbient(!ambientOn)"><Music :size="16" /><span class="mlbl">{{ ambientOn ? $t('Musik an') : $t('Musik aus') }}</span></button>
        <button :class="['tb', { on: saver }]" :title="$t('Spart Akku: weniger Bilder pro Sekunde, 2D-Ansichten, keine Zierbewegung')" @click="setSaver(!saver)"><Leaf :size="16" /><span class="mlbl">{{ saver ? $t('Akku-Sparmodus an') : $t('Akku-Sparmodus aus') }}</span></button>
      <LangPicker class="menulang" />
        <button v-if="!installed && (canInstall || isIos)" class="tb" @click="doInstall"><Download :size="16" /><span class="mlbl">{{ $t('Als App installieren') }}</span></button>
        <hr />
        <button v-if="isAdmin" class="tb adminbtn" @click="adminOpen = true"><ShieldCheck :size="16" /><span class="mlbl">{{ $t('Admin') }}</span></button>
        <button v-else-if="needsVerify" class="tb adminbtn" :title="$t('Für Admin-Zugang E-Mail bestätigen')" @click="verifyEmail"><MailCheck :size="16" /><span class="mlbl">{{ $t('E-Mail bestätigen') }}</span></button>
        <button class="tb" @click="sceneTestOpen = true"><Volume2 :size="16" /><span class="mlbl">{{ $t('Szenen & Stimmen') }}</span></button>
        <button class="tb" @click="showBase = true; startTutorial()"><CircleHelp :size="16" /><span class="mlbl">{{ $t('Einführung & Hilfe') }}</span></button>
        <button class="tb" @click="settingsOpen = true"><Settings :size="16" /><span class="mlbl">{{ $t('Einstellungen') }}</span></button>
        <button class="tb" @click="accountOpen = true"><FileText :size="16" /><span class="mlbl">{{ $t('Konto & Datenschutz') }}</span></button>
        <button class="tb coffeebtn" :title="$t('Freiwillige Spende über PayPal. Bringt im Spiel keinen Vorteil.')" @click="openDonate"><Coffee :size="16" /><span class="mlbl">{{ $t('Spendier mir einen Kaffee') }}</span></button>
          <button class="tb logout" @click="signOut(auth)"><LogOut :size="16" /><span class="mlbl">{{ $t('Abmelden') }}</span></button>
      </div>
    </template>
    <template #outpost="{ outpost }">
      <OutpostPanel v-if="live && myColossus" :outpost="outpost" :home="myColossus" :live="live" :now="now" :mine="outpost.owner === user?.uid"
        :ally="isHerdmate(outpost.owner)"
        :garrison="ownFleets.filter((f) => f.target === outpost.id && f.status !== 'returning' && f.mission === 'defend')" @launched="mapRef?.clearSelection()" />
    </template>
    <template #park="{ spot }">
      <ParkPanel v-if="live && myColossus" :spot="spot" :home="myColossus" :live="live" :now="now" @launched="mapRef?.clearSelection()" />
    </template>
    <template #fleet="{ fleet, close }">
      <FleetPanel v-if="live && myColossus && user" :fleet="fleet" :home="myColossus" :live="live" :now="now" :my-id="user.uid" :colossi="colossi" @done="close()" />
    </template>
    <template #field="{ field }">
      <HarvestPanel v-if="live && myColossus" :field="field" :home="myColossus" :live="live" :now="now" @launched="mapRef?.clearSelection()" />
    </template>
    <template #target="{ target }">
      <DefendPanel v-if="myHerdId && target.herdId === myHerdId && live && myColossus" :target="target" :home="myColossus" :live="live" :now="now" @launched="mapRef?.clearSelection()" />
      <AttackPanel v-else-if="live && myColossus" :target="target" :home="myColossus" :live="live" :now="now" :tut-done="tutDone"
        :weekly="weeklyDoc" :weekly-mine="weeklyMine" :boss="bosses[target.id as BossId] ?? null" :my-herd-id="myHerdId" :my-id="user.uid" :intel="intelFor(target.id)" :swarm-wins="swarmWins(player.swarm, now)" :wild-wins="player.wildWins?.[target.id] ?? 0" :tamed="tamed[target.id] ?? null" :raids="herdRaids" :wild-max="wildMax" :wild-hit="player.wildHits?.[target.id] ?? null" :wild-raid-at="wildRaid[target.id] ?? 0"
        @launched="mapRef?.clearSelection()" />
    </template>
    <CityView v-if="mainView === 'stadt' && live && myColossus" :live="live" :hue="myColossus.hue" :now="now" :tower-best="player.tower?.best ?? 0"
      :fleets-out="fleets.filter((f) => f.owner === user!.uid).length" :quests="player.quests ?? []" :winter-lights="winterLightsOf" @open="openFromCity" @landmark="towerOpen = true" @view="setView" />
    <GalaxyView v-else-if="mainView === 'galaxie'" :warpkern="live?.buildings.warpkern ?? 0" @system="setView('system')" @vorrh="vorrhOpen = true" />
    <ResourceHud v-if="live" :live="live" />
    <BasePanel v-if="showBase && myColossus && live" ref="baseRef" :hide-view="mainView === 'stadt' || small" :hide-res="true" :live="live" :now="now" :colossus="myColossus" :belts="belts"
      :fleets="fleets" :reports="reports" :my-id="user.uid" :my-name="player.name" :berufung="berufungOf" :berufung-at="berufungAtOf" :marken-gate="markenGate" :fleet-slots="fleetSlotsOf"
      :herd="herd" :allies="allies" :all-colossi="colossi" :raids="herdRaids" :quests="player.quests ?? []" :in-herd="!!myHerdId" @replay="replay = $event" @protection="protOpen = true" @colonies="k1OpenColonies()" />
    <TickerBar class="incity" :items="tickerAll" :now="now" />
    <nav class="viewswitch" :aria-label="$t('Ansicht')">
      <button :class="{ on: mainView === 'stadt' }" data-view="stadt" @click="setView('stadt')"><House :size="17" /><span>{{ $t('Stadt') }}</span></button>
      <button :class="{ on: mainView === 'system' }" data-view="system" @click="setView('system')"><Sun :size="17" /><span>{{ $t('System') }}</span></button>
      <button :class="{ on: mainView === 'galaxie' }" data-view="galaxie" @click="setView('galaxie')"><Orbit :size="17" /><span>{{ $t('Galaxie') }}</span></button>
    </nav>
    <MissionTracker v-if="questCtx && !hasTarget" v-show="mState.tut || missionsOpen" :class="{ popup: !mState.tut && missionsOpen }" :popup="!mState.tut && missionsOpen" @state="mState = $event" @close="missionsOpen = false" @go="goQuest" :ctx="questCtx" :claimed="player.quests ?? []" :uid="user.uid" :careers="careersOf" :daily="player.daily" :streak="player.streak" :now="now" :ruf="player.ruf" :season-snap="seasonSnapOf" :season-got="seasonGotOf" />
  </StarMap>
  <VorrhMap v-if="vorrhOpen && player && user" ref="vorrhRef" :now="now" :my-id="user.uid" :fleets="fleets" :warpkern="live?.buildings.warpkern ?? 0" :tamed="tamed" :bosses="bosses" :wild-max="wildMax" @close="vorrhOpen = false">
    <template #target="{ target }">
      <AttackPanel v-if="live && myColossus" :target="target" :home="myColossus" :live="live" :now="now" :tut-done="tutDone"
        :boss="bosses[target.id as BossId] ?? null" :my-herd-id="myHerdId" :my-id="user.uid" :intel="intelFor(target.id)" :wild-wins="player.wildWins?.[target.id] ?? 0" :tamed="tamed[target.id] ?? null" :raids="herdRaids" :wild-max="wildMax" :wild-hit="player.wildHits?.[target.id] ?? null" :wild-raid-at="wildRaid[target.id] ?? 0"
        @launched="vorrhRef?.clearSelection()" />
    </template>
  </VorrhMap>
  <MiniGame v-if="miniOpen && player" :plays-left="gamesLeft" @close="miniOpen = false" />
  <BattleReplay v-if="replay" :key="replay.id" :report="replay" :my-name="player?.name" @close="replay = null" />
  <CommunityModal v-if="community && user" :my-id="user.uid" @close="community = false" />
  <MentorModal v-if="mentorOpen && player && live" :my-name="player.name" :herz="live.buildings.nervenzentrum" :now="now" :joined-at="player.joinedAt" :mentor-name="player.mentorName" :mentees="player.mentees" @close="mentorOpen = false" />
  <DiveModal v-if="diveOpen && diveShown && live && player" :live="live" :dive="diveDoc.dive" :berufung="berufungOf" :dive-day="diveDoc.diveDay" :marken="diveDoc.marken" :dive-best="diveDoc.diveBest" :tester="diveDoc.tester" :zeichen="diveDoc.walzeichen" :now="now" :my-id="user!.uid" :my-name="player.name" :today="todayKey" @close="diveOpen = false" />
  <P8Tactics v-if="p8Open && player" :now="now" :player="player" @close="p8Open = false" />
  <P7Friends v-if="p7FriendsOpen && player" @close="p7FriendsOpen = false" />
    <TowerModal v-if="towerOpen && live && player" v-show="!replay" :live="live" :tower="player.tower" :now="now" :my-name="player.name" :fleets="ownFleets" :my-id="user?.uid" @close="towerOpen = false" @replay="replay = $event" />
  <TitlesModal v-if="titlesOpen && questCtx" :ctx="questCtx" :current="player?.title" @close="titlesOpen = false" />
  <RankingModal v-if="ranking && user" :my-id="user.uid" :my-herd-id="myHerdId" @close="ranking = false" />
  <WipeBanner v-if="user && player" :notice="wipeNotice" :now="now" />
  <AdminModal v-if="adminOpen && isAdmin" @close="adminOpen = false" />
  <NotifyAsk v-if="notifyAsk && !awayInfo" @yes="answerNotify(true)" @later="answerNotify(false)" />
    <InstallAsk v-if="installAsk && installMode && !notifyAsk && !awayInfo" :mode="installMode" @install="answerInstall(true)" @later="answerInstall(false)" />
  <AwayModal v-if="awayInfo && live" :summary="awayInfo" :live="live" @close="awayInfo = null" @reports="awayInfo = null; openFromCity(null, 'berichte')" />
  <ProtectionModal v-if="protOpen && live && myColossus" :live="live" :colossus="myColossus" :now="now"
    :cooldown-until="player?.shieldCooldownUntil" :protected-until="player?.protectedUntil" @close="protOpen = false" />
  <ToastHost />
  <P4SpeakerStage />
  <P2OfflineBar />
    <CelebrateHost />
    <LegalModal />
    <SettingsModal105 v-if="settingsOpen" @close="settingsOpen = false" />
  <K1ColonyModal v-if="k1Open && live" :live="live" :now="now" :focus="k1Focus" @close="k1Open = false" @heart="k1Heart" @map="k1Map" />
    <AccountModal v-if="accountOpen && user" @close="accountOpen = false" />
  <TutorialOverlay v-if="user && player && alphaAck && tutorial.active && !otherDevice" :live="live" :in-herd="!!myHerdId" />
  <P3Hub v-if="user && player && live && alphaAck && !otherDevice" :uid="user.uid" :player="player" :live="live" :reports="reports" :herd="herd" :busy="!!awayInfo || tutorial.active || notifyAsk || installAsk || mentorOpen" />

  <!-- Anderes Gerät aktiv -->
  <div v-if="user && player && otherDevice" class="lock">
    <div class="lockcard">
      <h2>{{ $t('📱 Auf anderem Gerät aktiv') }}</h2>
      <p>
        <template v-if="player.session?.device">{{ $t(`Dein Koloss wird gerade von einem anderen Gerät aus gesteuert (${player.session.device}).`) }}</template>
        <template v-else>{{ $t('Dein Koloss wird gerade von einem anderen Gerät aus gesteuert.') }}</template>
        {{ $t('Pro Konto ist immer nur ein Gerät aktiv.') }}</p>
      <button @click="claim">{{ $t('Hier weiterspielen') }}</button>
      <button class="ghost" @click="signOut(auth)">{{ $t('Abmelden') }}</button>
    </div>
  </div>

  <!-- Alpha-Hinweis beim ersten Besuch -->
  <div v-if="user && player && !alphaAck && !otherDevice" class="lock">
    <div class="lockcard alpha">
      <div class="hatch" aria-hidden="true"><img src="/icon.svg" alt="" width="96" height="96" /></div>
      <h2>{{ $t(`${myColossus?.name ?? 'Dein Koloss'} ist geschlüpft!`) }}</h2>
      <p>{{ $t('Dein Sternwal treibt jetzt durch Seraph-7. Auf seinem Rücken baust du eine leuchtende Stadt, züchtest Schwärme und gehst auf Jagd.') }}</p>
      <p class="first">{{ $t('Als Erstes baust du deinen Erzbohrer aus. Das dauert keine Minute.') }}</p>
      <button class="go" @click="ackAlpha(true)">{{ $t('Los geht’s') }}</button>
      <small class="alphanote">{{ $t(`Alpha-Version ${APP_VERSION} · Spielstände können noch zurückgesetzt werden · Ideen gern über Feedback & Ideen`) }}</small>
    </div>
  </div>
</template>

<style scoped>
.lockcard.alpha { text-align: center; }
.lockcard.alpha .hatch { display: grid; place-items: center; margin: 0 auto 8px; width: 110px; height: 110px; border-radius: 30px; background: radial-gradient(circle, rgba(169,155,255,0.35), transparent 70%); animation: hatchIn .6s cubic-bezier(.2,.8,.3,1) both; }
.lockcard.alpha .hatch img { border-radius: 22px; box-shadow: 0 10px 30px rgba(0,0,0,0.5), 0 0 24px rgba(127,227,255,0.35); }
@keyframes hatchIn { from { transform: scale(0.6); opacity: 0; } to { transform: scale(1); opacity: 1; } }
.lockcard.alpha .first { color: var(--mint); font-weight: 600; }
.lockcard.alpha .go { width: 100%; margin-top: 6px; padding: 11px; font-size: 15px; font-weight: 700; border-radius: 12px; color: #0a0a1c; border: 0; background: linear-gradient(100deg, var(--cyan), var(--violet) 55%, var(--pink)); }
.lockcard.alpha .alphanote { display: block; margin-top: 10px; font-size: 11px; color: var(--muted); line-height: 1.4; }
.menulang { margin: 4px 6px; }
.grow { flex: 1; }
/* Obere Leiste: Hauptaktionen in der Leiste, alles Weitere im Menü (auf allen Größen) */
@media (max-width: 1599px) { .lbl.wide { display: none; } }
/* Der Name des Minispiels wechselt täglich und ist unterschiedlich lang: erst ab breiten Bildschirmen ausschreiben */
@media (max-width: 1799px) { .tb.game .lbl.wide { display: none; } }
.tbmore .tb.coffeebtn { color: #ffe3b0; }
.tbmore .tb.invitebtn { color: var(--mint); }
.tb.gate { color: #9fe8ff; border-color: rgba(127,227,255,0.45); white-space: nowrap; }
.tb.game { color: #bdf4ff; border-color: rgba(127,227,255,0.5); position: relative; }
.tb.divebtn { color: #9fe6ff; border-color: rgba(90,200,255,0.5); }
.tb.towerbtn { color: #d2bcff; border-color: rgba(180,140,255,0.5); position: relative; }
.tb.missionbtn { color: #ffe39a; border-color: rgba(255,215,106,0.5); position: relative; }
.tb.missionbtn.ready { border-color: rgba(125,255,176,0.8); box-shadow: 0 0 12px rgba(125,255,176,0.35); }
.tb.missionbtn .gbadge { background: linear-gradient(100deg, #7dffb0, #c8ffdf); }
.gbadge { position: absolute; top: -5px; right: -5px; min-width: 15px; height: 15px; border-radius: 8px; font-size: 9.5px; display: grid; place-items: center; color: #06081a; background: linear-gradient(100deg, #7fe3ff, #ff9be6); font-weight: 700; }
.monly { display: none !important; }
.morebtn { gap: 7px !important; padding-left: 5px !important; }
.morebtn .avatar { width: 22px; height: 22px; font-size: 11px; }
.tbmore { display: none; position: absolute; top: calc(100% + 8px); right: 0; z-index: 30; flex-direction: column; align-items: stretch; gap: 2px; width: 250px; padding: 8px;
  max-height: calc(100dvh - 90px); overflow-y: auto;
  background: linear-gradient(160deg, rgba(22,28,64,0.95), rgba(8,11,28,0.97)); border: 1px solid var(--line-strong); border-radius: 18px;
  backdrop-filter: blur(22px) saturate(1.6); -webkit-backdrop-filter: blur(22px) saturate(1.6); box-shadow: 0 24px 60px rgba(0,0,0,0.6), inset 0 1px 0 rgba(255,255,255,0.08); }
.tbmore.open { display: flex; animation: menuIn .22s cubic-bezier(.2,.8,.3,1); transform-origin: top right; }
.tbmore .tb { justify-content: flex-start; gap: 10px; padding: 8px 10px !important; font-size: 13.5px !important; border-color: transparent !important; background: transparent !important; box-shadow: none !important; border-radius: 11px !important; }
.tbmore .tb:hover { background: rgba(120,150,255,0.12) !important; }
.tbmore .tb.on { color: var(--cyan); }
.tbmore .tb.logout { color: #ffb0b0; }
.tbmore .mlbl { display: inline; }
.tbmore hr { border: none; border-top: 1px solid var(--line); margin: 4px 6px; }
.tbmore .who { display: flex; align-items: center; gap: 9px; padding: 4px 6px 10px; border-bottom: 1px solid var(--line); margin-bottom: 4px; }
.tbmore .who .wn { display: grid; line-height: 1.2; flex: 1; min-width: 0; }
.tbmore .who .wn b { overflow: hidden; text-overflow: ellipsis; }
.tbmore .who small { color: var(--muted); font-weight: 500; font-size: 11px; }
/* Schmale Fenster (Französisch ist am längsten): Avatar im Menüknopf weglassen, sonst läuft die Leiste über */
@media (max-width: 960px) { .morebtn .avatar { display: none; } .morebtn { padding-left: 8px !important; } }
@media (max-width: 760px), (max-height: 520px) {
  .deskonly { display: none !important; }
  .tbmore .monly { display: inline-flex !important; }
  .morebtn .avatar { display: none; }
  .morebtn { padding-left: 8px !important; }
  .tbmore { right: -2px; width: min(270px, calc(100vw - 16px)); }
}
/* Handy: Leerenturm wandert ins Menü, damit „Missionen“ in die Leiste passt */
/* Handy hochkant hat eine eigene Knopfzeile: dort passen Leerenturm und Tauchgänge mit hinein (im Menü bleiben sie auch) */
@media (max-width: 760px) and (max-height: 520px) { .tb.towerbtn, .tb.divebtn { display: none !important; } }
@media (min-width: 761px) { .tbmore .towermenu, .tbmore .divemenu { display: none !important; } }
@media (max-height: 520px) { .tbmore { max-height: calc(100dvh - 56px); } }
/* Ansichtswechsel unten: Stadt · System · Galaxie */
.viewswitch { position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 3; display: flex; gap: 4px; padding: 4px; border-radius: 18px;
  background: linear-gradient(160deg, rgba(20,26,60,0.72), rgba(8,11,28,0.82)); border: 1px solid var(--line-strong);
  backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5); box-shadow: 0 14px 40px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.08); }
.viewswitch button { display: inline-flex; align-items: center; gap: 6px; padding: 7px 14px !important; border-radius: 14px !important; font-size: 12.5px; font-weight: 600;
  background: transparent !important; border-color: transparent !important; box-shadow: none !important; color: var(--muted); }
.viewswitch button.on { color: #06081a; background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6) !important; box-shadow: 0 6px 18px rgba(140,160,255,0.35) !important; }
@media (min-width: 761px) and (min-height: 521px) { .viewswitch { left: calc(50% + 170px); } }
/* Mittlere Breiten: zwischen Basisfenster (links) und den runden Kartenknöpfen (rechts) zentrieren, damit „Galaxie“ frei bleibt */
@media (min-width: 761px) and (max-width: 1199px) and (min-height: 521px) { .viewswitch { left: calc(50% + 85px); } }
@media (max-width: 760px) { .viewswitch { bottom: calc(var(--base-space, 0px) + 8px); transition: bottom .3s cubic-bezier(.2,.8,.3,1); padding: 3px; border-radius: 15px; } .viewswitch button { padding: 5px 11px !important; font-size: 12px; border-radius: 12px !important; } }
@media (max-height: 520px) { .viewswitch { bottom: 8px; left: calc(46vw + 16px); right: auto; transform: none; } .viewswitch span { display: none; } .viewswitch button { padding: 7px 10px !important; } }
@keyframes menuIn { from { opacity: 0; transform: translateY(-6px) scale(0.97); } }
.tb { display: inline-flex; align-items: center; gap: 6px; }
.tb.on { border-color: rgba(127,227,255,0.8) !important; box-shadow: 0 0 14px rgba(127,227,255,0.35); }
.who { display: inline-flex; align-items: center; gap: 6px; color: var(--text); font-weight: 600; white-space: nowrap; }
.avatar { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; font-size: 12px; font-weight: 800; color: #0a0a18;
  background: linear-gradient(135deg, #ffd76a, #ff8ae0); box-shadow: 0 0 10px rgba(255,190,140,0.5); }
@media (max-width: 760px), (max-height: 520px) { .lbl, .hide-s { display: none !important; } .alarm { font-size: 12px; } }
@media (max-width: 400px) { .alarm { font-size: 11px; gap: 2px; } .alarm svg { display: none; } }
@media (min-width: 761px) { .alarm { min-width: 8ch; } }
.community { border-color: #ff8ae0 !important; color: #ffc4f0 !important; }
.adminbtn { border-color: #ff8a3a !important; }
.amb { border-color: var(--violet) !important; box-shadow: 0 0 12px rgba(201,182,255,0.45); }
.badge { font-size: 10px; letter-spacing: 1px; padding: 3px 7px; border-radius: 20px; background: linear-gradient(90deg, rgba(122,42,106,0.8), rgba(58,42,122,0.8)); color: #ffd0f4; cursor: pointer; border: 1px solid rgba(255,138,224,0.4); white-space: nowrap; }
.lock { position: fixed; inset: 0; z-index: 40; background: rgba(2,3,10,0.8); display: flex; align-items: center; justify-content: center; padding: 16px; backdrop-filter: blur(4px); }
.lockcard { max-width: 420px; background: #0a0f24; border: 1px solid #ffd76a; border-radius: 12px; padding: 22px; color: #dfe7ff; font: 14px system-ui; box-shadow: 0 0 50px rgba(255,215,106,0.2); display: grid; gap: 10px; }
.lockcard h2 { margin: 0; color: #ffd76a; }
.lockcard p, .lockcard ul { margin: 0; line-height: 1.45; }
.lockcard ul { padding-left: 18px; }
.lockcard button { padding: 10px; border-radius: 6px; border: 1px solid #ffd76a; background: #3a2e08; color: #ffd76a; font-size: 15px; cursor: pointer; }
.lockcard button.ghost { border-color: #3a4a8a; background: #1a2348; color: #dfe7ff; font-size: 13px; }
.lockcard.alpha { border-color: #ff8ae0; box-shadow: 0 0 50px rgba(255,138,224,0.25); }
.lockcard.alpha h2 { color: #ff8ae0; }
.alarm { color: #ff8a8a; font-weight: 700; animation: blink 1s infinite alternate; display: inline-flex; gap: 4px; align-items: center; cursor: pointer; white-space: nowrap; }
.small { font-size: 12px; }
.ally { color: #7dffb0; margin: 8px 0 0; }
@keyframes blink { to { opacity: 0.5; } }
</style>
