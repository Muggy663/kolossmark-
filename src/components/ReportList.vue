<script setup lang="ts">
import type { Report } from '../shared/types'
import { fmt, fmtClock } from '../format'

const props = defineProps<{ reports: Report[]; myName: string }>()
defineEmits<{ open: [r: Report] }>()

function outcome(r: Report) {
  const iAttacked = r.attackerName === props.myName
  if (r.battle.winner === 'draw') return { text: 'Unentschieden', cls: 'draw' }
  const won = (r.battle.winner === 'attacker') === iAttacked
  return won ? { text: 'Sieg', cls: 'win' } : { text: 'Niederlage', cls: 'loss' }
}
</script>

<template>
  <div>
    <p v-if="!reports.length" class="empty">Noch keine Kampfberichte.</p>
    <ul class="rlist">
      <li v-for="r in reports" :key="r.id" @click="$emit('open', r)">
        <div class="head">
          <span :class="['res', outcome(r).cls]">{{ outcome(r).text }}</span>
          <span class="time">{{ fmtClock(r.createdAt) }}</span>
        </div>
        <div>{{ r.attackerName }} → {{ r.defenderName }}</div>
        <div v-if="r.loot.erz + r.loot.kristall + r.loot.plasma > 0" class="loot">
          Beute {{ fmt(r.loot.erz) }} / {{ fmt(r.loot.kristall) }} / {{ fmt(r.loot.plasma) }}
        </div>
        <div v-if="r.boss" class="boss">
          <template v-if="r.boss.killed">🔥 URKOLOSS ERLEGT! Dein Anteil: {{ ((r.boss.share ?? 0) * 100).toFixed(1) }} %</template>
          <template v-else>🔥 {{ fmt(r.boss.damage) }} Schaden · Urkoloss bei {{ (r.boss.healthAfter * 100).toFixed(1) }} %</template>
        </div>
        <div class="play">▶ Kampf ansehen</div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.empty { opacity: 0.6; }
.rlist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.rlist li { background: rgba(30,40,80,0.45); border-radius: 6px; padding: 8px; cursor: pointer; }
.rlist li:hover { background: rgba(50,65,120,0.6); }
.head { display: flex; justify-content: space-between; }
.res { font-weight: 700; }
.win { color: #7dffb0; } .loss { color: #ff6a6a; } .draw { color: #ffd76a; }
.time { opacity: 0.6; font-size: 12px; }
.loot { font-size: 12px; color: #7dffb0; }
.play { font-size: 12px; color: #9fb4ff; margin-top: 3px; }
.boss { font-size: 12px; color: #ffb36a; margin-top: 2px; }
</style>
