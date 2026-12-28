<script setup lang="ts">
// v0.105 p3: Freiwillige Mentor-Vorschläge für Neulinge. „Anfragen“ wählt den Mentor wie die Eingabe von Hand.
import { onMounted, ref } from 'vue'
import { GraduationCap } from 'lucide-vue-next'
import { api } from '../firebase'
const props = defineProps<{ busy: boolean }>()
const emit = defineEmits<{ pick: [name: string] }>()
const list = ref<{ name: string; herz: number; free: number }[]>([])
const loaded = ref(false)
onMounted(async () => {
  try { list.value = (await api.suggestMentors()).data.list } catch { /* Vorschläge sind freiwillig: Fehler still ignorieren */ }
  loaded.value = true
})
</script>
<template>
  <div v-if="list.length" class="sug" role="group" :aria-label="$t('Mentor-Vorschläge')">
    <p class="h"><GraduationCap :size="14" /> {{ $t('Vorschläge, freiwillig') }}</p>
    <ul>
      <li v-for="m in list" :key="m.name">
        <span class="n">{{ m.name }} <small>{{ $t(`Kolossherz ${m.herz}`) }} · {{ $t(`${m.free} Plätze frei`) }}</small></span>
        <button type="button" :disabled="props.busy" @click="emit('pick', m.name)">{{ $t('Anfragen') }}</button>
      </li>
    </ul>
  </div>
</template>
<style scoped>
.sug { margin: 8px 0 6px; padding: 8px 10px; border-radius: 12px; border: 1px solid rgba(125,255,176,0.28); background: rgba(125,255,176,0.05); }
.h { margin: 0 0 6px !important; display: flex; align-items: center; gap: 6px; font-size: 12px !important; color: var(--mint); }
ul { list-style: none; margin: 0 !important; padding: 0 !important; display: grid; gap: 6px; }
li { display: flex; align-items: center; justify-content: space-between; gap: 8px; float: none !important; }
.n { font-size: 13px; display: grid; }
.n small { color: var(--muted); font-size: 11px; }
button { min-height: 36px; padding: 6px 14px !important; border-radius: 10px !important; }
</style>
