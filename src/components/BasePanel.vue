<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  BUILDINGS, BUILDING_KEYS, RESOURCE_KEYS, resolve, cost, buildTime, capacity,
  baseProduction, beltAt, BELT_BONUS, type BuildingKey, type PlayerState,
} from '../shared/economy'
import type { Belt, Colossus } from '../shared/world'
import { api, errMsg } from '../firebase'

const props = defineProps<{ state: PlayerState; colossus: Colossus; belts: Belt[] }>()

const now = ref(Date.now())
const error = ref('')
const busy = ref(false)
let timer = 0
let syncing = false

// Lokale Vorschau. Die verbindlichen Werte berechnet der Server.
const live = computed(() => resolve(props.state, props.colossus, props.belts, now.value))
const belt = computed(() => beltAt(props.colossus, props.belts, now.value))
const prod = computed(() => {
  const p = baseProduction(live.value.buildings)
  if (belt.value) p[belt.value.resource] *= BELT_BONUS
  return p
})
const cap = computed(() => capacity(live.value.buildings.lager))

const labels: Record<string, string> = { erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma' }

onMounted(() => {
  timer = window.setInterval(async () => {
    now.value = Date.now()
    // Bau beendet: Server bestätigen lassen
    const q = props.state.queue
    if (q && q.finishAt <= now.value && !syncing) {
      syncing = true
      try { await api.sync() } catch (e) { error.value = errMsg(e) } finally { syncing = false }
    }
  }, 1000)
})
onBeforeUnmount(() => clearInterval(timer))

function affordable(b: BuildingKey) {
  const c = cost(b, live.value.buildings[b] + 1)
  return RESOURCE_KEYS.every((k) => live.value.res[k] >= c[k])
}

async function doBuild(b: BuildingKey) {
  error.value = ''; busy.value = true
  try { await api.build({ building: b }) } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}

function fmtDur(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`
}
const fmt = (n: number) => Math.floor(n).toLocaleString('de-DE')
</script>

<template>
  <aside class="base">
    <h2>{{ colossus.name }}</h2>
    <p class="sub">
      <template v-if="belt">Im {{ belt.name }}: ×{{ BELT_BONUS }} {{ labels[belt.resource] }}</template>
      <template v-else>Im freien Raum</template>
    </p>

    <div class="res">
      <div v-for="k in RESOURCE_KEYS" :key="k" :class="['r', k]">
        <span class="n">{{ labels[k] }}</span>
        <span class="v" :class="{ full: live.res[k] >= cap }">{{ fmt(live.res[k]) }}</span>
        <span class="p">+{{ fmt(prod[k]) }}/h</span>
      </div>
      <div class="cap">Lager: {{ fmt(cap) }}</div>
    </div>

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
  </aside>
</template>

<style scoped>
.base { position: absolute; top: 70px; left: 12px; bottom: 50px; width: 300px; overflow-y: auto;
  color: #dfe7ff; font: 13px system-ui; background: rgba(8,12,28,0.82);
  border: 1px solid rgba(120,160,255,0.25); border-radius: 8px; padding: 12px; backdrop-filter: blur(6px); }
h2 { margin: 0; color: #ffd76a; letter-spacing: 1px; }
.sub { margin: 2px 0 10px; opacity: 0.8; }
.res { display: grid; gap: 4px; margin-bottom: 10px; }
.r { display: grid; grid-template-columns: 70px 1fr auto; gap: 6px; }
.v { font-weight: 600; text-align: right; }
.v.full { color: #ff8a8a; }
.p { opacity: 0.7; font-size: 12px; }
.cap { font-size: 12px; opacity: 0.6; }
.erz .n, span.erz { color: #e0a878; }
.kristall .n, span.kristall { color: #7fe3ff; }
.plasma .n, span.plasma { color: #ff8ae0; }
.queue { background: rgba(255,215,106,0.12); border: 1px solid rgba(255,215,106,0.4); border-radius: 6px; padding: 6px 8px; margin-bottom: 10px; }
.blist { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.blist li { background: rgba(30,40,80,0.45); border-radius: 6px; padding: 8px; }
.head { display: flex; justify-content: space-between; }
.lvl { opacity: 0.7; }
.desc { margin: 4px 0; opacity: 0.7; font-size: 12px; }
.cost { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; margin-bottom: 6px; }
.time { opacity: 0.8; }
button { width: 100%; background: #1a2348; color: #dfe7ff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 5px; cursor: pointer; }
button:disabled { opacity: 0.4; cursor: default; }
.err { color: #ff8a8a; }
@media (max-width: 700px) { .base { top: auto; left: 8px; right: 8px; width: auto; height: 45vh; bottom: 8px; } }
</style>
