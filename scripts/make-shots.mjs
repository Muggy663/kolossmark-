// Erzeugt die Bilder für die Startseite aus dem echten Spiel: 3D-Stadt, Sternenkarte, 3D-Kampf, Leerenturm und Minispiel.
// Aufruf: node scripts/make-shots.mjs   (startet den Vite-Server selbst und räumt danach auf)
// Ergebnis: public/shots/*.jpg. Nach größeren Optikänderungen neu erzeugen und mit einchecken.
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'

const PORT = 5199, BASE = `http://localhost:${PORT}`
mkdirSync('public/shots', { recursive: true })
const vite = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--port', String(PORT), '--strictPort'], { stdio: 'ignore' })
const stop = () => { try { vite.kill() } catch { /* schon beendet */ } }
process.on('exit', stop)
for (let i = 0; i < 60; i++) { try { if ((await fetch(BASE)).ok) break } catch { /* noch nicht bereit */ } await new Promise((r) => setTimeout(r, 500)) }

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const errors = []
const day = 86_400_000
async function shot(name, url, vp, run, el) {
  const page = await browser.newPage({ locale: 'de-DE', viewport: vp })
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  await page.addInitScript((d) => { const real = Date.now; Date.now = () => real() + d }, name === 'minispiel' ? day : 0)
  await page.goto(BASE + url)
  await run(page)
  const opts = { path: `public/shots/${name}.jpg`, type: 'jpeg', quality: 80 }
  if (el) await page.locator(el).screenshot(opts); else await page.screenshot(opts)
  console.log('OK', name)
  await page.close()
}
const HD = { width: 1280, height: 720 }
await shot('stadt', '/scripts/preview/city.html?lv=14&all=12&hue=200', HD, async (p) => { await p.waitForTimeout(12000) })
await shot('karte', '/scripts/preview/map.html', HD, async (p) => { await p.waitForTimeout(7000) })
await shot('kampf', '/scripts/preview/battle.html', HD, async (p) => { await p.waitForTimeout(7500) })
await shot('turm', '/scripts/preview/tower.html?big=1', HD, async (p) => {
  await p.waitForTimeout(3500); await p.evaluate(() => window.fight(true, [9, 10, 11])); await p.waitForTimeout(1500)
})
await shot('minispiel', '/scripts/preview/mg.html', { width: 700, height: 760 }, async (p) => {
  await p.waitForTimeout(2500); await p.click('.mg .go'); await p.waitForTimeout(3500)
  // warten, bis mehrere Objekte im Bild sind (der Software-Renderer ist langsam)
  for (let i = 0; i < 40; i++) { const n = await p.evaluate(() => window.__mg?.().things ?? 0); if (n >= 8) break; await p.waitForTimeout(500) }
  const box = await p.locator('.mg canvas.front').boundingBox()
  for (let i = 0; i < 3; i++) { await p.mouse.click(box.x + 60 + Math.random() * (box.width - 120), box.y + 100 + Math.random() * (box.height - 200)); await p.waitForTimeout(60) }
}, '.mg')
await browser.close(); stop()
console.log(errors.length ? errors.join('\n') : 'keine Fehler')
