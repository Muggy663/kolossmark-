// UI-Rauchtest mit Headless-Chromium gegen Vite (Modus emu) + Emulatoren.
// Macht Screenshots nach test-output/ und meldet Konsolenfehler.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'

const URL = 'http://localhost:5173/'
mkdirSync('test-output', { recursive: true })

const browser = await chromium.launch()
const errors = []
async function run(viewport, tag) {
  const page = await browser.newPage({ viewport })
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${tag}] ${m.text()}`) })
  page.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`))

  await page.goto(URL)
  await page.waitForSelector('form.card')
  await page.screenshot({ path: `test-output/${tag}-1-login.png` })

  const rnd = Math.random().toString(36).slice(2, 7)
  await page.click('text=Neues Konto erstellen')
  await page.fill('input[type=email]', `ui${rnd}@test.de`)
  await page.fill('input[type=password]', 'geheim123')
  await page.click('button[type=submit]')

  await page.waitForSelector('text=Koloss erwecken', { timeout: 15000 })
  await page.screenshot({ path: `test-output/${tag}-2-join.png` })
  await page.fill('input[placeholder="Dein Kommandantenname"]', `Pilot${rnd}`)
  await page.fill('input[placeholder="Name deines Kolosses"]', 'Sternwal')
  await page.click('button[type=submit]')

  await page.waitForSelector('aside.base', { timeout: 30000 })
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `test-output/${tag}-3-game.png` })

  await page.click('aside.base li:first-child button')
  await page.waitForSelector('.queue', { timeout: 15000 })
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `test-output/${tag}-4-building.png` })
  const queueText = await page.textContent('.queue')
  console.log(`[${tag}] Bauanzeige: ${queueText?.replace(/\s+/g, ' ').trim()}`)

  // Wilden Koloss anklicken: Mitte des Canvas abtasten bis ein Panel erscheint
  await page.click('text=Basis ausblenden')
  await page.mouse.wheel(0, 800)
  await page.waitForTimeout(500)
  const box = await page.locator('canvas').boundingBox()
  let found = false
  for (let y = 0.2; y < 0.9 && !found; y += 0.05) {
    for (let x = 0.1; x < 0.9 && !found; x += 0.05) {
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y)
      found = (await page.locator('.panel h3').count()) > 0
    }
  }
  await page.waitForTimeout(400)
  await page.screenshot({ path: `test-output/${tag}-5-select.png` })
  console.log(`[${tag}] Koloss auswählbar: ${found}`)
  await page.close()
}

try {
  await run({ width: 1366, height: 800 }, 'desktop')
  await run({ width: 390, height: 844 }, 'mobile')
} catch (e) {
  errors.push(`Abbruch: ${e.message}`)
} finally {
  await browser.close()
}
console.log(errors.length ? `Fehler:\n${errors.join('\n')}` : 'UI-Rauchtest ohne Fehler')
process.exit(errors.length ? 1 : 0)
