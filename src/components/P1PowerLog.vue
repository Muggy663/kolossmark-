<script setup lang="ts">
// v0.105 p1: lokales Akku-Protokoll (nur Admin-Bereich und ?fps=1). Zeigt Messwerte dieses Tabs, nichts wird gesendet oder gespeichert.
import { computed, onBeforeUnmount, ref } from 'vue'
import { drainPerHour, getSamples, liveSample, onLog, sessionMs, type LogSample } from '../p1log'
import { perfLevel } from '../prefs'
import { saver } from '../powerSaver'

const list = ref<LogSample[]>(getSamples())
const live = ref<LogSample>(liveSample())
const session = ref(sessionMs())
function refresh() { list.value = getSamples(); live.value = liveSample(); session.value = sessionMs() }
const off = onLog(refresh)
const timer = window.setInterval(refresh, 5000)
onBeforeUnmount(() => { off(); window.clearInterval(timer) })

const maxFps = computed(() => Math.max(10, ...list.value.map((s) => s.fps)))
const drain = computed(() => drainPerHour(list.value))
function mins(ms: number) { const m = Math.floor(ms / 60_000); return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min` }
function pct(v: number | null) { return v == null ? 'k. A.' : `${Math.round(v * 100)} %` }
</script>

<template>
  <div class="p1log">
    <div class="row"><span>Bildrate jetzt</span><b>{{ live.fps }} /s</b></div>
    <div class="row"><span>Takte pro Minute</span><b>{{ live.tpm }}</b></div>
    <div class="row"><span>Sitzung</span><b>{{ mins(session) }}</b></div>
    <div class="row"><span>Akku</span><b>{{ pct(live.battery) }}<template v-if="live.charging"> (lädt)</template></b></div>
    <div class="row"><span>Verbrauch</span><b>{{ drain == null ? 'k. A.' : drain + ' Punkte/h' }}</b></div>
    <div class="row"><span>Stufe</span><b>{{ perfLevel }}<template v-if="saver"> · Sparmodus</template></b></div>
    <div class="bars" :title="'Bilder pro Sekunde, ein Balken pro Minute (letzte 60 min)'">
      <i v-for="s in list" :key="s.at" :style="{ height: Math.max(2, (s.fps / maxFps) * 100) + '%' }" />
      <small v-if="!list.length">Erster Messpunkt nach 1 min.</small>
    </div>
    <p class="hint">Nur lokal in diesem Tab. Kein Senden, kein Speichern.</p>
  </div>
</template>

<style scoped>
.p1log { display: grid; gap: 4px; font-size: 13px; }
.row { display: flex; justify-content: space-between; gap: 12px; }
.row span { opacity: .75; }
.bars { display: flex; align-items: flex-end; gap: 2px; height: 48px; padding: 4px; border-radius: 8px; background: rgba(255, 255, 255, .05); }
.bars i { flex: 1; min-width: 2px; background: #7dffb0; border-radius: 2px 2px 0 0; opacity: .85; }
.bars small { opacity: .6; }
.hint { margin: 0; font-size: 11px; opacity: .6; }
</style>
