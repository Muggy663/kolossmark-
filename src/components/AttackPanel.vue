<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { SHIP_KEYS, UNITS, fleetCargo, type Ships } from '../shared/units'
import { planFlight, wildDefense } from '../shared/missions'
import type { Colossus } from '../shared/world'
import type { PlayerState } from '../shared/economy'
import { api, errMsg } from '../firebase'
import { fmt, fmtDur, fmtClock } from '../format'

const props = defineProps<{ target: Colossus & { protectedUntil?: number }; home: Colossus; live: PlayerState; now: number }>()
const emit = defineEmits<{ launched: [] }>()

const pick = reactive<Ships>({ jaeger: 0, frachter: 0, lanze: 0 })
const busy = ref(false)
const error = ref('')
const info = ref('')

const isWild = computed(() => !props.target.owner)
const isProtected = computed(() => (props.target.protectedUntil ?? 0) > props.now)
const total = computed(() => SHIP_KEYS.reduce((s, k) => s + (pick[k] || 0), 0))
const plan = computed(() => total.value ? planFlight(props.home, props.target, pick, props.now) : null)
const intel = computed(() => isWild.value ? wildDefense(props.target) : null)

function all() { for (const k of SHIP_KEYS) pick[k] = props.live.ships[k] }

async function launch() {
  error.value = ''; info.value = ''; busy.value = true
  try {
    const ships: Record<string, number> = {}
    for (const k of SHIP_KEYS) ships[k] = Math.max(0, Math.min(props.live.ships[k], Math.floor(pick[k] || 0)))
    await api.launchFleet({ target: props.target.id, ships })
    info.value = 'Flotte gestartet!'
    for (const k of SHIP_KEYS) pick[k] = 0
    emit('launched')
  } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="attack">
    <p v-if="intel" class="intel">
      Späherbericht: {{ Object.entries(intel).map(([k, n]) => `${n}× ${UNITS[k as keyof typeof UNITS].name}`).join(', ') }}
    </p>
    <p v-if="isProtected" class="prot">🛡 Neulingsschutz bis {{ fmtClock(target.protectedUntil!) }}</p>
    <template v-else>
      <div v-for="k in SHIP_KEYS" :key="k" class="row">
        <label>{{ UNITS[k].name }}</label>
        <input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" />
        <span class="avail">/ {{ live.ships[k] }}</span>
      </div>
      <button class="mini" @click="all">Alle Schiffe</button>
      <p v-if="plan" class="eta">
        Flugzeit {{ fmtDur(plan.arriveAt - now) }} · Ankunft {{ fmtClock(plan.arriveAt) }}<br />
        Laderaum {{ fmt(fleetCargo(pick)) }}
      </p>
      <p v-else-if="total" class="miss">Ziel ist mit diesem Tempo nicht innerhalb von 48 h erreichbar.</p>
      <button class="go" :disabled="busy || !plan" @click="launch">⚔ Angriff starten</button>
    </template>
    <p v-if="error" class="err">{{ error }}</p>
    <p v-if="info" class="ok">{{ info }}</p>
  </div>
</template>

<style scoped>
.attack { margin-top: 8px; border-top: 1px solid rgba(120,160,255,0.2); padding-top: 8px; display: grid; gap: 5px; }
.intel { margin: 0; font-size: 12px; color: #ffb38a; }
.prot { margin: 0; color: #7dffb0; }
.row { display: grid; grid-template-columns: 1fr 64px 40px; gap: 6px; align-items: center; font-size: 12px; }
.row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 3px; width: 100%; box-sizing: border-box; }
.avail { opacity: 0.6; }
.mini { font-size: 11px; justify-self: start; }
.eta { margin: 0; font-size: 12px; color: #ffd76a; }
.miss { margin: 0; font-size: 12px; color: #999; }
.go { padding: 6px !important; border-color: #ff5a5a !important; color: #ffb0b0 !important; background: #3a1018 !important; }
.go:disabled { opacity: 0.4; }
.err { margin: 0; color: #ff8a8a; }
.ok { margin: 0; color: #7dffb0; }
</style>
