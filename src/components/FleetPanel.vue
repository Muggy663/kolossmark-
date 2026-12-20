<script setup lang="ts">
// Flotte auf der Sternenkarte angetippt: Informationen, bei eigenen Flotten Zurückrufen, bei fremden Späherdrohnen schicken.
import { computed, ref } from 'vue'
import { Swords, Radar, Orbit, ShieldPlus, Skull, Undo2, Eye } from 'lucide-vue-next'
import type { Fleet } from '../shared/types'
import type { Colossus } from '../shared/world'
import { colossusPos } from '../shared/world'
import { fleetPos } from '../shared/missions'
import { planToField } from '../shared/fields'
import { SHIP_KEYS, UNITS, fleetSpeed } from '../shared/units'
import { warpSpeed, type PlayerState } from '../shared/economy'
import { fleetSpeedMult } from '../shared/genome'
import { equipSpeed } from '../shared/equipment'
import { relicSpeed } from '../shared/relics'
import { herdSpeedMult } from '../shared/herds'
import { herdProjects } from '../away'
import { GOODS, GOOD_KEYS } from '../shared/frontier'
import { api, failMsg } from '../firebase'
import { fmt, fmtDur, fmtClock } from '../format'
import { sfx } from '../sound'
import { toast } from '../toast'
const props = defineProps<{ fleet: Fleet; home: Colossus; live: PlayerState; now: number; myId: string; colossi: Colossus[] }>()
const emit = defineEmits<{ done: [] }>()
const mine = computed(() => props.fleet.owner === props.myId)
const npc = computed(() => props.fleet.owner.startsWith('npc:'))
const ownerHome = computed(() => props.colossi.find((c) => c.id === props.fleet.owner) ?? null)
const mission = computed(() => {
  const f = props.fleet
  if (f.status === 'returning') return 'Rückflug'
  if (f.status === 'stationed') return f.targetKind === 'point' ? 'Geparkt im All' : 'Wache'
  return f.mission === 'scout' ? 'Spionage' : f.mission === 'expedition' ? 'Expedition' : f.mission === 'defend' ? 'Verstärkung' : f.mission === 'harvest' ? 'Einsammeln' : 'Angriff'
})
const icon = computed(() => (npc.value ? Skull : props.fleet.mission === 'scout' ? Radar : props.fleet.mission === 'expedition' ? Orbit : props.fleet.mission === 'defend' ? ShieldPlus : Swords))
const hostile = computed(() => !mine.value && props.fleet.target === props.myId && props.fleet.mission !== 'defend' && props.fleet.status === 'outbound')
const left = computed(() => Math.max(0, props.fleet.nextAt - props.now))
const progress = computed(() => {
  const f = props.fleet
  const start = f.status === 'returning' || f.status === 'stationed' ? f.arriveAt : f.launchAt
  return Math.min(1, Math.max(0, (props.now - start) / Math.max(1, f.nextAt - start)))
})
const timeLabel = computed(() => props.fleet.status === 'returning' ? 'Heimkehr in' : props.fleet.mission === 'expedition' ? 'Erkundung endet in' : hostile.value ? 'Einschlag in' : 'Ankunft in')
const shipsList = computed(() => SHIP_KEYS.filter((k) => (props.fleet.ships?.[k] ?? 0) > 0).map((k) => `${fmt(props.fleet.ships[k])}× ${UNITS[k].name}`))
const lootText = computed(() => {
  const f = props.fleet, p: string[] = []
  if (f.loot && f.loot.erz + f.loot.kristall + f.loot.plasma > 0) p.push(`${fmt(f.loot.erz)} Erz · ${fmt(f.loot.kristall)} Kristall · ${fmt(f.loot.plasma)} Plasma`)
  for (const g of GOOD_KEYS) if (f.goods?.[g]) p.push(`${GOODS[g].icon} ${f.goods[g]} ${GOODS[g].name}`)
  return p.join(' · ')
})
// Eigene Flotte zurückrufen
const busy = ref(false)
const error = ref('')
const confirm = ref(false)
async function recall() {
  if (props.fleet.status === 'outbound' && !confirm.value) { confirm.value = true; return }
  busy.value = true; error.value = ''
  try { await api.recallFleet({ fleetId: props.fleet.id }); sfx('launch'); toast('Flotte zurückgerufen', props.fleet.targetName, 'info', 2500); emit('done') } catch (e) { error.value = failMsg(e) } finally { busy.value = false; confirm.value = false }
}
const canRecall = computed(() => mine.value && props.fleet.status !== 'returning')
// Fremde Flotte: Späherdrohnen schicken
const drones = ref(1)
const have = computed(() => props.live.ships.spaeher ?? 0)
const n = computed(() => Math.max(0, Math.min(have.value, Math.floor(drones.value || 0))))
const plan = computed(() => {
  if (!n.value || mine.value || props.fleet.status === 'stationed') return null
  const sMult = fleetSpeedMult(props.live.genes, true) * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern)
  const speed = fleetSpeed({ spaeher: n.value } as never) * sMult
  const f = props.fleet
  const p = planToField(colossusPos(props.home, props.now), props.now, speed, (t) => fleetPos(f, ownerHome.value, t).pos)
  return p
})
const reachable = computed(() => !!plan.value && plan.value.arriveAt <= props.fleet.nextAt - 20_000)
const hidden = computed(() => fleetPos(props.fleet, ownerHome.value, props.now).hidden === true)
async function spy() {
  busy.value = true; error.value = ''
  try {
    sfx('launch')
    await api.launchFleet({ target: 'fl-' + props.fleet.id, ships: { spaeher: n.value }, mission: 'scout' })
    toast('🛰 Drohnen unterwegs', `Ziel: ${props.fleet.ownerName}${plan.value ? ` · Ankunft ${fmtClock(plan.value.arriveAt)}` : ''}`, 'success', 3500)
    emit('done')
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>
<template>
  <div class="fp">
    <h3><component :is="icon" :size="18" /> {{ mine ? 'Deine Flotte' : npc ? 'Piratenflotte' : 'Flotte von ' + fleet.ownerName }}</h3>
    <p class="tags">
      <span :class="['tag', { red: hostile, mint: mine }]">{{ mission }}</span>
      <span v-if="hostile" class="tag red">Greift dich an</span>
      <span v-if="fleet.sonar" class="tag">vom Sonar erfasst</span>
      <span v-if="fleet.hero" class="tag">mit Kommandant</span>
    </p>
    <p class="route"><b>{{ fleet.targetName }}</b></p>
    <p v-if="left > 0 && fleet.status !== 'stationed'" class="eta">{{ timeLabel }} <b>{{ fmtDur(left) }}</b> · {{ fmtClock(fleet.nextAt) }}</p>
    <div v-if="fleet.status !== 'stationed'" class="bar"><i :style="{ width: progress * 100 + '%' }" /></div>
    <template v-if="!fleet.sonar && shipsList.length">
      <h4>Schiffe</h4>
      <ul class="ships"><li v-for="s in shipsList" :key="s">{{ s }}</li></ul>
    </template>
    <p v-else-if="fleet.sonar" class="muted">Das Sonar zeigt nur etwa <b>{{ fmt(fleet.size ?? 0) }}</b> Schiffe. Mit Späherdrohnen erfährst du die genaue Flotte.</p>
    <p v-if="lootText" class="loot">📦 {{ lootText }}</p>

    <div v-if="canRecall" class="act">
      <button :class="['ghost', { danger: confirm }]" :disabled="busy" @click="recall"><Undo2 :size="15" /> {{ confirm ? 'Wirklich zurückrufen?' : 'Zurückrufen' }}</button>
    </div>

    <section v-if="!mine && fleet.status !== 'stationed'" class="spy">
      <h4><Eye :size="14" /> Ausspähen</h4>
      <template v-if="hidden"><p class="muted">Diese Flotte ist hinter dem Sprungtor und für Drohnen nicht erreichbar.</p></template>
      <template v-else-if="!have"><p class="muted">Du hast keine Späherdrohnen. Züchte welche in der Brutwerft.</p></template>
      <template v-else>
        <div class="row"><label>Späherdrohnen</label><input v-model.number="drones" type="number" min="1" :max="have" inputmode="numeric" /><span class="avail">/ {{ have }}</span></div>
        <p v-if="plan && reachable" class="eta">Ankunft {{ fmtClock(plan.arriveAt) }} ({{ fmtDur(plan.arriveAt - now) }})</p>
        <p v-else-if="n" class="miss">Die Flotte ist am Ziel, bevor die Drohnen sie erreichen. Nimm mehr oder schnellere Drohnen.</p>
        <button class="go" :disabled="busy || !n || !reachable" @click="spy"><Radar :size="15" /> Drohnen losschicken</button>
        <p class="muted">Die Drohnen vergehen nach dem Bericht. Er zeigt Schiffe, Beute und deine Siegchance.</p>
      </template>
    </section>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>
<style scoped>
.fp { display: grid; gap: 6px; }
h3 { display: flex; align-items: center; gap: 8px; margin: 0; padding-right: 30px; }
h4 { margin: 8px 0 2px; font-size: 12px; color: #9fb4ff; display: flex; align-items: center; gap: 5px; text-transform: uppercase; letter-spacing: 0.05em; }
.tags { display: flex; flex-wrap: wrap; gap: 5px; margin: 0; }
.tag { padding: 2px 9px; border-radius: 999px; font-size: 11px; border: 1px solid rgba(160,190,255,0.35); color: var(--muted); }
.tag.red { color: #ff9a9a; border-color: rgba(255,110,110,0.6); background: rgba(255,80,80,0.1); }
.tag.mint { color: var(--mint); border-color: rgba(125,255,176,0.5); }
.route { margin: 0; font-size: 13px; }
.eta { margin: 0; font-size: 12px; color: var(--mint); } .miss { margin: 0; font-size: 12px; color: #ffb0b0; }
.muted { margin: 0; font-size: 12px; color: var(--muted); line-height: 1.4; } .loot { margin: 0; font-size: 12px; color: var(--gold); }
.bar { height: 5px; border-radius: 3px; background: rgba(255,255,255,0.1); overflow: hidden; } .bar i { display: block; height: 100%; background: linear-gradient(90deg, #5fe3ff, #a98bff); }
.ships { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; font-size: 12.5px; }
.act { display: flex; gap: 8px; margin-top: 4px; }
.ghost { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px !important; border-radius: 12px !important; } .ghost.danger { border-color: #ff6a6a !important; color: #ffb0b0; }
.spy { display: grid; gap: 6px; margin-top: 6px; padding-top: 8px; border-top: 1px solid rgba(120,160,255,0.2); }
.row { display: grid; grid-template-columns: 1fr 76px auto; gap: 6px; align-items: center; font-size: 12px; }
.row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 4px 6px; min-width: 0; }
.avail { opacity: 0.6; font-size: 11px; }
.go { display: inline-flex; align-items: center; justify-content: center; gap: 6px; width: 100%; padding: 8px !important; border-radius: 12px !important; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
