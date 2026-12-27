<script setup lang="ts">
import { intlLocale, t } from '../i18n'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  addDoc, collection, limit, onSnapshot, orderBy, query, serverTimestamp, type Timestamp,
} from 'firebase/firestore'
import { db, failMsg } from '../firebase'
import { CHAT_MAX } from '../shared/herds'

const props = defineProps<{ herdId: string; myId: string; myName: string }>()

interface Msg { id: string; uid: string; name: string; text: string; createdAt: Timestamp | null }
const msgs = ref<Msg[]>([])
const text = ref('')
const error = ref('')
const busy = ref(false)
const box = ref<HTMLElement | null>(null)
const field = ref<HTMLInputElement | null>(null)
let unsub = () => {}

// Ungelesen-Marke: Zeitpunkt, bis zu dem dieses Gerät den Chat zuletzt gesehen hat
const seenKey = (id: string) => 'km-herdchat-seen-' + id
const seenAtOpen = ref(0)
const ms = (m: Msg) => m.createdAt?.toMillis() ?? Date.now()
const nearBottom = () => !box.value || box.value.scrollHeight - box.value.scrollTop - box.value.clientHeight < 80

watch(() => props.herdId, (id) => {
  unsub()
  msgs.value = []
  try { seenAtOpen.value = Number(localStorage.getItem(seenKey(id)) ?? 0) } catch { seenAtOpen.value = 0 }
  unsub = onSnapshot(query(collection(db, 'herds', id, 'messages'), orderBy('createdAt', 'desc'), limit(50)), async (s) => {
    const stick = nearBottom() || !msgs.value.length
    msgs.value = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Msg, 'id'>) })).reverse()
    const last = msgs.value[msgs.value.length - 1]
    const mineLast = !!last && last.uid === props.myId
    await nextTick()
    if (stick || mineLast) box.value?.scrollTo({ top: box.value.scrollHeight })
    if (last?.createdAt) { try { localStorage.setItem(seenKey(id), String(ms(last))) } catch { /* privat */ } }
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
const dayKey = (d: Date) => d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate()
function dayLabel(d: Date) {
  const now = new Date(), yest = new Date(now.getTime() - 86_400_000)
  if (dayKey(d) === dayKey(now)) return t('Heute')
  if (dayKey(d) === dayKey(yest)) return t('Gestern')
  return d.toLocaleDateString(intlLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' })
}
const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Nachrichtentext in Teile zerlegen: @Name wird hervorgehoben, eine Erwähnung von dir besonders. */
function parts(m: Msg) {
  const me = props.myName.trim()
  const re = new RegExp('(' + (me ? escRe('@' + me) + '|' : '') + '@\\S+)', 'gi')
  return m.text.split(re).filter((p) => p !== '').map((p) => ({ p, at: /^@\S/.test(p), me: !!me && p.toLowerCase().startsWith('@' + me.toLowerCase()) }))
}
const rows = computed(() => {
  let prevDay = -1, markerDone = false
  return msgs.value.map((m) => {
    const d = m.createdAt ? m.createdAt.toDate() : new Date()
    const k = dayKey(d)
    const day = k !== prevDay ? dayLabel(d) : ''
    prevDay = k
    const fresh = !markerDone && seenAtOpen.value > 0 && m.uid !== props.myId && !!m.createdAt && ms(m) > seenAtOpen.value
    if (fresh) markerDone = true
    return { m, day, fresh, ping: m.uid !== props.myId && parts(m).some((x) => x.me) }
  })
})
function mention(name: string) {
  if (!name || name === props.myName) return
  const add = '@' + name + ' '
  if (!text.value.includes(add)) text.value = (text.value ? text.value.replace(/\s*$/, ' ') : '') + add
  void nextTick(() => field.value?.focus())
}
const left = computed(() => CHAT_MAX - text.value.length)
function hello() { text.value = t('Hallo zusammen! 👋'); void send() }
// Moderation nur auf diesem Gerät: einzelne Nachrichten ausblenden oder Spieler stummschalten
const HIDE_KEY = 'km-herdchat-hidden'
function loadHidden(): { msgs: string[]; uids: string[] } {
  try {
    const o = JSON.parse(localStorage.getItem(HIDE_KEY) ?? '{}')
    return { msgs: Array.isArray(o.msgs) ? o.msgs.slice(-200) : [], uids: Array.isArray(o.uids) ? o.uids.slice(-100) : [] }
  } catch { return { msgs: [], uids: [] } }
}
const hidden = ref(loadHidden())
function saveHidden() { try { localStorage.setItem(HIDE_KEY, JSON.stringify(hidden.value)) } catch { /* privat */ } }
const isHidden = (m: Msg) => hidden.value.msgs.includes(m.id) || hidden.value.uids.includes(m.uid)
const hiddenCount = computed(() => msgs.value.filter((m) => m.uid !== props.myId && isHidden(m)).length)
const visibleRows = computed(() => rows.value.filter((r) => r.m.uid === props.myId || !isHidden(r.m)))
function hideMsg(m: Msg) { hidden.value = { ...hidden.value, msgs: [...hidden.value.msgs, m.id] }; saveHidden() }
function muteUser(m: Msg) {
  if (!window.confirm(t('Von {0} nichts mehr sehen? Das gilt nur auf diesem Gerät.').replace('{0}', m.name))) return
  hidden.value = { ...hidden.value, uids: [...hidden.value.uids, m.uid] }; saveHidden()
}
function showAllHidden() { hidden.value = { msgs: [], uids: [] }; saveHidden() }
// „Neueste“-Knopf, wenn man hochgescrollt hat
const away = ref(false)
function onScroll() { away.value = !nearBottom() }
function toEnd() { box.value?.scrollTo({ top: box.value.scrollHeight, behavior: 'smooth' }) }
watch(text, () => { if (error.value) error.value = '' })
</script>

<template>
  <div class="chat">
    <div ref="box" class="msgs" role="log" aria-live="polite" :aria-label="$t('Herdenchat')" @scroll.passive="onScroll">
      <p v-if="!msgs.length" class="empty">{{ $t('Noch keine Nachrichten. Sag hallo!') }} <button type="button" class="lnk" :disabled="busy" @click="hello">{{ $t('👋 Hallo sagen') }}</button></p>
      <template v-for="r in visibleRows" :key="r.m.id">
        <div v-if="r.day" class="day"><span>{{ r.day }}</span></div>
        <div v-if="r.fresh" class="newline"><span>{{ $t('Neu seit deinem letzten Besuch') }}</span></div>
        <div :class="['m', { mine: r.m.uid === myId, ping: r.ping }]">
          <span v-if="r.m.uid !== myId" class="n btn" role="button" tabindex="0" :title="$t('Antworten (erwähnt den Namen)')" @click="mention(r.m.name)" @keydown.enter.prevent="mention(r.m.name)">{{ r.m.name }}</span>
          <span v-else class="n">{{ r.m.name }}</span><span class="t">{{ time(r.m.createdAt) }}</span>
          <div class="x"><template v-for="(s, i) in parts(r.m)" :key="i"><span v-if="s.at" :class="['at', { me: s.me }]">{{ s.p }}</span><template v-else>{{ s.p }}</template></template></div>
          <div v-if="r.m.uid !== myId" class="mod">
            <button type="button" class="lnk" :title="$t('Nachricht ausblenden (nur für dich)')" @click="hideMsg(r.m)">{{ $t('Ausblenden') }}</button>
            <button type="button" class="lnk" :title="$t('Spieler stummschalten (nur für dich)')" @click="muteUser(r.m)">{{ $t('Stummschalten') }}</button>
          </div>
        </div>
      </template>
    </div>
    <button v-if="away" type="button" class="jump" @click="toEnd">↓ {{ $t('Neueste Nachrichten') }}</button>
    <p v-if="hiddenCount" class="hid">{{ $tr(`${hiddenCount} ausgeblendet`) }} · <button type="button" class="lnk" @click="showAllHidden">{{ $t('Alle wieder zeigen') }}</button></p>
    <form class="in" @submit.prevent="send">
      <input ref="field" v-model="text" :maxlength="CHAT_MAX" :placeholder="$t('Nachricht an die Herde …')" :aria-label="$t('Nachricht an die Herde')" enterkeyhint="send" autocomplete="off" />
      <span v-if="left < 40" :class="['cnt', { low: left < 10 }]">{{ left }}</span>
      <button :disabled="busy || !text.trim()" :aria-label="$t('Senden')" :title="$t('Senden')">➤</button>
    </form>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.chat { display: grid; gap: 6px; }
.msgs { height: 220px; overflow-y: auto; background: rgba(0,0,0,0.25); border-radius: 6px; padding: 6px; display: grid; gap: 6px; align-content: start; overscroll-behavior: contain; }
.empty { opacity: 0.5; margin: 0; }
.m { background: rgba(30,40,80,0.5); border-radius: 6px; padding: 4px 7px; max-width: 90%; }
.m.mine { justify-self: end; background: rgba(80,65,20,0.5); }
.m.ping { box-shadow: inset 2px 0 0 var(--cyan, #7fe3ff); background: rgba(40,70,110,0.55); }
.n { font-weight: 600; color: #9fb4ff; margin-right: 6px; }
.n.btn { cursor: pointer; } .n.btn:hover, .n.btn:focus-visible { text-decoration: underline; }
.mine .n { color: #ffd76a; }
.t { font-size: 10px; opacity: 0.5; }
.x { white-space: pre-wrap; word-break: break-word; }
.at { color: #9fe8ff; font-weight: 600; }
.at.me { color: #ffd76a; background: rgba(255,215,106,0.14); border-radius: 4px; padding: 0 3px; }
.day, .newline { display: flex; align-items: center; gap: 8px; font-size: 10.5px; color: var(--muted, #8a97c0); }
.day::before, .day::after, .newline::before, .newline::after { content: ''; flex: 1; height: 1px; background: rgba(150,180,255,0.18); }
.newline { color: var(--cyan, #7fe3ff); }
.newline::before, .newline::after { background: rgba(127,227,255,0.4); }
.in { display: flex; gap: 4px; align-items: center; }
.in input { flex: 1; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 5px; min-width: 0; }
.cnt { font-size: 11px; color: var(--muted, #8a97c0); font-variant-numeric: tabular-nums; }
.cnt.low { color: #ff8a8a; }
.err { color: #ff8a8a; margin: 0; }
.mod { display: flex; gap: 10px; margin-top: 2px; opacity: 0.55; }
.m:hover .mod, .m:focus-within .mod { opacity: 1; }
.lnk { background: none; border: 0; padding: 2px 0; min-height: 0; font-size: 10.5px; color: var(--muted, #8a97c0); text-decoration: underline; cursor: pointer; }
.jump { justify-self: center; padding: 3px 12px; font-size: 11.5px; border-radius: 999px; }
.hid { margin: 0; font-size: 11px; color: var(--muted, #8a97c0); }
@media (max-height: 520px) { .msgs { height: 150px; } }
</style>
