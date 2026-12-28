<script setup lang="ts">
// Stadtansicht im Vollbild: der Rücken des eigenen Kolosses mit Namensschildern.
// Antippen eines Gebäudes oder Bauwerks öffnet eine kleine Karte mit den passenden Aktionen.
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ZoomIn, ZoomOut, LocateFixed, RotateCcw, RotateCw, Hammer, Rocket, Dna, Scale, Castle, Sun, Orbit, X, Navigation, Lock, ArrowUp, Snowflake } from 'lucide-vue-next'
import ColossusView from './ColossusView.vue'
import { BUILDING_UNLOCK, BUILDINGS, RESOURCE_KEYS, BUILD_QUEUE_MAX, cost, buildTime, buildingEffect, buildingCap, missingRequirement, hasSlot2, plannedLevel, queuedCost, type BuildingKey, type PlayerState } from '../shared/economy'
import { relicBuild } from '../shared/relics'
import { fmt, fmtDur, RES_LABEL } from '../format'
import { api, failMsg } from '../firebase'
import { sfx } from '../sound'
import { toast } from '../toast'
import { t as tl } from '../i18n'
import { isExpert } from '../onboarding'
import ReqList from './ReqList.vue'
import { requirementsMet, buildingTarget } from '../shared/requirements'
import { webglOk, notify3dFailed } from '../webgl'
import { saver } from '../powerSaver'
import type { CityTag, Landmark, MainView } from '../view'
import { WINTER_GOALS, WINTER_GAIN, winterNextGoal } from '../shared/winter'
import { winterShown } from '../winterView'
import { night, useNight, extraLightsAllowed } from '../p2night'
import { perfLevel } from '../prefs'
import { haptic } from '../p2haptics'
const CityIso3D = defineAsyncComponent(() => import('./CityIso3D.vue'))

const props = defineProps<{ live: PlayerState; hue: number; now: number; storm?: boolean; towerBest?: number; fleetsOut?: number; quests?: string[]; winterLights?: number }>()
const emit = defineEmits<{ open: [b: BuildingKey | null, tab: string]; landmark: [id: Landmark]; view: [v: MainView] }>()

const use3D = ref(localStorage.getItem('km-3d') !== '0' && webglOk() && !saver.value)
watch(saver, (v) => { if (v) { use3D.value = false; tags.value = [] } })
const view3d = ref<{ zoom: (d: number) => void; recenter: () => void; rotate: (d: number) => void; dragged: () => boolean; pointerDown: (e: PointerEvent) => void; wheel: (e: WheelEvent) => void } | null>(null)
const tags = ref<CityTag[]>([])
const sel = ref<CityTag | null>(null)
const selPos = ref({ x: 0, y: 0 })

const LM: Record<Landmark, { name: string; icon: typeof Castle; text: () => string }> = {
  turm: { name: 'Leerenturm', icon: Castle, text: () => tl(`Höchste Etage: ${props.towerBest ?? 0}. Echo-Kämpfe ohne Verluste.`) },
  dock: { name: 'Raumdock', icon: Navigation, text: () => props.fleetsOut ? (props.fleetsOut > 1 ? tl(`${props.fleetsOut} Flotten unterwegs.`) : tl(`${props.fleetsOut} Flotte unterwegs.`)) : tl('Alle Flotten liegen im Dock.') },
  basar: { name: 'Nomaden-Basar', icon: Scale, text: () => tl('Tausche Rohstoffe und Sondergüter mit den Nomaden.') },
}
const tagName = (t: CityTag) => t.b ? BUILDINGS[t.b].name : LM[t.lm!].name

/** Schilder entzerren: wichtige zuerst (gewählt, Baustelle, ausbaubar, gebaut, Bauwerke, leer, gesperrt).
 *  Überlappt ein Schild, wird es zur kleinen Plakette; überlappt auch die, bleibt es weg. */
const shownTags = computed(() => {
  const pri = (t: CityTag) => sel.value?.id === t.id ? 9 : t.progress !== undefined ? 8 : t.up ? 7 : t.b === 'nervenzentrum' ? 6.5 : t.lm ? 6 : t.level ? 5 : t.locked ? 1 : 3
  const box = (t: CityTag, mini: boolean) => {
    const w = mini ? (t.locked ? 34 : 26) : tl(tagName(t)).length * 6.3 + (t.b ? 34 : 20)
    const x0 = t.x - w / 2, y0 = mini ? t.y - 11 : t.y - 24
    return { x0, y0, x1: x0 + w, y1: y0 + (mini ? 22 : 24) }
  }
  const hit = (a: { x0: number; y0: number; x1: number; y1: number }, b: typeof a) => a.x0 < b.x1 + 3 && b.x0 < a.x1 + 3 && a.y0 < b.y1 + 2 && b.y0 < a.y1 + 2
  const placed: ReturnType<typeof box>[] = []
  // Bedienelemente über der Stadt freihalten (Ticker, Missionen, Rohstoffe, Knöpfe, Ansichtswahl)
  void tags.value
  for (const el of document.querySelectorAll('.ticker, .mt, .hudres, .cam, .viewswitch, .cityview .card, .toasts > *, aside.base, .hud')) {
    const r = (el as HTMLElement).getBoundingClientRect()
    if (r.width && r.height) placed.push({ x0: r.left, y0: r.top, x1: r.right, y1: r.bottom })
  }
  const out: CityTag[] = []
  for (const t of [...tags.value].sort((a, b) => pri(b) - pri(a))) {
    let bx = box(t, !!t.mini)
    if (placed.some((p) => hit(bx, p))) {
      // Bauwerke (Turm, Dock, Basar) werden notfalls zur Plakette mit Symbol, statt ganz zu verschwinden
      if (t.mini || pri(t) >= 8) { if (pri(t) < 8) continue } else { bx = box(t, true); if (placed.some((p) => hit(bx, p))) continue; t.mini = true }
    }
    placed.push(bx); out.push(t)
  }
  return out
})

/** Passende Zusatzaktion je Gebäude. */
const ACTION: Partial<Record<BuildingKey, { label: string; icon: typeof Rocket; tab?: string; view?: MainView }>> = {
  werft: { label: 'Schiffe züchten', icon: Rocket, tab: 'werft' },
  hangar: { label: 'Zur Werft', icon: Rocket, tab: 'werft' },
  genlabor: { label: 'Genom erforschen', icon: Dna, tab: 'genom' },
  replikator: { label: 'Handel', icon: Scale, tab: 'handel' },
  sonar: { label: 'Sonnensystem', icon: Sun, view: 'system' },
  warpkern: { label: 'Galaxie', icon: Orbit, view: 'galaxie' },
}

// Sternenwinter: Schneeflocke an den Kameraknöpfen, Karte mit Fortschritt und Zielen
const winter = computed(() => winterShown(props.now))
const lights = computed(() => Math.max(0, Math.floor(props.winterLights ?? 0)))
const winterGoal = computed(() => winterNextGoal(lights.value))
const winterMax = WINTER_GOALS[WINTER_GOALS.length - 1]
const winterDays = computed(() => Math.max(1, Math.ceil((winter.value.endsAt - props.now) / 86_400_000)))
const winterOpen = ref(false)
function toggleWinter() { winterOpen.value = !winterOpen.value; if (winterOpen.value) sel.value = null }

function tagTap(id: string) { if (!view3d.value?.dragged()) pick(id) }
function pick(id: string) {
  const t = tags.value.find((x) => x.id === id)
  if (!t) return
  sel.value = t; selPos.value = { x: t.x, y: t.y }; winterOpen.value = false
}
function onPick3d(b: BuildingKey) { pick(b) }
function onLandmark(id: Landmark) { pick(id) }
function onPick2d(b: BuildingKey) { quick.value = null; emit('open', b, 'bau') }
// Langes Druecken (p2): Schnellinfo-Karte statt Fenster. Kurzes Tippen bleibt wie bisher.
const quick = ref<{ b: BuildingKey; x: number; y: number } | null>(null)
function onQuick(b: BuildingKey, x: number, y: number) {
  sel.value = null; winterOpen.value = false
  quick.value = { b, x, y }
  haptic('build')
}
const quickInfo = computed(() => {
  const q = quick.value
  if (!q) return null
  const b = q.b, s = props.live
  const lv = s.buildings[b] ?? 0
  const cap = buildingCap(b, s.buildings.nervenzentrum)
  const lock = BUILDING_UNLOCK[b] && s.buildings.nervenzentrum < BUILDING_UNLOCK[b] ? BUILDING_UNLOCK[b] : 0
  const run = s.queue?.building === b ? s.queue : s.queue2?.building === b ? s.queue2 : null
  const next = !lock && lv < cap ? { cost: cost(b, lv + 1), time: buildTime(b, lv + 1, s.buildings.nervenzentrum, s.genes) * relicBuild(s.relics) } : null
  const status = lock ? tl(`Gesperrt bis Kolossherz Stufe ${lock}`) : run ? tl(`Ausbau auf Stufe ${run.level} · noch ${fmtDur(run.finishAt - props.now)}`) : lv >= cap ? tl(`Grenze ${cap} erreicht`) : lv ? tl('Bereit zum Ausbau') : tl('Noch nicht gebaut')
  const ok = !!next && RESOURCE_KEYS.every((k) => s.res[k] >= next.cost[k])
  return { name: BUILDINGS[b].name, lv, effect: lv ? buildingEffect(b, lv) : '', next, status, ok, busy: !!run }
})
const quickStyle = computed(() => {
  const q = quick.value
  if (!q || window.innerWidth <= 760) return {}
  const w = 270
  return { left: `${Math.min(window.innerWidth - w - 12, Math.max(12, q.x - w / 2))}px`, top: `${Math.min(window.innerHeight - 230, Math.max(70, q.y - 200))}px`, width: `${w}px` }
})
function quickOpen() { const b = quick.value?.b; quick.value = null; if (b) emit('open', b, 'bau') }
// Stadt bei Nacht (p2): Ortszeit; im 2D-Modus als Abdunklung mit warmen Lichtern, bei 'sparsam' ohne Lichter
const nightStyle = computed(() => ({ '--nk': String(night.value.toFixed(3)) }))
const warmGlow = computed(() => night.value > 0.05 && extraLightsAllowed(perfLevel.value))
let stopNight: (() => void) | null = null
const selQueue = computed(() => {
  const b = sel.value?.b
  if (!b) return null
  return props.live.queue?.building === b ? props.live.queue : props.live.queue2?.building === b ? props.live.queue2 : null
})
/** Was die Karte zum gewählten Gebäude anbietet. */
const selInfo = computed(() => {
  const b = sel.value?.b
  if (!b) return null
  const s = props.live
  const lv = s.buildings[b] ?? 0
  const cap = buildingCap(b, s.buildings.nervenzentrum)
  const c = cost(b, lv + 1)
  const lack = RESOURCE_KEYS.filter((k) => s.res[k] < c[k]).map((k) => `${fmt(Math.ceil(c[k] - s.res[k]))} ${RES_LABEL[k]}`).join(' · ')
  const req = missingRequirement(s, b, lv + 1)
  const reqs = requirementsMet(s, buildingTarget(b, lv + 1))
  const inBuild = s.queue?.building === b || s.queue2?.building === b
  const slotFree = !inBuild && (!s.queue || (hasSlot2(s, props.now) && !s.queue2))
  const queueUi = isExpert(s) || (props.quests ?? []).includes('e4')
  const qLen = s.buildQueue?.length ?? 0
  const canQueue = !slotFree && queueUi && qLen < BUILD_QUEUE_MAX && plannedLevel(s, b) <= cap
  const qCost = canQueue ? queuedCost(s, b) : null
  const qLack = qCost ? RESOURCE_KEYS.some((k) => s.res[k] < qCost.cost[k]) : false
  return {
    lv, cap, cost: c, lack, req, reqs, slotFree, canQueue, qCost, qLack, queueFull: queueUi && qLen >= BUILD_QUEUE_MAX && !slotFree,
    now: lv ? buildingEffect(b, lv) : '', next: lv < cap ? buildingEffect(b, lv + 1) : '',
    time: buildTime(b, lv + 1, s.buildings.nervenzentrum, s.genes) * relicBuild(s.relics),
  }
})
const busyBuild = ref(false)
async function buildNow(queue: boolean) {
  const b = sel.value?.b
  if (!b || busyBuild.value) return
  busyBuild.value = true
  try {
    if (queue) { await api.queueBuild({ building: b }); toast('⏳ In der Warteschlange', `${BUILDINGS[b].name} startet, sobald der Bauplatz frei ist.`, 'success', 3000) }
    else { await api.build({ building: b }); toast(`🏗 ${BUILDINGS[b].name}`, `Ausbau auf Stufe ${(props.live.buildings[b] ?? 0) + 1} gestartet.`, 'success', 2500) }
    sfx('build'); sel.value = null
  } catch (e) { failMsg(e) } finally { busyBuild.value = false }
}
// Tippen außerhalb der Karte schließt sie (nicht auf Schildern, die öffnen eine neue)
function outside(e: PointerEvent) {
  const t = e.target as HTMLElement
  if (quick.value && !t.closest('.cityview .qcard')) quick.value = null
  if (!sel.value) return
  if (t.closest('.cityview .card, .cityview .tag')) return
  sel.value = null
}
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') { sel.value = null; quick.value = null } }
onMounted(() => { stopNight = useNight(); window.addEventListener('pointerdown', outside, true); window.addEventListener('keydown', onKey) })
onBeforeUnmount(() => { stopNight?.(); window.removeEventListener('pointerdown', outside, true); window.removeEventListener('keydown', onKey) })
const selLock = computed(() => { const b = sel.value?.b; const u = b ? BUILDING_UNLOCK[b] : 0; return u && props.live.buildings.nervenzentrum < u ? u : 0 })
/** Fehlende Voraussetzung in der Karte angetippt: Karte schließen, Basisfenster öffnen (der Sprung selbst läuft über reqJump). */
function onReqJump(q: { kind: 'building' | 'gene' }) {
  sel.value = null
  emit('open', null, q.kind === 'gene' ? 'genom' : 'bau')
}
function act(kind: 'bau' | 'extra' | 'lm' | 'herz') {
  const t = sel.value
  if (!t) return
  sel.value = null
  if (kind === 'lm' && t.lm) {
    if (t.lm === 'turm') emit('landmark', 'turm')
    else emit('open', null, t.lm === 'dock' ? 'flotten' : 'handel')
    return
  }
  if (!t.b) return
  if (kind === 'herz') return emit('open', 'nervenzentrum', 'bau')
  if (kind === 'bau') return emit('open', t.b, 'bau')
  const a = ACTION[t.b]
  if (a?.view) emit('view', a.view)
  else if (a?.tab) emit('open', t.b, a.tab)
}
// Karte nicht aus dem Bild ragen lassen
const cardStyle = computed(() => {
  if (window.innerWidth <= 760) return {}
  const w = 300
  const x = Math.min(window.innerWidth - w - 12, Math.max(12, selPos.value.x - w / 2))
  // Platz über dem Gebäude reicht nur, wenn die Karte (ca. 260 px) nicht unter die Leiste rutscht
  const above = selPos.value.y - 12 - 260 > 70
  return { left: `${x}px`, width: `${w}px`, ...(above ? { top: `${selPos.value.y - 12}px`, transform: 'translateY(-100%)' } : { top: `${Math.min(window.innerHeight - 280, selPos.value.y + 34)}px` }) }
})
function toggle3D() {
  if (!use3D.value && !webglOk()) { notify3dFailed(); return }
  use3D.value = !use3D.value; localStorage.setItem('km-3d', use3D.value ? '1' : '0'); tags.value = []
}
</script>

<template>
  <div :class="['cityview', { wopen: winterOpen && winter.active }]" :style="nightStyle" @pointerdown.self="sel = null">
    <CityIso3D v-if="use3D" ref="view3d" :live="live" :hue="hue" :now="now" :storm="storm" :winter-lights="lights"
      @quick="onQuick" @pick="onPick3d" @landmark="onLandmark" @tags="tags = $event" @failed="use3D = false; notify3dFailed()" />
    <div v-else class="flat"><ColossusView :live="live" :hue="hue" :now="now" :storm="storm" @pick="onPick2d" @quick="onQuick" /></div>
    <div v-if="!use3D && night > 0.02" class="nightveil" aria-hidden="true"><i v-if="warmGlow" class="warm" /></div>

    <!-- Schnellinfo (langes Druecken) -->
    <transition name="pop">
      <div v-if="quick && quickInfo" class="card qcard" :style="quickStyle" role="dialog">
        <button class="x" :title="$t('Schließen')" @click="quick = null"><X :size="15" /></button>
        <h3>{{ $t(quickInfo.name) }} <small>{{ $t(`Stufe ${quickInfo.lv}`) }}</small></h3>
        <p v-if="quickInfo.effect" class="eff"><span>{{ quickInfo.effect }}</span></p>
        <p v-if="quickInfo.next" class="costs"><span v-for="k in RESOURCE_KEYS" v-show="quickInfo.next.cost[k]" :key="k" :class="[k, { no: live.res[k] < quickInfo.next.cost[k] }]">{{ $t(RES_LABEL[k]) }} {{ fmt(quickInfo.next.cost[k]) }}</span><span class="tm">⏱ {{ fmtDur(quickInfo.next.time) }}</span></p>
        <p :class="quickInfo.busy ? 'busy' : quickInfo.ok ? 'okk' : 'muted'">{{ quickInfo.status }}</p>
        <div class="acts"><button @click="quickOpen">{{ $t('Details') }}</button></div>
      </div>
    </transition>

    <!-- Namensschilder -->
    <div v-if="use3D" class="tags">
      <button v-for="t in shownTags" :key="t.id" :class="['tag', { lm: !!t.lm, busy: t.progress !== undefined, on: sel?.id === t.id, locked: !!t.locked, empty: !!t.b && !t.level && !t.locked && t.progress === undefined, room: !!t.b && !t.mini, mini: !!t.mini }]" :data-tag="t.id"
        :style="{ transform: `translate(${t.x}px, ${t.y}px) ${t.mini ? 'translate(-50%, -50%)' : 'translate(-50%, -100%)'}` }" @pointerdown="view3d?.pointerDown($event)" @wheel.prevent="view3d?.wheel($event)" @contextmenu.prevent @click.stop="tagTap(t.id)">
        <span v-if="!t.mini" class="nm">{{ $t(tagName(t)) }}</span>
        <component :is="LM[t.lm].icon" v-else-if="t.lm" :size="12" :aria-label="$t(tagName(t))" />
        <span v-if="t.locked" class="lk"><Lock :size="10" /> {{ t.locked }}</span>
        <span v-else-if="t.b" :class="['lv', { up: t.up }]"><ArrowUp v-if="t.up" :size="10" :stroke-width="3" />{{ t.level }}</span>
        <i v-if="t.progress !== undefined" class="pg"><b :style="{ width: Math.round(t.progress * 100) + '%' }" /></i>
      </button>
    </div>

    <!-- Karte zum angetippten Gebäude -->
    <transition name="pop">
      <div v-if="sel" class="card" :style="cardStyle" role="dialog">
        <button class="x" :title="$t('Schließen')" @click="sel = null"><X :size="15" /></button>
        <template v-if="sel.b">
          <h3>{{ $t(BUILDINGS[sel.b].name) }} <small>{{ $t(`Stufe ${live.buildings[sel.b] ?? 0}`) }}</small></h3>
          <p>{{ $t(BUILDINGS[sel.b].desc) }}</p>
          <p v-if="selLock" class="busy">{{ $t(`🔒 Dieser Raum wird mit Kolossherz Stufe ${selLock} freigelegt.`) }}</p>
          <p v-if="selQueue" class="busy">{{ $t(`Ausbau auf Stufe ${selQueue.level} · noch ${fmtDur(selQueue.finishAt - now)}`) }}</p>
          <template v-if="selInfo && !selLock">
            <p v-if="selInfo.now || selInfo.next" class="eff"><span v-if="selInfo.now">{{ selInfo.now }}</span><template v-if="selInfo.next"><span v-if="selInfo.now" class="ar">➜</span><b>{{ selInfo.next }}</b></template></p>
            <template v-if="selInfo.lv < selInfo.cap && !selQueue">
              <p class="costs"><span v-for="k in RESOURCE_KEYS" v-show="selInfo.cost[k]" :key="k" :class="[k, { no: live.res[k] < selInfo.cost[k] }]">{{ $t(RES_LABEL[k]) }} {{ fmt(selInfo.cost[k]) }}</span><span class="tm">⏱ {{ fmtDur(selInfo.time) }}</span></p>
              <ReqList v-if="selInfo.req" class="cityreq" :checks="selInfo.reqs.missing" jumpable :state="live" :target="buildingTarget(sel.b, selInfo.lv + 1)" @jump="onReqJump" />
              <p v-else-if="selInfo.slotFree && selInfo.lack" class="warn">{{ $t(`Es fehlen: ${selInfo.lack}`) }}</p>
              <p v-else-if="selInfo.queueFull" class="muted">{{ $t('Bauplatz und Warteschlange sind belegt.') }}</p>
              <p v-else-if="!selInfo.slotFree && !selInfo.canQueue" class="muted">{{ $t('Der Bauplatz ist gerade belegt.') }}</p>
            </template>
            <p v-else-if="selInfo.lv >= selInfo.cap" class="muted">{{ $t(`🔒 Grenze ${selInfo.cap} erreicht: Kolossherz ausbauen.`) }}</p>
          </template>
          <div class="acts">
            <button v-if="selLock" class="primary" @click="act('herz')"><Hammer :size="15" /> {{ $t('Zum Kolossherz') }}</button>
            <template v-else-if="selInfo && !selQueue && selInfo.lv < selInfo.cap && !selInfo.req">
              <button v-if="selInfo.slotFree" class="primary" :disabled="busyBuild || !!selInfo.lack" @click="buildNow(false)"><Hammer :size="15" /> {{ selInfo.lv ? $t(`Ausbauen auf ${selInfo.lv + 1}`) : $t('Bauen') }}</button>
              <button v-else-if="selInfo.canQueue" class="primary" :disabled="busyBuild || selInfo.qLack" @click="buildNow(true)">{{ $t(`⏳ In Warteschlange (+${Math.round((selInfo.qCost?.surcharge ?? 0) * 100)} %)`) }}</button>
            </template>
            <button @click="act('bau')">{{ $t('Details') }}</button>
            <button v-if="ACTION[sel.b]" @click="act('extra')"><component :is="ACTION[sel.b]!.icon" :size="15" /> {{ $t(ACTION[sel.b]!.label) }}</button>
          </div>
        </template>
        <template v-else-if="sel.lm">
          <h3><component :is="LM[sel.lm].icon" :size="17" /> {{ $t(LM[sel.lm].name) }}</h3>
          <p>{{ LM[sel.lm].text() }}</p>
          <div class="acts"><button class="primary" @click="act('lm')">{{ sel.lm === 'turm' ? $t('Turm betreten') : sel.lm === 'dock' ? $t('Flotten ansehen') : $t('Zum Basar') }}</button></div>
        </template>
      </div>
    </transition>


    <!-- Sternenwinter -->
    <transition name="pop">
      <div v-if="winterOpen && winter.active" class="card wcard" role="dialog">
        <button class="x" :title="$t('Schließen')" @click="winterOpen = false"><X :size="15" /></button>
        <h3><Snowflake :size="17" class="wico" /> {{ $t('Sternenwinter') }} <small>{{ winterDays === 1 ? $t('noch 1 Tag') : $t(`noch ${winterDays} Tage`) }}</small></h3>
        <p>{{ $t('Jedes Winterlicht entzündet Laternen in deiner Stadt. Bei 30 Lichtern leuchtet ein Stern über dem Kolossherz.') }}</p>
        <div class="wbar"><b :style="{ width: Math.min(100, lights / winterMax * 100) + '%' }" /><i v-for="g in WINTER_GOALS" :key="g" :class="{ ok: lights >= g }" :style="{ left: g / winterMax * 100 + '%' }">{{ g }}</i></div>
        <p class="wnum"><b>{{ lights === 1 ? $t('1 Licht') : $t(`${lights} Lichter`) }}</b> · <span v-if="winterGoal">{{ $t(`nächstes Ziel: ${winterGoal}`) }}</span><span v-else class="done">{{ $t('alle Ziele erreicht: Lichterwal') }}</span></p>
        <ul class="wgain">
          <li><span>{{ $t('Raubzug gegen wilde Wale gewonnen') }}</span><b>+{{ WINTER_GAIN.raid }}</b></li>
          <li><span>{{ $t('Feld erfolgreich abgeerntet') }}</span><b>+{{ WINTER_GAIN.harvest }}</b></li>
          <li><span>{{ $t('Piratenangriff abgewehrt') }}</span><b>+{{ WINTER_GAIN.pirates }}</b></li>
        </ul>
        <p class="muted">{{ $t('Die Belohnungen holst du in den Wintermissionen ab.') }}</p>
      </div>
    </transition>

    <!-- Kamera -->
    <div class="cam">
      <button v-if="winter.active" :class="['wint', { on: winterOpen }]" :title="$t('Sternenwinter: Winterlichter fangen')" @click="toggleWinter"><Snowflake :size="15" /><b>{{ lights }}</b></button>
      <template v-if="use3D">
        <button :title="$t('Herauszoomen')" @click="view3d?.zoom(-1)"><ZoomOut :size="16" /></button>
        <button :title="$t('Zur Mitte')" @click="view3d?.recenter()"><LocateFixed :size="16" /></button>
        <button :title="$t('Hineinzoomen')" @click="view3d?.zoom(1)"><ZoomIn :size="16" /></button>
        <button class="rot" :title="$t('Nach links drehen')" @click="view3d?.rotate(-1)"><RotateCcw :size="16" /></button>
        <button class="rot" :title="$t('Nach rechts drehen')" @click="view3d?.rotate(1)"><RotateCw :size="16" /></button>
      </template>
      <button class="dim" :title="use3D ? $t('Zur 2D-Ansicht (spart Akku)') : $t('Zur 3D-Ansicht')" @click="toggle3D">{{ use3D ? '2D' : '3D' }}</button>
    </div>
    <p v-if="use3D && !(winterOpen && winter.active)" class="hint">{{ $t('Ziehen = verschieben · Mausrad = Zoom · rechte Maustaste = drehen · Gebäude antippen') }}</p>
  </div>
</template>

<style scoped>
.cityview { position: absolute; inset: 0; overflow: hidden;
  background: radial-gradient(ellipse at 30% 20%, rgba(90,50,170,0.35), transparent 60%), radial-gradient(ellipse at 80% 80%, rgba(20,90,170,0.3), transparent 60%), #04050c; }
.cityview :deep(.c3d) { position: absolute; inset: 0; }
.flat { position: absolute; top: 112px; left: 0; right: 0; bottom: 70px; display: grid; place-items: center; padding: 0 14px; }
@media (min-width: 761px) and (min-height: 521px) { .flat { left: 340px; } }
@media (max-width: 760px) { .flat { top: calc(100px + var(--bar2, 0px)); bottom: calc(var(--base-space, 0px) + 56px); padding: 0 8px; } }
@media (max-height: 520px) { .flat { top: 50px; bottom: 50px; left: 48vw; } }
.flat :deep(.cview) { width: min(980px, 100%); }
.tags { position: absolute; inset: 0; pointer-events: none; }
.tag { position: absolute; left: 0; top: 0; pointer-events: auto; touch-action: none; display: inline-flex; align-items: center; gap: 5px; padding: 3px 4px 3px 9px !important; border-radius: 999px !important;
  font-size: 11px; font-weight: 600; white-space: nowrap; color: #eef2ff; will-change: transform;
  /* Schilder folgen der Kamera direkt (die Knopf-Übergänge für transform ließen sie hinterherschwimmen und überlappen) */
  transition: box-shadow .25s ease, border-color .25s ease, opacity .25s ease;
  background: linear-gradient(160deg, rgba(20,26,60,0.78), rgba(8,11,28,0.82)) !important; border: 1px solid rgba(150,180,255,0.35) !important;
  backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: 0 6px 18px rgba(0,0,0,0.4) !important; }
.tag::after { content: ''; position: absolute; left: 50%; bottom: -5px; width: 1px; height: 5px; background: rgba(170,200,255,0.5); }
.tag .lv { min-width: 18px; height: 18px; border-radius: 9px; display: grid; place-items: center; font-size: 10.5px; color: #1a1204; background: linear-gradient(135deg, #ffd76a, #ffb36a); }
.tag.lm { border-color: rgba(190,150,255,0.6) !important; color: #e6d8ff; padding-right: 9px !important; }
.tag.busy { border-color: rgba(127,227,255,0.7) !important; }
.tag .pg { position: absolute; left: 9px; right: 9px; bottom: 2px; height: 2px; border-radius: 1px; background: rgba(255,255,255,0.12); overflow: hidden; }
.tag .pg b { display: block; height: 100%; background: var(--cyan); }
.tag .lv.up { display: inline-flex; gap: 1px; padding: 0 4px; background: linear-gradient(135deg, #7dffb0, #3fd98a); }
.tag .lk { display: inline-flex; align-items: center; gap: 2px; font-size: 10px; color: #b8c2e6; padding-right: 3px; }
.tag.locked { opacity: 0.7; } .tag.empty { opacity: 0.8; border-style: dashed !important; }
.tag.mini::after { display: none; }
.tag.room { font-size: 10.5px; }
.tag.mini { padding: 2px !important; gap: 0; }
.tag.mini .lk { padding: 0 3px; }
.tag.on { border-color: var(--gold) !important; box-shadow: 0 0 16px rgba(255,215,106,0.4) !important; }
.card { position: absolute; z-index: 3; padding: 12px 14px; border-radius: 18px;
  background: linear-gradient(160deg, rgba(22,28,64,0.92), rgba(8,11,28,0.95)); border: 1px solid var(--line-strong);
  backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5); box-shadow: 0 18px 50px rgba(0,0,0,0.55); }
.card h3 { margin: 0 24px 4px 0; font-size: 16px; display: flex; align-items: center; gap: 7px; }
.card h3 small { font-family: var(--font); font-weight: 600; font-size: 11px; color: var(--gold); letter-spacing: 0; }
.card p { margin: 0 0 8px; font-size: 12px; color: var(--muted); line-height: 1.45; }
.card p.busy { color: var(--cyan); }
.card p.eff { display: flex; flex-wrap: wrap; gap: 4px 6px; align-items: center; color: #dfe4f7; }
.card p.eff .ar { color: var(--gold); }
.card p.eff b { color: var(--mint); font-weight: 600; }
.card p.costs { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 12px; }
.card .costs .erz { color: #e0a878; } .card .costs .kristall { color: #7fe3ff; } .card .costs .plasma { color: #ff8ae0; }
.card .costs .no { opacity: 0.5; }
.card .costs .tm { color: #dfe4f7; }
.card p.warn { color: #ffb38a; }
.card p.muted { color: var(--muted); }
.card .x { width: 32px; height: 32px; display: grid; place-items: center; border-radius: 10px !important; }
/* Globale Kartenknöpfe sind dunkel beschriftet: das Schließen-Kreuz muss hell sein */
.card .x { color: #dfe7ff !important; opacity: 0.85; }
.card .x:hover { opacity: 1; background: rgba(255,255,255,0.1) !important; }
.card .x { position: absolute; top: 8px; right: 8px; border: none !important; background: none !important; box-shadow: none !important; padding: 3px !important; }
.acts { display: flex; flex-wrap: wrap; gap: 6px; }
.acts button:not(.primary) { background: rgba(30,40,90,0.7) !important; color: var(--text) !important; box-shadow: none !important; border-color: var(--line-strong) !important; font-weight: 600; }
.acts button { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px !important; font-size: 12.5px; }
.pop-enter-active, .pop-leave-active { transition: opacity .22s cubic-bezier(.2,.8,.3,1), scale .22s cubic-bezier(.2,.8,.3,1); }
.pop-enter-from, .pop-leave-to { opacity: 0; scale: 0.96; }
.cam { position: absolute; right: 14px; bottom: 16px; display: flex; gap: 6px; z-index: 2; }
.cam button { width: 38px; height: 36px; display: grid; place-items: center; padding: 0 !important; border-radius: 12px !important; background: rgba(8,12,30,0.72) !important; }
.cam .dim { font-weight: 700; font-size: 12px; }
.cam .wint { width: auto; min-width: 38px; display: inline-flex; align-items: center; justify-content: center; gap: 4px; padding: 0 9px !important; color: #ffe2a0 !important; border-color: rgba(255,210,122,0.45) !important; }
.cam .wint b { font-size: 12px; font-weight: 700; }
.cam .wint.on { box-shadow: 0 0 16px rgba(255,200,110,0.45) !important; }
.wcard { right: 14px; bottom: 64px; width: 310px; z-index: 4; }
.wcard .wico { color: #ffd27a; }
.wbar { position: relative; height: 8px; margin: 4px 4px 22px; border-radius: 4px; background: rgba(255,255,255,0.1); }
.wbar b { position: absolute; left: 0; top: 0; bottom: 0; border-radius: 4px; background: linear-gradient(90deg, #ffe2a0, #ffb25e); box-shadow: 0 0 10px rgba(255,190,100,0.5); transition: width .4s cubic-bezier(.2,.8,.3,1); }
.wbar i { position: absolute; top: 11px; transform: translateX(-50%); font-style: normal; font-size: 10.5px; color: var(--muted); }
.wbar i::before { content: ''; position: absolute; left: 50%; top: -14px; width: 2px; height: 10px; margin-left: -1px; border-radius: 1px; background: rgba(255,255,255,0.35); }
.wbar i:last-child { transform: translateX(-100%); }
.wbar i:last-child::before { left: auto; right: 0; }
.wbar i.ok { color: #ffd27a; }
.card p.wnum { color: #dfe4f7; } .card p.wnum b { color: #ffd27a; } .card p.wnum .done { color: var(--mint); }
.wgain { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 3px; font-size: 12px; }
.wgain li { display: flex; justify-content: space-between; gap: 10px; color: #dfe4f7; }
.wgain b { color: #ffd27a; }
.hint { position: absolute; left: 50%; bottom: 74px; transform: translateX(-50%); margin: 0; font-size: 11px; color: rgba(200,210,255,0.55); pointer-events: none; white-space: nowrap; }
/* Desktop: Basisfenster links lässt Platz */
@media (min-width: 761px) and (min-height: 521px) { .hint { left: calc(50% + 170px); } }
@media (max-width: 760px) {
  .card { left: 8px; right: 8px; width: auto; bottom: calc(var(--base-space, 0px) + 12px); top: auto; max-height: 60vh; overflow-y: auto; z-index: 6; }
  .cam { bottom: calc(var(--base-space, 0px) + 70px); right: 10px; flex-direction: column; }
  .cam .rot { display: none; }
  .cam .wint { width: 38px; min-width: 0; height: 44px; flex-direction: column; gap: 1px; padding: 0 !important; }
  .cam .wint b { font-size: 11px; }
  .wopen .cam { display: none; }
  .hint { display: none; }
}
@media (max-height: 520px) { .hint { display: none; } .cam { bottom: 10px; } .wcard { bottom: 56px; max-height: calc(100vh - 110px); overflow-y: auto; } }
/* v0.105 p2: Nachtschleier in der 2D-Stadt und Schnellinfo */
.nightveil { position: absolute; inset: 0; pointer-events: none; z-index: 1; opacity: var(--nk, 0); background: linear-gradient(180deg, rgba(2,4,24,0.62), rgba(6,8,30,0.38) 55%, rgba(2,4,18,0.5)); transition: opacity 1.2s ease; }
.nightveil .warm { position: absolute; inset: 0; background: radial-gradient(ellipse 30% 22% at 28% 62%, rgba(255,184,102,0.28), transparent 70%), radial-gradient(ellipse 30% 22% at 52% 56%, rgba(255,184,102,0.24), transparent 70%), radial-gradient(ellipse 30% 22% at 76% 62%, rgba(255,184,102,0.28), transparent 70%); mix-blend-mode: screen; }
.qcard p.okk { color: var(--mint); }
@media (max-width: 760px) { .qcard { max-height: 50vh; } }
@media (prefers-reduced-motion: reduce) { .nightveil { transition: none; } }
.km-lessmotion .nightveil { transition: none; }
</style>
