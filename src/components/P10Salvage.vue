<script setup lang="ts">
// Bergung: Tippe Gruppen gleicher Trümmerteile. Sie verschmelzen zur nächsten Stufe: Schrott, Platte, Zahnrad, Bauteil. Ein Bauteil wird eingebaut. 20 Züge.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Hexagon, Layers, Cog, Cpu } from 'lucide-vue-next'
import { t as tl } from '../i18n'
import { lessMotion } from '../prefs'
import { sfx } from '../sound'
import { playNote, playMiss } from '../p10audio'
import { newSalvage, tapSalvage, groupAt, hasMove, salvageScore, SALV_W, SALV_MOVES, SALV_TOP, SALV_MIN, SALV_TIERS, P10_SECONDS } from '../shared/p10games'

const props = defineProps<{ seed: number }>()
const emit = defineEmits<{ done: [score: number]; hud: [h: { left: number; score: number; text: string }] }>()

const st = ref(newSalvage(props.seed))
const left = ref(P10_SECONDS.bergung)
const msg = ref('')
const popIdx = ref(-1)
const shake = ref(-1)
const ICONS = [Hexagon, Layers, Cog, Cpu]
let t0 = 0, tick = 0, finished = false, endT = 0, popT = 0
const score = computed(() => salvageScore(st.value.raw))
const can = computed(() => st.value.grid.map((t, i) => t === SALV_TOP || groupAt(st.value.grid, i).length >= SALV_MIN))
const emitHud = () => emit('hud', { left: left.value, score: score.value, text: tl(`Züge ${st.value.moves}/${SALV_MOVES}`) })

function tap(i: number) {
  if (finished || st.value.moves <= 0) return
  const r = tapSalvage(st.value, i)
  if (!r.ok) { playMiss(); shake.value = i; window.clearTimeout(popT); popT = window.setTimeout(() => { shake.value = -1 }, 300); msg.value = tl('Dort passt nichts zusammen. Mindestens drei gleiche Teile müssen aneinanderliegen.'); return }
  st.value = r.state
  popIdx.value = i; window.clearTimeout(popT); popT = window.setTimeout(() => { popIdx.value = -1 }, 350)
  if (r.kind === 'deliver') { sfx('done'); playNote(76, 0.6, 0.14); msg.value = tl(`Bauteil eingebaut: +${r.gained}`) }
  else { sfx('click'); playNote(55 + r.tier * 4, 0.35, 0.1); msg.value = tl(`${r.size} Teile zu ${tl(SALV_TIERS[r.tier - 1])}: +${r.gained}`) }
  navigator.vibrate?.(8)
  emitHud()
  if (r.state.moves <= 0 || !hasMove(r.state.grid)) { endT = window.setTimeout(finish, lessMotion.value ? 300 : 800) }
}
function finish() { if (finished) return; finished = true; window.clearInterval(tick); emit('done', score.value) }
onMounted(() => {
  t0 = performance.now(); emitHud()
  tick = window.setInterval(() => { left.value = Math.max(0, Math.ceil(P10_SECONDS.bergung - (performance.now() - t0) / 1000)); emitHud(); if (left.value <= 0) finish() }, 250)
})
onBeforeUnmount(() => { window.clearInterval(tick); window.clearTimeout(endT); window.clearTimeout(popT) })
</script>

<template>
  <div class="sv" :class="{ calm: lessMotion }">
    <p class="goal">{{ $t('Tippe Gruppen von mindestens drei gleichen Teilen. Ein Bauteil tippst du zum Einbauen.') }}</p>
    <div class="grid" :style="{ '--w': SALV_W }" role="grid" :aria-label="$t('Trümmerfeld')">
      <button v-for="(tier, i) in st.grid" :key="i" type="button" class="cell" :class="['t' + tier, { can: can[i], pop: popIdx === i, bad: shake === i }]"
        :aria-label="$t(SALV_TIERS[tier - 1]) + (can[i] ? ', ' + $t('kann verschmelzen') : '')" :disabled="st.moves <= 0" @click="tap(i)">
        <component :is="ICONS[tier - 1]" :size="26" aria-hidden="true" />
      </button>
    </div>
    <div class="legend" aria-hidden="true"><span v-for="(n, k) in SALV_TIERS" :key="n" :class="'t' + (k + 1)"><component :is="ICONS[k]" :size="14" /> {{ $t(n) }}</span></div>
    <p class="msg" aria-live="polite">{{ msg }}</p>
    <p class="moves">{{ $t(`Züge übrig: ${st.moves}`) }} · {{ $t(`eingebaut: ${st.delivered}`) }}</p>
  </div>
</template>

<style scoped>
.sv { position: absolute; inset: 0; display: grid; grid-template-rows: auto auto auto minmax(18px, auto) auto; align-content: center; gap: 8px; padding: 8px 12px 10px; justify-items: center; }
.goal { margin: 0; text-align: center; font-size: 12px; color: var(--muted); }
.grid { display: grid; grid-template-columns: repeat(var(--w), 1fr); gap: 6px; width: min(100%, 340px, calc(100vh - 260px)); min-width: 220px; padding: 8px; border-radius: 18px; border: 1px solid rgba(255,190,110,0.22); background: linear-gradient(160deg, rgba(34,28,24,0.6), rgba(14,12,20,0.7)); }
.cell { aspect-ratio: 1; width: 100%; min-height: 0; padding: 0 !important; border-radius: 12px; display: grid; place-items: center; border: 1px solid rgba(255,255,255,0.12) !important; transition: transform .2s cubic-bezier(.2,.8,.3,1), box-shadow .2s; }
.t1 { color: #b8aea4; background: linear-gradient(160deg, rgba(90,80,74,0.7), rgba(40,34,32,0.8)) !important; }
.t2 { color: #7fe3ff; background: linear-gradient(160deg, rgba(40,90,120,0.7), rgba(16,36,60,0.85)) !important; }
.t3 { color: #c9b6ff; background: linear-gradient(160deg, rgba(80,60,140,0.75), rgba(28,20,64,0.9)) !important; }
.t4 { color: #ffd76a; background: linear-gradient(160deg, rgba(140,100,30,0.8), rgba(60,40,12,0.9)) !important; box-shadow: 0 0 14px rgba(255,200,80,0.45); }
.cell.can { border-color: rgba(255,255,255,0.4) !important; }
.cell:not(:disabled):hover { transform: translateY(-2px); }
.cell:focus-visible { outline: 2px solid #ffd76a; outline-offset: 2px; }
.cell.pop { animation: pop .35s cubic-bezier(.2,.8,.3,1); }
.cell.bad { animation: nope .3s; }
.calm .cell, .calm .cell.pop, .calm .cell.bad { animation: none; transition: none; }
@keyframes pop { 40% { transform: scale(1.22); } }
@keyframes nope { 25% { transform: translateX(-4px); } 75% { transform: translateX(4px); } }
.legend { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 12px; font-size: 11px; }
.legend span { display: inline-flex; align-items: center; gap: 4px; background: none !important; box-shadow: none !important; }
.msg { margin: 0; min-height: 18px; text-align: center; font-size: 12.5px; color: #ffe3b0; }
.moves { margin: 0; font-size: 13px; color: #dfe4f7; font-variant-numeric: tabular-nums; }
@media (max-height: 520px) {
  .sv { grid-template-columns: auto 1fr; grid-template-rows: auto auto auto auto; align-content: center; justify-items: start; column-gap: 14px; }
  .grid { grid-row: 1 / span 4; width: min(calc(100vh - 110px), 300px); min-width: 0; }
  .goal, .legend { display: none; }
  .cell svg { width: 20px; height: 20px; }
}
</style>
