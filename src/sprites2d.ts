// 2D-Grafiken für Schiffe und Türme (Canvas): Glas-Rumpf mit Verlauf, Lichtkante, Triebwerksglühen.
// Alle Formen zeigen nach +x und sind um (0,0) zentriert; s = halbe Länge in Pixeln.
import type { ShipKey, DefenseKey } from './shared/units'

type Ctx = CanvasRenderingContext2D

const SHIP_TINT: Record<ShipKey, string> = {
  jaeger: '#9fe8ff', wespe: '#ff9be6', lanze: '#ffd76a', frachter: '#ffc58a', spaeher: '#c9f4ff', rochen: '#b7a2ff', tragwal: '#ffb36a', leviathan: '#ff8a6a',
}
export const shipTint = (k: ShipKey) => SHIP_TINT[k]

function hull(ctx: Ctx, s: number, color: string, path: () => void) {
  const g = ctx.createLinearGradient(-s, -s * 0.6, s, s * 0.6)
  g.addColorStop(0, 'rgba(18,24,54,0.95)'); g.addColorStop(0.55, color + 'cc'); g.addColorStop(1, '#ffffff')
  ctx.beginPath(); path(); ctx.closePath()
  ctx.fillStyle = g; ctx.shadowColor = color; ctx.shadowBlur = s * 0.9; ctx.fill(); ctx.shadowBlur = 0
  ctx.lineWidth = Math.max(0.6, s * 0.08); ctx.strokeStyle = color; ctx.stroke()
}
function engine(ctx: Ctx, x: number, y: number, r: number, t: number, color = '#7fe3ff') {
  const f = 0.75 + 0.25 * Math.sin(t / 60 + x * 3)
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 2.4 * f)
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.3, color); g.addColorStop(1, 'transparent')
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.4 * f, 0, Math.PI * 2); ctx.fill()
}

/** Schiff zeichnen (Ursprung = Schiffsmitte, Ausrichtung +x). */
export function drawShip(ctx: Ctx, k: ShipKey, s: number, t: number, color = SHIP_TINT[k]) {
  ctx.save()
  switch (k) {
    case 'jaeger':
      engine(ctx, -s * 0.55, 0, s * 0.22, t)
      hull(ctx, s, color, () => { ctx.moveTo(s, 0); ctx.lineTo(-s * 0.55, -s * 0.62); ctx.lineTo(-s * 0.3, 0); ctx.lineTo(-s * 0.55, s * 0.62) })
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s * 0.25, 0, s * 0.11, 0, Math.PI * 2); ctx.fill()
      break
    case 'wespe':
      engine(ctx, -s * 0.6, 0, s * 0.2, t, '#ff9be6')
      hull(ctx, s, color, () => { ctx.moveTo(s, -s * 0.18); ctx.lineTo(s * 0.2, -s * 0.2); ctx.lineTo(-s * 0.2, -s * 0.7); ctx.lineTo(-s * 0.6, -s * 0.2); ctx.lineTo(-s * 0.6, s * 0.2); ctx.lineTo(-s * 0.2, s * 0.7); ctx.lineTo(s * 0.2, s * 0.2); ctx.lineTo(s, s * 0.18) })
      break
    case 'lanze':
      engine(ctx, -s, -s * 0.18, s * 0.16, t); engine(ctx, -s, s * 0.18, s * 0.16, t)
      hull(ctx, s, color, () => { ctx.moveTo(s, 0); ctx.lineTo(s * 0.5, -s * 0.22); ctx.lineTo(-s * 0.3, -s * 0.28); ctx.lineTo(-s * 0.55, -s * 0.5); ctx.lineTo(-s, -s * 0.36); ctx.lineTo(-s, s * 0.36); ctx.lineTo(-s * 0.55, s * 0.5); ctx.lineTo(-s * 0.3, s * 0.28); ctx.lineTo(s * 0.5, s * 0.22) })
      ctx.strokeStyle = '#fff4c8'; ctx.lineWidth = Math.max(0.6, s * 0.07); ctx.beginPath(); ctx.moveTo(-s * 0.6, 0); ctx.lineTo(s * 0.85, 0); ctx.stroke()
      break
    case 'frachter':
      engine(ctx, -s * 0.85, 0, s * 0.2, t, '#ffd76a')
      hull(ctx, s, color, () => { ctx.ellipse(0, 0, s * 0.9, s * 0.45, 0, 0, Math.PI * 2) })
      ctx.strokeStyle = 'rgba(30,18,8,0.55)'; ctx.lineWidth = Math.max(0.5, s * 0.06)
      for (const x of [-0.35, 0, 0.35]) { ctx.beginPath(); ctx.ellipse(x * s, 0, s * 0.08, s * 0.4, 0, 0, Math.PI * 2); ctx.stroke() }
      break
    case 'spaeher': {
      hull(ctx, s * 0.8, color, () => { ctx.moveTo(s * 0.8, 0); ctx.lineTo(0, -s * 0.4); ctx.lineTo(-s * 0.6, 0); ctx.lineTo(0, s * 0.4) })
      const on = Math.sin(t / 180) > 0.3
      ctx.fillStyle = on ? '#ffffff' : 'rgba(127,227,255,0.5)'; ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = on ? s : 0
      ctx.beginPath(); ctx.arc(0, 0, s * 0.14, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0
      break
    }
    case 'rochen':
      engine(ctx, -s * 0.5, 0, s * 0.2, t, '#b7a2ff')
      hull(ctx, s, color, () => { ctx.moveTo(s * 0.7, 0); ctx.quadraticCurveTo(s * 0.2, -s * 0.95, -s * 0.5, -s * 0.85); ctx.lineTo(-s * 0.25, -s * 0.1); ctx.lineTo(-s, 0); ctx.lineTo(-s * 0.25, s * 0.1); ctx.lineTo(-s * 0.5, s * 0.85); ctx.quadraticCurveTo(s * 0.2, s * 0.95, s * 0.7, 0) })
      break
    case 'tragwal':
      engine(ctx, -s * 0.95, 0, s * 0.24, t, '#ffd76a')
      hull(ctx, s, color, () => { ctx.moveTo(s, 0); ctx.bezierCurveTo(s * 0.8, -s * 0.6, -s * 0.6, -s * 0.6, -s * 0.95, -s * 0.2); ctx.lineTo(-s * 0.95, s * 0.2); ctx.bezierCurveTo(-s * 0.6, s * 0.6, s * 0.8, s * 0.6, s, 0) })
      ctx.fillStyle = 'rgba(255,240,200,0.8)'; for (const x of [-0.4, -0.1, 0.2, 0.5]) { ctx.beginPath(); ctx.arc(x * s, -s * 0.12, s * 0.06, 0, Math.PI * 2); ctx.fill() }
      break
    case 'leviathan':
      engine(ctx, -s, -s * 0.25, s * 0.2, t, '#ff8a6a'); engine(ctx, -s, s * 0.25, s * 0.2, t, '#ff8a6a')
      hull(ctx, s, color, () => { ctx.moveTo(s, 0); ctx.lineTo(s * 0.7, -s * 0.3); ctx.lineTo(s * 0.85, -s * 0.55); ctx.lineTo(s * 0.4, -s * 0.42); ctx.lineTo(-s * 0.6, -s * 0.5); ctx.lineTo(-s, -s * 0.3); ctx.lineTo(-s, s * 0.3); ctx.lineTo(-s * 0.6, s * 0.5); ctx.lineTo(s * 0.4, s * 0.42); ctx.lineTo(s * 0.85, s * 0.55); ctx.lineTo(s * 0.7, s * 0.3) })
      ctx.fillStyle = '#ffe0b0'; ctx.shadowColor = '#ff8a3a'; ctx.shadowBlur = s * 0.6; ctx.beginPath(); ctx.arc(s * 0.1, 0, s * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0
      break
  }
  ctx.restore()
}

/** Leuchtspur hinter einem Schiff (in Flugrichtung -x). */
export function drawTrail(ctx: Ctx, len: number, width: number, color: string) {
  const g = ctx.createLinearGradient(0, 0, -len, 0)
  g.addColorStop(0, color); g.addColorStop(1, 'transparent')
  ctx.strokeStyle = g; ctx.lineWidth = width; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-len, 0); ctx.stroke(); ctx.lineCap = 'butt'
}

/** Verteidigungsturm auf dem Rücken (Ursprung = Fußpunkt, Höhe ≈ 18·k Pixel). */
export function drawTurret(ctx: Ctx, kind: DefenseKey, k: number, t: number, phase = 0) {
  ctx.save(); ctx.scale(k, k)
  // Sockel: Leuchtplattform
  const pad = ctx.createRadialGradient(0, 0, 0, 0, 0, 8)
  const acc = kind === 'stachel' ? '#9fe8ff' : kind === 'plasmawerfer' ? '#ff8ae0' : kind === 'nessel' ? '#7dffb0' : kind === 'sporenkanone' ? '#ffb36a' : '#7dffb0'
  pad.addColorStop(0, acc + 'aa'); pad.addColorStop(1, 'transparent')
  ctx.fillStyle = pad; ctx.beginPath(); ctx.ellipse(0, 0, 8, 2.6, 0, 0, Math.PI * 2); ctx.fill()
  ctx.fillStyle = 'rgba(20,26,60,0.95)'; ctx.strokeStyle = acc; ctx.lineWidth = 0.6
  ctx.beginPath(); ctx.ellipse(0, -0.5, 4.2, 1.5, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
  switch (kind) {
    case 'stachel': {
      // Kristallspitze mit pulsierender Spitze
      const g = ctx.createLinearGradient(-2, 0, 2, -16)
      g.addColorStop(0, '#2a3a7a'); g.addColorStop(0.6, '#9fe8ff'); g.addColorStop(1, '#ffffff')
      ctx.fillStyle = g; ctx.shadowColor = '#7fe3ff'; ctx.shadowBlur = 6
      ctx.beginPath(); ctx.moveTo(0, -17); ctx.lineTo(2.4, -4); ctx.lineTo(1.2, -1); ctx.lineTo(-1.2, -1); ctx.lineTo(-2.4, -4); ctx.closePath(); ctx.fill()
      ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 0.5; ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, -2); ctx.stroke()
      const p = 0.5 + 0.5 * Math.sin(t / 500 + phase)
      ctx.fillStyle = `rgba(220,250,255,${0.5 + p * 0.5})`; ctx.shadowColor = '#bff6ff'; ctx.shadowBlur = 4 + p * 6
      ctx.beginPath(); ctx.arc(0, -17, 1.1 + p * 0.6, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0
      break
    }
    case 'plasmawerfer': {
      // Kuppel mit schwenkbarem Rohr und Plasmakern
      const aim = -0.9 + Math.sin(t / 1800 + phase) * 0.5
      const dome = ctx.createLinearGradient(0, -9, 0, 0)
      dome.addColorStop(0, '#ffd0f4'); dome.addColorStop(1, '#5a2a6a')
      ctx.fillStyle = dome; ctx.beginPath(); ctx.ellipse(0, -1, 5, 6.5, 0, Math.PI, 0); ctx.fill()
      ctx.save(); ctx.translate(0, -5); ctx.rotate(aim)
      ctx.fillStyle = '#3a2048'; ctx.strokeStyle = '#ff8ae0'; ctx.lineWidth = 0.6
      ctx.beginPath(); ctx.rect(0, -1.3, 10, 2.6); ctx.fill(); ctx.stroke()
      ctx.fillStyle = '#ff8ae0'; ctx.shadowColor = '#ff8ae0'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.arc(10, 0, 1.2 + 0.4 * Math.sin(t / 120), 0, Math.PI * 2); ctx.fill()
      ctx.restore(); ctx.shadowBlur = 0
      ctx.fillStyle = '#fff'; ctx.shadowColor = '#ff8ae0'; ctx.shadowBlur = 6; ctx.beginPath(); ctx.arc(0, -4, 1.4, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0
      break
    }
    case 'nessel': {
      // Wiegende Nesselfäden mit Leuchtknospen
      for (let i = -1; i <= 1; i++) {
        const sw = Math.sin(t / 700 + i + phase) * 2.2
        ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 1.1; ctx.shadowColor = '#7dffb0'; ctx.shadowBlur = 4
        ctx.beginPath(); ctx.moveTo(i * 1.8, -1); ctx.quadraticCurveTo(i * 2.5 + sw * 0.5, -8, i * 2 + sw, -14 + Math.abs(i) * 2); ctx.stroke()
        ctx.fillStyle = '#e6fff0'; ctx.beginPath(); ctx.arc(i * 2 + sw, -14 + Math.abs(i) * 2, 1.3, 0, Math.PI * 2); ctx.fill()
      }
      ctx.shadowBlur = 0
      break
    }
    case 'sporenkanone': {
      // Gedrungener Mörser mit glühendem Kern und Sporenwölkchen
      const g = ctx.createLinearGradient(0, -14, 0, 0)
      g.addColorStop(0, '#ffe0a0'); g.addColorStop(0.5, '#c8642a'); g.addColorStop(1, '#3a1a10')
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(-5, -1); ctx.lineTo(-3.4, -12); ctx.lineTo(3.4, -12); ctx.lineTo(5, -1); ctx.closePath(); ctx.fill()
      ctx.strokeStyle = '#ffb36a'; ctx.lineWidth = 0.6; ctx.stroke()
      ctx.fillStyle = '#ffd76a'; ctx.shadowColor = '#ff9a3a'; ctx.shadowBlur = 8; ctx.beginPath(); ctx.ellipse(0, -12, 3.4, 1.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0
      for (let i = 0; i < 3; i++) {
        const k2 = ((t / 1600 + i / 3 + phase) % 1)
        ctx.fillStyle = `rgba(255,200,120,${0.6 * (1 - k2)})`
        ctx.beginPath(); ctx.arc(Math.sin(i * 2 + t / 900) * 2, -13 - k2 * 10, 1 + k2 * 1.8, 0, Math.PI * 2); ctx.fill()
      }
      break
    }
    case 'membran':
      break
  }
  ctx.restore()
}
