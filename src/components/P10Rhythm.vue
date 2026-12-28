<script setup lang="ts">
// Walgesang: Noten eines Kolossgesang-Liedes fallen auf die Linie, im Takt antippen (Maus, Touch, Tasten A S D oder Pfeile).
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { t as tl } from '../i18n'
import { lessMotion } from '../prefs'
import { playNote, playMiss } from '../p10audio'
import { SONGS, type SongKey } from '../shared/song'
import { rhythmChart, rhythmSong, rhythmScore, chartEnd, judge, HIT_GOOD_MS, type RNote } from '../shared/p10games'

const props = defineProps<{ seed: number; song?: SongKey }>()
const emit = defineEmits<{ done: [score: number]; hud: [h: { left: number; score: number; text: string }] }>()

const song: SongKey = props.song ?? rhythmSong(props.seed)
const chart: RNote[] = rhythmChart(song, props.seed)
const total = chartEnd(chart)
const state: ('perfect' | 'good' | 'miss' | undefined)[] = chart.map(() => undefined)
const FALL = 1.7
const COLORS = ['#7fe3ff', '#c9b6ff', '#ff9be6']
const KEYS: Record<string, 0 | 1 | 2> = { a: 0, ArrowLeft: 0, s: 1, ArrowDown: 1, ' ': 1, d: 2, ArrowRight: 2 }

const el = ref<HTMLCanvasElement | null>(null)
let raf = 0, t0 = 0, W = 300, H = 400, finished = false
let perfect = 0, good = 0, streak = 0, bestStreak = 0, strays = 0
let lastHud = ''
const flash = [0, 0, 0]
const pops: { x: number; y: number; t: number; text: string; color: string }[] = []
const sparks: { x: number; y: number; vx: number; vy: number; t: number; color: string }[] = []
const liveScore = () => rhythmScore(perfect, good, bestStreak, chart.length, strays)

function tap(lane: 0 | 1 | 2) {
  if (finished) return
  const now = (performance.now() - t0) / 1000
  flash[lane] = performance.now()
  let bi = -1, bd = 9
  for (let i = 0; i < chart.length; i++) {
    if (state[i] || chart[i].lane !== lane) continue
    const d = Math.abs(chart[i].t - now)
    if (d < bd) { bd = d; bi = i }
    if (chart[i].t - now > 0.4) break
  }
  const hitY = H * 0.8
  const x = ((lane + 0.5) / 3) * W
  const j = bi >= 0 ? judge((chart[bi].t - now) * 1000) : null
  if (bi < 0 || !j) {
    // Fehltipp: Serie reißt, ein halber Punkt Abzug (nur wenn keine Note in der Nähe war)
    streak = 0; strays++
    playMiss(); navigator.vibrate?.(10)
    return
  }
  state[bi] = j
  if (j === 'perfect') perfect++; else good++
  streak++; bestStreak = Math.max(bestStreak, streak)
  playNote(chart[bi].midi)
  const color = j === 'perfect' ? '#ffd76a' : COLORS[lane]
  pops.push({ x, y: hitY - 36, t: performance.now(), text: j === 'perfect' ? tl('Perfekt') : tl('Gut'), color })
  if (!lessMotion.value) for (let k = 0; k < 8; k++) { const a = Math.random() * Math.PI * 2; sparks.push({ x, y: hitY, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90 - 30, t: performance.now(), color }) }
  navigator.vibrate?.(6)
}
function onDown(e: PointerEvent) {
  const r = el.value!.getBoundingClientRect()
  const lane = Math.min(2, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * 3))) as 0 | 1 | 2
  tap(lane)
}
function onKey(e: KeyboardEvent) {
  if (e.repeat) return
  const lane = KEYS[e.key.length === 1 ? e.key.toLowerCase() : e.key]
  if (lane === undefined) return
  e.preventDefault(); tap(lane)
}

function frame() {
  const c = el.value
  if (!c) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  W = c.clientWidth; H = c.clientHeight
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr) }
  const ctx = c.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, W, H)
  const nowMs = performance.now()
  const now = (nowMs - t0) / 1000
  const hitY = H * 0.8, topY = 54
  // Bahnen als Glasstreifen
  for (let l = 0; l < 3; l++) {
    const x0 = (l / 3) * W
    const g = ctx.createLinearGradient(0, topY, 0, H)
    g.addColorStop(0, 'rgba(20,26,60,0)'); g.addColorStop(1, 'rgba(60,90,160,0.16)')
    ctx.fillStyle = g; ctx.fillRect(x0 + 3, topY, W / 3 - 6, H - topY)
    const f = Math.max(0, 1 - (nowMs - flash[l]) / 220)
    if (f > 0) { ctx.fillStyle = COLORS[l] + Math.round(f * 60).toString(16).padStart(2, '0'); ctx.fillRect(x0 + 3, topY, W / 3 - 6, H - topY) }
  }
  // Trefferlinie
  ctx.strokeStyle = 'rgba(190,230,255,0.55)'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(8, hitY); ctx.lineTo(W - 8, hitY); ctx.stroke()
  for (let l = 0; l < 3; l++) {
    const x = ((l + 0.5) / 3) * W
    ctx.strokeStyle = COLORS[l]; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.8
    ctx.beginPath(); ctx.arc(x, hitY, 26, 0, Math.PI * 2); ctx.stroke(); ctx.globalAlpha = 1
  }
  // Noten
  const pulse = lessMotion.value ? 0 : 0.5 + 0.5 * Math.sin(nowMs / 220)
  for (let i = 0; i < chart.length; i++) {
    const n = chart[i]
    if (state[i] === 'perfect' || state[i] === 'good') continue
    if (!state[i] && now - n.t > HIT_GOOD_MS / 1000) { state[i] = 'miss'; streak = 0; playMiss() }
    const k = (n.t - now) / FALL
    if (k > 1.02) break
    if (k < -0.2) continue
    const y = hitY - k * (hitY - topY), x = ((n.lane + 0.5) / 3) * W
    const miss = state[i] === 'miss'
    const r = 17 + pulse * 1.5
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2)
    g.addColorStop(0, miss ? 'rgba(120,130,170,0.5)' : '#fff'); g.addColorStop(0.35, miss ? 'rgba(90,100,150,0.4)' : COLORS[n.lane]); g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.globalAlpha = miss ? 0.5 : 1
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2, 0, Math.PI * 2); ctx.fill()
    ctx.globalAlpha = 1
  }
  // Funken und Texte
  for (let i = sparks.length - 1; i >= 0; i--) {
    const s = sparks[i], a = (nowMs - s.t) / 450
    if (a >= 1) { sparks.splice(i, 1); continue }
    const dt = (nowMs - s.t) / 1000
    ctx.globalAlpha = 1 - a; ctx.fillStyle = s.color
    ctx.beginPath(); ctx.arc(s.x + s.vx * dt, s.y + s.vy * dt, 2.5, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i], a = (nowMs - p.t) / 650
    if (a >= 1) { pops.splice(i, 1); continue }
    ctx.globalAlpha = 1 - a; ctx.fillStyle = p.color; ctx.font = '800 15px "Space Grotesk", Inter, sans-serif'
    ctx.fillText(p.text, p.x, p.y - (lessMotion.value ? 0 : a * 22)); ctx.globalAlpha = 1
  }
  ctx.fillStyle = 'rgba(223,244,255,0.85)'; ctx.font = '600 13px "Space Grotesk", Inter, sans-serif'
  ctx.fillText(tl(SONGS[song].name), W / 2, 30)
  ctx.fillStyle = 'rgba(190,210,240,0.55)'; ctx.font = '600 11px Inter, sans-serif'
  for (let l = 0; l < 3; l++) ctx.fillText(['A', 'S', 'D'][l], ((l + 0.5) / 3) * W, hitY + 44)
  if (streak >= 3) { ctx.fillStyle = '#ffd76a'; ctx.font = '800 13px "Space Grotesk", Inter, sans-serif'; ctx.fillText(tl(`Serie ${streak}`), W / 2, 50) }

  const left = Math.max(0, Math.ceil(total - now))
  const h = `${left}|${liveScore()}|${streak}`
  if (h !== lastHud) { lastHud = h; emit('hud', { left, score: liveScore(), text: streak >= 3 ? tl(`Serie ${streak}`) : '' }) }
  if (now >= total && !finished) { finished = true; emit('done', liveScore()); return }
  raf = requestAnimationFrame(frame)
}
onMounted(() => {
  t0 = performance.now()
  window.addEventListener('keydown', onKey)
  raf = requestAnimationFrame(frame)
})
onBeforeUnmount(() => { cancelAnimationFrame(raf); window.removeEventListener('keydown', onKey) })
</script>

<template>
  <div class="rh" role="application" :aria-label="$t('Walgesang: Noten im Takt antippen. Tasten A, S und D oder Pfeiltasten.')">
    <canvas ref="el" @pointerdown.prevent="onDown" />
  </div>
</template>

<style scoped>
.rh { position: absolute; inset: 0; }
canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: pointer; }
</style>
