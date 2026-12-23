// Baut aus dem Blender-Render itch/keyart-src.png (1920×1080, Szene „Cover“ in assets-src/kolossmark-cover.blend)
// die Werbebilder: itch/keyart.jpg (ohne Text), itch/cover-neu.png (630×500, itch-Titelbild, Englisch)
// und itch/og-neu.jpg (1200×630, Vorschau für geteilte Links, Deutsch). Aufruf: node scripts/make-keyart.mjs
import { chromium } from 'playwright'
import { readFileSync, existsSync } from 'node:fs'
const src = 'data:image/png;base64,' + readFileSync('itch/keyart-src.png').toString('base64')
const grad = 'background:linear-gradient(90deg,#7fe3ff,#a99bff,#ff9be6);-webkit-background-clip:text;color:transparent'
const logo = (s) => `<div style="width:${s}px;height:${s}px;border-radius:${Math.round(s * 0.3)}px;display:grid;place-items:center;font-weight:800;font-size:${Math.round(s * 0.52)}px;color:#06081a;background:linear-gradient(135deg,#7fe3ff,#a99bff 55%,#ff9be6);box-shadow:0 0 24px rgba(169,155,255,.6)">K</div>`
const page = (w, h, body) => `<!doctype html><html><body style="margin:0;width:${w}px;height:${h}px;overflow:hidden;position:relative;font-family:'Segoe UI',Inter,sans-serif;background:#04050c;color:#eef3ff">${body}</body></html>`

const cover = page(630, 500, `
<div style="position:absolute;inset:0;background:url(${src}) 78% 30%/auto 100%"></div>
<div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(4,5,12,0) 42%,rgba(4,5,12,.85) 76%,#04050c 100%)"></div>
<div style="position:absolute;left:34px;right:34px;bottom:30px">
<div style="display:flex;align-items:center;gap:12px;margin-bottom:12px">${logo(44)}<div style="font-weight:700;letter-spacing:7px;font-size:24px">KOLOSSMARK</div></div>
<div style="font-size:34px;font-weight:700;line-height:1.08">Build a city on the back<br>of a <span style="${grad};white-space:nowrap">star whale</span>.</div>
</div>`)

const og = page(1200, 630, `
<div style="position:absolute;inset:0;background:url(${src}) 70% 45%/auto 112%"></div>
<div style="position:absolute;inset:0;background:linear-gradient(90deg,rgba(4,5,12,.95) 0%,rgba(4,5,12,.8) 34%,rgba(4,5,12,.1) 62%,rgba(4,5,12,0) 100%)"></div>
<div style="position:absolute;left:70px;top:0;bottom:0;width:540px;display:flex;flex-direction:column;justify-content:center">
<div style="display:flex;align-items:center;gap:14px;margin-bottom:28px">${logo(54)}<div style="font-weight:700;letter-spacing:7px;font-size:26px">KOLOSSMARK</div></div>
<div style="margin:0 0 22px;font-size:58px;font-weight:700;line-height:1.04;letter-spacing:-1px">Deine Stadt auf dem Rücken eines <span style="${grad}">Sternenwals</span>.</div>
<div style="font-size:24px;line-height:1.45;color:#cfd8f5">Kostenloses Weltraum-Strategiespiel im Browser. Ohne Pay-to-Win.</div>
</div>`)

// Sternenwinter (Szene „Winter“ → itch/winter-src.png): Bild für Devlog und Reddit, 1920×1080 mit Text
const wsrc = existsSync('itch/winter-src.png') ? 'data:image/png;base64,' + readFileSync('itch/winter-src.png').toString('base64') : null
const goldGrad = 'background:linear-gradient(90deg,#ffe3a3,#ffb25e,#ff9be6);-webkit-background-clip:text;color:transparent'
const winter = (title, sub, date) => page(1920, 1080, `
<div style="position:absolute;inset:0;background:url(${wsrc}) center/cover"></div>
<div style="position:absolute;inset:0;background:linear-gradient(0deg,rgba(4,5,12,.92) 0%,rgba(4,5,12,.6) 26%,rgba(4,5,12,0) 48%)"></div>
<div style="position:absolute;left:90px;bottom:80px">
<div style="display:flex;align-items:center;gap:16px;margin-bottom:20px">${logo(60)}<div style="font-weight:700;letter-spacing:9px;font-size:30px">KOLOSSMARK</div></div>
<div style="font-size:96px;font-weight:800;line-height:1;letter-spacing:-2px;${goldGrad}">${title}</div>
<div style="margin-top:18px;font-size:36px;color:#e6ecff">${sub} <span style="color:#ffd27a;font-weight:700">${date}</span></div>
</div>`)

const b = await chromium.launch()
async function shot(html, w, h, path, type) {
  const p = await b.newPage({ viewport: { width: w, height: h } })
  await p.setContent(html, { waitUntil: 'load' })
  await p.screenshot({ path, type, ...(type === 'jpeg' ? { quality: 88 } : {}) })
  await p.close()
}
await shot(page(1920, 1080, `<img src="${src}" style="display:block;width:1920px;height:1080px">`), 1920, 1080, 'itch/keyart.jpg', 'jpeg')
await shot(cover, 630, 500, 'itch/cover-neu.png', 'png')
await shot(og, 1200, 630, 'itch/og-neu.jpg', 'jpeg')
if (wsrc) {
  await shot(winter('Sternenwinter', 'Goldene Meteore, Lichter für deinen Wal.', '24.12. – 6.1.'), 1920, 1080, 'itch/winter-de.jpg', 'jpeg')
  await shot(winter('Star Winter', 'Golden meteors and lights for your whale.', 'Dec 24 – Jan 6'), 1920, 1080, 'itch/winter-en.jpg', 'jpeg')
}
await b.close()
console.log('itch/keyart.jpg, itch/cover-neu.png, itch/og-neu.jpg geschrieben')
