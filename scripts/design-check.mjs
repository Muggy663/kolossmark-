// Design-Check: Screenshots aller Hauptansichten auf typischen PC- und Handy-Größen
// und Prüfung, ob die obere Leiste überall passt. Läuft wie der UI-Test gegen Vite + Emulatoren.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const APP_URL = 'http://localhost:5173/'
const OUT = 'test-output/design'
mkdirSync(OUT, { recursive: true })
const requireFn = createRequire(new URL('../functions/package.json', import.meta.url))
requireFn('firebase-admin/app').initializeApp({ projectId: 'kolossmark' })
const adb = requireFn('firebase-admin/firestore').getFirestore()
const browser = await chromium.launch()
const problems = []
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` })

async function join(page) {
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  await page.goto(APP_URL)
  await page.waitForSelector('form.card')
  const rnd = Math.random().toString(36).slice(2, 7)
  await page.click('text=Neues Konto erstellen')
  await page.fill('input[type=email]', `dc${rnd}@test.de`)
  await page.fill('input[type=password]', 'geheim123')
  await page.click('button[type=submit]')
  await page.waitForSelector('text=Koloss erwecken', { timeout: 30000 })
  await page.fill('input[placeholder="Dein Kommandantenname"]', `Design${rnd}`)
  await page.fill('input[placeholder="Name deines Kolosses"]', 'Sternwal')
  await page.click('button[type=submit]')
  await page.waitForSelector('aside.base', { timeout: 30000 })
  await page.waitForSelector('text=Einweisung beginnen', { timeout: 30000 })
  await page.click('text=Einweisung beginnen')
  for (let i = 0; i < 20 && await page.locator('.tut .card').count(); i++) { await page.click('.tut .next'); await page.waitForTimeout(200) }
  const snap = await adb.collection('players').where('name', '==', `Design${rnd}`).get()
  const uid = snap.docs[0].id
  // Fortgeschrittener Spielstand, damit alle Knöpfe und Tabs sichtbar sind
  await adb.doc(`players/${uid}`).update({
    'buildings.werft': 4, 'buildings.genlabor': 3, 'buildings.nervenzentrum': 8, 'buildings.lager': 5, 'buildings.erzbohrer': 8, 'buildings.kristallsieb': 7, 'buildings.plasmazapfer': 5, 'buildings.sonar': 2, 'buildings.warpkern': 3,
    ships: { jaeger: 120, frachter: 10, lanze: 20, spaeher: 5, wespe: 30, rochen: 0, tragwal: 0, leviathan: 0 },
    res: { erz: 140000, kristall: 90000, plasma: 30000 }, chronit: 120, lastUpdate: Date.now(),
  })
  await page.waitForTimeout(1500)
  return uid
}

/** Passt die obere Leiste? Kein Element darf rechts herausragen oder abgeschnitten sein. */
async function checkTop(page, tag) {
  const r = await page.$eval('header.top', (h) => {
    const box = h.getBoundingClientRect()
    const kids = [...h.querySelectorAll(':scope > *')].filter((k) => getComputedStyle(k).display !== 'none' && k.getBoundingClientRect().width > 0 && getComputedStyle(k).position !== 'fixed')
    const right = Math.max(...kids.map((k) => k.getBoundingClientRect().right))
    const out = kids.filter((k) => k.getBoundingClientRect().right > box.right - 4).map((k) => k.className || k.tagName).join(',')
    return { overflow: h.scrollWidth > h.clientWidth + 1 || right > box.right + 1 || box.right > window.innerWidth, h: Math.round(box.height), sw: h.scrollWidth, cw: h.clientWidth, out }
  })
  if (r.overflow) problems.push(`[${tag}] obere Leiste läuft über (${r.sw}/${r.cw}px, rechts: ${r.out})`)
  if (r.h > 60) problems.push(`[${tag}] obere Leiste bricht um (Höhe ${r.h}px)`)
  return r
}

const DESKTOP = [[1920, 1080], [1680, 1050], [1536, 864], [1440, 900], [1366, 768], [1280, 720], [1024, 768], [900, 700]]
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
await page.addInitScript(() => { localStorage.setItem('km-3d', '0'); localStorage.setItem('km-3dmap', '0'); localStorage.setItem('km-expert', '1') })
await join(page)
for (const [w, h] of DESKTOP) {
  await page.setViewportSize({ width: w, height: h })
  await page.waitForTimeout(500)
  const r = await checkTop(page, `pc ${w}`)
  console.log(`[pc ${w}x${h}] Leiste ${r.overflow ? 'ZU BREIT' : 'passt'} (${r.h}px)`)
  await shot(page, `pc-${w}`)
}
await page.setViewportSize({ width: 1440, height: 900 })
await page.waitForTimeout(400)
await page.click('.morebtn').catch(() => {})
await page.waitForTimeout(300)
await shot(page, 'pc-menu')
await page.click('.morebtn')
for (const t of ['bau', 'genom', 'werft', 'flotten', 'handel', 'herde']) {
  await page.click(`[data-tab=${t}]`).catch(() => {})
  await page.waitForTimeout(600)
  await shot(page, `pc-tab-${t}`)
}
await page.click('.viewswitch [data-view=stadt]').catch(() => {})
await page.click('.cityview .cam .dim').catch(() => {})
await page.waitForSelector('.cityview .tag', { timeout: 25000 }).catch(() => problems.push('[pc] Stadt ohne Namensschilder'))
await page.waitForTimeout(1500)
await shot(page, 'pc-city')
await page.click('.viewswitch [data-view=galaxie]').catch(() => {})
await page.waitForTimeout(900)
await shot(page, 'pc-galaxy')
await page.click('.viewswitch [data-view=system]').catch(() => {})
await page.waitForTimeout(400)
await page.click('.tb.towerbtn').catch(() => {})
await page.waitForTimeout(800)
await shot(page, 'pc-tower')
await page.click('.modal .close').catch(() => {})

const MOBILE = [[390, 844], [360, 780], [430, 932]]
const mp = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
await mp.addInitScript(() => { localStorage.setItem('km-3d', '0'); localStorage.setItem('km-3dmap', '0'); localStorage.setItem('km-expert', '1') })
await join(mp)
for (const [w, h] of MOBILE) {
  await mp.setViewportSize({ width: w, height: h })
  await mp.waitForTimeout(500)
  const r = await checkTop(mp, `handy ${w}`)
  console.log(`[handy ${w}x${h}] Leiste ${r.overflow ? 'ZU BREIT' : 'passt'} (${r.h}px)`)
  await shot(mp, `handy-${w}`)
}
await mp.setViewportSize({ width: 390, height: 844 })
await mp.click('.morebtn').catch(() => {})
await mp.waitForTimeout(300)
await shot(mp, 'handy-menu')
await mp.click('.morebtn')
for (const t of ['bau', 'werft', 'flotten', 'handel']) {
  await mp.click(`[data-tab=${t}]`).catch(() => {})
  await mp.waitForTimeout(600)
  await shot(mp, `handy-tab-${t}`)
}
await mp.click('.viewswitch [data-view=stadt]').catch(() => {})
await mp.waitForTimeout(800)
await shot(mp, 'handy-city')
await mp.click('.viewswitch [data-view=galaxie]').catch(() => {})
await mp.waitForTimeout(800)
await shot(mp, 'handy-galaxy')
await mp.click('.viewswitch [data-view=system]').catch(() => {})
await mp.setViewportSize({ width: 844, height: 390 })
await mp.waitForTimeout(600)
const rq = await checkTop(mp, 'quer')
console.log(`[quer 844x390] Leiste ${rq.overflow ? 'ZU BREIT' : 'passt'} (${rq.h}px)`)
await shot(mp, 'quer')

await browser.close()
console.log(problems.length ? `\nDesign-Probleme:\n${problems.join('\n')}` : '\nDesign-Check ohne Befund')
process.exit(0)
