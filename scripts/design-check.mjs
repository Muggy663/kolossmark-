// Design-Check: Screenshots aller Hauptansichten auf typischen PC- und Handy-Größen
// und Prüfung, ob die obere Leiste überall passt. Läuft wie der UI-Test gegen Vite + Emulatoren.
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const APP_URL = 'http://localhost:5173/'
// Sprache: KM_LANG=en|fr|es|pl|it prüft die übersetzte Oberfläche (Anmeldung läuft auf Deutsch, danach wird umgeschaltet)
const LANG = process.env.KM_LANG || 'de'
const OUT = LANG === 'de' ? 'test-output/design' : `test-output/design-${LANG}`
mkdirSync(OUT, { recursive: true })
const requireFn = createRequire(new URL('../functions/package.json', import.meta.url))
requireFn('firebase-admin/app').initializeApp({ projectId: 'kolossmark' })
const adb = requireFn('firebase-admin/firestore').getFirestore()
const browser = await chromium.launch()
const problems = []
const consoleErrs = []
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` })

async function join(page) {
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
  page.on('console', (m) => { if (m.type() === 'error' || /optimized|reload/i.test(m.text())) consoleErrs.push(m.text().slice(0, 200)) })
  await page.goto(APP_URL)
  await page.waitForSelector('form.card')
  const rnd = Math.random().toString(36).slice(2, 7)
  await page.click('text=Neues Konto erstellen')
  await page.fill('input[type=email]', `dc${rnd}@test.de`)
  await page.fill('input[type=password]', 'geheim123')
  await page.check('input[data-testid=agree]')
  await page.click('button[type=submit]')
  await page.waitForSelector('text=Koloss erwecken', { timeout: 30000 })
  await page.fill('input[placeholder="Dein Kommandantenname"]', `Design${rnd}`)
  await page.fill('input[placeholder="Name deines Kolosses"]', 'Sternwal')
  await page.click('button[type=submit]')
  await page.waitForSelector('aside.base', { timeout: 30000 })
  await page.waitForSelector('.lockcard.alpha .go', { timeout: 30000 })
  await page.click('.lockcard.alpha .go')
  for (let i = 0; i < 20 && await page.locator('.tut .card').count(); i++) { await page.click('.tut .next, .tut .pass'); await page.waitForTimeout(200) }
  const snap = await adb.collection('players').where('name', '==', `Design${rnd}`).get()
  const uid = snap.docs[0].id
  // Fortgeschrittener Spielstand, damit alle Knöpfe und Tabs sichtbar sind
  await adb.doc(`players/${uid}`).update({
    'buildings.werft': 4, 'buildings.genlabor': 3, 'buildings.nervenzentrum': 8, 'buildings.lager': 5, 'buildings.erzbohrer': 8, 'buildings.kristallsieb': 7, 'buildings.plasmazapfer': 5, 'buildings.sonar': 2, 'buildings.warpkern': 3,
    ships: { jaeger: 120, frachter: 10, lanze: 20, spaeher: 5, wespe: 30, rochen: 0, tragwal: 0, leviathan: 0 },
    res: { erz: 140000, kristall: 90000, plasma: 30000 }, chronit: 120, lastUpdate: Date.now(),
  })
  await page.waitForTimeout(1500)
  if (LANG !== 'de') {
    await page.evaluate((l) => localStorage.setItem('km-lang', l), LANG)
    await page.reload()
    await page.waitForSelector('aside.base', { timeout: 30000 }).catch(async (e) => {
      await page.screenshot({ path: `${OUT}/reload-fehler.png` })
      console.log('Seitenfehler bisher:', problems.filter((x) => x.startsWith('pageerror')).join(' | ') || 'keine', '| Konsole:', consoleErrs.join(' | ') || 'keine')
      console.log('Nach dem Neuladen:', await page.evaluate(() => { const a = document.querySelector('aside.base'); const cs = a && getComputedStyle(a); return a ? { cls: a.className, display: cs.display, vis: cs.visibility, h: a.getBoundingClientRect().height, op: cs.opacity, lock: document.querySelector('.lock')?.textContent?.slice(0, 120) } : 'fehlt' }))
      throw e
    })
    await page.waitForTimeout(1500)
  }
  return uid
}

// Startseite: Kopfzeile (Sprachwahl, Anmelden) darf sich bei keiner Breite überlappen
for (const [w, h] of [[390, 844], [1024, 768], [1280, 800], [1366, 768], [1440, 900], [1600, 900], [1920, 1080]]) {
  const p = await browser.newPage({ viewport: { width: w, height: h } })
  await p.goto(APP_URL); await p.waitForSelector('form.card'); await p.waitForTimeout(400)
  const r = await p.evaluate(() => {
    const box = (q) => { const e = document.querySelector(q); return e ? e.getBoundingClientRect() : null }
    const a = box('.herolang'), b = box('.hlogin'), c = box('.brand .alpha') || box('.vpill')
    const hit = (x, y) => x && y && x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom
    return { lang: !!a, login: !!b, overLogin: hit(a, b), overAlpha: hit(a, c), scroll: document.documentElement.scrollWidth > innerWidth + 1 }
  })
  if (!r.lang || !r.login) problems.push(`[Start ${w}px] Sprachwahl oder Anmelden fehlt`)
  if (r.overLogin) problems.push(`[Start ${w}px] Sprachwahl liegt über dem Anmelden-Knopf`)
  if (r.overAlpha) problems.push(`[Start ${w}px] Sprachwahl liegt über der Alpha-Plakette`)
  if (r.scroll) problems.push(`[Start ${w}px] Startseite scrollt seitwärts`)
  if (w === 1366 || w === 390) await p.screenshot({ path: `${OUT}/start-${w}.png` })
  await p.close()
}
console.log('Startseite geprüft')

/** Sichtbare Texte, die sich gegenseitig überdecken (verschiedene schwebende Ebenen, beide oben sichtbar). */
async function checkOverlap(page, tag) {
  const hits = await page.evaluate(() => {
    const vis = (el) => { const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.15 }
    const items = []
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim() || n.textContent.trim().length < 2) continue
      const el = n.parentElement
      if (!el || !vis(el) || el.closest('.modal-bg, .overlay, [aria-hidden=true]')) continue
      const range = document.createRange(); range.selectNodeContents(n)
      // Sichtbarer Teil: an allen scrollenden/abschneidenden Vorfahren beschneiden
      const clip = (r0) => { let r = { left: r0.left, top: r0.top, right: r0.right, bottom: r0.bottom }; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.overflow !== 'visible' || cs.overflowY !== 'visible') { const b = e.getBoundingClientRect(); r = { left: Math.max(r.left, b.left), top: Math.max(r.top, b.top), right: Math.min(r.right, b.right), bottom: Math.min(r.bottom, b.bottom) } } } return { ...r, width: r.right - r.left, height: r.bottom - r.top } }
      for (const rc0 of range.getClientRects()) {
        const rc = clip(rc0)
        if (rc.width < 4 || rc.height < 4 || rc.bottom < 0 || rc.top > innerHeight || rc.right < 0 || rc.left > innerWidth) continue
        items.push({ el, r: rc, t: n.textContent.trim().slice(0, 24) })
      }
    }
    const name = (el) => { const p = []; for (let e = el; e && e !== document.body && p.length < 3; e = e.parentElement) p.unshift(e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : e.tagName.toLowerCase()); return p.join(' ') }
    const out = []
    for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
      const a = items[i], b = items[j]
      if (a.el === b.el || a.el.contains(b.el) || b.el.contains(a.el)) continue
      const w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top)
      if (!(w > 3 && h > 3 && w * h > 0.2 * Math.min(a.r.width * a.r.height, b.r.width * b.r.height))) continue
      // Liegt an der Schnittstelle eines der beiden oben, sieht man die Überlappung (sonst deckt ein Fenster beide ab)
      const top = document.elementFromPoint(Math.max(a.r.left, b.r.left) + w / 2, Math.max(a.r.top, b.r.top) + h / 2)
      const own = (el) => top && (top === el || el.contains(top) || top.contains(el))
      if (!own(a.el) && !own(b.el)) continue
      // Deckt eine undurchsichtige Fläche über dem unteren Text ihn ab, ist nichts zu sehen
      const upper = own(a.el) ? a.el : b.el, lower = upper === a.el ? b.el : a.el
      let covered = false
      for (let e = top; e && !e.contains(lower); e = e.parentElement) { const bg = getComputedStyle(e).backgroundColor.match(/[\d.]+/g); if (bg && (bg.length < 4 ? +bg[0] + +bg[1] + +bg[2] >= 0 && bg.length === 3 : +bg[3] >= 0.9)) { covered = true; break } }
      if (covered) continue
      out.push(`„${a.t}“ (${name(a.el)}) ↔ „${b.t}“ (${name(b.el)})`)
    }
    return [...new Set(out)].slice(0, 8)
  })
  for (const h of hits) problems.push(`[${tag}] Text überlappt: ${h}`)
  return hits.length
}
/** Verdeckt ein anderes Element Text im Basisfenster? Nur ungescrollt prüfen (beim Scrollen deckt die Tab-Leiste bewusst ab). */
async function checkCovered(page, tag) {
  const hits = await page.evaluate(() => {
    const base = document.querySelector('aside.base')
    if (!base || base.scrollTop > 2) return []
    const out = []
    const walker = document.createTreeWalker(base, NodeFilter.SHOW_TEXT)
    const br = base.getBoundingClientRect()
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const t = n.textContent.trim(), el = n.parentElement
      if (t.length < 2 || !el) continue
      const cs = getComputedStyle(el)
      if (cs.visibility === 'hidden' || +cs.opacity < 0.15) continue
      const range = document.createRange(); range.selectNodeContents(n)
      for (const rc of range.getClientRects()) {
        // abgeschnittene Zeilen (line-clamp, overflow) zählen nicht
        let hid = false
        for (let e = el; e && e !== base; e = e.parentElement) { const c2 = getComputedStyle(e); if (c2.overflow !== 'visible' || c2.overflowY !== 'visible') { const q = e.getBoundingClientRect(); if (rc.top + rc.height / 2 > q.bottom || rc.top + rc.height / 2 < q.top) { hid = true; break } } }
        if (hid) continue
        if (rc.width < 6 || rc.height < 6 || rc.top < br.top + 2 || rc.bottom > Math.min(innerHeight, br.bottom) - 2) continue
        for (const fy of [0.3, 0.7]) {
          const x = rc.left + rc.width / 2, y = rc.top + rc.height * fy
          const top = document.elementFromPoint(x, y)
          if (!top || top === el || el.contains(top) || top.contains(el) || top.closest('.toasts, .modal, .overlay')) continue
          out.push(`„${t.slice(0, 24)}“ (${el.className || el.tagName}) unter ${top.className || top.tagName}`); break
        }
      }
    }
    return [...new Set(out)].slice(0, 6)
  })
  for (const h of hits) problems.push(`[${tag}] Text verdeckt: ${h}`)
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
  // Handy hoch: Leiste ist seit v0.82 absichtlich zweizeilig (bis etwa 90 px)
  const maxH = tag.startsWith('handy') ? 92 : 60
  if (r.h > maxH) problems.push(`[${tag}] obere Leiste bricht um (Höhe ${r.h}px)`)
  return r
}

const DESKTOP = [[1920, 1080], [1680, 1050], [1536, 864], [1440, 900], [1366, 768], [1280, 720], [1024, 768], [900, 700]]
const page = await browser.newPage({ locale: 'de-DE', viewport: { width: 1440, height: 900 } })
await page.addInitScript(() => { localStorage.setItem('km-3d', '0'); localStorage.setItem('km-3dmap', '0'); localStorage.setItem('km-story-seen', '999'); localStorage.setItem('km-expert', '1'); if (!localStorage.getItem('km-lang')) localStorage.setItem('km-lang', 'de'); localStorage.setItem('km-winter', '1'); localStorage.setItem('km-winter-lights', '12') })
await join(page)
for (const [w, h] of DESKTOP) {
  await page.setViewportSize({ width: w, height: h })
  await page.waitForTimeout(500)
  const r = await checkTop(page, `pc ${w}`)
  console.log(`[pc ${w}x${h}] Leiste ${r.overflow ? 'ZU BREIT' : 'passt'} (${r.h}px)`)
  await shot(page, `pc-${w}`)
  await checkOverlap(page, `pc ${w} Karte`); await checkCovered(page, `pc ${w} Karte`)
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
  await checkOverlap(page, `pc Tab ${t}`); await checkCovered(page, `pc Tab ${t}`)
  await page.$eval('aside.base', (el) => { el.scrollTop = el.scrollHeight / 2 }).catch(() => {})
  await page.waitForTimeout(200)
  await checkOverlap(page, `pc Tab ${t} gescrollt`); await checkCovered(page, `pc Tab ${t} gescrollt`)
}
await page.click('.viewswitch [data-view=stadt]').catch(() => {})
// Die Stadtansicht wird nachgeladen (v0.98): erst warten, dann auf 3D schalten
await page.waitForSelector('.cityview .cam .dim', { timeout: 15000 }).catch(() => {})
// Nur umschalten, wenn 2D läuft (der Knopf zeigt dann „3D“). Sonst schaltet der Klick die nachladende 3D-Stadt wieder aus.
if (/3D/.test(await page.$eval('.cityview .cam .dim', (el) => el.textContent || '').catch(() => ''))) await page.click('.cityview .cam .dim').catch(() => {})
await page.waitForSelector('.cityview .tag', { timeout: 25000 }).catch(() => problems.push('[pc] Stadt ohne Namensschilder'))
await page.waitForTimeout(1500)
await shot(page, 'pc-city')
await checkOverlap(page, 'pc Stadt 3D'); await checkCovered(page, 'pc Stadt 3D')
await page.click('.cityview .cam .wint').catch(() => problems.push('[pc] Winterknopf in der Stadt fehlt'))
await page.waitForTimeout(500)
await shot(page, 'pc-winter')
await checkOverlap(page, 'pc Winterkarte'); await checkCovered(page, 'pc Winterkarte')
await page.click('.cityview .wcard .x').catch(() => {})
await page.click('.viewswitch [data-view=galaxie]').catch(() => {})
await page.waitForTimeout(900)
await shot(page, 'pc-galaxy')
await checkOverlap(page, 'pc Galaxie'); await checkCovered(page, 'pc Galaxie')
await page.click('.viewswitch [data-view=system]').catch(() => {})
await page.waitForTimeout(400)
await page.click('.tb.towerbtn').catch(() => {})
await page.waitForTimeout(800)
await shot(page, 'pc-tower')
await page.click('.modal .close').catch(() => {})

const MOBILE = [[390, 844], [360, 780], [430, 932]]
const mp = await browser.newPage({ locale: 'de-DE', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
await mp.addInitScript(() => { localStorage.setItem('km-3d', '0'); localStorage.setItem('km-3dmap', '0'); localStorage.setItem('km-story-seen', '999'); localStorage.setItem('km-expert', '1'); if (!localStorage.getItem('km-lang')) localStorage.setItem('km-lang', 'de'); localStorage.setItem('km-winter', '1'); localStorage.setItem('km-winter-lights', '12') })
await join(mp)
for (const [w, h] of MOBILE) {
  await mp.setViewportSize({ width: w, height: h })
  await mp.waitForTimeout(500)
  const r = await checkTop(mp, `handy ${w}`)
  console.log(`[handy ${w}x${h}] Leiste ${r.overflow ? 'ZU BREIT' : 'passt'} (${r.h}px)`)
  await shot(mp, `handy-${w}`)
  await checkOverlap(mp, `handy ${w} Karte`)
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
  await checkOverlap(mp, `handy Tab ${t}`)
  await mp.$eval('aside.base', (el) => { el.scrollTop = el.scrollHeight / 2 }).catch(() => {})
  await mp.waitForTimeout(200)
  await checkOverlap(mp, `handy Tab ${t} gescrollt`)
}
// Großes Fenster einklappen, sonst liegt es über Stadt und Ansichtswahl
await mp.click('.sizehandle .szbtn.shrink', { timeout: 5000 }).catch(() => {})
await mp.waitForTimeout(400)
await mp.click('.viewswitch [data-view=stadt]').catch(() => {})
await mp.waitForSelector('.cityview .cam .dim', { timeout: 15000 }).catch(() => {})
await mp.waitForTimeout(800)
await shot(mp, 'handy-city')
await checkOverlap(mp, 'handy Stadt 2D')
await mp.$eval('.cityview .cam .dim', (el) => el.click()).catch(() => {})
await mp.waitForSelector('.cityview .iso canvas', { timeout: 20000 }).catch(() => problems.push('[handy] 3D-Stadt startet nicht'))
await mp.waitForTimeout(4000)
await shot(mp, 'handy-city3d')
await checkOverlap(mp, 'handy Stadt 3D')
await mp.$eval('.cityview .cam .wint', (el) => el.click()).catch(() => problems.push('[handy] Winterknopf in der Stadt fehlt'))
await mp.waitForTimeout(500)
await shot(mp, 'handy-winter')
await checkOverlap(mp, 'handy Winterkarte')
await mp.$eval('.cityview .wcard .x', (el) => el.click()).catch(() => {})
await mp.$eval('.cityview .cam .dim', (el) => el.click()).catch(() => {})
await mp.click('.viewswitch [data-view=galaxie]').catch(() => {})
await mp.waitForTimeout(800)
await shot(mp, 'handy-galaxy')
await checkOverlap(mp, 'handy Galaxie')
await mp.click('.viewswitch [data-view=system]').catch(() => {})
await mp.setViewportSize({ width: 844, height: 390 })
await mp.waitForTimeout(600)
const rq = await checkTop(mp, 'quer')
console.log(`[quer 844x390] Leiste ${rq.overflow ? 'ZU BREIT' : 'passt'} (${rq.h}px)`)
await shot(mp, 'quer')
await checkOverlap(mp, 'quer Karte')
await mp.$eval('aside.base', (el) => { el.scrollTop = 300 }).catch(() => {})
await mp.waitForTimeout(200)
await checkOverlap(mp, 'quer gescrollt')
await shot(mp, 'quer-scroll')

// Texte ohne Übersetzung, die während des Rundgangs angezeigt wurden
if (LANG !== 'de') {
  const miss = [...new Set([...(await page.evaluate(() => window.__i18nMiss?.() ?? [])), ...(await mp.evaluate(() => window.__i18nMiss?.() ?? []))])]
  writeFileSync(`test-output/i18n-miss-${LANG}.txt`, miss.join('\n'))
  console.log(`${miss.length} angezeigte Texte ohne Übersetzung (${LANG}) → test-output/i18n-miss-${LANG}.txt`)
}
await browser.close()
console.log(problems.length ? `\nDesign-Probleme:\n${problems.join('\n')}` : '\nDesign-Check ohne Befund')
process.exit(0)
