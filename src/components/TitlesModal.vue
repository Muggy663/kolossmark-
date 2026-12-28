<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { doc, getDoc } from 'firebase/firestore'
import { TITLES, titleEarned } from '../shared/titles'
import type { QuestContext } from '../shared/quests'
import { api, auth, db, failMsg } from '../firebase'
import { STORY_TITLES } from '../shared/storyChapters'
import { toast } from '../toast'
import { Award, X } from 'lucide-vue-next'
import { useEscClose } from '../escClose'

const props = defineProps<{ ctx: QuestContext; current?: string | null }>()
const emit = defineEmits<{ close: [] }>()
useEscClose(() => emit('close'))
const busy = ref('')
const error = ref('')
const worn = ref<string | null>(props.current ?? null)
async function wear(id: string, name: string | null) {
  busy.value = id; error.value = ''
  try {
    await api.setTitle({ id })
    worn.value = name
    toast('🏅 Ehrentitel', name ? `Du trägst jetzt „${name}“.` : 'Kein Titel mehr sichtbar.', 'success', 3000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = '' }
}
const claimed = ref<string[] | null>(null)
onMounted(async () => {
  try {
    const uid = auth.currentUser?.uid
    if (!uid) return
    const snap = await getDoc(doc(db, 'players', uid))
    claimed.value = ((snap.data() as { quests?: string[] } | undefined)?.quests ?? [])
  } catch { claimed.value = null }
})
const storyRows = computed(() => STORY_TITLES.map((t) => ({ id: t.id, name: t.name, chapter: t.chapter, earned: !!claimed.value?.includes(t.finale) })))
const earnedCount = computed(() => TITLES.filter((t) => titleEarned(t, props.ctx)).length + storyRows.value.filter((r) => r.earned).length)
const onlyEarned = ref(false)
const shownTitles = computed(() => TITLES.filter((x) => !onlyEarned.value || titleEarned(x, props.ctx)))
const shownStory = computed(() => storyRows.value.filter((r) => !onlyEarned.value || r.earned))
const preview = ref('')
// Der Titel, der als Nächstes zu holen ist: größter Fortschritt unter den noch nicht verdienten
const nextTitle = computed(() => TITLES.filter((x) => !titleEarned(x, props.ctx)).map((x) => { const p = x.progress(props.ctx); return { x, p, r: p[1] ? p[0] / p[1] : 0 } }).sort((a, b) => b.r - a.r)[0] ?? null)
const pct = (p: [number, number]) => Math.min(100, (p[0] / p[1]) * 100)
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal" role="dialog" aria-modal="true" :aria-label="$t('Ehrentitel')">
      <button class="close" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2><Award :size="18" /> {{ $t('Ehrentitel') }}</h2>
      <p class="lead">{{ $t('Rein kosmetisch: Ein verdienter Titel steht für alle sichtbar neben deinem Namen auf der Karte.') }}
        <template v-if="worn"> <span v-html="$tr(`Du trägst <b>„${worn}“</b>.`)" /> <a href="#" @click.prevent="wear('', null)">{{ $t('ablegen') }}</a></template></p>
      <p class="count">{{ $t(`${earnedCount} von ${TITLES.length + storyRows.length} Titeln verdient`) }}</p>
      <p v-if="nextTitle" class="nextt">{{ $t(`Als Nächstes: „${$t(nextTitle.x.name)}“ · ${nextTitle.p[0]} / ${nextTitle.p[1]} (${Math.round(nextTitle.r * 100)} %)`) }}</p>
      <p v-else class="nextt">{{ $t('Alle Titel verdient.') }}</p>
      <label class="only"><input v-model="onlyEarned" type="checkbox" /> {{ $t('Nur verdiente') }}</label>
      <p v-if="preview" class="prev" role="status">{{ $t(`So steht er auf der Karte: „${$t(preview)}“`) }}</p>
      <h3 v-if="shownStory.length">{{ $t('Titel der Geschichte') }}</h3>
      <ul v-if="shownStory.length" class="story">
        <li v-for="r in shownStory" :key="r.id" :class="{ earned: r.earned, on: worn === r.name }" @mouseenter="preview = r.name" @focusin="preview = r.name">
          <div class="row"><strong>{{ r.name }}</strong><span>{{ $t(`Kapitel ${r.chapter}`) }}</span></div>
          <small>{{ $t(`Mit dem Finale von Kapitel ${r.chapter} abgeholt`) }}</small>
          <button v-if="r.earned && worn !== r.name" :disabled="!!busy" @click="wear(r.id, r.name)">{{ $t('Tragen') }}</button>
          <span v-else-if="worn === r.name" class="worn">{{ $t('✓ getragen') }}</span>
        </li>
      </ul>
      <h3 v-if="shownStory.length">{{ $t('Taten') }}</h3>
      <ul>
        <li v-for="t in shownTitles" :key="t.id" :class="{ earned: titleEarned(t, props.ctx), on: worn === t.name }" @mouseenter="preview = t.name" @focusin="preview = t.name">
          <div class="row"><strong>{{ $t(t.name) }}</strong><span>{{ t.progress(props.ctx)[0] }} / {{ t.progress(props.ctx)[1] }}</span></div>
          <small>{{ $t(t.desc) }}</small>
          <div class="bar"><i :style="{ width: pct(t.progress(props.ctx)) + '%' }" /></div>
          <button v-if="titleEarned(t, props.ctx) && worn !== t.name" :disabled="!!busy" @click="wear(t.id, t.name)">{{ $t('Tragen') }}</button>
          <span v-else-if="worn === t.name" class="worn">{{ $t('✓ getragen') }}</span>
        </li>
      </ul>
      <p v-if="error" class="err">{{ error }}</p>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; background: rgba(2,3,10,0.6); backdrop-filter: blur(4px); }
.modal { position: relative; width: min(560px, calc(100vw - 20px)); max-height: calc(100vh - 40px); overflow-y: auto; padding: 16px 18px; border-radius: 20px;
  background: linear-gradient(160deg, rgba(20,26,60,0.85), rgba(8,11,28,0.92)); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
  border: 1px solid var(--line, rgba(150,180,255,0.25)); box-shadow: 0 18px 50px rgba(0,0,0,0.45); }
h2 { margin: 0 0 4px; display: flex; align-items: center; gap: 8px; font-family: var(--display); color: var(--gold); }
.lead { margin: 0 0 10px; font-size: 12.5px; color: var(--muted); } .lead a { color: #9fb4ff; }
.close { position: sticky; top: 0; float: right; z-index: 5; display: grid; place-items: center; width: 40px; height: 40px; min-width: 40px; margin: -6px -8px 0 6px; padding: 0 !important; border: none !important; background: none !important; box-shadow: none !important; }
.nextt { margin: 0 0 6px; font-size: 12px; color: var(--cyan); }
ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 8px; }
li { display: grid; gap: 3px; padding: 9px 10px; border-radius: 14px; border: 1px solid rgba(150,180,255,0.18); background: rgba(20,26,60,0.45); opacity: 0.75; }
li.earned { opacity: 1; border-color: rgba(255,215,106,0.45); }
li.on { box-shadow: 0 0 18px rgba(255,215,106,0.3); }
.row { display: flex; justify-content: space-between; gap: 6px; font-size: 13px; } .row span { color: var(--muted); font-size: 11px; }
small { color: var(--muted); font-size: 11px; }
.bar { height: 5px; border-radius: 3px; background: rgba(255,255,255,0.08); overflow: hidden; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--gold), #ffb36a); transition: width .3s cubic-bezier(.2,.8,.3,1); }
li button { min-height: 40px; padding: 5px !important; font-size: 12px; }
.only { min-height: 40px; }
.worn { color: var(--gold); font-size: 12px; }
.only { display: inline-flex; gap: 5px; align-items: center; font-size: 12px; color: var(--muted); margin: 0 0 6px; }
.prev { margin: 0 0 6px; font-size: 12px; color: var(--gold); }
.count { margin: 0 0 8px; font-size: 12px; color: var(--mint); }
h3 { margin: 10px 0 6px; font-size: 12px; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); }
ul.story { margin-bottom: 4px; }
.err { color: #ff8a8a; margin: 8px 0 0; font-size: 12px; }
</style>
