<script setup lang="ts">
import { onBeforeUnmount, reactive, ref } from 'vue'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { api, db, errMsg, type AdminHerdChat } from '../firebase'
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUS } from '../shared/community'

const emit = defineEmits<{ close: [] }>()
const tab = ref<'feedback' | 'chat' | 'tools'>('feedback')
const error = ref('')
const info = ref('')
async function run(fn: () => Promise<unknown>, ok = '') {
  error.value = ''; info.value = ''
  try { await fn(); info.value = ok } catch (e) { error.value = errMsg(e) }
}

interface Item { id: string; authorName: string; category: string; title: string; text: string; status: string; votes: number; reply?: string; version?: string; device?: string; createdAt: number }
const items = ref<Item[]>([])
const replies = reactive<Record<string, string>>({})
const unsub = onSnapshot(query(collection(db, 'feedback'), orderBy('createdAt', 'desc'), limit(200)), (s) => {
  items.value = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Item, 'id'>) }))
  for (const i of items.value) if (replies[i.id] === undefined) replies[i.id] = i.reply ?? ''
})
onBeforeUnmount(() => unsub())
const filter = ref('offen')
const shown = () => items.value.filter((i) => filter.value === 'alle' || (filter.value === 'offen' ? ['neu', 'geprueft'].includes(i.status) : i.status === filter.value))
const cat = (k: string) => FEEDBACK_CATEGORIES.find((c) => c.key === k)?.label ?? k

const chats = ref<AdminHerdChat[]>([])
async function loadChats() { await run(async () => { chats.value = (await api.adminListChats()).data.herds }) }
async function delMsg(h: AdminHerdChat, id: string) {
  await run(() => api.adminDeleteMessage({ herdId: h.id, msgId: id }), 'Nachricht gelöscht.')
  h.messages = h.messages.filter((m) => m.id !== id)
}
const date = (t: number) => new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal">
      <button class="x" @click="emit('close')">×</button>
      <h2>🛠 Admin</h2>
      <nav class="tabs">
        <button :class="{ on: tab === 'feedback' }" @click="tab = 'feedback'">Community-Tafel</button>
        <button :class="{ on: tab === 'chat' }" @click="tab = 'chat'; loadChats()">Chat-Moderation</button>
        <button :class="{ on: tab === 'tools' }" @click="tab = 'tools'">Werkzeuge</button>
      </nav>
      <p v-if="error" class="err">{{ error }}</p>
      <p v-if="info" class="ok">{{ info }}</p>

      <section v-if="tab === 'feedback'">
        <select v-model="filter">
          <option value="offen">Offen (neu/geprüft)</option><option value="alle">Alle</option>
          <option v-for="(s, k) in FEEDBACK_STATUS" :key="k" :value="k">{{ s.label }}</option>
        </select>
        <ul class="list">
          <li v-for="i in shown()" :key="i.id">
            <div class="meta">{{ cat(i.category) }} · ▲{{ i.votes }} · {{ i.authorName }} · {{ date(i.createdAt) }} · v{{ i.version }}</div>
            <strong>{{ i.title }}</strong>
            <p>{{ i.text }}</p>
            <p v-if="i.device" class="dev">{{ i.device }}</p>
            <div class="row">
              <select :value="i.status" @change="run(() => api.adminSetFeedback({ id: i.id, status: ($event.target as HTMLSelectElement).value }), 'Status gespeichert.')">
                <option v-for="(s, k) in FEEDBACK_STATUS" :key="k" :value="k">{{ s.label }}</option>
              </select>
              <input v-model="replies[i.id]" placeholder="Antwort an die Community (optional)" />
              <button @click="run(() => api.adminSetFeedback({ id: i.id, status: i.status, reply: replies[i.id] }), 'Antwort gespeichert.')">Antworten</button>
              <button class="del" @click="run(() => api.adminDeleteFeedback({ id: i.id }), 'Gelöscht.')">Löschen</button>
            </div>
          </li>
          <li v-if="!shown().length" class="empty">Nichts zu tun 🎉</li>
        </ul>
      </section>

      <section v-else-if="tab === 'chat'">
        <button @click="loadChats">↻ Neu laden</button>
        <div v-for="h in chats" :key="h.id" class="herd">
          <h3>[{{ h.tag }}] {{ h.name }} <small>{{ h.members }} Mitglieder</small></h3>
          <p v-if="!h.messages.length" class="empty">Keine Nachrichten.</p>
          <div v-for="m in h.messages" :key="m.id" class="msg">
            <span class="n">{{ m.name }}</span> <span class="t">{{ date(m.at) }}</span>
            <span class="txt">{{ m.text }}</span>
            <button class="del" @click="delMsg(h, m.id)">✕</button>
          </div>
        </div>
      </section>

      <section v-else>
        <button @click="run(async () => { const r = await api.refreshRankings(); info = `Ranglisten neu berechnet (${r.data.players} Spieler).` })">🏆 Ranglisten jetzt neu berechnen</button>
      </section>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.75); z-index: 26; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(900px, 100%); max-height: 100%; overflow-y: auto; background: #0a0f24; border: 1px solid #ff8a3a;
  border-radius: 12px; padding: 18px; color: #dfe7ff; font: 13px var(--font); box-sizing: border-box; }
.x { position: absolute; top: 10px; right: 12px; background: none; border: none; color: #dfe7ff; font-size: 22px; cursor: pointer; }
h2 { margin: 0 0 10px; color: #ffb36a; }
h3 { margin: 12px 0 4px; color: #7dffb0; } h3 small { opacity: 0.6; font-weight: 400; }
.tabs { display: flex; gap: 6px; margin-bottom: 10px; flex-wrap: wrap; }
button, select, input { background: linear-gradient(180deg, rgba(40,52,110,0.85), rgba(22,30,70,0.85)); color: var(--text); border: 1px solid rgba(110,135,220,0.45); border-radius: 6px; padding: 5px 9px; font: inherit; }
button { cursor: pointer; }
.tabs button.on { border-color: #ffb36a; color: #ffb36a; }
.list { list-style: none; padding: 0; margin: 10px 0 0; display: grid; gap: 8px; }
.list li { background: rgba(30,40,80,0.4); border-radius: 8px; padding: 10px; }
.list p { margin: 4px 0; white-space: pre-wrap; }
.meta, .dev { font-size: 11px; opacity: 0.6; }
.row { display: flex; gap: 6px; flex-wrap: wrap; }
.row input { flex: 1; min-width: 180px; }
.del { border-color: #ff6a6a; color: #ff8a8a; }
.msg { display: flex; gap: 6px; align-items: baseline; padding: 3px 0; border-bottom: 1px solid rgba(120,160,255,0.08); }
.msg .n { color: #9fb4ff; font-weight: 600; } .msg .t { font-size: 10px; opacity: 0.5; }
.msg .txt { flex: 1; word-break: break-word; }
.msg .del { padding: 0 6px; }
.empty { opacity: 0.6; }
.err { color: #ff8a8a; } .ok { color: #7dffb0; }
</style>
