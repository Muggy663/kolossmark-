<script setup lang="ts">
import { intlLocale } from '../i18n'
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  addDoc, collection, limit, onSnapshot, orderBy, query, serverTimestamp, type Timestamp,
} from 'firebase/firestore'
import { db, errMsg, failMsg } from '../firebase'
import { CHAT_MAX } from '../shared/herds'

const props = defineProps<{ herdId: string; myId: string; myName: string }>()

interface Msg { id: string; uid: string; name: string; text: string; createdAt: Timestamp | null }
const msgs = ref<Msg[]>([])
const text = ref('')
const error = ref('')
const busy = ref(false)
const box = ref<HTMLElement | null>(null)
let unsub = () => {}

watch(() => props.herdId, (id) => {
  unsub()
  msgs.value = []
  unsub = onSnapshot(query(collection(db, 'herds', id, 'messages'), orderBy('createdAt', 'desc'), limit(50)), async (s) => {
    msgs.value = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Msg, 'id'>) })).reverse()
    await nextTick()
    box.value?.scrollTo({ top: box.value.scrollHeight })
  }, (e) => { error.value = e.message })
}, { immediate: true })
onBeforeUnmount(() => unsub())

async function send() {
  const t = text.value.trim()
  if (!t || busy.value) return
  busy.value = true; error.value = ''
  try {
    await addDoc(collection(db, 'herds', props.herdId, 'messages'), {
      uid: props.myId, name: props.myName, text: t.slice(0, CHAT_MAX), createdAt: serverTimestamp(),
    })
    text.value = ''
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}

const time = (ts: Timestamp | null) => ts ? ts.toDate().toLocaleTimeString(intlLocale(), { hour: '2-digit', minute: '2-digit' }) : '…'
</script>

<template>
  <div class="chat">
    <div ref="box" class="msgs">
      <p v-if="!msgs.length" class="empty">{{ $t('Noch keine Nachrichten. Sag hallo!') }}</p>
      <div v-for="m in msgs" :key="m.id" :class="['m', { mine: m.uid === myId }]">
        <span class="n">{{ m.name }}</span><span class="t">{{ time(m.createdAt) }}</span>
        <div class="x">{{ m.text }}</div>
      </div>
    </div>
    <form class="in" @submit.prevent="send">
      <input v-model="text" :maxlength="CHAT_MAX" :placeholder="$t('Nachricht an die Herde …')" />
      <button :disabled="busy || !text.trim()">➤</button>
    </form>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.chat { display: grid; gap: 6px; }
.msgs { height: 220px; overflow-y: auto; background: rgba(0,0,0,0.25); border-radius: 6px; padding: 6px; display: grid; gap: 6px; align-content: start; }
.empty { opacity: 0.5; margin: 0; }
.m { background: rgba(30,40,80,0.5); border-radius: 6px; padding: 4px 7px; max-width: 90%; }
.m.mine { justify-self: end; background: rgba(80,65,20,0.5); }
.n { font-weight: 600; color: #9fb4ff; margin-right: 6px; }
.mine .n { color: #ffd76a; }
.t { font-size: 10px; opacity: 0.5; }
.x { white-space: pre-wrap; word-break: break-word; }
.in { display: flex; gap: 4px; }
.in input { flex: 1; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 5px; min-width: 0; }
.err { color: #ff8a8a; margin: 0; }
</style>
