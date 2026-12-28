<script setup lang="ts">
import { intlLocale, t } from '../i18n'
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  addDoc, collection, limit, onSnapshot, orderBy, query, serverTimestamp, type Timestamp,
} from 'firebase/firestore'
import { api, db, failMsg } from '../firebase'
import { CHAT_MAX } from '../shared/herds'
import { relTime, mentionParts, cleanText } from '../shared/r3herd'
import { CHAT_REACTIONS, REACTION_EMOJI, countMentions, type ChatPin, type ReactMap, type ChatReaction } from '../shared/p6herd'
import { Pin, PinOff } from 'lucide-vue-next'

const props = defineProps<{ herdId: string; myId: string; myName: string; pins?: ChatPin[]; canPin?: boolean }>()
const emit = defineEmits<{ mentions: [n: number] }>()

interface Msg { id: string; uid: string; name: string; text: string; createdAt: Timestamp | null; react?: ReactMap }
const msgs = ref<Msg[]>([])
const text = ref('')
const error = ref('')
const busy = ref(false)
const box = ref<HTMLElement | null>(null)
const field = ref<HTMLInputElement | null>(null)
let unsub = () => {}

// Ungelesen-Marke: Zeitpunkt, bis zu dem dieses Gerät den Chat zuletzt gesehen hat
const seenKey = (id: string) => 'km-herdchat-seen-' + id
// Entwurf je Herde auf diesem Gerät behalten, falls das Fenster zugeht
const draftKey = (id: string) => 'km-herdchat-draft-' + id
// Neue Nachrichten, während man weiter oben liest
const below = ref(0)
const seenAtOpen = ref(0)
const ms = (m: Msg) => m.createdAt?.toMillis() ?? Date.now()
const nearBottom = () => !box.value || box.value.scrollHeight - box.value.scrollTop - box.value.clientHeight < 80

watch(() => props.herdId, (id) => {
  unsub()
  msgs.value = []
  below.value = 0
  try { text.value = (localStorage.getItem(draftKey(id)) ?? '').slice(0, CHAT_MAX) } catch { text.value = '' }
  try { seenAtOpen.value = Number(localStorage.getItem(seenKey(id)) ?? 0) } catch { seenAtOpen.value = 0 }
  unsub = onSnapshot(query(collection(db, 'herds', id, 'messages'), orderBy('createdAt', 'desc'), limit(50)), async (s) => {
    const stick = nearBottom() || !msgs.value.length
    const known = new Set(msgs.value.map((m) => m.id))
    const hadAny = known.size > 0
    msgs.value = s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Msg, 'id'>) })).reverse()
    const last = msgs.value[msgs.value.length - 1]
    const mineLast = !!last && last.uid === props.myId
    if (hadAny && !stick && !mineLast) below.value += msgs.value.filter((m) => !known.has(m.id) && m.uid !== props.myId).length
    await nextTick()
    if (stick || mineLast) { box.value?.scrollTo({ top: box.value.scrollHeight }); below.value = 0 }
    if (last?.createdAt) { try { localStorage.setItem(seenKey(id), String(ms(last))) } catch { /* privat */ } }
  }, (e) => { error.value = e.message })
}, { immediate: true })
onBeforeUnmount(() => unsub())

// Schutz vor Doppelklick und Spam: mindestens 1,2 s Abstand, dieselbe Nachricht nicht zweimal innerhalb von 10 s
let lastSendAt = 0, lastSendText = ''
async function send() {
  const msg = cleanText(text.value, CHAT_MAX)
  if (!msg || busy.value) return
  const nowT = Date.now()
  if (nowT - lastSendAt < 1200 || (msg === lastSendText && nowT - lastSendAt < 10_000)) { error.value = t('Langsam, nicht so schnell.'); return }
  busy.value = true; error.value = ''
  try {
    await addDoc(collection(db, 'herds', props.herdId, 'messages'), {
      uid: props.myId, name: props.myName, text: msg, createdAt: serverTimestamp(),
    })
    lastSendAt = nowT; lastSendText = msg
    text.value = ''
    try { localStorage.removeItem(draftKey(props.herdId)) } catch { /* privat */ }
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}

// Zeit: in der ersten Stunde relativ („vor 5 min“), danach die Uhrzeit. Der Tooltip zeigt Datum und Uhrzeit.
const nowMs = ref(Date.now())
const tick = setInterval(() => { nowMs.value = Date.now() }, 30_000)
onBeforeUnmount(() => clearInterval(tick))
const absTime = (ts: Timestamp) => ts.toDate().toLocaleTimeString(intlLocale(), { hour: '2-digit', minute: '2-digit' })
function time(ts: Timestamp | null) {
  if (!ts) return '…'
  const r = relTime(ts.toMillis(), nowMs.value)
  return r.unit === 'now' ? t('gerade eben') : r.unit === 'min' ? t(`vor ${r.n} min`) : absTime(ts)
}
const fullTime = (ts: Timestamp | null) => ts ? ts.toDate().toLocaleString(intlLocale(), { dateStyle: 'medium', timeStyle: 'short' }) : ''
const dayKey = (d: Date) => d.getFullYear() * 400 + d.getMonth() * 32 + d.getDate()
function dayLabel(d: Date) {
  const now = new Date(), yest = new Date(now.getTime() - 86_400_000)
  if (dayKey(d) === dayKey(now)) return t('Heute')
  if (dayKey(d) === dayKey(yest)) return t('Gestern')
  return d.toLocaleDateString(intlLocale(), { weekday: 'short', day: '2-digit', month: '2-digit' })
}
/** Nachrichtentext in Teile zerlegen: @Name wird hervorgehoben, eine Erwähnung von dir besonders. */
const parts = (m: Msg) => mentionParts(m.text, props.myName)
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
// p6: Reaktionen (fünf feste), Anheften (Anführung, höchstens drei) und Zähler für Erwähnungen
const reactBusy = ref('')
const reactCount = (m: Msg, k: ChatReaction) => m.react?.[k]?.length ?? 0
const reactMine = (m: Msg, k: ChatReaction) => !!m.react?.[k]?.includes(props.myId)
async function react(m: Msg, k: ChatReaction) {
  if (reactBusy.value) return
  reactBusy.value = m.id + k; error.value = ''
  try { await api.reactChat({ msgId: m.id, emoji: k }) } catch (e) { error.value = failMsg(e) } finally { reactBusy.value = '' }
}
const isPinned = (m: Msg) => !!props.pins?.some((p) => p.id === m.id)
async function togglePin(m: Msg) {
  if (reactBusy.value) return
  reactBusy.value = 'pin' + m.id; error.value = ''
  try { await api.pinChat({ msgId: m.id, pin: !isPinned(m) }) } catch (e) { error.value = failMsg(e) } finally { reactBusy.value = '' }
}
async function unpin(p: ChatPin) {
  if (reactBusy.value) return
  reactBusy.value = 'pin' + p.id; error.value = ''
  try { await api.pinChat({ msgId: p.id, pin: false }) } catch (e) { error.value = failMsg(e) } finally { reactBusy.value = '' }
}
const mentionCount = computed(() => countMentions(msgs.value.map((m) => ({ uid: m.uid, text: m.text, at: ms(m) })), props.myName, props.myId, seenAtOpen.value))
watch(mentionCount, (n) => emit('mentions', n), { immediate: true })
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
function onScroll() { away.value = !nearBottom(); if (!away.value) below.value = 0 }
function toEnd() { below.value = 0; box.value?.scrollTo({ top: box.value.scrollHeight, behavior: 'smooth' }) }
watch(text, (v) => {
  if (error.value) error.value = ''
  try { if (v.trim()) localStorage.setItem(draftKey(props.herdId), v.slice(0, CHAT_MAX)); else localStorage.removeItem(draftKey(props.herdId)) } catch { /* privat */ }
})
</script>

<template>
  <div class="chat">
    <ul v-if="pins?.length" class="pins" :aria-label="$t('Angeheftete Nachrichten')">
      <li v-for="p in pins" :key="p.id"><Pin :size="12" class="pi" /><span class="pt"><b>{{ p.name }}:</b> {{ p.text }}</span>
        <button v-if="canPin" type="button" class="lnk" :title="$t('Lösen')" :aria-label="$t('Lösen')" :disabled="!!reactBusy" @click="unpin(p)"><PinOff :size="12" /></button></li>
    </ul>
    <div ref="box" class="msgs" role="log" aria-live="polite" :aria-label="$t('Herdenchat')" @scroll.passive="onScroll">
      <p v-if="!msgs.length" class="empty">{{ $t('Noch keine Nachrichten. Sag hallo!') }} <button type="button" class="lnk" :disabled="busy" @click="hello">{{ $t('👋 Hallo sagen') }}</button></p>
      <template v-for="r in visibleRows" :key="r.m.id">
        <div v-if="r.day" class="day"><span>{{ r.day }}</span></div>
        <div v-if="r.fresh" class="newline"><span>{{ $t('Neu seit deinem letzten Besuch') }}</span></div>
        <div :class="['m', { mine: r.m.uid === myId, ping: r.ping }]">
          <span v-if="r.m.uid !== myId" class="n btn" role="button" tabindex="0" :title="$t('Antworten (erwähnt den Namen)')" @click="mention(r.m.name)" @keydown.enter.prevent="mention(r.m.name)">{{ r.m.name }}</span>
          <span v-else class="n">{{ r.m.name }}</span><span class="t" :title="fullTime(r.m.createdAt)">{{ time(r.m.createdAt) }}</span>
          <div class="x"><template v-for="(s, i) in parts(r.m)" :key="i"><span v-if="s.at" :class="['at', { me: s.me }]">{{ s.p }}</span><template v-else>{{ s.p }}</template></template></div>
          <div class="rx" role="group" :aria-label="$t('Reaktionen')">
            <button v-for="k in CHAT_REACTIONS" :key="k" type="button" :class="['re', { on: reactMine(r.m, k), has: reactCount(r.m, k) > 0 }]" :aria-pressed="reactMine(r.m, k)" :aria-label="k" :disabled="!!reactBusy" @click="react(r.m, k)">{{ REACTION_EMOJI[k] }}<b v-if="reactCount(r.m, k)">{{ reactCount(r.m, k) }}</b></button>
            <button v-if="canPin" type="button" :class="['re', 'pn', { on: isPinned(r.m) }]" :title="isPinned(r.m) ? $t('Lösen') : $t('Anheften')" :aria-label="isPinned(r.m) ? $t('Lösen') : $t('Anheften')" :aria-pressed="isPinned(r.m)" :disabled="!!reactBusy" @click="togglePin(r.m)"><Pin :size="12" /></button>
          </div>
          <div v-if="r.m.uid !== myId" class="mod">
            <button type="button" class="lnk" :title="$t('Nachricht ausblenden (nur für dich)')" @click="hideMsg(r.m)">{{ $t('Ausblenden') }}</button>
            <button type="button" class="lnk" :title="$t('Spieler stummschalten (nur für dich)')" @click="muteUser(r.m)">{{ $t('Stummschalten') }}</button>
          </div>
        </div>
      </template>
    </div>
    <button v-if="away" type="button" class="jump" @click="toEnd">↓ {{ below ? $t(`${below} neue Nachrichten`) : $t('Neueste Nachrichten') }}</button>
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
.m { background: rgba(30,40,80,0.5); border-radius: 6px; padding: 4px 7px; max-width: 90%; min-width: 0; overflow-wrap: anywhere; }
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
.pins { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.pins li { display: flex; align-items: flex-start; gap: 6px; padding: 5px 8px; border-radius: 10px; background: rgba(255,215,106,0.08); border: 1px solid rgba(255,215,106,0.25); font-size: 12px; }
.pins .pi { color: var(--gold, #ffd76a); flex: none; margin-top: 2px; }
.pins .pt { min-width: 0; overflow-wrap: anywhere; flex: 1; }
.rx { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 3px; }
.re { display: inline-flex; align-items: center; gap: 3px; min-height: 0; padding: 1px 6px; border-radius: 999px; font-size: 12px; line-height: 1.5; opacity: 0.4; background: rgba(255,255,255,0.04); }
.re.has, .m:hover .re, .m:focus-within .re { opacity: 1; }
.re b { font: 600 10.5px var(--font); color: var(--muted, #8a97c0); }
.re.on { border-color: var(--cyan, #7fe3ff); box-shadow: 0 0 8px rgba(127,227,255,0.25); opacity: 1; }
.re.pn.on { border-color: var(--gold, #ffd76a); color: var(--gold, #ffd76a); }
@media (hover: none) { .re { opacity: 0.75; } }
@media (max-height: 520px) { .msgs { height: 150px; } }
</style>
