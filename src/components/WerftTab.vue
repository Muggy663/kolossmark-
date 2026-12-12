<script setup lang="ts">
import { reactive, ref } from 'vue'
import { UNITS, SHIP_KEYS, DEFENSE_KEYS, MAX_ORDER, unitTime, type UnitKey, type ShipKey } from '../shared/units'
import { RESOURCE_KEYS, WORLD_SPEED, speedCost, refundShare, type PlayerState } from '../shared/economy'
import QueueActions from './QueueActions.vue'
import TipBox from './TipBox.vue'
import { toast } from '../toast'
import { breedMult } from '../shared/genome'
import { api, errMsg } from '../firebase'
import { RES_LABEL, fmt, fmtDur } from '../format'
import { totalHint, herdProjects } from '../away'
import { herdBreedMult } from '../shared/herds'
import { eventBreedMult } from '../shared/events'

const props = defineProps<{ live: PlayerState; now: number }>()

const amount = reactive<Record<string, number>>({})
const busy = ref(false)
const error = ref('')

function maxAffordable(k: UnitKey) {
  const c = UNITS[k].cost
  let m = MAX_ORDER
  for (const r of RESOURCE_KEYS) if (c[r] > 0) m = Math.min(m, Math.floor(props.live.res[r] / c[r]))
  return Math.max(0, m)
}

async function order(k: UnitKey) {
  const n = Math.floor(amount[k] || 1)
  error.value = ''; busy.value = true
  try {
    await api.buildUnits({ unit: k, count: n }); amount[k] = 1
    toast(`🥚 ${n}× ${UNITS[k].name} in der Brut`, 'Die Zucht hat begonnen.', 'success', 2500)
  }
  catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}

const owned = (k: UnitKey) => UNITS[k].kind === 'ship'
  ? props.live.ships[k as keyof PlayerState['ships']]
  : props.live.defense[k as keyof PlayerState['defense']]

function queueEta(i: number) {
  const o = props.live.unitQueue[i]
  return o.startAt + o.count * o.unitMs - props.now
}
</script>

<template>
  <div>
    <p v-if="live.buildings.werft === 0" class="note">
      Baue zuerst eine <strong>Brutwerft</strong> (Tab „Bauen“), um Schiffe und Türme zu züchten.
    </p>

    <div v-if="live.unitQueue.length" class="queue">
      <div v-for="(o, i) in live.unitQueue" :key="i + ':' + o.startAt" class="qrow">
        <span>{{ o.count }}× {{ UNITS[o.key].name }} · fertig in <strong>{{ fmtDur(queueEta(i)) }}</strong></span>
        <QueueActions kind="units" :index="i" :speed="i === 0" :cost="i === 0 ? speedCost(live, 'units', now) : 0" :chronit="live.chronit" :refund="refundShare(live, 'units', i, now)" />
      </div>
    </div>

    <template v-for="group in [{ t: 'Schiffe', keys: SHIP_KEYS }, { t: 'Türme', keys: DEFENSE_KEYS }]" :key="group.t">
      <h4>{{ group.t }}</h4>
      <ul class="ulist">
        <li v-for="k in group.keys" :key="k" :class="{ locked: live.buildings.werft < UNITS[k].werft }">
          <div class="head">
            <strong>{{ UNITS[k].name }}</strong>
            <span class="own">{{ fmt(owned(k)) }} vorhanden <small v-if="UNITS[k].kind === 'ship'">{{ totalHint(owned(k), k as ShipKey) }}</small></span>
          </div>
          <p class="desc">{{ UNITS[k].desc }}</p>
          <p class="stats">
            ⚔ {{ UNITS[k].attack }} · ♥ {{ UNITS[k].hull }} · ◈ {{ UNITS[k].shield }}
            <template v-if="UNITS[k].speed"> · <b class="spd">➤ {{ UNITS[k].speed }} E/h</b> · ▣ {{ UNITS[k].cargo }}</template>
          </p>
          <div class="cost">
            <template v-for="r in RESOURCE_KEYS" :key="r">
              <span v-if="UNITS[k].cost[r]" :class="r">{{ RES_LABEL[r] }} {{ fmt(UNITS[k].cost[r]) }}</span>
            </template>
            <span>⏱ {{ fmtDur(unitTime(k, Math.max(1, live.buildings.werft), WORLD_SPEED) * breedMult(live.genes) * herdBreedMult(herdProjects) * eventBreedMult(now)) }}</span>
          </div>
          <p v-if="live.buildings.werft < UNITS[k].werft" class="req">Benötigt Brutwerft Stufe {{ UNITS[k].werft }}</p>
          <div v-else class="row">
            <input v-model.number="amount[k]" type="number" min="1" :max="MAX_ORDER" placeholder="1" />
            <button class="mini" @click="amount[k] = Math.max(1, maxAffordable(k))">max {{ maxAffordable(k) }}</button>
            <button :disabled="busy || maxAffordable(k) < 1" @click="order(k)">Züchten</button>
          </div>
        </li>
      </ul>
    </template>
    <p v-if="error" class="err">{{ error }}</p>
    <TipBox id="zucht" title="Schneller züchten">
      <li><b>Brutwerft ausbauen:</b> jede Stufe beschleunigt die Zucht und schaltet stärkere Einheiten frei.</li>
      <li>Gen <b>Brutinstinkt</b> (Genom): −8 % Zuchtzeit je Stufe.</li>
      <li>Herdenprojekt <b>Brutverbund</b>: −4 % je Stufe für alle Mitglieder.</li>
      <li>Ereignis <b>Brutzeit</b> (dienstags): −25 % Zuchtzeit.</li>
      <li>Mit <b>⧗ Chronit</b> den ersten Auftrag sofort fertigstellen.</li>
      <li>Bis zu 5 Aufträge reihen sich hintereinander – vor dem Schlafen die Warteschlange füllen.</li>
    </TipBox>
  </div>
</template>

<style scoped>
h4 { margin: 12px 0 6px; color: #9fb4ff; font-weight: 600; letter-spacing: 1px; }
.note { background: rgba(120,160,255,0.1); border-radius: 6px; padding: 8px; }
.queue { background: rgba(255,215,106,0.12); border: 1px solid rgba(255,215,106,0.4); border-radius: 8px; padding: 6px 8px; display: grid; gap: 6px; }
.qrow { display: grid; } .qrow .qa { margin-top: 2px; }
.ulist { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.ulist li { background: rgba(30,40,80,0.45); border-radius: 6px; padding: 8px; }
.ulist li.locked { opacity: 0.55; }
.head { display: flex; justify-content: space-between; }
.own { opacity: 0.75; }
.desc, .stats { margin: 3px 0; font-size: 12px; opacity: 0.75; }
.cost { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; margin-bottom: 6px; }
.erz { color: #e0a878; } .kristall { color: #7fe3ff; } .plasma { color: #ff8ae0; }
.spd { color: #9fe8ff; font-weight: 600; }
.req { margin: 0; font-size: 12px; color: #ffb38a; }
.row { display: flex; gap: 6px; }
.row input { width: 70px; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 4px; }
.row button { flex: 1; }
.row .mini { flex: 0 0 auto; font-size: 11px; }
.err { color: #ff8a8a; }
/* ───── Look 2030 ───── */
h4 { font-family: var(--display); }
.queue { border-radius: 14px; padding: 9px 11px; background: linear-gradient(135deg, rgba(127,227,255,0.14), rgba(169,155,255,0.1)); border: 1px solid rgba(127,227,255,0.45); box-shadow: 0 0 22px rgba(127,227,255,0.12); }
.ulist { gap: 8px; }
.ulist li { position: relative; border-radius: 14px; padding: 10px 11px 11px 13px; background: linear-gradient(160deg, rgba(28,36,78,0.55), rgba(10,14,34,0.55)); border: 1px solid rgba(150,180,255,0.12); transition: border-color .3s cubic-bezier(.2,.8,.3,1); }
.ulist li::before { content: ''; position: absolute; left: 0; top: 12px; bottom: 12px; width: 3px; border-radius: 0 3px 3px 0; background: var(--acc, #7fe3ff); box-shadow: 0 0 10px var(--acc, #7fe3ff); opacity: 0.8; }
.ulist li:hover { border-color: rgba(170,200,255,0.35); }
.ulist li.active { border-color: rgba(127,227,255,0.6); }
.ulist li strong { font-family: var(--display); font-weight: 600; }
.ulist button { border-radius: 10px; padding: 7px; font-weight: 600; }
.ulist button:not(:disabled) { background: linear-gradient(100deg, rgba(127,227,255,0.22), rgba(169,155,255,0.22) 55%, rgba(255,155,230,0.2)); border-color: rgba(170,200,255,0.55); }.ulist li { --acc: #7fe3ff; }
.own { font-variant-numeric: tabular-nums; }
</style>
