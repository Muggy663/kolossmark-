<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import {
  collection, doc, limit, onSnapshot, orderBy, query, where, type Unsubscribe,
} from 'firebase/firestore'
import { api, auth, db, errMsg } from './firebase'
import { generateSystem, WORLD_ID, WORLD_SEED, type Colossus } from './shared/world'
import { resolve, type PlayerState } from './shared/economy'
import type { Fleet, Report } from './shared/types'
import type { Herd } from './shared/herds'
import { fmtDur } from './format'
import StarMap from './components/StarMap.vue'
import LoginView from './components/LoginView.vue'
import JoinView from './components/JoinView.vue'
import BasePanel from './components/BasePanel.vue'
import AttackPanel from './components/AttackPanel.vue'
import BattleReplay from './components/BattleReplay.vue'

type PlayerDoc = PlayerState & { name: string; colossusId: string; protectedUntil?: number; herdId?: string | null }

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
const now = ref(Date.now())

let unsubs: Unsubscribe[] = []
const stopListeners = () => { unsubs.forEach((u) => u()); unsubs = [] }

const stopAuth = onAuthStateChanged(auth, (u) => { user.value = u; authReady.value = true })

watch(user, (u) => {
  stopListeners()
  player.value = null
  playerLoaded.value = false
  colossi.value = []; ownFleets.value = []; incomingFleets.value = []; reports.value = []
  if (!u) return
  const onErr = (e: Error) => { loadError.value = e.message }
  unsubs.push(onSnapshot(doc(db, 'players', u.uid), (s) => {
    player.value = s.exists() ? (s.data() as PlayerDoc) : null
    playerLoaded.value = true
  }, onErr))
  unsubs.push(onSnapshot(collection(db, 'world', WORLD_ID, 'colossi'), (s) => {
    colossi.value = s.docs.map((d) => d.data() as Colossus)
  }, onErr))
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
const nextIncoming = computed(() => incomingFleets.value
  .filter((f) => f.status === 'outbound').sort((a, b) => a.arriveAt - b.arriveAt)[0] ?? null)

// Sekundentakt: Uhr weiterstellen und Server synchronisieren, wenn ein Ereignis fällig ist
let syncing = false
let lastSync = 0
const timer = window.setInterval(async () => {
  now.value = Date.now()
  const p = player.value
  if (!p || syncing || now.value - lastSync < 3000) return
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
  <StarMap v-else :players="colossi" :my-id="user.uid" :fleets="fleets" :my-herd-id="myHerdId">
    <template #toolbar>
      <button @click="showBase = !showBase">{{ showBase ? 'Basis ✕' : 'Basis' }}</button>
      <span v-if="nextIncoming" class="alarm">⚠ Angriff in {{ fmtDur(nextIncoming.arriveAt - now) }}</span>
      <span v-if="syncError" class="err small">{{ syncError }}</span>
      <span class="who">{{ player.name }}</span>
      <button @click="signOut(auth)">Abmelden</button>
    </template>
    <template #target="{ target }">
      <p v-if="myHerdId && target.herdId === myHerdId" class="ally">🤝 Verbündeter deiner Herde</p>
      <AttackPanel v-else-if="live && myColossus" :target="target" :home="myColossus" :live="live" :now="now" />
    </template>
    <BasePanel v-if="showBase && myColossus && live" :live="live" :now="now" :colossus="myColossus" :belts="belts"
      :fleets="fleets" :reports="reports" :my-id="user.uid" :my-name="player.name"
      :herd="herd" :allies="allies" @replay="replay = $event" />
  </StarMap>
  <BattleReplay v-if="replay" :key="replay.id" :report="replay" @close="replay = null" />
</template>

<style scoped>
.who { margin-left: auto; color: #ffd76a; }
.alarm { color: #ff6a6a; font-weight: 700; animation: blink 1s infinite alternate; }
.small { font-size: 12px; }
.ally { color: #7dffb0; margin: 8px 0 0; }
@keyframes blink { to { opacity: 0.5; } }
</style>
