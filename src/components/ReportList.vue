<script setup lang="ts">
import { computed, ref } from 'vue'
import type { Report } from '../shared/types'
import { api } from '../firebase'
import { marketLabel } from '../shared/market'
import { fragName } from '../shared/relics'
import { gameNow } from '../clock'
import { GOODS, GOOD_KEYS } from '../shared/frontier'
import { UNITS, SHIP_KEYS } from '../shared/units'
import { BUILDINGS } from '../shared/economy'
import { GENES } from '../shared/genome'
import { fmt, fmtClock, stardate } from '../format'
import { summarize } from '../shared/battleSummary'
import { ELITE, type EliteId } from '../shared/elite'

const props = defineProps<{ reports: Report[]; myName: string }>()
/** Bei Herdenangriffen zählt der eigene Anteil an der Beute. */
const myLoot = (r: Report) => r.joint?.find((j) => j.name === props.myName)?.loot ?? r.loot
defineEmits<{ open: [r: Report] }>()

const kind = (r: Report) => r.kind ?? 'battle'
// Löschen (einzeln oder alle); ältere als 48 h ausblenden
const hidden = ref(new Set<string>())
const deleting = ref('')
const confirmAll = ref(false)
const visible = computed(() => props.reports.filter((r) => !hidden.value.has(r.id) && r.createdAt > gameNow() - 48 * 3_600_000))
async function del(r: Report) {
  deleting.value = r.id
  try { await api.deleteReports({ id: r.id }); hidden.value = new Set([...hidden.value, r.id]) } catch { /* bleibt sichtbar */ } finally { deleting.value = '' }
}
async function delAll() {
  if (!confirmAll.value) { confirmAll.value = true; setTimeout(() => { confirmAll.value = false }, 3000); return }
  deleting.value = 'all'; confirmAll.value = false
  try { await api.deleteReports({ all: true }); hidden.value = new Set([...hidden.value, ...props.reports.map((r) => r.id)]) } catch { /* nichts */ } finally { deleting.value = '' }
}
function outcome(r: Report) {
  const iAttacked = r.attackerName === props.myName
  if (r.battle.winner === 'draw') return { text: 'Unentschieden', cls: 'draw' }
  const won = (r.battle.winner === 'attacker') === iAttacked
  return won ? { text: 'Sieg', cls: 'win' } : { text: 'Niederlage', cls: 'loss' }
}
/** Kurzfassung der Verluste beider Seiten für die Liste. */
function lossLine(r: Report) {
  const s = summarize(r, props.myName)
  return { me: s.me, foe: s.foe, known: s.known }
}
const goodsText = (g?: Report['goods']) => GOOD_KEYS.filter((k) => g?.[k]).map((k) => `${GOODS[k].icon} ${g![k]} ${GOODS[k].name}`).join(' · ')
const armyText = (a?: Record<string, number | undefined>) =>
  Object.entries(a ?? {}).filter(([, n]) => n).map(([k, n]) => `${fmt(n!)}× ${UNITS[k as keyof typeof UNITS].name}`).join(', ') || 'keine'
const shipsDiff = (r: Report) => {
  const o = r.outcome
  if (o?.kind === 'ships') return Object.entries(o.ships).map(([k, n]) => `+${n} ${UNITS[k as keyof typeof UNITS].name}`).join(', ')
  return ''
}
const keyName = (k?: string) => k ? marketLabel(k) : ''
const levelText = ['abgefangen', 'grob', 'gut', 'vollständig']
const levelHint = ['', 'Nur Rohstoffe sichtbar. Die Abwehr siehst du ab 3 Drohnen mehr, als das Ziel daheim hat.',
  'Rohstoffe und Abwehr sichtbar. Gebäude und Gene siehst du ab doppelt so vielen Drohnen wie das Ziel plus 6.']
</script>

<template>
  <div>
    <div v-if="visible.length" class="rtools"><span>📓 Logbuch · Sternzeit {{ stardate(Date.now()) }}. Berichte werden nach 48 h automatisch gelöscht.</span><button class="delall" :disabled="!!deleting" @click="delAll">{{ confirmAll ? 'Wirklich alle löschen?' : 'Alle löschen' }}</button></div>
    <p v-if="!visible.length" class="empty">Noch keine Berichte. Sie entstehen nach Kämpfen, Spionageflügen und Expeditionen.</p>
    <ul class="rlist">
      <li v-for="r in visible" :key="r.id" :class="kind(r)" @click="kind(r) === 'battle' && $emit('open', r)">
        <button class="del" title="Bericht löschen" :disabled="deleting === r.id" @click.stop="del(r)">✕</button>
        <!-- Kampf -->
        <template v-if="kind(r) === 'battle'">
          <div class="head">
            <span :class="['res', outcome(r).cls]">{{ r.pirates ? '☠ ' : '⚔ ' }}{{ outcome(r).text }}</span>
            <span class="time" :title="`Sternzeit ${stardate(r.createdAt)}`">{{ fmtClock(r.createdAt) }}</span>
          </div>
          <div>{{ r.attackerName }} → {{ r.defenderName }}</div>
          <div class="lossline">
            <span>{{ lossLine(r).known ? 'Du' : r.attackerName }}: <b class="lostc">−{{ fmt(lossLine(r).me.lost) }}</b> von {{ fmt(lossLine(r).me.before) }}</span>
            <span>{{ lossLine(r).known ? 'Gegner' : r.defenderName }}: <b class="lostc">−{{ fmt(lossLine(r).foe.lost) }}</b> von {{ fmt(lossLine(r).foe.before) }}</span>
          </div>
          <div v-if="r.joint" class="joint">⚔ Herdenangriff mit {{ r.joint.map((j) => j.name).join(', ') }}</div>
          <div v-if="myLoot(r).erz + myLoot(r).kristall + myLoot(r).plasma > 0" class="loot">
            {{ r.pirates ? 'Geraubt' : r.joint ? 'Dein Beuteanteil' : 'Beute' }} {{ fmt(myLoot(r).erz) }} / {{ fmt(myLoot(r).kristall) }} / {{ fmt(myLoot(r).plasma) }}
          </div>
          <div v-if="goodsText(r.goods)" class="goods">{{ goodsText(r.goods) }}</div>
          <div v-if="r.firstClear" class="fclear">🏆 Erster Sieg über Stufe {{ r.firstClear.level }}! Prämie: ⧗ {{ r.firstClear.chronit }} · ✴ {{ r.firstClear.splitter }}<template v-if="r.firstClear.perlen"> · ◉ {{ r.firstClear.perlen }}</template></div>
      <div v-if="r.wild && r.wild.repeat > 0" class="wnote">⚠ Stufe {{ r.wild.level }}: Wal war nach dem letzten Angriff heute stärker.</div>
      <div v-if="r.wild?.soft" class="wnote">Tageslimit erreicht: nur halbe Beute.</div>
          <div v-if="r.wild?.elite" class="wnote elite">★ Elite-Wal ({{ ELITE[r.wild.elite as EliteId]?.name ?? r.wild.elite }}): Mehrfache Beute und sicher ein Relikt-Fragment.</div>
      <div v-if="r.boss?.swarm" class="boss">☠ Welle {{ r.boss.wave }} des Mutterschiffs besiegt · +{{ r.boss.chronit }} ⧗ Chronit · die nächste Welle ist stärker</div>
          <div v-else-if="r.boss?.weekly" class="boss">🐋 Wochenwal: {{ r.boss.points ?? 0 }} Punkte<template v-if="r.boss.saved"> · {{ r.boss.saved }} Schiffe von der Strömung heimgetragen</template></div>
          <div v-else-if="r.boss" class="boss">
            <template v-if="r.boss.killed">🔥 URALTER ERLEGT! Dein Anteil: {{ ((r.boss.share ?? 0) * 100).toFixed(1) }} %</template>
            <template v-else>🔥 {{ fmt(r.boss.damage) }} Schaden · Urkoloss bei {{ (r.boss.healthAfter * 100).toFixed(1) }} %</template>
          </div>
          <div v-if="r.fragment" class="frag">🧩 Relikt-Fragment gefunden: {{ fragName(r.fragment) }}</div>
          <div v-if="r.repaired" class="heal">🩹 Heilnest repariert: {{ armyText(r.repaired) }}</div>
          <div class="play">▶ Kampf ansehen</div>
        </template>

        <!-- Spionage -->
        <template v-else-if="kind(r) === 'scout'">
          <div class="head"><span class="res scout">🛰 Spionage · {{ levelText[r.intel?.level ?? 0] }}</span><span class="time" :title="`Sternzeit ${stardate(r.createdAt)}`">{{ fmtClock(r.createdAt) }}</span></div>
          <div>{{ r.defenderName }} <small>({{ r.scouts }} Drohnen)</small></div>
          <template v-if="r.intel && r.intel.level > 0">
            <div v-if="r.intel.res" class="row">💰 {{ fmt(r.intel.res.erz) }} Erz · {{ fmt(r.intel.res.kristall) }} Kristall · {{ fmt(r.intel.res.plasma) }} Plasma</div>
            <div v-if="r.intel.loot" class="row" title="Nach Tresorkammer und Deflektorgitter, ein Sieg nimmt höchstens die Hälfte des Ungeschützten">Plünderbar höchstens: {{ fmt(r.intel.loot.erz) }} Erz · {{ fmt(r.intel.loot.kristall) }} Kristall · {{ fmt(r.intel.loot.plasma) }} Plasma</div>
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
          <div class="head"><span class="res warnx">👁 Spionage entdeckt</span><span class="time" :title="`Sternzeit ${stardate(r.createdAt)}`">{{ fmtClock(r.createdAt) }}</span></div>
          <div>{{ r.attackerName }} hat {{ r.scouts }} Drohnen geschickt{{ r.caught ? ' – abgefangen!' : '.' }}</div>
          <div class="hintsm">Eigene Späherdrohnen daheim stören fremde Spionage.</div>
        </template>

        <!-- Marktverkauf -->
        <template v-else-if="kind(r) === 'harvest'">
          <div class="head"><span class="res mkt">♻ Eingesammelt</span><span class="time" :title="`Sternzeit ${stardate(r.createdAt)}`">{{ fmtClock(r.createdAt) }}</span></div>
          <div>{{ r.defenderName }}</div>
          <div class="loot">{{ fmt(r.loot.erz) }} / {{ fmt(r.loot.kristall) }} / {{ fmt(r.loot.plasma) }}</div>
          <div v-if="goodsText(r.goods)" class="goods">{{ goodsText(r.goods) }}</div>
        </template>
        <template v-else-if="kind(r) === 'market'">
          <div class="head"><span class="res mkt">⚖ {{ r.text ? 'Spielermarkt' : 'Verkauft auf dem Markt' }}</span><span class="time" :title="`Sternzeit ${stardate(r.createdAt)}`">{{ fmtClock(r.createdAt) }}</span></div>
          <div v-if="r.text">{{ r.text }}</div>
          <template v-else>
          <div>{{ r.attackerName }} hat dein Angebot angenommen: {{ fmt(r.give?.amount ?? 0) }} {{ keyName(r.give?.key) }} gegen {{ fmt(r.want?.amount ?? 0) }} {{ keyName(r.want?.key) }}.</div>
          <div class="loot">Gutgeschrieben: {{ fmt(r.got ?? 0) }} {{ keyName(r.want?.key) }} (nach 5 % Gebühr)</div>
          </template>
        </template>
        <template v-else-if="kind(r) === 'blocked'">
          <div class="head"><span class="res warnx">⛔ Angriff abgebrochen</span><span class="time" :title="`Sternzeit ${stardate(r.createdAt)}`">{{ fmtClock(r.createdAt) }}</span></div>
          <div>{{ r.defenderName }}: {{ r.text }}</div>
        </template>
        <!-- Expedition -->
        <template v-else>
          <div class="head"><span class="res exp">🌌 Expedition ({{ r.hours }} h)</span><span class="time" :title="`Sternzeit ${stardate(r.createdAt)}`">{{ fmtClock(r.createdAt) }}</span></div>
          <div class="story">{{ r.text }}</div>
          <div v-if="r.outcome?.kind === 'res'" class="loot">+{{ fmt(r.outcome.res.erz) }} Erz · +{{ fmt(r.outcome.res.kristall) }} Kristall · +{{ fmt(r.outcome.res.plasma) }} Plasma</div>
          <div v-if="r.outcome?.kind === 'goods'" class="goods">{{ goodsText(r.outcome.goods) }}</div>
          <div v-if="shipsDiff(r)" class="loot">{{ shipsDiff(r) }}</div>
          <div v-if="r.fragment" class="frag">🧩 Relikt-Fragment gefunden: {{ fragName(r.fragment) }}</div>
          <div v-if="r.outcome?.kind === 'pirates'" class="lossx">Verluste: {{ Math.round(r.outcome.lostShare * 100) }} % der Flotte</div>
        </template>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.empty { opacity: 0.6; }
.rlist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.rtools { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--muted); margin-bottom: 6px; }
.delall { border-radius: 9px; padding: 4px 9px; font-size: 11.5px; color: #ffb0b0; border-color: rgba(255,106,106,0.45); }
.del { position: absolute; top: 6px; right: 6px; padding: 1px 6px !important; font-size: 11px; border-radius: 7px; opacity: 0.55; background: transparent; border-color: rgba(255,255,255,0.15); }
.del:hover { opacity: 1; color: #ffb0b0; }
.rlist li { position: relative; padding-right: 28px !important; }
.rlist li { background: rgba(30,40,80,0.45); border-radius: 8px; padding: 8px; font-size: 12.5px; border-left: 3px solid #3a4a8a; }
.rlist li.battle { cursor: pointer; border-left-color: #ffb36a; }
.rlist li.battle:hover { background: rgba(50,65,120,0.6); }
.rlist li.scout { border-left-color: #7fe3ff; }
.rlist li.scouted { border-left-color: #ff8a8a; }
.rlist li.expedition { border-left-color: #c9b6ff; background: linear-gradient(135deg, rgba(60,40,120,0.4), rgba(30,40,80,0.45)); }
.head { display: flex; justify-content: space-between; margin-bottom: 2px; }
.res { font-weight: 700; }
.win { color: #7dffb0; } .loss { color: #ff6a6a; } .draw { color: #ffd76a; }
.mkt { color: #ffe39a; }
.frag { color: #ffd76a; font-size: 12px; margin-top: 2px; }
.scout { color: #7fe3ff; } .warnx { color: #ff8a8a; } .exp { color: #c9b6ff; }
.time { opacity: 0.6; font-size: 11px; }
.loot { color: #7dffb0; }
.fclear { color: #ffd76a; font-weight: 600; }
.wnote { color: #ffb38a; font-size: 12px; }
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
.lossline { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 12px; margin-top: 2px; color: rgba(220,230,255,0.85); }
.lostc { color: #ff8a8a; }
</style>
