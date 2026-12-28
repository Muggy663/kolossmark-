<script setup lang="ts">
// Kurzes stummes Erklärvideo (8 s) in der Einweisung. Nur wenn vorhanden; bei „weniger Bewegung“ oder Sparmodus erst nach Antippen.
import { computed, ref, watch } from 'vue'
import { Play } from 'lucide-vue-next'
import { videoFor } from '../p3media'
import { lessMotion, perfLevel } from '../prefs'
const props = defineProps<{ name?: string }>()
const src = ref<string | null>(null)
const started = ref(false)
const failed = ref(false)
const manual = computed(() => lessMotion.value || perfLevel.value === 'sparsam')
watch(() => props.name, async (n) => { src.value = null; started.value = false; failed.value = false; src.value = await videoFor(n) }, { immediate: true })
</script>
<template>
  <div v-if="src && !failed" class="tv">
    <video v-if="!manual || started" :src="src" muted playsinline loop :autoplay="true" preload="metadata" :aria-label="$t('Kurzes Erklärvideo')" @error="failed = true" />
    <button v-else type="button" class="play" @click="started = true"><Play :size="15" /> {{ $t('Kurz zeigen (8 s)') }}</button>
  </div>
</template>
<style scoped>
.tv { margin: 0 0 8px; border-radius: 12px; overflow: hidden; border: 1px solid var(--line); background: #070a1c; }
video { display: block; width: 100%; max-height: 22vh; object-fit: cover; }
.play { display: flex; align-items: center; justify-content: center; gap: 6px; width: 100%; padding: 9px 12px !important; border-radius: 12px !important; background: rgba(20,26,60,0.6) !important; color: var(--text) !important; border: 0 !important; }
@media (max-height: 520px) { video { max-height: 30vh; } }
</style>
