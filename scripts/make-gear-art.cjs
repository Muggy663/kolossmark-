// Erzeugt die Ausrüstungsbilder der Kommandanten: 6 Plätze × 6 Seltenheiten als kleine WebP-Dateien in public/img/gear/.
// Zeichnet im Browser-Canvas (Playwright, keine Zusatzpakete), im Leuchtstil des Spiels. Aufruf: node scripts/make-gear-art.cjs [Vorschaubogen.png]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path')
const OUT = path.join(__dirname, '..', 'public', 'img', 'gear')
const SLOTS = ['kompass', 'harpune', 'panzerweste', 'funkgeraet', 'siegel', 'talisman']
const COLORS = ['#9aa3b8', '#5fe08a', '#5aa8ff', '#b47cff', '#ffcf5a', '#ff5a6e']
const SIZE = 160
;(async () => {
  fs.mkdirSync(OUT, { recursive: true })
  const b = await chromium.launch(); const p = await b.newPage()
  await p.setContent('<canvas id="c"></canvas>')
  const draw = `(${function (slot, tier, col, S) {
    const c = document.getElementById('c'); c.width = c.height = S; const g = c.getContext('2d')
    const hex = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})` }
    const lighten = (h, k) => { const n = parseInt(h.slice(1), 16); const m = (v) => Math.round(v + (255 - v) * k); return `rgb(${m(n >> 16)},${m((n >> 8) & 255)},${m(n & 255)})` }
    const rr = (x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath() }
    g.clearRect(0, 0, S, S)
    // Hintergrund: dunkles Glas mit Farbhauch
    const bg = g.createRadialGradient(S * 0.4, S * 0.3, 4, S / 2, S / 2, S * 0.75)
    bg.addColorStop(0, hex(col, 0.38)); bg.addColorStop(0.55, 'rgba(14,18,44,0.96)'); bg.addColorStop(1, 'rgba(5,7,18,1)')
    rr(6, 6, S - 12, S - 12, 24); g.fillStyle = bg; g.fill()
    // Strahlenkranz ab Gold
    if (tier >= 4) {
      g.save(); g.translate(S / 2, S / 2); g.globalCompositeOperation = 'screen'
      const n = tier === 5 ? 16 : 10
      for (let i = 0; i < n; i++) { g.rotate((Math.PI * 2) / n); const gr = g.createLinearGradient(0, 0, 0, -S * 0.5); gr.addColorStop(0, hex(col, 0.0)); gr.addColorStop(1, hex(col, tier === 5 ? 0.3 : 0.2)); g.fillStyle = gr; g.beginPath(); g.moveTo(-4, 0); g.lineTo(4, 0); g.lineTo(0, -S * 0.5); g.fill() }
      g.restore()
    }
    // Rahmen mit Leuchten, bei höheren Stufen doppelt
    g.save(); rr(6, 6, S - 12, S - 12, 24); g.clip()
    g.shadowColor = col; g.shadowBlur = 6 + tier * 3; g.lineWidth = 2 + (tier >= 3 ? 1.5 : 0); g.strokeStyle = col; rr(6, 6, S - 12, S - 12, 24); g.stroke(); g.restore()
    if (tier >= 3) { g.lineWidth = 1; g.strokeStyle = hex(col, 0.5); rr(12, 12, S - 24, S - 24, 19); g.stroke() }
    // Symbol
    g.save(); g.translate(S / 2, S / 2); const u = S / 160
    g.scale(u, u)
    const fill = g.createLinearGradient(-40, -45, 40, 45); fill.addColorStop(0, lighten(col, 0.65)); fill.addColorStop(0.5, col); fill.addColorStop(1, hex(col, 0.55))
    g.shadowColor = col; g.shadowBlur = 10 + tier * 2; g.fillStyle = fill; g.strokeStyle = lighten(col, 0.8); g.lineWidth = 2.2; g.lineJoin = 'round'; g.lineCap = 'round'
    const dark = 'rgba(6,9,24,0.9)'
    const gem = (x, y, r) => { g.save(); g.shadowBlur = 12; g.fillStyle = lighten(col, 0.85); g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.8, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.8, y); g.closePath(); g.fill(); g.restore() }
    if (slot === 'kompass') {
      g.beginPath(); g.arc(0, 0, 40, 0, 7); g.lineWidth = 6; g.stroke(); g.lineWidth = 2.2
      g.fillStyle = dark; g.beginPath(); g.arc(0, 0, 34, 0, 7); g.fill()
      for (let i = 0; i < 12; i++) { g.save(); g.rotate((i * Math.PI) / 6); g.beginPath(); g.moveTo(0, -31); g.lineTo(0, i % 3 ? -27 : -24); g.stroke(); g.restore() }
      g.fillStyle = fill; g.beginPath(); g.moveTo(0, -30); g.lineTo(9, 0); g.lineTo(0, 30); g.lineTo(-9, 0); g.closePath(); g.fill(); g.stroke()
      g.fillStyle = dark; g.beginPath(); g.moveTo(0, 30); g.lineTo(9, 0); g.lineTo(-9, 0); g.closePath(); g.fill()
      g.beginPath(); g.arc(0, 0, 4, 0, 7); g.fillStyle = lighten(col, 0.9); g.fill()
      g.fillStyle = fill; g.beginPath(); g.moveTo(-6, -48); g.lineTo(6, -48); g.lineTo(0, -56); g.fill()
    } else if (slot === 'harpune') {
      g.rotate(-Math.PI / 4)
      g.lineWidth = 6; g.beginPath(); g.moveTo(0, 58); g.lineTo(0, -22); g.stroke(); g.lineWidth = 2.2
      g.beginPath(); g.moveTo(0, -58); g.lineTo(17, -28); g.lineTo(6, -30); g.lineTo(6, -18); g.lineTo(-6, -18); g.lineTo(-6, -30); g.lineTo(-17, -28); g.closePath(); g.fill(); g.stroke()
      g.beginPath(); g.moveTo(-4, -4); g.lineTo(4, -4); g.lineTo(4, 4); g.lineTo(-4, 4); g.closePath(); g.fill()
      g.strokeStyle = hex(col, 0.7); g.lineWidth = 2; g.beginPath(); g.moveTo(0, 50); g.bezierCurveTo(30, 54, 36, 30, 22, 22); g.stroke()
    } else if (slot === 'panzerweste') {
      g.beginPath(); g.moveTo(-38, -42); g.lineTo(-14, -48); g.quadraticCurveTo(0, -34, 14, -48); g.lineTo(38, -42); g.lineTo(34, 8); g.quadraticCurveTo(30, 40, 0, 56); g.quadraticCurveTo(-30, 40, -34, 8); g.closePath(); g.fill(); g.stroke()
      g.fillStyle = dark; g.beginPath(); g.moveTo(-22, -28); g.lineTo(-8, -32); g.lineTo(-8, 14); g.lineTo(-22, 8); g.closePath(); g.fill(); g.beginPath(); g.moveTo(22, -28); g.lineTo(8, -32); g.lineTo(8, 14); g.lineTo(22, 8); g.closePath(); g.fill()
      g.strokeStyle = lighten(col, 0.7); g.lineWidth = 2; g.beginPath(); g.moveTo(0, -30); g.lineTo(0, 46); g.stroke(); gem(0, 8, 8)
    } else if (slot === 'funkgeraet') {
      g.strokeStyle = lighten(col, 0.8); g.lineWidth = 3.5; g.beginPath(); g.moveTo(22, -26); g.lineTo(36, -56); g.stroke(); g.fillStyle = lighten(col, 0.9); g.beginPath(); g.arc(36, -57, 4.5, 0, 7); g.fill()
      g.fillStyle = fill; g.lineWidth = 2.2; rr(-44, -26, 88, 68, 12); g.fill(); g.stroke()
      g.fillStyle = dark; rr(-34, -17, 40, 24, 5); g.fill(); g.fillStyle = hex(col, 0.9); for (let i = 0; i < 4; i++) g.fillRect(-30 + i * 9, -6 - i * 3, 6, 9 + i * 3 - 6 + 4)
      g.beginPath(); g.arc(26, -4, 11, 0, 7); g.fillStyle = dark; g.fill(); g.strokeStyle = lighten(col, 0.8); g.stroke(); g.beginPath(); g.moveTo(26, -4); g.lineTo(31, -9); g.stroke()
      g.fillStyle = dark; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(-34 + i * 8, 28, 2.3, 0, 7); g.fill() }
      g.strokeStyle = hex(col, 0.55); g.lineWidth = 2; for (let i = 1; i <= 2; i++) { g.beginPath(); g.arc(36, -57, 8 * i + 4, -Math.PI * 0.95, -Math.PI * 0.05); g.stroke() }
    } else if (slot === 'siegel') {
      g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + Math.PI / 8; g.lineTo(Math.cos(a) * 50, Math.sin(a) * 50) } g.closePath(); g.fill(); g.stroke()
      g.fillStyle = dark; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 + Math.PI / 8; g.lineTo(Math.cos(a) * 38, Math.sin(a) * 38) } g.closePath(); g.fill()
      g.fillStyle = fill; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4 - Math.PI / 2, r = i % 2 ? 9 : 30; g.lineTo(Math.cos(a) * r, Math.sin(a) * r) } g.closePath(); g.fill(); g.stroke()
      gem(0, 0, 8)
    } else {
      g.strokeStyle = hex(col, 0.85); g.lineWidth = 3; g.beginPath(); g.moveTo(-26, -56); g.quadraticCurveTo(-26, -20, 0, -20); g.quadraticCurveTo(26, -20, 26, -56); g.stroke()
      g.strokeStyle = lighten(col, 0.8); g.lineWidth = 2.2
      g.beginPath(); g.moveTo(0, -24); g.lineTo(26, 4); g.lineTo(0, 54); g.lineTo(-26, 4); g.closePath(); g.fill(); g.stroke()
      g.fillStyle = dark; g.beginPath(); g.moveTo(0, -12); g.lineTo(15, 4); g.lineTo(0, 38); g.lineTo(-15, 4); g.closePath(); g.fill()
      g.strokeStyle = hex(col, 0.7); g.lineWidth = 1.5; g.beginPath(); g.moveTo(-26, 4); g.lineTo(26, 4); g.moveTo(0, -24); g.lineTo(0, 54); g.stroke(); gem(0, 8, 9)
    }
    g.restore()
    // Seltenheit: Edelsteine unten (eins je Stufe über Grau)
    for (let i = 0; i < tier; i++) { const x = S / 2 + (i - (tier - 1) / 2) * 15; g.save(); g.shadowColor = col; g.shadowBlur = 8; g.fillStyle = lighten(col, 0.7); g.beginPath(); g.moveTo(x, S - 28); g.lineTo(x + 5, S - 22); g.lineTo(x, S - 16); g.lineTo(x - 5, S - 22); g.closePath(); g.fill(); g.restore() }
    return c.toDataURL('image/webp', 0.86)
  }})`
  let total = 0; const sheet = []
  for (const slot of SLOTS) for (let t = 0; t < 6; t++) {
    const data = await p.evaluate(`${draw}(${JSON.stringify(slot)}, ${t}, ${JSON.stringify(COLORS[t])}, ${SIZE})`)
    const buf = Buffer.from(data.split(',')[1], 'base64')
    fs.writeFileSync(path.join(OUT, `${slot}-${t}.webp`), buf); total += buf.length; sheet.push(data)
  }
  console.log(`${sheet.length} Bilder, zusammen ${Math.round(total / 1024)} KB`)
  if (process.argv[2]) {
    const pg = await b.newPage({ viewport: { width: 6 * SIZE, height: 6 * SIZE } })
    await pg.setContent(`<body style="margin:0;background:#04050c;display:grid;grid-template-columns:repeat(6,${SIZE}px)">${sheet.map((d) => `<img src="${d}" width="${SIZE}">`).join('')}</body>`)
    await pg.screenshot({ path: process.argv[2] })
  }
  await b.close()
})()
