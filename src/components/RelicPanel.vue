<script setup lang="ts">
// Relikt-Puzzles: 6 Fragmente je Relikt sammeln, doppelte auf dem Markt tauschen, vollständige Relikte geben Boni.
import { computed, onBeforeUnmount, ref } from 'vue'
import { Repeat } from 'lucide-vue-next'
import { api, errMsg, failMsg } from '../firebase'
import { RELICS, RELIC_KEYS, RELIC_PIECES, RELIC_MAX_LEVEL, FRAGMENT_CHANCE, fragKey, fragName, hasAllPieces, spareFragments, swapCost, relicLevel, nextLevelCost, relicSpares, relicBonusPct, type RelicKey } from '../shared/relics'
import type { PlayerState } from '../shared/economy'
import { toast } from '../toast'
import { t } from '../i18n'
import { sfx } from '../sound'

const props = defineProps<{ live: PlayerState }>()
const busy = ref('')
const error = ref('')
const done = (r: RelicKey) => (props.live.relics ?? []).includes(r)
const count = (r: RelicKey, n: number) => props.live.fragments?.[fragKey(r, n)] ?? 0
const owned = (r: RelicKey) => Array.from({ length: RELIC_PIECES }, (_, i) => count(r, i + 1) > 0).filter(Boolean).length
const celebrate = ref<RelicKey | null>(null)
const lvUp = ref<{ r: RelicKey; lv: number } | null>(null)
const level = (r: RelicKey) => relicLevel(props.live.relics, r)
const cost = (r: RelicKey) => nextLevelCost(level(r))
const have = (r: RelicKey) => relicSpares(props.live.fragments, r)
const pct = (r: RelicKey) => { const c = cost(r); return c ? Math.min(100, Math.round(have(r) / c * 100)) : 100 }
/** Eigene Sammlung: Teile (je Relikt höchstens 6) und vollendete Relikte, vollendete zählen voll. */
const pieces = computed(() => RELIC_KEYS.reduce((a, r) => a + (done(r) ? RELIC_PIECES : owned(r)), 0))
const doneCount = computed(() => RELIC_KEYS.filter(done).length)
const levelSum = computed(() => RELIC_KEYS.reduce((a, r) => a + Math.max(0, level(r) - 1), 0))
const unit = (r: RelicKey) => ({ gesang: 'Produktion', sternkarte: 'Flottentempo', urpanzer: 'Hülle aller Einheiten', zeitkristall: 'Bauzeit', brutsamen: 'Zuchtzeit' })[r]
const sign = (r: RelicKey) => r === 'zeitkristall' || r === 'brutsamen' ? '−' : '+'
const bonusAt = (r: RelicKey, lv: number) => `${sign(r)}${String(relicBonusPct(r, lv)).replace('.', ',')} %`
const pc = (x: number) => Math.round(x * 100)
/** Übrige Fragmente, die man gegen fehlende Teile tauschen kann. */
const spare = computed(() => spareFragments(props.live.fragments, props.live.relics))
const missing = (r: RelicKey) => Array.from({ length: RELIC_PIECES }, (_, i) => i + 1).filter((n) => count(r, n) === 0)
// Tausch gibt mehrere doppelte Fragmente ab: erst Kosten zeigen, dann mit zweitem Tipp tauschen
const armedSwap = ref('')
let armTimer: ReturnType<typeof setTimeout> | null = null
onBeforeUnmount(() => { if (armTimer) clearTimeout(armTimer) })
function askSwap(r: RelicKey, n: number) {
  const k = fragKey(r, n)
  if (armedSwap.value !== k) {
    armedSwap.value = k
    if (armTimer) clearTimeout(armTimer)
    armTimer = setTimeout(() => { armedSwap.value = '' }, 5000)
    return
  }
  armedSwap.value = ''
  void swap(r, n)
}
function askUp(r: RelicKey) {
  const k = 'up:' + r
  if (armedSwap.value !== k) {
    armedSwap.value = k
    if (armTimer) clearTimeout(armTimer)
    armTimer = setTimeout(() => { armedSwap.value = '' }, 5000)
    return
  }
  armedSwap.value = ''
  void upgrade(r)
}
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
async function upgrade(r: RelicKey) {
  busy.value = 'up:' + r; error.value = ''
  try {
    const res = await api.upgradeRelic({ relic: r })
    celebrate.value = r; setTimeout(() => { celebrate.value = null }, 2600)
    sfx('reward')
    lvUp.value = { r, lv: res.data.level }; setTimeout(() => { if (lvUp.value?.r === r) lvUp.value = null }, 6000)
    toast(`${RELICS[r].icon} ${RELICS[r].name}: Stufe ${res.data.level}`, `${bonusAt(r, res.data.level)} ${t(unit(r))} (${res.data.paid} doppelte Fragmente)`, 'epic', 6000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = '' }
}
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
    <p class="lead">{{ $t('Ein vollständiges Relikt stärkt deinen Koloss für immer. Fragmente sind selten: Alle fünf Relikte zu sammeln dauert Monate. Doppelte Teile tauschst du hier gegen fehlende (5 doppelte für ein Teil, 10 für das seltene sechste). Danach kannst du jedes Relikt mit doppelten Teilen bis Stufe 5 verbessern.') }}</p>
    <div class="log">
      <div class="logrow">
        <span v-html="$tr(`Sammlung: <b>${pieces}</b> von ${RELIC_KEYS.length * RELIC_PIECES} Teilen, <b>${doneCount}</b> von ${RELIC_KEYS.length} Relikten`)" />
        <span v-if="levelSum" class="lvsum">{{ $t(`Stufen: +${levelSum}`) }}</span>
      </div>
      <div class="bar" role="progressbar" :aria-label="$t('Sammlung')" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(pieces / (RELIC_KEYS.length * RELIC_PIECES) * 100)"><i :style="{ width: Math.round(pieces / (RELIC_KEYS.length * RELIC_PIECES) * 100) + '%' }" /></div>
    </div>
    <details class="where">
      <summary>{{ $t('Wo finde ich Fragmente?') }}</summary>
      <ul>
        <li>{{ $t(`Sieg über einen wilden Koloss: ${pc(FRAGMENT_CHANCE.raid)} %`) }}</li>
        <li>{{ $t(`Sieg über einen Elite-Wal (goldener Stern): ${pc(FRAGMENT_CHANCE.elite)} %`) }}</li>
        <li>{{ $t(`Welle des Piratenschwarms besiegt: ${pc(FRAGMENT_CHANCE.swarm)} %`) }}</li>
        <li>{{ $t(`Expedition in die Leere: ${pc(FRAGMENT_CHANCE.expedition)} %`) }}</li>
        <li>{{ $t(`Minispiel ab 20 Punkten: ${pc(FRAGMENT_CHANCE.minigame)} %, das allererste Fragment ist dir sicher`) }}</li>
        <li>{{ $t('Das sechste Teil jedes Relikts ist besonders selten. Tausche lieber, als lange darauf zu warten.') }}</li>
      </ul>
    </details>
    <div class="spare"><Repeat :size="14" /> <span v-html="$tr(`Doppelte Fragmente zum Tauschen: <b>${spare}</b>`)" /></div>
    <div class="grid">
      <div v-for="r in RELIC_KEYS" :key="r" :class="['relic', { done: done(r), ready: !done(r) && hasAllPieces(live.fragments, r), spin: celebrate === r }]">
        <div class="row" :style="{ '--c': COL[r] }">
          <svg class="hex" viewBox="0 0 100 100" role="img" :aria-label="$t(`${owned(r)} von ${RELIC_PIECES} Teilen`)">
            <defs><radialGradient :id="`g-${r}`" cx="50%" cy="50%" r="60%"><stop offset="0%" stop-color="#fff" stop-opacity="0.95" /><stop offset="55%" :stop-color="COL[r]" /><stop offset="100%" :stop-color="COL[r]" stop-opacity="0.55" /></radialGradient></defs>
            <polygon points="50,2 91.6,26 91.6,74 50,98 8.4,74 8.4,26" class="frame" />
            <polygon v-for="n in RELIC_PIECES" :key="n" :points="WEDGES[n - 1]" :class="['w', { have: done(r) || count(r, n) > 0, rare: n === RELIC_PIECES }]" :style="{ '--i': n, ...(done(r) || count(r, n) > 0 ? { fill: `url(#g-${r})` } : {}) }">
              <title>{{ $t(RELICS[r].pieces[n - 1]) }}{{ count(r, n) > 1 ? ` (${count(r, n)}×)` : '' }}</title>
            </polygon>
            <text x="50" y="56" text-anchor="middle" class="ic">{{ RELICS[r].icon }}</text>
          </svg>
          <div class="info">
            <div class="top"><strong>{{ $t(RELICS[r].name) }}</strong><span class="cnt">{{ done(r) ? $t(`Stufe ${level(r)}/${RELIC_MAX_LEVEL}`) : `${owned(r)}/${RELIC_PIECES}` }}</span></div>
            <small class="bonus">{{ done(r) ? `${bonusAt(r, level(r))} ${$t(unit(r))}` : $t(RELICS[r].bonus) }}</small>
            <div class="chips">
              <span v-for="n in RELIC_PIECES" :key="n" :class="['chip', { have: done(r) || count(r, n) > 0, rare: n === RELIC_PIECES }]">{{ $t(RELICS[r].pieces[n - 1]) }}<b v-if="count(r, n) > 1">×{{ count(r, n) }}</b></span>
            </div>
          </div>
        </div>
        <p v-if="!done(r)" class="lore">{{ $t(RELICS[r].lore) }}</p>
        <p v-if="lvUp && lvUp.r === r" class="lvup" role="status">{{ $t(`Stufe ${lvUp.lv} erreicht: ${bonusAt(r, lvUp.lv)} ${$t(unit(r))}`) }}</p>
        <div v-if="!done(r) && missing(r).length && spare >= swapCost(1)" class="swap">
          <span class="lbl"><Repeat :size="13" /> {{ $t('Eintauschen') }}</span>
          <button v-for="n in missing(r)" :key="n" :class="['sw', { rare: n === RELIC_PIECES }]" :disabled="!!busy || spare < swapCost(n)"
            :title="$t(`${RELICS[r].pieces[n - 1]} für ${swapCost(n)} doppelte Fragmente`)" :aria-pressed="armedSwap === fragKey(r, n)" @click="askSwap(r, n)">
            <template v-if="armedSwap === fragKey(r, n)">{{ $t(`Tauschen? ${swapCost(n)} abgeben`) }}</template>
            <template v-else>{{ $t(RELICS[r].pieces[n - 1]) }} <b>{{ swapCost(n) }}</b></template>
          </button>
        </div>
        <div v-if="done(r)" class="up">
          <template v-if="cost(r)">
            <div class="uprow"><span>{{ $t(`Nächste Stufe: ${bonusAt(r, level(r) + 1)} ${$t(unit(r))}`) }} <small class="from">({{ $t(`jetzt ${bonusAt(r, level(r))}`) }})</small></span><b>{{ have(r) }}/{{ cost(r) }}</b></div>
            <div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="pct(r)"><i :style="{ width: pct(r) + '%' }" /></div>
            <small v-if="have(r) < (cost(r) || 0)" class="need">{{ $t(`Es fehlen noch ${(cost(r) || 0) - have(r)} doppelte Fragmente`) }}</small>
            <button class="go" :disabled="!!busy || have(r) < (cost(r) || 0)" :aria-pressed="armedSwap === 'up:' + r" @click="askUp(r)">{{ armedSwap === 'up:' + r ? $t(`Wirklich? ${cost(r)} doppelte Fragmente abgeben`) : $t(`Auf Stufe ${level(r) + 1} verbessern (${cost(r)} doppelte Fragmente)`) }}</button>
          </template>
          <div v-else class="uprow max">{{ $t('Höchste Stufe erreicht') }}</div>
        </div>
        <button v-if="!done(r) && hasAllPieces(live.fragments, r)" class="go" :disabled="!!busy" @click="complete(r)">{{ $t('Relikt zusammensetzen') }}</button>
      </div>
    </div>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.from { color: var(--muted); }
.sw[aria-pressed="true"] { outline: 2px solid #ffd76a; }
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
.log { font-size: 12px; color: var(--muted); padding: 6px 10px; border-radius: 10px; display: grid; gap: 5px; background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); border: 1px solid var(--line); }
.log b { color: var(--gold); font-variant-numeric: tabular-nums; }
.logrow { display: flex; justify-content: space-between; gap: 8px; }
.lvsum { color: var(--mint); white-space: nowrap; }
.bar { height: 5px; border-radius: 999px; background: rgba(255,255,255,0.08); overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #7fe3ff, #ffd76a); transition: width .5s cubic-bezier(.2,.8,.3,1); }
.where { font-size: 11.5px; color: var(--muted); }
.where summary { cursor: pointer; color: var(--cyan); }
.where ul { margin: 4px 0 0; padding-left: 18px; display: grid; gap: 2px; }
.where:not([open]) ul { display: none; }
.up { display: grid; gap: 4px; }
.uprow { display: flex; justify-content: space-between; gap: 8px; font-size: 11.5px; color: var(--muted); }
.uprow b { color: var(--gold); font-variant-numeric: tabular-nums; }
.uprow.max { color: var(--mint); justify-content: center; }
.go:disabled { opacity: 0.45; }
.lvup { margin: 0; padding: 5px 10px; border-radius: 10px; font-size: 12px; font-weight: 600; color: var(--mint); border: 1px solid rgba(125,255,176,0.45); background: rgba(125,255,176,0.12); animation: lvin .5s cubic-bezier(.2,.8,.3,1) both; }
.need { font-size: 11px; color: var(--muted); }
@keyframes lvin { from { opacity: 0; transform: translateY(-4px) scale(0.96); } }
@media (prefers-reduced-motion: reduce) { .relic.spin, .relic.ready, .lvup { animation: none; } }
</style>
