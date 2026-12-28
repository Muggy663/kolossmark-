<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import type { PlayerState } from '../shared/economy'
import { SPECS, SPEC_KEYS, SPEC_MIN_GENLABOR, SPEC_SWITCH_CHRONIT, specCost, specWaitMs, type SpecKey } from '../shared/p9branch'
import { api, failMsg } from '../firebase'
import { fmtDur } from '../format'
import { toast } from '../toast'
const props = defineProps<{ live: PlayerState; now: number }>()
const busy = ref(false)
const error = ref('')
const armed = ref<SpecKey | ''>('')
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => { if (timer) clearTimeout(timer) })
const lab = computed(() => props.live.buildings.genlabor ?? 0)
const cur = computed(() => props.live.spec)
const wait = computed(() => specWaitMs(cur.value, props.now))
async function pick(k: SpecKey) {
  if (cur.value && cur.value.key !== k && armed.value !== k) {
    armed.value = k
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { armed.value = '' }, 4500)
    return
  }
  busy.value = true; error.value = ''
  try {
    await api.p9SetSpec({ key: k })
    toast(`${SPECS[k].icon} ${SPECS[k].name}`, 'Dein Forschungszweig ist gewählt.', 'success', 3500)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false; armed.value = '' }
}
</script>
<template>
  <section class="spec" :aria-label="$t('Forschungszweig')">
    <h4>{{ $t('Forschungszweig') }}</h4>
    <p v-if="lab < SPEC_MIN_GENLABOR" class="hint">{{ $t(`Ab Genlabor Stufe ${SPEC_MIN_GENLABOR} wählst du einen Weg: Händlerin oder Kriegerin.`) }}</p>
    <p v-else-if="!cur" class="hint">{{ $t('Wähle einen Weg. Die erste Wahl ist kostenlos, ein Wechsel später kostet Chronit.') }}</p>
    <div class="cards">
      <article v-for="k in SPEC_KEYS" :key="k" :class="{ on: cur?.key === k }">
        <h5>{{ SPECS[k].icon }} {{ $t(SPECS[k].name) }}</h5>
        <p>{{ $t(SPECS[k].desc) }}</p>
        <ul><li v-for="p in SPECS[k].perks" :key="p">{{ $t(p) }}</li></ul>
        <button v-if="cur?.key === k" disabled>{{ $t('Gewählt') }}</button>
        <button v-else :class="{ sure: armed === k }" :disabled="busy || lab < SPEC_MIN_GENLABOR || wait > 0 || (!!cur && live.chronit < specCost(cur))" @click="pick(k)">
          {{ armed === k ? $t(`Wirklich wechseln? ${SPEC_SWITCH_CHRONIT} ⧗`) : cur ? $t(`Wechseln (${SPEC_SWITCH_CHRONIT} ⧗)`) : $t('Wählen') }}
        </button>
      </article>
    </div>
    <p v-if="cur && wait > 0" class="hint">{{ $t(`Wechsel möglich in ${fmtDur(wait)}.`) }}</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </section>
</template>
<style scoped>
.spec { display: grid; gap: 6px; padding: 10px; border-radius: 12px; border: 1px solid rgba(160, 190, 255, 0.2); background: var(--panel, rgba(10, 14, 34, 0.78)); }
h4 { margin: 0; font-size: 13px; } h5 { margin: 0 0 3px; font-size: 13px; }
.cards { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
article { padding: 8px; border-radius: 10px; border: 1px solid rgba(160, 190, 255, 0.18); display: grid; gap: 4px; align-content: start; transition: border-color 0.2s, background 0.2s; }
article.on { border-color: #7dffb0; background: rgba(60, 160, 110, 0.14); }
article p { margin: 0; font-size: 11.5px; color: var(--muted, #9aa6cc); }
ul { margin: 0; padding-left: 16px; font-size: 11.5px; }
button { padding: 6px 8px; font-size: 12px; border-radius: 9px; }
button.sure { background: rgba(140, 20, 30, 0.6) !important; }
.hint { margin: 0; font-size: 11.5px; color: var(--muted, #9aa6cc); }
.err { margin: 0; font-size: 12px; color: #ff8a8a; }
@media (max-width: 760px) { .cards { grid-template-columns: 1fr; } button { min-height: 40px; } }
</style>
