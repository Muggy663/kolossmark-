<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import { collection, doc, onSnapshot, type Unsubscribe } from 'firebase/firestore'
import { auth, db } from './firebase'
import { generateSystem, WORLD_ID, WORLD_SEED, type Colossus } from './shared/world'
import type { PlayerState } from './shared/economy'
import StarMap from './components/StarMap.vue'
import LoginView from './components/LoginView.vue'
import JoinView from './components/JoinView.vue'
import BasePanel from './components/BasePanel.vue'

type PlayerDoc = PlayerState & { name: string; colossusId: string }

const { belts } = generateSystem(WORLD_SEED)
const user = ref<User | null>(null)
const authReady = ref(false)
const player = ref<PlayerDoc | null>(null)
const playerLoaded = ref(false)
const colossi = ref<Colossus[]>([])
const showBase = ref(true)
const loadError = ref('')

let unsubs: Unsubscribe[] = []
const stopListeners = () => { unsubs.forEach((u) => u()); unsubs = [] }

const stopAuth = onAuthStateChanged(auth, (u) => { user.value = u; authReady.value = true })

watch(user, (u) => {
  stopListeners()
  player.value = null
  playerLoaded.value = false
  colossi.value = []
  if (!u) return
  const onErr = (e: Error) => { loadError.value = e.message }
  unsubs.push(onSnapshot(doc(db, 'players', u.uid), (s) => {
    player.value = s.exists() ? (s.data() as PlayerDoc) : null
    playerLoaded.value = true
  }, onErr))
  unsubs.push(onSnapshot(collection(db, 'world', WORLD_ID, 'colossi'), (s) => {
    colossi.value = s.docs.map((d) => d.data() as Colossus)
  }, onErr))
})

onBeforeUnmount(() => { stopAuth(); stopListeners() })

const myColossus = computed(() => colossi.value.find((c) => c.id === user.value?.uid) ?? null)
</script>

<template>
  <div v-if="!authReady" class="screen"><p class="loading">Verbinde mit Seraph-7 …</p></div>
  <LoginView v-else-if="!user" />
  <div v-else-if="loadError" class="screen"><p class="err">Fehler: {{ loadError }}</p></div>
  <div v-else-if="!playerLoaded" class="screen"><p class="loading">Lade Spielstand …</p></div>
  <JoinView v-else-if="!player" />
  <StarMap v-else :players="colossi" :my-id="user.uid">
    <template #toolbar>
      <button @click="showBase = !showBase">{{ showBase ? 'Basis ausblenden' : 'Basis' }}</button>
      <span class="who">{{ player.name }}</span>
      <button @click="signOut(auth)">Abmelden</button>
    </template>
    <BasePanel v-if="showBase && myColossus" :state="player" :colossus="myColossus" :belts="belts" />
  </StarMap>
</template>

<style scoped>
.who { margin-left: auto; color: #ffd76a; }
</style>
