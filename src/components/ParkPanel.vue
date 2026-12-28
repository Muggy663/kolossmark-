<script setup lang="ts">
import { songSpeed } from '../shared/song'
// Flotte im freien All parken: Schiffe wählen, Punkt anfliegen, dort warten bis zum Rückruf.
import { computed, reactive, ref } from 'vue'
import { SHIP_KEYS, UNITS, emptyShips, fleetSpeed, type Ships, type ShipKey } from '../shared/units'
import { colossusPos, type Colossus, type Vec } from '../shared/world'
import { warpSpeed, type PlayerState } from '../shared/economy'
import { fleetSpeedMult } from '../shared/genome'
import { equipSpeed } from '../shared/equipment'
import { relicSpeed } from '../shared/relics'
import { herdSpeedMult } from '../shared/herds'
import { planToField } from '../shared/fields'
import { parkId } from '../shared/parking'
import { api, failMsg } from '../firebase'
import { fmtDur, fmtClock } from '../format'
import { toast } from '../toast'
import { sfx } from '../sound'
import { herdProjects, shareOfTotal } from '../away'
import ShipPercent from './ShipPercent.vue'
import FleetStats from './FleetStats.vue'

const props = defineProps<{ spot: Vec; home: Colossus; live: PlayerState; now: number }>()
const emit = defineEmits<{ launched: [] }>()
const pick = reactive<Ships>(emptyShips())
const rows = SHIP_KEYS as ShipKey[]
const sel = computed<Ships>(() => { const s = emptyShips(); for (const k of rows) s[k] = Math.max(0, Math.min(props.live.ships[k], Math.floor(pick[k] || 0))); return s })
const total = computed(() => rows.reduce((a, k) => a + sel.value[k], 0))
/** Fast die ganze Flotte weg: daheim bleibt der Koloss ungeschützt. */
const allGone = computed(() => { const have = rows.reduce((a, k) => a + props.live.ships[k], 0); return have > 0 && total.value >= have * 0.9 })
const sMult = computed(() => fleetSpeedMult(props.live.genes, false) * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern) * songSpeed(props.home, null, false, props.now))
const plan = computed(() => {
  const speed = fleetSpeed(sel.value) * sMult.value
  return speed ? planToField(colossusPos(props.home, props.now), props.now, speed, () => props.spot) : null
})
const hasShips = computed(() => rows.some((k) => props.live.ships[k] > 0))
const busy = ref(false)
const error = ref('')
function share(p: number) { for (const k of rows) pick[k] = shareOfTotal(props.live.ships[k], k, p) }
async function go() {
  busy.value = true; error.value = ''
  try {
    sfx('launch')
    await api.launchFleet({ target: parkId(props.spot), ships: { ...sel.value }, mission: 'defend' })
    toast('⚓ Flotte fliegt zum Parkpunkt', plan.value ? `Ankunft ${fmtClock(plan.value.arriveAt)}` : '', 'success', 3500)
    for (const k of rows) pick[k] = 0
    emit('launched')
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="park">
    <p class="info">{{ $t('Die Flotte wartet hier bis zum Rückruf, höchstens 24 Stunden. Sie ist dort für andere nicht sichtbar und nimmt an keinem Kampf teil.') }}</p>
    <p v-if="!hasShips" class="hintline">{{ $t('So schaltest du es frei: Züchte in der Werft Schiffe, dann kannst du eine Flotte hier parken.') }}</p>
    <div v-for="k in rows" :key="k" class="row">
      <label>{{ $t(UNITS[k].name) }} <small>➤{{ UNITS[k].speed }}</small></label>
      <input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" inputmode="numeric" :aria-label="$t(UNITS[k].name)" />
      <span class="avail">/ {{ live.ships[k] }}</span>
    </div>
    <div class="quick"><ShipPercent :all-label="$t('Alle')" @pick="share" /></div>
    <FleetStats :ships="sel" :mult="sMult" />
    <p v-if="allGone" class="emptyhome">{{ $t('⚠ Du schickst fast alle Schiffe weg. Daheim fehlen sie bei einem Angriff.') }}</p>
    <p class="eta" v-if="plan && total">{{ $t(`Ankunft ${fmtClock(plan.arriveAt)} (${fmtDur(plan.arriveAt - now)})`) }} · {{ $t(`Rückruf spätestens ${fmtClock(plan.arriveAt + 24 * 3_600_000)}`) }}</p>
    <p v-else-if="total" class="err">{{ $t('Innerhalb von 48 h nicht erreichbar.') }}</p>
    <p v-if="hasShips && !total" class="hintline">{{ $t('Wähle Schiffe aus oder tippe auf einen Anteil.') }}</p>
    <button class="go" :disabled="busy || !plan || !total" @click="go">{{ $t('⚓ Hier parken') }}</button>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.park { display: grid; gap: 5px; margin-top: 8px; border-top: 1px solid rgba(120,160,255,0.2); padding-top: 8px; }
.info { margin: 0; font-size: 12px; }
.row { display: grid; grid-template-columns: 1fr 76px auto; gap: 6px; align-items: center; font-size: 12px; }
.row small { opacity: 0.6; } .row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 3px 5px; min-width: 0; }
.avail { opacity: 0.6; font-size: 11px; }
.quick { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.emptyhome { margin: 0; font-size: 12px; color: #ffd76a; padding: 6px 9px; border-radius: 10px; border: 1px solid rgba(255,215,106,0.35); background: rgba(60,50,20,0.25); }
.eta { margin: 0; font-size: 12px; color: var(--mint); }
.go { width: 100%; min-height: 44px; padding: 7px !important; }
.row input { min-height: 40px; }
.hintline { margin: 0; font-size: 12px; color: var(--gold); }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
