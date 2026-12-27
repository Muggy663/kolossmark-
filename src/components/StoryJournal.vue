<script setup lang="ts">
// Tagebuch: alle Kapitel mit Erzähltexten, Entscheidungen und freigeschalteten Ehrentiteln.
import { computed, ref } from 'vue'
import { X, BookOpen, Lock, Check, Award } from 'lucide-vue-next'
import { QUEST_BY_ID } from '../shared/quests'
import { CHAPTERS, STORY_TITLES, chapterCounts, chapterState, chosenOption, introWithEchoes, waitMs } from '../shared/story'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmtDur } from '../format'
const props = defineProps<{ claimed: string[]; storyStart?: Record<string, number> | null; choices?: Record<string, string> | null; now: number; title?: string | null }>()
const emit = defineEmits<{ close: [] }>()
const worn = ref<string | null>(props.title ?? null)
const busy = ref('')
const error = ref('')
const rows = computed(() => CHAPTERS.map((ch) => ({ ch, state: chapterState(ch, props.claimed, props.storyStart, props.now), counts: chapterCounts(ch, props.claimed) })))
const open = ref<number | null>(rows.value.find((r) => r.state === 'current' || r.state === 'waiting')?.ch.no ?? null)
const honors = computed(() => STORY_TITLES.map((t) => ({ ...t, got: props.claimed.includes(t.finale) })))
const doneCount = computed(() => rows.value.filter((r) => r.state === 'done').length)
const claimedMissions = (ids: string[]) => ids.filter((id) => props.claimed.includes(id)).map((id) => QUEST_BY_ID.get(id)!).filter(Boolean)
async function wear(id: string, name: string | null) {
  busy.value = id; error.value = ''
  try { await api.setTitle({ id }); worn.value = name; toast('🏅 Ehrentitel', name ? `Du trägst jetzt „${name}“.` : 'Kein Titel mehr sichtbar.', 'success', 3000) }
  catch (e) { error.value = failMsg(e) } finally { busy.value = '' }
}
</script>
<template>
  <div class="sj-back" @click.self="emit('close')">
    <div class="sj">
      <button class="sj-x" :title="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2><BookOpen :size="18" /> {{ $t('Tagebuch') }}</h2>
      <p class="lead">{{ $t(`${doneCount} von ${CHAPTERS.length} Kapiteln abgeschlossen`) }}</p>
      <div v-if="honors.some((h) => h.got)" class="honors">
        <div v-for="h in honors.filter((x) => x.got)" :key="h.id" :class="['honor', { on: worn === h.name }]">
          <Award :size="13" /> <span>{{ $t(h.name) }}</span>
          <button v-if="worn !== h.name" :disabled="!!busy" @click="wear(h.id, h.name)">{{ $t('Tragen') }}</button>
          <button v-else :disabled="!!busy" @click="wear('', null)">{{ $t('ablegen') }}</button>
        </div>
      </div>
      <ul>
        <li v-for="r in rows" :key="r.ch.no" :class="[r.state, { open: open === r.ch.no }]">
          <button class="head" :disabled="r.state === 'locked'" @click="open = open === r.ch.no ? null : r.ch.no">
            <span class="no"><Check v-if="r.state === 'done'" :size="13" /><Lock v-else-if="r.state === 'locked'" :size="12" /><template v-else>{{ r.ch.no }}</template></span>
            <span class="tt">{{ r.state === 'locked' ? $t(`Kapitel ${r.ch.no}`) + ' · ???' : $t(r.ch.title) }}</span>
            <span class="cn">{{ r.counts[0] }}/{{ r.counts[1] }}</span>
          </button>
          <div v-if="open === r.ch.no && r.state !== 'locked'" class="body">
            <p v-if="r.state === 'waiting'" class="wait">{{ $t(`Das Kapitel beginnt in ${fmtDur(waitMs(r.ch.no, storyStart, now))}.`) }}</p>
            <p v-for="(p, i) in introWithEchoes(r.ch, choices)" :key="'i' + i" class="intro">{{ $t(p) }}</p>
            <div v-for="q in claimedMissions(r.ch.ids)" :key="q.id" class="mi"><b>{{ $t(q.title) }}</b><span v-if="q.lore">{{ $t(q.lore) }}</span></div>
            <p v-if="chosenOption(r.ch, choices)" class="choice"><b>{{ $t(chosenOption(r.ch, choices)!.label) }}.</b> {{ $t(chosenOption(r.ch, choices)!.text) }}</p>
            <p v-if="r.state === 'done'" class="epi">{{ $t(r.ch.epilogue) }}</p>
          </div>
        </li>
      </ul>
      <p v-if="error" class="err">{{ error }}</p>
    </div>
  </div>
</template>
<style scoped>
.sj-back { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(2,3,10,0.6); backdrop-filter: blur(4px); }
.sj { position: relative; width: min(560px, calc(100vw - 20px)); max-height: calc(100vh - 40px); overflow-y: auto; padding: 16px 18px; border-radius: 20px;
  background: linear-gradient(160deg, rgba(20,26,60,0.85), rgba(8,11,28,0.92)); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
  border: 1px solid var(--line, rgba(150,180,255,0.25)); box-shadow: 0 18px 50px rgba(0,0,0,0.45); }
h2 { margin: 0 0 2px; display: flex; align-items: center; gap: 8px; font-family: var(--display); color: var(--violet, #c9b6ff); }
.lead { margin: 0 0 10px; font-size: 12.5px; color: var(--muted); }
.sj-x { position: absolute; top: 10px; right: 10px; border: none !important; background: none !important; box-shadow: none !important; }
.honors { display: grid; gap: 5px; margin-bottom: 10px; }
.honor { display: flex; align-items: center; gap: 7px; padding: 6px 9px; border-radius: 12px; font-size: 12.5px; color: var(--gold, #ffd76a); border: 1px solid rgba(255,215,106,0.3); background: rgba(255,215,106,0.06); }
.honor span { flex: 1; } .honor.on { box-shadow: 0 0 16px rgba(255,215,106,0.25); } .honor button { padding: 3px 10px !important; font-size: 11.5px; }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
li { border-radius: 14px; border: 1px solid rgba(150,180,255,0.16); background: rgba(20,26,60,0.4); overflow: hidden; }
li.current, li.waiting { border-color: rgba(201,182,255,0.5); } li.locked { opacity: 0.5; }
.head { display: flex; align-items: center; gap: 9px; width: 100%; padding: 8px 10px; text-align: left; background: none !important; border: none !important; box-shadow: none !important; color: var(--text); font-size: 13px; }
.no { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; font-size: 11px; background: rgba(160,130,255,0.18); color: var(--violet, #c9b6ff); }
li.done .no { background: rgba(110,240,190,0.18); color: var(--mint, #6ef0be); }
.tt { flex: 1; font-family: var(--display); } .cn { font-size: 11px; color: var(--muted); }
.body { padding: 2px 12px 11px; display: grid; gap: 7px; font-size: 12.5px; line-height: 1.55; }
.intro { margin: 0; color: #dcd6f5; font-style: italic; } .epi { margin: 0; color: #e4dcff; border-top: 1px solid rgba(201,182,255,0.2); padding-top: 7px; }
.wait { margin: 0; color: var(--cyan, #7fe3ff); }
.mi { display: grid; gap: 1px; } .mi b { font-size: 12px; } .mi span { color: var(--muted); font-size: 11.5px; }
.choice { margin: 0; padding: 6px 9px; border-radius: 10px; background: rgba(160,130,255,0.1); font-size: 12px; }
.err { color: #ff8a8a; margin: 8px 0 0; font-size: 12px; }
</style>
