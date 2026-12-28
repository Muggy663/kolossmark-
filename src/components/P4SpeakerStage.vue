<script setup lang="ts">
// Figur beim Sprechen einblenden (Paket p4): Porträt mit Namensplakette und Untertitel.
// Stil '3d' = Glasrahmen mit leichter Perspektive, Parallaxe, Atmen und Lichtpuls im Takt der Stimme; '2d' = flaches Porträt; 'aus' = nur Untertitel.
// Antippen überspringt, der kleine Knopf schaltet die Sprachausgabe stumm.
import { computed, defineAsyncComponent, onBeforeUnmount, ref, watch } from 'vue'
import { VolumeX, Mic } from 'lucide-vue-next'
import { speaking, speechPulse, stopVoice, sceneTestOpen } from '../voice'
import { speakerStyle, voiceOn, lessMotion, perfLevel } from '../prefs'
import { CAST_BY_ID } from '../shared/storyCast'

const P4SceneTest = defineAsyncComponent(() => import('./P4SceneTest.vue'))

const calm = computed(() => lessMotion.value || perfLevel.value === 'sparsam')
const castId = computed(() => speaking.value?.castId ?? '')
const color = computed(() => CAST_BY_ID.get(castId.value)?.color ?? '#c9b6ff')
const role = computed(() => CAST_BY_ID.get(castId.value)?.role ?? '')
const imgBad = ref(false)
const videoBad = ref(false)
watch(() => speaking.value?.who + '|' + speaking.value?.portrait, () => { imgBad.value = false; videoBad.value = false })

// Bewegte Porträts (Paket blender): public/vid/manifest.json, Eintrag anim-<castId>. Fehlt die Datei, bleibt es beim Standbild.
const vids = ref<Record<string, string>>({})
let vidsAsked = false
watch(speaking, (s) => {
  if (!s || vidsAsked) return
  vidsAsked = true
  fetch('/vid/manifest.json').then((r) => (r.ok ? r.json() : {})).then((j: Record<string, string> | null) => { if (j && typeof j === 'object') vids.value = j }).catch(() => { /* still */ })
})
const animSrc = computed(() => (calm.value ? '' : vids.value['anim-' + castId.value] ?? ''))

// Parallaxe: der Rahmen neigt sich leicht zur Maus
const rx = ref(0)
const ry = ref(0)
let raf = 0
function onMove(e: PointerEvent) {
  if (raf) return
  raf = requestAnimationFrame(() => {
    raf = 0
    ry.value = (e.clientX / window.innerWidth - 0.5) * 2
    rx.value = (e.clientY / window.innerHeight - 0.5) * 2
  })
}
const parallax = computed(() => !!speaking.value && speakerStyle.value === '3d' && !calm.value)
watch(parallax, (on) => {
  if (on) window.addEventListener('pointermove', onMove, { passive: true })
  else { window.removeEventListener('pointermove', onMove); rx.value = 0; ry.value = 0 }
}, { immediate: true })
onBeforeUnmount(() => { window.removeEventListener('pointermove', onMove); if (raf) cancelAnimationFrame(raf) })
const frameStyle = computed(() => (parallax.value ? { transform: `perspective(520px) rotateY(${(-ry.value * 12).toFixed(1)}deg) rotateX(${(rx.value * 7).toFixed(1)}deg)` } : {}))

// Lichtpuls im Takt der Sprechereignisse
const glow = ref(false)
let glowT: ReturnType<typeof setTimeout> | null = null
watch(speechPulse, () => {
  if (calm.value) return
  glow.value = true
  if (glowT) clearTimeout(glowT)
  glowT = setTimeout(() => { glow.value = false }, 140)
})

function skip() { stopVoice() }
function mute() { voiceOn.value = false; stopVoice() }
</script>
<template>
  <Transition name="p4s">
    <aside v-if="speaking" class="p4s" :class="[speakerStyle === '3d' ? 'is3d' : speakerStyle === '2d' ? 'is2d' : 'isoff', { calm }]"
      :style="{ '--c': color }" role="status" aria-live="polite" :title="$t('Antippen zum Überspringen')" @click="skip">
      <div v-if="speakerStyle !== 'aus'" class="p4s-fig">
        <div class="p4s-frame" :class="{ glow }" :style="frameStyle">
          <video v-if="animSrc && !videoBad" class="p4s-img" :src="animSrc" autoplay muted loop playsinline @error="videoBad = true" />
          <img v-else-if="speaking.portrait && !imgBad" class="p4s-img" :src="speaking.portrait" :alt="speaking.who" decoding="async" @error="imgBad = true" />
          <div v-else class="p4s-ph"><Mic :size="26" /></div>
        </div>
      </div>
      <div class="p4s-text">
        <b class="p4s-name">{{ speaking.who }}<small v-if="role && speakerStyle !== 'aus'"> · {{ $t(role) }}</small></b>
        <span class="p4s-sub">{{ speaking.text }}</span>
      </div>
      <button class="p4s-mute" :title="$t('Stumm')" :aria-label="$t('Stumm')" @click.stop="mute"><VolumeX :size="14" /></button>
    </aside>
  </Transition>
  <Teleport to="body"><P4SceneTest v-if="sceneTestOpen" @close="sceneTestOpen = false" /></Teleport>
</template>
<style scoped>
.p4s { position: fixed; left: calc(10px + env(safe-area-inset-left)); bottom: calc(10px + env(safe-area-inset-bottom)); z-index: 450; display: flex; align-items: flex-end; gap: 10px; max-width: min(420px, calc(100vw - 20px)); padding: 8px 30px 8px 8px; border-radius: 18px; cursor: pointer; color: #eef;
  background: linear-gradient(160deg, rgba(20,26,60,0.78), rgba(8,11,28,0.88)); backdrop-filter: blur(14px) saturate(1.4); -webkit-backdrop-filter: blur(14px) saturate(1.4);
  border: 1px solid color-mix(in srgb, var(--c) 45%, transparent); box-shadow: 0 10px 30px rgba(0,0,0,0.4), 0 0 24px color-mix(in srgb, var(--c) 18%, transparent); }
.p4s-fig { flex: none; perspective: 520px; }
.is3d .p4s-fig { animation: p4sway 7s ease-in-out infinite; }
.p4s-frame { position: relative; width: 104px; height: 104px; border-radius: 16px; overflow: hidden; transition: transform .18s ease-out, box-shadow .14s ease-out; transform-style: preserve-3d;
  border: 1px solid color-mix(in srgb, var(--c) 55%, transparent); background: #070a1c; box-shadow: 0 6px 16px rgba(0,0,0,0.45); }
.is3d .p4s-frame { border-width: 2px; box-shadow: 0 10px 22px rgba(0,0,0,0.5), inset 0 0 14px color-mix(in srgb, var(--c) 28%, transparent), 0 0 0 1px rgba(255,255,255,0.08); }
.is3d .p4s-frame::after { content: ''; position: absolute; inset: 0; pointer-events: none; border-radius: inherit; background: linear-gradient(135deg, rgba(255,255,255,0.22), transparent 38%, transparent 70%, color-mix(in srgb, var(--c) 30%, transparent)); }
.is3d .p4s-frame.glow { box-shadow: 0 10px 22px rgba(0,0,0,0.5), 0 0 22px var(--c), inset 0 0 18px color-mix(in srgb, var(--c) 55%, transparent); }
.is2d .p4s-frame { border-radius: 12px; }
.p4s-img { display: block; width: 100%; height: 100%; object-fit: cover; }
.is3d:not(.calm) .p4s-img { animation: p4breathe 3.6s ease-in-out infinite; }
.p4s-ph { display: grid; place-items: center; width: 100%; height: 100%; color: var(--c); }
.p4s-text { display: grid; gap: 2px; min-width: 0; padding-bottom: 2px; }
.p4s-name { font-size: 12.5px; font-weight: 600; color: var(--c); }
.p4s-name small { font-weight: 400; font-size: 10.5px; color: #aab; }
.p4s-sub { font-size: 12.5px; line-height: 1.45; color: #e8e4fa; display: -webkit-box; -webkit-line-clamp: 6; line-clamp: 6; -webkit-box-orient: vertical; overflow: hidden; }
.p4s-mute { position: absolute; top: 4px; right: 4px; display: grid; place-items: center; width: 24px; height: 24px; min-height: 24px; padding: 0; border-radius: 50%; color: #cfd; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.15); }
.isoff { padding-left: 12px; }
.p4s-enter-active, .p4s-leave-active { transition: opacity .3s ease, transform .3s cubic-bezier(.2,.8,.3,1); }
.p4s-enter-from, .p4s-leave-to { opacity: 0; transform: translateY(12px); }
.calm.p4s-enter-active, .calm.p4s-leave-active { transition: opacity .15s linear; }
.calm.p4s-enter-from, .calm.p4s-leave-to { transform: none; }
.calm .p4s-frame { transition: none; }
@keyframes p4sway { 0%, 100% { transform: rotateY(-5deg) } 50% { transform: rotateY(5deg) } }
@keyframes p4breathe { 0%, 100% { transform: scale(1) } 50% { transform: scale(1.04) } }
@media (max-width: 760px) {
  .p4s { bottom: calc(60px + env(safe-area-inset-bottom)); gap: 8px; max-width: calc(100vw - 20px); padding: 6px 28px 6px 6px; border-radius: 14px; }
  .p4s-frame { width: 58px; height: 58px; border-radius: 12px; }
  .p4s-sub { font-size: 12px; -webkit-line-clamp: 4; line-clamp: 4; }
}
@media (max-height: 520px) {
  .p4s { bottom: calc(6px + env(safe-area-inset-bottom)); max-width: min(340px, 46vw); }
  .p4s-frame { width: 52px; height: 52px; }
  .p4s-sub { font-size: 11.5px; -webkit-line-clamp: 3; line-clamp: 3; }
}
</style>
