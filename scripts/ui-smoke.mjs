// UI-Rauchtest mit Headless-Chromium gegen Vite (Modus emu) + Emulatoren.
// Macht Screenshots nach test-output/ und meldet Konsolenfehler.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const APP_URL = 'http://localhost:5173/'
mkdirSync('test-output', { recursive: true })

// Admin-SDK (nur Emulator), um Spielstände vorzubereiten und Zeit vorzuspulen
const requireFn = createRequire(new URL('../functions/package.json', import.meta.url))
requireFn('firebase-admin/app').initializeApp({ projectId: 'kolossmark' })
const adb = requireFn('firebase-admin/firestore').getFirestore()

// Neue Funktionen vorwärmen: Der Emulator startet Worker sonst erst mitten im Test, was unter Last scheitern kann
for (const fn of ['towerFight', 'claimTowerSold']) await fetch(`http://127.0.0.1:5001/kolossmark/europe-west3/${fn}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"data":{}}' }).catch(() => {})
const browser = await chromium.launch()
const errors = []
// Screenshots sind Belege, keine Prüfung: im langsamen Software-Browser nicht abbrechen
/** Auf dem Handy darf kein Fenster seitwärts scrollen oder über den Rand ragen. */
async function overflowCheck(page, label) {
  const bad = await page.evaluate(() => {
    const vw = window.innerWidth, out = []
    if (document.documentElement.scrollWidth > vw + 1) out.push('Seite scrollt seitwärts (' + document.documentElement.scrollWidth + ' > ' + vw + ')')
    for (const el of document.querySelectorAll('.modal, .mg, .panel, aside.base, .legal, .acc, .wrap .panel, .overlay > div')) {
      const r = el.getBoundingClientRect()
      if (!r.width || getComputedStyle(el).visibility === 'hidden') continue
      const nm = (el.className && el.className.toString().trim().split(/\s+/).slice(0, 2).join('.')) || el.tagName
      if (r.right > vw + 1 || r.left < -1) out.push('.' + nm + ' ragt über den Rand')
      else if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'hidden') {
        const culprits = [...el.querySelectorAll('*')].filter((c) => c.getBoundingClientRect().right > r.right - 1 && c.getBoundingClientRect().width > 0).slice(0, 3).map((c) => c.tagName.toLowerCase() + '.' + String(c.className).trim().split(/\s+/).slice(0, 2).join('.') + ' (' + Math.round(c.getBoundingClientRect().right - r.right) + ')')
        out.push('.' + nm + ' scrollt seitwärts (' + el.scrollWidth + ' > ' + el.clientWidth + ') durch ' + culprits.join(', '))
      }
    }
    return [...new Set(out)].slice(0, 4)
  }).catch(() => [])
  for (const b of bad) errors.push('[Handy] ' + label + ': ' + b)
}
const shot = async (page, name) => {
  await page.screenshot({ path: `test-output/${name}.png`, timeout: 60000 }).catch((e) => console.log(`[shot] ${name} übersprungen: ${e.message.split('\n')[0]}`))
  const vp = page.viewportSize()
  if (vp && vp.width <= 900) await overflowCheck(page, name)
}

async function joinGame(page, tag) {
  // Firestore-WebChannel: abgelaufene Sitzung meldet 400, das SDK verbindet sich selbst neu
  let chan400 = 0
  page.on('console', (m) => { if (m.type() !== 'error') return; if (chan400 > 0 && m.text().includes('status of 400')) { chan400--; return } errors.push(`[${tag}] ${m.text()}`) })
  page.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`))
  page.on('response', (r) => { if (r.status() !== 400) return; console.log(`[${tag}] 400: ${r.url().slice(0, 160)}`); if (/Firestore\/(Write|Listen)\/channel/.test(r.url())) chan400++ })
  await page.goto(APP_URL)
  await page.waitForSelector('form.card')
  const rnd = Math.random().toString(36).slice(2, 7)
  await page.click('text=Neues Konto erstellen')
  await page.fill('input[type=email]', `ui${rnd}@test.de`)
  await page.fill('input[type=password]', 'geheim123')
  await page.check('input[data-testid=agree]')
  await page.click('button[type=submit]')
  await page.waitForSelector('text=Koloss erwecken', { timeout: 30000 })
  await page.fill('input[placeholder="Dein Kommandantenname"]', `Pilot${rnd}`)
  await page.fill('input[placeholder="Name deines Kolosses"]', 'Sternwal')
  await page.click('button[type=submit]')
  await page.waitForSelector('aside.base', { timeout: 30000 })
  await page.waitForSelector('.lockcard.alpha .go', { timeout: 30000 })
  await shot(page, `${tag}-0-alpha`)
  await page.click('.lockcard.alpha .go')
  // Pflicht-Einführung: kein Beenden-Knopf, bis zum Ende durchklicken
  page.tutorialSkippable = await page.locator('.tut .skip').count()
  for (let i = 0; i < 20 && await page.locator('.tut .card').count(); i++) {
    if (i === 4 && tag === 'desktop') await shot(page, 'desktop-t1-tutorial')
    await page.click('.tut .next, .tut .pass'); await page.waitForTimeout(250)
  }
  const snap = await adb.collection('players').where('name', '==', `Pilot${rnd}`).get()
  page.creds = { email: `ui${rnd}@test.de`, password: 'geheim123' }
  return snap.docs[0].id
}

/** Klickt die Karte ab, bis ein fremder Koloss mit Angriffs-Panel ausgewählt ist. */
async function selectTarget(page, wide = false) {
  const box = await page.locator('.wrap > canvas').boundingBox()
  // Die Wale ziehen mit der Uhrzeit weiter: erst rechts suchen, dann auch den linken Rand (Basis ist zu)
  const xs = []; for (let x = 0.3; x < 0.98; x += 0.04) xs.push(x); if (wide) for (let x = 0.04; x < 0.3; x += 0.04) xs.push(x)
  for (const x of xs) {
    for (let y = 0.15; y < 0.95; y += 0.04) {
      // Nur dort tippen, wo wirklich die Karte oben liegt (sonst trifft der Test Knöpfe in Basis oder Leisten, z. B. „Beitreten“)
      const px = box.x + box.width * x, py = box.y + box.height * y
      if (!(await page.evaluate(([a, b]) => { const e = document.elementFromPoint(a, b); return !!e && e.matches('.wrap > canvas') }, [px, py]))) continue
      await page.mouse.click(box.x + box.width * x, box.y + box.height * y)
      // Sprungtor getroffen: Vorrh-12 wieder schließen und weitersuchen
      if (await page.locator('.vorrh').count()) { await page.click('.vorrh .back'); await page.waitForSelector('.vorrh', { state: 'detached', timeout: 5000 }).catch(() => {}); continue }
      // Nur Ziele, die man auch angreifen kann (Uralte ohne passendes Kolossherz zeigen keine Schiffsauswahl)
      if (await page.locator('.attack .pct').count()) {
        // Vorrh-12 lädt als eigener Baustein nach und kann sich verspätet öffnen: dann schließen und weitersuchen
        await page.waitForTimeout(500)
        if (await page.locator('.vorrh').count()) { await page.click('.vorrh .back'); await page.waitForSelector('.vorrh', { state: 'detached', timeout: 5000 }).catch(() => {}); continue }
        return true
      }
    }
  }
  return false
}

async function desktop() {
  const page = await browser.newPage({ locale: 'de-DE', viewport: { width: 1366, height: 800 } })
  // Headless rendert WebGL in Software – 3D nur gezielt prüfen
  await page.addInitScript(() => { if (!sessionStorage.getItem('km-init')) { localStorage.setItem('km-3d', '0'); localStorage.setItem('km-3dmap', '0'); localStorage.setItem('km-story-seen', '999'); localStorage.setItem('km-notify-asked', '1'); localStorage.setItem('km-install-asked', '1'); sessionStorage.setItem('km-init', '1') } })
  const uid = await joinGame(page, 'desktop')
  await page.waitForTimeout(1000)
  await shot(page, 'desktop-1-game')
  console.log(`[desktop] Einführung überspringbar: ${page.tutorialSkippable > 0}`)
  // Mission 1 sichtbar
  await page.waitForSelector('.mt .cur strong', { timeout: 30000 })
  console.log(`[desktop] Mission: ${(await page.textContent('.mt .cur strong'))?.trim()}`)
  await page.click('.mt .show')
  await page.waitForTimeout(400)
  await shot(page, 'desktop-m1-mission')
  // Zeigepfeil der Einweisung: Die gesuchte Karte leuchtet in der Bauliste
  const goalOk = await page.waitForSelector('.blist li.tut-goal[data-b=erzbohrer] .tut-tag', { timeout: 5000 }).then(() => true, () => false)
  console.log(`[desktop] Zeigepfeil auf Erzbohrer: ${goalOk}`)
  if (!goalOk) errors.push('[desktop] Zeigepfeil der Einweisung fehlt')
  // Ausbau mit Animation (erfüllt zugleich die Tutorial-Aufgabe)
  await page.click('aside.base .blist li[data-b=erzbohrer] button')
  await page.waitForSelector('.blist li.launch', { timeout: 60000 }).catch(async (e) => { console.log('[desktop] Baufehler:', await page.locator('aside.base .err').allTextContents()); await shot(page, 'desktop-buildfail'); throw e })
  // Die Bauleiste muss sofort mit der Antwort erscheinen (ohne Neuladen)
  const barNow = await page.waitForSelector('aside.base .queue', { timeout: 1500 }).then(() => true, () => false)
  console.log(`[desktop] Bauleiste sofort sichtbar: ${barNow}`)
  const tickOk = await page.locator('.ticker').count()
  console.log(`[desktop] Ereignis-Ticker: ${tickOk > 0}`)
  if (!tickOk) errors.push('[desktop] Ticker fehlt')
  // Ruhiger Start: Neulinge sehen zuerst nur wenige Bereiche
  const startTabs = await page.locator('nav.tabs button').count()
  console.log(`[desktop] Einsteiger-Tabs: ${startTabs}`)
  if (startTabs > 2) errors.push(`[desktop] Einsteigeransicht zeigt ${startTabs} Tabs`)
  await shot(page, 'desktop-1e-einsteiger')
  await page.click('button.morebtn').catch(() => {})
  await page.click('button[title="Alles anzeigen"]')
  await page.waitForTimeout(400)
  const allTabs = await page.locator('nav.tabs button').count()
  console.log(`[desktop] Volle Ansicht: ${allTabs} Tabs`)
  if (allTabs !== 7) errors.push('[desktop] Volle Ansicht zeigt nicht alle Tabs')
  if (!barNow) throw new Error('Bauleiste erscheint nicht direkt nach dem Bauen')
  await page.waitForTimeout(500)
  await shot(page, 'desktop-1b-build-anim')
  await page.waitForSelector('.cview', { timeout: 5000 })
  await page.waitForTimeout(400)
  await page.locator('.cview').screenshot({ path: 'test-output/desktop-city.png' })
  // Gebäude in der Stadtansicht antippen → Karte in der Liste markiert
  const cv = await page.locator('.cview').boundingBox()
  await page.mouse.click(cv.x + cv.width * 0.47, cv.y + cv.height * 0.5)
  const pickedOk = await page.waitForSelector('.blist li.picked[data-b="nervenzentrum"]', { timeout: 3000 }).then(() => true, () => false)
  console.log(`[desktop] Stadtansicht antippbar: ${pickedOk}`)
  // Im Headless-Browser rendert WebGL in Software und bremst alles aus – Rest des Tests in 2D
  // Minispiel öffnen und kurz spielen
  await page.click('button.tb.game')
  await page.waitForSelector('.mg .go', { timeout: 5000 })
  await page.waitForTimeout(600)
  await shot(page, 'desktop-1d-minigame')
  await page.click('.mg .x')
  await page.waitForSelector('.mg', { state: 'detached', timeout: 3000 })
  await page.waitForTimeout(1800)
  await shot(page, 'desktop-1c-scaffold')
  // Mission erfüllen (Bau vorspulen) und Belohnung abholen
  await adb.doc(`players/${uid}`).update({ 'queue.finishAt': Date.now() - 1000 })
  await page.waitForSelector('.mt .claim', { timeout: 30000 })
  await shot(page, 'desktop-m2-ready')
  await page.click('.mt .claim')
  const claimedOk = await page.waitForSelector('text=Mission erfüllt', { timeout: 40000 }).then(() => true, () => false)
  if (!claimedOk) { await shot(page, 'desktop-fail-claim'); throw new Error('Mission nicht eingelöst: ' + ((await page.textContent('.mt').catch(() => '')) ?? '').slice(0, 300)) }
  await page.waitForTimeout(600)
  await shot(page, 'desktop-m3-claimed')
  console.log(`[desktop] Nächste Mission: ${(await page.textContent('.mt .cur strong'))?.trim()}`)
  // Leerensturm: Kartenvorschau vorspulen, bis der Sturm tobt
  const cbox = await page.locator('.wrap > canvas').boundingBox()
  await page.mouse.move(cbox.x + cbox.width * 0.6, cbox.y + cbox.height * 0.5)
  for (let i = 0; i < 9; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(60) }
  await page.selectOption('.top select', '3600')
  await page.waitForSelector('.stormchip.active', { timeout: 40000 })
  await page.selectOption('.top select', '60')
  await page.waitForTimeout(2500)
  await shot(page, 'desktop-s1-storm')
  console.log(`[desktop] Sturm: ${(await page.textContent('.stormchip'))?.trim()}`)
  await page.selectOption('.top select', '1')
  await page.waitForTimeout(500)

  await adb.doc(`players/${uid}`).update({
    'buildings.werft': 3, 'buildings.genlabor': 2, 'genes.stoffwechsel': 2, 'genes.panzerhaut': 1,
    // Seit v0.100 verlangen Gene Gebäude (Voraussetzungen): Bergbau-Zweig freischalten
    'buildings.erzbohrer': 8, 'buildings.kristallsieb': 6, 'buildings.plasmazapfer': 5, 'buildings.lager': 4,
    ships: { jaeger: 150, frachter: 8, lanze: 10 },
    res: { erz: 40000, kristall: 30000, plasma: 10000 }, lastUpdate: Date.now(),
  })
  // Genom
  await page.click('[data-tab=genom]')
  await page.waitForTimeout(600)
  // Erstes erforschbares Gen (seit v0.100 sind manche Gene durch Voraussetzungen gesperrt)
  await page.locator('.glist li button:not([disabled])').first().click()
  await page.waitForSelector('.genome .queue', { timeout: 30000 })
  await page.waitForTimeout(800)
  await shot(page, 'desktop-g1-genome')

  await page.click('[data-tab=werft]')
  await page.waitForTimeout(800)
  await page.locator('.ulist li').first().locator('input').fill('5')
  await page.locator('.ulist li').first().locator('button:has-text("Züchten")').click()
  await page.waitForSelector('.queue', { timeout: 30000 })
  await shot(page, 'desktop-2-werft')

  await page.click('button[title="Basis"]')
  await page.mouse.wheel(0, 600)
  await page.waitForTimeout(400)
  let found = await selectTarget(page, true)
  // Je nach Uhrzeit steht kein passender wilder Wal im Bild: Taste W wählt den nächsten (wie „Raubzug“-Missionen)
  if (!found) {
    await page.focus('.wrap > canvas').catch(() => {})
    await page.keyboard.press('w')
    found = await page.waitForSelector('.attack .pct', { timeout: 4000 }).then(() => true, () => false)
  }
  console.log(`[desktop] Ziel auswählbar: ${found}`)
  // Vorrh-12 lädt nach und kann sich nach einem Treffer auf das Sprungtor verspätet öffnen: schließen und Ziel per Taste W neu wählen
  await page.waitForTimeout(1200)
  if (await page.locator('.vorrh').count()) {
    await page.click('.vorrh .back').catch(() => {})
    await page.waitForSelector('.vorrh', { state: 'detached', timeout: 5000 }).catch(() => {})
    if (!(await page.locator('.attack .pct').count())) { await page.focus('.wrap > canvas').catch(() => {}); await page.keyboard.press('w'); found = await page.waitForSelector('.attack .pct', { timeout: 4000 }).then(() => true, () => false) }
  }
  if (!found) throw new Error('Kein angreifbares Ziel gefunden')
  await page.click('text=Alle Schiffe')
  await page.waitForTimeout(300)
  await shot(page, 'desktop-3-attack')
  await page.click('text=⚔ Angriff starten')
  await page.waitForSelector('text=Flotte gestartet', { timeout: 30000 })
  await page.waitForSelector('.panel', { state: 'detached', timeout: 5000 })
  console.log('[desktop] Zielfenster nach Start geschlossen: true')
  await page.waitForTimeout(1200)
  await shot(page, 'desktop-4-fleet')

  // Ankunft vorspulen: Client erkennt fällige Flotte und ruft sync auf
  const fl = await adb.collection('fleets').where('owner', '==', uid).get()
  const past = Date.now() - 1000
  await fl.docs[0].ref.update({ arriveAt: past, nextAt: past })
  // „Basis“ schaltet um: nur öffnen, wenn die Leiste zu ist (sonst klappt der Klick sie zu)
  if (!(await page.locator('nav.tabs').isVisible().catch(() => false))) await page.click('button[title="Basis"]')
  await page.click('nav.tabs >> text=Berichte')
  await page.waitForSelector('.rlist li', { timeout: 20000 })
  await shot(page, 'desktop-5-reports')
  await page.click('.rlist li')
  await page.waitForTimeout(900)
  await shot(page, 'desktop-6a-replay-intro')
  await page.waitForTimeout(1900)
  await shot(page, 'desktop-6-replay')
  await page.waitForTimeout(2500)
  await shot(page, 'desktop-6b-replay-fight')
  console.log(`[desktop] Kampf in 3D: ${await page.locator('.stage canvas.c3d').isVisible().catch(() => false)}`)
  if (!(await page.locator('.modal .acts .res').count())) await page.click('.stage .skip', { timeout: 20000, force: true }).catch(() => {})   // Software-GL im Test ist langsam: ohne force wartet der Klick auf ruhige Frames
  await page.waitForSelector('.modal .acts .res', { timeout: 40000 })
  await page.waitForTimeout(800)
  await shot(page, 'desktop-7-replay-end')
  console.log(`[desktop] Kampfergebnis: ${await page.textContent('.modal .acts .res')}`)
  await page.click('.modal .x')
  await page.click('nav.tabs >> text=Flotten')
  await page.waitForTimeout(500)
  await shot(page, 'desktop-8-fleets')

  // Herde gründen und chatten
  await page.click('nav.tabs >> text=Herde')
  await page.fill('input[placeholder="Name (3–24 Zeichen)"]', `Sternbund ${uid.slice(0, 4)}`)
  await page.fill('input.tag', `S${uid.slice(0, 3).toUpperCase().replace(/[^A-Z0-9]/g, 'X')}`)
  await page.fill('textarea', 'Wir schwimmen zusammen.')
  await page.click('button:has-text("Gründen")')
  await page.waitForSelector('.reso', { timeout: 30000 })
  await page.fill('.chat input', 'Hallo Herde, Angriff um 20 Uhr!')
  await page.click('.chat button')
  await page.waitForSelector('.chat .m.mine', { timeout: 30000 })
  await page.waitForTimeout(500)
  await shot(page, 'desktop-9-herd')
  console.log(`[desktop] Herde: ${(await page.textContent('.herd h3'))?.trim()}`)
  // Herdenschatz: kleine Spende
  await page.fill('form.donate label:first-child input', '50')
  await page.click('form.donate button')
  await page.waitForSelector('.treasury b:text-is("50")', { timeout: 30000 })
  await page.locator('.plist').scrollIntoViewIfNeeded()
  await shot(page, 'desktop-9b-herd-projects')
  console.log(`[desktop] Herdenschatz: ${(await page.textContent('.treasury'))?.trim()}`)

  // Community-Tafel
  await page.click('button[title="Feedback & Ideen"]')
  await page.click('text=＋ Neuer Beitrag')
  await page.fill('.form input[placeholder="Kurzer Titel"]', 'Kolosse sollen singen')
  await page.fill('.form textarea', 'Ein Gesang, der Verbündete herbeiruft. Wäre episch!')
  await page.click('.form button.primary')
  await page.waitForSelector('text=Danke! Dein Beitrag', { timeout: 30000 })
  await page.waitForSelector('.list li', { timeout: 30000 })
  await shot(page, 'desktop-10-community')
  await page.click('text=🗺 Roadmap')
  await shot(page, 'desktop-11-roadmap')
  await page.click('.modal .x')

  // Einweisung abschließen (Admin-SDK) und Tagesmissionen ansehen
  await adb.doc(`players/${uid}`).update({ quests: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'e10'] })
  // Nach der Einweisung stecken die Missionen hinter dem Knopf „Missionen“
  await page.waitForSelector('.tb.missionbtn', { timeout: 30000 })
  await page.click('.tb.missionbtn')
  await page.waitForSelector('.mt .daily .dq', { timeout: 5000 })
  await shot(page, 'desktop-13-daily')
  console.log(`[desktop] Tagesmissionen: ${await page.locator('.mt .dq').count()}`)
  const rufOk = await page.locator('.mt .ruf').count()
  console.log(`[desktop] Sternenruf sichtbar: ${rufOk > 0}`)
  if (!rufOk) errors.push('[desktop] Sternenruf fehlt')
  else await page.locator('.mt .ruf').screenshot({ path: 'test-output/desktop-ruf.png' }).catch(() => {})
  // Saison (Endspiel ab Kolossherz 8)
  {
    const pre = (await adb.doc(`players/${uid}`).get()).data()
    await adb.doc(`players/${uid}`).update({ 'buildings.nervenzentrum': 9, lastUpdate: Date.now() })
    const sOk = await page.waitForSelector('.mt .season', { timeout: 8000 }).then(() => true, () => false)
    console.log(`[desktop] Saison sichtbar: ${sOk}`)
    if (!sOk) errors.push('[desktop] Saison fehlt')
    else { await page.locator('.mt .season').scrollIntoViewIfNeeded().catch(() => {}); await page.locator('.mt .season').screenshot({ path: 'test-output/desktop-season.png' }).catch(() => {}) }
    await adb.doc(`players/${uid}`).update({ 'buildings.nervenzentrum': pre.buildings.nervenzentrum, lastUpdate: Date.now() })
  }
  await page.click('.tb.missionbtn')

  // Schutz
  await page.click('button.protbtn')
  await page.waitForSelector('text=Schutz deines Kolosses', { timeout: 5000 })
  await shot(page, 'desktop-15-protection')
  await page.click('.modal .x')

  // Rangliste
  await page.click('button[title="Ranglisten"]')
  await page.waitForSelector('text=Ranglisten · Seraph-7', { timeout: 5000 })
  await shot(page, 'desktop-14-ranking')
  // Rivalen (KI) stehen in der Spielerliste, sobald es eine Wertung gibt
  if (await page.locator('.modal.rank .plist').count()) {
    const riv = await page.locator('.modal.rank .plist li.rival, .modal.rank .pod.rival').count()
    console.log(`[desktop] Rivalen in der Rangliste: ${riv}`)
    if (!riv) errors.push('[desktop] Rangliste zeigt keine Rivalen')
  }
  await page.click('.modal .x')

  // Zweites Gerät mit demselben Konto: erstes Gerät wird gesperrt
  const ctx2 = await browser.newContext({ locale: 'de-DE', viewport: { width: 390, height: 844 } })
  const p2 = await ctx2.newPage()
  await p2.goto(APP_URL)
  await p2.waitForSelector('form.card')
  await p2.fill('input[type=email]', page.creds.email)
  await p2.fill('input[type=password]', page.creds.password)
  await p2.click('button[type=submit]')
  await p2.waitForSelector('aside.base', { timeout: 30000 })
  await page.waitForSelector('text=Auf anderem Gerät aktiv', { timeout: 30000 })
  await shot(page, 'desktop-12-other-device')
  console.log('[desktop] Gerätewechsel erkannt: true')
  await page.click('text=Hier weiterspielen')
  await p2.waitForSelector('text=Auf anderem Gerät aktiv', { timeout: 30000 })
  console.log('[desktop] Zurückholen funktioniert: true')
  // Ehrentitel
  await page.click('button.morebtn').catch(() => {})
  await page.click('button.titlesbtn').catch((e) => errors.push(`[desktop] Ehrentitel-Knopf: ${e.message}`))
  const tOk = await page.waitForSelector('.modal li', { timeout: 25000 }).then(() => true, () => false)
  console.log(`[desktop] Ehrentitel: ${tOk}`)
  if (!tOk) errors.push('[desktop] Ehrentitel öffnen nicht')
  await shot(page, 'desktop-titles')
  await page.keyboard.press('Escape').catch(() => {})
  await page.mouse.click(5, 790)
  await page.waitForTimeout(300)
  // Mentoren
  await page.click('button.morebtn').catch(() => {})
  await page.click('button.mentorbtn').catch((e) => errors.push(`[desktop] Mentor-Knopf: ${e.message}`))
  const mOk = await page.waitForSelector('.modal section', { timeout: 8000 }).then(() => true, () => false)
  console.log(`[desktop] Mentoren: ${mOk}`)
  if (!mOk) errors.push('[desktop] Mentoren öffnen nicht')
  await shot(page, 'desktop-mentor')
  await page.mouse.click(5, 790)
  await page.waitForTimeout(300)
  // Leerenturm: öffnen, eine Etage angreifen, Ergebnis sehen
  await adb.doc(`players/${uid}`).update({ 'ships.jaeger': 40, 'ships.lanze': 4, lastUpdate: Date.now() })
  await page.waitForTimeout(800)
  await page.click('.tb.towerbtn').catch((e) => errors.push(`[desktop] Turm-Knopf: ${e.message}`))
  const twOk = await page.waitForSelector('.modal.tower .floor', { timeout: 20000 }).then(() => true, () => false)
  console.log(`[desktop] Leerenturm: ${twOk}`)
  if (!twOk) errors.push('[desktop] Leerenturm öffnet nicht')
  await shot(page, 'desktop-tower')
  await page.click('.modal.tower .actions button.primary').catch((e) => errors.push(`[desktop] Turm-Angriff: ${e.message}`))
  // Der Functions-Emulator startet für neue Funktionen manchmal keinen Worker – dann einmal neu versuchen
  let twRes = await page.waitForSelector('.modal.tower .result', { timeout: 45000 }).then(() => true, () => false)
  if (!twRes) {
    console.log('[desktop] Turmkampf: zweiter Versuch, Meldung:', await page.locator('.modal.tower .err').allTextContents())
    await page.click('.modal.tower .actions button.primary').catch(() => {})
    twRes = await page.waitForSelector('.modal.tower .result', { timeout: 45000 }).then(() => true, () => false)
  }
  console.log(`[desktop] Turmkampf-Ergebnis: ${twRes}`)
  if (!twRes) errors.push('[desktop] Turmkampf ohne Ergebnis')
  await shot(page, 'desktop-tower-result')
  await page.click('.modal.tower .close').catch(() => {})
  await page.waitForTimeout(300)
  // Vorrh-12 hinter dem Sprungtor
  await page.click('.tb.gate', { timeout: 10000, noWaitAfter: true }).catch(() => page.$eval('.tb.gate', (el) => el.click()))
  const vOk = await page.waitForSelector('.vorrh canvas', { timeout: 10000 }).then(() => true, () => false)
  console.log(`[desktop] Vorrh-12 geöffnet: ${vOk}`)
  if (!vOk) errors.push('[desktop] Vorrh-12 öffnet nicht')
  await page.waitForTimeout(1200)
  await shot(page, 'desktop-vorrh')
  await page.click('.vorrh .back').catch(() => {})
  await page.waitForTimeout(400)
  // Sternenfahrer-Technik: hintere Reihe in der Stadtansicht und Replikator im Handel
  await adb.doc(`players/${uid}`).update({ 'buildings.nervenzentrum': 5, 'buildings.replikator': 3, 'buildings.warpkern': 2, 'buildings.traktor': 1, 'buildings.subraum': 1, 'buildings.deflektor': 2, 'buildings.tresor': 3, 'buildings.holokammer': 1, lastUpdate: Date.now() })
  await page.waitForTimeout(1500)
  await page.locator('.cview').screenshot({ path: 'test-output/desktop-city-tech.png' }).catch((e) => console.log('[desktop] Technik-Stadt fehlt', e.message))
  await page.click('[data-tab=handel]', { timeout: 8000 }).catch(async () => { console.log('[desktop] Handel-Tab per DOM-Klick (Browser rendert langsam)'); await page.$eval('[data-tab=handel]', (el) => el.click()).catch(() => {}) })
  await page.waitForTimeout(800)
  let repOk = await page.waitForSelector('.rep .go', { timeout: 10000 }).then(() => true, () => false)
  for (let i = 0; i < 2 && !repOk; i++) {
    await page.$eval('[data-tab=handel]', (el) => el.click()).catch(() => {})
    repOk = await page.waitForSelector('.rep .go', { timeout: 15000 }).then(() => true, () => false)
  }
  console.log(`[desktop] Replikator sichtbar: ${repOk}`)
  if (!repOk) errors.push('[desktop] Replikator fehlt')
  await page.locator('.rep').screenshot({ path: 'test-output/desktop-replikator.png' }).catch(() => {})
  // Kommandanten: ab Kolossherz 5 in der Werft, der erste ist kostenlos
  await page.$eval('[data-tab=werft]', (el) => el.click()).catch(() => {})
  await page.waitForTimeout(600)
  await page.$eval('.seg [data-view=heroes]', (el) => el.click()).catch((e) => errors.push('[desktop] Kommandanten-Knopf: ' + e.message.split('\n')[0]))
  const heroOk = await page.waitForSelector('.heroes .hlist li', { timeout: 25000 }).then(() => true, () => false)
  if (heroOk) {
    await page.$eval('.heroes .hlist li .rec', (el) => el.click()).catch(() => {})
    let recOk = await page.waitForSelector('.heroes .hlist li.own', { timeout: 20000 }).then(() => true, () => false)
    // Der Functions-Emulator startet für neue Funktionen manchmal keinen Worker: einmal neu versuchen
    // Bis zu drei weitere Versuche: der Emulator braucht manchmal mehrere Anläufe, bis er die neue Funktion lädt
    for (let k = 0; k < 3 && !recOk; k++) { await page.$eval('.heroes .hlist li .rec', (el) => el.click()).catch(() => {}); recOk = await page.waitForSelector('.heroes .hlist li.own', { timeout: 40000 }).then(() => true, () => false) }
    console.log(`[desktop] Kommandant angeworben: ${recOk}`)
    if (!recOk) errors.push('[desktop] Kommandant lässt sich nicht anwerben')
    await page.locator('.heroes').screenshot({ path: 'test-output/desktop-heroes.png' }).catch(() => {})
  } else errors.push('[desktop] Kommandanten fehlen')
  // 3D-Stadtansicht zum Schluss (im Headless-Browser langsam, daher zuletzt)
  if (!(await page.locator('.viewwrap .c3d').count())) await page.click('.viewwrap .dim', { timeout: 8000 }).catch(() => page.$eval('.viewwrap .dim', (el) => el.click()).catch(() => {}))
  const has3d = await page.waitForSelector('.c3d canvas', { timeout: 20000 }).then(() => true, () => false)
  console.log(`[desktop] 3D-Stadtansicht: ${has3d}`)
  await page.waitForTimeout(2500)
  if (has3d) await page.locator('.viewwrap').screenshot({ path: 'test-output/desktop-city3d.png' })
  await page.click('.mapmode', { timeout: 10000 }).catch(() => page.$eval('.mapmode', (el) => el.click()))
  const map3d = await page.waitForSelector('.map3d canvas', { timeout: 20000 }).then(() => true, () => false)
  console.log(`[desktop] 3D-Karte: ${map3d}`)
  await page.waitForTimeout(3000)
  await shot(page, 'desktop-map3d')
  await page.click('.mapmode').catch(() => {})
  // Stadt als Hauptansicht (3D): Namensschilder, Gebäude-Karte, Leerenturm im Stadtbild
  await page.click('text=Hier weiterspielen', { timeout: 6000 }).catch(() => {})
  await ctx2.close().catch(() => {})
  await page.click('.viewswitch [data-view=stadt]')
  const cityOk = await page.waitForSelector('.cityview', { timeout: 8000 }).then(() => true, () => false)
  if (!cityOk) errors.push('[desktop] Stadtansicht fehlt')
  // 3D-Stadt nur einschalten, wenn sie nicht schon läuft (der Startzustand hängt vom gespeicherten 2D/3D-Merker ab)
  // Zustand am Knopf ablesen (zeigt „3D“, solange 2D läuft). Die Leinwand fehlt kurz, während die 3D-Stadt nachlädt (v0.98).
  await page.waitForSelector('.cityview .cam .dim', { timeout: 15000 }).catch(() => {})
  const is2d = async () => /3D/.test(await page.$eval('.cityview .cam .dim', (el) => el.textContent || '').catch(() => ''))
  if (await is2d()) await page.click('.cityview .cam .dim', { timeout: 5000 }).catch(async (e) => { errors.push('[desktop] Stadt-3D-Knopf: ' + e.message.split('\n').slice(0, 6).join(' | ')); await page.$eval('.cityview .cam .dim', (el) => el.click()).catch(() => {}) })
  const tagsOk = await page.waitForSelector('.cityview .tag[data-tag=nervenzentrum]', { timeout: 45000 }).then(() => true, () => false)
  console.log(`[desktop] Stadt 3D mit Namensschildern: ${tagsOk}`)
  if (!tagsOk) errors.push('[desktop] Stadt: keine Namensschilder')
  await page.waitForTimeout(1500)
  await shot(page, 'desktop-city-main')
  for (let i = 0; i < 6; i++) await page.$eval('.cityview .cam button[title=Herauszoomen]', (el) => el.click()).catch(() => {})
  await page.waitForTimeout(2000)
  await shot(page, 'desktop-city-out')
  await page.$eval('.cityview .cam button[title="Zur Mitte"]', (el) => el.click()).catch(() => {})
  await page.waitForTimeout(2000)
  await page.$eval('.cityview .tag[data-tag=nervenzentrum]', (el) => el.click()).catch((e) => errors.push(`[desktop] Stadt-Schild: ${e.message}`))
  const cardOk = await page.waitForSelector('.cityview .card', { timeout: 5000 }).then(() => true, () => false)
  console.log(`[desktop] Gebäude-Karte: ${cardOk}`)
  if (!cardOk) errors.push('[desktop] Stadt: Gebäude-Karte öffnet nicht')
  await page.waitForTimeout(400)
  await shot(page, 'desktop-city-card')
  await page.click('.cityview .card .primary').catch(() => {})
  await page.waitForTimeout(600)
  await shot(page, 'desktop-city-opened')
  const towerTag = await page.waitForSelector('.cityview .tag[data-tag=turm]', { timeout: 8000 }).then(() => true, () => false)
  if (towerTag) {
    await page.$eval('.cityview .tag[data-tag=turm]', (el) => el.click())
    await page.click('.cityview .card .primary').catch(() => {})
    const twCity = await page.waitForSelector('.modal.tower', { timeout: 5000 }).then(() => true, () => false)
    console.log(`[desktop] Leerenturm aus der Stadt: ${twCity}`)
    if (!twCity) errors.push('[desktop] Leerenturm aus der Stadt öffnet nicht')
    await page.click('.modal.tower .close').catch(() => {})
  } else errors.push('[desktop] Stadt: Leerenturm-Schild fehlt')
  // Galaxie
  await page.click('.viewswitch [data-view=galaxie]')
  const galOk = await page.waitForSelector('.galaxy [data-sys=seraph]', { timeout: 8000 }).then(() => true, () => false)
  console.log(`[desktop] Galaxie: ${galOk}`)
  if (!galOk) errors.push('[desktop] Galaxie fehlt')
  await page.waitForTimeout(800)
  await shot(page, 'desktop-galaxy')
  await page.$eval('.galaxy [data-sys=seraph]', (el) => el.click()).catch(() => {})
  const backSys = await page.waitForSelector('.wrap:not(.offmap)', { timeout: 5000 }).then(() => true, () => false)
  if (!backSys) errors.push('[desktop] Galaxie → Seraph-7 öffnet die Karte nicht')
  await ctx2.close().catch(() => {})
  // Tauchgang: Prüfung im Riss (Testkonto)
  {
    const pre = (await adb.doc(`players/${uid}`).get()).data()
    await adb.doc(`players/${uid}`).update({ tester: true, berufung: 'klingenwal', berufungAt: Date.now(), 'buildings.nervenzentrum': Math.max(5, pre.buildings.nervenzentrum), 'ships.jaeger': 700, 'ships.lanze': 120, dive: null, diveDay: null, walzeichen: { stirn: { slot: 'stirn', rarity: 3, pct: 9 }, flanke: { slot: 'flanke', rarity: 1, pct: 4 } }, lastUpdate: Date.now() })
    await page.waitForTimeout(1200)
    await page.click('.viewswitch [data-view=system]').catch(() => {})
    await page.waitForTimeout(1500)
    await shot(page, 'desktop-rift')
    await page.click('.tb.divebtn').catch((e) => errors.push(`[desktop] Tauchgang-Knopf: ${e.message}`))
    const dvOk = await page.waitForSelector('.modal.dive .start .go', { timeout: 15000 }).then(() => true, () => false)
    console.log(`[desktop] Tauchgang-Fenster: ${dvOk}`)
    if (!dvOk) errors.push('[desktop] Tauchgang-Fenster öffnet nicht')
    else {
      await shot(page, 'desktop-dive-lobby')
      await page.click('.modal.dive .start .go')
      // Erster Aufruf: startDive und diveAllies starten im Emulator kalt (dauert dort bis zu einer Minute)
      await page.waitForSelector('.modal.dive .brief', { timeout: 75000 }).catch(() => errors.push('[desktop] Tauchgang: kein Briefing'))
      await shot(page, 'desktop-dive-brief')
      for (let k = 0; k < 3; k++) {
        const go = page.locator('.modal.dive .brief .go')
        if (!(await go.count())) break
        await go.click().catch(() => {})
        await page.waitForTimeout(2500)
      }
      const vd = await page.waitForSelector('.modal.dive .verdict', { timeout: 20000 }).then(() => true, () => false)
      console.log(`[desktop] Tauchgang-Ende: ${vd}`)
      if (!vd) errors.push('[desktop] Tauchgang endet nicht')
      await shot(page, 'desktop-dive-end')
    }
    await page.click('.modal.dive .x').catch(() => {})
    await adb.doc(`players/${uid}`).update({ tester: false, dive: null, diveDay: null, marken: 0, 'buildings.nervenzentrum': pre.buildings.nervenzentrum, ships: pre.ships, lastUpdate: Date.now() })
    await adb.doc(`world/seraph7/colossi/${uid}`).update({ divingUntil: 0 }).catch(() => {})
  }
  await page.close()
}

async function landscape() {
  const page = await browser.newPage({ locale: 'de-DE', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true })
  // Einmalige Nachfragen (Benachrichtigungen, App installieren) würden sonst mitten im Rundgang Fenster öffnen
  await page.addInitScript(() => { localStorage.setItem('km-3d', '0'); localStorage.setItem('km-3dmap', '0'); localStorage.setItem('km-story-seen', '999'); localStorage.setItem('km-expert', '1'); localStorage.setItem('km-notify-asked', '1'); localStorage.setItem('km-install-asked', '1'); })
  await joinGame(page, 'quer')
  await page.waitForTimeout(1500)
  await shot(page, 'quer-1-game')
  // Ziel antippen: Basis macht Platz, Zielfenster rechts
  const box = await page.locator('.wrap > canvas').boundingBox()
  let found = false
  for (let y = 0.2; y < 0.95 && !found; y += 0.06) for (let x = 0.5; x < 0.95 && !found; x += 0.05) {
    await page.mouse.click(box.x + box.width * x, box.y + box.height * y)
    found = (await page.locator('.panel h3').count()) > 0
  }
  await page.waitForTimeout(400)
  await shot(page, 'quer-2-target')
  await page.click('.tb.towerbtn').catch((e) => errors.push(`[quer] Turm-Knopf: ${e.message}`))
  await page.waitForSelector('.modal.tower', { timeout: 8000 }).catch(() => errors.push('[quer] Leerenturm öffnet nicht'))
  await shot(page, 'quer-tower')
  await page.click('.modal.tower .close').catch(() => {})
  console.log(`[quer] Ziel gewählt: ${found}, Basis sichtbar: ${await page.locator('aside.base').count() > 0}`)
  await page.close()
}

async function mobile() {
  const page = await browser.newPage({ locale: 'de-DE', viewport: { width: 390, height: 844 } })
  // Einmalige Nachfragen (Benachrichtigungen, App installieren) würden sonst mitten im Rundgang Fenster öffnen
  await page.addInitScript(() => { localStorage.setItem('km-3d', '0'); localStorage.setItem('km-3dmap', '0'); localStorage.setItem('km-story-seen', '999'); localStorage.setItem('km-expert', '1'); localStorage.setItem('km-notify-asked', '1'); localStorage.setItem('km-install-asked', '1'); })
  const muid = await joinGame(page, 'mobile')
  await page.waitForTimeout(1200)
  await shot(page, 'mobile-1-game')
  await page.evaluate(() => { window.__km_marker = 1 })
  // Obere Leiste darf auf schmalen Handys nicht überlaufen
  for (const w of [390, 360]) {
    await page.setViewportSize({ width: w, height: 800 })
    await page.waitForTimeout(300)
    const fits = await page.$eval('header.top', (h) => h.scrollWidth <= h.clientWidth + 1 && h.getBoundingClientRect().right <= window.innerWidth)
    console.log(`[mobile] Leiste passt bei ${w}px: ${fits}`)
    if (!fits) throw new Error(`Obere Leiste zu breit bei ${w}px`)
  }
  // Angriffsalarm: Mit einer anfliegenden Flotte muss die Leiste weiter passen
  {
    const now0 = Date.now()
    await adb.doc('fleets/uitest-attack').set({ id: 'uitest-attack', owner: 'fremd-uitest', ownerName: 'Angreifer', target: muid, targetKind: 'player', targetName: 'Ziel', ships: { jaeger: 5 }, speed: 300, launchAt: now0 - 60000, arriveAt: now0 + 45 * 60000, point: { x: 100, y: 100 }, status: 'outbound', returnAt: null, loot: null, nextAt: now0 + 45 * 60000, reportId: null, mission: 'attack', participants: ['fremd-uitest', muid] })
    await page.waitForSelector('header.top .alarm', { timeout: 15000 }).catch(() => errors.push('[mobile] Angriffsalarm erscheint nicht'))
    for (const w of [390, 360, 320]) {
      await page.setViewportSize({ width: w, height: 800 })
      await page.waitForTimeout(300)
      const fits = await page.$eval('header.top', (h) => { const r = h.getBoundingClientRect(); return h.scrollWidth <= h.clientWidth + 1 && r.right <= window.innerWidth + 1 && [...h.children].every((c) => c.getBoundingClientRect().right <= r.right + 1) })
      console.log(`[mobile] Leiste mit Alarm passt bei ${w}px: ${fits}`)
      if (!fits && w >= 360) errors.push(`[mobile] Obere Leiste mit Angriffsalarm zu breit bei ${w}px`)
      await shot(page, `mobile-alarm-${w}`)
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await adb.doc('fleets/uitest-attack').delete()
  }
  await page.click('.morebtn')
  await page.waitForSelector('.tbmore.open', { timeout: 3000 })
  await shot(page, 'mobile-1b-menu')
  // Menü mit seinem Knopf schließen: ein Tipp auf die Karte könnte zufällig einen Koloss auswählen
  await page.click('.morebtn')
  await page.waitForSelector('.tbmore.open', { state: 'detached', timeout: 3000 }).catch(() => page.keyboard.press('Escape'))
  await page.setViewportSize({ width: 390, height: 844 })
  await page.click('[data-tab=werft]', { timeout: 15000 }).catch(async (e) => { await page.screenshot({ path: 'test-output/mobile-fail-werft.png' }); throw e })
  await page.waitForTimeout(900)
  await shot(page, 'mobile-2-werft')
  // Tab-Inhalt muss nach dem Antippen sichtbar sein (nicht unter der Stadtansicht versteckt)
  const wbox = await page.locator('.ulist li').first().boundingBox()
  const wVisible = !!wbox && wbox.y < 844 && wbox.y > 0
  console.log(`[mobile] Werft-Inhalt sichtbar: ${wVisible}`)
  if (!wVisible) errors.push('[mobile] Werft-Inhalt nach Tab-Wechsel nicht sichtbar')
  // Fenstergröße auf dem Handy: nur klein (Leiste mit Kästen) oder groß bis zur oberen Leiste
  const hOf = () => page.$eval('aside.base', (el) => Math.round(el.getBoundingClientRect().height))
  const h0 = await hOf()
  await page.click('.sizehandle .szbtn.shrink'); await page.waitForTimeout(500)
  const hMini = await hOf(); await shot(page, 'mobile-2b-mini')
  const boxes = await page.locator('nav.minitabs button').count()
  await page.click('nav.minitabs [data-tab=werft]'); await page.waitForTimeout(500)
  const hTall = await hOf()
  console.log(`[mobile] Fenster: offen ${h0}, klein ${hMini} mit ${boxes} Kästen, über Kasten geöffnet ${hTall}`)
  if (!(h0 > 650 && hMini < 230 && boxes >= 2 && hTall > 650)) errors.push('[mobile] Fenstergrößen-Pfeile stimmen nicht')
  // Die Tableiste (Bauen, Genom, Werft …) darf im offenen Fenster nie verschwinden: nicht beim Scrollen, nicht beim Tabwechsel, nicht beim Drehen
  {
    const tabsState = (page) => page.evaluate(() => {
      const a = document.querySelector('aside.base'), t = document.querySelector('aside.base .tabs')
      if (!a || !t) return { ok: false, why: 'fehlt im DOM' }
      const ar = a.getBoundingClientRect(), tr = t.getBoundingClientRect(), cs = getComputedStyle(t)
      const vis = cs.display !== 'none' && cs.visibility !== 'hidden' && tr.height > 10 && tr.bottom > ar.top + 6 && tr.top < ar.bottom - 20 && tr.top >= ar.top - 14
      return { ok: vis, why: `display ${cs.display}, oben ${Math.round(tr.top - ar.top)}, Höhe ${Math.round(tr.height)}, Fenster ${Math.round(ar.height)}` }
    })
    await page.click('.sizehandle .szbtn.grow').catch(() => {})
    await page.waitForTimeout(600)
    for (const tabName of ['bau', 'genom', 'werft', 'flotten', 'berichte', 'handel', 'herde']) {
      await page.click(`aside.base .tabs [data-tab=${tabName}]`, { timeout: 4000 }).catch(() => page.$eval(`aside.base .tabs [data-tab=${tabName}]`, (el) => el.click()).catch(() => {}))
      for (const y of [0, 400, 100000, 0]) {
        await page.$eval('aside.base', (el, yy) => { el.scrollTop = yy }, y).catch(() => {})
        await page.waitForTimeout(150)
        const st = await tabsState(page)
        if (!st.ok) { errors.push(`[mobile] Tableiste weg (Tab ${tabName}, Scroll ${y}): ${st.why}`); await page.screenshot({ path: `test-output/mobile-tabs-weg-${tabName}.png` }).catch(() => {}); break }
      }
    }
    // Meldungen (Toasts) dürfen die Tableiste im großen Fenster nicht verdecken
    await page.$eval('aside.base', (el) => { el.scrollTop = 600 }).catch(() => {})
    await page.evaluate(async () => { const m = await import('/src/toast.ts'); m.toast('Ausbau abgeschlossen', 'Test-Meldung für die Tableiste', 'success', 9000); m.toast('Zucht abgeschlossen', 'Zweite Meldung', 'info', 9000) }).catch(() => {})
    await page.waitForTimeout(700)
    const overlap = await page.evaluate(() => {
      const t = document.querySelector('aside.base .tabs')?.getBoundingClientRect()
      return [...document.querySelectorAll('.toasts .toast')].some((e) => { const r = e.getBoundingClientRect(); return !!t && r.width > 0 && r.bottom > t.top && r.top < t.bottom })
    })
    console.log('[mobile] Meldungen verdecken die Tableiste:', overlap)
    if (overlap) { errors.push('[mobile] Meldungen verdecken die Tableiste'); await page.screenshot({ path: 'test-output/mobile-toast-tabs.png' }).catch(() => {}) }
    await shot(page, 'mobile-toast-tall')
    // Drehen und zurück
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(500)
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(700)
    await page.click('.sizehandle .szbtn.grow').catch(() => {})
    await page.waitForTimeout(500)
    const afterRot = await tabsState(page)
    console.log('[mobile] Tableiste nach dem Drehen:', JSON.stringify(afterRot))
    if (!afterRot.ok) errors.push('[mobile] Tableiste nach dem Drehen weg: ' + afterRot.why)
  }
  // Wieder einklappen: im großen Fenster liegt die Ansichtswahl darunter
  await page.click('.sizehandle .szbtn.shrink'); await page.waitForTimeout(500)
  { const hAfter = await hOf(); console.log(`[mobile] Nach dem Einklappen: ${hAfter}`); if (hAfter > 300) errors.push(`[mobile] Einklappen ließ das Fenster offen (${hAfter} px)`) }
  // Ziel-Fenster auf dem Handy: groß bis zur oberen Leiste, mit Schließen-Kreuz
  const cvb = await page.locator('.wrap > canvas').boundingBox()
  if (cvb) await page.mouse.click(cvb.x + cvb.width / 2, cvb.y + cvb.height * 0.4)   // eigener Koloss liegt nach dem Start in der Mitte
  await page.waitForSelector('.panel.big', { timeout: 3000 }).catch(() => {})
  if ((await page.locator('.panel.big').count()) || (await selectTarget(page))) {
    const hp = await page.$eval('.panel.big', (el) => Math.round(el.getBoundingClientRect().height)).catch(() => 0)
    console.log(`[mobile] Ziel-Fenster Höhe: ${hp}`)
    await shot(page, 'mobile-target')
    if (hp < 560) errors.push('[mobile] Ziel-Fenster ist nicht groß')
    await page.click('.panel.big .close').catch(() => errors.push('[mobile] Ziel-Fenster lässt sich nicht schließen'))
    await page.waitForTimeout(400)
  } else console.log('[mobile] Ziel-Fenster: kein Ziel gefunden')
  // Trümmerfeld antippen: das Fenster ist auf dem Handy so groß wie das Ziel-Fenster (nicht nur halb)
  {
    const libWorld = requireFn('./lib/src/shared/world.js')
    const colDoc = (await adb.doc(`world/seraph7/colossi/${muid}`).get()).data()
    const wp = libWorld.colossusPos(colDoc, Date.now())
    await adb.doc('world/seraph7/fields/uitest-field').set({ kind: 'debris', name: 'Trümmer (Test)', pos: { x: wp.x + 70, y: wp.y }, res: { erz: 5000, kristall: 3000, plasma: 1000 }, createdAt: Date.now(), until: Date.now() + 3_600_000 })
    await page.waitForTimeout(1800)
    await page.click('.gps').catch(() => {})
    await page.waitForTimeout(700)
    const cv = await page.locator('.wrap > canvas').boundingBox()
    let hp = 0
    // Nach „Zentrieren“ liegt der eigene Koloss bei 30 % der Höhe, das Feld 70 Einheiten rechts davon; ein paar Versuche gleichen Rundungen aus
    if (cv) for (const dx of [70, 66, 74, 62, 78, 58, 82]) {
      if (hp) break
      await page.mouse.click(cv.x + cv.width / 2 + dx, cv.y + cv.height * 0.3)
      await page.waitForTimeout(250)
      const title = await page.$eval('.panel.big h3', (el) => el.textContent ?? '').catch(() => '')
      if (/Trümmer/.test(title)) hp = await page.$eval('.panel.big', (el) => Math.round(el.getBoundingClientRect().height)).catch(() => 0)
      else await page.click('.panel.big .close').catch(() => {})
    }
    console.log(`[mobile] Trümmer-Fenster Höhe: ${hp}`)
    if (hp) {
      await shot(page, 'mobile-field')
      if (hp < 560) errors.push(`[mobile] Trümmer-Fenster ist nicht groß (${hp} px)`)
      await page.click('.panel.big .close').catch(() => {})
    } else console.log('[mobile] Trümmer-Fenster: Feld nicht getroffen')
    await adb.doc('world/seraph7/fields/uitest-field').delete().catch(() => {})
  }
  // Sicherheitshalber schließen: ein offenes Ziel-Fenster würde die Ansichtswahl verdecken
  await page.locator('.panel.big .close').click({ timeout: 1500 }).catch(() => {})
  await page.click('.tb.gate').catch((e) => errors.push(`[mobile] Sprungtor-Knopf: ${e.message}`))
  await page.waitForSelector('.vorrh canvas', { timeout: 10000 }).catch(() => errors.push('[mobile] Vorrh-12 öffnet nicht'))
  await page.waitForTimeout(800)
  await shot(page, 'mobile-vorrh')
  await page.click('.vorrh .back').catch(() => {})
  await page.waitForTimeout(400)
  // Handy: der Leerenturm steckt im Menü
  await page.click('.morebtn').catch(() => {})
  await page.click('.tbmore .towermenu', { timeout: 8000 }).catch((e) => errors.push(`[mobile] Turm-Knopf: ${e.message}`))
  await page.waitForSelector('.modal.tower', { timeout: 8000 }).catch(() => errors.push('[mobile] Leerenturm öffnet nicht'))
  await shot(page, 'mobile-tower')
  await page.$eval('.modal.tower', (el) => el.scrollBy(0, 600)).catch(() => {})
  await shot(page, 'mobile-tower-2')
  await page.click('.modal.tower .close').catch(() => {})
  // Die Einführung kann das große Fenster öffnen (verdeckt die Ansichtswahl): vorher einklappen
  if (await page.locator('aside.base.tall').count()) { await page.click('.sizehandle .szbtn.shrink', { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(500) }
  await page.click('.viewswitch [data-view=stadt]', { timeout: 10000 }).catch(async (e) => {
    errors.push(`[mobile] Ansichtsknopf: ${e.message.split('\n')[0]}`)
    console.log('[mobile] Zustand:', await page.evaluate(() => JSON.stringify({ marker: !!window.__km_marker, body: document.body.className, base: document.querySelector('aside.base')?.className, tower: !!document.querySelector('.modal.tower'), overlays: [...document.querySelectorAll('.overlay, .mg-back, .acc-back, .legal-back')].map((o) => o.className), vs: (() => { const b = document.querySelector('.viewswitch'); if (!b) return null; const r = b.getBoundingClientRect(); const cs = getComputedStyle(b); return { x: r.x, y: r.y, w: r.width, h: r.height, vis: cs.visibility, disp: cs.display, op: cs.opacity } })() })))
    await page.screenshot({ path: 'test-output/mobile-fail-ansicht.png' }).catch(() => {})
  })
  await page.waitForSelector('.cityview', { timeout: 8000 }).catch(() => errors.push('[mobile] Stadtansicht fehlt'))
  await page.waitForTimeout(800)
  await shot(page, 'mobile-city')
  // Querschnitt in 3D auf dem Handy: Start und ganz herausgezoomt
  await page.waitForSelector('.cityview .cam .dim', { timeout: 15000 }).catch(() => {})
  if (/3D/.test(await page.$eval('.cityview .cam .dim', (el) => el.textContent || '').catch(() => ''))) await page.$eval('.cityview .cam .dim', (el) => el.click()).catch(() => {})
  if (await page.waitForSelector('.cityview .iso canvas', { timeout: 20000 }).then(() => true, () => false)) {
    await page.waitForTimeout(3500)
    await shot(page, 'mobile-city3d')
    for (let i = 0; i < 6; i++) await page.$eval('.cityview .cam button[title=Herauszoomen]', (el) => el.click()).catch(() => {})
    await page.waitForTimeout(2500)
    await shot(page, 'mobile-city3d-out')
    await page.$eval('.cityview .cam .dim', (el) => el.click()).catch(() => {})
  } else errors.push('[mobile] 3D-Stadt startet nicht')
  // Fenster-Rundgang: Menüpunkte öffnen und auf seitliches Scrollen prüfen
  for (const label of ['Ranglisten', 'Feedback', 'Ehrentitel', 'Mentoren', 'Konto']) {
    await page.click('.morebtn').catch(() => {})
    const opened = await page.locator('.tbmore button', { hasText: label }).first().click({ timeout: 4000 }).then(() => true, () => false)
    if (!opened) { console.log(`[mobile] Menüpunkt ${label} nicht gefunden`); await page.click('.morebtn').catch(() => {}); continue }
    await page.waitForTimeout(1000)
    await shot(page, `mobile-fenster-${label}`)
    await page.locator('.overlay .x, .overlay .close, .acc-back .x, .mg-back .x, .modal .x, .modal .close').first().click({ timeout: 2000 }).catch(() => page.keyboard.press('Escape'))
    await page.waitForTimeout(400)
  }
  if (await page.locator('button.tb.game').first().click({ timeout: 3000 }).then(() => true, () => false)) {
    await page.waitForSelector('.mg .go', { timeout: 5000 }).catch(() => {})
    await page.waitForTimeout(600)
    await shot(page, 'mobile-fenster-Minispiel')
    await page.click('.mg .x').catch(() => {})
    await page.waitForTimeout(400)
  }
  await page.click('.viewswitch [data-view=galaxie]').catch(() => {})
  await page.waitForSelector('.galaxy [data-sys=seraph]', { timeout: 8000 }).catch(() => errors.push('[mobile] Galaxie fehlt'))
  await page.waitForTimeout(600)
  await shot(page, 'mobile-galaxy')
  await page.click('.viewswitch [data-view=system]').catch(() => {})
  // Missionen nach der Einweisung: Knopf in der Leiste, keine doppelte Anzeige
  {
    const mpre = (await adb.doc(`players/${muid}`).get()).data()
    await adb.doc(`players/${muid}`).update({ quests: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'e10'], 'buildings.erzbohrer': 3, 'buildings.nervenzentrum': 9, lastUpdate: Date.now() })
    await page.waitForTimeout(1500)
    await shot(page, 'mobile-missions')
    const info = await page.evaluate(() => ({ btn: !!document.querySelector('.tb.missionbtn'), pill: !!document.querySelector('.mt.mini') && getComputedStyle(document.querySelector('.mt')).display !== 'none', big: !!document.querySelector('aside.base.tall') }))
    console.log('[mobile] Missionen nach Einweisung:', JSON.stringify(info))
    await page.click('.tb.missionbtn').catch(() => {})
    await page.waitForTimeout(600)
    await shot(page, 'mobile-missions-open')
    if (await page.locator('.mt .season').count()) { await page.locator('.mt .season').scrollIntoViewIfNeeded().catch(() => {}); await shot(page, 'mobile-season') } else errors.push('[mobile] Saison fehlt')
    await page.click('.tb.missionbtn').catch(() => {})
    await adb.doc(`players/${muid}`).update({ 'buildings.nervenzentrum': mpre.buildings.nervenzentrum, lastUpdate: Date.now() })
  }
  // Design-Rundgang: jeden Tab auf dem Handy fotografieren (oben und weiter unten)
  if (process.env.DESIGN_TOUR) {
    await adb.doc(`players/${muid}`).update({ 'buildings.werft': 3, 'buildings.genlabor': 2, 'buildings.nervenzentrum': 4, 'buildings.lager': 2, ships: { jaeger: 40, frachter: 5, lanze: 6 }, res: { erz: 40000, kristall: 30000, plasma: 10000 }, lastUpdate: Date.now() })
    await page.waitForTimeout(1200)
    for (const tab of ['bau', 'genom', 'werft', 'flotten', 'berichte', 'handel', 'herde']) {
      await page.click(`[data-tab=${tab}]`).catch(() => {})
      await page.waitForTimeout(900)
      await shot(page, `tour-m-${tab}`)
      await page.$eval('aside.base', (el) => el.scrollBy(0, 520)).catch(() => {})
      await page.waitForTimeout(400)
      await shot(page, `tour-m-${tab}-2`)
    }
    await page.setViewportSize({ width: 844, height: 390 })
    for (const tab of ['bau', 'werft', 'handel']) {
      await page.click(`[data-tab=${tab}]`).catch(() => {})
      await page.waitForTimeout(800)
      await shot(page, `tour-q-${tab}`)
    }
  }
  await page.close()
}

try {
  // UI_ONLY=mobile: nur Handy und Querformat (schnelle Fehlersuche)
  if (process.env.UI_ONLY !== 'mobile') await desktop()
  await mobile()
  await landscape()
} catch (e) {
  errors.push(`Abbruch: ${e.message}`)
  // Diagnose: Bild und Zustand der Reiter beim Abbruch (v0.100)
  for (const pg of browser.contexts().flatMap((cx) => cx.pages())) {
    await pg.screenshot({ path: `test-output/abbruch-${Date.now() % 100000}.png` }).catch(() => {})
    console.log('Abbruch-Diagnose:', await pg.evaluate(() => ({ url: location.href, tabs: [...document.querySelectorAll('nav.tabs')].map((n) => n.textContent?.trim().slice(0, 120)), modals: [...document.querySelectorAll('.overlay, .modal, [role=dialog]')].map((n) => n.className.toString().slice(0, 60)) })).catch((x) => String(x)))
  }
} finally {
  await browser.close()
}
console.log(errors.length ? `Fehler:\n${errors.join('\n')}` : 'UI-Rauchtest ohne Fehler')
process.exit(errors.length ? 1 : 0)
