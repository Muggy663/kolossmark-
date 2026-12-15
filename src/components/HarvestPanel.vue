<script setup lang="ts">
// Einsammeln an Trümmerfeldern und Kometen.
import { computed, reactive, ref } from 'vue'
import { SHIP_KEYS, UNITS, emptyShips, fleetCargo, fleetSpeed, type Ships, type ShipKey } from '../shared/units'
import { colossusPos, type Colossus, type Vec } from '../shared/world'
import { warpSpeed, type PlayerState } from '../shared/economy'
import { fleetSpeedMult, cargoMult } from '../shared/genome'
import { equipSpeed, equipCargo } from '../shared/equipment'
import { relicSpeed } from '../shared/relics'
import { herdSpeedMult } from '../shared/herds'
import { tractorCargo } from '../shared/economy'
import { planToField, cometAt, cometPos, fieldValue, harvest } from '../shared/fields'
import { api, errMsg, failMsg } from '../firebase'
import { fmt, fmtDur, fmtClock } from '../format'
import { toast } from '../toast'
import { sfx } from '../sound'
import { herdProjects, shareOfTotal } from '../away'
import ShipPercent from './ShipPercent.vue'
import HeroPicker from './HeroPicker.vue'
import { heroMult, type HeroKey } from '../shared/heroes'
import { myHeroes, busyHeroes } from '../heroStore'

export interface MapField { id: string; kind: 'debris' | 'comet'; name: string; pos: Vec; res: { erz: number; kristall: number; plasma: number }; splitter?: number; until: number }
const props = defineProps<{ field: MapField; home: Colossus; live: PlayerState; now: number }>()
const emit = defineEmits<{ launched: [] }>()
const pick = reactive<Ships>(emptyShips())
const rows = SHIP_KEYS.filter((k) => k !== 'spaeher') as ShipKey[]
const sel = computed<Ships>(() => { const s = emptyShips(); for (const k of rows) s[k] = Math.max(0, Math.min(props.live.ships[k], Math.floor(pick[k] || 0))); return s })
const hero = ref<HeroKey | ''>('')
const hxp = computed(() => hero.value ? myHeroes.value[hero.value]?.xp ?? 0 : 0)
const cMult = computed(() => cargoMult(props.live.genes) * equipCargo(props.live.equipment) * tractorCargo(props.live.buildings.traktor) * heroMult(hero.value || null, hero.value ? myHeroes.value[hero.value] : undefined, 'cargo'))
const cargo = computed(() => fleetCargo(sel.value, cMult.value))
const sMult = computed(() => fleetSpeedMult(props.live.genes, false) * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern) * heroMult(hero.value || null, hero.value ? myHeroes.value[hero.value] : undefined, 'speed'))
const plan = computed(() => {
  const speed = fleetSpeed(sel.value) * sMult.value
  if (!speed) return null
  const c = props.field.kind === 'comet' ? cometAt(props.now) : null
  const posAt = c ? (t: number) => cometPos(c, t) : () => props.field.pos
  const p = planToField(colossusPos(props.home, props.now), props.now, speed, posAt)
  return p && p.arriveAt <= props.field.until ? p : null
})
const got = computed(() => harvest(props.field.res, cargo.value))
const busy = ref(false)
const error = ref('')
function share(p: number) { for (const k of rows) pick[k] = shareOfTotal(props.live.ships[k], k, p) }
/** Nur so viele Frachter wie nötig. */
function fit() {
  for (const k of rows) pick[k] = 0
  const need = fieldValue(props.field.res), per = fleetCargo({ ...emptyShips(), frachter: 1 }, cMult.value)
  pick.frachter = Math.min(props.live.ships.frachter, Math.ceil(need / Math.max(1, per)))
}
async function go() {
  busy.value = true; error.value = ''
  try {
    sfx('launch')
    await api.launchFleet({ target: props.field.id, ships: { ...sel.value }, mission: 'harvest', ...(hero.value ? { hero: hero.value } : {}) })
    if (hero.value) { busyHeroes.value = [...busyHeroes.value, hero.value]; hero.value = '' }
    toast('♻ Sammler unterwegs', `${props.field.name} · Ankunft ${plan.value ? fmtClock(plan.value.arriveAt) : ''}`, 'success', 3500)
    for (const k of rows) pick[k] = 0
    emit('launched')
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="harv">
    <p class="info">{{ field.kind === 'comet' ? '☄ Ein Komet aus Eis und Kristall zieht durchs System.' : '♻ Trümmer eines Kampfes treiben hier.' }}
      Noch {{ fmtDur(field.until - now) }}.</p>
    <p class="res">Darin: {{ fmt(field.res.erz) }} Erz · {{ fmt(field.res.kristall) }} Kristall · {{ fmt(field.res.plasma) }} Plasma<template v-if="field.splitter"> · ✴ {{ field.splitter }}</template></p>
    <div v-for="k in rows" :key="k" class="row">
      <label>{{ UNITS[k].name }} <small>➤{{ UNITS[k].speed }} · 📦{{ UNITS[k].cargo }}</small></label>
      <input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" inputmode="numeric" />
      <span class="avail">/ {{ live.ships[k] }}</span>
    </div>
    <div class="quick"><ShipPercent all-label="Alle" @pick="share" /><button type="button" class="fit" @click="fit">Passend (Frachtlarven)</button></div>
    <HeroPicker v-model="hero" />
    <p class="eta" v-if="plan">Laderaum {{ fmt(cargo) }} → bringt etwa {{ fmt(fieldValue(got)) }} heim · Ankunft {{ fmtClock(plan.arriveAt) }} ({{ fmtDur(plan.arriveAt - now) }})</p>
    <p v-else-if="cargo" class="miss">Mit diesem Tempo wäre das Feld weg, bevor du ankommst.</p>
    <button class="go" :disabled="busy || !plan || !cargo" @click="go">♻ Einsammeln</button>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.harv { display: grid; gap: 5px; margin-top: 8px; border-top: 1px solid rgba(120,160,255,0.2); padding-top: 8px; }
.info, .res { margin: 0; font-size: 12px; } .res { color: #9fe8ff; }
.row { display: grid; grid-template-columns: 1fr 76px auto; gap: 6px; align-items: center; font-size: 12px; }
.row small { opacity: 0.6; } .row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 3px 5px; min-width: 0; }
.avail { opacity: 0.6; font-size: 11px; }
.quick { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.fit { font-size: 11px; padding: 3px 8px !important; border-radius: 8px; }
.eta { margin: 0; font-size: 12px; color: var(--mint); } .miss { margin: 0; font-size: 12px; color: #ffb0b0; }
.go { width: 100%; padding: 7px !important; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
