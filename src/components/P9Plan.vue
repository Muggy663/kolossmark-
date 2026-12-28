<script setup lang="ts">
import { computed, ref } from 'vue'
import { BUILDINGS, BUILDING_KEYS, NIGHT_PLAN_MAX, RESOURCE_KEYS, type BuildingKey, type PlayerState } from '../shared/economy'
import { PLAN_HOURS, nightLevel, planBuilds } from '../shared/p9plan'
import { api, failMsg } from '../firebase'
import { RES_LABEL, fmt, fmtDur } from '../format'
import { toast } from '../toast'
const props = defineProps<{ live: PlayerState; now: number }>()
const hours = ref<number>(8)
const busy = ref(false)
const error = ref('')
const pick = ref<BuildingKey | ''>('')
const open = ref(false)
// Planung nur bei geöffnetem Bereich rechnen (spart Rechenzeit auf dem Handy)
const plan = computed(() => (open.value ? planBuilds(props.live, hours.value, props.now) : null))
const night = computed(() => props.live.nightPlan ?? [])
const choices = computed(() => BUILDING_KEYS.filter((b) => props.live.buildings.nervenzentrum >= (b === 'nervenzentrum' ? 0 : ({ genlabor: 2, heilnest: 3, sonar: 2 } as Partial<Record<BuildingKey, number>>)[b] ?? 0) && b !== 'nervenzentrum'))
const costText = (c: Record<string, number>) => RESOURCE_KEYS.filter((k) => c[k] > 0).map((k) => `${fmt(c[k])} ${RES_LABEL[k] ?? k}`).join(' · ')
async function add(b: BuildingKey) {
  busy.value = true; error.value = ''
  try { await api.p9NightAdd({ building: b }); toast('🌙 Vorgemerkt', `${BUILDINGS[b].name} startet automatisch, sobald der Bauplatz frei ist und die Rohstoffe reichen.`, 'info', 3500); pick.value = '' }
  catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function remove(i: number) {
  busy.value = true; error.value = ''
  try { await api.p9NightRemove({ index: i }) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>
<template>
  <section class="p9plan">
    <button class="head" :aria-expanded="open" @click="open = !open">🗓 {{ $t('Planung und Nachtliste') }} <small>{{ open ? '▴' : '▾' }}</small></button>
    <div v-if="open" class="body">
      <div class="hrs" role="group" :aria-label="$t('Zeitfenster')">
        <span>{{ $t('Was kann ich bauen in') }}</span>
        <button v-for="h in PLAN_HOURS" :key="h" :class="{ on: hours === h }" @click="hours = h">{{ h }} h</button>
      </div>
      <ol v-if="plan && plan.steps.length" class="steps">
        <li v-for="(s, i) in plan.steps" :key="i">
          <b>{{ $t(BUILDINGS[s.building].name) }} → {{ $t(`Stufe ${s.level}`) }}</b>
          <small>{{ costText(s.cost) }}</small>
          <small>{{ s.startH < 0.05 ? $t('sofort') : $t(`ab +${fmtDur(s.startH * 3_600_000)}`) }} · {{ $t(`dauert ${fmtDur(s.durH * 3_600_000)}`) }}</small>
        </li>
      </ol>
      <p v-else-if="plan" class="hint">{{ $t('In diesem Zeitfenster ist kein Ausbau fertig zu bekommen. Wähle ein größeres Fenster.') }}</p>
      <p v-if="plan" class="hint">{{ $t('Grobe Schätzung ohne Gürtelbonus und Kosten für Beschleunigung.') }}</p>
      <h5>🌙 {{ $t('Nachtliste') }} <small>{{ night.length }}/{{ NIGHT_PLAN_MAX }}</small></h5>
      <p class="hint">{{ $t('Vormerken kostet nichts. Der Ausbau startet automatisch, sobald der Bauplatz frei ist und die Rohstoffe reichen. Bezahlt wird erst dann.') }}</p>
      <ul v-if="night.length" class="night">
        <li v-for="(b, i) in night" :key="i"><span>{{ i + 1 }}. {{ $t(BUILDINGS[b].name) }}</span><button :disabled="busy" :aria-label="$t('Streichen')" @click="remove(i)">✕</button></li>
      </ul>
      <div v-if="night.length < NIGHT_PLAN_MAX" class="add">
        <select v-model="pick" :aria-label="$t('Gebäude wählen')">
          <option value="">{{ $t('Gebäude wählen …') }}</option>
          <option v-for="b in choices" :key="b" :value="b">{{ $t(BUILDINGS[b].name) }} → {{ $t(`Stufe ${nightLevel(live, b)}`) }}</option>
        </select>
        <button :disabled="busy || !pick" @click="pick && add(pick)">{{ $t('Vormerken') }}</button>
      </div>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </div>
  </section>
</template>
<style scoped>
.p9plan { border-radius: 12px; border: 1px solid rgba(160, 190, 255, 0.2); background: var(--panel, rgba(10, 14, 34, 0.78)); }
.head { width: 100%; text-align: left; padding: 8px 10px; font-size: 12.5px; background: transparent; border: 0; }
.body { display: grid; gap: 6px; padding: 0 10px 10px; }
.hrs { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; font-size: 12px; }
.hrs button { padding: 4px 9px; border-radius: 8px; font-size: 12px; } .hrs button.on { border-color: #7dffb0; color: #7dffb0; }
.steps { margin: 0; padding-left: 18px; display: grid; gap: 4px; font-size: 12px; }
.steps li { display: grid; } small { color: var(--muted, #9aa6cc); font-size: 11px; }
h5 { margin: 4px 0 0; font-size: 12.5px; }
.hint { margin: 0; font-size: 11.5px; color: var(--muted, #9aa6cc); }
.night { margin: 0; padding: 0; list-style: none; display: grid; gap: 4px; }
.night li { display: flex; justify-content: space-between; align-items: center; font-size: 12px; }
.night button { padding: 2px 8px; border-radius: 8px; }
.add { display: flex; gap: 6px; } .add select { flex: 1; min-width: 0; }
.err { margin: 0; font-size: 12px; color: #ff8a8a; }
@media (pointer: coarse) { .hrs button, .add button, .night button, .head { min-height: 40px; } }
</style>
