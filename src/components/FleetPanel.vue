<script setup lang="ts">
// Flotte auf der Sternenkarte angetippt: Informationen, bei eigenen Flotten Zurückrufen, bei fremden Späherdrohnen schicken.
import { computed, reactive, ref, watch } from 'vue'
import { Swords, Radar, Orbit, ShieldPlus, Skull, Undo2, Eye, Crosshair, Flame } from 'lucide-vue-next'
import type { Fleet } from '../shared/types'
import type { Colossus } from '../shared/world'
import { colossusPos } from '../shared/world'
import { fleetPos } from '../shared/missions'
import { planToField } from '../shared/fields'
import { SHIP_KEYS, UNITS, fleetSpeed, emptyShips, type Ships } from '../shared/units'
import { estimateWin } from '../shared/frontier'
import { parseOutpostId } from '../shared/outposts'
import { AFTERBURNER_MULT, afterburnerCost } from '../shared/afterburner'
import { warpSpeed, type PlayerState } from '../shared/economy'
import { fleetSpeedMult } from '../shared/genome'
import { equipSpeed } from '../shared/equipment'
import { relicSpeed } from '../shared/relics'
import { herdSpeedMult } from '../shared/herds'
import { herdProjects } from '../away'
import { songSpeed } from '../shared/song'
import { GOODS, GOOD_KEYS } from '../shared/frontier'
import { api, failMsg } from '../firebase'
import { fmt, fmtDur, fmtClock } from '../format'
import { sfx } from '../sound'
import { toast } from '../toast'
import { t as tl } from '../i18n'
import FleetStats from './FleetStats.vue'
import { statsOf } from '../fleetStats'
import { recallEta } from '../shared/r2fleet'
const props = defineProps<{ fleet: Fleet; home: Colossus; live: PlayerState; now: number; myId: string; colossi: Colossus[] }>()
const emit = defineEmits<{ done: [] }>()
const mine = computed(() => props.fleet.owner === props.myId)
const npc = computed(() => props.fleet.owner.startsWith('npc:'))
const ownerHome = computed(() => props.colossi.find((c) => c.id === props.fleet.owner) ?? null)
const mission = computed(() => {
  const f = props.fleet
  if (f.status === 'returning') return tl('Rückflug')
  if (f.status === 'stationed') return f.targetKind === 'point' ? tl('Geparkt im All') : tl('Wache')
  return f.mission === 'scout' ? tl('Spionage') : f.mission === 'expedition' ? tl('Expedition') : f.mission === 'defend' ? tl('Verstärkung') : f.mission === 'harvest' ? tl('Einsammeln') : tl('Angriff')
})
const icon = computed(() => (npc.value ? Skull : props.fleet.mission === 'scout' ? Radar : props.fleet.mission === 'expedition' ? Orbit : props.fleet.mission === 'defend' ? ShieldPlus : Swords))
const hostile = computed(() => !mine.value && props.fleet.target === props.myId && props.fleet.mission !== 'defend' && props.fleet.status === 'outbound')
const left = computed(() => Math.max(0, props.fleet.nextAt - props.now))
const progress = computed(() => {
  const f = props.fleet
  const start = f.status === 'returning' || f.status === 'stationed' ? f.arriveAt : f.launchAt
  return Math.min(1, Math.max(0, (props.now - start) / Math.max(1, f.nextAt - start)))
})
const timeLabel = computed(() => props.fleet.status === 'returning' ? tl('Heimkehr in') : props.fleet.mission === 'expedition' ? tl('Erkundung endet in') : hostile.value ? tl('Einschlag in') : tl('Ankunft in'))
const shipsList = computed(() => SHIP_KEYS.filter((k) => (props.fleet.ships?.[k] ?? 0) > 0).map((k) => `${fmt(props.fleet.ships[k])}× ${tl(UNITS[k].name)}`))
const lootText = computed(() => {
  const f = props.fleet, p: string[] = []
  if (f.loot && f.loot.erz + f.loot.kristall + f.loot.plasma > 0) p.push(tl(`${fmt(f.loot.erz)} Erz · ${fmt(f.loot.kristall)} Kristall · ${fmt(f.loot.plasma)} Plasma`))
  for (const g of GOOD_KEYS) if (f.goods?.[g]) p.push(`${GOODS[g].icon} ${f.goods[g]} ${tl(GOODS[g].name)}`)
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
/** Wann die Flotte nach dem Umkehren etwa daheim wäre. */
const backAt = computed(() => (mine.value ? recallEta(props.fleet, props.now) : null))
/** Eigene Abwehr daheim (Schiffe und Türme) zum Vergleich mit einer anfliegenden Flotte. */
const homeStats = computed(() => statsOf({ ...props.live.ships, ...props.live.defense }))
// Fremde Flotte: Späherdrohnen schicken
const drones = ref(1)
const have = computed(() => props.live.ships.spaeher ?? 0)
const n = computed(() => Math.max(0, Math.min(have.value, Math.floor(drones.value || 0))))
const plan = computed(() => {
  if (!n.value || mine.value || props.fleet.status === 'stationed') return null
  const sMult = fleetSpeedMult(props.live.genes, true) * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern) * songSpeed(props.home, null, false, props.now)
  const speed = fleetSpeed({ spaeher: n.value } as never) * sMult
  const f = props.fleet
  const p = planToField(colossusPos(props.home, props.now), props.now, speed, (t) => fleetPos(f, ownerHome.value, t).pos)
  return p
})
const reachable = computed(() => !!plan.value && plan.value.arriveAt <= props.fleet.nextAt - 20_000)
const hidden = computed(() => fleetPos(props.fleet, ownerHome.value, props.now).hidden === true)
// Abfangen: eigene Kampfschiffe stellen einen Angriff auf dich oder deine Herde unterwegs
const myHerd = computed(() => props.colossi.find((c) => c.id === props.myId)?.herdId ?? null)
const victim = computed(() => props.fleet.targetKind === 'outpost' ? parseOutpostId(props.fleet.target)?.uid ?? null : props.fleet.targetKind === 'player' ? props.fleet.target : null)
const canIntercept = computed(() => {
  const f = props.fleet
  if (mine.value || f.status !== 'outbound' || (f.mission ?? 'attack') !== 'attack' || !victim.value) return false
  if (victim.value === props.myId) return true
  return !!myHerd.value && props.colossi.find((c) => c.id === victim.value)?.herdId === myHerd.value
})
const ROWS = SHIP_KEYS.filter((k) => k !== 'spaeher' && k !== 'frachter')
const pick = reactive<Ships>(emptyShips())
const sel = computed<Ships>(() => { const s = emptyShips(); for (const k of ROWS) s[k] = Math.max(0, Math.min(props.live.ships[k] ?? 0, Math.floor(pick[k] || 0))); return s })
const selTotal = computed(() => ROWS.reduce((a, k) => a + sel.value[k], 0))
function pickAll() { for (const k of ROWS) pick[k] = props.live.ships[k] ?? 0 }
const boost = ref(false)
const boostCost = computed(() => afterburnerCost(sel.value))
const boostOk = computed(() => props.live.res.plasma >= boostCost.value)
watch(boostOk, (okNow) => { if (!okNow) boost.value = false })
const icPlan = computed(() => {
  if (!selTotal.value || !canIntercept.value) return null
  const sMult = fleetSpeedMult(props.live.genes, false) * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern) * (boost.value ? AFTERBURNER_MULT : 1) * songSpeed(props.home, null, false, props.now)
  const f = props.fleet
  return planToField(colossusPos(props.home, props.now), props.now, fleetSpeed(sel.value) * sMult, (t) => fleetPos(f, ownerHome.value, t).pos)
})
/** Kräfteverhältnis beim Abfangen: eigene Auswahl gegen die bekannte Angreiferflotte. */
const icCompare = computed(() => { if (!selTotal.value || props.fleet.sonar) return null; const me = statsOf(sel.value), foe = statsOf(props.fleet.ships); return foe.attack > 0 ? { me, foe } : null })
const icReach = computed(() => !!icPlan.value && icPlan.value.arriveAt <= props.fleet.nextAt - 20_000)
const icChance = computed(() => (!selTotal.value || props.fleet.sonar ? null : estimateWin(sel.value, props.live.genes, { ...props.fleet.ships })))
async function intercept() {
  busy.value = true; error.value = ''
  try {
    sfx('launch')
    await api.launchFleet({ target: 'fl-' + props.fleet.id, ships: { ...sel.value }, mission: 'attack', ...(boost.value ? { boost: true } : {}) })
    toast('⚔ Abfangkurs gesetzt', `Deine Flotte stellt ${npc.value ? 'die Piraten' : props.fleet.ownerName}${icPlan.value ? ` um ${fmtClock(icPlan.value.arriveAt)}` : ''}`, 'success', 4000)
    emit('done')
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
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
    <h3><component :is="icon" :size="18" /> {{ mine ? $t('Deine Flotte') : npc ? $t('Piratenflotte') : $t(`Flotte von ${fleet.ownerName}`) }}</h3>
    <p class="tags">
      <span :class="['tag', { red: hostile, mint: mine }]">{{ mission }}</span>
      <span v-if="hostile" class="tag red">{{ $t('Greift dich an') }}</span>
      <span v-if="fleet.sonar" class="tag">{{ $t('vom Sonar erfasst') }}</span>
      <span v-if="fleet.hero" class="tag">{{ $t('mit Kommandant') }}</span>
    </p>
    <p class="route"><b>{{ $t(fleet.targetName) }}</b></p>
    <p v-if="left > 0 && fleet.status !== 'stationed'" class="eta">{{ timeLabel }} <b>{{ fmtDur(left) }}</b> · {{ fmtClock(fleet.nextAt) }}</p>
    <div v-if="fleet.status !== 'stationed'" class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(progress * 100)" :aria-label="timeLabel"><i :style="{ width: progress * 100 + '%' }" /></div>
    <template v-if="!fleet.sonar && shipsList.length">
      <h4>{{ $t('Schiffe') }}</h4>
      <ul class="ships"><li v-for="s in shipsList" :key="s">{{ s }}</li></ul>
      <FleetStats :ships="fleet.ships" />
      <p v-if="hostile && homeStats.count" class="homed">{{ $t(`Deine Abwehr daheim (Schiffe und Türme): Angriff ${fmt(homeStats.attack)} · Hülle ${fmt(homeStats.hull)}`) }}</p>
    </template>
    <p v-else-if="fleet.sonar" class="muted" v-html="$tr(`Das Sonar zeigt nur etwa <b>${fmt(fleet.size ?? 0)}</b> Schiffe. Mit Späherdrohnen erfährst du die genaue Flotte.`)" />
    <p v-if="lootText" class="loot">📦 {{ lootText }}</p>

    <div v-if="canRecall" class="act">
      <button :class="['ghost', { danger: confirm }]" :disabled="busy" @click="recall"><Undo2 :size="15" /> {{ confirm ? $t('Wirklich zurückrufen?') : $t('Zurückrufen') }}</button>
    </div>
    <p v-if="canRecall && confirm && backAt" class="miss" role="status">{{ $t(`Die Flotte kehrt um und ist etwa um ${fmtClock(backAt)} wieder daheim.`) }}</p>

    <section v-if="canIntercept" class="spy ic">
      <h4><Crosshair :size="14" /> {{ $t('Abfangen') }}</h4>
      <p class="muted">{{ $t('Deine Flotte stellt die Angreifer im All, bevor sie einschlagen. Überlebende fliegen geschwächt weiter, ohne sie ist der Angriff vorbei.') }}</p>
      <template v-if="hidden"><p class="muted">{{ $t('Diese Flotte ist hinter dem Sprungtor und nicht erreichbar.') }}</p></template>
      <template v-else>
        <div v-for="k in ROWS" v-show="live.ships[k]" :key="k" class="row"><label>{{ $t(UNITS[k].name) }}</label><input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" inputmode="numeric" :aria-label="$t(UNITS[k].name)" /><span class="avail">/ {{ fmt(live.ships[k]) }}</span></div>
        <button class="mini" @click="pickAll">{{ $t('Alle Kampfschiffe') }}</button>
        <FleetStats :ships="sel" />
        <p v-if="icCompare" class="muted">{{ $t(`Angriff ${fmt(icCompare.me.attack)} gegen ${fmt(icCompare.foe.attack)} · Hülle ${fmt(icCompare.me.hull)} gegen ${fmt(icCompare.foe.hull)}`) }}</p>
        <label v-if="selTotal" :class="['burn', { on: boost, off: !boostOk }]"><input v-model="boost" type="checkbox" :disabled="!boostOk || busy" /> <Flame :size="14" /> {{ $t(`Nachbrenner +${Math.round((AFTERBURNER_MULT - 1) * 100)} % · ${fmt(boostCost)} Plasma`) }}</label>
        <p v-if="icChance !== null" class="eta" v-html="$tr(`Siegchance ≈ <b>${Math.round(icChance * 100)} %</b>`)" />
        <p v-else-if="selTotal && fleet.sonar" class="muted">{{ $t('Die genaue Flotte kennst du erst nach einem Spähflug.') }}</p>
        <p v-if="icPlan && icReach" class="eta">{{ $t(`Treffpunkt ${fmtClock(icPlan.arriveAt)} (${fmtDur(icPlan.arriveAt - now)}), Einschlag wäre ${fmtClock(fleet.nextAt)}`) }} · {{ $t(`${fmtDur(fleet.nextAt - icPlan.arriveAt)} Vorsprung`) }}</p>
        <p v-else-if="selTotal" class="miss">{{ $t('Zu langsam: Die Angreifer schlagen vorher ein. Schnellere Schiffe oder den Nachbrenner nehmen.') }}</p>
        <button class="go icgo" :disabled="busy || !selTotal || !icReach" @click="intercept"><Crosshair :size="15" /> {{ $t('Abfangen') }}</button>
      </template>
    </section>
    <section v-if="!mine && fleet.status !== 'stationed'" class="spy">
      <h4><Eye :size="14" /> {{ $t('Ausspähen') }}</h4>
      <template v-if="hidden"><p class="muted">{{ $t('Diese Flotte ist hinter dem Sprungtor und für Drohnen nicht erreichbar.') }}</p></template>
      <template v-else-if="!have"><p class="muted">{{ $t('Du hast keine Späherdrohnen. Züchte welche in der Brutwerft.') }}</p></template>
      <template v-else>
        <div class="row"><label>{{ $t('Späherdrohnen') }}</label><input v-model.number="drones" type="number" min="1" :max="have" inputmode="numeric" :aria-label="$t('Späherdrohnen')" /><span class="avail">/ {{ have }}</span></div>
        <p v-if="plan && reachable" class="eta">{{ $t(`Ankunft ${fmtClock(plan.arriveAt)} (${fmtDur(plan.arriveAt - now)})`) }}</p>
        <p v-else-if="n" class="miss">{{ $t('Die Flotte ist am Ziel, bevor die Drohnen sie erreichen. Nimm mehr oder schnellere Drohnen.') }}</p>
        <button class="go" :disabled="busy || !n || !reachable" @click="spy"><Radar :size="15" /> {{ $t('Drohnen losschicken') }}</button>
        <p class="muted">{{ $t('Die Drohnen vergehen nach dem Bericht. Er zeigt Schiffe, Beute und deine Siegchance.') }}</p>
      </template>
    </section>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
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
.ic h4 { color: #ffb0b0; }
.mini { justify-self: start; font-size: 11px; padding: 3px 10px !important; }
.homed { margin: 0; font-size: 11.5px; color: var(--mint); }
@media (max-width: 760px), (max-height: 520px) { .row input, .mini, .ghost, .go { min-height: 40px; } }
.burn { display: flex; align-items: center; gap: 6px; padding: 5px 8px; border-radius: 10px; border: 1px solid rgba(255,138,224,0.3); background: rgba(80,20,70,0.22); font-size: 12px; }
.burn.on { border-color: rgba(255,138,224,0.75); } .burn.off { opacity: 0.55; }
.icgo { border-color: #ff5a5a !important; color: #ffb0b0 !important; background: #3a1018 !important; }
</style>
