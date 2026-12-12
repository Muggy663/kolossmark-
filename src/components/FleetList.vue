<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { SHIP_KEYS, UNITS, type Ships } from '../shared/units'
import type { Fleet } from '../shared/types'
import type { PlayerState } from '../shared/economy'
import { EXPEDITION_HOURS, GOODS, GOOD_KEYS } from '../shared/frontier'
import { api, errMsg } from '../firebase'
import { sfx } from '../sound'
import { fmt, fmtDur } from '../format'
import { totalHint } from '../away'

const props = defineProps<{ fleets: Fleet[]; myId: string; now: number; live: PlayerState }>()
const own = computed(() => props.fleets.filter((f) => f.owner === props.myId).sort((a, b) => a.nextAt - b.nextAt))
const incoming = computed(() => props.fleets.filter((f) => f.target === props.myId && f.status === 'outbound' && f.owner !== props.myId))

const shipsText = (f: Fleet) => SHIP_KEYS.filter((k) => f.ships[k]).map((k) => `${fmt(f.ships[k])}× ${UNITS[k].name}`).join(', ')
const lootText = (f: Fleet) => {
  const parts: string[] = []
  if (f.loot && f.loot.erz + f.loot.kristall + f.loot.plasma > 0) parts.push(`${fmt(f.loot.erz)} Erz · ${fmt(f.loot.kristall)} Kristall · ${fmt(f.loot.plasma)} Plasma`)
  for (const g of GOOD_KEYS) if (f.goods?.[g]) parts.push(`${GOODS[g].icon} ${f.goods[g]} ${GOODS[g].name}`)
  return parts.join(' · ')
}
const missionLabel = (f: Fleet) => f.status === 'returning' ? 'Rückflug' : f.mission === 'scout' ? 'Spionage' : f.mission === 'expedition' ? 'Expedition' : 'Angriff'

// Expedition
const showExp = ref(false)
const pick = reactive<Ships>({ jaeger: 0, frachter: 0, lanze: 0, spaeher: 0 })
const hours = ref(2)
const busy = ref(false)
const error = ref('')
const info = ref('')
async function launchExp() {
  busy.value = true; error.value = ''; info.value = ''
  try {
    const ships: Record<string, number> = {}
    for (const k of SHIP_KEYS) ships[k] = Math.max(0, Math.min(props.live.ships[k], Math.floor(pick[k] || 0)))
    sfx('launch')
    await api.launchFleet({ ships, mission: 'expedition', hours: hours.value })
    info.value = '🌌 Die Flotte bricht in die Leere auf!'
    for (const k of SHIP_KEYS) pick[k] = 0
    showExp.value = false
  } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div>
    <template v-if="incoming.length">
      <h4 class="warn">⚠ Angriffe auf dich</h4>
      <ul class="flist">
        <li v-for="f in incoming" :key="f.id" :class="['in', { pir: f.owner.startsWith('npc:') }]">
          <strong>{{ f.owner.startsWith('npc:') ? '☠ ' : '' }}{{ f.ownerName }}</strong> {{ f.mission === 'scout' ? 'späht dich aus' : 'greift an' }}
          <div class="t">Einschlag in {{ fmtDur(f.arriveAt - now) }}</div>
          <div class="s">{{ shipsText(f) }}</div>
          <div v-if="f.owner.startsWith('npc:')" class="tip">Tipp: Stacheltürme züchten oder Schiffe daheim behalten. Besiegte Piraten bringen Kopfgeld und 🔮 Leerenperlen.</div>
        </li>
      </ul>
    </template>

    <div class="exp">
      <button class="expbtn" @click="showExp = !showExp">🌌 Expedition in die Leere {{ showExp ? '▾' : '▸' }}</button>
      <div v-if="showExp" class="expform">
        <p class="hint">Schicke Schiffe über die Bahnen hinaus. Mögliche Funde: Rohstoffe, Sternensplitter, Leerenperlen, verwaiste Schiffe –
          aber auch Piraten oder Gravitationsstrudel. Längere Reisen bringen mehr, sind aber riskanter.</p>
        <div v-for="k in SHIP_KEYS" :key="k" class="row">
          <label>{{ UNITS[k].name }} <small style="opacity:.5">➤{{ UNITS[k].speed }}</small></label>
          <input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" />
          <span class="avail">/ {{ live.ships[k] }} <small>{{ totalHint(live.ships[k], k) }}</small></span>
        </div>
        <div class="hours">
          <button v-for="h in EXPEDITION_HOURS" :key="h" :class="{ on: hours === h }" @click="hours = h">{{ h }} h</button>
        </div>
        <button class="go" :disabled="busy" @click="launchExp">Aufbrechen</button>
      </div>
      <p v-if="error" class="err">{{ error }}</p>
      <p v-if="info" class="ok">{{ info }}</p>
    </div>

    <h4>Eigene Flotten ({{ own.length }}/5)</h4>
    <p v-if="!own.length" class="empty">Keine Flotte unterwegs. Klicke auf der Karte einen Koloss an, um ihn anzugreifen oder auszuspionieren.</p>
    <ul class="flist">
      <li v-for="f in own" :key="f.id" :class="f.mission ?? 'attack'">
        <strong>{{ f.status === 'outbound' ? '→' : '←' }} {{ f.targetName }}</strong>
        <span class="tag">{{ missionLabel(f) }}</span>
        <div class="t">{{ f.status === 'outbound' ? (f.mission === 'expedition' ? 'Erkundet noch' : 'Ankunft in') : 'Heimkehr in' }} {{ fmtDur(f.nextAt - now) }}</div>
        <div class="s">{{ shipsText(f) }} · <span class="spd">➤ {{ Math.round(f.speed) }} E/h</span></div>
        <div v-if="lootText(f)" class="l">{{ lootText(f) }}</div>
        <div v-if="f.mission === 'scout'" class="sc">{{ f.status === 'outbound'
          ? 'Nach der Ankunft erscheint der Bericht unter „Berichte“. Nicht abgefangene Drohnen fliegen zurück.'
          : 'Bericht liegt vor (Tab „Berichte“). Die Drohnen kehren heim.' }}</div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
h4 { margin: 8px 0 6px; color: #9fb4ff; }
h4.warn { color: #ff6a6a; }
.empty { opacity: 0.6; font-size: 12px; }
.flist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.flist li { background: rgba(30,40,80,0.45); border-radius: 8px; padding: 8px; border-left: 3px solid #ffb36a; }
.flist li.scout { border-left-color: #7fe3ff; }
.flist li.expedition { border-left-color: #c9b6ff; }
.flist li.in { background: rgba(120,20,30,0.45); border: 1px solid rgba(255,90,90,0.5); }
.flist li.in.pir { background: linear-gradient(135deg, rgba(120,20,90,0.5), rgba(60,10,40,0.5)); border-color: #ff3ad0; }
.tag { float: right; font-size: 11px; opacity: 0.7; }
.t { color: #ffd76a; margin-top: 2px; }
.s, .l, .tip { font-size: 12px; opacity: 0.8; margin-top: 2px; }
.l { color: #7dffb0; opacity: 1; }
.tip { color: #ffc4f0; }
.sc { font-size: 11px; color: #9fe8ff; opacity: 0.85; margin-top: 2px; }
.spd { color: #9fe8ff; }
.exp { margin: 8px 0; }
.expbtn { width: 100%; border-color: #c9b6ff !important; color: #e0d4ff !important; background: linear-gradient(90deg, rgba(80,50,160,0.5), rgba(20,30,70,0.5)) !important; padding: 7px !important; }
.expform { display: grid; gap: 5px; margin-top: 6px; background: rgba(60,40,120,0.2); border-radius: 8px; padding: 8px; }
.hint { margin: 0; font-size: 11px; opacity: 0.75; }
.row { display: grid; grid-template-columns: 1fr 64px auto; gap: 6px; align-items: center; font-size: 12px; }
.row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 3px; width: 100%; box-sizing: border-box; }
.avail { opacity: 0.6; }
.hours { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
.hours button.on { border-color: #c9b6ff !important; color: #e0d4ff !important; }
.go { border-color: #c9b6ff !important; }
.err { color: #ff8a8a; font-size: 12px; } .ok { color: #7dffb0; font-size: 12px; }
</style>
