<script setup lang="ts">
// Kapitelkarte: ruhiger Vollbild-Moment beim Beginn eines Kapitels (intro) oder an seinem Ende (epilogue).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { BookOpen, Play } from 'lucide-vue-next'
import PortraitImg from './PortraitImg.vue'
import { introWithEchoes, chosenOption, LOGBOOK, type ChapterDef } from '../shared/story'
import { QUEST_BY_ID } from '../shared/quests'
import { t } from '../i18n'
import { speakLine, stopVoice } from '../voice'
import { voiceOn } from '../prefs'
const props = defineProps<{ chapter: ChapterDef; mode: 'intro' | 'epilogue'; choices?: Record<string, string> | null }>()
const emit = defineEmits<{ close: [] }>()
const paras = computed(() => props.mode === 'intro' ? introWithEchoes(props.chapter, props.choices) : [props.chapter.epilogue, ...(props.chapter.epilogueExtra ? [props.chapter.epilogueExtra] : [])])
const log = computed(() => props.mode === 'intro' ? LOGBOOK[props.chapter.no] ?? null : null)
const chosen = computed(() => props.mode === 'epilogue' ? chosenOption(props.chapter, props.choices) : null)
// Kapitelanfang: die Ziele des Kapitels auf einen Blick (ab Kapitel 2; Kapitel 1 ist die Einweisung)
const goals = computed(() => props.mode === 'intro' && props.chapter.no > 1 ? props.chapter.ids.map((id) => QUEST_BY_ID.get(id)?.title).filter((x): x is string => !!x) : [])
const goBtn = ref<HTMLButtonElement | null>(null)
const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter') emit('close') }
// Sprachausgabe (p4): Kapiteltext einmal beim Öffnen, wenn die Sprachausgabe an ist; sonst per Knopf.
const readCard = (force = false) => speakLine('Erzähler', paras.value.map((p) => t(p)).join(' '), { translated: true, force })
const readLog = () => { if (log.value) speakLine('Iria Calvane', t(log.value.text), { translated: true, force: true }) }
onMounted(() => { window.addEventListener('keydown', onKey); goBtn.value?.focus({ preventScroll: true }); if (voiceOn.value) readCard() })
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); stopVoice() })
</script>
<template>
  <Teleport to="body">
    <div class="sc-back" @click.self="emit('close')">
      <div class="sc-card" role="dialog" aria-modal="true" :aria-label="$t(chapter.title)">
        <div class="sc-no"><BookOpen :size="14" /> {{ $t(`Kapitel ${chapter.no}`) }}<template v-if="mode === 'epilogue'"> · {{ $t('Ende') }}</template></div>
        <h2>{{ $t(chapter.title) }}</h2>
        <button class="sc-read" :title="$t('Vorlesen')" :aria-label="$t('Vorlesen')" @click="readCard(true)"><Play :size="12" /> {{ $t('Vorlesen') }}</button>
        <p v-for="(p, i) in paras" :key="i" class="sc-p" :style="{ animationDelay: 0.25 + i * 0.35 + 's' }">{{ $t(p) }}</p>
        <p v-if="log" class="sc-log"><PortraitImg class="sav" src="/img/cast/iria.webp" name="Iria Calvane" :size="40" round /><b>{{ $t('Logbuch Iria Calvane') }} · {{ $t(`Tag ${log.day}`) }} <button class="sc-read" :title="$t('Vorlesen')" :aria-label="$t('Vorlesen')" @click="readLog"><Play :size="11" /></button></b>{{ $t(log.text) }}</p>
        <div v-if="goals.length" class="sc-goals"><b>{{ $t('Ziele dieses Kapitels') }}</b><span v-for="g in goals" :key="g">{{ $t(g) }}</span></div>
        <p v-if="chosen" class="sc-choice"><b>{{ $t(chosen.label) }}.</b> {{ $t(chosen.text) }}</p>
        <p v-if="mode === 'epilogue' && chapter.honor" class="sc-honor">{{ $t(`Ehrentitel freigeschaltet: ${chapter.honor}. Du findest ihn im Tagebuch.`) }}</p>
        <button ref="goBtn" class="sc-go" @click="emit('close')">{{ mode === 'intro' ? $t('Die Geschichte beginnt') : $t('Weiter') }}</button>
      </div>
    </div>
  </Teleport>
</template>
<style scoped>
.sc-back { position: fixed; inset: 0; z-index: 400; display: grid; place-items: center; padding: 10px; background: radial-gradient(ellipse at 50% 40%, rgba(40,28,90,0.55), rgba(2,3,10,0.88)); backdrop-filter: blur(6px); animation: scIn .5s cubic-bezier(.2,.8,.3,1); }
.sc-card { width: min(520px, 100%); max-height: calc(100vh - 20px); max-height: calc(100dvh - 20px - env(safe-area-inset-top) - env(safe-area-inset-bottom)); overflow-y: auto; overscroll-behavior: contain; padding: 22px 24px; border-radius: 20px; text-align: center;
  background: linear-gradient(160deg, rgba(20,26,60,0.82), rgba(8,11,28,0.92)); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
  border: 1px solid rgba(201,182,255,0.35); box-shadow: 0 18px 50px rgba(0,0,0,0.45), 0 0 40px rgba(160,130,255,0.18); }
.sc-no { display: inline-flex; align-items: center; gap: 6px; font-size: 11px; letter-spacing: .14em; text-transform: uppercase; color: var(--violet, #c9b6ff); }
h2 { margin: 6px 0 12px; font-family: var(--display); font-size: 26px; font-weight: 600; color: var(--text, #eef); }
.sc-p { margin: 0 0 10px; font-size: 14px; line-height: 1.6; color: #dcd6f5; opacity: 0; animation: scFade .8s cubic-bezier(.2,.8,.3,1) forwards; }
.sc-choice { margin: 4px 0 10px; padding: 8px 10px; border-radius: 12px; font-size: 12.5px; line-height: 1.5; color: #e4dcff; background: rgba(160,130,255,0.1); border: 1px solid rgba(201,182,255,0.25); }
.sc-log { margin: 4px 0 10px; padding: 8px 10px; border-radius: 12px; font-size: 12px; line-height: 1.5; text-align: left; color: #c8e8f5; background: rgba(127,227,255,0.07); border: 1px solid rgba(127,227,255,0.22); }
.sc-log b { display: block; margin-bottom: 2px; font-size: 10.5px; letter-spacing: .1em; text-transform: uppercase; color: var(--cyan, #7fe3ff); }
.sc-log .sav { float: left; margin: 0 9px 2px 0; }
.sc-goals { display: grid; gap: 2px; margin: 4px 0 10px; padding: 8px 10px; border-radius: 12px; text-align: left; font-size: 12px; color: #dcd6f5; background: rgba(160,130,255,0.08); border: 1px solid rgba(201,182,255,0.22); }
.sc-goals b { font-size: 10.5px; letter-spacing: .1em; text-transform: uppercase; color: var(--violet, #c9b6ff); }
.sc-goals span::before { content: '·'; margin-right: 6px; color: var(--violet, #c9b6ff); }
.sc-honor { margin: 4px 0 10px; font-size: 12.5px; color: var(--gold, #ffd76a); }
.sc-read { display: inline-flex; align-items: center; gap: 5px; margin: 0 0 10px; padding: 3px 10px; min-height: 28px; font-size: 11px; border-radius: 9px; }
.sc-log .sc-read { display: inline-flex; margin: 0 0 0 6px; padding: 2px 7px; min-height: 22px; vertical-align: middle; }
.sc-go { position: sticky; bottom: 0; margin-top: 6px; padding: 9px 22px; min-height: 40px; box-shadow: 0 -10px 14px rgba(8,11,28,0.9); }
@keyframes scIn { from { opacity: 0 } to { opacity: 1 } }
@keyframes scFade { from { opacity: 0; transform: translateY(6px) } to { opacity: 1; transform: none } }
@media (max-width: 760px), (max-height: 520px) {
  .sc-card { padding: 14px 14px; } h2 { font-size: 21px; margin-bottom: 8px; } .sc-p { font-size: 13px; line-height: 1.5; margin-bottom: 7px; }
}
@media (prefers-reduced-motion: reduce) { .sc-p, .sc-back { animation: none; opacity: 1; } }
</style>
