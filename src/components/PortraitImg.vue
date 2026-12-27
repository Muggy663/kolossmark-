<script setup lang="ts">
// Kleines Bild (Kommandant, Figur, Gegner, Uralter) mit festem Platz und sanftem Rueckfall: fehlt die Datei, verschwindet es.
import { ref, watch } from 'vue'
const props = defineProps<{ src: string; name: string; size: number; round?: boolean }>()
const bad = ref(false)
watch(() => props.src, () => { bad.value = false })
</script>
<template>
  <img v-if="!bad" class="portrait" :class="{ round }" :src="src" :alt="$t(`Bild von ${name}`)" :width="size" :height="size"
    :style="{ width: size + 'px', height: size + 'px' }" loading="lazy" decoding="async" @error="bad = true" />
</template>
<style scoped>
.portrait { flex: none; display: block; object-fit: cover; border-radius: 10px; border: 1px solid rgba(160, 180, 255, 0.25); background: #070a1c; box-shadow: 0 0 10px rgba(120, 140, 255, 0.18); }
.portrait.round { border-radius: 50%; }
</style>
