<script setup lang="ts">
import { songSpeed } from '../shared/song'
import ShipPercent from './ShipPercent.vue'
import FleetStats from './FleetStats.vue'
// Herdenverteidigung: Schiffe zu einem Verbündeten schicken, die dort eine Zeit lang mitkämpfen.
import { computed, reactive, ref } from 'vue'
import { emptyShips, SHIP_KEYS, UNITS, fleetSpeed, type Ships, type ShipKey } from '../shared/units'
import { planFlight, DEFEND_HOURS } from '../shared/missions'
import type { Colossus } from '../shared/world'
import { warpSpeed, type PlayerState } from '../shared/economy'
import { fleetSpeedMult } from '../shared/genome'
import { herdSpeedMult } from '../shared/herds'
import { equipSpeed } from '../shared/equipment'
import { relicSpeed } from '../shared/relics'
import { api, errMsg, failMsg } from '../firebase'
import { sfx } from '../sound'
import { toast } from '../toast'
import { fmtDur, fmtClock } from '../format'
import { shareOfTotal, totalHint, herdProjects } from '../away'
import { lastFleetAt, saveLastFleetAt } from '../targetMemory'
import { ShieldPlus } from 'lucide-vue-next'
import { t } from '../i18n'

const props = defineProps<{ target: Colossus; home: Colossus; live: PlayerState; now: number }>()
const emit = defineEmits<{ launched: [] }>()

const pick = reactive<Ships>(emptyShips())
const hours = ref(8)
const busy = ref(false)
const error = ref('')
const rows = SHIP_KEYS.filter((k) => k !== 'spaeher')
const sel = computed<Ships>(() => {
  const s: Ships = emptyShips()
  for (const k of rows) s[k] = Math.max(0, Math.min(props.live.ships[k], Math.floor(pick[k] || 0)))
  return s
})
const total = computed(() => rows.reduce((s, k) => s + sel.value[k], 0))
/** Fast die ganze Flotte weg: daheim bleibt der Koloss ungeschützt. */
const allGone = computed(() => { const have = rows.reduce((s, k) => s + props.live.ships[k], 0); return have > 0 && total.value >= have * 0.9 })
const sMult = computed(() => fleetSpeedMult(props.live.genes, false) * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern) * songSpeed(props.home, props.target, true, props.now))
const speed = computed(() => Math.round(fleetSpeed(sel.value) * sMult.value))
const plan = computed(() => total.value ? planFlight(props.home, props.target, sel.value, props.now, sMult.value) : null)
function share(p: number) { for (const k of rows) pick[k] = shareOfTotal(props.live.ships[k], k, p) }
/** Nur Kampfschiffe, ohne Frachter und Tragwale. */
const isFighter = (k: ShipKey) => UNITS[k].attack >= 5
function pickFighters() { for (const k of rows) pick[k] = isFighter(k) ? props.live.ships[k] : 0 }
/** Letzte Verstärkung für genau dieses Ziel. */
const lastKey = computed(() => props.target.id + '|defend')
const lastHere = computed(() => { const l = lastFleetAt(lastKey.value); return l && rows.some((k) => (l[k] ?? 0) > 0) ? l : null })
function pickLast() { const l = lastHere.value; if (!l) return; for (const k of rows) pick[k] = Math.min(props.live.ships[k], Math.max(0, Math.floor(l[k] ?? 0))) }
function pickNone() { for (const k of rows) pick[k] = 0 }
/** Wann die Flotte nach der Wache wieder daheim wäre (gleicher Weg zurück). */
const homeAt = computed(() => plan.value ? plan.value.arriveAt + hours.value * 3_600_000 + (plan.value.arriveAt - props.now) : 0)

async function send() {
  error.value = ''; busy.value = true
  try {
    sfx('launch')
    await api.launchFleet({ target: props.target.id, ships: { ...sel.value }, mission: 'defend', hours: hours.value })
    saveLastFleetAt(lastKey.value, { ...sel.value })
    toast('🛡 Verstärkung unterwegs', `${props.target.owner ?? props.target.name} · Ankunft ${plan.value ? fmtClock(plan.value.arriveAt) : ''}, bleibt ${hours.value} h`, 'success', 4000)
    for (const k of SHIP_KEYS) pick[k] = 0
    emit('launched')
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="defend">
    <p class="ally"><ShieldPlus :size="15" /> {{ $t('Verbündeter deiner Herde') }}</p>
    <p class="hint" v-html="$tr('Schicke Schiffe als <b>Verstärkung</b>. Sie bleiben die gewählte Zeit beim Verbündeten und kämpfen bei jedem Angriff (auch gegen Piraten) mit. Verluste werden anteilig verteilt. Danach kehren sie automatisch heim, oder du rufst sie unter „Flotten“ früher zurück. Fremde Späher sehen deine Verstärkung nicht – eine Überraschung für Angreifer.')" />
    <div v-for="k in rows" :key="k" class="row">
      <label>{{ $t(UNITS[k].name) }} <small>➤{{ UNITS[k].speed }}</small></label>
      <input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" inputmode="numeric" :aria-label="$t(UNITS[k].name)" />
      <button type="button" class="avail maxb" :title="$t('Alle von dieser Sorte einsetzen')" :aria-label="$t(`Alle ${live.ships[k]} einsetzen: ${$t(UNITS[k].name)}`)" :disabled="!live.ships[k]" @click="pick[k] = live.ships[k]">/ {{ live.ships[k] }} <small>{{ totalHint(live.ships[k], k) }}</small></button>
    </div>
    <ShipPercent :all-label="$t('Alle Schiffe')" @pick="share" />
    <div class="presets">
      <button type="button" :title="$t('Alle Kampfschiffe, ohne Frachter und Tragwale')" @click="pickFighters">{{ $t('Nur Kampfschiffe') }}</button>
      <button v-if="lastHere" type="button" :title="$t('Die Verstärkung, die du zuletzt zu diesem Verbündeten geschickt hast')" @click="pickLast">{{ $t('Wie zuletzt') }}</button>
      <button v-if="total" type="button" @click="pickNone">{{ $t('Leeren') }}</button>
    </div>
    <div class="hours" role="group" :aria-label="$t('Wachdauer')">
      <span>{{ $t('Wachdauer') }}</span>
      <button v-for="h in DEFEND_HOURS" :key="h" :class="{ on: hours === h }" :aria-pressed="hours === h" @click="hours = h">{{ h }} h</button>
    </div>
    <FleetStats :ships="sel" :mult="sMult" />
    <p v-if="allGone" class="emptyhome">{{ $t('⚠ Du schickst fast alle Schiffe weg. Daheim fehlen sie bei einem Angriff.') }}</p>
    <p v-if="plan" class="eta">{{ $t(`➤ ${speed} E/h · Ankunft in ${fmtDur(plan.arriveAt - now)} (${fmtClock(plan.arriveAt)}) · Wache bis ${fmtClock(plan.arriveAt + hours * 3_600_000)}`) }}<br />{{ $t(`Danach zurück daheim etwa ${fmtClock(homeAt)}`) }}</p>
    <p v-else-if="total" class="err">{{ $t('Innerhalb von 48 h nicht erreichbar.') }}</p>
    <button class="go" :disabled="busy || !total || !plan" @click="send">{{ $t('🛡 Verstärkung schicken') }}</button>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.defend { display: grid; gap: 6px; }
.ally { margin: 4px 0 0; color: var(--mint); display: flex; align-items: center; gap: 6px; font-weight: 600; }
.hint { margin: 0; font-size: 11.5px; color: var(--muted); line-height: 1.45; }
.hint b { color: var(--mint); }
.row { display: grid; grid-template-columns: 1fr 64px auto; gap: 6px; align-items: center; font-size: 12px; }
.row small { opacity: 0.55; }
.row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 4px; width: 100%; box-sizing: border-box; }
.avail { opacity: 0.7; }
.mini { justify-self: start; font-size: 11px; padding: 3px 8px !important; }
.presets { display: flex; flex-wrap: wrap; gap: 4px; }
.presets button { font-size: 11px; padding: 4px 9px !important; border-radius: 999px !important; min-height: 30px; }
.maxb { background: transparent !important; border: 1px dashed rgba(160,190,255,0.25) !important; border-radius: 9px !important; color: var(--muted) !important; text-align: right; padding: 4px 6px !important; cursor: pointer; font-variant-numeric: tabular-nums; }
.maxb:hover:not(:disabled) { border-color: var(--cyan) !important; color: var(--text) !important; }
.maxb:disabled { opacity: 0.4; cursor: default; }
@media (max-width: 760px), (max-height: 520px) { .row { grid-template-columns: 1fr 76px minmax(72px, auto); } .row input, .maxb, .presets button, .hours button, .go { min-height: 40px; } }
.hours { display: grid; grid-template-columns: auto repeat(3, 1fr); gap: 4px; align-items: center; font-size: 12px; color: var(--muted); }
.hours button.on { border-color: var(--mint) !important; color: var(--mint) !important; box-shadow: 0 0 12px rgba(125,255,176,0.25); }
.emptyhome { margin: 0; font-size: 12px; color: #ffd76a; padding: 6px 9px; border-radius: 10px; border: 1px solid rgba(255,215,106,0.35); background: rgba(60,50,20,0.25); }
.eta { margin: 0; font-size: 12px; color: #9fe8ff; }
.go { padding: 8px !important; font-weight: 700; color: #04140b !important; border-color: transparent !important;
  background: linear-gradient(100deg, #7dffb0, #7fe3ff) !important; box-shadow: 0 6px 20px rgba(125,255,176,0.25); }
.go:disabled { color: var(--text) !important; background: rgba(40,52,110,0.6) !important; box-shadow: none; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
