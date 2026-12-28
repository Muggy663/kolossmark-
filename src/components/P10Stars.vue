<script setup lang="ts">
// Sternbild-Rätsel: Jeder Stern trägt eine Zahl = so viele Linien muss er haben. Keine Kreuzungen, am Ende hängt alles zusammen.
// Tippe zwei Sterne nacheinander an, um sie zu verbinden (nochmal dieselben: Linie entfernen). Nach zwei Fehlern kommt ein Hinweis.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { t as tl } from '../i18n'
import { lessMotion } from '../prefs'
import { sfx } from '../sound'
import { playNote, playMiss } from '../p10audio'
import { dailyPuzzles, checkEdge, isSolved, hintEdge, sternScore, edgeKey, PUZZLE_SECONDS, HINT_AFTER_ERRORS, type EdgeCheck } from '../shared/p10games'

const props = defineProps<{ seed: number }>()
const emit = defineEmits<{ done: [score: number]; hud: [h: { left: number; score: number; text: string }] }>()

const puzzles = dailyPuzzles(props.seed)
const idx = ref(0)
const pz = computed(() => puzzles[idx.value])
const edges = ref<[number, number][]>([])
const sel = ref(-1)
const errors = ref(0)
const hints = ref(0)
const hint = ref<[number, number] | null>(null)
const msg = ref('')
const solved = ref<{ ms: number; hints: number }[]>([])
const flashOk = ref(false)
const left = ref(PUZZLE_SECONDS)
const side = ref(300)
const board = ref<HTMLElement | null>(null)
let t0 = 0, puzzleAt = 0, tick = 0, ro: ResizeObserver | null = null, finished = false, pause = 0

const deg = (i: number) => edges.value.filter(([a, b]) => a === i || b === i).length
const pos = (i: number) => ({ left: pz.value.stars[i].x * side.value + 'px', top: pz.value.stars[i].y * side.value + 'px' })
const line = (e: [number, number]) => ({ x1: pz.value.stars[e[0]].x * side.value, y1: pz.value.stars[e[0]].y * side.value, x2: pz.value.stars[e[1]].x * side.value, y2: pz.value.stars[e[1]].y * side.value })
const live = () => sternScore(solved.value)
const emitHud = () => emit('hud', { left: left.value, score: live(), text: tl(`Rätsel ${Math.min(3, idx.value + 1)}/${puzzles.length}`) })

const WHY: Record<Exclude<EdgeCheck, 'ok' | 'dup'>, string> = {
  cross: 'Die Linie würde eine andere kreuzen oder einen Stern berühren.',
  over: 'Einer der beiden Sterne hat schon genug Linien.',
  self: '',
}
function giveHint() {
  const h = hintEdge(pz.value, edges.value)
  if (!h) return
  hint.value = h; hints.value++
  sfx('click')
}
function reject(why: Exclude<EdgeCheck, 'ok' | 'dup'>) {
  msg.value = tl(WHY[why]); errors.value++; playMiss(); navigator.vibrate?.(12)
  if (errors.value % HINT_AFTER_ERRORS === 0) { giveHint(); msg.value += ' ' + tl('Hinweis: Diese Linie gehört dazu.') }
}
function pick(i: number) {
  if (finished || flashOk.value) return
  msg.value = ''
  if (sel.value < 0) { sel.value = i; sfx('click'); return }
  if (sel.value === i) { sel.value = -1; return }
  const a = sel.value
  sel.value = -1
  const r = checkEdge(pz.value, edges.value, a, i)
  if (r === 'dup') { const k = edgeKey(a, i); edges.value = edges.value.filter(([x, y]) => edgeKey(x, y) !== k); sfx('click'); return }
  if (r === 'ok') {
    edges.value = [...edges.value, [a, i]]
    if (hint.value && edgeKey(hint.value[0], hint.value[1]) === edgeKey(a, i)) hint.value = null
    playNote(64 + deg(i) * 3, 0.4, 0.1)
    if (isSolved(pz.value, edges.value)) solvedNow()
    return
  }
  if (r !== 'self') reject(r)
}
function solvedNow() {
  solved.value = [...solved.value, { ms: performance.now() - puzzleAt, hints: hints.value }]
  flashOk.value = true; sfx('done'); navigator.vibrate?.(14)
  emitHud()
  pause = window.setTimeout(() => {
    flashOk.value = false
    if (solved.value.length >= puzzles.length) return finish()
    idx.value++; resetPuzzle()
  }, lessMotion.value ? 500 : 1100)
}
function resetPuzzle() { edges.value = []; sel.value = -1; errors.value = 0; hints.value = 0; hint.value = null; msg.value = ''; puzzleAt = performance.now(); emitHud() }
function clearAll() { edges.value = []; sel.value = -1; msg.value = '' }
function finish() { if (finished) return; finished = true; window.clearInterval(tick); emit('done', live()) }
function measure() { const r = board.value?.getBoundingClientRect(); if (r) side.value = Math.max(160, Math.floor(Math.min(r.width, r.height))) }
onMounted(() => {
  t0 = performance.now(); puzzleAt = t0
  measure(); if (board.value && typeof ResizeObserver !== 'undefined') { ro = new ResizeObserver(measure); ro.observe(board.value) }
  emitHud()
  tick = window.setInterval(() => {
    left.value = Math.max(0, Math.ceil(PUZZLE_SECONDS - (performance.now() - t0) / 1000))
    emitHud()
    if (left.value <= 0) finish()
  }, 250)
})
onBeforeUnmount(() => { window.clearInterval(tick); window.clearTimeout(pause); ro?.disconnect() })
</script>

<template>
  <div class="st" :class="{ ok: flashOk, calm: lessMotion }">
    <p class="goal">{{ $t('Jeder Stern braucht so viele Linien wie seine Zahl. Nichts darf sich kreuzen.') }}</p>
    <div ref="board" class="board">
      <div class="sq" :style="{ width: side + 'px', height: side + 'px' }">
        <svg :width="side" :height="side" aria-hidden="true">
          <line v-if="hint" class="hint" v-bind="line(hint)" />
          <line v-for="e in edges" :key="e[0] + '-' + e[1]" class="edge" v-bind="line(e)" />
        </svg>
        <button v-for="(s, i) in pz.stars" :key="idx + '-' + i" type="button" class="star" :class="{ sel: sel === i, full: deg(i) === pz.need[i] }" :style="pos(i)"
          :aria-pressed="sel === i" :aria-label="$t(`Stern ${i + 1}: braucht ${pz.need[i]} Linien, hat ${deg(i)}`)" @click="pick(i)">{{ pz.need[i] }}</button>
      </div>
    </div>
    <p class="msg" aria-live="polite">{{ flashOk ? $t('Sternbild vollendet!') : msg }}</p>
    <div class="row">
      <button type="button" class="mini" :disabled="flashOk" @click="clearAll">{{ $t('Linien löschen') }}</button>
      <button type="button" class="mini" :disabled="flashOk" @click="giveHint">{{ $t('Hinweis (−2 Punkte)') }}</button>
    </div>
  </div>
</template>

<style scoped>
.st { position: absolute; inset: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr) auto auto; gap: 6px; padding: 8px 10px 10px; }
.goal { margin: 0; text-align: center; font-size: 12px; color: var(--muted); line-height: 1.4; }
.board { position: relative; min-height: 0; min-width: 0; }
.sq { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); border-radius: 18px; border: 1px solid rgba(170,190,255,0.22); background: linear-gradient(160deg, rgba(20,26,70,0.5), rgba(8,11,34,0.55)); box-shadow: inset 0 0 40px rgba(120,100,255,0.12); transition: box-shadow .4s cubic-bezier(.2,.8,.3,1); }
.ok .sq { box-shadow: inset 0 0 60px rgba(125,255,176,0.35), 0 0 30px rgba(125,255,176,0.25); }
svg { position: absolute; inset: 0; pointer-events: none; }
.edge { stroke: #bde7ff; stroke-width: 3; stroke-linecap: round; filter: drop-shadow(0 0 5px rgba(127,227,255,0.8)); }
.hint { stroke: #ffd76a; stroke-width: 3; stroke-dasharray: 3 7; stroke-linecap: round; animation: dash 1s linear infinite; }
.calm .hint { animation: none; }
@keyframes dash { to { stroke-dashoffset: -20; } }
.star { position: absolute; transform: translate(-50%, -50%); width: 46px; height: 46px; min-height: 0; padding: 0 !important; border-radius: 50%; display: grid; place-items: center; font: 800 18px/1 var(--display); color: #06081a;
  border: 0 !important; background: radial-gradient(circle at 35% 30%, #fff, #9fdcff 55%, #4a7ad8); box-shadow: 0 0 14px rgba(127,227,255,0.65); transition: transform .2s cubic-bezier(.2,.8,.3,1), box-shadow .2s, background .2s; }
.star.full { background: radial-gradient(circle at 35% 30%, #fff, #8affc1 55%, #2f9a6a); box-shadow: 0 0 14px rgba(125,255,176,0.6); }
.star.sel { transform: translate(-50%, -50%) scale(1.18); box-shadow: 0 0 0 3px rgba(255,215,106,0.9), 0 0 24px rgba(255,215,106,0.8); }
.star:focus-visible { outline: 2px solid #ffd76a; outline-offset: 3px; }
.calm .star { transition: none; }
.msg { margin: 0; min-height: 18px; text-align: center; font-size: 12.5px; color: #ffd9a0; }
.ok .msg { color: var(--mint); font-weight: 700; }
.row { display: flex; justify-content: center; gap: 8px; }
.mini { font-size: 12px; padding: 6px 14px; min-height: 36px; border-radius: 999px; }
@media (max-height: 520px) { .goal { display: none; } .star { width: 40px; height: 40px; font-size: 16px; } .st { gap: 3px; padding: 4px 8px 6px; } }
</style>
