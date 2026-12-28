<script setup lang="ts">
// Galerie (v0.105 p5): freigeschaltete Porträts, Uralte, Kapitelbilder und Szenen. Vollbild mit Wischen und Pfeiltasten.
import { computed, onMounted, ref } from 'vue'
import { X, ChevronLeft, ChevronRight, ImageOff } from 'lucide-vue-next'
import type { QuestContext } from '../shared/quests'
import { galleryItems, type GalleryItem } from '../shared/p5lore'
import { loadChapterImages } from '../p5media'
import PortraitImg from './PortraitImg.vue'
const props = defineProps<{ reached: number; ctx?: QuestContext | null }>()
const chapters = ref<Record<string, string> | null>(null)
onMounted(() => { void loadChapterImages().then((m) => { chapters.value = m }) })
const items = computed<GalleryItem[]>(() => galleryItems(props.reached, props.ctx, chapters.value))
const idx = ref<number | null>(null)
const cur = computed(() => idx.value == null ? null : items.value[idx.value] ?? null)
const step = (d: number) => { if (idx.value == null || !items.value.length) return; idx.value = (idx.value + d + items.value.length) % items.value.length }
let x0 = 0
const onDown = (e: PointerEvent) => { x0 = e.clientX }
const onUp = (e: PointerEvent) => { const dx = e.clientX - x0; if (Math.abs(dx) > 40) step(dx < 0 ? 1 : -1) }
const onKey = (e: KeyboardEvent) => { if (idx.value == null) return; if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === 'Escape') { e.stopPropagation(); idx.value = null } }
const kindName: Record<string, string> = { figur: 'Figuren', uralt: 'Uralte', kapitel: 'Kapitel', szene: 'Szenen' }
</script>
<template>
  <div class="gal" @keydown.capture="onKey">
    <p class="lead">{{ $t(`${items.length} Bilder freigeschaltet`) }}</p>
    <p v-if="!items.length" class="empty"><ImageOff :size="14" /> {{ $t('Noch keine Bilder. Sie erscheinen mit dem Fortgang der Geschichte.') }}</p>
    <ul class="grid">
      <li v-for="(it, i) in items" :key="it.id"><button @click="idx = i"><PortraitImg :src="it.src" :name="it.title" :size="96" /><small>{{ $t(it.title) }}</small><i>{{ $t(kindName[it.kind]) }}</i></button></li>
    </ul>
    <Teleport to="body">
      <div v-if="cur" class="full" role="dialog" aria-modal="true" tabindex="-1" @click.self="idx = null" @pointerdown="onDown" @pointerup="onUp" @keydown.capture="onKey">
        <button class="x" :aria-label="$t('Schließen')" @click="idx = null"><X :size="20" /></button>
        <button class="nv l" :aria-label="$t('Zurück')" @click="step(-1)"><ChevronLeft :size="24" /></button>
        <figure><img :src="cur.src" :alt="cur.title" draggable="false"><figcaption><b>{{ $t(cur.title) }}</b><span>{{ $t(cur.sub) }} · {{ (idx ?? 0) + 1 }}/{{ items.length }}</span></figcaption></figure>
        <button class="nv r" :aria-label="$t('Weiter')" @click="step(1)"><ChevronRight :size="24" /></button>
      </div>
    </Teleport>
  </div>
</template>
<style scoped>
.lead { margin: 0 0 8px; font-size: 12.5px; color: var(--muted); } .empty { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
.grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px; }
.grid button { display: grid; justify-items: center; gap: 3px; width: 100%; padding: 6px !important; background: rgba(20,26,60,0.4) !important; border: 1px solid rgba(150,180,255,0.18) !important; border-radius: 14px; }
.grid small { font-size: 11px; text-align: center; line-height: 1.25; } .grid i { font-size: 9.5px; font-style: normal; letter-spacing: 1px; text-transform: uppercase; color: var(--muted); }
.full { position: fixed; inset: 0; z-index: 600; display: grid; place-items: center; background: rgba(2,3,10,0.92); touch-action: pan-y; }
.full figure { margin: 0; display: grid; gap: 8px; justify-items: center; max-width: min(92vw, 900px); }
.full img { max-width: 100%; max-height: calc(100dvh - 120px); border-radius: 16px; object-fit: contain; box-shadow: 0 18px 50px rgba(0,0,0,0.6); user-select: none; }
.full figcaption { display: grid; text-align: center; font-size: 12px; color: var(--muted); } .full figcaption b { font-family: var(--display); font-size: 15px; color: var(--text); }
.full .x { position: absolute; top: calc(10px + env(safe-area-inset-top)); right: 12px; width: 44px; height: 44px; display: grid; place-items: center; padding: 0 !important; border-radius: 14px; }
.full .nv { position: absolute; top: 50%; transform: translateY(-50%); width: 44px; height: 56px; display: grid; place-items: center; padding: 0 !important; border-radius: 14px; opacity: .8; } .nv.l { left: 8px; } .nv.r { right: 8px; }
@media (max-height: 520px) { .full img { max-height: calc(100dvh - 70px); } }
</style>
