// Rauchtest gegen die Live-Seite. Legt ein Testkonto an und gibt am Ende uid + Name aus,
// damit die Testdaten wieder entfernt werden können.
import { chromium } from 'playwright'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'

const APP_URL = process.argv[2] ?? 'https://kolossmark.de/'
mkdirSync('test-output', { recursive: true })
const rnd = Math.random().toString(36).slice(2, 7)
const email = `livetest-${rnd}@example.com`
const password = `Test-${rnd}-pw!`
const name = `Testpilot${rnd}`

// App Check: Der Test ist ein Bot und besteht reCAPTCHA nicht. Mit dem Debug-Token aus .env.livecheck (nicht im Git) darf er trotzdem rein.
const DEBUG = process.env.KM_APPCHECK_DEBUG ?? (existsSync('.env.livecheck') ? (readFileSync('.env.livecheck', 'utf8').match(/KM_APPCHECK_DEBUG=(\S+)/) ?? [])[1] : undefined)
const APP_ID = '1:135941693324:web:9c019137f8a3c7b8f380a9'
const browser = await chromium.launch()
const page = await browser.newPage({ locale: 'de-DE', viewport: { width: 1366, height: 800 } })
if (DEBUG) await page.addInitScript((t) => { self.FIREBASE_APPCHECK_DEBUG_TOKEN = t }, DEBUG)
else console.log('Hinweis: Kein App-Check-Debug-Token (.env.livecheck). Bei erzwungenem App Check schlägt der Test fehl.')
const errors = []
// App Check (reCAPTCHA) meldet 400, solange die Web-App in der Firebase-Konsole nicht registriert ist: nur ein Hinweis, kein Fehler
const hinweise = []
page.on('console', (m) => { if (m.type() !== 'error') return; if (/requestStorageAccess|status of (400|403)/.test(m.text())) hinweise.push(m.text()); else errors.push(m.text()) })
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))

let ok = false
try {
  // Version prüfen: liefert die Live-Seite wirklich den lokal gebauten Stand (dist)? Vercel braucht nach dem Push einen Moment.
  let localMain = existsSync('dist/index.html') ? (readFileSync('dist/index.html', 'utf8').match(/assets\/index-[A-Za-z0-9_-]+\.js/) ?? [])[0] : null
  if (localMain) {
    let liveMain = null
    for (let i = 0; i < 16; i++) {
      const html = await (await fetch(APP_URL + '?v=' + Date.now(), { cache: 'no-store' })).text()
      liveMain = (html.match(/assets\/index-[A-Za-z0-9_-]+\.js/) ?? [])[0] ?? null
      if (liveMain === localMain) break
      // Vercel baut mit eigenen Umgebungsvariablen (z. B. App-Check-Schlüssel): dann ist die Datei anders, die Version aber gleich
      if (liveMain) {
        const ver = JSON.parse(readFileSync('package.json', 'utf8')).version
        const js = await (await fetch(new URL(liveMain, APP_URL).href, { cache: 'no-store' })).text()
        if (js.includes(`version:"${ver}"`) || js.includes(`version:'${ver}'`)) { localMain = liveMain; break }
      }
      console.log(`Live liefert noch ${liveMain}, erwartet ${localMain}. Warte auf Vercel ...`)
      await new Promise((r) => setTimeout(r, 20000))
    }
    if (liveMain !== localMain) throw new Error(`Live-Version stimmt nicht: ${liveMain} statt ${localMain}`)
    console.log(`Live-Version stimmt mit dem lokalen Build überein: ${localMain}`)
  }
  const resp = await page.goto(APP_URL)
  console.log(`HTTP ${resp.status()}`)
  console.log(`Header X-Content-Type-Options: ${resp.headers()['x-content-type-options']}`)
  await page.waitForSelector('form.card', { timeout: 20000 })
  await page.screenshot({ path: 'test-output/live-1-login.png' })
  await page.click('text=Neues Konto erstellen')
  await page.fill('input[type=email]', email)
  await page.fill('input[type=password]', password)
  await page.check('input[data-testid=agree]')
  await page.click('button[type=submit]')
  await page.waitForSelector('text=Koloss erwecken', { timeout: 20000 })
  await page.fill('input[placeholder="Dein Kommandantenname"]', name)
  await page.fill('input[placeholder="Name deines Kolosses"]', 'Testwal')
  await page.click('button[type=submit]')
  await page.waitForSelector('aside.base', { timeout: 30000 })
  await page.waitForSelector('.lockcard.alpha .go', { timeout: 10000 })
  // Seit v0.103: beim ersten Start erscheint die Karte zu Kapitel 1
  await page.waitForTimeout(800)
  if (await page.locator('.sc-card .sc-go').count()) { await page.click('.sc-card .sc-go'); console.log('Kapitelkarte beim Start geschlossen'); await page.waitForTimeout(500) }
  await page.click('.lockcard.alpha .go')
  for (let i = 0; i < 20 && await page.locator('.tut .card').count(); i++) { await page.click('.tut .next, .tut .pass'); await page.waitForTimeout(200) }
  await page.waitForTimeout(1500)
  await page.screenshot({ path: 'test-output/live-2-game.png' })
  await page.click('aside.base li[data-b=erzbohrer] button')
  await page.waitForSelector('.queue', { timeout: 20000 })
  console.log(`Bauanzeige: ${(await page.textContent('.queue')).replace(/\s+/g, ' ').trim()}`)
  await page.screenshot({ path: 'test-output/live-3-build.png' })
  ok = true
} catch (e) {
  errors.push(`Abbruch: ${e.message}`)
  await page.screenshot({ path: 'test-output/live-error.png' })
} finally {
  await browser.close()
}

// uid über die REST-API ermitteln und das Testkonto danach selbst löschen lassen
const key = 'AIzaSyCY8J75upznAhp_UGtWM1-sktcd2Ws-_Cg'
const signIn = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${key}`, {
  method: 'POST', headers: { 'Content-Type': 'application/json', Referer: APP_URL },
  body: JSON.stringify({ email, password, returnSecureToken: true }),
}).then((r) => r.json())
/** App-Check-Token für die direkten Aufrufe (nur mit Debug-Token). */
async function appCheckHeader() {
  if (!DEBUG) return {}
  const r = await fetch(`https://firebaseappcheck.googleapis.com/v1/projects/kolossmark/apps/${APP_ID}:exchangeDebugToken?key=${key}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ debugToken: DEBUG }) })
  const j = await r.json().catch(() => ({}))
  if (!j.token) { console.log(`Hinweis: App-Check-Token nicht erhalten (${r.status})`); return {} }
  return { 'X-Firebase-AppCheck': j.token }
}
if (signIn.localId) {
  const ac = await appCheckHeader()
  // Leerenturm-Funktion antworten lassen: Ohne Kampfschiffe muss eine verständliche Ablehnung kommen, kein interner Fehler
  const tw = await fetch('https://europe-west3-kolossmark.cloudfunctions.net/towerFight', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${signIn.idToken}`, ...ac }, body: JSON.stringify({ data: { count: 1 } }),
  }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))
  const twMsg = `${tw.body?.error?.status ?? tw.status} ${tw.body?.error?.message ?? ''}`
  console.log(`Leerenturm antwortet: ${twMsg}`)
  if (tw.status >= 500 || /INTERNAL/.test(twMsg)) errors.push(`Leerenturm-Funktion fehlerhaft: ${twMsg}`)
  console.log(`CLEANUP uid=${signIn.localId} name=${name.toLowerCase()}`)
  // Erst die Spielstände löschen (sonst bleiben Waisen-Konten in den Ranglisten), dann das Anmeldekonto
  const wipe = await fetch('https://europe-west3-kolossmark.cloudfunctions.net/deleteMyAccount', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${signIn.idToken}`, ...ac }, body: JSON.stringify({ data: { confirm: 'LÖSCHEN' } }) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))
  console.log(`Spielstand gelöscht: ${wipe.status} ${wipe.body?.error?.message ?? ''}`)
  const del = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:delete?key=${key}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Referer: APP_URL },
    body: JSON.stringify({ idToken: signIn.idToken }),
  })
  // deleteMyAccount entfernt das Anmeldekonto meist schon selbst, dann schlägt der zweite Versuch erwartungsgemäß fehl
  console.log(`Testkonto gelöscht: ${del.ok || wipe.status === 200}`)
} else {
  console.log(`Kein Testkonto gefunden: ${JSON.stringify(signIn.error?.message)}`)
}

if (hinweise.length) console.log(`Hinweis: ${hinweise.length} Meldungen von App Check (400/403). Der automatische Test ist ein Bot und wird von reCAPTCHA abgewiesen, das ist normal. Echte Browser prüfst du in der Firebase-Konsole unter App Check, APIs.`)
console.log(errors.length ? `Fehler:\n${errors.join('\n')}` : 'Live-Test ohne Fehler')
process.exit(ok && !errors.length ? 0 : 1)
