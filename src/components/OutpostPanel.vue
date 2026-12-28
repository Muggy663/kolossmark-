<script setup lang="ts">
import { songSpeed } from '../shared/song'
// Außenposten in den Gürteln: Besatzung stationieren (eigene und Herde) oder fremde Außenposten angreifen.
import { computed, reactive, ref } from 'vue'
import { SHIP_KEYS, UNITS, emptyShips, fleetCargo, fleetSpeed, countUnits, type Ships, type ShipKey } from '../shared/units'
import { colossusPos, generateSystem, WORLD_SEED, type Colossus } from '../shared/world'
import { warpSpeed, tractorCargo, type PlayerState } from '../shared/economy'
import { fleetSpeedMult, cargoMult } from '../shared/genome'
import { equipSpeed, equipCargo } from '../shared/equipment'
import { relicSpeed } from '../shared/relics'
import { herdSpeedMult } from '../shared/herds'
import { planToField } from '../shared/fields'
import { outpostBaseDefense, outpostOutput, outpostCapStock, type OutpostPublic } from '../shared/outposts'
import type { Fleet } from '../shared/types'
import { api, failMsg } from '../firebase'
import { fmt, fmtDur, fmtClock } from '../format'
import { toast } from '../toast'
import { sfx } from '../sound'
import { herdProjects, shareOfTotal } from '../away'
import ShipPercent from './ShipPercent.vue'
import FleetStats from './FleetStats.vue'
import HeroPicker from './HeroPicker.vue'
import { heroMult, type HeroKey } from '../shared/heroes'
import { myHeroes, busyHeroes } from '../heroStore'
import { t } from '../i18n'

const props = defineProps<{ outpost: OutpostPublic; home: Colossus; live: PlayerState; now: number; mine: boolean; ally: boolean; garrison: Fleet[] }>()
const emit = defineEmits<{ launched: [] }>()
const sys = generateSystem(WORLD_SEED)
const belt = computed(() => sys.belts.find((b) => b.id === props.outpost.belt))
const resName = computed(() => t({ erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma' }[belt.value?.resource ?? 'erz']))
const friendly = computed(() => props.mine || props.ally)
const own = computed(() => props.live.outposts?.find((o) => o.belt === props.outpost.belt))
const base = computed(() => outpostBaseDefense(props.outpost.level).jaeger)

const pick = reactive<Ships>(emptyShips())
const rows = SHIP_KEYS.filter((k) => k !== 'spaeher') as ShipKey[]
const sel = computed<Ships>(() => { const s = emptyShips(); for (const k of rows) s[k] = Math.max(0, Math.min(props.live.ships[k], Math.floor(pick[k] || 0))); return s })
const hero = ref<HeroKey | ''>('')
const hxp = computed(() => hero.value ? myHeroes.value[hero.value]?.xp ?? 0 : 0)
const sMult = computed(() => fleetSpeedMult(props.live.genes, false) * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern) * heroMult(hero.value || null, hero.value ? myHeroes.value[hero.value] : undefined, 'speed') * songSpeed(props.home, null, false, props.now))
const cMult = computed(() => cargoMult(props.live.genes) * equipCargo(props.live.equipment) * tractorCargo(props.live.buildings.traktor))
const cargo = computed(() => fleetCargo(sel.value, cMult.value))
const plan = computed(() => {
  const speed = fleetSpeed(sel.value) * sMult.value
  if (!speed) return null
  return planToField(colossusPos(props.home, props.now), props.now, speed, () => props.outpost.pos)
})
const hasShips = computed(() => rows.some((k) => props.live.ships[k] > 0))
const stockPct = computed(() => own.value ? Math.min(100, Math.round(((own.value.stock ?? 0) / Math.max(1, outpostCapStock(belt.value?.resource ?? 'erz', props.outpost.level))) * 100)) : 0)
const busy = ref(false)
const error = ref('')
function share(p: number) { for (const k of rows) pick[k] = shareOfTotal(props.live.ships[k], k, p) }
async function go() {
  busy.value = true; error.value = ''
  try {
    sfx('launch')
    await api.launchFleet({ target: props.outpost.id, ships: { ...sel.value }, mission: friendly.value ? 'defend' : 'attack', ...(!friendly.value && hero.value ? { hero: hero.value } : {}) })
    if (!friendly.value && hero.value) { busyHeroes.value = [...busyHeroes.value, hero.value]; hero.value = '' }
    toast(friendly.value ? '🛡 Besatzung unterwegs' : '⚔ Angriff auf den Außenposten', plan.value ? `Ankunft ${fmtClock(plan.value.arriveAt)}` : '', 'success', 3500)
    for (const k of rows) pick[k] = 0
    emit('launched')
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const recalling = ref('')
async function recall(f: Fleet) {
  recalling.value = f.id; error.value = ''
  try { await api.recallFleet({ fleetId: f.id }); toast('Besatzung zurückgerufen', 'Die Schiffe fliegen heim.', 'info', 3000) }
  catch (e) { error.value = failMsg(e) } finally { recalling.value = '' }
}
const size = (f: Fleet) => countUnits(f.ships)
</script>

<template>
  <div class="op">
    <p v-if="mine" class="info">{{ $t(`Dein Außenposten fördert ${resName}: ${fmt(outpostOutput(belt?.resource ?? 'erz', outpost.level))}/h.`) }}</p>
    <p v-else-if="ally" class="info" v-html="$tr(`Außenposten von <b>${outpost.ownerName}</b> (deine Herde) · fördert ${resName}.`)" />
    <p v-else class="info" v-html="$tr(`Außenposten von <b>${outpost.ownerName}</b> · fördert ${resName}.`)" />
    <p v-if="mine && own" class="res">{{ $t(`Vorrat: ${fmt(own.stock ?? 0)} von ${fmt(outpostCapStock(belt?.resource ?? 'erz', outpost.level))} ${resName}. Er wird geliefert, wenn dein Koloss durch den Gürtel zieht.`) }}</p>
    <div v-if="mine && own" class="sbar" role="progressbar" :aria-label="$t('Vorrat')" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="stockPct"><i :style="{ width: stockPct + '%' }" /></div>
    <p class="def">{{ $t(`Wachdrohnen: etwa ${base} Jäger. Dazu kämpft jede stationierte Besatzung mit.`) }}</p>
    <div v-if="mine || ally" class="garr">
      <div v-for="f in garrison" :key="f.id" class="g">
        <span>{{ f.status === 'stationed' ? $t('🛡 Stationiert') : $t('➤ Unterwegs') }}: {{ $t(`${size(f)} Schiffe`) }}<template v-if="f.status === 'outbound'"> · {{ $t(`Ankunft in ${fmtDur(f.nextAt - now)}`) }}</template></span>
        <button type="button" :disabled="recalling === f.id" :aria-label="$t('Besatzung zurückrufen')" @click="recall(f)">{{ $t('Zurückrufen') }}</button>
      </div>
      <p v-if="!garrison.length" class="none">{{ $t('Keine eigene Besatzung. Ohne Flotte verteidigen nur die Wachdrohnen.') }}</p>
    </div>
    <p v-else class="warn">{{ $t(`Ein Sieg plündert bis zu die Hälfte des Vorrats (${resName}), begrenzt durch deinen Laderaum. Der Außenposten bleibt stehen.`) }}</p>
    <p v-if="!hasShips" class="hintline">{{ $t('So schaltest du es frei: Züchte in der Werft Schiffe, dann kannst du Besatzung schicken oder angreifen.') }}</p>
    <div v-for="k in rows" :key="k" class="row">
      <label>{{ $t(UNITS[k].name) }} <small>➤{{ UNITS[k].speed }} · 📦{{ UNITS[k].cargo }}</small></label>
      <input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" inputmode="numeric" :aria-label="$t(UNITS[k].name)" />
      <span class="avail">/ {{ live.ships[k] }}</span>
    </div>
    <div class="quick"><ShipPercent :all-label="$t('Alle')" @pick="share" /></div>
    <FleetStats :ships="sel" :mult="sMult" />
    <HeroPicker v-if="!friendly" v-model="hero" />
    <p v-if="plan" class="eta">{{ friendly ? $t(`Ankunft ${fmtClock(plan.arriveAt)} (${fmtDur(plan.arriveAt - now)})`) : $t(`Einschlag ${fmtClock(plan.arriveAt)} (${fmtDur(plan.arriveAt - now)})`) }}<template v-if="!friendly"> · {{ $t(`Laderaum ${fmt(cargo)}`) }}</template></p>
    <p v-else-if="countUnits(sel)" class="err">{{ $t('Innerhalb von 48 h nicht erreichbar.') }}</p>
    <p v-if="hasShips && !countUnits(sel)" class="hintline">{{ $t('Wähle Schiffe aus oder tippe auf einen Anteil.') }}</p>
    <button :class="['go', { atk: !friendly }]" :disabled="busy || !plan || !countUnits(sel)" @click="go">{{ friendly ? $t('🛡 Besatzung stationieren') : $t('⚔ Außenposten angreifen') }}</button>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.op { display: grid; gap: 5px; margin-top: 8px; border-top: 1px solid rgba(120,160,255,0.2); padding-top: 8px; }
.info, .res, .def, .warn { margin: 0; font-size: 12px; } .res { color: #9fe8ff; } .def { opacity: 0.8; } .warn { color: #ffd9a0; }
.garr { display: grid; gap: 4px; }
.g { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-size: 12px; }
.g button { font-size: 11.5px; min-height: 40px; padding: 3px 12px !important; border-radius: 8px; }
.row input { min-height: 40px; }
.hintline { margin: 0; font-size: 12px; color: var(--gold); }
.sbar { height: 5px; border-radius: 3px; background: rgba(255,255,255,0.1); overflow: hidden; } .sbar i { display: block; height: 100%; background: linear-gradient(90deg, var(--cyan), var(--mint)); }
.none { margin: 0; font-size: 12px; opacity: 0.7; }
.row { display: grid; grid-template-columns: 1fr 76px auto; gap: 6px; align-items: center; font-size: 12px; }
.row small { opacity: 0.6; } .row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 3px 5px; min-width: 0; }
.avail { opacity: 0.6; font-size: 11px; }
.quick { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.eta { margin: 0; font-size: 12px; color: var(--mint); }
.go { width: 100%; min-height: 44px; padding: 7px !important; }
.go.atk { background: linear-gradient(135deg, rgba(255,90,90,0.35), rgba(255,140,90,0.25)); border-color: rgba(255,120,120,0.55); }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
