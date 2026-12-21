// Erzeugt public/og.jpg (1200×630): Vorschaubild für geteilte Links (WhatsApp, Reddit, Discord, Facebook).
// Aufruf: node scripts/make-og.mjs
import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const img = 'data:image/jpeg;base64,' + readFileSync('public/shots/stadt.jpg').toString('base64')
const html = `<!doctype html><html><head><style>
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; font-family: 'Segoe UI', Inter, Arial, sans-serif; background: #04050c; }
  .bg { position: absolute; inset: 0; background: url(${img}) center/cover; transform: scale(1.08) translateX(70px); }
  .veil { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(4,5,12,0.96) 0%, rgba(4,5,12,0.85) 40%, rgba(4,5,12,0.15) 72%, rgba(4,5,12,0) 100%); }
  .txt { position: absolute; left: 70px; top: 0; bottom: 0; width: 600px; display: flex; flex-direction: column; justify-content: center; color: #eef3ff; }
  .brand { display: flex; align-items: center; gap: 14px; margin-bottom: 28px; }
  .logo { width: 54px; height: 54px; border-radius: 16px; display: grid; place-items: center; font-weight: 800; font-size: 28px; color: #06081a; background: linear-gradient(135deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 0 30px rgba(169,155,255,0.6); }
  .word { font-weight: 700; letter-spacing: 7px; font-size: 26px; }
  h1 { margin: 0 0 22px; font-size: 62px; line-height: 1.04; letter-spacing: -1px; }
  h1 em { font-style: normal; background: linear-gradient(90deg, #7fe3ff, #a99bff 50%, #ff9be6); -webkit-background-clip: text; color: transparent; }
  p { margin: 0 0 30px; font-size: 25px; line-height: 1.45; color: #cfd8f5; }
  .tags { display: flex; gap: 10px; }
  .tags span { font-size: 19px; font-weight: 600; padding: 7px 16px; border-radius: 999px; color: #d8f6ff; background: rgba(127,227,255,0.12); border: 1px solid rgba(127,227,255,0.4); }
</style></head><body>
  <div class="bg"></div><div class="veil"></div>
  <div class="txt">
    <div class="brand"><div class="logo">K</div><div class="word">KOLOSSMARK</div></div>
    <h1>Deine Stadt auf dem Rücken eines <em>Sternenwals</em>.</h1>
    <p>Bauen, Schwärme züchten, mit der Herde jagen. Kostenloses Weltraum-Strategiespiel im Browser.</p>
    <div class="tags"><span>Kostenlos</span><span>Ohne Pay-to-Win</span><span>kolossmark.de</span></div>
  </div>
</body></html>`
const b = await chromium.launch()
const p = await b.newPage({ viewport: { width: 1200, height: 630 } })
await p.setContent(html, { waitUntil: 'load' })
await p.screenshot({ path: 'public/og.jpg', type: 'jpeg', quality: 86 })
await b.close()
console.log('public/og.jpg geschrieben')
