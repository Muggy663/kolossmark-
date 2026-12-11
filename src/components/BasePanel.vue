<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  BUILDINGS, BUILDING_KEYS, RESOURCE_KEYS, cost, buildTime, capacity,
  baseProduction, beltAt, BELT_BONUS, type BuildingKey, type PlayerState,
} from '../shared/economy'
import type { Belt, Colossus } from '../shared/world'
import type { Fleet, Report } from '../shared/types'
import { api, errMsg } from '../firebase'
import { RES_LABEL as labels, fmt, fmtDur } from '../format'
import WerftTab from './WerftTab.vue'
import FleetList from './FleetList.vue'
import ReportList from './ReportList.vue'
import HerdTab from './HerdTab.vue'
import { resonanceFactor, type Herd } from '../shared/herds'

const props = defineProps<{
  live: PlayerState; now: number; colossus: Colossus; belts: Belt[]
  fleets: Fleet[]; reports: Report[]; myId: string; myName: string
  herd: Herd | null; allies: Colossus[]
}>()
defineEmits<{ replay: [r: Report] }>()

type Tab = 'bau' | 'werft' | 'flotten' | 'berichte' | 'herde'
const tab = ref<Tab>('bau')
const error = ref('')
const busy = ref(false)

const belt = computed(() => beltAt(props.colossus, props.belts, props.now))
const prod = computed(() => {
  const p = baseProduction(props.live.buildings)
  if (belt.value) p[belt.value.resource] *= BELT_BONUS
  const reso = resonanceFactor(props.colossus, props.allies, props.now)
  for (const k of RESOURCE_KEYS) p[k] *= reso
  return p
})
const cap = computed(() => capacity(props.live.buildings.lager))
const resoPct = computed(() => Math.round((resonanceFactor(props.colossus, props.allies, props.now) - 1) * 100))
const incomingCount = computed(() => props.fleets.filter((f) => f.target === props.myId && f.status === 'outbound').length)
const ownCount = computed(() => props.fleets.filter((f) => f.owner === props.myId).length)

function affordable(b: BuildingKey) {
  const c = cost(b, props.live.buildings[b] + 1)
  return RESOURCE_KEYS.every((k) => props.live.res[k] >= c[k])
}

async function doBuild(b: BuildingKey) {
  error.value = ''; busy.value = true
  try { await api.build({ building: b }) } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <aside class="base">
    <h2>{{ colossus.name }}</h2>
    <p class="sub">
      <template v-if="belt">Im {{ belt.name }}: ×{{ BELT_BONUS }} {{ labels[belt.resource] }}</template>
      <template v-else>Im freien Raum</template>
      <span v-if="resoPct > 0" class="reso"> · Schwarmresonanz +{{ resoPct }} %</span>
    </p>

    <div class="res">
      <div v-for="k in RESOURCE_KEYS" :key="k" :class="['r', k]">
        <span class="n">{{ labels[k] }}</span>
        <span class="v" :class="{ full: live.res[k] >= cap }">{{ fmt(live.res[k]) }}</span>
        <span class="p">+{{ fmt(prod[k]) }}/h</span>
      </div>
      <div class="cap">Lager: {{ fmt(cap) }}</div>
    </div>

    <nav class="tabs">
      <button :class="{ on: tab === 'bau' }" @click="tab = 'bau'">Bauen</button>
      <button :class="{ on: tab === 'werft' }" @click="tab = 'werft'">Werft</button>
      <button :class="{ on: tab === 'flotten', alarm: incomingCount }" @click="tab = 'flotten'">
        Flotten<span v-if="ownCount || incomingCount" class="badge">{{ incomingCount ? '⚠' + incomingCount : ownCount }}</span>
      </button>
      <button :class="{ on: tab === 'berichte' }" @click="tab = 'berichte'">Berichte</button>
      <button :class="{ on: tab === 'herde' }" @click="tab = 'herde'">Herde</button>
    </nav>

    <template v-if="tab === 'bau'">
      <div v-if="live.queue" class="queue">
        Baue {{ BUILDINGS[live.queue.building].name }} Stufe {{ live.queue.level }}:
        <strong>{{ fmtDur(live.queue.finishAt - now) }}</strong>
      </div>
      <ul class="blist">
        <li v-for="b in BUILDING_KEYS" :key="b">
          <div class="head">
            <strong>{{ BUILDINGS[b].name }}</strong>
            <span class="lvl">Stufe {{ live.buildings[b] }}</span>
          </div>
          <p class="desc">{{ BUILDINGS[b].desc }}</p>
          <div class="cost">
            <template v-for="k in RESOURCE_KEYS" :key="k">
              <span v-if="cost(b, live.buildings[b] + 1)[k]" :class="k"
                :style="{ opacity: live.res[k] >= cost(b, live.buildings[b] + 1)[k] ? 1 : 0.45 }">
                {{ labels[k] }} {{ fmt(cost(b, live.buildings[b] + 1)[k]) }}
              </span>
            </template>
            <span class="time">⏱ {{ fmtDur(buildTime(b, live.buildings[b] + 1, live.buildings.nervenzentrum)) }}</span>
          </div>
          <button :disabled="busy || !!live.queue || !affordable(b)" @click="doBuild(b)">
            Ausbauen auf {{ live.buildings[b] + 1 }}
          </button>
        </li>
      </ul>
      <p v-if="error" class="err">{{ error }}</p>
    </template>
    <WerftTab v-else-if="tab === 'werft'" :live="live" :now="now" />
    <FleetList v-else-if="tab === 'flotten'" :fleets="fleets" :my-id="myId" :now="now" />
    <HerdTab v-else-if="tab === 'herde'" :herd="herd" :my-id="myId" :my-name="myName" :live="live"
      :colossus="colossus" :allies="allies" :now="now" />
    <ReportList v-else :reports="reports" :my-name="myName" @open="$emit('replay', $event)" />
  </aside>
</template>

<style scoped>
.base { position: absolute; top: 70px; left: 12px; bottom: 50px; width: 310px; overflow-y: auto;
  color: #dfe7ff; font: 13px system-ui; background: rgba(8,12,28,0.85);
  border: 1px solid rgba(120,160,255,0.25); border-radius: 8px; padding: 12px; backdrop-filter: blur(6px); box-sizing: border-box; }
h2 { margin: 0; color: #ffd76a; letter-spacing: 1px; }
.sub { margin: 2px 0 10px; opacity: 0.8; }
.sub .reso { color: #7dffb0; }
.res { display: grid; gap: 4px; margin-bottom: 10px; }
.r { display: grid; grid-template-columns: 70px 1fr auto; gap: 6px; }
.v { font-weight: 600; text-align: right; }
.v.full { color: #ff8a8a; }
.p { opacity: 0.7; font-size: 12px; }
.cap { font-size: 12px; opacity: 0.6; }
.erz .n, span.erz { color: #e0a878; }
.kristall .n, span.kristall { color: #7fe3ff; }
.plasma .n, span.plasma { color: #ff8ae0; }
.tabs { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin-bottom: 10px; position: sticky; top: -12px; background: rgba(8,12,28,0.95); padding: 4px 0; z-index: 1; }
.tabs button { padding: 5px 1px; font-size: 11px; }
.tabs button.on { border-color: #ffd76a; color: #ffd76a; }
.tabs button.alarm { border-color: #ff5a5a; color: #ff8a8a; animation: pulse 1s infinite alternate; }
@keyframes pulse { to { background: #4a1018; } }
.badge { margin-left: 3px; font-size: 10px; }
.queue { background: rgba(255,215,106,0.12); border: 1px solid rgba(255,215,106,0.4); border-radius: 6px; padding: 6px 8px; margin-bottom: 10px; }
.blist { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.blist li { background: rgba(30,40,80,0.45); border-radius: 6px; padding: 8px; }
.head { display: flex; justify-content: space-between; }
.lvl { opacity: 0.7; }
.desc { margin: 4px 0; opacity: 0.7; font-size: 12px; }
.cost { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; margin-bottom: 6px; }
.time { opacity: 0.8; }
:deep(button) { background: #1a2348; color: #dfe7ff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 5px; cursor: pointer; }
.blist button { width: 100%; }
:deep(button:disabled) { opacity: 0.4; cursor: default; }
.err { color: #ff8a8a; }
@media (max-width: 700px) { .base { top: auto; left: 6px; right: 6px; width: auto; height: 46vh; bottom: 6px; } }
</style>
