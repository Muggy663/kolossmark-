<script setup lang="ts">
// Stadtansicht im Vollbild: der Rücken des eigenen Kolosses mit Namensschildern.
// Antippen eines Gebäudes oder Bauwerks öffnet eine kleine Karte mit den passenden Aktionen.
import { computed, defineAsyncComponent, ref } from 'vue'
import { ZoomIn, ZoomOut, LocateFixed, RotateCcw, RotateCw, Hammer, Rocket, Dna, Scale, Castle, Sun, Orbit, X, Navigation, Lock, ArrowUp } from 'lucide-vue-next'
import ColossusView from './ColossusView.vue'
import { BUILDING_UNLOCK, BUILDINGS, RESOURCE_KEYS, capacity, type BuildingKey, type PlayerState } from '../shared/economy'
import { RES_LABEL, fmt, fmtDur } from '../format'
import { webglOk, notify3dFailed } from '../webgl'
import type { CityTag, Landmark, MainView } from '../view'
const CityIso3D = defineAsyncComponent(() => import('./CityIso3D.vue'))

const props = defineProps<{ live: PlayerState; hue: number; now: number; storm?: boolean; towerBest?: number; fleetsOut?: number }>()
const emit = defineEmits<{ open: [b: BuildingKey | null, tab: string]; landmark: [id: Landmark]; view: [v: MainView] }>()

const use3D = ref(localStorage.getItem('km-3d') !== '0' && webglOk())
const view3d = ref<{ zoom: (d: number) => void; recenter: () => void; rotate: (d: number) => void; dragged: () => boolean; pointerDown: (e: PointerEvent) => void; wheel: (e: WheelEvent) => void } | null>(null)
const tags = ref<CityTag[]>([])
const sel = ref<CityTag | null>(null)
const selPos = ref({ x: 0, y: 0 })

const LM: Record<Landmark, { name: string; icon: typeof Castle; text: () => string }> = {
  turm: { name: 'Leerenturm', icon: Castle, text: () => `Höchste Etage: ${props.towerBest ?? 0}. Echo-Kämpfe ohne Verluste.` },
  dock: { name: 'Raumdock', icon: Navigation, text: () => props.fleetsOut ? `${props.fleetsOut} Flotte${props.fleetsOut > 1 ? 'n' : ''} unterwegs.` : 'Alle Flotten liegen im Dock.' },
  basar: { name: 'Nomaden-Basar', icon: Scale, text: () => 'Tausche Rohstoffe und Sondergüter mit den Nomaden.' },
}
const tagName = (t: CityTag) => t.b ? BUILDINGS[t.b].name : LM[t.lm!].name

/** Schilder entzerren: wichtige zuerst (gewählt, Baustelle, ausbaubar, gebaut, Bauwerke, leer, gesperrt).
 *  Überlappt ein Schild, wird es zur kleinen Plakette; überlappt auch die, bleibt es weg. */
const shownTags = computed(() => {
  const pri = (t: CityTag) => sel.value?.id === t.id ? 9 : t.progress !== undefined ? 8 : t.up ? 7 : t.b === 'nervenzentrum' ? 6.5 : t.lm ? 6 : t.level ? 5 : t.locked ? 1 : 3
  const box = (t: CityTag, mini: boolean) => {
    const w = mini ? (t.locked ? 34 : 26) : tagName(t).length * 6.3 + (t.b ? 34 : 20)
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
      if (t.mini || t.lm || pri(t) >= 8) { if (pri(t) < 8) continue } else { bx = box(t, true); if (placed.some((p) => hit(bx, p))) continue; t.mini = true }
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

function tagTap(id: string) { if (!view3d.value?.dragged()) pick(id) }
function pick(id: string) {
  const t = tags.value.find((x) => x.id === id)
  if (!t) return
  sel.value = t; selPos.value = { x: t.x, y: t.y }
}
function onPick3d(b: BuildingKey) { pick(b) }
function onLandmark(id: Landmark) { pick(id) }
function onPick2d(b: BuildingKey) { emit('open', b, 'bau') }
const selQueue = computed(() => {
  const b = sel.value?.b
  if (!b) return null
  return props.live.queue?.building === b ? props.live.queue : props.live.queue2?.building === b ? props.live.queue2 : null
})
const selLock = computed(() => { const b = sel.value?.b; const u = b ? BUILDING_UNLOCK[b] : 0; return u && props.live.buildings.nervenzentrum < u ? u : 0 })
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
  const w = Math.min(280, window.innerWidth - 24)
  const x = Math.min(window.innerWidth - w - 12, Math.max(12, selPos.value.x - w / 2))
  const below = selPos.value.y < 220
  return { left: `${x}px`, width: `${w}px`, ...(below ? { top: `${selPos.value.y + 34}px` } : { top: `${Math.max(70, selPos.value.y - 12)}px`, transform: 'translateY(-100%)' }) }
})
function toggle3D() {
  if (!use3D.value && !webglOk()) { notify3dFailed(); return }
  use3D.value = !use3D.value; localStorage.setItem('km-3d', use3D.value ? '1' : '0'); tags.value = []
}
const prodRes = RESOURCE_KEYS
</script>

<template>
  <div class="cityview" @pointerdown.self="sel = null">
    <CityIso3D v-if="use3D" ref="view3d" :live="live" :hue="hue" :now="now" :storm="storm"
      @pick="onPick3d" @landmark="onLandmark" @tags="tags = $event" @failed="use3D = false; notify3dFailed()" />
    <div v-else class="flat"><ColossusView :live="live" :hue="hue" :now="now" :storm="storm" @pick="onPick2d" /></div>

    <!-- Namensschilder -->
    <div v-if="use3D" class="tags">
      <button v-for="t in shownTags" :key="t.id" :class="['tag', { lm: !!t.lm, busy: t.progress !== undefined, on: sel?.id === t.id, locked: !!t.locked, empty: !!t.b && !t.level && !t.locked && t.progress === undefined, room: !!t.b && !t.mini, mini: !!t.mini }]" :data-tag="t.id"
        :style="{ transform: `translate(${t.x}px, ${t.y}px) ${t.mini ? 'translate(-50%, -50%)' : 'translate(-50%, -100%)'}` }" @pointerdown="view3d?.pointerDown($event)" @wheel.prevent="view3d?.wheel($event)" @contextmenu.prevent @click.stop="tagTap(t.id)">
        <span v-if="!t.mini" class="nm">{{ tagName(t) }}</span>
        <span v-if="t.locked" class="lk"><Lock :size="10" /> {{ t.locked }}</span>
        <span v-else-if="t.b" :class="['lv', { up: t.up }]"><ArrowUp v-if="t.up" :size="10" :stroke-width="3" />{{ t.level }}</span>
        <i v-if="t.progress !== undefined" class="pg"><b :style="{ width: Math.round(t.progress * 100) + '%' }" /></i>
      </button>
    </div>

    <!-- Karte zum angetippten Gebäude -->
    <transition name="pop">
      <div v-if="sel" class="card" :style="cardStyle" role="dialog">
        <button class="x" title="Schließen" @click="sel = null"><X :size="15" /></button>
        <template v-if="sel.b">
          <h3>{{ BUILDINGS[sel.b].name }} <small>Stufe {{ live.buildings[sel.b] ?? 0 }}</small></h3>
          <p>{{ BUILDINGS[sel.b].desc }}</p>
          <p v-if="selLock" class="busy">🔒 Dieser Raum wird mit Kolossherz Stufe {{ selLock }} freigelegt.</p>
          <p v-if="selQueue" class="busy">Ausbau auf Stufe {{ selQueue.level }} · noch {{ fmtDur(selQueue.finishAt - now) }}</p>
          <div class="acts">
            <button class="primary" @click="act(selLock ? 'herz' : 'bau')"><Hammer :size="15" /> {{ selLock ? 'Zum Kolossherz' : selQueue ? 'Bauplatz ansehen' : (live.buildings[sel.b] ?? 0) ? 'Ausbauen' : 'Bauen' }}</button>
            <button v-if="ACTION[sel.b]" @click="act('extra')"><component :is="ACTION[sel.b]!.icon" :size="15" /> {{ ACTION[sel.b]!.label }}</button>
          </div>
        </template>
        <template v-else-if="sel.lm">
          <h3><component :is="LM[sel.lm].icon" :size="17" /> {{ LM[sel.lm].name }}</h3>
          <p>{{ LM[sel.lm].text() }}</p>
          <div class="acts"><button class="primary" @click="act('lm')">{{ sel.lm === 'turm' ? 'Turm betreten' : sel.lm === 'dock' ? 'Flotten ansehen' : 'Zum Basar' }}</button></div>
        </template>
      </div>
    </transition>

    <!-- Rohstoffe -->
    <div class="hudres">
      <span v-for="k in prodRes" :key="k" :class="['rp', k, { full: live.res[k] >= capacity(live.buildings.lager) }]"><b>{{ fmt(live.res[k]) }}</b><small>{{ RES_LABEL[k] }}</small></span>
      <span class="rp chronit"><b>⧗ {{ live.chronit }}</b><small>Chronit</small></span>
    </div>

    <!-- Kamera -->
    <div class="cam">
      <template v-if="use3D">
        <button title="Herauszoomen" @click="view3d?.zoom(-1)"><ZoomOut :size="16" /></button>
        <button title="Zur Mitte" @click="view3d?.recenter()"><LocateFixed :size="16" /></button>
        <button title="Hineinzoomen" @click="view3d?.zoom(1)"><ZoomIn :size="16" /></button>
        <button class="rot" title="Nach links drehen" @click="view3d?.rotate(-1)"><RotateCcw :size="16" /></button>
        <button class="rot" title="Nach rechts drehen" @click="view3d?.rotate(1)"><RotateCw :size="16" /></button>
      </template>
      <button class="dim" :title="use3D ? 'Zur 2D-Ansicht (spart Akku)' : 'Zur 3D-Ansicht'" @click="toggle3D">{{ use3D ? '2D' : '3D' }}</button>
    </div>
    <p v-if="use3D" class="hint">Ziehen = verschieben · Mausrad = Zoom · rechte Maustaste = drehen · Gebäude antippen</p>
  </div>
</template>

<style scoped>
.cityview { position: absolute; inset: 0; overflow: hidden;
  background: radial-gradient(ellipse at 30% 20%, rgba(90,50,170,0.35), transparent 60%), radial-gradient(ellipse at 80% 80%, rgba(20,90,170,0.3), transparent 60%), #04050c; }
.cityview :deep(.c3d) { position: absolute; inset: 0; }
.flat { position: absolute; top: 112px; left: 0; right: 0; bottom: 70px; display: grid; place-items: center; padding: 0 14px; }
@media (min-width: 761px) and (min-height: 521px) { .flat { left: 340px; } }
@media (max-width: 760px) { .flat { top: 100px; bottom: calc(var(--base-space, 0px) + 56px); padding: 0 8px; } }
@media (max-height: 520px) { .flat { top: 50px; bottom: 50px; left: 48vw; } }
.flat :deep(.cview) { width: min(980px, 100%); }
.tags { position: absolute; inset: 0; pointer-events: none; }
.tag { position: absolute; left: 0; top: 0; pointer-events: auto; touch-action: none; display: inline-flex; align-items: center; gap: 5px; padding: 3px 4px 3px 9px !important; border-radius: 999px !important;
  font-size: 11px; font-weight: 600; white-space: nowrap; color: #eef2ff; will-change: transform;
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
.card .x { position: absolute; top: 8px; right: 8px; border: none !important; background: none !important; box-shadow: none !important; padding: 3px !important; }
.acts { display: flex; flex-wrap: wrap; gap: 6px; }
.acts button { display: inline-flex; align-items: center; gap: 6px; padding: 7px 12px !important; font-size: 12.5px; }
.pop-enter-active, .pop-leave-active { transition: opacity .22s cubic-bezier(.2,.8,.3,1), scale .22s cubic-bezier(.2,.8,.3,1); }
.pop-enter-from, .pop-leave-to { opacity: 0; scale: 0.96; }
.hudres { position: absolute; top: 66px; left: 50%; transform: translateX(-50%); display: flex; gap: 6px; z-index: 2; pointer-events: none; }
.rp { display: grid; justify-items: center; line-height: 1.1; padding: 5px 11px; border-radius: 14px; min-width: 64px;
  background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); border: 1px solid var(--line); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
.rp b { font-size: 13px; } .rp small { font-size: 9.5px; color: var(--muted); letter-spacing: 0.6px; text-transform: uppercase; }
.rp.erz b { color: #ffc58a; } .rp.kristall b { color: #9fe8ff; } .rp.plasma b { color: #ffa8e8; } .rp.chronit b { color: #c9b6ff; }
.rp.full { border-color: rgba(255,107,129,0.55); } .rp.full b { color: #ff6b81; }
.cam { position: absolute; right: 14px; bottom: 16px; display: flex; gap: 6px; z-index: 2; }
.cam button { width: 38px; height: 36px; display: grid; place-items: center; padding: 0 !important; border-radius: 12px !important; background: rgba(8,12,30,0.72) !important; }
.cam .dim { font-weight: 700; font-size: 12px; }
.hint { position: absolute; left: 50%; bottom: 74px; transform: translateX(-50%); margin: 0; font-size: 11px; color: rgba(200,210,255,0.55); pointer-events: none; white-space: nowrap; }
/* Desktop: Basisfenster links lässt Platz */
@media (min-width: 761px) and (min-height: 521px) { .hudres { left: calc(50% + 170px); } .hint { left: calc(50% + 170px); } }
@media (max-width: 760px) {
  .hudres { top: 58px; gap: 4px; } .rp { min-width: 0; padding: 4px 8px; } .rp b { font-size: 12px; }
  .cam { bottom: calc(var(--base-space, 0px) + 70px); right: 10px; flex-direction: column; }
  .cam .rot { display: none; }
  .hint { display: none; }
}
@media (max-height: 520px) { .hudres { top: 48px; left: auto; right: 12px; transform: none; } .hint { display: none; } .cam { bottom: 10px; } }
</style>
