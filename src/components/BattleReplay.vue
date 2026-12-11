<script setup lang="ts">
// Animierte Wiedergabe eines Kampfberichts: Schiffe greifen den Rücken des Kolosses an,
// Türme feuern zurück. Rein visuell, berechnet aus den Rundenständen des Berichts.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { rng } from '../shared/world'
import { hashSeed, type Army } from '../shared/combat'
import { UNITS, UNIT_KEYS, type UnitKey } from '../shared/units'
import type { Report } from '../shared/types'
import { fmt } from '../format'

const props = defineProps<{ report: Report }>()
const emit = defineEmits<{ close: [] }>()

const canvas = ref<HTMLCanvasElement | null>(null)
const round = ref(0)
const finished = ref(false)
const ROUND_MS = 2600
const INTRO_MS = 1500      // Anflug der Angreifer, bevor die erste Runde beginnt
let phase = 0              // Zeit seit Wiedergabestart (für den Anflug)
const W = 800, H = 450
const b = props.report.battle

interface Sprite { key: UnitKey; x: number; y: number; alive: boolean; diedAt: number; side: 'a' | 'd'; bob: number }
const r = rng(hashSeed(props.report.id))

// Bei großen Armeen steht ein Symbol für mehrere Einheiten
const totalUnits = Object.values(b.attackerStart).reduce((s, n) => s + (n ?? 0), 0) +
  Object.values(b.defenderStart).reduce((s, n) => s + (n ?? 0), 0)
const scale = Math.max(1, Math.ceil(totalUnits / 90))
const vis = (n = 0) => Math.ceil(n / scale)

// Rückenlinie des Kolosses (Sinus-Bogen am unteren Bildrand)
const backY = (x: number) => 330 - Math.sin((x / W) * Math.PI) * 70

function makeSprites(army: Army, side: 'a' | 'd'): Sprite[] {
  const out: Sprite[] = []
  for (const k of UNIT_KEYS) {
    for (let i = 0; i < vis(army[k]); i++) {
      let x: number, y: number
      if (side === 'a') { x = 520 + r() * 250; y = 40 + r() * 170 }
      else if (UNITS[k].kind === 'defense') { x = 70 + r() * 420; y = backY(x) - 4 }
      else { x = 80 + r() * 380; y = 150 + r() * 70 }
      out.push({ key: k, x, y, alive: true, diedAt: 0, side, bob: r() * 6 })
    }
  }
  return out
}
const attackers = makeSprites(b.attackerStart, 'a')
const defenders = makeSprites(b.defenderStart, 'd')

interface Shot { x1: number; y1: number; x2: number; y2: number; t: number; color: string }
interface Boom { x: number; y: number; t: number }
let shots: Shot[] = []
let booms: Boom[] = []
let start = 0
let raf = 0
let lastRound = -1

/** Bringt die Sprite-Liste einer Seite auf den Stand einer Rundenzählung. */
function applyLosses(list: Sprite[], army: Army, t: number) {
  for (const k of UNIT_KEYS) {
    const alive = list.filter((s) => s.key === k && s.alive)
    let kill = alive.length - vis(army[k])
    while (kill-- > 0) {
      const s = alive.splice(Math.floor(r() * alive.length), 1)[0]
      s.alive = false; s.diedAt = t
      booms.push({ x: s.x, y: s.y, t: t + r() * 300 })
    }
  }
}

function volley(from: Sprite[], to: Sprite[], n: number, t0: number, color: string) {
  const shooters = from.filter((s) => s.alive && UNITS[s.key].attack > 0)
  const targets = to.filter((s) => s.alive)
  if (!shooters.length || !targets.length) return
  for (let i = 0; i < Math.min(n, 45); i++) {
    const a = shooters[Math.floor(r() * shooters.length)], d = targets[Math.floor(r() * targets.length)]
    shots.push({ x1: a.x, y1: a.y, x2: d.x, y2: d.y, t: t0 + r() * 900, color })
  }
}

function drawUnit(ctx: CanvasRenderingContext2D, s: Sprite, t: number) {
  const y = s.y + (UNITS[s.key].kind === 'ship' ? Math.sin(t / 400 + s.bob) * 3 : 0)
  const k = Math.max(0, 1 - phase / INTRO_MS)
  const x = s.side === 'a' ? s.x + k * k * (500 + s.bob * 40) : s.x
  ctx.save(); ctx.translate(x, y)
  if (s.side === 'a') ctx.scale(-1, 1)
  switch (s.key) {
    case 'jaeger':
      ctx.fillStyle = s.side === 'a' ? '#ff9a7a' : '#8ad8ff'
      ctx.beginPath(); ctx.moveTo(7, 0); ctx.lineTo(-5, -4); ctx.lineTo(-3, 0); ctx.lineTo(-5, 4); ctx.fill(); break
    case 'frachter':
      ctx.fillStyle = s.side === 'a' ? '#d9a070' : '#7ab0d0'
      ctx.beginPath(); ctx.ellipse(0, 0, 9, 5, 0, 0, Math.PI * 2); ctx.fill(); break
    case 'lanze':
      ctx.fillStyle = s.side === 'a' ? '#ff6a6a' : '#6aa8ff'
      ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -5); ctx.lineTo(-8, 5); ctx.fill()
      ctx.fillStyle = '#fff'; ctx.fillRect(10, -1, 6, 2); break
    case 'stachel':
      ctx.fillStyle = '#c9d6ff'
      ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(-4, 2); ctx.lineTo(4, 2); ctx.fill(); break
    case 'plasmawerfer':
      ctx.fillStyle = '#ff8ae0'
      ctx.beginPath(); ctx.arc(0, -2, 7, Math.PI, 0); ctx.fill()
      ctx.fillStyle = 'rgba(255,138,224,0.4)'; ctx.beginPath(); ctx.arc(0, -4, 11, 0, Math.PI * 2); ctx.fill(); break
    case 'membran':
      ctx.strokeStyle = 'rgba(125,255,176,0.55)'; ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc(0, 0, 22, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); break
  }
  ctx.restore()
}

function frame(now: number) {
  if (!start) start = now
  const t = now - start
  phase = t
  const ri = t < INTRO_MS ? -1 : Math.floor((t - INTRO_MS) / ROUND_MS)
  if (ri >= 0 && ri !== lastRound && ri < b.rounds.length) {
    lastRound = ri
    round.value = ri + 1
    const rs = b.rounds[ri]
    volley(attackers, defenders, rs.attackerShots, t, '#ffb36a')
    volley(defenders, attackers, rs.defenderShots, t + 700, '#7fe3ff')
  }
  // Verluste werden kurz nach den Salven sichtbar
  for (let i = 0; i < b.rounds.length; i++) {
    const applyAt = INTRO_MS + i * ROUND_MS + 1800
    if (t >= applyAt && !applied.has(i)) {
      applied.add(i)
      applyLosses(attackers, b.rounds[i].attacker, t)
      applyLosses(defenders, b.rounds[i].defender, t)
    }
  }
  if (t > INTRO_MS + b.rounds.length * ROUND_MS + 400) finished.value = true

  const ctx = canvas.value?.getContext('2d')
  if (!ctx) return
  ctx.fillStyle = '#04050c'; ctx.fillRect(0, 0, W, H)
  const neb = ctx.createRadialGradient(600, 80, 0, 600, 80, 500)
  neb.addColorStop(0, 'rgba(120,50,170,0.3)'); neb.addColorStop(1, 'transparent')
  ctx.fillStyle = neb; ctx.fillRect(0, 0, W, H)

  // Koloss-Rücken
  ctx.fillStyle = '#1c2442'
  ctx.beginPath(); ctx.moveTo(0, H)
  for (let x = 0; x <= W; x += 10) ctx.lineTo(x, backY(x) + 4)
  ctx.lineTo(W, H); ctx.fill()
  ctx.strokeStyle = 'rgba(127,227,255,0.5)'; ctx.lineWidth = 2
  ctx.beginPath(); for (let x = 0; x <= W; x += 10) x ? ctx.lineTo(x, backY(x) + 4) : ctx.moveTo(x, backY(x) + 4); ctx.stroke()
  for (let i = 0; i < 14; i++) {     // Biolumineszenz
    const x = 30 + i * 55, p = 0.4 + 0.6 * Math.max(0, Math.sin(now / 500 - i * 0.6))
    ctx.fillStyle = `rgba(160,255,220,${p * 0.7})`
    ctx.beginPath(); ctx.arc(x, backY(x) + 22, 3, 0, Math.PI * 2); ctx.fill()
  }

  for (const s of [...defenders, ...attackers]) if (s.alive) drawUnit(ctx, s, now)

  // Schüsse
  ctx.lineWidth = 1.5
  shots = shots.filter((s) => t - s.t < 250)
  for (const s of shots) {
    if (t < s.t) continue
    ctx.strokeStyle = s.color
    ctx.globalAlpha = 1 - (t - s.t) / 250
    ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke()
  }
  ctx.globalAlpha = 1

  // Explosionen
  booms = booms.filter((e) => t - e.t < 600)
  for (const e of booms) {
    if (t < e.t) continue
    const k = (t - e.t) / 600
    const g = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, 4 + k * 18)
    g.addColorStop(0, `rgba(255,240,200,${1 - k})`); g.addColorStop(0.5, `rgba(255,120,40,${0.8 * (1 - k)})`); g.addColorStop(1, 'transparent')
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(e.x, e.y, 4 + k * 18, 0, Math.PI * 2); ctx.fill()
  }

  if (!finished.value || shots.length || booms.length) raf = requestAnimationFrame(frame)
}
const applied = new Set<number>()

function replay() {
  for (const s of [...attackers, ...defenders]) s.alive = true
  shots = []; booms = []; applied.clear(); start = 0; lastRound = -1; finished.value = false
  cancelAnimationFrame(raf); raf = requestAnimationFrame(frame)
}

onMounted(() => { raf = requestAnimationFrame(frame) })
onBeforeUnmount(() => cancelAnimationFrame(raf))

const rows = computed(() => UNIT_KEYS.filter((k) => b.attackerStart[k] || b.defenderStart[k]).map((k) => ({
  k, name: UNITS[k].name,
  a0: b.attackerStart[k] ?? 0, a1: b.attackerEnd[k] ?? 0,
  d0: b.defenderStart[k] ?? 0, d1: b.defenderEnd[k] ?? 0, rb: b.defenderRebuilt[k] ?? 0,
})))
const winnerText = computed(() => b.winner === 'attacker' ? `${props.report.attackerName} siegt` :
  b.winner === 'defender' ? `${props.report.defenderName} hält stand` : 'Unentschieden')
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal">
      <button class="x" @click="emit('close')">×</button>
      <h3>{{ report.attackerName }} ⚔ {{ report.defenderName }}</h3>
      <div class="stage">
        <canvas ref="canvas" :width="W" :height="H" />
        <div class="round">{{ round ? `Runde ${round} / ${b.rounds.length}` : 'Anflug …' }}<span v-if="scale > 1"> · 1 Symbol = {{ scale }} Einheiten</span></div>
        <div v-if="finished" class="result">{{ winnerText }}</div>
      </div>
      <button v-if="finished" @click="replay">↻ Nochmal ansehen</button>
      <table>
        <thead><tr><th>Einheit</th><th>Angreifer</th><th>Verteidiger</th></tr></thead>
        <tbody>
          <tr v-for="row in rows" :key="row.k">
            <td>{{ row.name }}</td>
            <td>{{ row.a0 ? `${fmt(row.a0)} → ${fmt(row.a1)}` : '–' }}</td>
            <td>
              {{ row.d0 ? `${fmt(row.d0)} → ${fmt(row.d1)}` : '–' }}
              <span v-if="row.rb" class="rb">(+{{ row.rb }} regeneriert)</span>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="report.loot.erz + report.loot.kristall + report.loot.plasma > 0" class="loot">
        Beute: {{ fmt(report.loot.erz) }} Erz · {{ fmt(report.loot.kristall) }} Kristall · {{ fmt(report.loot.plasma) }} Plasma
      </p>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(0,0,0,0.7); display: flex; align-items: center; justify-content: center; z-index: 20; padding: 10px; }
.modal { position: relative; background: #0a0f24; border: 1px solid rgba(120,160,255,0.35); border-radius: 10px; padding: 14px; width: min(830px, 100%); max-height: 100%; overflow: auto; color: #dfe7ff; font: 13px var(--font); }
h3 { margin: 0 0 8px; color: #ffd76a; }
.x { position: absolute; top: 8px; right: 10px; background: none; border: none; color: #dfe7ff; font-size: 20px; cursor: pointer; }
.stage { position: relative; }
canvas { width: 100%; height: auto; display: block; border-radius: 6px; }
.round { position: absolute; top: 8px; left: 10px; font-size: 12px; opacity: 0.85; }
.result { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 700; color: #ffd76a; text-shadow: 0 0 20px #000; pointer-events: none; }
button { margin-top: 8px; background: linear-gradient(180deg, rgba(40,52,110,0.85), rgba(22,30,70,0.85)); color: var(--text); border: 1px solid rgba(110,135,220,0.45); border-radius: 4px; padding: 5px 10px; cursor: pointer; }
table { width: 100%; border-collapse: collapse; margin-top: 10px; }
th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid rgba(120,160,255,0.15); }
th { color: #9fb4ff; font-weight: 600; }
.rb { color: #7dffb0; font-size: 11px; }
.loot { color: #7dffb0; }
</style>
