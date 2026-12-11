<script setup lang="ts">
import { computed } from 'vue'
import { SHIP_KEYS, UNITS } from '../shared/units'
import type { Fleet } from '../shared/types'
import { fmt, fmtDur } from '../format'

const props = defineProps<{ fleets: Fleet[]; myId: string; now: number }>()
const own = computed(() => props.fleets.filter((f) => f.owner === props.myId).sort((a, b) => a.nextAt - b.nextAt))
const incoming = computed(() => props.fleets.filter((f) => f.target === props.myId && f.status === 'outbound'))

const shipsText = (f: Fleet) => SHIP_KEYS.filter((k) => f.ships[k]).map((k) => `${fmt(f.ships[k])}× ${UNITS[k].name}`).join(', ')
const lootText = (f: Fleet) => f.loot && (f.loot.erz + f.loot.kristall + f.loot.plasma) > 0
  ? `Beute: ${fmt(f.loot.erz)} Erz · ${fmt(f.loot.kristall)} Kristall · ${fmt(f.loot.plasma)} Plasma` : ''
</script>

<template>
  <div>
    <template v-if="incoming.length">
      <h4 class="warn">⚠ Angriffe auf dich</h4>
      <ul class="flist">
        <li v-for="f in incoming" :key="f.id" class="in">
          <strong>{{ f.ownerName }}</strong> greift an
          <div class="t">Einschlag in {{ fmtDur(f.arriveAt - now) }}</div>
          <div class="s">{{ shipsText(f) }}</div>
        </li>
      </ul>
    </template>

    <h4>Eigene Flotten ({{ own.length }}/5)</h4>
    <p v-if="!own.length" class="empty">Keine Flotte unterwegs. Klicke auf der Karte einen Koloss an, um ihn anzugreifen.</p>
    <ul class="flist">
      <li v-for="f in own" :key="f.id">
        <strong>{{ f.status === 'outbound' ? '→' : '←' }} {{ f.targetName }}</strong>
        <span class="tag">{{ f.status === 'outbound' ? 'Angriff' : 'Rückflug' }}</span>
        <div class="t">{{ f.status === 'outbound' ? 'Ankunft' : 'Heimkehr' }} in {{ fmtDur(f.nextAt - now) }}</div>
        <div class="s">{{ shipsText(f) }}</div>
        <div v-if="lootText(f)" class="l">{{ lootText(f) }}</div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
h4 { margin: 8px 0 6px; color: #9fb4ff; }
h4.warn { color: #ff6a6a; }
.empty { opacity: 0.6; font-size: 12px; }
.flist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.flist li { background: rgba(30,40,80,0.45); border-radius: 6px; padding: 8px; }
.flist li.in { background: rgba(120,20,30,0.45); border: 1px solid rgba(255,90,90,0.5); }
.tag { float: right; font-size: 11px; opacity: 0.7; }
.t { color: #ffd76a; margin-top: 2px; }
.s, .l { font-size: 12px; opacity: 0.8; margin-top: 2px; }
.l { color: #7dffb0; opacity: 1; }
</style>
