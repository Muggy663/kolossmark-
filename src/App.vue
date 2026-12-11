<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { onAuthStateChanged, signOut, sendEmailVerification, type User } from 'firebase/auth'
import {
  collection, doc, limit, onSnapshot, orderBy, query, where, type Unsubscribe,
} from 'firebase/firestore'
import { api, auth, db, errMsg, SESSION_ID, DEVICE, sessionLost } from './firebase'
import { APP_VERSION } from './version'
import CommunityModal from './components/CommunityModal.vue'
import ToastHost from './components/ToastHost.vue'
import { toast } from './toast'
import { soundOn, ambientOn, toggleSound, setAmbient } from './sound'
import TutorialOverlay from './components/TutorialOverlay.vue'
import MissionTracker from './components/MissionTracker.vue'
import RankingModal from './components/RankingModal.vue'
import AdminModal from './components/AdminModal.vue'
import type { DailyState } from './shared/daily'
import { emptyStats, type PlayerStats, type QuestContext } from './shared/quests'
import { tutorial, startTutorial } from './tutorial'
import { effectiveBoss, type BossState } from './shared/boss'
import { generateSystem, WORLD_ID, WORLD_SEED, type Colossus } from './shared/world'
import { resolve, type PlayerState } from './shared/economy'
import type { Fleet, Report } from './shared/types'
import type { Herd } from './shared/herds'
import { fmtDur } from './format'
import { gameNow } from './clock'
import StarMap from './components/StarMap.vue'
import LoginView from './components/LoginView.vue'
import JoinView from './components/JoinView.vue'
import BasePanel from './components/BasePanel.vue'
import AttackPanel from './components/AttackPanel.vue'
import BattleReplay from './components/BattleReplay.vue'

type PlayerDoc = PlayerState & {
  name: string; colossusId: string; protectedUntil?: number; herdId?: string | null
  session?: { id: string; at: number; device: string } | null
  quests?: string[]
  stats?: Partial<PlayerStats>
  daily?: DailyState | null
}

const { belts } = generateSystem(WORLD_SEED)
const user = ref<User | null>(null)
const authReady = ref(false)
const player = ref<PlayerDoc | null>(null)
const playerLoaded = ref(false)
const colossi = ref<Colossus[]>([])
const ownFleets = ref<Fleet[]>([])
const incomingFleets = ref<Fleet[]>([])
const reports = ref<Report[]>([])
const replay = ref<Report | null>(null)
const herd = ref<Herd | null>(null)
let unsubHerd: Unsubscribe = () => {}
const showBase = ref(true)
const loadError = ref('')
const syncError = ref('')
const now = ref(gameNow())
const community = ref(false)
const ranking = ref(false)
const adminOpen = ref(false)
const isAdmin = ref(false)
const needsVerify = ref(false)
async function verifyEmail() {
  if (!auth.currentUser) return
  await sendEmailVerification(auth.currentUser)
  toast('📧 Bestätigungs-E-Mail gesendet', 'Klicke auf den Link in der Mail, melde dich danach ab und wieder an.', 'info', 9000)
}
const ALPHA_KEY = 'km-alpha-ack-0.9'
const alphaAck = ref(localStorage.getItem(ALPHA_KEY) === '1')
function ackAlpha(withTutorial = false) {
  localStorage.setItem(ALPHA_KEY, '1'); alphaAck.value = true
  if (withTutorial) { showBase.value = true; startTutorial(true) }
}
const bossRaw = ref<BossState | null>(null)
const boss = computed(() => effectiveBoss(bossRaw.value, now.value))

// Ein aktives Gerät pro Konto: beim Laden dieses Gerät aktivieren
const claimed = ref(false)
async function claim() {
  try {
    await api.claimSession({ device: DEVICE })
    claimed.value = true
    api.adminStatus().then((r) => { isAdmin.value = r.data.admin; needsVerify.value = !!r.data.needsVerify }).catch(() => {})
    sessionLost.value = false
  } catch (e) { syncError.value = errMsg(e) }
}
const otherDevice = computed(() => sessionLost.value ||
  (claimed.value && !!player.value?.session && player.value.session.id !== SESSION_ID))

let unsubs: Unsubscribe[] = []
let claiming = false
const stopListeners = () => { unsubs.forEach((u) => u()); unsubs = [] }

const stopAuth = onAuthStateChanged(auth, (u) => { user.value = u; authReady.value = true })

watch(user, (u) => {
  stopListeners()
  player.value = null
  playerLoaded.value = false
  colossi.value = []; ownFleets.value = []; incomingFleets.value = []; reports.value = []
  claimed.value = false
  if (!u) return
  const onErr = (e: Error) => { loadError.value = e.message }
  unsubs.push(onSnapshot(doc(db, 'players', u.uid), (s) => {
    player.value = s.exists() ? (s.data() as PlayerDoc) : null
    playerLoaded.value = true
    if (player.value && !claimed.value && !claiming) { claiming = true; claim().finally(() => { claiming = false }) }
  }, onErr))
  unsubs.push(onSnapshot(collection(db, 'world', WORLD_ID, 'colossi'), (s) => {
    colossi.value = s.docs.map((d) => d.data() as Colossus)
  }, onErr))
  unsubs.push(onSnapshot(doc(db, 'world', WORLD_ID, 'boss', 'state'), (s) => {
    const prev = bossRaw.value
    bossRaw.value = s.exists() ? (s.data() as BossState) : null
    if (prev && !prev.killedAt && bossRaw.value?.killedAt) {
      toast('🔥 Der Urkoloss ist gefallen!', `Erlegt von ${bossRaw.value.lastKiller ?? 'einer Herde'}. Die Beute wurde verteilt.`, 'epic', 8000)
    }
  }, () => { /* noch kein Boss-Dokument */ }))
  const asFleets = (s: { docs: { id: string; data: () => unknown }[] }) =>
    s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Fleet, 'id'>) }))
  unsubs.push(onSnapshot(query(collection(db, 'fleets'), where('owner', '==', u.uid)), (s) => { ownFleets.value = asFleets(s) }, onErr))
  unsubs.push(onSnapshot(query(collection(db, 'fleets'), where('target', '==', u.uid)), (s) => { incomingFleets.value = asFleets(s) }, onErr))
  unsubs.push(onSnapshot(query(collection(db, 'reports'), where('participants', 'array-contains', u.uid),
    orderBy('createdAt', 'desc'), limit(25)), (s) => {
    reports.value = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Report, 'id'>) }))
  }, onErr))
})

const fleets = computed(() => [...ownFleets.value, ...incomingFleets.value.filter((f) => f.owner !== user.value?.uid)])
const myColossus = computed(() => colossi.value.find((c) => c.id === user.value?.uid) ?? null)
const myHerdId = computed(() => player.value?.herdId ?? null)
// Verbündete = Kolosse der übrigen Herdenmitglieder
const allies = computed(() => myHerdId.value
  ? colossi.value.filter((c) => (c as Colossus & { herdId?: string }).herdId === myHerdId.value && c.id !== user.value?.uid)
  : [])

watch(myHerdId, (id) => {
  unsubHerd(); herd.value = null
  if (!id) return
  unsubHerd = onSnapshot(doc(db, 'herds', id), (s) => {
    herd.value = s.exists() ? { ...(s.data() as Omit<Herd, 'id'>), id: s.id } : null
  }, () => { herd.value = null })
})
// Lokale Vorschau. Die verbindlichen Werte berechnet der Server.
const live = computed(() => player.value && myColossus.value ? resolve(player.value, myColossus.value, belts, now.value, allies.value) : null)
/** Neuester Spionagebericht zu einem Ziel. */
function intelFor(id: string) {
  const r = reports.value.find((x) => x.kind === 'scout' && x.target === id && x.intel)
  return r ? { intel: r.intel!, at: r.createdAt } : null
}
const questCtx = computed<QuestContext | null>(() => live.value
  ? { s: live.value, stats: { ...emptyStats(), ...(player.value?.stats ?? {}) }, inHerd: !!myHerdId.value }
  : null)
const nextIncoming = computed(() => incomingFleets.value
  .filter((f) => f.status === 'outbound').sort((a, b) => a.arriveAt - b.arriveAt)[0] ?? null)

// Neue Angriffe sofort melden
watch(() => incomingFleets.value.filter((f) => f.status === 'outbound').map((f) => f.id).join(), (ids, old) => {
  if (old === undefined || !ids) return
  const fresh = ids.split(',').filter((id) => !old.split(',').includes(id))
  for (const id of fresh) {
    const f = incomingFleets.value.find((x) => x.id === id)
    if (f) toast('⚠ Angriff im Anflug!', `${f.ownerName} greift an – Einschlag in ${fmtDur(f.arriveAt - gameNow())}`, 'warn', 8000)
  }
})

// Sekundentakt: Uhr weiterstellen und Server synchronisieren, wenn ein Ereignis fällig ist
let syncing = false
let lastSync = 0
const timer = window.setInterval(async () => {
  now.value = gameNow()
  const p = player.value
  if (!p || syncing || otherDevice.value || now.value - lastSync < 3000) return
  const due = (p.queue && p.queue.finishAt <= now.value) ||
    fleets.value.some((f) => f.nextAt <= now.value)
  if (!due) return
  syncing = true; lastSync = now.value
  try { await api.sync(); syncError.value = '' } catch (e) { syncError.value = errMsg(e) } finally { syncing = false }
}, 1000)

onBeforeUnmount(() => { stopAuth(); stopListeners(); unsubHerd(); clearInterval(timer) })
</script>

<template>
  <div v-if="!authReady" class="screen"><p class="loading">Verbinde mit Seraph-7 …</p></div>
  <LoginView v-else-if="!user" />
  <div v-else-if="loadError" class="screen"><p class="err">Fehler: {{ loadError }}</p></div>
  <div v-else-if="!playerLoaded" class="screen"><p class="loading">Lade Spielstand …</p></div>
  <JoinView v-else-if="!player" />
  <StarMap v-else :players="colossi" :my-id="user.uid" :fleets="fleets" :my-herd-id="myHerdId" :boss="boss">
    <template #toolbar>
      <button @click="showBase = !showBase">{{ showBase ? 'Basis ✕' : 'Basis' }}</button>
      <span v-if="nextIncoming" class="alarm">⚠ Angriff in {{ fmtDur(nextIncoming.arriveAt - now) }}</span>
      <span v-if="syncError" class="err small">{{ syncError }}</span>
      <button class="community" @click="community = true">💬 Feedback & Ideen</button>
      <button title="Ranglisten" @click="ranking = true">🏆</button>
      <button :title="soundOn ? 'Ton aus' : 'Ton an'" @click="toggleSound">{{ soundOn ? '🔊' : '🔇' }}</button>
      <button v-if="soundOn" :class="{ amb: ambientOn }" title="Klangteppich: Gesang der Kolosse" @click="setAmbient(!ambientOn)">🎵</button>
      <button v-if="isAdmin" class="adminbtn" title="Admin" @click="adminOpen = true">🛠</button>
      <button v-else-if="needsVerify" class="adminbtn" title="Für Admin-Zugang E-Mail bestätigen" @click="verifyEmail">🛠 E-Mail bestätigen</button>
      <button title="Tutorial starten" @click="showBase = true; startTutorial()">❓</button>
      <span class="who">{{ player.name }}</span>
      <span class="badge" title="Alpha-Version" @click="community = true">ALPHA v{{ APP_VERSION }}</span>
      <button @click="signOut(auth)">Abmelden</button>
    </template>
    <template #target="{ target }">
      <p v-if="myHerdId && target.herdId === myHerdId" class="ally">🤝 Verbündeter deiner Herde</p>
      <AttackPanel v-else-if="live && myColossus" :target="target" :home="myColossus" :live="live" :now="now"
        :boss="boss" :my-herd-id="myHerdId" :my-id="user.uid" :intel="intelFor(target.id)" />
    </template>
    <BasePanel v-if="showBase && myColossus && live" :live="live" :now="now" :colossus="myColossus" :belts="belts"
      :fleets="fleets" :reports="reports" :my-id="user.uid" :my-name="player.name"
      :herd="herd" :allies="allies" @replay="replay = $event" />
    <MissionTracker v-if="questCtx" :ctx="questCtx" :claimed="player.quests ?? []" :uid="user.uid" :daily="player.daily" :now="now" />
  </StarMap>
  <BattleReplay v-if="replay" :key="replay.id" :report="replay" @close="replay = null" />
  <CommunityModal v-if="community && user" :my-id="user.uid" @close="community = false" />
  <RankingModal v-if="ranking && user" :my-id="user.uid" :my-herd-id="myHerdId" @close="ranking = false" />
  <AdminModal v-if="adminOpen && isAdmin" @close="adminOpen = false" />
  <ToastHost />
  <TutorialOverlay v-if="user && player && alphaAck && tutorial.active && !otherDevice" :live="live" :in-herd="!!myHerdId" />

  <!-- Anderes Gerät aktiv -->
  <div v-if="user && player && otherDevice" class="lock">
    <div class="lockcard">
      <h2>📱 Auf anderem Gerät aktiv</h2>
      <p>Dein Koloss wird gerade von einem anderen Gerät aus gesteuert
        <template v-if="player.session?.device">({{ player.session.device }})</template>.
        Pro Konto ist immer nur ein Gerät aktiv.</p>
      <button @click="claim">Hier weiterspielen</button>
      <button class="ghost" @click="signOut(auth)">Abmelden</button>
    </div>
  </div>

  <!-- Alpha-Hinweis beim ersten Besuch -->
  <div v-if="user && player && !alphaAck && !otherDevice" class="lock">
    <div class="lockcard alpha">
      <h2>🧪 Willkommen in der Alpha!</h2>
      <p>Kolossmark ist ein junges Community-Projekt (Version {{ APP_VERSION }}).</p>
      <ul>
        <li>Es gibt noch Fehler, Werte ändern sich häufig.</li>
        <li><strong>Spielstände können zurückgesetzt werden.</strong></li>
        <li>Deine Ideen gestalten das Spiel mit – über <em>💬 Feedback & Ideen</em> oben in der Leiste.</li>
      </ul>
      <button @click="ackAlpha(true)">🎓 Einweisung beginnen</button>
    </div>
  </div>
</template>

<style scoped>
.who { margin-left: auto; color: #ffd76a; }
.community { border-color: #ff8ae0 !important; color: #ffc4f0 !important; }
.adminbtn { border-color: #ff8a3a !important; }
.amb { border-color: var(--violet) !important; box-shadow: 0 0 12px rgba(201,182,255,0.45); }
.badge { font-size: 10px; letter-spacing: 1px; padding: 2px 6px; border-radius: 4px; background: linear-gradient(90deg, #7a2a6a, #3a2a7a); color: #ffd0f4; cursor: pointer; }
.lock { position: fixed; inset: 0; z-index: 40; background: rgba(2,3,10,0.8); display: flex; align-items: center; justify-content: center; padding: 16px; backdrop-filter: blur(4px); }
.lockcard { max-width: 420px; background: #0a0f24; border: 1px solid #ffd76a; border-radius: 12px; padding: 22px; color: #dfe7ff; font: 14px system-ui; box-shadow: 0 0 50px rgba(255,215,106,0.2); display: grid; gap: 10px; }
.lockcard h2 { margin: 0; color: #ffd76a; }
.lockcard p, .lockcard ul { margin: 0; line-height: 1.45; }
.lockcard ul { padding-left: 18px; }
.lockcard button { padding: 10px; border-radius: 6px; border: 1px solid #ffd76a; background: #3a2e08; color: #ffd76a; font-size: 15px; cursor: pointer; }
.lockcard button.ghost { border-color: #3a4a8a; background: #1a2348; color: #dfe7ff; font-size: 13px; }
.lockcard.alpha { border-color: #ff8ae0; box-shadow: 0 0 50px rgba(255,138,224,0.25); }
.lockcard.alpha h2 { color: #ff8ae0; }
.alarm { color: #ff6a6a; font-weight: 700; animation: blink 1s infinite alternate; }
.small { font-size: 12px; }
.ally { color: #7dffb0; margin: 8px 0 0; }
@keyframes blink { to { opacity: 0.5; } }
</style>
