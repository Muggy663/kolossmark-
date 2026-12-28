<script setup lang="ts">
import { songSpeed } from '../shared/song'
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
import { planToField, cometAt, cometPos, fieldValue, harvest, fitCargo } from '../shared/fields'
import { api, errMsg, failMsg } from '../firebase'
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
const sMult = computed(() => fleetSpeedMult(props.live.genes, false) * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern) * heroMult(hero.value || null, hero.value ? myHeroes.value[hero.value] : undefined, 'speed') * songSpeed(props.home, null, false, props.now))
const plan = computed(() => {
  const speed = fleetSpeed(sel.value) * sMult.value
  if (!speed) return null
  const c = props.field.kind === 'comet' ? cometAt(props.now) : null
  const posAt = c ? (t: number) => cometPos(c, t) : () => props.field.pos
  const p = planToField(colossusPos(props.home, props.now), props.now, speed, posAt)
  return p && p.arriveAt <= props.field.until ? p : null
})
const got = computed(() => harvest(props.field.res, cargo.value))
/** Laderaum deutlich größer als das Feld: der Rest fliegt leer mit. */
const oversized = computed(() => cargo.value > 0 && cargo.value > fieldValue(props.field.res) * 1.5)
const busy = ref(false)
const error = ref('')
function share(p: number) { for (const k of rows) pick[k] = shareOfTotal(props.live.ships[k], k, p) }
/** Passende Flotte: erst Frachtlarven, dann Tragwale, dann weitere Schiffe, bis alles passt. Reicht die ganze Flotte nicht, kommt eine Meldung. */
const fitNote = ref<{ sig: string; kind: 'warn' | 'info'; text: string } | null>(null)
const sigOf = (s: Ships) => rows.map((k) => s[k]).join(',')
const noteShown = computed(() => (fitNote.value && fitNote.value.sig === sigOf(sel.value) ? fitNote.value : null))
function fit() {
  const r = fitCargo(fieldValue(props.field.res), { ...props.live.ships, spaeher: 0 }, cMult.value)
  for (const k of rows) pick[k] = r.pick[k]
  const sig = sigOf(r.pick)
  if (!r.complete) fitNote.value = { sig, kind: 'warn', text: t(`Deine ganze Flotte trägt nur ${fmt(r.cargo)} von ${fmt(r.need)}. Du holst etwa ${Math.round(r.share * 100)} % ein, der Rest bleibt liegen.`) }
  else if (r.extra.length) fitNote.value = { sig, kind: 'info', text: t(`Frachtlarven und Tragwale reichen nicht, deshalb fahren auch ${r.extra.map((k) => t(UNITS[k].name)).join(', ')} mit.`) }
  else if (r.pick.tragwal) fitNote.value = { sig, kind: 'info', text: t('Frachtlarven allein reichen nicht, deshalb fahren Tragwale mit.') }
  else fitNote.value = null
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
    <p class="info">{{ field.kind === 'comet' ? $t('☄ Ein Komet aus Eis und Kristall zieht durchs System.') : $t('♻ Trümmer eines Kampfes treiben hier.') }}
      {{ $t(`Noch ${fmtDur(field.until - now)} (bis ${fmtClock(field.until)}).`) }}</p>
    <p v-if="!Object.values(live.ships).some((n) => n > 0)" class="miss">{{ $t('So schaltest du es frei: Züchte in der Werft Frachtlarven oder Tragwale, dann kannst du einsammeln.') }}</p>
    <p class="res">{{ $t(`Darin: ${fmt(field.res.erz)} Erz · ${fmt(field.res.kristall)} Kristall · ${fmt(field.res.plasma)} Plasma`) }}<template v-if="field.splitter"> · ✴ {{ field.splitter }}</template></p>
    <div v-for="k in rows" :key="k" class="row">
      <label>{{ $t(UNITS[k].name) }} <small>➤{{ UNITS[k].speed }} · 📦{{ UNITS[k].cargo }}</small></label>
      <input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" inputmode="numeric" :aria-label="$t(UNITS[k].name)" />
      <span class="avail">/ {{ live.ships[k] }}</span>
    </div>
    <div class="quick"><ShipPercent :all-label="$t('Alle')" @pick="share" /><button type="button" class="fit" :title="$t('Wählt Frachtlarven, dann Tragwale, dann weitere Schiffe, bis die Fracht zum Feld passt')" @click="fit">{{ $t('Passend') }}</button></div>
    <FleetStats :ships="sel" :mult="sMult" />
    <p v-if="noteShown" :class="noteShown.kind === 'warn' ? 'miss' : 'fitinfo'">{{ noteShown.kind === 'warn' ? '⚠ ' : '' }}{{ noteShown.text }}</p>
    <HeroPicker v-model="hero" />
    <p class="eta" v-if="plan">{{ $t(`Laderaum ${fmt(cargo)} → bringt etwa ${fmt(fieldValue(got))} heim · Ankunft ${fmtClock(plan.arriveAt)} (${fmtDur(plan.arriveAt - now)})`) }}</p>
    <p v-else-if="cargo" class="miss">{{ $t('Mit diesem Tempo wäre das Feld weg, bevor du ankommst.') }}</p>
    <p v-if="plan && field.until - plan.arriveAt < 15 * 60_000" class="miss">{{ $t(`⚠ Knapp: Das Feld verschwindet nur ${fmtDur(field.until - plan.arriveAt)} nach deiner Ankunft.`) }}</p>
    <p v-if="oversized" class="fitinfo">{{ $t('💡 Dein Laderaum ist viel größer als das Feld. Ein Teil der Schiffe kann daheim bleiben.') }}</p>
    <button class="go" :disabled="busy || !plan || !cargo" @click="go">{{ $t('♻ Einsammeln') }}</button>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.harv { display: grid; gap: 5px; margin-top: 8px; border-top: 1px solid rgba(120,160,255,0.2); padding-top: 8px; }
.info, .res { margin: 0; font-size: 12px; } .res { color: #9fe8ff; }
.row { display: grid; grid-template-columns: 1fr 76px auto; gap: 6px; align-items: center; font-size: 12px; }
.row small { opacity: 0.6; } .row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 3px 5px; min-width: 0; }
.avail { opacity: 0.6; font-size: 11px; }
.quick { display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.fit { font-size: 11.5px; min-height: 40px; padding: 3px 12px !important; border-radius: 8px; }
.row input { min-height: 40px; }
.fitinfo { margin: 0; font-size: 12px; color: var(--cyan); }
.eta { margin: 0; font-size: 12px; color: var(--mint); } .miss { margin: 0; font-size: 12px; color: #ffb0b0; }
.go { width: 100%; min-height: 44px; padding: 7px !important; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
