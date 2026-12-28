<script setup lang="ts">
import ShipPercent from './ShipPercent.vue'
import HeroPicker from './HeroPicker.vue'
import { heroMult, type HeroKey } from '../shared/heroes'
import { myHeroes, busyHeroes } from '../heroStore'
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { emptyShips, SHIP_KEYS, UNITS, type Ships } from '../shared/units'
import type { Fleet } from '../shared/types'
import type { PlayerState } from '../shared/economy'
import { EXPEDITION_HOURS, GOODS, GOOD_KEYS, expeditionLegMs } from '../shared/frontier'
import { SHIP_KEYS as SK, fleetSpeed } from '../shared/units'
import { fleetSpeedMult } from '../shared/genome'
import { herdSpeedMult } from '../shared/herds'
import { relicSpeed } from '../shared/relics'
import { equipSpeed } from '../shared/equipment'
import { shareOfTotal, herdProjects } from '../away'
import { fmtClock } from '../format'
import { warpSpeed, chronitCost } from '../shared/economy'
import { api, errMsg, failMsg } from '../firebase'
import { sfx } from '../sound'
import { fmt, fmtDur } from '../format'
import { totalHint } from '../away'
import TipBox from './TipBox.vue'
import FleetStats from './FleetStats.vue'
import { activeSlots, usesSlot, BASE_FLEETS, FLEET_SLOT_COST, FLEET_SLOT_MAX, FLEET_SLOT_HOURS } from '../shared/fleetslots'
import { Swords, Radar, Orbit, ShieldPlus, Undo2, Siren } from 'lucide-vue-next'
import { sortFleets, groupFleets, GROUP_LABEL, recallEta, lootCarried, type FleetSort } from '../shared/r2fleet'
import { statsOf } from '../fleetStats'
import { t } from '../i18n'

const props = defineProps<{ fleets: Fleet[]; myId: string; now: number; live: PlayerState; fleetSlots?: number[] | null }>()
// Zusätzliche Flottenslots (24 Stunden, Chronit)
const slotList = computed(() => activeSlots(props.fleetSlots, props.now))
const maxF = computed(() => BASE_FLEETS + slotList.value.length)
const slotBusy = ref(false)
async function buySlot() {
  slotBusy.value = true; error.value = ''; info.value = ''
  try { await api.buyFleetSlot(); sfx('done'); info.value = t('+1 Flottenslot für 24 Stunden.') } catch (e) { error.value = failMsg(e) } finally { slotBusy.value = false }
}
// Sortierung und Gruppierung der eigenen Flotten (nur auf diesem Gerät gemerkt)
const SORTS: { key: FleetSort; label: string }[] = [{ key: 'arrival', label: 'Ankunft' }, { key: 'mission', label: 'Auftrag' }, { key: 'size', label: 'Größe' }]
const sortMode = ref<FleetSort>((() => { try { const v = localStorage.getItem('km-fleet-sort'); return v === 'mission' || v === 'size' ? v : 'arrival' } catch { return 'arrival' } })())
const grouped = ref((() => { try { return localStorage.getItem('km-fleet-group') === '1' } catch { return false } })())
function setSort(k: FleetSort) { sortMode.value = k; try { localStorage.setItem('km-fleet-sort', k) } catch { /* Speicher voll: egal */ } }
function toggleGroup() { grouped.value = !grouped.value; try { localStorage.setItem('km-fleet-group', grouped.value ? '1' : '0') } catch { /* Speicher voll: egal */ } }
const own = computed(() => sortFleets(props.fleets.filter((f) => f.owner === props.myId && !f.sonar), sortMode.value))
const groupLabel = (k: string) => GROUP_LABEL[k as keyof typeof GROUP_LABEL] ?? k
const ownView = computed<{ key: string | null; items: Fleet[] }[]>(() => grouped.value ? groupFleets(own.value) : [{ key: null, items: own.value }])
/** Eigene Abwehr daheim (Schiffe und Türme) zum Vergleich mit anfliegenden Flotten. */
const homeStats = computed(() => statsOf({ ...props.live.ships, ...props.live.defense }))
/** Kurzbilanz der eigenen Flotten: Schiffe unterwegs und nächste Ankunft. */
const ownSum = computed(() => {
  const away = own.value.filter((f) => f.status !== 'stationed')
  const ships = own.value.reduce((a, f) => a + SHIP_KEYS.reduce((b, k) => b + (f.ships?.[k] ?? 0), 0), 0)
  const next = away.length ? Math.min(...away.map((f) => f.nextAt)) : 0
  return { ships, next, parked: own.value.length - away.length, loot: lootCarried(own.value) }
})
const toMe = computed(() => props.fleets.filter((f) => !f.sonar && f.target === props.myId && f.owner !== props.myId && f.status !== 'returning'))
// Der nächste Einschlag steht oben
const incoming = computed(() => toMe.value.filter((f) => f.status === 'outbound' && f.mission !== 'defend').sort((a, b) => a.arriveAt - b.arriveAt))
const contacts = computed(() => props.fleets.filter((f) => f.sonar))
const helpers = computed(() => toMe.value.filter((f) => f.mission === 'defend'))

const shipCount = (f: Fleet) => SHIP_KEYS.reduce((a, k) => a + (f.ships[k] ?? 0), 0)
const shipsText = (f: Fleet) => SHIP_KEYS.filter((k) => f.ships[k]).map((k) => `${fmt(f.ships[k])}× ${t(UNITS[k].name)}`).join(', ')
const lootText = (f: Fleet) => {
  const parts: string[] = []
  if (f.loot && f.loot.erz + f.loot.kristall + f.loot.plasma > 0) parts.push(t(`${fmt(f.loot.erz)} Erz · ${fmt(f.loot.kristall)} Kristall · ${fmt(f.loot.plasma)} Plasma`))
  for (const g of GOOD_KEYS) if (f.goods?.[g]) parts.push(`${GOODS[g].icon} ${f.goods[g]} ${t(GOODS[g].name)}`)
  return parts.join(' · ')
}
const missionLabel = (f: Fleet) => f.status === 'returning' ? t('Rückflug') : f.status === 'stationed' ? (f.targetKind === 'point' ? t('Geparkt') : t('Wache'))
  : f.mission === 'scout' ? t('Spionage') : f.mission === 'expedition' ? t('Expedition') : f.mission === 'defend' ? t('Verstärkung') : t('Angriff')
const icon = (f: Fleet) => f.mission === 'scout' ? Radar : f.mission === 'expedition' ? Orbit : f.mission === 'defend' ? ShieldPlus : Swords
const timeText = (f: Fleet) => f.status === 'returning' ? t('Heimkehr in') : f.status === 'stationed' ? (f.targetKind === 'point' ? t('Parkzeit endet in') : t('Wache endet in'))
  : f.mission === 'expedition' ? t('Erkundung endet in') : t('Ankunft in')
/** Fortschritt der aktuellen Etappe (0–1). */
function progress(f: Fleet) {
  const start = f.status === 'returning' ? f.arriveAt : f.status === 'stationed' ? f.arriveAt : f.launchAt
  const span = Math.max(1, f.nextAt - start)
  return Math.min(1, Math.max(0, (props.now - start) / span))
}

/** Beschleunigen erlaubt: eigene Flüge außer Angriffe/Spionage gegen Spieler. */
const canSpeed = (f: Fleet) => f.nextAt - props.now > 1000 && (f.status === 'returning' || (f.status === 'outbound' && ((f.targetKind !== 'player' && f.targetKind !== 'outpost' && f.targetKind !== 'fleet') || f.mission === 'defend')))
async function speed(f: Fleet) {
  recalling.value = f.id; error.value = ''
  try { const r = await api.speedUpFleet({ fleetId: f.id }); sfx('done'); info.value = f.status === 'returning' ? t(`⚡ ${r.data.paid} Chronit eingesetzt – Flotte ist daheim.`) : t(`⚡ ${r.data.paid} Chronit eingesetzt – Flotte ist angekommen.`) }
  catch (e) { error.value = failMsg(e) } finally { recalling.value = '' }
}
const recalling = ref('')
const confirmId = ref('')
let confirmTimer: ReturnType<typeof setTimeout> | null = null
onBeforeUnmount(() => { if (confirmTimer) clearTimeout(confirmTimer) })
/** Anzahl der Flotten, die einen Slot belegen (Spähflüge zählen nicht). */
const slotUsed = computed(() => own.value.filter(usesSlot).length)
async function recall(f: Fleet) {
  if (f.status === 'outbound' && confirmId.value !== f.id) {
    confirmId.value = f.id
    // Die Rückfrage verfällt nach 5 Sekunden, damit ein späterer Tipp nicht versehentlich umkehren lässt
    if (confirmTimer) clearTimeout(confirmTimer)
    confirmTimer = setTimeout(() => { confirmId.value = '' }, 5000)
    return
  }
  if (confirmTimer) clearTimeout(confirmTimer)
  confirmId.value = ''
  recalling.value = f.id; error.value = ''
  try { await api.recallFleet({ fleetId: f.id }); sfx('launch') } catch (e) { error.value = failMsg(e) } finally { recalling.value = '' }
}

// Expedition
const showExp = ref(false)
const pick = reactive<Ships>(emptyShips())
const hours = ref(2)
const busy = ref(false)
const error = ref('')
const info = ref('')
// Zeitplan der Expedition: Hinflug, Erkundung, Rückflug
const expShips = computed<Ships>(() => {
  const s: Ships = emptyShips()
  for (const k of SK) s[k] = Math.max(0, Math.min(props.live.ships[k], Math.floor(pick[k] || 0)))
  return s
})
const expPlan = computed(() => {
  if (!SK.some((k) => expShips.value[k])) return null
  const droneOnly = SK.every((k) => k === 'spaeher' || !expShips.value[k])
  // Wie auf dem Server: Gene, Herde, Relikte, Ausrüstung, Warpkern, Kommandant
  const speed = fleetSpeed(expShips.value) * fleetSpeedMult(props.live.genes, droneOnly) * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern) * heroMult(expHero.value || null, expHero.value ? myHeroes.value[expHero.value] : undefined, 'speed')
  const leg = expeditionLegMs(speed)
  const total = leg * 2 + hours.value * 3_600_000
  return { speed: Math.round(speed), leg, total, back: props.now + total }
})
async function challenge() {
  busy.value = true; error.value = ''; info.value = ''
  try { await api.challengePirates(); sfx('alarm'); info.value = t('☠ Die Piraten haben die Herausforderung angenommen – Einschlag in 10–15 Minuten. Stacheltürme und Schiffe daheim behalten!') }
  catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const expHero = ref<HeroKey | ''>('')
async function launchExp() {
  busy.value = true; error.value = ''; info.value = ''
  try {
    const ships: Record<string, number> = {}
    for (const k of SHIP_KEYS) ships[k] = Math.max(0, Math.min(props.live.ships[k], Math.floor(pick[k] || 0)))
    sfx('launch')
    await api.launchFleet({ ships, mission: 'expedition', hours: hours.value, ...(expHero.value ? { hero: expHero.value } : {}) })
    if (expHero.value) { busyHeroes.value = [...busyHeroes.value, expHero.value]; expHero.value = '' }
    info.value = t('🌌 Die Flotte bricht in die Leere auf!')
    for (const k of SHIP_KEYS) pick[k] = 0
    showExp.value = false
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="fleets">
    <div class="slots">
      <span :title="$t('Spionageflüge belegen keinen Slot')"><b>{{ $t(`Flotten ${own.filter(usesSlot).length} / ${maxF}`) }}</b><template v-if="own.length > own.filter(usesSlot).length"> · {{ $t(own.length - own.filter(usesSlot).length > 1 ? `${own.length - own.filter(usesSlot).length} Spähflüge frei dazu` : `${own.length - own.filter(usesSlot).length} Spähflug frei dazu`) }}</template><template v-if="slotList.length"> · {{ $t(slotList.length > 1 ? `${slotList.length} Zusatz-Slots, der nächste endet in ${fmtDur(slotList[0] - now)}` : `${slotList.length} Zusatz-Slot, der nächste endet in ${fmtDur(slotList[0] - now)}`) }}</template></span>
      <button :disabled="slotBusy || slotList.length >= FLEET_SLOT_MAX || live.chronit < FLEET_SLOT_COST" :title="$t(`Ein zusätzlicher Slot gilt ${FLEET_SLOT_HOURS} Stunden. Bis zu ${FLEET_SLOT_MAX} gleichzeitig.`)" @click="buySlot">{{ $t('+ Slot') }} · {{ FLEET_SLOT_COST }} ⧗</button>
    </div>
    <template v-if="incoming.length">
      <h4 class="warn"><Siren :size="14" /> {{ $t('Angriffe auf dich') }}</h4>
      <ul class="flist" role="alert" aria-live="assertive">
        <li v-for="f in incoming" :key="f.id" :class="['card', 'in', { pir: f.owner.startsWith('npc:') }]">
          <div class="top"><strong>{{ f.owner.startsWith('npc:') ? '☠ ' + $t(f.ownerName) : f.ownerName }}</strong><span class="tag">{{ f.mission === 'scout' ? $t('Spionage') : $t('Angriff') }}</span></div>
          <div class="t">{{ f.mission === 'scout' ? $t(`Spähflug erreicht dich in ${fmtDur(f.arriveAt - now)}`) : $t(`Einschlag in ${fmtDur(f.arriveAt - now)}`) }} · {{ fmtClock(f.arriveAt) }}</div>
          <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(progress(f) * 100)" :aria-label="$t('Anflug')"><i :style="{ width: progress(f) * 100 + '%' }" /></div>
          <div class="s">{{ $t(`${fmt(shipCount(f))} Schiffe`) }}: {{ shipsText(f) }}</div>
          <FleetStats :ships="f.ships" />
          <div v-if="homeStats.count" class="homed">{{ $t(`Deine Abwehr daheim (Schiffe und Türme): Angriff ${fmt(homeStats.attack)} · Hülle ${fmt(homeStats.hull)}`) }}</div>
          <div class="tip">{{ $t('Abwehr: Stacheltürme züchten, Schiffe daheim behalten, Verbündete um 🛡 Verstärkung bitten oder eine Schildkuppel aktivieren.') }}</div>
        </li>
      </ul>
    </template>

    <template v-if="helpers.length">
      <h4 class="mint"><ShieldPlus :size="14" /> {{ $t('Verstärkung bei dir') }}</h4>
      <ul class="flist">
        <li v-for="f in helpers" :key="f.id" class="card help">
          <div class="top"><strong>{{ f.ownerName }}</strong><span class="tag">{{ f.status === 'stationed' ? $t('bewacht dich') : $t('im Anflug') }}</span></div>
          <div class="t">{{ f.status === 'stationed' ? $t(`Wache endet in ${fmtDur(f.nextAt - now)}`) : $t(`Ankunft in ${fmtDur(f.nextAt - now)}`) }}</div>
          <div class="s">{{ shipsText(f) }}</div>
        </li>
      </ul>
    </template>

    <template v-if="live.buildings.sonar">
      <h4 class="sonar"><Radar :size="14" /> {{ $t('Sonar') }} <span class="count">{{ $t(`${contacts.length} Kontakte`) }}</span></h4>
      <p v-if="!contacts.length" class="empty">{{ $t('Keine fremden Flotten in Reichweite. Das Sonar lauscht jede Minute.') }}</p>
      <ul v-else class="flist">
        <li v-for="f in contacts" :key="f.id" class="card sonarc">
          <div class="top"><strong>{{ f.owner.startsWith('npc:') ? '☠ ' + $t(f.ownerName) : f.ownerName }}</strong><span class="tag">{{ missionLabel(f) }}</span></div>
          <div class="s">→ {{ $t(f.targetName) }} · {{ $t(`ca. ${f.size} Schiffe`) }} · {{ f.status === 'returning' ? $t(`Heimkehr in ${fmtDur(f.nextAt - now)}`) : $t(`Ankunft in ${fmtDur(f.nextAt - now)}`) }}</div>
        </li>
      </ul>
    </template>

    <div class="exp">
      <button class="expbtn" @click="showExp = !showExp"><Orbit :size="15" /> {{ $t('Expedition in die Leere') }} <span class="chev">{{ showExp ? '▾' : '▸' }}</span></button>
      <div v-if="showExp" class="expform">
        <p class="hint">{{ $t('Schicke Schiffe über die Bahnen hinaus. Mögliche Funde: Rohstoffe, Sternensplitter, Leerenperlen, verwaiste Schiffe – aber auch Piraten oder Gravitationsstrudel. Längere Reisen bringen mehr, sind aber riskanter.') }}</p>
        <div v-for="k in SHIP_KEYS" :key="k" class="row">
          <label>{{ $t(UNITS[k].name) }} <small style="opacity:.5">➤{{ UNITS[k].speed }}</small></label>
          <input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" inputmode="numeric" :aria-label="$t(UNITS[k].name)" />
          <span class="avail">/ {{ live.ships[k] }} <small>{{ totalHint(live.ships[k], k) }}</small></span>
        </div>
        <ShipPercent :all-label="$t('Alle Schiffe')" @pick="(p) => { for (const k of SHIP_KEYS) pick[k] = shareOfTotal(live.ships[k], k, p) }" />
        <FleetStats :ships="expShips" />
        <HeroPicker v-model="expHero" />
        <div class="hours">
          <button v-for="h in EXPEDITION_HOURS" :key="h" :class="{ on: hours === h }" :aria-pressed="hours === h" @click="hours = h">{{ h }} h</button>
        </div>
        <div v-if="expPlan" class="plan">
          <span>{{ $t(`Hinflug ≈ ${fmtDur(expPlan.leg)}`) }}</span><span>{{ $t(`Erkundung ${hours} h`) }}</span><span>{{ $t(`Rückflug ≈ ${fmtDur(expPlan.leg)}`) }}</span>
          <strong>{{ $t(`Zurück ca. ${fmtClock(expPlan.back)} (≈ ${fmtDur(expPlan.total)}) · ➤ ${expPlan.speed} E/h`) }}</strong>
        </div>
        <p v-else class="hint">{{ $t('Wähle Schiffe, dann siehst du hier Flug- und Rückkehrzeit. Die Flotte fliegt so schnell wie ihr langsamstes Schiff.') }}</p>
        <button class="go" :disabled="busy || !expPlan" @click="launchExp">{{ $t('Aufbrechen') }}</button>
      </div>
      <p v-if="info" class="ok" role="status">{{ info }}</p>
    </div>

    <h4>{{ $t('Eigene Flotten') }} <span class="count">{{ slotUsed }}/{{ maxF }}</span></h4>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <div v-if="own.length > 1" class="sortbar" role="group" :aria-label="$t('Flotten ordnen')">
      <span>{{ $t('Ordnen:') }}</span>
      <button v-for="o in SORTS" :key="o.key" type="button" :class="{ on: sortMode === o.key }" :aria-pressed="sortMode === o.key" @click="setSort(o.key)">{{ $t(o.label) }}</button>
      <button type="button" :class="['grp', { on: grouped }]" :aria-pressed="grouped" @click="toggleGroup">{{ $t('Gruppiert') }}</button>
    </div>
    <p v-if="own.length" class="sum" role="status">{{ $t(`${fmt(ownSum.ships)} Schiffe unterwegs`) }}<template v-if="ownSum.next"> · {{ $t(`nächste Ankunft in ${fmtDur(ownSum.next - now)} (${fmtClock(ownSum.next)})`) }}</template><template v-if="ownSum.parked"> · {{ $t(`${ownSum.parked} stationiert`) }}</template><template v-if="ownSum.loot"> · {{ $t(`${fmt(ownSum.loot)} Beute auf dem Heimweg`) }}</template></p>
    <p v-if="!own.length" class="empty">{{ $t('Keine Flotte unterwegs. Tippe auf der Karte einen Koloss an: fremde angreifen oder ausspionieren, Verbündete verstärken.') }}</p>
    <ul class="flist" :aria-label="$t('Eigene Flotten')">
      <template v-for="g in ownView" :key="g.key ?? 'all'">
      <li v-if="g.key" class="gh" role="presentation">{{ $t(groupLabel(g.key)) }} <span>{{ g.items.length }}</span></li>
      <li v-for="f in g.items" :key="f.id" :class="['card', f.mission ?? 'attack', f.status]">
        <div class="top">
          <span class="ico"><component :is="icon(f)" :size="14" /></span>
          <strong>{{ f.status === 'returning' ? '←' : '→' }} {{ $t(f.targetName) }}</strong>
          <span class="tag">{{ missionLabel(f) }}</span>
        </div>
        <div class="t">{{ timeText(f) }} <b class="cd">{{ fmtDur(f.nextAt - now) }}</b> · {{ fmtClock(f.nextAt) }}<span v-if="f.status === 'returning'" class="home"> · {{ $t('kehrt zum eigenen Koloss zurück') }}</span></div>
        <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(progress(f) * 100)" :aria-label="timeText(f)"><i :style="{ width: progress(f) * 100 + '%' }" /></div>
        <div class="s">{{ shipsText(f) }}<template v-if="f.status !== 'stationed'"> · <span class="spd">➤ {{ fmt(Math.round(f.speed)) }} E/h</span></template></div>
        <div v-if="lootText(f)" class="l">{{ lootText(f) }}</div>
        <div v-if="f.mission === 'scout'" class="sc">{{ f.status === 'outbound'
          ? $t('Nach der Ankunft erscheint der Bericht unter „Berichte“. Nicht abgefangene Drohnen fliegen zurück.')
          : $t('Bericht liegt vor (Tab „Berichte“). Die Drohnen kehren heim.') }}</div>
        <div v-if="f.mission === 'expedition' && f.status === 'outbound'" class="sc">{{ $t(`Danach Rückflug ≈ ${fmtDur(expeditionLegMs(f.speed))}. Der Bericht kommt, sobald die Erkundung endet.`) }}</div>
        <div v-if="f.mission === 'defend' && f.status === 'outbound'" class="sc">{{ $t(`Bleibt nach der Ankunft ${f.hours} h und kämpft bei Angriffen mit.`) }}</div>
        <button v-if="canSpeed(f)" class="fast" :disabled="recalling === f.id || live.chronit < chronitCost(f.nextAt - now)" @click="speed(f)">{{ $t('⚡ Sofort ankommen') }} · {{ chronitCost(f.nextAt - now) }} ⧗</button>
        <button v-if="f.status === 'stationed' || (f.status === 'outbound' && f.arriveAt > now)" :class="['recall', { warnc: confirmId === f.id }]" aria-live="polite" :disabled="recalling === f.id" @click="recall(f)">
          <Undo2 :size="14" /> {{ f.status === 'stationed' ? $t('Zurückrufen') : confirmId === f.id ? (f.mission === 'expedition' ? $t('Wirklich abbrechen? Funde gehen verloren') : $t('Wirklich umkehren?')) : $t('Abbrechen & umkehren') }}
        </button>
        <div v-if="confirmId === f.id && recallEta(f, now)" class="rinfo" role="status">{{ $t(`Die Flotte kehrt um und ist etwa um ${fmtClock(recallEta(f, now) ?? now)} wieder daheim.`) }}</div>
      </li>
      </template>
    </ul>

    <TipBox id="flotten" :title="$t('Schneller fliegen')">
      <li v-html="$tr('Gen <b>Sternenstrom</b> (Genom): +8 % Flottentempo je Stufe.')" />
      <li v-html="$tr('Herdenprojekt <b>Leitstrahl</b>: +4 % Tempo je Stufe für alle Mitglieder.')" />
      <li v-html="$tr('Gen <b>Spähersinn</b> macht Späherdrohnen schneller.')" />
      <li>{{ $t('Die Flotte fliegt so schnell wie ihr langsamstes Schiff. Frachter bremsen.') }}</li>
      <li>{{ $t('Die Sternenkarte zeigt mit der Vorschau (Fernrohr), wo sich Kolosse später befinden – so findest du kurze Abfangkurse.') }}</li>
    </TipBox>
    <TipBox id="piraten" :title="$t('Wann kommen Piraten?')">
      <li v-html="$tr('Erst nach der <b>Einweisung</b> (alle 10 Pflichtmissionen) <b>und</b> wenn dein <b>Neulingsschutz</b> vorbei ist (3 Tage, oder früher, wenn du einen Spieler angreifst).')" />
      <li v-html="$tr('Danach höchstens <b>einmal in 20 Stunden</b>, zufällig – bei überladenem Lager doppelt so oft.')" />
      <li>{{ $t('Du bekommst 1–2 Stunden Vorwarnung. Schildkuppel oder Tarnnebel halten sie fern.') }}</li>
      <li>{{ $t('Abwehr lohnt sich: Kopfgeld, 🔮 Leerenperlen und 3 Chronit.') }}</li>
      <li v-html="$tr('Keine Lust zu warten? <b>Fordere sie heraus</b> – sie kommen dann in 10–15 Minuten (höchstens alle 6 Stunden, auch im Neulingsschutz).')" />
      <button class="pirbtn" :disabled="busy" @click="challenge">{{ $t('☠ Piraten herausfordern') }}</button>
    </TipBox>
  </div>
</template>

<style scoped>
.fleets { display: grid; gap: 4px; }
h4 { margin: 8px 0 4px; color: #9fb4ff; font-family: var(--display); display: flex; align-items: center; gap: 6px; }
h4.warn { color: #ff7a7a; } h4.mint { color: var(--mint); }
.count { margin-left: auto; font-size: 11px; color: var(--muted); font-family: var(--font); }
.empty { opacity: 0.65; font-size: 12px; margin: 0; }
.sum { margin: 0; font-size: 12px; color: var(--muted); }
.flist { list-style: none; padding: 0; margin: 0; display: grid; gap: 7px; }
.card { --c: #ffb36a; position: relative; border-radius: 14px; padding: 9px 10px 10px 12px; overflow: hidden;
  background: linear-gradient(160deg, rgba(28,36,78,0.55), rgba(10,14,34,0.55)); border: 1px solid rgba(150,180,255,0.12); }
.card::before { content: ''; position: absolute; left: 0; top: 10px; bottom: 10px; width: 3px; border-radius: 0 3px 3px 0; background: var(--c); box-shadow: 0 0 10px var(--c); }
.card.scout { --c: #7fe3ff; } .card.expedition { --c: #c9b6ff; } .card.defend { --c: #7dffb0; } .card.returning { --c: #7dffb0; }
.card.in { --c: #ff5a5a; background: linear-gradient(135deg, rgba(120,20,30,0.5), rgba(40,10,20,0.5)); border-color: rgba(255,90,90,0.45); animation: inPulse 1.6s ease-in-out infinite; }
.card.in.pir { --c: #ff3ad0; border-color: rgba(255,58,208,0.5); }
.card.sonarc { --c: #ffe39a; }
h4.sonar { color: #ffe39a; }
.card.help { --c: #7dffb0; border-color: rgba(125,255,176,0.35); }
@keyframes inPulse { 50% { box-shadow: 0 0 22px rgba(255,80,80,0.3); } }
.top { display: flex; align-items: center; gap: 6px; }
.top strong { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ico { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 7px; color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent); flex: 0 0 auto; }
.tag { font-size: 10.5px; padding: 1px 7px; border-radius: 10px; color: var(--c); border: 1px solid color-mix(in srgb, var(--c) 40%, transparent); white-space: nowrap; }
.t { color: #ffe39a; margin-top: 4px; font-size: 12.5px; font-variant-numeric: tabular-nums; }
.bar { height: 3px; border-radius: 2px; background: rgba(255,255,255,0.08); margin: 5px 0 3px; overflow: hidden; }
.bar i { display: block; height: 100%; background: var(--c); box-shadow: 0 0 8px var(--c); transition: width 1s linear; }
.s, .l, .tip, .sc { font-size: 12px; opacity: 0.85; margin-top: 2px; }
.l { color: #7dffb0; opacity: 1; }
.tip { color: #ffc4c4; }
.sc { font-size: 11px; color: #9fe8ff; }
.spd { color: #9fe8ff; }
.home { color: var(--mint); font-size: 11px; }
.recall, .fast { min-height: 40px; }
.cd { color: #fff; font-weight: 700; font-size: 13.5px; }
.card.in .t { font-size: 14px; font-weight: 700; }
.homed { font-size: 11.5px; color: var(--mint); margin-top: 3px; }
.rinfo { margin-top: 4px; font-size: 11.5px; color: #ffd76a; }
.sortbar { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; font-size: 11.5px; color: var(--muted); }
.sortbar button { padding: 3px 10px !important; border-radius: 999px !important; font-size: 11.5px; min-height: 32px; }
.sortbar button.on { border-color: var(--cyan) !important; color: var(--cyan) !important; }
.sortbar .grp { margin-left: auto; }
.sortbar .grp.on { border-color: var(--mint) !important; color: var(--mint) !important; }
.gh { display: flex; align-items: center; justify-content: space-between; margin: 4px 2px 0; font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; color: #9fb4ff; }
.gh span { color: var(--muted); }
@media (max-width: 760px), (max-height: 520px) { .sortbar button { min-height: 40px; } .row input { min-height: 40px; } .slots button { min-height: 40px; } .hours button { min-height: 40px; } }
.recall { margin-top: 6px; width: 100%; display: inline-flex; justify-content: center; gap: 6px; align-items: center; border-radius: 10px; padding: 6px !important; color: var(--mint) !important; border-color: rgba(125,255,176,0.45) !important; }
.pirbtn { margin: 4px 0 0; width: 100%; border-radius: 10px; padding: 7px !important; font-weight: 700; color: #ffd0f4 !important; border-color: rgba(255,58,208,0.55) !important; background: linear-gradient(100deg, rgba(120,20,90,0.55), rgba(60,10,40,0.55)) !important; }
.fast { margin-top: 6px; width: 100%; border-radius: 10px; padding: 6px !important; font-weight: 600; color: #c8f3ff !important; border-color: rgba(120,220,255,0.6) !important; background: linear-gradient(90deg, rgba(40,120,200,0.4), rgba(80,60,200,0.4)) !important; }
.recall.warnc { color: #ffd76a !important; border-color: rgba(255,215,106,0.6) !important; }
.exp { margin: 6px 0; }
.expbtn { width: 100%; display: flex; align-items: center; gap: 8px; border-radius: 12px; padding: 9px 11px !important; border-color: rgba(201,182,255,0.5) !important; color: #e0d4ff !important;
  background: linear-gradient(100deg, rgba(80,50,160,0.5), rgba(20,30,70,0.5)) !important; }
.chev { margin-left: auto; }
.expform { display: grid; gap: 5px; margin-top: 6px; background: rgba(60,40,120,0.2); border: 1px solid rgba(201,182,255,0.2); border-radius: 12px; padding: 9px; }
.hint { margin: 0; font-size: 11px; opacity: 0.75; }
.row { display: grid; grid-template-columns: 1fr 64px auto; gap: 6px; align-items: center; font-size: 12px; }
.row input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 4px; width: 100%; box-sizing: border-box; }
.avail { opacity: 0.6; }
.hours { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; }
.hours button.on { border-color: #c9b6ff !important; color: #e0d4ff !important; }
.plan { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 11.5px; color: #d9ceff; background: rgba(201,182,255,0.1); border-radius: 10px; padding: 6px 8px; }
.plan strong { flex-basis: 100%; color: #fff; font-weight: 600; }
.go { border-radius: 10px; padding: 7px !important; font-weight: 600; border-color: #c9b6ff !important; }
.err { color: #ff8a8a; font-size: 12px; } .ok { color: #7dffb0; font-size: 12px; }
.slots { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px; margin-bottom: 8px; border-radius: 12px; background: rgba(255,255,255,0.04); border: 1px solid rgba(120,160,255,0.2); font-size: 12px; }
.slots button { padding: 4px 10px !important; font-size: 11.5px; border-radius: 999px !important; white-space: nowrap; }
</style>
