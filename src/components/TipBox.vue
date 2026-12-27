<script setup lang="ts">
// Aufklappbarer Hinweiskasten. Merkt sich pro Kasten, ob er offen ist.
import { ref, watch } from 'vue'
import { Lightbulb } from 'lucide-vue-next'

const props = defineProps<{ id: string; title: string; open?: boolean }>()
const key = `km-tip-${props.id}`
let stored: string | null = null
try { stored = localStorage.getItem(key) } catch { /* privater Modus */ }
const isOpen = ref(stored === null ? !!props.open : stored === '1')
watch(isOpen, (v) => { try { localStorage.setItem(key, v ? '1' : '0') } catch { /* egal */ } })
</script>

<template>
  <div :class="['tipbox', { open: isOpen }]">
    <button class="head" :aria-expanded="isOpen" :aria-controls="key" @click="isOpen = !isOpen">
      <span class="ico"><Lightbulb :size="14" /></span>
      <span class="ttl">{{ $t(title) }}</span>
      <span class="chev">{{ isOpen ? '▾' : '▸' }}</span>
    </button>
    <ul v-if="isOpen" :id="key" class="body" role="region" :aria-label="$t(title)"><slot /></ul>
  </div>
</template>

<style scoped>
.tipbox { margin: 8px 0 4px; border-radius: 14px; border: 1px solid rgba(255,215,106,0.22);
  background: linear-gradient(160deg, rgba(60,48,14,0.28), rgba(14,16,36,0.5)); overflow: hidden; }
.tipbox.open { border-color: rgba(255,215,106,0.4); box-shadow: 0 0 20px rgba(255,215,106,0.08); }
.head { width: 100%; display: flex; align-items: center; gap: 8px; background: none !important; border: none !important; box-shadow: none !important;
  padding: 8px 10px !important; color: var(--gold) !important; font-weight: 600; font-size: 12.5px; text-align: left; }
.ico { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 7px; background: rgba(255,215,106,0.14); }
.ttl { flex: 1; }
.chev { opacity: 0.7; }
.head { min-height: 36px; }
.body { margin: 0; padding: 0 12px 10px 30px; display: grid; gap: 5px; font-size: 12px; color: #dfe4f7; line-height: 1.45; }
.body :deep(b) { color: var(--gold); font-weight: 600; }
</style>
