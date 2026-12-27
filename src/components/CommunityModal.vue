<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore'
import { api, db, errMsg, DEVICE } from '../firebase'
import {
  FEEDBACK_CATEGORIES, FEEDBACK_STATUS, FEEDBACK_TEXT_MAX, FEEDBACK_TITLE_MAX, ROADMAP, CHANGELOG,
} from '../shared/community'
import { APP_VERSION } from '../version'
import { t, intlLocale } from '../i18n'
import { useEscClose } from '../escClose'

const props = defineProps<{ myId: string; initialTab?: Tab }>()
const emit = defineEmits<{ close: [] }>()
useEscClose(() => emit('close'))

type Tab = 'ideen' | 'roadmap' | 'news' | 'about'
const tab = ref<Tab>(props.initialTab ?? 'ideen')

interface Item {
  id: string; author: string; authorName: string; category: string; title: string; text: string
  status: string; votes: number; voters: string[]; createdAt: number; version: string; reply?: string
}
const sort = ref<'votes' | 'createdAt'>('votes')
const filter = ref('')
const items = ref<Item[]>([])
const loadErr = ref('')
let unsub = () => {}
watch(sort, (s) => {
  unsub()
  unsub = onSnapshot(query(collection(db, 'feedback'), orderBy(s, 'desc'), limit(100)),
    (snap) => { items.value = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Item, 'id'>) })) },
    (e) => { loadErr.value = e.message })
}, { immediate: true })
onBeforeUnmount(() => unsub())

const onlyMine = ref(false)
const shown = computed(() => items.value.filter((i) => (!filter.value || i.category === filter.value) && (!onlyMine.value || i.author === props.myId)))
// Neuigkeiten: die letzten Versionen, ältere auf Wunsch
const newsAll = ref(false)
const newsShown = computed(() => newsAll.value ? CHANGELOG : CHANGELOG.slice(0, 6))
const cat = (k: string) => FEEDBACK_CATEGORIES.find((c) => c.key === k) ?? FEEDBACK_CATEGORIES[4]
const status = (k: string) => FEEDBACK_STATUS[k] ?? FEEDBACK_STATUS.neu

const form = reactive({ category: 'idee', title: '', text: '' })
// Entwurf bleibt auf diesem Gerät erhalten, falls das Fenster versehentlich zugeht
const DRAFT_KEY = 'km-feedback-draft'
try {
  const d = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as { category?: string; title?: string; text?: string }
  if (typeof d.title === 'string') form.title = d.title.slice(0, FEEDBACK_TITLE_MAX)
  if (typeof d.text === 'string') form.text = d.text.slice(0, FEEDBACK_TEXT_MAX)
  if (FEEDBACK_CATEGORIES.some((c) => c.key === d.category)) form.category = d.category as string
} catch { /* kein Entwurf */ }
watch(form, () => {
  try { if (form.title || form.text) localStorage.setItem(DRAFT_KEY, JSON.stringify({ category: form.category, title: form.title, text: form.text })); else localStorage.removeItem(DRAFT_KEY) } catch { /* privat */ }
}, { deep: true })
const showForm = ref(!!(form.title || form.text))
const busy = ref(false)
const error = ref('')
const info = ref('')
async function submit() {
  busy.value = true; error.value = ''; info.value = ''
  try {
    await api.submitFeedback({ ...form, version: APP_VERSION, device: `${DEVICE} · ${navigator.userAgent.slice(0, 80)}` })
    form.title = ''; form.text = ''; showForm.value = false
    info.value = t('Danke! Dein Beitrag ist auf der Tafel.')
    sort.value = 'createdAt'
  } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
async function vote(i: Item) {
  try { await api.voteFeedback({ id: i.id }) } catch (e) { error.value = errMsg(e) }
}
const date = (t: number) => new Date(t).toLocaleDateString(intlLocale(), { day: '2-digit', month: '2-digit' })
const roadmapLabel = { fertig: '✅ Fertig', arbeit: '🔨 In Arbeit', geplant: '🗓 Geplant', idee: '💭 Idee' }
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal" role="dialog" aria-modal="true" aria-label="Kolossmark Community">
      <button class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')">×</button>
      <h2>Kolossmark Community <span class="ver">{{ $t(`v${APP_VERSION} · Alpha`) }}</span></h2>
      <nav class="tabs" role="tablist">
        <button role="tab" :aria-selected="tab === 'ideen'" :class="{ on: tab === 'ideen' }" @click="tab = 'ideen'">{{ $t('💡 Ideen & Feedback') }}</button>
        <button role="tab" :aria-selected="tab === 'roadmap'" :class="{ on: tab === 'roadmap' }" @click="tab = 'roadmap'">{{ $t('🗺 Roadmap') }}</button>
        <button role="tab" :aria-selected="tab === 'news'" :class="{ on: tab === 'news' }" @click="tab = 'news'">{{ $t('📜 Neuigkeiten') }}</button>
        <button role="tab" :aria-selected="tab === 'about'" :class="{ on: tab === 'about' }" @click="tab = 'about'">{{ $t('ℹ Alpha') }}</button>
      </nav>

      <section v-if="tab === 'ideen'">
        <p class="lead">{{ $t('Kolossmark entsteht gemeinsam mit euch. Reicht Ideen ein, meldet Fehler und stimmt ab – die beliebtesten Vorschläge wandern auf die Roadmap.') }}</p>
        <div class="bar">
          <button class="primary" @click="showForm = !showForm">{{ showForm ? $t('Abbrechen') : $t('＋ Neuer Beitrag') }}</button>
          <select v-model="sort" :aria-label="$t('Sortierung')"><option value="votes">{{ $t('Beliebteste') }}</option><option value="createdAt">{{ $t('Neueste') }}</option></select>
          <select v-model="filter" :aria-label="$t('Kategorie')">
            <option value="">{{ $t('Alle Kategorien') }}</option>
            <option v-for="c in FEEDBACK_CATEGORIES" :key="c.key" :value="c.key">{{ $t(c.label) }}</option>
          </select>
          <label class="mine"><input v-model="onlyMine" type="checkbox" /> {{ $t('Nur meine') }}</label>
        </div>
        <form v-if="showForm" class="form" @submit.prevent="submit">
          <div class="cats">
            <label v-for="c in FEEDBACK_CATEGORIES" :key="c.key" :class="{ on: form.category === c.key }" :style="{ '--c': c.color }">
              <input v-model="form.category" type="radio" :value="c.key" /> {{ $t(c.label) }}
            </label>
          </div>
          <input v-model="form.title" :maxlength="FEEDBACK_TITLE_MAX" :placeholder="$t('Kurzer Titel')" required />
          <textarea v-model="form.text" :maxlength="FEEDBACK_TEXT_MAX" rows="5" required
            :placeholder="$t('Beschreibe deine Idee oder den Fehler. Bei Fehlern: Was hast du gemacht, was ist passiert?')" />
          <small class="cnt">{{ form.text.length }} / {{ FEEDBACK_TEXT_MAX }}</small>
          <small class="cnt">{{ $t('Version und Gerätetyp werden automatisch mitgeschickt. Dein Entwurf bleibt auf diesem Gerät gespeichert.') }}</small>
          <button class="primary" :disabled="busy">{{ $t('Absenden') }}</button>
        </form>
        <p v-if="error" class="err">{{ error }}</p>
        <p v-if="info" class="ok">{{ info }}</p>
        <p v-if="loadErr" class="err">{{ loadErr }}</p>
        <p v-if="!shown.length" class="empty">{{ onlyMine || filter ? $t('Keine Beiträge in dieser Auswahl.') : $t('Noch keine Beiträge – sei der Erste!') }}</p>
        <ul class="list">
          <li v-for="i in shown" :key="i.id">
            <button :class="['vote', { on: i.voters?.includes(myId) }]" :title="i.voters?.includes(myId) ? $t('Stimme zurückziehen') : $t('Dafür stimmen')" :aria-pressed="!!i.voters?.includes(myId)" :aria-label="$t('Dafür stimmen')" @click="vote(i)">
              ▲<strong>{{ i.votes }}</strong>
            </button>
            <div class="body">
              <div class="meta">
                <span class="cat" :style="{ color: cat(i.category).color }">{{ $t(cat(i.category).label) }}</span>
                <span class="st" :style="{ color: status(i.status).color, borderColor: status(i.status).color }">{{ $t(status(i.status).label) }}</span>
                <span class="by">{{ i.authorName }} · {{ date(i.createdAt) }}</span>
              </div>
              <strong class="title">{{ i.title }}</strong>
              <p class="text">{{ i.text }}</p>
              <p v-if="i.reply" class="reply">{{ $t('🛠 Entwickler:') }} {{ i.reply }}</p>
            </div>
          </li>
        </ul>
      </section>

      <section v-else-if="tab === 'roadmap'">
        <ul class="road">
          <li v-for="r in ROADMAP" :key="r.title" :class="r.status">
            <span class="rs">{{ $t(roadmapLabel[r.status]) }}</span>
            <strong>{{ $t(r.title) }}</strong>
            <p>{{ $t(r.desc) }}</p>
          </li>
        </ul>
      </section>

      <section v-else-if="tab === 'news'">
        <div v-for="c in newsShown" :key="c.version" class="cl">
          <h3>v{{ c.version }} <span>{{ c.date }}</span></h3>
          <ul><li v-for="it in c.items" :key="it">{{ it }}</li></ul>
        </div>
        <button v-if="!newsAll && CHANGELOG.length > 6" class="primary" @click="newsAll = true">{{ $t('Ältere Versionen anzeigen') }}</button>
      </section>

      <section v-else class="about">
        <h3>{{ $t('🧪 Das ist eine Alpha-Version') }}</h3>
        <ul>
          <li>{{ $t('Kolossmark befindet sich in früher Entwicklung. Es gibt Fehler, und Werte ändern sich oft.') }}</li>
          <li v-html="$tr('<strong>Spielstände können zurückgesetzt werden</strong>, wenn sich grundlegende Regeln ändern.')" />
          <li>{{ $t('Neue Versionen erscheinen häufig – oft mehrmals pro Woche.') }}</li>
          <li>{{ $t('Dein Feedback entscheidet mit, wohin sich das Spiel entwickelt.') }}</li>
        </ul>
        <h3>{{ $t('Fair Play') }}</h3>
        <ul>
          <li>{{ $t('Ein Konto pro Person. Pro Konto ist immer nur ein Gerät aktiv.') }}</li>
          <li>{{ $t('Kein Ausnutzen von Fehlern – bitte meldet sie stattdessen auf der Tafel.') }}</li>
          <li>{{ $t('Freundlicher Umgangston im Herdenchat.') }}</li>
        </ul>
        <p class="ver2">{{ $t(`Version ${APP_VERSION}`) }}</p>
      </section>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.7); z-index: 25; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(760px, 100%); max-height: 100%; overflow-y: auto; background: #0a0f24; border: 1px solid rgba(120,160,255,0.35);
  border-radius: 12px; padding: 18px; color: #dfe7ff; font: 13px var(--font); box-shadow: 0 0 60px rgba(120,80,255,0.2); box-sizing: border-box; }
.mine { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); }
.cnt { justify-self: end; color: var(--muted); font-variant-numeric: tabular-nums; }
.x { position: absolute; top: 10px; right: 12px; background: none; border: none; color: #dfe7ff; font-size: 22px; cursor: pointer; }
h2 { margin: 0 0 12px; color: #ffd76a; letter-spacing: 1px; }
.ver { font-size: 12px; color: #ff8ae0; letter-spacing: 0; font-weight: 400; margin-left: 6px; }
.tabs { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 12px; }
button, select { background: linear-gradient(180deg, rgba(40,52,110,0.85), rgba(22,30,70,0.85)); color: var(--text); border: 1px solid rgba(110,135,220,0.45); border-radius: 6px; padding: 6px 10px; cursor: pointer; font: inherit; }
.tabs button.on { border-color: #ffd76a; color: #ffd76a; }
.primary { border-color: #ffd76a; color: #ffd76a; background: #3a2e08; }
.lead { opacity: 0.8; margin-top: 0; }
.bar { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 10px; }
.form { display: grid; gap: 8px; background: rgba(30,40,80,0.4); padding: 10px; border-radius: 8px; margin-bottom: 10px; }
.form input, .form textarea { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 8px; font: inherit; }
.cats { display: flex; flex-wrap: wrap; gap: 6px; }
.cats label { border: 1px solid #3a4a8a; border-radius: 14px; padding: 4px 10px; cursor: pointer; }
.cats label.on { border-color: var(--c); color: var(--c); box-shadow: 0 0 10px color-mix(in srgb, var(--c) 40%, transparent); }
.cats input { display: none; }
.list { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.list li { display: flex; gap: 10px; background: rgba(30,40,80,0.4); border-radius: 8px; padding: 10px; }
.vote { display: grid; justify-items: center; min-width: 46px; align-content: center; padding: 4px; }
.vote strong { font-size: 16px; }
.vote.on { border-color: #7dffb0; color: #7dffb0; background: rgba(125,255,176,0.12); }
.body { flex: 1; min-width: 0; }
.meta { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; font-size: 11px; }
.st { border: 1px solid; border-radius: 10px; padding: 0 6px; }
.by { opacity: 0.6; }
.title { display: block; margin: 4px 0 2px; font-size: 14px; }
.text { margin: 0; opacity: 0.85; white-space: pre-wrap; word-break: break-word; }
.empty { opacity: 0.6; }
.reply { margin: 6px 0 0; padding: 6px 8px; border-left: 3px solid #ffb36a; background: rgba(255,179,106,0.08); color: #ffd0a8; white-space: pre-wrap; }
.road { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.road li { background: rgba(30,40,80,0.4); border-left: 3px solid #3a4a8a; border-radius: 6px; padding: 8px 10px; }
.road li.fertig { border-color: #7dffb0; } .road li.arbeit { border-color: #ffd76a; } .road li.geplant { border-color: #7fe3ff; } .road li.idee { border-color: #ff8ae0; }
.road p { margin: 3px 0 0; opacity: 0.8; }
.rs { float: right; font-size: 11px; opacity: 0.8; }
.cl h3 { margin: 10px 0 4px; color: #7fe3ff; } .cl h3 span { font-size: 11px; opacity: 0.6; font-weight: 400; }
.cl ul, .about ul { margin: 0; padding-left: 18px; display: grid; gap: 3px; }
.about h3 { color: #ff8ae0; margin: 6px 0; }
.ver2 { opacity: 0.5; margin-top: 14px; }
.err { color: #ff8a8a; } .ok { color: #7dffb0; }
</style>
