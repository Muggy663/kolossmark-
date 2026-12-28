<script setup lang="ts">
// Lebendige Seitenansicht des eigenen Kolosses (Look 2030): Glas-Module auf leuchtenden Plattformen,
// Biolumineszenz unter der Haut, Hologramm-Baustellen mit Fortschrittsring.
// Antippen eines Gebäudes wählt es in der Bauliste aus.
import { drawShip, drawTrail, drawTurret, shipTint } from '../sprites2d'
import { SHIP_KEYS, type ShipKey, type DefenseKey } from '../shared/units'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { t as tl } from '../i18n'
import { TECH_BUILDINGS, buildTime, BUILDINGS, type BuildingKey, type PlayerState } from '../shared/economy'

const props = defineProps<{ live: PlayerState; hue: number; now: number; storm?: boolean }>()
const emit = defineEmits<{ pick: [b: BuildingKey]; quick: [b: BuildingKey, x: number, y: number] }>()

const canvas = ref<HTMLCanvasElement | null>(null)
let raf = 0
let W = 300, H = 190

interface Particle { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string; size: number; g: number }
let particles: Particle[] = []
interface Ring { x: number; y: number; t: number; color: string }
let rings: Ring[] = []
interface Drone { b: BuildingKey; t: number }
let drones: Drone[] = []
let flash = 0
let hover: BuildingKey | null = null
const picked = { b: null as BuildingKey | null, t: 0 }

// Bauplätze entlang des Rückens (Anteil der Breite) und Leuchtfarbe je Gebäude
const SLOTS: Record<BuildingKey, number> = {
  lager: 0.09, erzbohrer: 0.185, kristallsieb: 0.28, genlabor: 0.375, nervenzentrum: 0.47, heilnest: 0.565, plasmazapfer: 0.66, werft: 0.755, sonar: 0.85,
  // Sternenfahrer-Technik: hintere Reihe zwischen den Bauplätzen, erscheint erst nach dem Bau
  traktor: 0.1375, replikator: 0.2325, deflektor: 0.3275, subraum: 0.4225, warpkern: 0.6125, holokammer: 0.7075, hangar: 0.8025, tresor: 0.5175,
}
const isTech = (b: BuildingKey) => TECH_BUILDINGS.includes(b) || b === 'hangar' || b === 'tresor'
/** Sichtbare Bauplätze: alle Grundgebäude, Technik nur wenn gebaut oder im Bau. */
const visibleSlots = (): BuildingKey[] => (Object.keys(SLOTS) as BuildingKey[]).filter((b) => !isTech(b) || (props.live.buildings[b] ?? 0) > 0 || props.live.queue?.building === b || props.live.queue2?.building === b)
const TECH_LIFT = 9, TECH_SCALE = 0.8
const ACCENT: Record<BuildingKey, string> = {
  erzbohrer: '#ffb36a', kristallsieb: '#7fe3ff', plasmazapfer: '#ff8ae0', lager: '#9fb4ff',
  nervenzentrum: '#ffd76a', genlabor: '#7dffb0', heilnest: '#8dffcf', werft: '#a6f0ff', sonar: '#ffe39a', hangar: '#d6b48a',
  replikator: '#b9a8ff', traktor: '#6affd8', warpkern: '#5ab8ff', subraum: '#c6ff7a', deflektor: '#8f9bff', holokammer: '#ffcf5a', tresor: '#ff9f7a',
}

/** Oberkante des Rückens. Kopf rechts, Schwanz links. */
const backY = (x: number, t: number) => {
  const u = x / W
  return H * 0.66 - Math.sin(Math.min(1, Math.max(0, (u - 0.02) / 0.93)) * Math.PI) * H * 0.2 + Math.sin(t / 1800 + u * 2) * 1.6
}
const lvlScale = (l: number) => Math.min(1.4, (W / 300) * (1.0 + Math.min(l, 15) * 0.045))

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}
function burst(x: number, y: number, color: string, n = 40, speed = 2.6) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = Math.random() * speed
    particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.8, life: 0, max: 40 + Math.random() * 40, color, size: 0.8 + Math.random() * 1.8, g: 0.03 })
  }
}

/** Ausbau gestartet: Lichtstrahl fliegt ein. */
function startBuild(b: BuildingKey) { drones.push({ b, t: performance.now() }) }
/** Ausbau fertig: Lichtexplosion. */
function celebrate(b: BuildingKey) {
  const x = SLOTS[b] * W, y = backY(x, performance.now()) - 18
  burst(x, y, ACCENT[b], 60, 3.2)
  burst(x, y, '#ffffff', 25, 2)
  rings.push({ x, y, t: performance.now(), color: ACCENT[b] })
  flash = 0.8
}
defineExpose({ startBuild, celebrate })

/** Glasverlauf in Gebäudefarbe. */
function glass(ctx: CanvasRenderingContext2D, color: string, top: number, bottom: number) {
  const g = ctx.createLinearGradient(0, top, 0, bottom)
  g.addColorStop(0, color + 'cc'); g.addColorStop(0.5, color + '55'); g.addColorStop(1, color + '22')
  return g
}

function drawModule(ctx: CanvasRenderingContext2D, b: BuildingKey, level: number, t: number, holo = false) {
  const c = ACCENT[b]
  ctx.lineWidth = 1
  ctx.strokeStyle = holo ? '#9fe8ff' : c
  switch (b) {
    case 'erzbohrer': {
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.15)' : glass(ctx, c, -34, 0)
      ctx.beginPath(); ctx.moveTo(-7, 0); ctx.lineTo(-3, -30); ctx.lineTo(3, -30); ctx.lineTo(7, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      // Bohrring dreht sich
      const a = t / 260
      ctx.beginPath(); ctx.ellipse(0, -20, 9, 2.6, 0, 0, Math.PI * 2); ctx.stroke()
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(Math.cos(a) * 9, -20 + Math.sin(a) * 2.6, 1.3, 0, Math.PI * 2); ctx.fill()
      // Spitze mit Licht
      ctx.shadowColor = c; ctx.shadowBlur = 10
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(0, -32, 2.2 + Math.sin(t / 300) * 0.5, 0, Math.PI * 2); ctx.fill()
      ctx.shadowBlur = 0
      break
    }
    case 'kristallsieb': {
      const n = Math.min(2 + Math.floor(level / 2), 6)
      for (let i = 0; i < n; i++) {
        const ox = (i - (n - 1) / 2) * 5.5, hh = 14 + ((i * 7) % 10) + Math.sin(t / 700 + i) * 1.2
        const glow = 0.5 + 0.5 * Math.sin(t / 600 + i * 1.7)
        ctx.fillStyle = holo ? 'rgba(127,227,255,0.15)' : glass(ctx, c, -hh, 0)
        ctx.shadowColor = c; ctx.shadowBlur = holo ? 0 : 6 + glow * 6
        ctx.beginPath(); ctx.moveTo(ox - 2.8, 0); ctx.lineTo(ox - 1, -hh * 0.75); ctx.lineTo(ox, -hh); ctx.lineTo(ox + 1, -hh * 0.75); ctx.lineTo(ox + 2.8, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
        ctx.shadowBlur = 0
        // Glanzlicht wandert
        if (!holo && glow > 0.9) { ctx.fillStyle = '#fff'; ctx.fillRect(ox - 0.5, -hh * 0.7, 1, 3) }
      }
      break
    }
    case 'plasmazapfer': {
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.12)' : 'rgba(255,138,224,0.12)'
      rr(ctx, -7, -26, 14, 26, 7); ctx.fill(); ctx.stroke()
      if (!holo) {
        const lv = 0.45 + 0.12 * Math.sin(t / 900)
        ctx.save(); rr(ctx, -6, -25, 12, 24, 6); ctx.clip()
        const g = ctx.createLinearGradient(0, -25, 0, 0); g.addColorStop(0, '#ffb8f0'); g.addColorStop(1, '#c2189a')
        ctx.fillStyle = g; ctx.fillRect(-6, -1 - 24 * lv, 12, 24 * lv)
        for (let i = 0; i < 3; i++) {
          const by = -((t / 22 + i * 8) % 20) - 2
          ctx.fillStyle = 'rgba(255,230,250,0.85)'; ctx.beginPath(); ctx.arc(-2.5 + i * 2.5, by, 0.9, 0, Math.PI * 2); ctx.fill()
        }
        ctx.restore()
        ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.moveTo(-4, -22); ctx.lineTo(-4, -8); ctx.stroke()
      }
      break
    }
    case 'lager': {
      const n = Math.min(Math.max(1, level), 4)
      for (let i = 0; i < n; i++) {
        const ox = (i - (n - 1) / 2) * 8, r = 5.5 + (i % 2) * 1.5
        ctx.fillStyle = holo ? 'rgba(127,227,255,0.12)' : glass(ctx, c, -r, 0)
        ctx.beginPath(); ctx.arc(ox, 0, r, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
        if (!holo) { ctx.fillStyle = 'rgba(255,215,106,0.85)'; ctx.fillRect(ox - 0.8, -r * 0.5, 1.6, 1.6) }
      }
      break
    }
    case 'nervenzentrum': {
      // Herzschlag: doppelter Puls
      const ph = (t % 1400) / 1400
      const beat = Math.exp(-Math.pow((ph - 0.1) / 0.05, 2)) + 0.7 * Math.exp(-Math.pow((ph - 0.28) / 0.05, 2))
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.12)' : 'rgba(40,24,70,0.9)'
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.quadraticCurveTo(-10, -12, 0, -13); ctx.quadraticCurveTo(10, -12, 11, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      const r = 8 + beat * 2.2
      const g = ctx.createRadialGradient(0, -21, 0, 0, -21, r * 2)
      g.addColorStop(0, holo ? 'rgba(160,230,255,0.6)' : '#fff8e0'); g.addColorStop(0.3, holo ? 'rgba(127,227,255,0.3)' : 'rgba(255,200,120,0.9)')
      g.addColorStop(0.6, holo ? 'rgba(127,227,255,0.1)' : 'rgba(200,120,255,0.45)'); g.addColorStop(1, 'transparent')
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, -21, r * 2, 0, Math.PI * 2); ctx.fill()
      if (!holo) {
        ctx.strokeStyle = `rgba(255,215,106,${0.25 + beat * 0.5})`
        ctx.beginPath(); ctx.ellipse(0, -21, 14 + beat * 3, 4, 0, 0, Math.PI * 2); ctx.stroke()
        // Nervenbahnen in den Körper
        ctx.strokeStyle = `rgba(220,170,255,${0.2 + beat * 0.5})`
        for (const dx of [-16, 16]) { ctx.beginPath(); ctx.moveTo(0, -3); ctx.quadraticCurveTo(dx * 0.6, 5, dx, 10); ctx.stroke() }
      }
      break
    }
    case 'genlabor': {
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.1)' : 'rgba(125,255,176,0.07)'
      rr(ctx, -6.5, -30, 13, 30, 6); ctx.fill(); ctx.stroke()
      if (!holo) {
        const spin = t / (props.live.research ? 170 : 600)
        for (let i = 0; i < 11; i++) {
          const y = -4 - i * 2.3, a = spin + i * 0.55
          const x1 = Math.sin(a) * 4, depth = Math.cos(a)
          ctx.strokeStyle = `rgba(200,255,230,${0.2 + 0.2 * Math.abs(depth)})`
          ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(-x1, y); ctx.stroke()
          ctx.fillStyle = depth > 0 ? '#7dffb0' : '#2f9b6e'; ctx.beginPath(); ctx.arc(x1, y, 1.1, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = depth > 0 ? '#2f9b6e' : '#ff8ae0'; ctx.beginPath(); ctx.arc(-x1, y, 1.1, 0, Math.PI * 2); ctx.fill()
        }
        if (props.live.research) { ctx.shadowColor = c; ctx.shadowBlur = 12; rr(ctx, -6.5, -30, 13, 30, 6); ctx.stroke(); ctx.shadowBlur = 0 }
      }
      break
    }
    case 'heilnest': {
      const p = 0.5 + 0.5 * Math.sin(t / 650)
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.12)' : glass(ctx, c, -22, 0)
      ctx.beginPath(); ctx.ellipse(0, -10, 9, 11, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      if (!holo) {
        ctx.shadowColor = c; ctx.shadowBlur = 6 + p * 8; ctx.fillStyle = `rgba(220,255,240,${0.7 + p * 0.3})`
        ctx.fillRect(-1.2, -15, 2.4, 10); ctx.fillRect(-5, -11.2, 10, 2.4); ctx.shadowBlur = 0
        const bots = Math.min(1 + Math.floor(level / 2), 5)
        for (let i = 0; i < bots; i++) {
          const a = t / 700 + (i * Math.PI * 2) / bots
          ctx.fillStyle = '#c8f6ff'; ctx.beginPath(); ctx.arc(Math.cos(a) * 14, -10 + Math.sin(a) * 5, 1.2, 0, Math.PI * 2); ctx.fill()
        }
      }
      break
    }
    case 'sonar': {
      // Echoorgan mit ausgesandten Schallringen
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.12)' : glass(ctx, c, -18, 0)
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.quadraticCurveTo(-7, -16, 0, -18); ctx.quadraticCurveTo(7, -16, 6, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      if (!holo) {
        for (let i = 0; i < 3; i++) {
          const k = ((t / 1400 + i / 3) % 1)
          ctx.strokeStyle = `rgba(255,227,154,${0.6 * (1 - k)})`
          ctx.beginPath(); ctx.arc(0, -14, 4 + k * 18, -Math.PI * 0.85, -Math.PI * 0.15); ctx.stroke()
        }
      }
      break
    }
    case 'hangar': {
      // Gewölbte Höhle mit leuchtender Öffnung, darin ruhende Schiffe
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.12)' : glass(ctx, c, -18, 0)
      ctx.beginPath(); ctx.moveTo(-14, 0); ctx.quadraticCurveTo(-14, -18, 0, -18); ctx.quadraticCurveTo(14, -18, 14, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      if (!holo) {
        const p = 0.5 + 0.5 * Math.sin(t / 900)
        ctx.fillStyle = `rgba(20,14,6,0.9)`; ctx.beginPath(); ctx.moveTo(-8, 0); ctx.quadraticCurveTo(-8, -10, 0, -10); ctx.quadraticCurveTo(8, -10, 8, 0); ctx.closePath(); ctx.fill()
        ctx.strokeStyle = `rgba(255,215,160,${0.4 + p * 0.4})`; ctx.stroke()
        const n = Math.min(4, Math.max(1, Math.ceil(level / 3)))
        for (let i = 0; i < n; i++) { ctx.fillStyle = '#9fe8ff'; ctx.fillRect(-6 + i * 3.6, -3 - (i % 2) * 2, 2.2, 1.2) }
      }
      break
    }
    case 'replikator': {
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.12)' : glass(ctx, c, -22, 0)
      rr(ctx, -8, -22, 16, 22, 3); ctx.fill(); ctx.stroke()
      if (!holo) {
        ctx.fillStyle = 'rgba(10,8,30,0.85)'; rr(ctx, -5, -18, 10, 12, 2); ctx.fill()
        // Funkeln der Rematerialisierung
        for (let i = 0; i < 7; i++) {
          const k = (t / 520 + i / 7) % 1
          ctx.fillStyle = `rgba(230,220,255,${1 - k})`; ctx.fillRect(-4 + ((i * 37) % 8), -7 - k * 10, 1, 1.6)
        }
        ctx.shadowColor = c; ctx.shadowBlur = 8; ctx.fillStyle = c; ctx.fillRect(-5, -6.5, 10, 1.2); ctx.shadowBlur = 0
      }
      break
    }
    case 'warpkern': {
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.12)' : 'rgba(40,90,160,0.28)'
      rr(ctx, -4.5, -38, 9, 38, 3); ctx.fill(); ctx.stroke()
      if (!holo) {
        // Pulsierende Kernsegmente laufen nach oben
        for (let i = 0; i < 7; i++) {
          const p = 0.5 + 0.5 * Math.sin(t / 170 - i * 0.9)
          ctx.fillStyle = `rgba(120,200,255,${0.3 + p * 0.7})`; ctx.shadowColor = c; ctx.shadowBlur = 4 + p * 8
          ctx.fillRect(-3.5, -6 - i * 5, 7, 2.6)
        }
        const p = 0.5 + 0.5 * Math.sin(t / 170)
        ctx.fillStyle = `rgba(210,240,255,${0.5 + p * 0.5})`; ctx.beginPath(); ctx.ellipse(0, -20, 7, 2.2, 0, 0, Math.PI * 2); ctx.fill()
        ctx.shadowBlur = 0
      }
      break
    }
    case 'traktor': {
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.12)' : glass(ctx, c, -14, 0)
      ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(-2, -12); ctx.lineTo(2, -12); ctx.lineTo(3, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      ctx.beginPath(); ctx.ellipse(0, -13, 6.5, 2.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
      if (!holo) {
        const g = ctx.createLinearGradient(0, -13, 0, -42); g.addColorStop(0, c + '88'); g.addColorStop(1, 'transparent')
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-5, -13); ctx.lineTo(-12, -42); ctx.lineTo(12, -42); ctx.lineTo(5, -13); ctx.closePath(); ctx.fill()
        // Beute wird hereingezogen
        for (let i = 0; i < 4; i++) {
          const k = (t / 900 + i / 4) % 1
          ctx.fillStyle = `rgba(220,255,245,${k})`; ctx.beginPath(); ctx.arc(Math.sin(i * 2.1) * 9 * (1 - k), -42 + k * 28, 1.2, 0, Math.PI * 2); ctx.fill()
        }
      }
      break
    }
    case 'subraum': {
      ctx.lineWidth = 1.2
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -34); ctx.stroke()
      for (const [y, w] of [[-12, 8], [-20, 6], [-27, 4]] as const) { ctx.beginPath(); ctx.moveTo(-w, y); ctx.lineTo(w, y); ctx.stroke() }
      if (!holo) {
        const blink = Math.sin(t / 260) > 0.3
        ctx.fillStyle = blink ? '#fff' : c; ctx.shadowColor = c; ctx.shadowBlur = blink ? 12 : 4
        ctx.beginPath(); ctx.arc(0, -35, 1.8, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0
        for (let i = 0; i < 2; i++) {
          const k = (t / 1600 + i / 2) % 1
          ctx.strokeStyle = `rgba(198,255,122,${0.6 * (1 - k)})`
          ctx.beginPath(); ctx.arc(0, -35, 3 + k * 14, -Math.PI * 0.2, Math.PI * 0.2); ctx.stroke()
          ctx.beginPath(); ctx.arc(0, -35, 3 + k * 14, Math.PI * 0.8, Math.PI * 1.2); ctx.stroke()
        }
      }
      break
    }
    case 'deflektor': {
      const p = 0.5 + 0.5 * Math.sin(t / 800)
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.1)' : `rgba(143,155,255,${0.12 + p * 0.12})`
      ctx.beginPath(); ctx.arc(0, 0, 13, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      if (!holo) {
        // Sechseck-Schimmer auf dem Schirm
        ctx.strokeStyle = `rgba(200,210,255,${0.25 + p * 0.4})`
        for (let i = 0; i < 5; i++) {
          const a = Math.PI + (i + 0.5) * (Math.PI / 5), hx = Math.cos(a) * 8, hy = Math.sin(a) * 8
          ctx.beginPath(); for (let k = 0; k < 6; k++) { const b2 = (k / 6) * Math.PI * 2; ctx.lineTo(hx + Math.cos(b2) * 2.2, hy + Math.sin(b2) * 2.2) } ctx.closePath(); ctx.stroke()
        }
        ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(0, -2, 2, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0
      }
      break
    }
    case 'tresor': {
      // Achteckiger Tresor mit Goldtür und drehendem Rad
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.1)' : 'rgba(20,24,44,0.92)'
      ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(-11, -13); ctx.lineTo(-7, -18); ctx.lineTo(7, -18); ctx.lineTo(11, -13); ctx.lineTo(11, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      if (!holo) {
        ctx.save()
        ctx.strokeStyle = '#ffc766'; ctx.lineWidth = 1.6
        ctx.beginPath(); ctx.arc(0, -8, 5.5, 0, Math.PI * 2); ctx.stroke()
        ctx.lineWidth = 1; ctx.strokeStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 6
        const a0 = Math.sin(t / 2200) * 2.2
        for (let i = 0; i < 3; i++) { const a = a0 + i * Math.PI / 3; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 3.6, -8 + Math.sin(a) * 3.6); ctx.lineTo(-Math.cos(a) * 3.6, -8 - Math.sin(a) * 3.6); ctx.stroke() }
        ctx.restore()
      }
      break
    }
    case 'holokammer': {
      ctx.fillStyle = holo ? 'rgba(127,227,255,0.1)' : 'rgba(12,10,4,0.9)'
      rr(ctx, -10, -20, 20, 20, 2); ctx.fill(); ctx.stroke()
      if (!holo) {
        // Leuchtendes Gitter wie in jeder Simulationskammer
        ctx.save(); rr(ctx, -10, -20, 20, 20, 2); ctx.clip()
        const p = 0.4 + 0.3 * Math.sin(t / 900)
        ctx.strokeStyle = `rgba(255,207,90,${p})`; ctx.lineWidth = 0.7
        for (let i = -8; i <= 8; i += 4) { ctx.beginPath(); ctx.moveTo(i, -20); ctx.lineTo(i, 0); ctx.stroke() }
        for (let j = -16; j <= 0; j += 4) { ctx.beginPath(); ctx.moveTo(-10, j); ctx.lineTo(10, j); ctx.stroke() }
        ctx.restore()
        ctx.fillStyle = c; ctx.shadowColor = c; ctx.shadowBlur = 6; ctx.fillRect(-2.5, -9, 5, 9); ctx.shadowBlur = 0
      }
      break
    }
    case 'werft': {      ctx.fillStyle = holo ? 'rgba(127,227,255,0.1)' : 'rgba(120,220,255,0.08)'
      ctx.beginPath(); ctx.arc(0, 0, 13, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke()
      ctx.beginPath(); ctx.arc(0, 0, 8.5, Math.PI, 0); ctx.stroke()
      if (!holo && props.live.unitQueue.length) {
        const p = 0.5 + 0.5 * Math.sin(t / 300)
        ctx.shadowColor = '#ffe6a0'; ctx.shadowBlur = 8 + p * 8
        ctx.fillStyle = '#fff1c4'; ctx.beginPath(); ctx.ellipse(0, -4.5, 3.2, 4.2, 0, 0, Math.PI * 2); ctx.fill()
        ctx.shadowBlur = 0
      }
      break
    }
  }
}

function drawBuilding(ctx: CanvasRenderingContext2D, b: BuildingKey, level: number, x: number, base: number, t: number, building: boolean, progress: number) {
  const c = ACCENT[b]
  const hot = hover === b || (picked.b === b && t - picked.t < 900)
  ctx.save(); ctx.translate(x, base)
  // Plattform
  const pg = ctx.createRadialGradient(0, 1, 0, 0, 1, 15)
  pg.addColorStop(0, (level || building ? c : '#9fb4ff') + (hot ? 'aa' : level ? '66' : '22')); pg.addColorStop(1, 'transparent')
  ctx.fillStyle = pg; ctx.beginPath(); ctx.ellipse(0, 1, 15, 4.5, 0, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = (level || building ? c : '#9fb4ff') + (hot ? 'ff' : '66'); ctx.lineWidth = 1
  ctx.beginPath(); ctx.ellipse(0, 1, 11, 3, 0, 0, Math.PI * 2); ctx.stroke()

  if (level === 0 && !building) {
    ctx.setLineDash([2, 3]); ctx.strokeStyle = hot ? '#ffffffaa' : 'rgba(170,190,255,0.35)'
    ctx.beginPath(); ctx.ellipse(0, -6, 6, 6, 0, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([])
    ctx.fillStyle = hot ? '#fff' : 'rgba(170,190,255,0.5)'; ctx.fillRect(-0.6, -9, 1.2, 6); ctx.fillRect(-3, -6.6, 6, 1.2)
    ctx.restore(); return
  }
  const s = lvlScale(Math.max(level, 1))
  ctx.save(); ctx.scale(s, s)
  if (level > 0) drawModule(ctx, b, level, t)
  ctx.restore()

  if (building) {
    // Hologramm der nächsten Stufe, das von unten aufgebaut wird
    const s2 = lvlScale(level + 1), top = -40 * s2
    ctx.save(); ctx.beginPath(); ctx.rect(-25, top + (1 - progress) * -top - 2, 50, -top + 6); ctx.clip()
    ctx.globalAlpha = 0.55 + 0.15 * Math.sin(t / 200)
    ctx.save(); ctx.scale(s2, s2); drawModule(ctx, b, level + 1, t, true); ctx.restore()
    ctx.restore()
    // Scanlinie
    const sy = top * progress
    ctx.strokeStyle = 'rgba(160,240,255,0.9)'; ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 8
    ctx.beginPath(); ctx.moveTo(-13, sy); ctx.lineTo(13, sy); ctx.stroke(); ctx.shadowBlur = 0
    // Fortschrittsring
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.12)'
    ctx.beginPath(); ctx.ellipse(0, 1, 15, 4.6, 0, 0, Math.PI * 2); ctx.stroke()
    ctx.strokeStyle = '#7fe3ff'; ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 6
    ctx.beginPath(); ctx.ellipse(0, 1, 15, 4.6, 0, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress); ctx.stroke(); ctx.shadowBlur = 0
    if (Math.random() < 0.35) particles.push({ x: x + (Math.random() - 0.5) * 22, y: base + sy, vx: (Math.random() - 0.5) * 0.6, vy: -0.4 - Math.random() * 0.6, life: 0, max: 26, color: '#bdf4ff', size: 1, g: 0 })
  }

  // Stufen-Plakette
  if (level > 0 || building) {
    const label = building ? `${level}→${level + 1}` : String(level)
    ctx.font = '600 8.5px Inter, system-ui, sans-serif'
    const w = ctx.measureText(label).width + 8, y = -46 * lvlScale(level + (building ? 1 : 0)) - 4
    ctx.fillStyle = 'rgba(6,9,24,0.78)'; rr(ctx, -w / 2, y - 6, w, 12, 6); ctx.fill()
    ctx.strokeStyle = (building ? '#7fe3ff' : c) + (hot ? 'ff' : '88'); ctx.lineWidth = 1; rr(ctx, -w / 2, y - 6, w, 12, 6); ctx.stroke()
    ctx.fillStyle = building ? '#bdf4ff' : c; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, 0, y + 0.5)
  }
  ctx.restore()
}

// Hintergrund: Sterne in zwei Ebenen, Nebel
const stars = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random() * 0.75, s: Math.random() * 1.1 + 0.3, p: Math.random() * 6, z: Math.random() < 0.3 ? 2 : 1 }))

function drawBody(ctx: CanvasRenderingContext2D, t: number) {
  const hue = props.hue
  const top = (x: number) => backY(x, t)
  // Körperform: Schwanzflosse links, Kopf rechts
  ctx.beginPath()
  ctx.moveTo(-4, top(0) + 18)
  ctx.quadraticCurveTo(W * 0.0, top(0) - 4, W * 0.03, top(W * 0.03))
  for (let x = W * 0.03; x <= W * 0.95; x += 5) ctx.lineTo(x, top(x))
  ctx.quadraticCurveTo(W * 1.0, top(W * 0.95) + 6, W + 6, H * 0.78)
  ctx.lineTo(W + 6, H + 4); ctx.lineTo(-4, H + 4); ctx.closePath()
  const g = ctx.createLinearGradient(0, H * 0.4, 0, H)
  g.addColorStop(0, `hsl(${hue},38%,26%)`); g.addColorStop(0.35, `hsl(${hue},42%,15%)`); g.addColorStop(1, `hsl(${hue},50%,6%)`)
  ctx.fillStyle = g; ctx.fill()

  // Seitliches Glanzlicht
  ctx.save(); ctx.clip()
  const sh = ctx.createRadialGradient(W * 0.55, H * 0.55, 0, W * 0.55, H * 0.55, W * 0.6)
  sh.addColorStop(0, `hsla(${hue},70%,70%,0.16)`); sh.addColorStop(1, 'transparent')
  ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H)
  // Hautmuster: Linien parallel zum Rücken
  ctx.strokeStyle = `hsla(${hue},60%,70%,0.08)`; ctx.lineWidth = 1
  for (let r = 1; r <= 4; r++) {
    ctx.beginPath()
    for (let x = 0; x <= W; x += 8) { const y = top(x) + r * 9 + Math.sin(x / 30 + r) * 1.5; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }
    ctx.stroke()
  }
  // Leuchtende Ader mit Lichtimpulsen
  ctx.setLineDash([3, 14]); ctx.lineDashOffset = -t / 30
  ctx.strokeStyle = `hsla(${(hue + 40) % 360},100%,75%,0.55)`; ctx.lineWidth = 1.4
  ctx.shadowColor = `hsl(${(hue + 40) % 360},100%,70%)`; ctx.shadowBlur = 6
  ctx.beginPath()
  for (let x = 0; x <= W; x += 6) { const y = top(x) + 20 + Math.sin(x / 26 + t / 2000) * 3; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y) }
  ctx.stroke(); ctx.setLineDash([]); ctx.shadowBlur = 0
  // Leuchtpunkte
  for (let i = 0; i < 22; i++) {
    const x = (i + 0.5) * (W / 22), pulse = Math.max(0, Math.sin(t / 700 - i * 0.45))
    ctx.fillStyle = `hsla(${(hue + 40) % 360},100%,80%,${0.15 + pulse * 0.55})`
    ctx.beginPath(); ctx.arc(x, top(x) + 30 + (i % 3) * 6, 1 + pulse * 0.8, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()

  // Lichtkante auf dem Rücken
  const rim = ctx.createLinearGradient(0, 0, W, 0)
  rim.addColorStop(0, `hsla(${hue},80%,70%,0.2)`); rim.addColorStop(0.5, `hsla(${(hue + 30) % 360},90%,78%,0.95)`); rim.addColorStop(1, `hsla(${hue},80%,70%,0.3)`)
  ctx.strokeStyle = rim; ctx.lineWidth = 1.6; ctx.shadowColor = `hsl(${hue},90%,70%)`; ctx.shadowBlur = 10
  ctx.beginPath(); for (let x = W * 0.03; x <= W * 0.95; x += 5) x > W * 0.03 ? ctx.lineTo(x, top(x)) : ctx.moveTo(x, top(x)); ctx.stroke()
  ctx.shadowBlur = 0
  // Auge am Kopf
  const ex = W * 0.955, ey = H * 0.8, blink = Math.sin(t / 3000) > 0.985 ? 0.2 : 1
  const eg = ctx.createRadialGradient(ex, ey, 0, ex, ey, 7)
  eg.addColorStop(0, '#ffffff'); eg.addColorStop(0.35, `hsl(${(hue + 40) % 360},100%,75%)`); eg.addColorStop(1, 'transparent')
  ctx.fillStyle = eg; ctx.beginPath(); ctx.ellipse(ex, ey, 7, 7 * blink, 0, 0, Math.PI * 2); ctx.fill()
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
  const s = props.live

  // Tiefraum mit Nebel
  ctx.fillStyle = '#04050c'; ctx.fillRect(0, 0, W, H)
  ctx.globalCompositeOperation = 'screen'
  for (const [nx, ny, r, col] of [[0.8, 0.15, 0.7, `hsla(${props.hue},70%,45%,0.28)`], [0.15, 0.3, 0.6, 'hsla(265,70%,45%,0.22)'], [0.5, 0.0, 0.5, 'hsla(195,80%,50%,0.12)']] as const) {
    const g = ctx.createRadialGradient(nx * W, ny * H, 0, nx * W, ny * H, r * W)
    g.addColorStop(0, col); g.addColorStop(1, 'transparent'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  }
  ctx.globalCompositeOperation = 'source-over'
  for (const st of stars) {
    const x = ((st.x * W - t / (st.z === 2 ? 260 : 600)) % W + W) % W, y = st.y * H
    const a = 0.35 + 0.45 * Math.sin(t / 900 + st.p)
    ctx.fillStyle = `rgba(220,232,255,${a})`; ctx.beginPath(); ctx.arc(x, y, st.s * (st.z === 2 ? 1.2 : 0.8), 0, Math.PI * 2); ctx.fill()
  }
  // Ferner Ringplanet
  const px = W * 0.86, py = H * 0.2, pr = Math.max(9, W * 0.045)
  const pg = ctx.createRadialGradient(px - pr * 0.4, py - pr * 0.4, 0, px, py, pr)
  pg.addColorStop(0, '#ffe2c0'); pg.addColorStop(0.6, '#b06a8a'); pg.addColorStop(1, '#2a1838')
  ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = 'rgba(255,220,200,0.35)'; ctx.lineWidth = 1
  ctx.beginPath(); ctx.ellipse(px, py, pr * 1.9, pr * 0.45, -0.35, 0, Math.PI * 2); ctx.stroke()

  // Leerensturm
  if (props.storm) {
    ctx.fillStyle = `rgba(110,50,220,${0.2 + 0.07 * Math.sin(t / 150)})`; ctx.fillRect(0, 0, W, H)
    ctx.strokeStyle = 'rgba(210,180,255,0.22)'; ctx.lineWidth = 1
    for (let i = 0; i < 10; i++) {
      const y = ((i * 23 + t / 6) % (H * 0.7))
      ctx.beginPath(); ctx.moveTo(W, y); ctx.lineTo(W * 0.55 - (i % 3) * 30, y + 14); ctx.stroke()
    }
    if (Math.random() < 0.04) {
      let x = Math.random() * W, y = 0
      ctx.strokeStyle = '#efe6ff'; ctx.lineWidth = 1.5; ctx.shadowColor = '#b48cff'; ctx.shadowBlur = 14
      ctx.beginPath(); ctx.moveTo(x, y)
      while (y < H * 0.5) { x += (Math.random() - 0.5) * 22; y += 10 + Math.random() * 12; ctx.lineTo(x, y) }
      ctx.stroke(); ctx.shadowBlur = 0
      flash = Math.max(flash, 0.45); burst(x, y, '#d8c4ff', 16, 2)
    }
  }

  drawBody(ctx, t)

  // Schildmembran als Wabenkuppel
  if (s.defense.membran > 0) {
    const cx = W * 0.5, cy = backY(W * 0.5, t) + 10, rx = W * 0.47, ry = H * 0.52
    const a = 0.1 + 0.05 * Math.sin(t / 800)
    ctx.save(); ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0); ctx.closePath()
    const mg = ctx.createRadialGradient(cx, cy, ry * 0.5, cx, cy, ry)
    mg.addColorStop(0, 'transparent'); mg.addColorStop(1, `rgba(125,255,176,${a + 0.08})`)
    ctx.fillStyle = mg; ctx.fill(); ctx.clip()
    ctx.strokeStyle = `rgba(125,255,176,${a})`; ctx.lineWidth = 0.6
    const hs = 10
    for (let yy = cy - ry; yy < cy; yy += hs * 0.87) for (let xx = cx - rx + ((Math.round((yy - cy) / (hs * 0.87)) & 1) ? hs / 2 : 0); xx < cx + rx; xx += hs) {
      ctx.beginPath(); for (let k = 0; k < 6; k++) { const an = Math.PI / 3 * k + Math.PI / 6; ctx.lineTo(xx + Math.cos(an) * hs * 0.55, yy + Math.sin(an) * hs * 0.55) } ctx.closePath(); ctx.stroke()
    }
    ctx.restore()
    ctx.strokeStyle = `rgba(125,255,176,${a + 0.3})`; ctx.lineWidth = 1.2
    ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, Math.PI, 0); ctx.stroke()
  }

  // Verteidigungstürme an beiden Enden des Rückens (je Art ein paar, größere Türme weiter innen)
  const turretPlan: DefenseKey[] = []
  const take = (k: DefenseKey, max: number) => { for (let i = 0; i < Math.min(s.defense[k] ?? 0, max); i++) turretPlan.push(k) }
  take('sporenkanone', 2); take('plasmawerfer', 3); take('nessel', 3); take('stachel', 6)
  const tk = Math.max(0.8, Math.min(1.3, W / 620))
  turretPlan.forEach((k, i) => {
    const side = i % 2, n = i >> 1
    const x = (side ? 0.955 - n * 0.022 : 0.045 + n * 0.022) * W
    ctx.save(); ctx.translate(x, backY(x, t) + 3)
    drawTurret(ctx, k, tk * (k === 'sporenkanone' ? 1.15 : 1), t, i * 1.7)
    ctx.restore()
  })

  // Gebäude
  const order = visibleSlots().sort((a, b) => Number(isTech(b)) - Number(isTech(a)))
  for (const b of order) {
    const x = SLOTS[b] * W, base = backY(x, t) + 1 - (isTech(b) ? TECH_LIFT : 0)
    const q = s.queue?.building === b ? s.queue : s.queue2?.building === b ? s.queue2 : null
    const inQueue = !!q
    let progress = 0
    if (q) {
      const total = q.startAt ? q.finishAt - q.startAt : buildTime(q.building, q.level, s.buildings.nervenzentrum, s.genes)
      progress = Math.max(0.03, Math.min(1, 1 - (q.finishAt - props.now) / total))
    }
    if (isTech(b)) {
      ctx.save(); ctx.translate(x, base); ctx.scale(TECH_SCALE, TECH_SCALE)
      drawBuilding(ctx, b, s.buildings[b] ?? 0, 0, 0, t, inQueue, progress)
      ctx.restore()
    } else drawBuilding(ctx, b, s.buildings[b] ?? 0, x, base, t, inQueue, progress)
  }

  // Name des Gebäudes unter dem Finger/Mauszeiger
  const label = hover ?? (picked.b && t - picked.t < 1200 ? picked.b : null)
  if (label) {
    const text = `${tl(BUILDINGS[label].name)} · ${tl(`Stufe ${s.buildings[label] ?? 0}`)}`
    ctx.font = '600 11px Inter, system-ui, sans-serif'
    const w = ctx.measureText(text).width + 16, x = Math.max(4, Math.min(W - w - 4, SLOTS[label] * W - w / 2)), y = 8
    ctx.fillStyle = 'rgba(8,12,30,0.85)'; rr(ctx, x, y, w, 20, 10); ctx.fill()
    ctx.strokeStyle = ACCENT[label] + 'aa'; ctx.lineWidth = 1; rr(ctx, x, y, w, 20, 10); ctx.stroke()
    ctx.fillStyle = '#eef2ff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + 8, y + 10.5)
  }

  // Baustrahl beim Start
  drones = drones.filter((d) => t - d.t < 1400)
  for (const d of drones) {
    const k = (t - d.t) / 1400, tx = SLOTS[d.b] * W, ty = backY(tx, t) - 14
    const q = Math.min(1, k * 1.8), x = W + 10 - (W + 10 - tx) * q, y = 6 + (ty - 6) * q
    ctx.strokeStyle = `rgba(160,240,255,${0.9 * (1 - k)})`; ctx.lineWidth = 2; ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 10
    ctx.beginPath(); ctx.moveTo(x + 18 * (1 - q), y - 6 * (1 - q)); ctx.lineTo(x, y); ctx.stroke(); ctx.shadowBlur = 0
    if (q >= 1 && Math.random() < 0.6) burst(tx, ty, '#bdf4ff', 2, 1.3)
  }

  // Schiffe ziehen mit Leuchtspur über den Koloss
  // Bis zu 12 Schiffe (anteilig nach Art) kreisen über dem Rücken
  const fleet: ShipKey[] = []
  const total = SHIP_KEYS.reduce((a, k) => a + (s.ships[k] ?? 0), 0)
  if (total > 0) for (const k of SHIP_KEYS) { const n = Math.round(((s.ships[k] ?? 0) / total) * Math.min(12, total)); for (let i = 0; i < n && fleet.length < 12; i++) fleet.push(k) }
  if (total > 0 && !fleet.length) fleet.push(SHIP_KEYS.find((k) => (s.ships[k] ?? 0) > 0)!)
  const big: Partial<Record<ShipKey, number>> = { lanze: 1.35, rochen: 1.3, tragwal: 1.6, leviathan: 1.9, frachter: 1.2, spaeher: 0.8 }
  fleet.forEach((k, i) => {
    const sp = 2600 + i * 190, a = t / sp + i * 1.3
    const x = W * 0.5 + Math.cos(a) * W * (0.3 + (i % 3) * 0.06), y = H * 0.24 + Math.sin(a * 1.3) * H * 0.09
    const dir = -Math.sin(a) >= 0 ? 1 : -1
    const sz = Math.max(4, W / 150) * (big[k] ?? 1)
    ctx.save(); ctx.translate(x, y); if (dir < 0) ctx.scale(-1, 1)
    ctx.rotate(Math.cos(a * 1.3) * 0.18)
    drawTrail(ctx, sz * 3.2, Math.max(1, sz * 0.25), shipTint(k))
    drawShip(ctx, k, sz, t)
    ctx.restore()
  })

  // Partikel und Lichtringe
  particles = particles.filter((p) => p.life < p.max)
  for (const p of particles) {
    p.life++; p.x += p.vx; p.y += p.vy; p.vy += p.g
    ctx.globalAlpha = 1 - p.life / p.max; ctx.fillStyle = p.color
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2); ctx.fill()
  }
  ctx.globalAlpha = 1
  rings = rings.filter((r) => t - r.t < 1000)
  for (const r of rings) {
    const k = (t - r.t) / 1000
    ctx.strokeStyle = r.color; ctx.globalAlpha = 1 - k; ctx.lineWidth = 2.5 * (1 - k)
    ctx.beginPath(); ctx.ellipse(r.x, r.y, 6 + k * 70, (6 + k * 70) * 0.4, 0, 0, Math.PI * 2); ctx.stroke()
  }
  ctx.globalAlpha = 1
  if (flash > 0) { ctx.fillStyle = `rgba(230,240,255,${flash * 0.25})`; ctx.fillRect(0, 0, W, H); flash -= 0.04 }

  // Vignette
  const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.4, W / 2, H / 2, Math.max(W, H) * 0.75)
  vg.addColorStop(0, 'transparent'); vg.addColorStop(1, 'rgba(0,0,0,0.45)')
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H)

  raf = requestAnimationFrame(frame)
}

/** Nächstgelegenes Gebäude zur Zeigerposition (nur auf dem Rücken). */
function slotAt(e: PointerEvent): BuildingKey | null {
  const el = canvas.value
  if (!el) return null
  const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
  let best: BuildingKey | null = null, bd = 1e9
  for (const b of visibleSlots()) {
    const by0 = backY(SLOTS[b] * W, performance.now()) - (isTech(b) ? TECH_LIFT : 0)
    // Höhe mitwerten, damit vordere und hintere Reihe unterscheidbar sind
    const d = Math.abs(SLOTS[b] * W - x) + Math.abs(y - (by0 - 16)) * 0.25
    if (d < bd) { bd = d; best = b }
  }
  const by = best ? backY(SLOTS[best] * W, performance.now()) : 0
  return bd < W * 0.07 && y > by - 60 && y < by + 14 ? best : null
}
function onMove(e: PointerEvent) {
  lpX = e.clientX; lpY = e.clientY
  if (e.pointerType !== 'mouse') return
  hover = slotAt(e)
  if (canvas.value) canvas.value.style.cursor = hover ? 'pointer' : 'default'
}
// v0.105 p2: langes Druecken (>= 450 ms) auf ein Gebaeude = Schnellinfo statt Fenster
let lpTimer = 0, lpFired = false, lpX = 0, lpY = 0
function onDown(e: PointerEvent) {
  lpFired = false; lpX = e.clientX; lpY = e.clientY
  clearTimeout(lpTimer)
  const sx = e.clientX, sy = e.clientY
  lpTimer = window.setTimeout(() => {
    if (Math.abs(lpX - sx) > 8 || Math.abs(lpY - sy) > 8) return
    const b = slotAt({ clientX: sx, clientY: sy } as PointerEvent)
    if (b) { lpFired = true; emit('quick', b, sx, sy) }
  }, 450)
}
function onUpCancel() { clearTimeout(lpTimer) }
function onTap(e: PointerEvent) {
  clearTimeout(lpTimer)
  if (lpFired) { lpFired = false; return }
  const b = slotAt(e)
  if (!b) return
  picked.b = b; picked.t = performance.now()
  emit('pick', b)
}

onMounted(() => { raf = requestAnimationFrame(frame) })
onBeforeUnmount(() => cancelAnimationFrame(raf))
</script>

<template>
  <canvas ref="canvas" class="cview" @pointerdown="onDown" @pointermove="onMove" @pointerleave="hover = null; onUpCancel()" @pointercancel="onUpCancel" @pointerup="onTap" />
</template>

<style scoped>
.cview {
  width: 100%; height: 190px; display: block; border-radius: 16px; margin-bottom: 10px; touch-action: manipulation;
  border: 1px solid rgba(150,180,255,0.22);
  box-shadow: 0 14px 40px rgba(0,0,0,0.45), inset 0 0 0 1px rgba(255,255,255,0.03);
}
@media (max-width: 760px) { .cview { height: 150px; } }
@media (max-height: 520px) { .cview { height: 120px; } }
</style>
