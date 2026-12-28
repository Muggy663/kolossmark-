<script setup lang="ts">
// „Was bisher geschah“ (v0.105 p5): 3–4 Bilder mit Sprechblasen zum vorigen Kapitel. Überspringbar, ▶ liest die Blase vor.
import { computed, onMounted, ref } from 'vue'
import { X, Play, ChevronRight } from 'lucide-vue-next'
import { recapFor } from '../shared/p5lore'
import { loadChapterImages, loadComic } from '../p5media'
import { speakLine, stopVoice } from '../voice'
import { t } from '../i18n'
import { useEscClose } from '../escClose'
import PortraitImg from './PortraitImg.vue'
const props = defineProps<{ chapter: number }>()
const emit = defineEmits<{ close: [] }>()
useEscClose(() => skip())
const media = ref<{ comic: Record<string, string[]> | null; chapters: Record<string, string> | null }>({ comic: null, chapters: null })
const ready = ref(false)
onMounted(async () => { const [comic, chapters] = await Promise.all([loadComic(), loadChapterImages()]); media.value = { comic, chapters }; ready.value = true })
const frames = computed(() => recapFor(props.chapter, media.value) ?? [])
const i = ref(0)
const f = computed(() => frames.value[i.value] ?? null)
function skip() { stopVoice(); emit('close') }
function next() { stopVoice(); if (i.value + 1 >= frames.value.length) emit('close'); else i.value++ }
const say = () => { if (f.value) speakLine(f.value.who, t(f.value.text), { translated: true, force: true }) }
</script>
<template>
  <div v-if="ready && f" class="rc" role="dialog" aria-modal="true" :aria-label="$t('Was bisher geschah')">
    <div class="box">
      <button class="skip" @click="skip"><X :size="14" /> {{ $t('Überspringen') }}</button>
      <h3>{{ $t('Was bisher geschah') }}</h3>
      <div class="pic">
        <img v-if="f.src && !f.src.includes('/cast/')" :key="f.src" :src="f.src" alt="">
        <PortraitImg v-else-if="f.src" :key="f.src" :src="f.src" :name="f.who" :size="150" round />
        <div class="bubble"><b>{{ $t(f.who) }}</b><span>{{ $t(f.text) }}</span>
          <button class="pl" :title="$t('Vorlesen')" :aria-label="$t('Vorlesen')" @click="say"><Play :size="12" /></button></div>
      </div>
      <div class="foot"><span class="dots"><i v-for="(_, n) in frames" :key="n" :class="{ on: n === i }" /></span>
        <button class="nx" @click="next">{{ i + 1 >= frames.length ? $t('Weiter') : $t('Nächstes Bild') }} <ChevronRight :size="14" /></button></div>
    </div>
  </div>
</template>
<style scoped>
.rc { position: fixed; inset: 0; z-index: 520; display: grid; place-items: center; background: rgba(2,3,10,0.78); backdrop-filter: blur(5px); }
.box { position: relative; width: min(460px, calc(100vw - 20px)); max-height: calc(100dvh - 24px); overflow-y: auto; padding: 14px 16px; border-radius: 20px; background: linear-gradient(160deg, rgba(20,26,60,0.88), rgba(8,11,28,0.94)); border: 1px solid var(--line, rgba(150,180,255,0.25)); box-shadow: 0 18px 50px rgba(0,0,0,0.45); animation: rcin .35s cubic-bezier(.2,.8,.3,1); }
h3 { margin: 0 0 8px; font-family: var(--display); color: var(--violet, #c9b6ff); font-size: 15px; }
.skip { position: absolute; top: 10px; right: 10px; display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px !important; font-size: 11.5px; min-height: 30px; }
.pic { display: grid; gap: 10px; justify-items: center; } .pic img { width: 100%; max-height: 38dvh; object-fit: cover; border-radius: 14px; }
.bubble { position: relative; width: 100%; box-sizing: border-box; display: grid; gap: 2px; padding: 9px 36px 9px 12px; border-radius: 16px; background: rgba(160,130,255,0.12); border: 1px solid rgba(201,182,255,0.3); font-size: 12.5px; line-height: 1.5; color: #e4dcff; }
.bubble b { font-size: 11.5px; color: var(--violet, #c9b6ff); } .pl { position: absolute; right: 8px; top: 8px; width: 24px; height: 24px; min-height: 24px; padding: 0 !important; display: grid; place-items: center; border-radius: 50%; }
.foot { display: flex; align-items: center; justify-content: space-between; margin-top: 10px; }
.dots { display: flex; gap: 5px; } .dots i { width: 7px; height: 7px; border-radius: 50%; background: rgba(255,255,255,0.2); } .dots i.on { background: var(--cyan, #7fe3ff); }
.nx { display: inline-flex; align-items: center; gap: 4px; }
@keyframes rcin { from { opacity: 0; transform: translateY(8px) scale(.98); } }
@media (prefers-reduced-motion: reduce) { .box { animation: none; } }
@media (max-height: 520px) { .pic img { max-height: 30dvh; } }
</style>
