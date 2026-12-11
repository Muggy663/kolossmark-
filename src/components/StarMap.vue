<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref, computed, watch } from 'vue'
import { gameNow } from '../clock'
import {
  generateSystem, planetPos, colossusPos, intercept, rng, HOUR, WORLD_SEED,
  type Colossus, type Vec,
} from '../shared/world'
import { fleetPos } from '../shared/missions'
import { RESONANCE_RANGE } from '../shared/herds'
import { BOSS_COLOSSUS, BOSS_ID, bossHealth, isBossAlive, type BossState } from '../shared/boss'
import { stormAt, nextStorm, STORM_INNER, STORM_OUTER, STORM_WIDTH } from '../shared/storm'
import { fmtDur } from '../format'
import type { Fleet } from '../shared/types'

const props = defineProps<{
  players: Colossus[]; myId: string; fleets?: Fleet[]; myHerdId?: string | null; boss?: BossState | null
}>()
const isAlly = (c: Colossus) => !!props.myHerdId && c.herdId === props.myHerdId && c.id !== props.myId

const sys = generateSystem(WORLD_SEED)
const allColossi = computed(() => [...sys.colossi, BOSS_COLOSSUS, ...props.players])
const bossAlive = computed(() => !props.boss || isBossAlive(props.boss))
const meRef = computed(() => props.players.find((c) => c.id === props.myId) ?? sys.colossi[0])

const canvas = ref<HTMLCanvasElement | null>(null)
const selected = ref<Colossus | null>(null)
const timeScale = ref(1)            // 1 = Echtzeit; höhere Werte sind nur eine Vorschau
const fleetSpeed = 220               // Einheiten pro Stunde
// Spielzeit = Serverzeit + optionaler Vorschau-Versatz (nur Anzeige)
let previewOffset = 0
let simTime = gameNow()
const previewMs = ref(0)
const simNow = ref(simTime)
let lastFrame = performance.now()
let raf = 0
let focused = false

// Kamera
const cam = { x: 0, y: 0, zoom: 0.55 }
let drag: { x: number; y: number; moved: boolean } | null = null
let pinch: { d: number; zoom: number } | null = null
const pointers = new Map<number, { x: number; y: number }>()

// Hintergrundsterne (fest, deterministisch)
const starRand = rng(42)
const stars = Array.from({ length: 600 }, () => ({
  x: (starRand() - 0.5) * 4000, y: (starRand() - 0.5) * 4000,
  s: starRand() * 1.6 + 0.2, d: starRand() * 0.6 + 0.2, tw: starRand() * 6,
}))

// Asteroiden in Gürteln
const asteroidRand = rng(7)
const asteroids = sys.belts.flatMap((b) =>
  Array.from({ length: 260 }, () => ({
    belt: b,
    r: b.inner + asteroidRand() * (b.outer - b.inner),
    a: asteroidRand() * Math.PI * 2,
    s: asteroidRand() * 1.8 + 0.4,
  })),
)
const beltColor = { erz: '#b98b62', kristall: '#7fe3ff', plasma: '#ff6ad5' }

// Abfangkurs nur 4× pro Sekunde neu berechnen
const interceptTick = ref(0)
const interceptInfo = computed(() => {
  void interceptTick.value
  const me = meRef.value
  if (!selected.value || selected.value.id === me.id) return null
  const from = colossusPos(me, simTime)
  const hit = intercept(from, simTime, fleetSpeed, selected.value)
  return hit ? { ...hit, from, etaH: (hit.time - simTime) / HOUR } : null
})

function toScreen(p: Vec, w: number, h: number): Vec {
  return { x: (p.x - cam.x) * cam.zoom + w / 2, y: (p.y - cam.y) * cam.zoom + h / 2 }
}
function toWorld(sx: number, sy: number, w: number, h: number): Vec {
  return { x: (sx - w / 2) / cam.zoom + cam.x, y: (sy - h / 2) / cam.zoom + cam.y }
}

function drawColossus(ctx: CanvasRenderingContext2D, c: Colossus, t: number, w: number, h: number) {
  const p = colossusPos(c, t)
  const ahead = colossusPos(c, t + HOUR * 0.5)
  const ang = Math.atan2(ahead.y - p.y, ahead.x - p.x)
  const s = toScreen(p, w, h)
  const isBoss = c.id === BOSS_ID
  if (isBoss && !bossAlive.value) return drawSleepingBoss(ctx, c, t, w, h)
  // Größe wächst gedämpft mit dem Zoom, damit sich Kolosse beim Hineinzoomen nicht überdecken
  const size = Math.max(isBoss ? 9 : 3.5, c.size * 0.75 * Math.pow(cam.zoom, 0.6))
  if (s.x < -100 || s.y < -100 || s.x > w + 100 || s.y > h + 100) return
  const tnow = performance.now()
  const seed = c.phase * 10
  const swim = Math.sin(tnow / 900 + seed)            // Schwimmrhythmus
  const isMe = c.id === meRef.value.id
  const isSel = c.id === selected.value?.id
  const wild = !c.owner && !isBoss
  const L = size * 2.4                                 // halbe Körperlänge
  const W = size * 0.75                                // halbe Körperbreite

  ctx.save()
  ctx.translate(s.x, s.y)
  ctx.rotate(ang)

  // Urkoloss: pulsierende Feueraura und Hornkranz
  if (isBoss) {
    const p = 0.5 + 0.5 * Math.sin(tnow / 500)
    const fg = ctx.createRadialGradient(0, 0, 0, 0, 0, L * 2.4)
    fg.addColorStop(0, `rgba(255,120,40,${0.35 + p * 0.2})`); fg.addColorStop(0.5, 'rgba(255,60,20,0.12)'); fg.addColorStop(1, 'transparent')
    ctx.fillStyle = fg; ctx.beginPath(); ctx.arc(0, 0, L * 2.4, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#ffb36a'; ctx.lineWidth = 1.5
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath(); ctx.moveTo(L * 0.3 - Math.abs(i) * L * 0.12, i * W * 0.28)
      ctx.lineTo(L * 0.1 - Math.abs(i) * L * 0.18, i * W * 0.28 + Math.sign(i || 1) * W * 0.9); ctx.stroke()
    }
  }

  // Leuchtende Aura
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, L * 1.4)
  g.addColorStop(0, `hsla(${c.hue},90%,65%,${wild ? 0.16 : 0.32})`)
  g.addColorStop(1, 'transparent')
  ctx.fillStyle = g
  ctx.beginPath(); ctx.arc(0, 0, L * 1.4, 0, Math.PI * 2); ctx.fill()

  const bodyFill = `hsl(${c.hue},${wild ? 18 : 38}%,${wild ? 18 : 24}%)`
  const ally = isAlly(c)
  const edge = isMe ? '#ffd76a' : isSel ? '#ffffff' : ally ? '#7dffb0' : `hsla(${c.hue},70%,${wild ? 45 : 62}%,0.9)`
  ctx.fillStyle = bodyFill
  ctx.strokeStyle = edge
  ctx.lineWidth = isMe || isSel || ally ? 1.8 : 1

  // Brustflossen (schlagen im Rhythmus)
  const fin = 0.35 + swim * 0.25
  for (const side of [-1, 1]) {
    ctx.beginPath()
    ctx.moveTo(L * 0.25, side * W * 0.7)
    ctx.quadraticCurveTo(-L * 0.05, side * W * (1.9 + fin), -L * 0.35, side * W * (1.6 + fin))
    ctx.quadraticCurveTo(-L * 0.1, side * W * 0.9, -L * 0.1, side * W * 0.6)
    ctx.closePath(); ctx.fill(); ctx.stroke()
  }

  // Körper: runder Kopf, sich verjüngender Schwanz, der seitlich schwingt
  const sway = swim * W * 0.45
  ctx.beginPath()
  ctx.moveTo(L, 0)
  ctx.bezierCurveTo(L, -W * 1.1, L * 0.2, -W * 1.15, -L * 0.3, -W * 0.7)
  ctx.quadraticCurveTo(-L * 0.75, -W * 0.35 + sway * 0.5, -L * 1.05, sway)
  ctx.quadraticCurveTo(-L * 0.75, W * 0.35 + sway * 0.5, -L * 0.3, W * 0.7)
  ctx.bezierCurveTo(L * 0.2, W * 1.15, L, W * 1.1, L, 0)
  ctx.fill(); ctx.stroke()

  // Schwanzflosse
  ctx.beginPath()
  ctx.moveTo(-L * 1.0, sway)
  ctx.quadraticCurveTo(-L * 1.2, sway - W * 0.4, -L * 1.4, sway - W * 1.1)
  ctx.quadraticCurveTo(-L * 1.22, sway, -L * 1.4, sway + W * 1.1)
  ctx.quadraticCurveTo(-L * 1.2, sway + W * 0.4, -L * 1.0, sway)
  ctx.fill(); ctx.stroke()

  // Biolumineszente Punkte entlang der Wirbelsäule
  for (let i = 0; i < 6; i++) {
    const x = L * 0.6 - i * L * 0.27
    const pulse = 0.4 + 0.6 * Math.max(0, Math.sin(tnow / 500 - i * 0.7 + seed))
    ctx.fillStyle = `hsla(${(c.hue + 40) % 360},100%,75%,${pulse * (wild ? 0.5 : 0.9)})`
    ctx.beginPath(); ctx.arc(x, i * sway * 0.12, Math.max(0.6, size * 0.09), 0, Math.PI * 2); ctx.fill()
  }

  // Auge
  ctx.fillStyle = wild ? 'rgba(255,120,90,0.8)' : '#e8f4ff'
  ctx.beginPath(); ctx.arc(L * 0.72, -W * 0.38, Math.max(0.7, size * 0.1), 0, Math.PI * 2); ctx.fill()

  // Stadtlichter auf dem Rücken (nur bei Spieler-Kolossen)
  if (!wild && size > 5) {
    const lr = rng(c.hue * 13 + 1)
    const px = Math.max(1, size * 0.11)
    for (let i = 0; i < 12; i++) {
      const lx = (lr() - 0.55) * L * 1.1
      const ly = (lr() - 0.5) * W * 1.0
      if (Math.sin(tnow / 1100 + i * 2.3 + c.hue) > -0.7) {
        ctx.fillStyle = isMe ? '#ffe9a8' : `hsl(${c.hue},100%,82%)`
        ctx.fillRect(lx, ly, px, px)
      }
    }
  }
  ctx.restore()

  if (cam.zoom > 0.45 || isMe || isSel) {
    ctx.fillStyle = isMe ? '#ffd76a' : ally ? '#7dffb0' : wild ? 'rgba(180,190,210,0.5)' : 'rgba(220,230,255,0.85)'
    ctx.font = '11px Exo 2, system-ui'
    ctx.textAlign = 'center'
    const tag = c.herdTag ? `[${c.herdTag}] ` : ''
    if (isBoss) { ctx.fillStyle = '#ffb36a'; ctx.font = 'bold 13px system-ui' }
    ctx.fillText(c.owner ? `${tag}${c.name} · ${c.owner}` : isBoss ? `🔥 ${c.name}` : c.name, s.x, s.y - L * 1.45 - 6)
  }
  if (isBoss && props.boss) {
    // Lebensbalken
    const bw = Math.max(60, L * 3), hp = bossHealth(props.boss)
    const by = s.y + L * 1.3 + 6
    ctx.fillStyle = 'rgba(40,5,5,0.85)'; ctx.fillRect(s.x - bw / 2, by, bw, 6)
    ctx.fillStyle = '#ff5a2a'; ctx.fillRect(s.x - bw / 2, by, bw * hp, 6)
    ctx.strokeStyle = '#ffb36a'; ctx.lineWidth = 1; ctx.strokeRect(s.x - bw / 2, by, bw, 6)
  }
}

function drawSleepingBoss(ctx: CanvasRenderingContext2D, c: Colossus, t: number, w: number, h: number) {
  const s = toScreen(colossusPos(c, t), w, h)
  const r = Math.max(10, 26 * Math.pow(cam.zoom, 0.6))
  ctx.fillStyle = `rgba(120,140,200,${0.12 + 0.06 * Math.sin(performance.now() / 1500)})`
  ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = 'rgba(180,190,220,0.6)'; ctx.font = '11px Exo 2, system-ui'; ctx.textAlign = 'center'
  ctx.fillText(`💤 ${c.name} ruht`, s.x, s.y - r - 4)
}

function drawRoute(ctx: CanvasRenderingContext2D, c: Colossus, t: number, w: number, h: number, hours: number, color: string) {
  ctx.strokeStyle = color
  ctx.setLineDash([4, 6])
  ctx.lineWidth = 1.2
  ctx.beginPath()
  for (let i = 0; i <= 120; i++) {
    const s = toScreen(colossusPos(c, t + (hours * HOUR * i) / 120), w, h)
    if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y)
  }
  ctx.stroke()
  ctx.setLineDash([])
}

/** Sturmkeil mit wirbelnden Schlieren und Blitzen. */
function drawStorm(ctx: CanvasRenderingContext2D, angle: number, sun: Vec, now: number) {
  const r0 = STORM_INNER * cam.zoom, r1 = STORM_OUTER * cam.zoom
  const a0 = angle - STORM_WIDTH / 2, a1 = angle + STORM_WIDTH / 2
  ctx.save()
  ctx.beginPath(); ctx.arc(sun.x, sun.y, r1, a0, a1); ctx.arc(sun.x, sun.y, r0, a1, a0, true); ctx.closePath()
  const g = ctx.createRadialGradient(sun.x, sun.y, r0, sun.x, sun.y, r1)
  const flicker = 0.18 + 0.06 * Math.sin(now / 120) + (Math.random() < 0.03 ? 0.15 : 0)
  g.addColorStop(0, `rgba(120,70,255,${flicker * 0.4})`); g.addColorStop(0.5, `rgba(160,90,255,${flicker})`); g.addColorStop(1, `rgba(60,200,255,${flicker * 0.6})`)
  ctx.fillStyle = g; ctx.fill()
  ctx.clip()
  // Schlieren
  ctx.strokeStyle = 'rgba(200,170,255,0.18)'; ctx.lineWidth = 2
  for (let i = 0; i < 14; i++) {
    const rr = r0 + ((i / 14) * (r1 - r0) + now / 30) % (r1 - r0)
    const off = Math.sin(now / 900 + i) * 0.1
    ctx.beginPath(); ctx.arc(sun.x, sun.y, rr, a0 + off, a0 + off + STORM_WIDTH * 0.5); ctx.stroke()
  }
  // Blitze
  if (Math.random() < 0.25) {
    const a = a0 + Math.random() * STORM_WIDTH, rStart = r0 + Math.random() * (r1 - r0) * 0.6
    let x = sun.x + Math.cos(a) * rStart, y = sun.y + Math.sin(a) * rStart
    ctx.strokeStyle = 'rgba(230,220,255,0.9)'; ctx.lineWidth = 1.4; ctx.shadowColor = '#b48cff'; ctx.shadowBlur = 12
    ctx.beginPath(); ctx.moveTo(x, y)
    for (let k = 0; k < 6; k++) {
      x += Math.cos(a) * 18 + (Math.random() - 0.5) * 22; y += Math.sin(a) * 18 + (Math.random() - 0.5) * 22
      ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  ctx.restore()
  // Rand
  ctx.strokeStyle = 'rgba(180,140,255,0.5)'; ctx.lineWidth = 1; ctx.setLineDash([6, 6])
  ctx.beginPath(); ctx.moveTo(sun.x + Math.cos(a0) * r0, sun.y + Math.sin(a0) * r0); ctx.lineTo(sun.x + Math.cos(a0) * r1, sun.y + Math.sin(a0) * r1); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(sun.x + Math.cos(a1) * r0, sun.y + Math.sin(a1) * r0); ctx.lineTo(sun.x + Math.cos(a1) * r1, sun.y + Math.sin(a1) * r1); ctx.stroke()
  ctx.setLineDash([])
}

const stormInfo = computed(() => {
  const s = nextStorm(simNow.value)
  return s.active || (simNow.value >= s.startsAt && simNow.value < s.endsAt)
    ? { active: true, text: `⚡ Leerensturm tobt · noch ${fmtDur(s.endsAt - simNow.value)}` }
    : { active: false, text: `⚡ Nächster Leerensturm in ${fmtDur(s.startsAt - simNow.value)}` }
})

let lastIntercept = 0
function frame(now: number) {
  const el = canvas.value
  if (!el) return
  const dt = now - lastFrame
  lastFrame = now
  previewOffset += dt * (timeScale.value - 1)
  simTime = gameNow() + previewOffset
  simNow.value = simTime
  previewMs.value = previewOffset
  if (now - lastIntercept > 250) { lastIntercept = now; interceptTick.value++ }

  if (!focused && props.myId && props.players.some((c) => c.id === props.myId)) {
    focused = true
    focusMe()
  }

  const dpr = window.devicePixelRatio || 1
  const w = el.clientWidth, h = el.clientHeight
  if (el.width !== w * dpr || el.height !== h * dpr) { el.width = w * dpr; el.height = h * dpr }
  const ctx = el.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

  // Hintergrund mit Nebel
  ctx.fillStyle = '#04050c'
  ctx.fillRect(0, 0, w, h)
  const neb = ctx.createRadialGradient(w * 0.7, h * 0.3, 0, w * 0.7, h * 0.3, Math.max(w, h))
  neb.addColorStop(0, 'rgba(90,40,140,0.25)')
  neb.addColorStop(0.5, 'rgba(20,60,120,0.12)')
  neb.addColorStop(1, 'transparent')
  ctx.fillStyle = neb
  ctx.fillRect(0, 0, w, h)

  // Parallax-Sterne
  for (const st of stars) {
    const sx = (st.x - cam.x * st.d) * cam.zoom * st.d + w / 2
    const sy = (st.y - cam.y * st.d) * cam.zoom * st.d + h / 2
    if (sx < 0 || sy < 0 || sx > w || sy > h) continue
    ctx.globalAlpha = 0.5 + Math.sin(now / 900 + st.tw) * 0.3
    ctx.fillStyle = '#cfe0ff'
    ctx.fillRect(sx, sy, st.s, st.s)
  }
  ctx.globalAlpha = 1

  // Sonne
  const sun = toScreen({ x: 0, y: 0 }, w, h)
  const sr = 40 * cam.zoom
  const sg = ctx.createRadialGradient(sun.x, sun.y, 0, sun.x, sun.y, sr * 5)
  sg.addColorStop(0, '#fff6d0'); sg.addColorStop(0.2, '#ffb340'); sg.addColorStop(1, 'transparent')
  ctx.fillStyle = sg
  ctx.beginPath(); ctx.arc(sun.x, sun.y, sr * 5, 0, Math.PI * 2); ctx.fill()

  // Planetenbahnen und Planeten
  for (const p of sys.planets) {
    ctx.strokeStyle = 'rgba(120,150,220,0.12)'
    ctx.beginPath(); ctx.arc(sun.x, sun.y, p.orbitRadius * cam.zoom, 0, Math.PI * 2); ctx.stroke()
    const s = toScreen(planetPos(p, simTime), w, h)
    const pr = p.size * cam.zoom * 1.4
    const pg = ctx.createRadialGradient(s.x - pr / 3, s.y - pr / 3, 0, s.x, s.y, pr)
    pg.addColorStop(0, '#ffffff'); pg.addColorStop(0.25, p.color); pg.addColorStop(1, '#111')
    ctx.fillStyle = pg
    ctx.beginPath(); ctx.arc(s.x, s.y, pr, 0, Math.PI * 2); ctx.fill()
    ctx.fillStyle = 'rgba(200,210,240,0.6)'; ctx.font = '10px system-ui'; ctx.textAlign = 'center'
    ctx.fillText(p.name, s.x, s.y + pr + 12)
  }

  // Asteroidengürtel (drehen langsam)
  ctx.globalAlpha = 0.55
  for (const a of asteroids) {
    const ang = a.a + simTime / (HOUR * 200)
    const s = toScreen({ x: Math.cos(ang) * a.r, y: Math.sin(ang) * a.r }, w, h)
    ctx.fillStyle = beltColor[a.belt.resource]
    ctx.fillRect(s.x, s.y, a.s * cam.zoom * 1.5, a.s * cam.zoom * 1.5)
  }
  ctx.globalAlpha = 1

  // Leerensturm
  const storm = stormAt(simTime)
  if (storm.active) drawStorm(ctx, storm.angle, sun, now)

  // Handelsstationen
  for (const st of sys.stations) {
    const s = toScreen(st.pos, w, h)
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(now / 3000)
    ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 1.5
    ctx.strokeRect(-8, -8, 16, 16)
    ctx.rotate(Math.PI / 4); ctx.strokeRect(-6, -6, 12, 12)
    ctx.restore()
    ctx.fillStyle = '#7dffb0'; ctx.font = '11px Exo 2, system-ui'; ctx.textAlign = 'center'
    ctx.fillText(st.name, s.x, s.y + 22)
  }

  // Routen
  drawRoute(ctx, meRef.value, simTime, w, h, 24, 'rgba(255,215,106,0.5)')
  if (selected.value && selected.value.id !== meRef.value.id) {
    drawRoute(ctx, selected.value, simTime, w, h, 24, 'rgba(255,255,255,0.45)')
  }

  // Schwarmresonanz: Reichweite und Lichtbänder zu Verbündeten in der Nähe
  if (props.myHerdId) {
    const me = meRef.value
    const mp = colossusPos(me, simTime)
    const ms = toScreen(mp, w, h)
    ctx.strokeStyle = 'rgba(125,255,176,0.12)'; ctx.setLineDash([3, 8])
    ctx.beginPath(); ctx.arc(ms.x, ms.y, RESONANCE_RANGE * cam.zoom, 0, Math.PI * 2); ctx.stroke()
    ctx.setLineDash([])
    for (const a of props.players) {
      if (!isAlly(a)) continue
      const ap = colossusPos(a, simTime)
      if (Math.hypot(ap.x - mp.x, ap.y - mp.y) > RESONANCE_RANGE) continue
      const as = toScreen(ap, w, h)
      const pulse = 0.35 + 0.25 * Math.sin(now / 400)
      const grad = ctx.createLinearGradient(ms.x, ms.y, as.x, as.y)
      grad.addColorStop(0, `rgba(255,215,106,${pulse})`); grad.addColorStop(1, `rgba(125,255,176,${pulse})`)
      ctx.strokeStyle = grad; ctx.lineWidth = 3
      ctx.beginPath(); ctx.moveTo(ms.x, ms.y); ctx.lineTo(as.x, as.y); ctx.stroke()
      // wandernder Lichtpunkt
      const k = (now / 1200) % 1
      ctx.fillStyle = '#d8ffe9'
      ctx.beginPath(); ctx.arc(ms.x + (as.x - ms.x) * k, ms.y + (as.y - ms.y) * k, 2.5, 0, Math.PI * 2); ctx.fill()
      ctx.lineWidth = 1
    }
  }

  // Kolosse
  for (const c of allColossi.value) drawColossus(ctx, c, simTime, w, h)

  // Flotten
  for (const f of props.fleets ?? []) {
    const home = allColossi.value.find((c) => c.id === f.owner) ?? null
    if (!home && !f.from) continue
    const { pos, to } = fleetPos(f, home, simTime)
    const s = toScreen(pos, w, h), e = toScreen(to, w, h)
    const mine = f.owner === props.myId
    const color = mine
      ? (f.status === 'returning' ? '#7dffb0' : f.mission === 'scout' ? '#7fe3ff' : f.mission === 'expedition' ? '#c9b6ff' : '#ffb36a')
      : f.owner.startsWith('npc:') ? '#ff3ad0' : '#ff4a4a'
    ctx.strokeStyle = color; ctx.globalAlpha = 0.35; ctx.setLineDash([2, 5])
    ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(e.x, e.y); ctx.stroke()
    ctx.setLineDash([]); ctx.globalAlpha = 1
    const ang = Math.atan2(e.y - s.y, e.x - s.x)
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(ang)
    ctx.fillStyle = color
    for (const [dx, dy] of [[0, 0], [-7, -5], [-7, 5]]) {
      ctx.beginPath(); ctx.moveTo(dx + 5, dy); ctx.lineTo(dx - 3, dy - 3); ctx.lineTo(dx - 3, dy + 3); ctx.fill()
    }
    ctx.restore()
    if (!mine) {
      ctx.strokeStyle = '#ff4a4a'
      ctx.beginPath(); ctx.arc(e.x, e.y, 10 + Math.sin(now / 150) * 3, 0, Math.PI * 2); ctx.stroke()
    }
  }

  // Abfangkurs
  const ic = interceptInfo.value
  if (ic) {
    const a = toScreen(ic.from, w, h), b = toScreen(ic.point, w, h)
    ctx.strokeStyle = '#ff5a5a'; ctx.lineWidth = 1.5
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke()
    ctx.beginPath(); ctx.arc(b.x, b.y, 8 + Math.sin(now / 200) * 2, 0, Math.PI * 2); ctx.stroke()
  }

  raf = requestAnimationFrame(frame)
}

function onDown(e: PointerEvent) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: cam.zoom }
    drag = null
  } else {
    drag = { x: e.clientX, y: e.clientY, moved: false }
  }
}
function onMove(e: PointerEvent) {
  if (!pointers.has(e.pointerId)) return
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
  if (pinch && pointers.size === 2) {
    const [a, b] = [...pointers.values()]
    cam.zoom = clampZoom(pinch.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d))
    return
  }
  if (!drag) return
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y
  if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true
  cam.x -= dx / cam.zoom; cam.y -= dy / cam.zoom
  drag.x = e.clientX; drag.y = e.clientY
}
function onUp(e: PointerEvent) {
  pointers.delete(e.pointerId)
  if (pointers.size < 2) pinch = null
  if (drag && !drag.moved && canvas.value) {
    const r = canvas.value.getBoundingClientRect()
    const wp = toWorld(e.clientX - r.left, e.clientY - r.top, r.width, r.height)
    let best: Colossus | null = null, bestD = 40 / cam.zoom
    for (const c of allColossi.value) {
      const p = colossusPos(c, simTime)
      const d = Math.hypot(p.x - wp.x, p.y - wp.y)
      if (d < bestD) { best = c; bestD = d }
    }
    selected.value = best
  }
  drag = null
}
const clampZoom = (z: number) => Math.min(3, Math.max(0.15, z))
function onWheel(e: WheelEvent) {
  e.preventDefault()
  cam.zoom = clampZoom(cam.zoom * (e.deltaY < 0 ? 1.12 : 0.89))
}
function focusMe() {
  const p = colossusPos(meRef.value, simTime)
  cam.zoom = 1.2
  cam.x = p.x
  // Auf schmalen Bildschirmen liegt das Basis-Panel unten: Koloss ins obere Drittel rücken
  const el = canvas.value
  const shift = el && el.clientWidth < 700 ? el.clientHeight * 0.22 : 0
  cam.y = p.y + shift / cam.zoom
}
function resetTime() { timeScale.value = 1; previewOffset = 0; simTime = gameNow() }
// Zurück auf Echtzeit = auch zurück zum Jetzt-Zeitpunkt
watch(timeScale, (v) => { if (v === 1) resetTime() })

onMounted(() => { raf = requestAnimationFrame(frame) })
onBeforeUnmount(() => cancelAnimationFrame(raf))

function fmtOffset(ms: number) {
  const h = Math.floor(ms / HOUR), m = Math.floor((ms % HOUR) / 60_000)
  return h ? `${h} h ${m} min` : `${m} min`
}
const fmtTime = (t: number) => new Date(t).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div class="wrap">
    <canvas
      ref="canvas"
      @pointerdown="onDown" @pointermove="onMove" @pointerup="onUp" @pointercancel="onUp"
      @wheel="onWheel"
    />
    <div class="hud top">
      <strong>KOLOSSMARK</strong>
      <span class="sys">System Seraph-7</span>
      <button @click="focusMe">Mein Koloss</button>
      <label>
        Kartenvorschau
        <select v-model.number="timeScale" title="Spult nur die Karte vor, um Routen zu planen">
          <option :value="1">Echtzeit</option>
          <option :value="60">60×</option>
          <option :value="600">600×</option>
          <option :value="3600">3600×</option>
        </select>
      </label>
      <button v-if="timeScale !== 1 || Math.abs(previewMs) > 5000" @click="resetTime">Jetzt</button>
      <slot name="toolbar" />
    </div>
    <slot />
    <div v-if="Math.abs(previewMs) > 60_000" class="hud preview">
      🔭 Kartenvorschau: {{ previewMs > 0 ? '+' : '−' }}{{ fmtOffset(Math.abs(previewMs)) }} ·
      nur Anzeige – Bauen und Rohstoffe laufen in Echtzeit
      <button @click="resetTime">Zurück zu jetzt</button>
    </div>
    <div v-if="selected" class="hud panel">
      <button class="close" @click="selected = null">×</button>
      <h3>{{ selected.name }}</h3>
      <p>{{ selected.owner ? 'Kommandant: ' + selected.owner : 'Wilder Koloss (herrenlos)' }}</p>
      <p>Bahnradius ≈ {{ Math.round(selected.baseRadius) }} · Umlauf {{ Math.abs(Math.round(selected.periodH)) }} h</p>
      <template v-if="selected.id !== meRef.id">
        <slot name="target" :target="selected">
          <p v-if="interceptInfo" class="hit">
            Abfangkurs: {{ interceptInfo.etaH.toFixed(1) }} h<br />
            Ankunft: {{ fmtTime(interceptInfo.time) }}
          </p>
          <p v-else class="miss">Kein Abfangen innerhalb von 72 h möglich.</p>
        </slot>
      </template>
      <p v-else>Das ist dein Sternenkoloss.</p>
    </div>
    <div :class="['hud', 'stormchip', { active: stormInfo.active }]" title="Im Sturm: weniger Erz/Kristall, aber dreifach Plasma. Herdenmitglieder in der Nähe schirmen ab.">{{ stormInfo.text }}</div>
    <div class="hud hint">Ziehen = verschieben · Mausrad/Zwei Finger = zoomen · Klick auf Koloss = Route &amp; Abfangkurs</div>
  </div>
</template>

<style scoped>
.wrap { position: fixed; inset: 0; }
canvas { width: 100%; height: 100%; display: block; touch-action: none; cursor: grab; }
.hud { position: absolute; color: var(--text); font: 13px var(--font); background: linear-gradient(160deg, rgba(16,22,52,0.82), rgba(8,11,28,0.82));
  border: 1px solid var(--line); border-radius: var(--radius); padding: 8px 12px; backdrop-filter: blur(10px) saturate(1.3);
  box-shadow: 0 10px 30px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.05); }
.top { top: 12px; left: 12px; right: 12px; display: flex; gap: 12px; align-items: center; flex-wrap: wrap; }
.top strong { font-family: var(--display); font-weight: 800; letter-spacing: 4px; font-size: 14px;
  background: linear-gradient(90deg, #ffe9a8, #ffb347); -webkit-background-clip: text; background-clip: text; color: transparent; }
.top { border-color: rgba(255,215,106,0.25); }
.panel { top: 70px; right: 12px; width: 260px; max-height: calc(100% - 140px); overflow-y: auto; z-index: 2; }
.panel h3 { margin: 0 0 6px; color: #fff; }
.panel p { margin: 4px 0; }
.close { position: absolute; top: 4px; right: 6px; border: none; background: none; font-size: 16px; cursor: pointer; }
.hit { color: #ff8a8a; }
.miss { color: #999; }
.hint { bottom: 12px; right: 12px; opacity: 0.7; font-size: 12px; }
.stormchip { bottom: 12px; left: 12px; font-size: 12px; color: #c9a8ff; border-color: rgba(180,140,255,0.35); }
.stormchip.active { color: #fff; border-color: #b48cff; background: rgba(70,30,140,0.75); animation: stormGlow 1.2s infinite alternate; }
@keyframes stormGlow { to { box-shadow: 0 0 18px rgba(180,140,255,0.6); } }
.preview { top: 66px; left: 50%; transform: translateX(-50%); border-color: #7fe3ff; color: #bff2ff;
  display: flex; gap: 10px; align-items: center; z-index: 3; white-space: nowrap; }
@media (max-width: 700px) { .preview { white-space: normal; width: 80%; font-size: 12px; } }
:deep(button), select { padding: 4px 10px; font-size: 12.5px; }
select { background: rgba(22,30,70,0.85); color: var(--text); border: 1px solid rgba(110,135,220,0.45); border-radius: 8px; font-family: var(--font); }
@media (max-width: 700px) {
  .sys, .hint, .top label { display: none; }
  .stormchip { top: auto; bottom: calc(46vh + 14px); left: 6px; font-size: 11px; padding: 4px 8px; }
  .top { gap: 6px; padding: 6px 8px; top: 6px; left: 6px; right: 6px; }
  .top strong { letter-spacing: 1px; font-size: 12px; }
  .panel { top: 60px; left: 8px; right: 8px; width: auto; }
}
</style>
