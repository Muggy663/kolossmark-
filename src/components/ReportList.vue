<script setup lang="ts">
import type { Report } from '../shared/types'
import { GOODS, GOOD_KEYS } from '../shared/frontier'
import { UNITS, SHIP_KEYS } from '../shared/units'
import { BUILDINGS } from '../shared/economy'
import { GENES } from '../shared/genome'
import { fmt, fmtClock } from '../format'

const props = defineProps<{ reports: Report[]; myName: string }>()
defineEmits<{ open: [r: Report] }>()

const kind = (r: Report) => r.kind ?? 'battle'
function outcome(r: Report) {
  const iAttacked = r.attackerName === props.myName
  if (r.battle.winner === 'draw') return { text: 'Unentschieden', cls: 'draw' }
  const won = (r.battle.winner === 'attacker') === iAttacked
  return won ? { text: 'Sieg', cls: 'win' } : { text: 'Niederlage', cls: 'loss' }
}
const goodsText = (g?: Report['goods']) => GOOD_KEYS.filter((k) => g?.[k]).map((k) => `${GOODS[k].icon} ${g![k]} ${GOODS[k].name}`).join(' · ')
const armyText = (a?: Record<string, number | undefined>) =>
  Object.entries(a ?? {}).filter(([, n]) => n).map(([k, n]) => `${fmt(n!)}× ${UNITS[k as keyof typeof UNITS].name}`).join(', ') || 'keine'
const shipsDiff = (r: Report) => {
  const o = r.outcome
  if (o?.kind === 'ships') return Object.entries(o.ships).map(([k, n]) => `+${n} ${UNITS[k as keyof typeof UNITS].name}`).join(', ')
  return ''
}
const levelText = ['abgefangen', 'grob', 'gut', 'vollständig']
const levelHint = ['', 'Nur Rohstoffe sichtbar. Die Abwehr siehst du ab 3 Drohnen mehr, als das Ziel daheim hat.',
  'Rohstoffe und Abwehr sichtbar. Gebäude und Gene siehst du ab doppelt so vielen Drohnen wie das Ziel plus 6.']
</script>

<template>
  <div>
    <p v-if="!reports.length" class="empty">Noch keine Berichte.</p>
    <ul class="rlist">
      <li v-for="r in reports" :key="r.id" :class="kind(r)" @click="kind(r) === 'battle' && $emit('open', r)">
        <!-- Kampf -->
        <template v-if="kind(r) === 'battle'">
          <div class="head">
            <span :class="['res', outcome(r).cls]">{{ r.pirates ? '☠ ' : '⚔ ' }}{{ outcome(r).text }}</span>
            <span class="time">{{ fmtClock(r.createdAt) }}</span>
          </div>
          <div>{{ r.attackerName }} → {{ r.defenderName }}</div>
          <div v-if="r.loot.erz + r.loot.kristall + r.loot.plasma > 0" class="loot">
            {{ r.pirates ? 'Geraubt' : 'Beute' }} {{ fmt(r.loot.erz) }} / {{ fmt(r.loot.kristall) }} / {{ fmt(r.loot.plasma) }}
          </div>
          <div v-if="goodsText(r.goods)" class="goods">{{ goodsText(r.goods) }}</div>
          <div v-if="r.boss?.swarm" class="boss">☠ Welle {{ r.boss.wave }} des Mutterschiffs besiegt · +{{ r.boss.chronit }} ⧗ Chronit · die nächste Welle ist stärker</div>
          <div v-else-if="r.boss" class="boss">
            <template v-if="r.boss.killed">🔥 URKOLOSS ERLEGT! Dein Anteil: {{ ((r.boss.share ?? 0) * 100).toFixed(1) }} %</template>
            <template v-else>🔥 {{ fmt(r.boss.damage) }} Schaden · Urkoloss bei {{ (r.boss.healthAfter * 100).toFixed(1) }} %</template>
          </div>
          <div v-if="r.repaired" class="heal">🩹 Heilnest repariert: {{ armyText(r.repaired) }}</div>
          <div class="play">▶ Kampf ansehen</div>
        </template>

        <!-- Spionage -->
        <template v-else-if="kind(r) === 'scout'">
          <div class="head"><span class="res scout">🛰 Spionage · {{ levelText[r.intel?.level ?? 0] }}</span><span class="time">{{ fmtClock(r.createdAt) }}</span></div>
          <div>{{ r.defenderName }} <small>({{ r.scouts }} Drohnen)</small></div>
          <template v-if="r.intel && r.intel.level > 0">
            <div v-if="r.intel.res" class="row">💰 {{ fmt(r.intel.res.erz) }} Erz · {{ fmt(r.intel.res.kristall) }} Kristall · {{ fmt(r.intel.res.plasma) }} Plasma</div>
            <div v-if="goodsText(r.intel.goods)" class="row">{{ goodsText(r.intel.goods) }}</div>
            <div v-if="r.intel.army" class="row">🛡 {{ armyText(r.intel.army) }}</div>
            <div v-if="r.intel.buildings" class="row">🏗 {{ Object.entries(r.intel.buildings).filter(([, l]) => l).map(([k, l]) => `${BUILDINGS[k as keyof typeof BUILDINGS]?.name ?? k} ${l}`).join(', ') }}</div>
            <div v-if="r.intel.genes" class="row">🧬 {{ Object.entries(r.intel.genes).filter(([, l]) => l).map(([k, l]) => `${GENES[k as keyof typeof GENES]?.name ?? k} ${l}`).join(', ') || 'keine Gene' }}</div>
            <div v-if="r.intel.winChance != null" class="chance">Siegchance mit deiner Flotte daheim: <strong>{{ Math.round(r.intel.winChance * 100) }} %</strong></div>
            <div v-if="(r.intel.level ?? 0) < 3" class="hintsm">{{ levelHint[r.intel.level] }}</div>
            <div class="back">✦ Die Drohnen haben ihre Daten gesendet und sind danach vergangen (Einwegsonden).</div>
          </template>
          <div v-else class="lossx">Abgefangen: Das Ziel hat mindestens doppelt so viele Späherdrohnen oder liegt im Tarnnebel. Deine {{ r.scouts }} Drohnen sind verloren. Schicke beim nächsten Mal mehr.</div>
        </template>

        <!-- Ausspioniert worden -->
        <template v-else-if="kind(r) === 'scouted'">
          <div class="head"><span class="res warnx">👁 Spionage entdeckt</span><span class="time">{{ fmtClock(r.createdAt) }}</span></div>
          <div>{{ r.attackerName }} hat {{ r.scouts }} Drohnen geschickt{{ r.caught ? ' – abgefangen!' : '.' }}</div>
          <div class="hintsm">Eigene Späherdrohnen daheim stören fremde Spionage.</div>
        </template>

        <!-- Expedition -->
        <template v-else>
          <div class="head"><span class="res exp">🌌 Expedition ({{ r.hours }} h)</span><span class="time">{{ fmtClock(r.createdAt) }}</span></div>
          <div class="story">{{ r.text }}</div>
          <div v-if="r.outcome?.kind === 'res'" class="loot">+{{ fmt(r.outcome.res.erz) }} Erz · +{{ fmt(r.outcome.res.kristall) }} Kristall · +{{ fmt(r.outcome.res.plasma) }} Plasma</div>
          <div v-if="r.outcome?.kind === 'goods'" class="goods">{{ goodsText(r.outcome.goods) }}</div>
          <div v-if="shipsDiff(r)" class="loot">{{ shipsDiff(r) }}</div>
          <div v-if="r.outcome?.kind === 'pirates'" class="lossx">Verluste: {{ Math.round(r.outcome.lostShare * 100) }} % der Flotte</div>
        </template>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.empty { opacity: 0.6; }
.rlist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.rlist li { background: rgba(30,40,80,0.45); border-radius: 8px; padding: 8px; font-size: 12.5px; border-left: 3px solid #3a4a8a; }
.rlist li.battle { cursor: pointer; border-left-color: #ffb36a; }
.rlist li.battle:hover { background: rgba(50,65,120,0.6); }
.rlist li.scout { border-left-color: #7fe3ff; }
.rlist li.scouted { border-left-color: #ff8a8a; }
.rlist li.expedition { border-left-color: #c9b6ff; background: linear-gradient(135deg, rgba(60,40,120,0.4), rgba(30,40,80,0.45)); }
.head { display: flex; justify-content: space-between; margin-bottom: 2px; }
.res { font-weight: 700; }
.win { color: #7dffb0; } .loss { color: #ff6a6a; } .draw { color: #ffd76a; }
.scout { color: #7fe3ff; } .warnx { color: #ff8a8a; } .exp { color: #c9b6ff; }
.time { opacity: 0.6; font-size: 11px; }
.loot { color: #7dffb0; }
.goods { color: #e0d4ff; }
.row { opacity: 0.9; margin-top: 2px; }
.chance { margin-top: 3px; color: #ffd76a; }
.story { font-style: italic; opacity: 0.9; }
.lossx { color: #ff8a8a; }
.hintsm { font-size: 11px; opacity: 0.6; margin-top: 2px; }
.back { font-size: 11px; color: #7dffb0; opacity: 0.8; margin-top: 2px; }
.play { font-size: 12px; color: #9fb4ff; margin-top: 3px; }
.boss { color: #ffb36a; margin-top: 2px; }
.heal { color: #7dffb0; font-size: 12px; margin-top: 2px; }
small { opacity: 0.6; }
</style>
