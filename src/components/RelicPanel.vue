<script setup lang="ts">
// Relikt-Puzzles: 6 Fragmente je Relikt sammeln, doppelte auf dem Markt tauschen, vollständige Relikte geben Boni.
import { computed, ref } from 'vue'
import { Repeat } from 'lucide-vue-next'
import { api, errMsg, failMsg } from '../firebase'
import { RELICS, RELIC_KEYS, RELIC_PIECES, fragKey, fragName, hasAllPieces, spareFragments, swapCost, type RelicKey } from '../shared/relics'
import type { PlayerState } from '../shared/economy'
import { toast } from '../toast'
import { sfx } from '../sound'

const props = defineProps<{ live: PlayerState }>()
const busy = ref('')
const error = ref('')
const done = (r: RelicKey) => (props.live.relics ?? []).includes(r)
const count = (r: RelicKey, n: number) => props.live.fragments?.[fragKey(r, n)] ?? 0
const owned = (r: RelicKey) => Array.from({ length: RELIC_PIECES }, (_, i) => count(r, i + 1) > 0).filter(Boolean).length
const celebrate = ref<RelicKey | null>(null)
/** Übrige Fragmente, die man gegen fehlende Teile tauschen kann. */
const spare = computed(() => spareFragments(props.live.fragments, props.live.relics))
const missing = (r: RelicKey) => Array.from({ length: RELIC_PIECES }, (_, i) => i + 1).filter((n) => count(r, n) === 0)
async function swap(r: RelicKey, n: number) {
  const k = fragKey(r, n)
  busy.value = k; error.value = ''
  try {
    await api.swapFragments({ want: k })
    sfx('reward')
    toast(`${fragName(k)} eingetauscht`, `${swapCost(n)} doppelte Fragmente abgegeben`, 'success', 4000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = '' }
}
/** Farbe je Relikt. */
const COL: Record<RelicKey, string> = { gesang: '#ffd76a', sternkarte: '#7fe3ff', urpanzer: '#b9a8ff', zeitkristall: '#7dffb0', brutsamen: '#ff8ae0' }
/** Sechseck aus sechs Keilen: jedes Fragment ist ein Keil, mit kleinem Spalt dazwischen. */
const WEDGES = Array.from({ length: RELIC_PIECES }, (_, k) => {
  const pt = (a: number, r: number) => [50 + Math.cos(a) * r, 50 + Math.sin(a) * r]
  const a0 = (-90 + k * 60) * Math.PI / 180, a1 = (-90 + (k + 1) * 60) * Math.PI / 180
  const p = [[50, 50], pt(a0, 46), pt(a1, 46)]
  const cx = (p[0][0] + p[1][0] + p[2][0]) / 3, cy = (p[0][1] + p[1][1] + p[2][1]) / 3
  return p.map(([x, y]) => `${(cx + (x - cx) * 0.9).toFixed(2)},${(cy + (y - cy) * 0.9).toFixed(2)}`).join(' ')
})
async function complete(r: RelicKey) {
  busy.value = r; error.value = ''
  try {
    await api.completeRelic({ relic: r })
    celebrate.value = r; setTimeout(() => { celebrate.value = null }, 2600)
    sfx('reward')
    toast(`${RELICS[r].icon} ${RELICS[r].name} vollendet!`, `Dauerhaft: ${RELICS[r].bonus}`, 'epic', 6000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = '' }
}
</script>

<template>
  <div class="relics">
    <h4>{{ $t('🧩 Relikt-Puzzles') }}</h4>
    <p class="lead">{{ $t('Fragmente findest du bei Siegen über wilde Kolosse (35 %), bei Expeditionen (40 %), beim Piratenschwarm und im Minispiel (ab 20 Punkten). Das sechste Teil jedes Relikts ist selten. Doppelte Teile tauschst du hier gegen fehlende: 3 doppelte für ein Teil, 5 für das seltene sechste. Ein vollständiges Relikt stärkt deinen Koloss für immer.') }}</p>
    <div class="spare"><Repeat :size="14" /> <span v-html="$tr(`Doppelte Fragmente zum Tauschen: <b>${spare}</b>`)" /></div>
    <div class="grid">
      <div v-for="r in RELIC_KEYS" :key="r" :class="['relic', { done: done(r), ready: !done(r) && hasAllPieces(live.fragments, r), spin: celebrate === r }]">
        <div class="row" :style="{ '--c': COL[r] }">
          <svg class="hex" viewBox="0 0 100 100" :aria-label="$t(`${owned(r)} von ${RELIC_PIECES} Teilen`)">
            <defs><radialGradient :id="`g-${r}`" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="#fff" stop-opacity="0.95" /><stop offset="55%" :stop-color="COL[r]" /><stop offset="100%" :stop-color="COL[r]" stop-opacity="0.55" /></radialGradient></defs>
            <polygon points="50,2 91.6,26 91.6,74 50,98 8.4,74 8.4,26" class="frame" />
            <polygon v-for="n in RELIC_PIECES" :key="n" :points="WEDGES[n - 1]" :class="['w', { have: done(r) || count(r, n) > 0, rare: n === RELIC_PIECES }]" :style="{ '--i': n, ...(done(r) || count(r, n) > 0 ? { fill: `url(#g-${r})` } : {}) }">
              <title>{{ $t(RELICS[r].pieces[n - 1]) }}{{ count(r, n) > 1 ? ` (${count(r, n)}×)` : '' }}</title>
            </polygon>
            <text x="50" y="56" text-anchor="middle" class="ic">{{ RELICS[r].icon }}</text>
          </svg>
          <div class="info">
            <div class="top"><strong>{{ $t(RELICS[r].name) }}</strong><span class="cnt">{{ done(r) ? $t('vollendet') : `${owned(r)}/${RELIC_PIECES}` }}</span></div>
            <small class="bonus">{{ $t(RELICS[r].bonus) }}</small>
            <div class="chips">
              <span v-for="n in RELIC_PIECES" :key="n" :class="['chip', { have: done(r) || count(r, n) > 0, rare: n === RELIC_PIECES }]">{{ $t(RELICS[r].pieces[n - 1]) }}<b v-if="count(r, n) > 1">×{{ count(r, n) }}</b></span>
            </div>
          </div>
        </div>
        <p v-if="!done(r)" class="lore">{{ $t(RELICS[r].lore) }}</p>
        <div v-if="!done(r) && missing(r).length && spare >= 3" class="swap">
          <span class="lbl"><Repeat :size="13" /> {{ $t('Eintauschen') }}</span>
          <button v-for="n in missing(r)" :key="n" :class="['sw', { rare: n === RELIC_PIECES }]" :disabled="!!busy || spare < swapCost(n)"
            :title="$t(`${RELICS[r].pieces[n - 1]} für ${swapCost(n)} doppelte Fragmente`)" @click="swap(r, n)">
            {{ $t(RELICS[r].pieces[n - 1]) }} <b>{{ swapCost(n) }}</b>
          </button>
        </div>
        <button v-if="!done(r) && hasAllPieces(live.fragments, r)" class="go" :disabled="!!busy" @click="complete(r)">{{ $t('Relikt zusammensetzen') }}</button>
      </div>
    </div>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.relics { display: grid; gap: 6px; margin-bottom: 8px; }
h4 { margin: 0; font-family: var(--display); color: #ffd76a; }
.lead { margin: 0; font-size: 11.5px; color: var(--muted); }
.grid { display: grid; gap: 7px; perspective: 900px; }
.relic { border-radius: 14px; padding: 9px 10px; display: grid; gap: 6px; background: linear-gradient(160deg, rgba(40,32,90,0.5), rgba(10,14,34,0.6)); border: 1px solid rgba(201,182,255,0.25);
  transform-style: preserve-3d; transition: transform .5s cubic-bezier(.2,.8,.3,1), box-shadow .4s; }
.relic.ready { border-color: rgba(255,215,106,0.7); box-shadow: 0 0 22px rgba(255,215,106,0.25); animation: breathe 1.8s ease-in-out infinite; }
.relic.done { border-color: rgba(125,255,176,0.55); background: linear-gradient(160deg, rgba(30,90,70,0.45), rgba(10,14,34,0.6)); }
.relic.spin { animation: spin3d 2.4s cubic-bezier(.2,.8,.3,1); }
@keyframes breathe { 50% { transform: translateZ(14px) rotateX(4deg); } }
@keyframes spin3d { 0% { transform: rotateY(0) scale(1); } 40% { transform: rotateY(540deg) scale(1.08); box-shadow: 0 0 60px rgba(255,215,106,0.7); } 100% { transform: rotateY(720deg) scale(1); } }
.row { display: grid; grid-template-columns: 76px 1fr; gap: 10px; align-items: center; }
.hex { width: 76px; height: 76px; overflow: visible; filter: drop-shadow(0 6px 14px rgba(0,0,0,0.45)); }
.hex .frame { fill: rgba(8,11,28,0.7); stroke: color-mix(in srgb, var(--c) 45%, transparent); stroke-width: 1.5; }
.hex .w { fill: rgba(255,255,255,0.04); stroke: rgba(170,190,255,0.28); stroke-width: 1; stroke-dasharray: 3 2.5; transition: fill .4s, opacity .4s; }
.hex .w.rare:not(.have) { stroke: rgba(255,138,224,0.7); }
.hex .w.have { stroke: color-mix(in srgb, var(--c) 80%, #fff); stroke-dasharray: none; filter: drop-shadow(0 0 4px var(--c)); animation: snap .5s cubic-bezier(.2,.8,.3,1) both; animation-delay: calc(var(--i) * 50ms); transform-origin: 50px 50px; }
@keyframes snap { from { opacity: 0; transform: scale(1.12); } }
.hex .ic { font-size: 22px; dominant-baseline: middle; opacity: 0.35; }
.relic.done .hex .ic, .relic.ready .hex .ic { opacity: 1; }
.info { display: grid; gap: 3px; min-width: 0; }
.top { display: flex; align-items: baseline; gap: 8px; }
.top strong { font-family: var(--display); font-size: 13.5px; }
.bonus { color: var(--mint); font-size: 11.5px; }
.cnt { margin-left: auto; font-size: 11.5px; color: var(--muted); font-variant-numeric: tabular-nums; white-space: nowrap; }
.relic.done .cnt { color: var(--mint); }
.chips { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 2px; }
.chip { font-size: 10px; padding: 1px 6px; border-radius: 999px; color: var(--muted); border: 1px dashed rgba(170,190,255,0.25); white-space: nowrap; }
.chip.have { color: #0b0f22; border: 1px solid transparent; background: color-mix(in srgb, var(--c) 85%, #fff); font-weight: 600; }
.chip.rare:not(.have) { border-color: rgba(255,138,224,0.55); }
.chip b { margin-left: 3px; }
.lore { margin: 0; font-size: 11px; color: var(--muted); font-style: italic; }
.go { border-radius: 10px; padding: 7px; font-weight: 700; color: #1a1204; border: none; background: linear-gradient(100deg, #ffd76a, #ffb36a); }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
.spare { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); padding: 6px 10px; border-radius: 10px;
  background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); border: 1px solid var(--line); }
.spare b { color: var(--gold); font-variant-numeric: tabular-nums; }
.swap { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; }
.swap .lbl { display: inline-flex; align-items: center; gap: 4px; font-size: 11px; color: var(--cyan); margin-right: 2px; }
.sw { font-size: 11px; padding: 3px 9px; border-radius: 999px; color: var(--text); border: 1px solid rgba(127,227,255,0.45);
  background: linear-gradient(100deg, rgba(127,227,255,0.16), rgba(185,168,255,0.16)); transition: transform .25s cubic-bezier(.2,.8,.3,1), box-shadow .25s; }
.sw:not(:disabled):hover { transform: translateY(-1px); box-shadow: 0 0 12px rgba(127,227,255,0.35); }
.sw.rare { border-color: rgba(255,138,224,0.6); }
.sw b { margin-left: 4px; color: var(--gold); }
.sw:disabled { opacity: 0.45; }
</style>
