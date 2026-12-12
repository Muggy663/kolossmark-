<script setup lang="ts">
// Minispiel „Splitterjagd“: 30 Sekunden Sternensplitter antippen, Leerenquallen meiden.
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { api, errMsg } from '../firebase'
import { sfx } from '../sound'
import { fmt } from '../format'
import { MINIGAME_SECONDS, MINIGAME_PLAYS } from '../shared/minigame'
import { X, Sparkles } from 'lucide-vue-next'
import { doc, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'
import { dayOf } from '../shared/daily'
import { gameNow } from '../clock'

const props = defineProps<{ playsLeft: number }>()
const emit = defineEmits<{ close: [] }>()

const canvas = ref<HTMLCanvasElement | null>(null)
const phase = ref<'intro' | 'play' | 'done'>('intro')
const score = ref(0)
const combo = ref(0)
const left = ref(MINIGAME_SECONDS)
const result = ref<{ res: { erz: number; kristall: number; plasma: number }; chronit: number } | null>(null)
const error = ref('')
const busy = ref(false)
// Tagesbestenliste
const top = ref<{ uid: string; name: string; score: number }[]>([])
const unsubTop = onSnapshot(doc(db, 'minigameTop', dayOf(gameNow())), (s) => { top.value = (s.data()?.list ?? []) as typeof top.value }, () => {})
onBeforeUnmount(() => unsubTop())

interface Thing { x: number; y: number; z: number; vx: number; vy: number; r: number; kind: 'shard' | 'gold' | 'jelly'; rot: number; born: number }
interface Pop { x: number; y: number; t: number; text: string; color: string }
let things: Thing[] = []
let pops: Pop[] = []
let raf = 0, startAt = 0, lastSpawn = 0, W = 300, H = 400
const stars = Array.from({ length: 120 }, () => ({ x: Math.random() * 2 - 1, y: Math.random() * 2 - 1, z: Math.random() }))

function spawn(t: number) {
  const k = (t - startAt) / (MINIGAME_SECONDS * 1000)
  const roll = Math.random()
  const kind: Thing['kind'] = roll < 0.18 + k * 0.12 ? 'jelly' : roll > 0.93 ? 'gold' : 'shard'
  const fromLeft = Math.random() < 0.5
  const speed = (40 + Math.random() * 60) * (1 + k * 1.4)
  things.push({
    x: fromLeft ? -30 : W + 30, y: 60 + Math.random() * (H - 140), z: 0.6 + Math.random() * 0.7,
    vx: (fromLeft ? 1 : -1) * speed, vy: (Math.random() - 0.5) * 40, r: kind === 'jelly' ? 20 : kind === 'gold' ? 15 : 13,
    kind, rot: Math.random() * 6, born: t,
  })
}

function start() {
  if (props.playsLeft <= 0) return
  phase.value = 'play'; score.value = 0; combo.value = 0; things = []; pops = []
  startAt = performance.now(); lastSpawn = 0
  sfx('build')
}

function hit(e: PointerEvent) {
  if (phase.value !== 'play' || !canvas.value) return
  const r = canvas.value.getBoundingClientRect()
  const x = e.clientX - r.left, y = e.clientY - r.top
  // Vorderste Objekte zuerst
  const order = [...things].sort((a, b) => b.z - a.z)
  const t = order.find((o) => Math.hypot(o.x - x, o.y - y) < o.r * o.z + 14)
  if (!t) { combo.value = 0; return }
  things = things.filter((o) => o !== t)
  if (t.kind === 'jelly') {
    score.value = Math.max(0, score.value - 3); combo.value = 0
    pops.push({ x: t.x, y: t.y, t: performance.now(), text: '−3', color: '#ff6ad5' })
    sfx('error')
  } else {
    combo.value++
    const gain = (t.kind === 'gold' ? 3 : 1) + (combo.value >= 8 ? 1 : 0)
    score.value += gain
    pops.push({ x: t.x, y: t.y, t: performance.now(), text: `+${gain}${combo.value >= 8 ? ' Combo' : ''}`, color: t.kind === 'gold' ? '#ffd76a' : '#9fe8ff' })
    sfx('click')
  }
}

async function finish() {
  phase.value = 'done'; busy.value = true; error.value = ''
  try { result.value = (await api.claimMinigame({ score: score.value })).data.reward; sfx('reward') }
  catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}

function drawShard(ctx: CanvasRenderingContext2D, o: Thing, t: number) {
  const s = o.r * o.z
  ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(o.rot + t / 900)
  const col = o.kind === 'gold' ? '#ffd76a' : '#7fe3ff'
  ctx.shadowColor = col; ctx.shadowBlur = 16
  const g = ctx.createLinearGradient(-s, -s, s, s)
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.4, col); g.addColorStop(1, o.kind === 'gold' ? '#b8860b' : '#3a5cff')
  ctx.fillStyle = g
  ctx.beginPath(); ctx.moveTo(0, -s * 1.3); ctx.lineTo(s * 0.7, 0); ctx.lineTo(0, s * 1.3); ctx.lineTo(-s * 0.7, 0); ctx.closePath(); ctx.fill()
  ctx.shadowBlur = 0
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(0, -s * 1.3); ctx.lineTo(0, s * 1.3); ctx.stroke()
  ctx.restore()
}
function drawJelly(ctx: CanvasRenderingContext2D, o: Thing, t: number) {
  const s = o.r * o.z, p = Math.sin(t / 200 + o.born) * 0.12
  ctx.save(); ctx.translate(o.x, o.y)
  const g = ctx.createRadialGradient(0, -s * 0.3, 0, 0, 0, s * 1.2)
  g.addColorStop(0, 'rgba(255,200,250,0.95)'); g.addColorStop(0.5, 'rgba(220,60,200,0.7)'); g.addColorStop(1, 'rgba(120,20,140,0)')
  ctx.fillStyle = g; ctx.shadowColor = '#ff3ad0'; ctx.shadowBlur = 14
  ctx.beginPath(); ctx.ellipse(0, 0, s * (1 + p), s * (0.75 - p), 0, Math.PI, 0); ctx.closePath(); ctx.fill()
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,140,230,0.7)'; ctx.lineWidth = 1.2
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(i * s * 0.35, 0)
    ctx.quadraticCurveTo(i * s * 0.35 + Math.sin(t / 160 + i) * 5, s * 0.8, i * s * 0.3, s * 1.4); ctx.stroke()
  }
  ctx.restore()
}

function frame() {
  const el = canvas.value
  if (!el) return
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  W = el.clientWidth; H = el.clientHeight
  if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) { el.width = Math.round(W * dpr); el.height = Math.round(H * dpr) }
  const ctx = el.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const t = performance.now()
  // Tiefenflug durch Sterne (Pseudo-3D)
  ctx.fillStyle = '#03040d'; ctx.fillRect(0, 0, W, H)
  const neb = ctx.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.45, Math.max(W, H) * 0.7)
  neb.addColorStop(0, 'rgba(90,60,200,0.25)'); neb.addColorStop(1, 'transparent'); ctx.fillStyle = neb; ctx.fillRect(0, 0, W, H)
  for (const st of stars) {
    st.z -= 0.004; if (st.z <= 0.02) { st.z = 1; st.x = Math.random() * 2 - 1; st.y = Math.random() * 2 - 1 }
    const sx = W / 2 + (st.x / st.z) * W * 0.3, sy = H / 2 + (st.y / st.z) * H * 0.3
    if (sx < 0 || sy < 0 || sx > W || sy > H) continue
    ctx.fillStyle = `rgba(220,232,255,${Math.min(1, 1.2 - st.z)})`
    ctx.beginPath(); ctx.arc(sx, sy, (1 - st.z) * 2, 0, Math.PI * 2); ctx.fill()
  }

  if (phase.value === 'play') {
    const el2 = (t - startAt) / 1000
    left.value = Math.max(0, Math.ceil(MINIGAME_SECONDS - el2))
    if (t - lastSpawn > Math.max(260, 650 - el2 * 14)) { spawn(t); lastSpawn = t }
    const dt = 1 / 60
    for (const o of things) { o.x += o.vx * dt * o.z; o.y += o.vy * dt; o.rot += 0.01 }
    things = things.filter((o) => o.x > -60 && o.x < W + 60)
    for (const o of [...things].sort((a, b) => a.z - b.z)) o.kind === 'jelly' ? drawJelly(ctx, o, t) : drawShard(ctx, o, t)
    if (el2 >= MINIGAME_SECONDS) void finish()
  }
  pops = pops.filter((p) => t - p.t < 700)
  for (const p of pops) {
    const k = (t - p.t) / 700
    ctx.globalAlpha = 1 - k; ctx.fillStyle = p.color; ctx.font = '700 15px "Space Grotesk", Inter, sans-serif'; ctx.textAlign = 'center'
    ctx.fillText(p.text, p.x, p.y - k * 30)
  }
  ctx.globalAlpha = 1
  raf = requestAnimationFrame(frame)
}
onMounted(() => { raf = requestAnimationFrame(frame) })
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <div class="mg-back" @click.self="phase !== 'play' && emit('close')">
    <div class="mg">
      <header>
        <strong><Sparkles :size="16" /> Splitterjagd</strong>
        <span v-if="phase === 'play'" class="hud">⏱ {{ left }} s · ✴ {{ score }}<template v-if="combo >= 3"> · Combo {{ combo }}</template></span>
        <button class="x" :disabled="phase === 'play'" title="Schließen" @click="emit('close')"><X :size="16" /></button>
      </header>
      <canvas ref="canvas" @pointerdown="hit" />
      <div v-if="phase === 'intro'" class="over">
        <h3>Sternensplitter fangen</h3>
        <p>Tippe 30 Sekunden lang auf die leuchtenden <b class="c">Splitter</b> (+1), goldene zählen <b class="g">+3</b>.
          Meide die <b class="p">Leerenquallen</b> (−3). Ab 8 Treffern in Folge gibt es einen Combo-Bonus.</p>
        <p class="small">Jeder Punkt bringt etwa eine Minute deiner Produktion, ab 18 Punkten Chronit. Noch {{ playsLeft }} von {{ MINIGAME_PLAYS }} Runden heute.</p>
        <ol v-if="top.length" class="top"><li v-for="(e, i) in top.slice(0, 5)" :key="e.uid"><span>{{ i + 1 }}. {{ e.name }}</span><b>{{ e.score }}</b></li></ol>
        <button class="go" :disabled="playsLeft <= 0" @click="start">{{ playsLeft > 0 ? 'Los geht’s' : 'Morgen wieder' }}</button>
      </div>
      <div v-else-if="phase === 'done'" class="over">
        <h3>✴ {{ score }} Punkte</h3>
        <p v-if="busy">Wird gutgeschrieben …</p>
        <p v-else-if="result">+{{ fmt(result.res.erz) }} Erz · +{{ fmt(result.res.kristall) }} Kristall · +{{ fmt(result.res.plasma) }} Plasma<template v-if="result.chronit"> · +{{ result.chronit }} ⧗</template></p>
        <p v-if="error" class="err">{{ error }}</p>
        <ol v-if="top.length" class="top"><li v-for="(e, i) in top.slice(0, 5)" :key="e.uid"><span>{{ i + 1 }}. {{ e.name }}</span><b>{{ e.score }}</b></li></ol>
        <button class="go" @click="emit('close')">Weiter</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mg-back { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(2,3,10,0.6); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); padding: 12px; }
.mg { position: relative; width: min(520px, 100%); height: min(640px, 88vh); border-radius: 22px; overflow: hidden; display: grid; grid-template-rows: auto 1fr;
  background: linear-gradient(160deg, rgba(20,26,60,0.85), rgba(8,11,28,0.92)); border: 1px solid var(--line-strong); box-shadow: 0 30px 80px rgba(0,0,0,0.6), 0 0 60px rgba(120,80,255,0.2); }
header { display: flex; align-items: center; gap: 10px; padding: 10px 12px; font-family: var(--display); }
header strong { display: inline-flex; align-items: center; gap: 6px; color: #bdf4ff; }
.hud { margin-left: auto; font-variant-numeric: tabular-nums; color: #ffe39a; }
.x { margin-left: auto; padding: 4px 6px; border-radius: 8px; }
.hud + .x { margin-left: 8px; }
canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: crosshair; }
.over { position: absolute; inset: 52px 0 0; display: grid; place-content: center; text-align: center; gap: 10px; padding: 24px; background: radial-gradient(circle at 50% 40%, rgba(10,14,40,0.6), rgba(4,5,14,0.85)); }
.over h3 { margin: 0; font-size: 24px; background: linear-gradient(90deg, #fff, #9fe8ff, #c9b6ff); -webkit-background-clip: text; background-clip: text; color: transparent; }
.over p { margin: 0; color: #dfe4f7; line-height: 1.5; }
.over .small { font-size: 12px; color: var(--muted); }
.c { color: #7fe3ff; } .g { color: #ffd76a; } .p { color: #ff6ad5; }
.go { justify-self: center; padding: 11px 26px; border-radius: 14px; font-weight: 700; color: #06081a; border: none; background: linear-gradient(100deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 10px 30px rgba(140,160,255,0.35); }
.err { color: #ff8a8a; }
.top { list-style: none; margin: 0 auto; padding: 8px 12px; min-width: 220px; display: grid; gap: 3px; border-radius: 12px; background: rgba(8,12,30,0.7); border: 1px solid rgba(255,215,106,0.3); font-size: 13px; text-align: left; }
.top li { display: flex; justify-content: space-between; gap: 12px; } .top b { color: var(--gold); }
.top::before { content: 'Bestenliste heute'; font-size: 10px; letter-spacing: 1px; text-transform: uppercase; color: var(--gold); }
</style>
