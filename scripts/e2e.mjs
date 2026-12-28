// End-to-End-Test gegen die Firebase-Emulatoren (Auth, Firestore, Functions).
// Start: npm run e2e
import { initializeApp } from 'firebase/app'
import { createRequire } from 'node:module'
import { readFileSync as readSrc } from 'node:fs'
// Alle Ereignis-Schlüssel im Riss aus den Quellen (die Liste wächst mit neuen Inhalten)
const RIFT_KEYS = ['src/shared/dungeon.ts', 'src/shared/content104r7.ts'].flatMap((p) => { try { return [...readSrc(new URL('../' + p, import.meta.url), 'utf8').matchAll(/\{ key: '(\w+)', name: '/g)].map((m) => m[1]) } catch { return [] } })
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where,
  addDoc, serverTimestamp,
} from 'firebase/firestore'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const app = initializeApp({ apiKey: 'demo', projectId: 'kolossmark', authDomain: 'kolossmark.firebaseapp.com' })
const auth = getAuth(app)
const db = getFirestore(app)
const fns = getFunctions(app, 'europe-west3')
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
connectFunctionsEmulator(fns, '127.0.0.1', 5001)

// p11: Admin-Funktionen laufen gebündelt über adminCall({ action, ... }); die alten Namen bleiben im Test lesbar
const ADMIN_ACTIONS = { adminUsage: 'usage', adminConfig: 'config', adminGrant: 'grant', adminTicker: 'ticker', refreshRankings: 'refreshRankings', adminSpawnPirates: 'spawnPirates', adminSetFeedback: 'setFeedback', adminDeleteFeedback: 'deleteFeedback', adminListChats: 'listChats', adminDeleteMessage: 'deleteMessage', adminFunnel: 'funnel', adminWipePreview: 'wipePreview', adminWipeConfig: 'wipeConfig' }
const call = (n, d) => ADMIN_ACTIONS[n] ? httpsCallable(fns, 'adminCall', { timeout: 30_000 })({ ...(d ?? {}), action: ADMIN_ACTIONS[n] }) : httpsCallable(fns, n, { timeout: 30_000 })(d)
let failed = 0
const ok = (cond, msg) => { console.log(`${cond ? 'OK  ' : 'FAIL'} ${msg}`); if (!cond) failed++ }
async function rejects(p, msg, contains) {
  try { await p; ok(false, `${msg} (wurde nicht abgelehnt)`) }
  catch (e) {
    const text = `${e.code ?? ''} ${e.message ?? ''}`
    ok(!contains || text.toLowerCase().includes(contains.toLowerCase()), `${msg} -> ${text.split('\n')[0]}`)
  }
}

const rnd = Math.random().toString(36).slice(2, 8)

// Ohne Login
await rejects(call('joinWorld', { name: 'Anon', colossusName: 'Anon' }), 'joinWorld ohne Login abgelehnt')

// Spieler A
const a = await createUserWithEmailAndPassword(auth, `a${rnd}@test.de`, 'geheim123')
const uidA = a.user.uid
await rejects(call('build', { building: 'lager' }), 'Aktion ohne Spielstand: klare Meldung', 'Spielstand wurde nicht gefunden')
await rejects(call('joinWorld', { name: 'x', colossusName: 'Gut' }), 'zu kurzer Name abgelehnt')
await rejects(call('joinWorld', { name: '<script>', colossusName: 'Gut' }), 'Sonderzeichen im Namen abgelehnt')
await rejects(call('joinWorld', { name: 'Admin', colossusName: 'Gut' }), 'reservierter Name (Admin) abgelehnt', 'reserviert')
await rejects(call('joinWorld', { name: '4dm1n', colossusName: 'Gut' }), 'reservierter Name mit Ziffern-Tausch abgelehnt', 'reserviert')
await rejects(call('joinWorld', { name: '___', colossusName: 'Gut' }), 'Name ohne Buchstaben abgelehnt', 'mindestens zwei')
await call('joinWorld', { name: `Nova${rnd}`, colossusName: 'Ankerherz', source: 'e2e-test' })
ok(true, 'Spieler A beigetreten')
await rejects(call('joinWorld', { name: `Nova${rnd}x`, colossusName: 'Zweiter' }), 'doppelter Beitritt abgelehnt')

const pA = (await getDoc(doc(db, 'players', uidA))).data()
ok(pA?.name === `Nova${rnd}` && pA.res.erz === 500, 'Spielstand A angelegt mit Startrohstoffen')
ok(pA?.source === 'e2e-test', 'Herkunft beim Beitritt gespeichert')
const cols = await getDocs(collection(db, 'world', 'seraph7', 'colossi'))
ok(cols.docs.some((d) => d.id === uidA && d.data().name === 'Ankerherz'), 'Koloss A sichtbar in der Welt')

// Security Rules: Clients dürfen nicht schreiben
await rejects(updateDoc(doc(db, 'players', uidA), { 'res.erz': 999999 }), 'Client darf eigene Rohstoffe nicht ändern', 'permission-denied')
await rejects(setDoc(doc(db, 'world', 'seraph7', 'colossi', uidA), { name: 'Hack' }), 'Client darf Koloss nicht ändern', 'permission-denied')
await rejects(getDoc(doc(db, 'names', `nova${rnd}`)), 'Namensregister nicht lesbar', 'permission-denied')

// Bauen
await rejects(call('build', { building: 'lager' }), 'zu teures Gebäude abgelehnt', 'Rohstoffe')
await call('build', { building: 'erzbohrer' })
const pA2 = (await getDoc(doc(db, 'players', uidA))).data()
ok(pA2.queue?.building === 'erzbohrer' && pA2.queue.level === 2, 'Bauauftrag Erzbohrer Stufe 2 angelegt')
ok(pA2.res.erz < 500, `Kosten abgezogen (Erz jetzt ${Math.floor(pA2.res.erz)})`)
await rejects(call('build', { building: 'kristallsieb' }), 'zweiter Bauauftrag gleichzeitig abgelehnt', 'gebaut')
await rejects(call('build', { building: 'atombombe' }), 'unbekanntes Gebäude abgelehnt')

// Warten bis fertig, dann sync
const wait = Math.max(0, pA2.queue.finishAt - Date.now()) + 1500
console.log(`… warte ${Math.round(wait / 1000)} s auf Bauende`)
await new Promise((r) => setTimeout(r, wait))
await call('sync')
const pA3 = (await getDoc(doc(db, 'players', uidA))).data()
ok(pA3.buildings.erzbohrer === 2 && pA3.queue === null, 'Erzbohrer nach Bauende auf Stufe 2')

// Spieler B kann Spielstand A nicht lesen
await signOut(auth)
await createUserWithEmailAndPassword(auth, `b${rnd}@test.de`, 'geheim123')
await rejects(getDoc(doc(db, 'players', uidA)), 'Spieler B kann Spielstand A nicht lesen', 'permission-denied')
await rejects(call('joinWorld', { name: `NOVA${rnd}`, colossusName: 'Klau' }), 'vergebener Name (Groß/Klein) abgelehnt', 'vergeben')

// ───────────── Flotten und Kampf ─────────────
// Admin-SDK (nur Emulator) setzt Spielstände und spult Flugzeiten vor.
const requireFn = createRequire(new URL('../functions/package.json', import.meta.url))
const admin = requireFn('firebase-admin/app')
const { getFirestore: adminDb } = requireFn('firebase-admin/firestore')
admin.initializeApp({ projectId: 'kolossmark' })
const libDorm = requireFn('./lib/functions/src/dormant.js')
const libOp = requireFn('./lib/functions/src/outposts.js')   // vor der ersten Firestore-Nutzung laden (setzt die Firestore-Einstellungen)
const adb = adminDb()
const libReq = requireFn('./lib/src/shared/requirements.js')
/** Hebt Gebäude und Gene mindestens auf die angegebenen Stufen (Testaufbau für Abhängigkeiten, senkt nie). */
async function atLeast(uid, b = {}, g = {}) {
  const x = (await adb.doc(`players/${uid}`).get()).data(); const u = {}
  for (const [k, v] of Object.entries(b)) if ((x.buildings?.[k] ?? 0) < v) u[`buildings.${k}`] = v
  for (const [k, v] of Object.entries(g)) if ((x.genes?.[k] ?? 0) < v) u[`genes.${k}`] = v
  if (Object.keys(u).length) await adb.doc(`players/${uid}`).update(u)
}
/** Erfüllt alle Voraussetzungen eines Gebäudeausbaus (Gebäude und Gene). */
async function unlockBuild(uid, building, level) {
  const list = libReq.requirementList({ kind: 'building', key: building, level })
  const b = {}, g = {}
  for (const r of list) (libReq.isGeneKey(r.key) ? g : b)[r.key] = r.level
  await atLeast(uid, b, g)
}
const uidB = auth.currentUser.uid
await call('joinWorld', { name: `Kraal${rnd}`, colossusName: 'Dornrücken' })
ok(true, 'Spieler B beigetreten')

const now = Date.now()
await adb.doc(`players/${uidA}`).update({
  'buildings.werft': 3, ships: { jaeger: 120, frachter: 6, lanze: 0 },
  res: { erz: 50000, kristall: 50000, plasma: 50000 }, lastUpdate: now,
})
await adb.doc(`players/${uidB}`).update({ defense: { stachel: 15, plasmawerfer: 0, membran: 0 }, res: { erz: 4000, kristall: 2000, plasma: 500 }, lastUpdate: now })

await signOut(auth)
await signInWithEmailAndPassword(auth, `a${rnd}@test.de`, 'geheim123')

await atLeast(uidA, { plasmazapfer: 3 }, { panzerhaut: 1 })
await call('buildUnits', { unit: 'lanze', count: 2 })
await adb.doc(`players/${uidA}`).update({ 'genes.panzerhaut': 0 })
const qa = (await getDoc(doc(db, 'players', uidA))).data()
ok(qa.unitQueue.length === 1 && qa.unitQueue[0].key === 'lanze', 'Zuchtauftrag Lanzenkreuzer angelegt')
await rejects(call('buildUnits', { unit: 'lanze', count: -3 }), 'negative Stückzahl abgelehnt', 'Anzahl')

await rejects(call('launchFleet', { target: uidA, ships: { jaeger: 1 } }), 'Angriff auf sich selbst abgelehnt')
await rejects(call('launchFleet', { target: uidB, ships: { jaeger: 1 } }), 'Neulingsschutz greift', 'Neulingsschutz')
await rejects(call('launchFleet', { target: 'wild0', ships: { jaeger: 999 } }), 'zu viele Schiffe abgelehnt', 'genug')
await rejects(call('launchFleet', { target: 'wild0', ships: {} }), 'leere Flotte abgelehnt')
await rejects(call('launchFleet', { target: 'wild0', ships: { jaeger: 5 } }), 'Wal-Kette: Stufe 8 ist ohne Fortschritt gesperrt', 'gesperrt')

// PvE: schwächster wilder Koloss (Stufe 1); die großen sind seit v0.50 deutlich härter
const r1 = await call('launchFleet', { target: 'wild4', ships: { jaeger: 80, frachter: 4 } })
const fleetId = r1.data.fleetId
const f1 = (await getDoc(doc(db, 'fleets', fleetId))).data()
ok(f1?.status === 'outbound' && f1.arriveAt > Date.now(), `Flotte unterwegs, Ankunft in ${((f1.arriveAt - Date.now()) / 60000).toFixed(1)} min`)
ok(f1.firstRaid === true && f1.arriveAt - f1.launchAt <= 121_000, `Erster Raubzug fliegt schnell (${((f1.arriveAt - f1.launchAt) / 1000).toFixed(0)} s)`)
const pa1 = (await getDoc(doc(db, 'players', uidA))).data()
ok(pa1.ships.jaeger === 40 && pa1.ships.frachter === 2, 'Schiffe vom Koloss abgezogen')

const past = Date.now() - 1000
await adb.doc(`fleets/${fleetId}`).update({ arriveAt: past, nextAt: past })
await call('sync')
const f2 = (await getDoc(doc(db, 'fleets', fleetId))).data()
ok(f2?.status === 'returning' && f2.reportId, 'Kampf ausgewertet, Flotte kehrt zurück')
ok(f2.returnAt - past <= 5 * 60_000, `Rückflug vom ersten Raubzug ist kurz (${((f2.returnAt - past) / 1000).toFixed(0)} s)`)
const rep = (await getDoc(doc(db, 'reports', f2.reportId))).data()
ok(rep.battle.winner === 'attacker', `Kampfbericht lesbar, Sieger: ${rep.battle.winner}, ${rep.battle.rounds.length} Runden`)
ok(rep.loot.erz > 0, `Beute: ${rep.loot.erz} Erz, ${rep.loot.kristall} Kristall, ${rep.loot.plasma} Plasma`)
ok(rep.firstClear?.level === 1 && rep.wild?.level === 1 && rep.wild?.repeat === 0, `Erstsieg Stufe 1 mit Prämie: ${JSON.stringify(rep.firstClear)}`)
const paW = (await getDoc(doc(db, 'players', uidA))).data()
ok(paW.wildHits?.wild4?.n === 1 && paW.wildDay?.n === 1, 'Angriff auf den Wal gezählt (Wiederkehrer und Tageslimit)')

await adb.doc(`fleets/${fleetId}`).update({ nextAt: Date.now() - 1000, returnAt: Date.now() - 1000 })
const erzBefore = (await getDoc(doc(db, 'players', uidA))).data().res.erz
await call('sync')
ok(!(await getDoc(doc(db, 'fleets', fleetId))).exists(), 'Flotte nach Rückkehr aufgelöst')
const pa2 = (await getDoc(doc(db, 'players', uidA))).data()
ok(pa2.ships.jaeger > 40 && pa2.res.erz >= erzBefore + rep.loot.erz - 1, `Schiffe und Beute daheim (Jäger: ${pa2.ships.jaeger})`)

// Doppelte Verarbeitung ist harmlos
await call('sync')
ok((await getDoc(doc(db, 'players', uidA))).data().ships.jaeger === pa2.ships.jaeger, 'erneutes sync verändert nichts')

// PvP gegen B (Schutz manuell beendet)
await adb.doc(`world/seraph7/colossi/${uidB}`).update({ protectedUntil: 0 })
// Stärkeschutz: B hat weniger als ein Fünftel von A's Punkten. Vergeltung (B hat A angegriffen) hebt ihn auf.
await rejects(call('launchFleet', { target: uidB, ships: { jaeger: 40 } }), 'Stärkeschutz sperrt viel schwächere Ziele', 'Stärkeschutz')
await adb.doc(`players/${uidA}`).update({ [`foes.${uidB}`]: Date.now() - 60_000 })
const r2 = await call('launchFleet', { target: uidB, ships: { jaeger: 40 } })
ok((await adb.doc(`players/${uidB}`).get()).data().foes?.[uidA] > Date.now() - 60_000, 'Opfer darf 48 h lang zurückschlagen (Vergeltung vermerkt)')
const pa3 = (await getDoc(doc(db, 'players', uidA))).data()
ok(pa3.protectedUntil === 0, 'Angreifer verliert eigenen Neulingsschutz')

await signOut(auth)
await signInWithEmailAndPassword(auth, `b${rnd}@test.de`, 'geheim123')
const incoming = await getDocs(query(collection(db, 'fleets'), where('target', '==', uidB)))
ok(incoming.size === 1, 'B sieht den anrückenden Angriff')
await rejects(getDocs(query(collection(db, 'fleets'), where('owner', '==', uidA))), 'B kann A’s Flottenliste nicht abfragen', 'permission')

await adb.doc(`fleets/${r2.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await call('sync')      // B löst den Kampf als Verteidiger aus
const repsB = await getDocs(query(collection(db, 'reports'), where('participants', 'array-contains', uidB)))
ok(repsB.size === 1, 'B kann den Kampfbericht lesen')
const pb = (await getDoc(doc(db, 'players', uidB))).data()
const rb = repsB.docs[0].data()
ok(pb.defense.stachel === (rb.battle.defenderEnd.stachel ?? 0) + (rb.battle.defenderRebuilt.stachel ?? 0),
  `Verteidigung von B aktualisiert (Stacheltürme: ${pb.defense.stachel}, Sieger: ${rb.battle.winner})`)

// ───────────── Herden ─────────────
// (aktuell als B angemeldet)
const lib = requireFn('./lib/src/shared/economy.js')
const libWorld = requireFn('./lib/src/shared/world.js')
const asA = async () => { await signOut(auth); await signInWithEmailAndPassword(auth, `a${rnd}@test.de`, 'geheim123') }
const asB = async () => { await signOut(auth); await signInWithEmailAndPassword(auth, `b${rnd}@test.de`, 'geheim123') }
const rich = { res: { erz: 20000, kristall: 20000, plasma: 5000 }, lastUpdate: Date.now() }
await adb.doc(`players/${uidB}`).update(rich)
await adb.doc(`players/${uidA}`).update(rich)

const tag = `D${rnd.slice(0, 3).toUpperCase()}`
await rejects(call('createHerd', { name: 'X', tag, open: false }), 'zu kurzer Herdenname abgelehnt')
await rejects(call('createHerd', { name: 'Gute Herde', tag: 'x', open: false }), 'ungültiges Kürzel abgelehnt')
const hc = await call('createHerd', { name: `Dornbund ${rnd}`, tag, open: false, description: 'Test' })
const herdId = hc.data.herdId
const herdDoc = (await getDoc(doc(db, 'herds', herdId))).data()
ok(herdDoc?.leader === uidB && herdDoc.memberCount === 1, 'B gründet geschlossene Herde')
ok(Math.abs((await getDoc(doc(db, 'players', uidB))).data().res.erz - 19000) < 60, 'Gründungskosten abgezogen')
await rejects(call('createHerd', { name: 'Zweite', tag: 'ZWEI', open: true }), 'zweite Herde für B abgelehnt', 'bereits')

await asA()
await rejects(call('createHerd', { name: 'Kopie', tag, open: true }), 'doppeltes Kürzel abgelehnt', 'vergeben')
const jr = await call('joinHerd', { herdId })
ok(jr.data.joined === false, 'A stellt Aufnahmeanfrage (geschlossene Herde)')
ok((await getDoc(doc(db, 'herds', herdId, 'requests', uidA))).exists(), 'A sieht die eigene Anfrage')
await rejects(getDocs(collection(db, 'herds', herdId, 'messages')), 'Nicht-Mitglied kann Chat nicht lesen', 'permission')
await rejects(call('respondHerdRequest', { herdId, uid: uidA, accept: true }), 'A kann sich nicht selbst aufnehmen', 'permission')

await asB()
const reqs = await getDocs(collection(db, 'herds', herdId, 'requests'))
ok(reqs.size === 1, 'Anführer B sieht die Anfrage')
await call('respondHerdRequest', { herdId, uid: uidA, accept: true })
const h2 = (await getDoc(doc(db, 'herds', herdId))).data()
ok(h2.members.includes(uidA) && h2.memberCount === 2, 'A aufgenommen')
const colA = (await getDoc(doc(db, 'world', 'seraph7', 'colossi', uidA))).data()
ok(colA.herdTag === tag && colA.herdId === herdId, 'Kürzel öffentlich am Koloss von A')

// Chat
await asA()
await addDoc(collection(db, 'herds', herdId, 'messages'), { uid: uidA, name: `Nova${rnd}`, text: 'Hallo Herde!', createdAt: serverTimestamp() })
ok(true, 'A schreibt in den Herdenchat')
await rejects(addDoc(collection(db, 'herds', herdId, 'messages'), { uid: uidA, name: 'Fake', text: 'x', createdAt: serverTimestamp() }), 'falscher Absendername abgelehnt', 'permission')
await rejects(addDoc(collection(db, 'herds', herdId, 'messages'), { uid: uidA, name: `Nova${rnd}`, text: 'x'.repeat(301), createdAt: serverTimestamp() }), 'zu lange Nachricht abgelehnt', 'permission')
await rejects(addDoc(collection(db, 'herds', herdId, 'messages'), { uid: uidA, name: `Nova${rnd}`, text: '     ', createdAt: serverTimestamp() }), 'Chatnachricht nur aus Leerzeichen abgelehnt', 'permission')
const chat = await getDocs(collection(db, 'herds', herdId, 'messages'))
ok(chat.size === 1 && chat.docs[0].data().text === 'Hallo Herde!', 'Mitglied liest den Chat')

// Kein Angriff auf Verbündete
await rejects(call('launchFleet', { target: uidB, ships: { jaeger: 1 } }), 'Angriff auf Herdenmitglied abgelehnt', 'Herde')

// Herdenschatz und Herdenprojekte
await call('donateToHerd', { res: { erz: 5000, kristall: 3000, plasma: 1000 } })
let hT = (await getDoc(doc(db, 'herds', herdId))).data()
ok(hT.treasury.erz === 5000 && hT.treasury.plasma === 1000 && hT.log[0].text.includes('spendet'), 'A spendet in den Herdenschatz')
await rejects(call('donateToHerd', { res: { erz: 99_000_000 } }), 'Übermenge abgelehnt', 'Menge')
await rejects(call('donateToHerd', { res: { erz: 900_000 } }), 'Spende über Besitz abgelehnt', 'nicht')
await rejects(call('buyHerdProject', { project: 'brutverbund' }), 'Mitglied startet kein Projekt', 'Offiziere')
await rejects(call('grantFromHerd', { to: uidA, res: { erz: 10 } }), 'Mitglied zahlt nicht aus', 'Anführer')
await asB()
await rejects(call('buyHerdProject', { project: 'quatsch' }), 'unbekanntes Projekt abgelehnt', 'Unbekannt')
const bp = await call('buyHerdProject', { project: 'brutverbund' })
hT = (await getDoc(doc(db, 'herds', herdId))).data()
ok(bp.data.level === 1 && hT.projects.brutverbund === 1 && hT.treasury.erz === 1000 && hT.treasury.kristall === 500, 'Anführer baut Brutverbund aus dem Schatz')
await rejects(call('buyHerdProject', { project: 'leitstrahl' }), 'zu wenig im Schatz abgelehnt', 'fehlt')
await adb.doc(`players/${uidA}`).update({ 'res.erz': 0, 'stats.donated': 5000 })
const erzA0 = (await adb.doc(`players/${uidA}`).get()).data().res.erz
await call('grantFromHerd', { to: uidA, res: { erz: 1000 } })
const erzA1 = (await adb.doc(`players/${uidA}`).get()).data().res.erz
hT = (await getDoc(doc(db, 'herds', herdId))).data()
ok(hT.treasury.erz === 0 && erzA1 - erzA0 >= 1000, 'Anführer zahlt A aus dem Schatz aus')
ok((await adb.doc(`players/${uidA}`).get()).data().stats.donated === 4000, 'Ausgezahltes zählt nicht mehr als Spende')
await rejects(call('grantFromHerd', { to: uidB, res: { erz: 1 } }), 'Anführer zahlt sich nicht selbst aus', 'selbst')
await rejects(call('grantFromHerd', { to: uidA, res: { erz: 1 } }), 'Auszahlung über Schatz abgelehnt', 'Herdenschatz')
// Brutverbund verkürzt die Zucht (−4 %)
await adb.doc(`players/${uidB}`).update({ 'buildings.werft': 1, unitQueue: [], lastUpdate: Date.now() })
await call('buildUnits', { unit: 'jaeger', count: 1 })
const uq = (await adb.doc(`players/${uidB}`).get()).data().unitQueue
const libUnits = requireFn('./lib/src/shared/units.js')
const baseMs = libUnits.unitTime('jaeger', 1, lib.WORLD_SPEED)
const pBq = (await adb.doc(`players/${uidB}`).get()).data()
const libGenome = requireFn('./lib/src/shared/genome.js'), libRelics = requireFn('./lib/src/shared/relics.js'), libEco = requireFn('./lib/src/shared/economy.js')
const otherMult = libGenome.breedMult(pBq.genes ?? {}) * libRelics.relicBreed(pBq.relics) * libEco.holoBreed(pBq.buildings?.holokammer) * requireFn('./lib/src/shared/events.js').eventBreedMult(Date.now())
ok(Math.abs(uq[uq.length - 1].unitMs - Math.max(1000, Math.round(baseMs * 0.96 * otherMult))) <= 2, `Brutverbund: Zuchtzeit ${uq[uq.length - 1].unitMs} ms (ohne Herde ${Math.round(baseMs * otherMult)} ms)`)
await adb.doc(`players/${uidB}`).update({ unitQueue: [] })
await asA()

// Schwarmresonanz serverseitig: A auf B's Bahn setzen, eine Stunde Produktion nachrechnen
const colB = (await adb.doc(`world/seraph7/colossi/${uidB}`).get()).data()
const twinParams = { baseRadius: colB.baseRadius, wobble: colB.wobble, wobblePeriodH: colB.wobblePeriodH, periodH: colB.periodH, phase: colB.phase }
await adb.doc(`world/seraph7/colossi/${uidA}`).update(twinParams)
const t0 = Date.now() - 3_600_000
await adb.doc(`players/${uidA}`).update({ res: { erz: 0, kristall: 0, plasma: 0 }, lastUpdate: t0, queue: null })
await call('sync')
const pReso = (await getDoc(doc(db, 'players', uidA))).data()
const colA2 = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
const { belts: sysBelts } = libWorld.generateSystem(libWorld.WORLD_SEED)
const withAlly = lib.produce({ ...pReso, lastUpdate: t0 }, colA2, sysBelts, t0, pReso.lastUpdate, [colB])
const alone = lib.produce({ ...pReso, lastUpdate: t0 }, colA2, sysBelts, t0, pReso.lastUpdate, [])
ok(Math.abs(pReso.res.erz - withAlly.erz) < 1 && withAlly.erz > alone.erz * 1.04,
  `Server rechnet Schwarmresonanz ein (${pReso.res.erz.toFixed(1)} Erz statt ${alone.erz.toFixed(1)})`)

// ───────────── Herde: Sammelangriff, Herdenhilfe, Wochenziel (v0.100) ─────────────
{
const rallyShips = { jaeger: 0, frachter: 0, lanze: 300, spaeher: 0, wespe: 0, rochen: 0, tragwal: 0, leviathan: 0 }
for (const u of [uidA, uidB]) await adb.doc(`players/${u}`).update({ ships: rallyShips, 'buildings.nervenzentrum': 2, queue: null, queue2: null, research: null, research2: null, lastUpdate: Date.now() })
const lanzeOf = async (u) => (await adb.doc(`players/${u}`).get()).data().ships.lanze
await asB()
await rejects(call('openRally', { target: 'urkoloss', hours: 3 }), 'Sammeldauer muss eine Vorgabe sein', 'Sammeldauer')
await rejects(call('openRally', { target: 'brutmutter', hours: 1 }), 'kein Sammelangriff auf die Brutmutter', 'Ziel')
await rejects(call('openRally', { target: uidA, hours: 1 }), 'kein Sammelangriff auf Spieler', 'Ziel')
const rl = await call('openRally', { target: 'urkoloss', hours: 1 })
const rid = rl.data.rallyId
await rejects(call('openRally', { target: 'urkoloss', hours: 1 }), 'nur ein offener Sammelangriff je Herde', 'sammelt schon')
ok((await getDoc(doc(db, 'rallies', rid))).data().status === 'open', 'Mitglied liest den Sammelangriff der Herde')
await rejects(call('joinRally', { rallyId: rid, ships: {} }), 'ohne Schiffe abgelehnt', 'mindestens')
await rejects(call('joinRally', { rallyId: rid, ships: { lanze: 999 } }), 'mehr Schiffe als vorhanden abgelehnt', 'genug')
await rejects(call('joinRally', { rallyId: 'gibtsnicht', ships: { lanze: 1 } }), 'unbekannter Sammelangriff abgelehnt', 'existiert')
await call('joinRally', { rallyId: rid, ships: { lanze: 200 } })
ok(await lanzeOf(uidB) === 100 && (await adb.doc(`rallies/${rid}`).get()).data().contrib[uidB].ships.lanze === 200, 'Organisator zahlt 200 Lanzen in den Sammelpunkt ein')
await call('withdrawRally', { rallyId: rid })
ok(await lanzeOf(uidB) === 300, 'Zurückholen gibt alle Schiffe zurück')
await call('joinRally', { rallyId: rid, ships: { lanze: 120 } })
await call('joinRally', { rallyId: rid, ships: { lanze: 30 } })
ok((await adb.doc(`rallies/${rid}`).get()).data().contrib[uidB].ships.lanze === 150, 'Mehrfaches Einzahlen addiert sich')
await asA()
await rejects(call('cancelRally', { rallyId: rid }), 'einfaches Mitglied bricht nicht ab', 'Organisator')
await call('joinRally', { rallyId: rid, ships: { lanze: 250 } })
await rejects(call('launchRally', { rallyId: rid }), 'einfaches Mitglied startet nicht vor Ablauf', 'Sammelfensters')
await asB()
const lr = await call('launchRally', { rallyId: rid })
ok(lr.data.launched === true, 'Organisator startet den Sammelangriff früh')
const rfs = await adb.collection('fleets').where('rallyId', '==', rid).get()
const rf = rfs.docs.map((d) => ({ id: d.id, ...d.data() }))
const rLead = rf.find((f) => !f.jointId), rFol = rf.find((f) => f.jointId)
ok(rf.length === 2 && rLead.owner === uidB && rFol.owner === uidA && rFol.jointId === rLead.id, 'zwei Flotten: Anführer (Organisator) und angeschlossene Flotte')
ok(rLead.arriveAt === rFol.arriveAt && rLead.bossKey === `h-${herdId}` && rFol.bossKey === rLead.bossKey, 'gemeinsamer Einschlag, beide auf der Leiter der eigenen Herde')
ok(await lanzeOf(uidA) === 50 && await lanzeOf(uidB) === 150, 'Schiffe verlassen den Bestand genau einmal')
const rRaid = await adb.doc(`herds/${herdId}/raids/${rLead.id}`).get()
ok(rRaid.exists && rRaid.data().members.includes(`Nova${rnd}`), 'Herdenangriff-Eintrag mit Beteiligten')
const rDoc = (await adb.doc(`rallies/${rid}`).get()).data()
ok(rDoc.status === 'launched' && rDoc.openUntil === undefined && rDoc.leaderId === rLead.id, 'Sammelangriff als gestartet markiert (kein Eintrag mehr im Zeitplan)')
await rejects(call('launchRally', { rallyId: rid }), 'zweiter Start abgelehnt', 'schon gestartet')
await rejects(call('withdrawRally', { rallyId: rid }), 'nach dem Start kein Zurückholen', 'gestartet')
// Einschlag: Kampf mit beiden Flotten, Schaden für beide in der Herdenleiter
await adb.doc(`fleets/${rLead.id}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await call('sync')
const rBoss = (await adb.doc(`world/seraph7/boss/urkoloss__h-${herdId}`).get()).data()
ok(rBoss && rBoss.damage[uidA] > 0 && rBoss.damage[uidB] > 0, `Sammelangriff: Schaden für beide Teilnehmer (${Math.round(rBoss?.damage[uidA] ?? 0)} / ${Math.round(rBoss?.damage[uidB] ?? 0)})`)

// Start nach Ablauf durch ein einfaches Mitglied, Abbruch gibt Schiffe zurück
for (const u of [uidA, uidB]) await adb.doc(`players/${u}`).update({ ships: rallyShips, lastUpdate: Date.now() })
for (const f of (await adb.collection('fleets').where('rallyId', '==', rid).get()).docs) await f.ref.delete()
const rl2 = await call('openRally', { target: 'urkoloss', hours: 0.5 })
await asA()
await call('joinRally', { rallyId: rl2.data.rallyId, ships: { lanze: 40 } })
await rejects(call('openRally', { target: 'urkoloss', hours: 1 }), 'neuer Sammelangriff erst nach Ende des alten', 'sammelt schon')
await adb.doc(`rallies/${rl2.data.rallyId}`).update({ closesAt: Date.now() - 1000, openUntil: Date.now() - 1000 })
const dueL = await call('launchRally', { rallyId: rl2.data.rallyId })
ok(dueL.data.launched === true && await lanzeOf(uidA) === 260, 'Nach Ablauf startet jedes Mitglied; allein fliegt die Flotte normal')
for (const f of (await adb.collection('fleets').where('rallyId', '==', rl2.data.rallyId).get()).docs) await f.ref.delete()
await asB()
const rl3 = await call('openRally', { target: 'urkoloss', hours: 1 })
await asA()
await adb.doc(`players/${uidA}`).update({ ships: rallyShips })
await call('joinRally', { rallyId: rl3.data.rallyId, ships: { lanze: 60 } })
await asB()
await call('cancelRally', { rallyId: rl3.data.rallyId })
const rc = (await adb.doc(`rallies/${rl3.data.rallyId}`).get()).data()
ok(rc.status === 'cancelled' && rc.openUntil === undefined && await lanzeOf(uidA) === 300, 'Abbruch: Schiffe aller Beteiligten zurück')
ok((await adb.doc(`herds/${herdId}`).get()).data().log.some((e) => e.text.includes('Sammelangriff')), 'Herdenchronik nennt den Sammelangriff')
// Flottenslot beim Start: Wer inzwischen alle Slots belegt hat, bekommt seine Schiffe zurück, der Rest fliegt
for (const u of [uidA, uidB]) await adb.doc(`players/${u}`).update({ ships: rallyShips, lastUpdate: Date.now() })
const rl4 = await call('openRally', { target: 'urkoloss', hours: 1 })
await call('joinRally', { rallyId: rl4.data.rallyId, ships: { lanze: 40 } })
await asA()
await call('joinRally', { rallyId: rl4.data.rallyId, ships: { lanze: 40 } })
const dummies = []
for (let i = 0; i < 5; i++) { const d = adb.collection('fleets').doc(); await d.set({ owner: uidA, mission: 'attack', status: 'outbound', ships: {}, target: 'x', targetKind: 'wild' }); dummies.push(d) }
await asB()
const l4 = await call('launchRally', { rallyId: rl4.data.rallyId })
const l4f = (await adb.collection('fleets').where('rallyId', '==', rl4.data.rallyId).get()).docs.map((d) => d.data())
// Sammelangriff abbrechen, obwohl ein Konto im Sammelpunkt inzwischen gelöscht ist: der Abbruch gelingt, es entsteht kein halbes Dokument
const rl5 = await call('openRally', { target: 'urkoloss', hours: 1 })
await adb.doc(`rallies/${rl5.data.rallyId}`).update({ 'contrib.geistvE': { name: 'Geist', ships: { lanze: 5 }, at: Date.now(), mults: { speed: 1, hull: 1, attack: 1, shield: 1, cargo: 1 } } })
await call('cancelRally', { rallyId: rl5.data.rallyId })
ok((await adb.doc(`rallies/${rl5.data.rallyId}`).get()).data().status === 'cancelled' && !(await adb.doc('players/geistvE').get()).exists, 'Abbruch mit gelöschtem Konto im Sammelpunkt klappt ohne halbes Dokument')
// Tarnnebel nicht mit Schiffen im Sammelpunkt (sonst startet der Sammelangriff aus dem Nebel)
for (const d of (await adb.collection('fleets').where('rallyId', '==', rl4.data.rallyId).get()).docs) await d.ref.delete()
const rl6 = await call('openRally', { target: 'urkoloss', hours: 1 })
await adb.doc(`players/${uidB}`).update({ ships: rallyShips, lastUpdate: Date.now() })
await call('joinRally', { rallyId: rl6.data.rallyId, ships: { lanze: 10 } })
await rejects(call('startCloak'), 'Tarnnebel mit Schiffen im Sammelpunkt abgelehnt', 'Sammelpunkt')
await call('cancelRally', { rallyId: rl6.data.rallyId })
ok(l4.data.launched === true && l4f.length === 1 && l4f[0].owner === uidB && await lanzeOf(uidA) === 300, 'Sammelangriff: Mitglied ohne freien Flottenslot fliegt nicht mit, Schiffe zurück')
for (const d of dummies) await d.delete()
for (const f of (await adb.collection('fleets').where('rallyId', '==', rl4.data.rallyId).get()).docs) await f.ref.delete()
for (const u of [uidA, uidB]) await adb.doc(`players/${u}`).update({ ships: rallyShips, lastUpdate: Date.now() })

// Herdenhilfe
await adb.doc(`players/${uidB}`).update({ queue: { building: 'erzbohrer', level: 9, startAt: Date.now() - 1000, finishAt: Date.now() + 3_600_000 }, lastUpdate: Date.now() })
const qBefore = (await adb.doc(`players/${uidB}`).get()).data().queue.finishAt
await asA()
const hh = await call('herdHelp')
const qAfter = (await adb.doc(`players/${uidB}`).get()).data()
ok(hh.data.helped === 1 && qBefore - qAfter.queue.finishAt > 100_000 && qBefore - qAfter.queue.finishAt <= 300_000 && qAfter.helps.queue.includes(uidA), `Herdenhilfe verkürzt den Bau um ${Math.round((qBefore - qAfter.queue.finishAt) / 1000)} s`)
await rejects(call('herdHelp'), 'derselbe Helfer hilft einem Auftrag nur einmal', 'nichts zu verkürzen')
await asB()
await rejects(call('herdHelp'), 'ohne Aufträge anderer nichts zu helfen', 'nichts zu verkürzen')

// Wochenziel
const hg = (await adb.doc(`herds/${herdId}`).get()).data().goal
ok(hg && hg.pts >= 17 && hg.by[uidA] >= 9 && hg.by[uidB] >= 8, `Wochenziel zählt Spenden, Hilfe und Sammelangriff (${hg?.pts} Punkte)`)
await asA()
await rejects(call('claimHerdGoal'), 'Belohnung erst bei erreichtem Ziel', 'noch nicht')
await adb.doc(`herds/${herdId}`).update({ goal: { week: hg.week, pts: 80, by: { [uidA]: 30, [uidB]: 40 } } })
const chBefore = (await adb.doc(`players/${uidA}`).get()).data().chronit ?? 0
const gcl = await call('claimHerdGoal')
ok(((await adb.doc(`players/${uidA}`).get()).data().chronit ?? 0) === chBefore + 5, 'Belohnung des Wochenziels: +5 Chronit')
ok(gcl.data.res && gcl.data.res.erz + gcl.data.res.kristall + gcl.data.res.plasma > 0, 'Belohnung des Wochenziels bringt auch Rohstoffe (zwei Tagesbelohnungen)')
await rejects(call('claimHerdGoal'), 'Belohnung nur einmal je Woche', 'schon abgeholt')
await adb.doc(`players/${uidB}`).update({ queue: null })
await asA()
}

// v0.106 k2: Herde ausbauen (B = Anführer, A = Mitglied; am Ende wieder als A angemeldet)
{
const hRef = adb.doc(`herds/${herdId}`)
const hk = async () => (await hRef.get()).data()
const resOf = async (u) => (await adb.doc(`players/${u}`).get()).data().res
await hRef.update({ treasury: { erz: 30000, kristall: 20000, plasma: 10000 }, mothership: null })
// Forschung
await asA()
await rejects(call('k2Tech', { key: 'foerderung', level: 1 }), 'k2: Mitglied startet keine Forschung', 'Recht')
await asB()
await rejects(call('k2Tech', { key: 'quatsch', level: 1 }), 'k2: unbekannte Forschung abgelehnt', 'Unbekannte')
await rejects(call('k2Tech', { key: 'foerderung', level: 9 }), 'k2: ungültige Stufe abgelehnt', 'Stufe')
await rejects(call('k2Tech', { key: 'foerderung', level: 2 }), 'k2: Stufen nur der Reihe nach', 'Reihe')
const t1 = await call('k2Tech', { key: 'foerderung', level: 1 })
let k2h = await hk()
ok(t1.data.level === 1 && k2h.k2.tech.foerderung === 1 && k2h.treasury.erz === 24000, 'k2: Forschung Stufe 1 aus dem Herdenschatz bezahlt')
const t1b = await call('k2Tech', { key: 'foerderung', level: 1 })
k2h = await hk()
ok(t1b.data.dup === true && k2h.treasury.erz === 24000, 'k2: Wiederholung der Forschung kostet nichts')
await hRef.update({ treasury: { erz: 0, kristall: 0, plasma: 0 } })
await rejects(call('k2Tech', { key: 'hilfe', level: 1 }), 'k2: zu wenig im Herdenschatz abgelehnt', 'fehlt')
// Rechte und Rekruten
await asA()
await rejects(call('k2Perms', { perms: { pin: 'member' } }), 'k2: nur der Anführer stellt Rechte ein', 'Anführer')
const msgs = await getDocs(collection(db, 'herds', herdId, 'messages'))
const msgId = msgs.docs.find((d) => d.data().uid === uidA).id
await rejects(call('pinChat', { msgId, pin: true }), 'k2: Mitglied heftet ohne Recht nichts an', 'Recht')
await asB()
await rejects(call('k2Perms', { perms: { give: 'member' } }), 'k2: Rohstoffrecht nicht an Mitglieder', 'Ungültige')
await rejects(call('k2Perms', { perms: { quatsch: 'officer' } }), 'k2: unbekanntes Recht abgelehnt', 'Ungültige')
await rejects(call('k2Perms', {}), 'k2: leere Rechte-Änderung abgelehnt', 'Nichts')
await call('k2Perms', { perms: { pin: 'member', poll: 'member' } })
ok((await hk()).k2.perms.pin === 'member', 'k2: Rechte gespeichert')
await asA()
await call('pinChat', { msgId, pin: true })
ok(((await hk()).pins ?? []).some((p) => p.id === msgId), 'k2: Mitglied heftet an, weil der Anführer es erlaubt hat')
await call('pinChat', { msgId, pin: false })
await asB()
await call('k2Perms', { perms: { pin: 'officer', poll: 'member' } })
await call('k2Perms', { recruit: { uid: uidA, on: true } })
ok((await hk()).k2.recruits.includes(uidA), 'k2: Rekrut ernannt')
await rejects(call('k2Perms', { recruit: { uid: uidB, on: true } }), 'k2: Anführer wird kein Rekrut', 'Rekrut')
// Herdenlager
await adb.doc(`players/${uidB}`).update({ res: { erz: 2500, kristall: 2500, plasma: 2500 }, lastUpdate: Date.now() })
await adb.doc(`players/${uidA}`).update({ res: { erz: 4900, kristall: 100, plasma: 100 }, lastUpdate: Date.now() })
await rejects(call('k2Store', { op: 'deposit', res: { erz: 10 } }), 'k2: Lager ohne Anfrage-Kennung abgelehnt', 'Anfrage')
await rejects(call('k2Store', { op: 'deposit', res: { erz: 1.5 }, reqId: 'e2e-req-00' }), 'k2: Dezimalmenge abgelehnt', 'Mengen')
await rejects(call('k2Store', { op: 'deposit', res: {}, reqId: 'e2e-req-00' }), 'k2: leere Einlage abgelehnt', 'Mengen')
await rejects(call('k2Store', { op: 'deposit', res: { erz: 40000 }, reqId: 'e2e-req-01' }), 'k2: Einlage über Besitz abgelehnt', 'nicht')
await call('k2Store', { op: 'deposit', res: { erz: 2000 }, reqId: 'e2e-req-02' })
k2h = await hk()
const erzB1 = (await resOf(uidB)).erz
ok(k2h.k2.store.res.erz === 2000 && k2h.k2.cnt.stored === 2000 && erzB1 < 700, 'k2: Einlage im Herdenlager, Rohstoffe abgezogen')
const dupS = await call('k2Store', { op: 'deposit', res: { erz: 2000 }, reqId: 'e2e-req-02' })
ok(dupS.data.dup === true && (await hk()).k2.store.res.erz === 2000 && (await resOf(uidB)).erz >= erzB1 && (await resOf(uidB)).erz < erzB1 + 100, 'k2: Wiederholte Anfrage legt nichts doppelt ein')
await asA()
await rejects(call('k2Store', { op: 'give', to: uidA, res: { erz: 100 }, reqId: 'e2e-req-03' }), 'k2: Mitglied verteilt nicht', 'Recht')
await asB()
await rejects(call('k2Store', { op: 'give', to: uidB, res: { erz: 100 }, reqId: 'e2e-req-04' }), 'k2: nicht an sich selbst verteilen', 'selbst')
await rejects(call('k2Store', { op: 'give', to: uidA, res: { erz: 100 }, reqId: 'e2e-req-05' }), 'k2: nur an Mitglieder in Not', 'Not')
await adb.doc(`players/${uidA}`).update({ res: { erz: 100, kristall: 100, plasma: 100 }, lastUpdate: Date.now() })
await rejects(call('k2Store', { op: 'give', to: uidA, res: { erz: 3000 }, reqId: 'e2e-req-06' }), 'k2: mehr als im Lager abgelehnt', 'Herdenlager')
await call('k2Store', { op: 'give', to: uidA, res: { erz: 1500 }, reqId: 'e2e-req-08' })
k2h = await hk()
ok(k2h.k2.store.res.erz === 500 && k2h.k2.store.got[uidA] === 1500 && (await resOf(uidA)).erz >= 1600 && k2h.k2.store.log.length >= 2, 'k2: Verteilung an Mitglied in Not, mit Protokoll')
await call('k2Store', { op: 'give', to: uidA, res: { erz: 1500 }, reqId: 'e2e-req-08' })
ok((await hk()).k2.store.res.erz === 500, 'k2: Wiederholte Verteilung zahlt nicht doppelt')
// Kalender
const inH = (h) => Date.now() + h * 3_600_000
await asA()
await rejects(call('k2Event', { op: 'add', kind: 'meet', at: inH(2) }), 'k2: Mitglied legt ohne Recht keinen Termin an', 'Recht')
await asB()
await rejects(call('k2Event', { op: 'add', kind: 'quatsch', at: inH(2) }), 'k2: unbekannte Terminart abgelehnt', 'Terminart')
await rejects(call('k2Event', { op: 'add', kind: 'meet', at: Date.now() - 1000 }), 'k2: Termin in der Vergangenheit abgelehnt', 'Zukunft')
await rejects(call('k2Event', { op: 'add', kind: 'meet', at: inH(24 * 40) }), 'k2: Termin zu weit voraus abgelehnt', '30 Tage')
await call('k2Event', { op: 'add', kind: 'rally', title: 'Urkoloss um acht', at: inH(2) })
k2h = await hk()
const evId = k2h.k2.events[0].id
ok(k2h.k2.events.length === 1 && k2h.k2.events[0].rsvp[uidB] === 'y' && k2h.k2.events[0].title === 'Urkoloss um acht', 'k2: Termin angelegt, Ersteller sagt zu')
await asA()
await call('k2Event', { op: 'rsvp', id: evId, v: 'm' })
await call('k2Event', { op: 'rsvp', id: evId, v: 'm' })
ok((await hk()).k2.events[0].rsvp[uidA] === 'm', 'k2: Zusage „vielleicht“ gespeichert (Wiederholung unschädlich)')
await rejects(call('k2Event', { op: 'rsvp', id: evId, v: 'x' }), 'k2: unbekannte Zusage abgelehnt', 'Zusage')
await rejects(call('k2Event', { op: 'del', id: evId }), 'k2: Mitglied löscht fremden Termin nicht', 'Recht')
await rejects(call('k2Event', { op: 'rsvp', id: 'gibtsnicht', v: 'y' }), 'k2: unbekannter Termin abgelehnt', 'nicht mehr')
await asB()
await call('k2Event', { op: 'del', id: evId })
ok((await hk()).k2.events.length === 0, 'k2: Ersteller löscht den Termin')
// Umfragen
await rejects(call('k2Poll', { op: 'create', q: 'Wann?', opts: ['nur eine'] }), 'k2: Umfrage mit einer Antwort abgelehnt', '2 bis 4')
await call('k2Poll', { op: 'create', q: 'Wann greifen wir an?', opts: ['Heute', 'Morgen', 'Am Wochenende'] })
k2h = await hk()
const pollId = k2h.k2.polls[0].id
ok(k2h.k2.polls.length === 1 && k2h.k2.polls[0].until - k2h.k2.polls[0].at === 48 * 3_600_000, 'k2: Umfrage mit 48 Stunden Laufzeit')
await asA()
await call('k2Poll', { op: 'vote', id: pollId, choice: 1 })
await call('k2Poll', { op: 'vote', id: pollId, choice: 2 })
ok((await hk()).k2.polls[0].votes[uidA] === 2, 'k2: Stimme ändern erlaubt, nur eine Stimme je Mitglied')
await rejects(call('k2Poll', { op: 'vote', id: pollId, choice: 7 }), 'k2: unbekannte Antwort abgelehnt', 'Antwort')
await asB()
await call('k2Poll', { op: 'close', id: pollId })
await asA()
await rejects(call('k2Poll', { op: 'vote', id: pollId, choice: 0 }), 'k2: nach dem Ende keine Stimmen mehr', 'beendet')
// Aushang
await rejects(call('k2Recruit', { on: true, lang: 'de', act: 'mid', goal: 'build', text: 'Hallo' }), 'k2: Mitglied bearbeitet den Aushang nicht', 'Recht')
await asB()
await rejects(call('k2Recruit', { on: true, lang: 'xx', act: 'mid', goal: 'build', text: '' }), 'k2: Aushang mit unbekannter Sprache abgelehnt', 'Sprache')
await call('k2Recruit', { on: true, lang: 'de', act: 'high', goal: 'fight', text: 'Wir jagen Urkolosse' })
const adDoc = (await getDoc(doc(db, 'herds', herdId))).data()
ok(adDoc.k2.recruit.on === true && adDoc.k2.recruit.goal === 'fight', 'k2: Aushang öffentlich in der Herdenliste lesbar')
// Kartenziel
await rejects(call('k2Target', { id: 'gibtsnicht' }), 'k2: unbekanntes Kartenziel abgelehnt', 'gibt es nicht')
await call('k2Target', { id: uidA })
k2h = await hk()
ok(k2h.k2.target.id === uidA && k2h.k2.target.label.length > 0, 'k2: Kartenziel gesetzt')
await asA()
await rejects(call('k2Target', { clear: true }), 'k2: Mitglied entfernt das Kartenziel nicht', 'Recht')
await asB()
await call('k2Target', { clear: true })
ok((await hk()).k2.target === null, 'k2: Kartenziel entfernt')
// Erfolge
await hRef.update({ bossKills: 1 })
const ac1 = await call('k2Achieve')
ok(ac1.data.added.includes('boss1') && typeof (await hk()).k2.ach.boss1 === 'number', 'k2: Erfolg „Kolossjäger“ eingetragen')
const ac2 = await call('k2Achieve')
ok(ac2.data.added.length === 0, 'k2: Erfolge werden nicht doppelt eingetragen')
// Forschung „Gemeinsame Werkbank“ verstärkt die Herdenhilfe
await hRef.update({ 'k2.tech.hilfe': 5 })
await adb.doc(`players/${uidB}`).update({ queue: { building: 'erzbohrer', level: 10, startAt: Date.now() - 1000, finishAt: Date.now() + 3_600_000 }, lastUpdate: Date.now() })
const qB0 = (await adb.doc(`players/${uidB}`).get()).data().queue.finishAt
await asA()
await call('herdHelp')
const qB1 = (await adb.doc(`players/${uidB}`).get()).data().queue.finishAt
ok(qB0 - qB1 >= 200_000 && qB0 - qB1 <= 450_000, `k2: Herdenhilfe mit Forschung kürzt stärker (${Math.round((qB0 - qB1) / 1000)} s)`)
await adb.doc(`players/${uidB}`).update({ queue: null })
await asB()
await call('k2Perms', { recruit: { uid: uidA, on: false } })
await asA()
}

// v0.106 k5: Herde p6 – Bauwerk, Banner, Rollen, Chat-Reaktionen, Anheften
// (Voraussetzung: A ist Mitglied, B Anführer von `herdId`; aktuell angemeldet ist A. Der Zustand wird am Ende zurückgesetzt.)
{
  const { FieldValue: FV } = requireFn('firebase-admin/firestore')
  const hRef = adb.doc(`herds/${herdId}`)
  const keepA = (await adb.doc(`players/${uidA}`).get()).data()
  const keepH = (await hRef.get()).data()
  await asA()
  await adb.doc(`players/${uidA}`).update({ res: { erz: 40000, kristall: 20000, plasma: 5000 }, queue: null, queue2: null, lastUpdate: Date.now() })
  const donated0 = (await adb.doc(`players/${uidA}`).get()).data().stats?.donated ?? 0
  // Herdenbauwerk: Spenden, Stufenaufstieg, Grenzen
  await rejects(call('donateMonument', { res: { erz: 0 } }), 'Bauwerk: leere Spende abgelehnt', 'Menge')
  await rejects(call('donateMonument', { res: { erz: 99_000_000 } }), 'Bauwerk: Übermenge abgelehnt', 'Menge')
  await rejects(call('donateMonument', { res: { erz: 1.5 } }), 'Bauwerk: Kommazahl abgelehnt', 'Menge')
  await rejects(call('donateMonument', { res: { plasma: 500_000 } }), 'Bauwerk: mehr als vorhanden abgelehnt', 'So viel')
  await call('donateMonument', { res: { erz: 2000, kristall: 1000 } })
  let h6 = (await hRef.get()).data()
  ok(h6.monument?.level === 0 && h6.monument.pts === 3500 && h6.monument.donors?.[uidA] === 3500, `Bauwerk: Spende zählt (Erz 1, Kristall 1,5): ${h6.monument?.pts} Punkte`)
  ok(((await adb.doc(`players/${uidA}`).get()).data().stats?.donated ?? 0) === donated0 + 3000, 'Bauwerk: Spende zählt für die Spendenstatistik')
  const up6 = await call('donateMonument', { res: { erz: 16500 } })
  h6 = (await hRef.get()).data()
  ok(up6.data.level === 1 && up6.data.ups === 1 && h6.monument.level === 1 && h6.monument.pts === 0 && h6.log.some((e) => e.text.includes('Herdenbauwerk')), 'Bauwerk: Stufe 1 erreicht, Chronik nennt es')
  await hRef.update({ monument: { level: 10, pts: 0, donors: { [uidA]: 1 } } })
  await rejects(call('donateMonument', { res: { erz: 100 } }), 'Bauwerk: Stufe 10 nimmt nichts mehr an', 'vollendet')
  // Bonus in der Produktion: Stufe 5 = +5 % Förderung, vom Server eingerechnet
  await hRef.update({ monument: { level: 5, pts: 0, donors: {} } })
  const t6 = Date.now() - 3_600_000
  await adb.doc(`players/${uidA}`).update({ res: { erz: 0, kristall: 0, plasma: 0 }, lastUpdate: t6, queue: null, queue2: null, buildQueue: [], nightPlan: [] })
  await call('sync')
  const pM = (await adb.doc(`players/${uidA}`).get()).data()
  const cA6 = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
  const allies6 = (await Promise.all((keepH.members ?? []).filter((m) => m !== uidA).map(async (m) => (await adb.doc(`world/seraph7/colossi/${m}`).get()).data()))).filter(Boolean)
  const belts6 = libWorld.generateSystem(libWorld.WORLD_SEED).belts
  let k2m = 1   // Forschung „Erzadern-Kartografie“ der Herde (k2) wirkt zusätzlich, falls vorhanden
  try { k2m = requireFn('./lib/src/shared/k2herd.js').k2FoerderMult(keepH) } catch { k2m = 1 }
  const withM = lib.produce({ ...pM, lastUpdate: t6 }, cA6, belts6, t6, pM.lastUpdate, allies6, 1.05 * k2m)
  const noM = lib.produce({ ...pM, lastUpdate: t6 }, cA6, belts6, t6, pM.lastUpdate, allies6, k2m)
  ok(Math.abs(pM.res.erz - withM.erz) < 1 && withM.erz > noM.erz * 1.04 && withM.erz < noM.erz * 1.06, `Bauwerk Stufe 5: Server rechnet +5 % Förderung (${pM.res.erz.toFixed(1)} Erz statt ${noM.erz.toFixed(1)})`)
  // Banner: nur Anführung (Anführer und Offiziere)
  await rejects(call('setHerdBanner', { c: 1, c2: 2, i: 'crown', p: 'stars' }), 'Banner: einfaches Mitglied darf nicht', 'Anführer')
  await asB()
  await rejects(call('setHerdBanner', { c: 99, c2: 2, i: 'crown', p: 'stars' }), 'Banner: ungültige Farbe abgelehnt', 'Ungültig')
  await rejects(call('setHerdBanner', { c: 1, c2: 2, i: 'drache', p: 'stars' }), 'Banner: unbekanntes Symbol abgelehnt', 'Ungültig')
  await rejects(call('setHerdBanner', { c: 1, c2: 2, i: 'crown', p: 'karo' }), 'Banner: unbekanntes Muster abgelehnt', 'Ungültig')
  await call('setHerdBanner', { c: 1, c2: 2, i: 'crown', p: 'stars' })
  h6 = (await hRef.get()).data()
  ok(h6.banner?.c === 1 && h6.banner.c2 === 2 && h6.banner.i === 'crown' && h6.banner.p === 'stars', 'Banner gespeichert')
  await call('setHerdRole', { uid: uidA, role: 'officer' })
  await asA()
  await call('setHerdBanner', { c: 3, c2: 4, i: 'shield', p: 'rings' })
  ok((await hRef.get()).data().banner?.p === 'rings', 'Banner: Offizier darf es ändern')
  await asB()
  await call('setHerdRole', { uid: uidA, role: 'member' })
  // Rollen der Woche
  await asA()
  await rejects(call('pickHerdRole', { role: 'zauberer' }), 'Rolle: unbekannte Rolle abgelehnt', 'Unbekannte')
  await call('pickHerdRole', { role: 'sammler' })
  h6 = (await hRef.get()).data()
  ok(h6.roles?.picks?.[uidA]?.role === 'sammler', 'Rolle gewählt')
  await rejects(call('pickHerdRole', { role: 'kaempfer' }), 'Rolle: zweite Wahl in derselben Woche abgelehnt', 'schon')
  await rejects(call('claimHerdRole'), 'Rolle: Belohnung ohne Beitrag abgelehnt', 'Trage zuerst')
  await adb.doc(`players/${uidA}`).update({ 'stats.trades': FV.increment(5) })
  const sy6 = await call('syncHerdRole')
  ok(sy6.data.contrib === 5 && (await hRef.get()).data().roles.prog[uidA] === 5, 'Rolle: Beitrag 5 gemeldet')
  await rejects(call('claimHerdRole'), 'Rolle: Belohnung vor erreichtem Ziel abgelehnt', 'noch nicht erreicht')
  await adb.doc(`players/${uidA}`).update({ 'stats.trades': FV.increment(30) })
  ok((await call('syncHerdRole')).data.contrib === 20, 'Rolle: Beitrag je Mitglied bei 20 gedeckelt')
  const chr0 = (await adb.doc(`players/${uidA}`).get()).data().chronit ?? 0
  const cl6 = await call('claimHerdRole')
  const aAfter6 = (await adb.doc(`players/${uidA}`).get()).data()
  ok(cl6.data.chronit === 3 && aAfter6.chronit === chr0 + 3 && !!aAfter6.roleClaimed, 'Rolle: Ziel erreicht, 3 Chronit und Rohstoffe abgeholt')
  await rejects(call('claimHerdRole'), 'Rolle: Belohnung nur einmal je Woche', 'schon abgeholt')
  // Chat: Reaktionen
  const mref6 = await addDoc(collection(db, 'herds', herdId, 'messages'), { uid: uidA, name: `Nova${rnd}`, text: 'k5: Reaktionen und Anheften', createdAt: serverTimestamp() })
  const msg6 = mref6.id
  await rejects(call('reactChat', { msgId: msg6, emoji: 'skull' }), 'Chat: unbekannte Reaktion abgelehnt', 'Unbekannte')
  await rejects(call('reactChat', { msgId: '../x', emoji: 'fire' }), 'Chat: ungültige Nachrichtenkennung abgelehnt', 'Ungültig')
  await rejects(call('reactChat', { msgId: 'gibtsnicht', emoji: 'fire' }), 'Chat: Reaktion auf fehlende Nachricht abgelehnt', 'nicht mehr')
  await call('reactChat', { msgId: msg6, emoji: 'fire' })
  let m6 = (await adb.doc(`herds/${herdId}/messages/${msg6}`).get()).data()
  ok(m6.react?.fire?.includes(uidA), 'Chat: Reaktion gesetzt')
  await call('reactChat', { msgId: msg6, emoji: 'heart' })
  await call('reactChat', { msgId: msg6, emoji: 'fire' })
  m6 = (await adb.doc(`herds/${herdId}/messages/${msg6}`).get()).data()
  ok(!m6.react?.fire && m6.react?.heart?.includes(uidA), 'Chat: zweiter Klick nimmt die Reaktion zurück, andere bleibt')
  await rejects(setDoc(doc(db, 'herds', herdId, 'messages', msg6), { react: { fire: [uidA] } }, { merge: true }), 'Chat: Reaktion direkt schreiben abgelehnt', 'permission')
  // Chat: Anheften (nur Anführung, höchstens drei)
  await rejects(call('pinChat', { msgId: msg6, pin: true }), 'Chat: Mitglied darf nicht anheften', 'Anführer')
  await asB()
  const ids6 = [msg6]
  for (let i = 0; i < 3; i++) ids6.push((await addDoc(collection(db, 'herds', herdId, 'messages'), { uid: uidB, name: `Kraal${rnd}`, text: `k5 Pin ${i}`, createdAt: serverTimestamp() })).id)
  await rejects(call('pinChat', { msgId: 'gibtsnicht', pin: true }), 'Chat: fehlende Nachricht anheften abgelehnt', 'nicht mehr')
  for (let i = 0; i < 3; i++) await call('pinChat', { msgId: ids6[i], pin: true })
  h6 = (await hRef.get()).data()
  ok(h6.pins?.length === 3 && h6.pins[0].id === ids6[2] && h6.pins[2].text.includes('Reaktionen'), 'Chat: drei Nachrichten angeheftet (neueste zuerst)')
  await rejects(call('pinChat', { msgId: ids6[3], pin: true }), 'Chat: vierte Anheftung abgelehnt', 'drei')
  await call('pinChat', { msgId: ids6[0], pin: false })
  await call('pinChat', { msgId: ids6[3], pin: true })
  h6 = (await hRef.get()).data()
  ok(h6.pins.length === 3 && !h6.pins.some((p) => p.id === ids6[0]) && h6.pins[0].id === ids6[3], 'Chat: Lösen schafft Platz für eine neue Anheftung')
  // Zustand zurücksetzen
  for (const id of ids6) await adb.doc(`herds/${herdId}/messages/${id}`).delete()
  await hRef.update({ monument: FV.delete(), banner: FV.delete(), roles: FV.delete(), pins: FV.delete(), goal: keepH.goal ?? FV.delete(), officers: keepH.officers ?? [] })
  await adb.doc(`players/${uidA}`).set(keepA)
  await asA()
}
// v0.106 k5 Ende: Herde p6
// Ränge, Führungswechsel, Austritt
await rejects(call('kickHerdMember', { uid: uidB }), 'Mitglied kann Anführer nicht rauswerfen', 'Rang')
await asB()
await call('setHerdRole', { uid: uidA, role: 'officer' })
ok((await getDoc(doc(db, 'herds', herdId))).data().officers.includes(uidA), 'A zum Offizier ernannt')
await call('setHerdRole', { uid: uidA, role: 'leader' })
const h3 = (await getDoc(doc(db, 'herds', herdId))).data()
ok(h3.leader === uidA && h3.officers.includes(uidB), 'Führung an A übergeben, B wird Offizier')
await call('leaveHerd')
const h4 = (await getDoc(doc(db, 'herds', herdId))).data()
ok(h4.members.length === 1 && !h4.officers.includes(uidB), 'B verlässt die Herde')
ok(!(await getDoc(doc(db, 'world', 'seraph7', 'colossi', uidB))).data().herdTag, 'Kürzel von B entfernt')
await asA()
await call('leaveHerd')
ok(!(await getDoc(doc(db, 'herds', herdId))).exists(), 'letztes Mitglied geht: Herde aufgelöst')
await adb.doc(`players/${uidA}`).update({ ...rich, lastUpdate: Date.now() })
const myHerd2 = (await call('createHerd', { name: `Neubund ${rnd}`, tag, open: false })).data.herdId
ok(true, 'Kürzel nach Auflösung wieder frei')

// ───────────── Community-Feedback ─────────────
await rejects(call('submitFeedback', { category: 'quatsch', title: 'Hallo Welt', text: 'Das ist ein Test.' }), 'unbekannte Kategorie abgelehnt')
await rejects(call('submitFeedback', { category: 'idee', title: 'Hi', text: 'Das ist ein Test.' }), 'zu kurzer Titel abgelehnt')
const fb = await call('submitFeedback', { category: 'idee', title: 'Kolosse sollen singen', text: 'Ein Gesang, der Verbündete ruft.', version: '0.5.0', device: 'PC · Mozilla/5.0 Testbrowser' })
const fbDoc = (await getDoc(doc(db, 'feedback', fb.data.id))).data()
ok(fbDoc?.votes === 1 && fbDoc.voters.includes(uidA) && fbDoc.status === 'neu', 'Idee eingereicht, Autor stimmt automatisch dafür')
await rejects(setDoc(doc(db, 'feedback', 'hack'), { title: 'x' }), 'direktes Schreiben in die Tafel verboten', 'permission')
ok(fbDoc.device === 'PC', `Öffentlich nur die Geräteart (${fbDoc.device})`)
ok((await adb.doc(`feedback/${fb.data.id}/private/meta`).get()).data()?.device === 'PC · Mozilla/5.0 Testbrowser', 'Browser-Kennstring liegt geschützt beim Beitrag')
await rejects(getDoc(doc(db, 'feedback', fb.data.id, 'private', 'meta')), 'Spieler können die Gerätedetails nicht lesen', 'permission')
const v1 = await call('voteFeedback', { id: fb.data.id })
ok(v1.data.voted === false && (await getDoc(doc(db, 'feedback', fb.data.id))).data().votes === 0, 'Stimme zurückgezogen')
await asB()
await call('voteFeedback', { id: fb.data.id })
ok((await getDoc(doc(db, 'feedback', fb.data.id))).data().votes === 1, 'B stimmt dafür')
for (let i = 0; i < 5; i++) await call('submitFeedback', { category: 'bug', title: `Fehler Nr ${i}`, text: 'Etwas ist kaputt gegangen.' }).catch(() => {})
await rejects(call('submitFeedback', { category: 'bug', title: 'Noch einer', text: 'Etwas ist kaputt gegangen.' }), 'Tageslimit für Beiträge greift', 'Maximal')

// ───────────── Ein aktives Gerät pro Konto ─────────────
const withSession = (n, s, d = {}) => httpsCallable(fns, n, { timeout: 30_000 })({ ...d, session: s })
const c1 = await withSession('claimSession', 'geraet-aaaaaaaa', { device: 'PC' })
ok(typeof c1.data.now === 'number' && Math.abs(c1.data.now - Date.now()) < 5000, 'Gerät 1 aktiviert, Serverzeit geliefert')
await withSession('sync', 'geraet-aaaaaaaa')
ok(true, 'Gerät 1 darf handeln')
await rejects(call('sync'), 'Aufruf ohne Sitzung abgelehnt', 'anderen Gerät')
await withSession('claimSession', 'geraet-bbbbbbbb', { device: 'Handy' })
await rejects(withSession('sync', 'geraet-aaaaaaaa'), 'Gerät 1 nach Wechsel auf Gerät 2 gesperrt', 'anderen Gerät')
await rejects(withSession('salvageGear', 'geraet-aaaaaaaa', { itemId: 'g1' }), 'Ausrüstung vom gesperrten Gerät aus abgelehnt', 'anderen Gerät')
await rejects(withSession('choosePerk', 'geraet-aaaaaaaa', { hero: 'ass', tier: 0, pick: 0 }), 'Fähigkeit vom gesperrten Gerät aus abgelehnt', 'anderen Gerät')
const s2 = await withSession('sync', 'geraet-bbbbbbbb')
ok(typeof s2.data.now === 'number', 'Gerät 2 darf handeln')
const q7 = await withSession('getContent103q7', 'geraet-bbbbbbbb')
ok(q7.data.ok && q7.data.offers.length === 3 && q7.data.milestones.length >= 5 && q7.data.bought === null, 'q7: Händlerangebote und Serien-Meilensteine geliefert')
await rejects(withSession('claimStreakMilestone', 'geraet-bbbbbbbb', { days: 365 }), 'q7: nicht erreichter Serien-Meilenstein abgelehnt', 'noch nicht erreicht')
await rejects(withSession('claimStreakMilestone', 'geraet-bbbbbbbb', { days: 3 }), 'q7: unbekannter Meilenstein abgelehnt', 'Unbekannter Meilenstein')
await rejects(withSession('buyTraderOffer', 'geraet-bbbbbbbb', { id: 'gibtsnicht' }), 'q7: unbekanntes Händlerangebot abgelehnt', 'gibt es diese Woche nicht')
ok((await getDoc(doc(db, 'players', uidB))).data().session.device === 'Handy', 'aktives Gerät im Spielstand sichtbar')

// ───────────── Genom-Forschung ─────────────
await asA()
await adb.doc(`players/${uidA}`).update({ 'buildings.genlabor': 1, ...rich, lastUpdate: Date.now(), research: null })
await rejects(call('research', { gene: 'flügel' }), 'unbekanntes Gen abgelehnt')
await call('research', { gene: 'stoffwechsel' })
const pr = (await getDoc(doc(db, 'players', uidA))).data()
ok(pr.research?.gene === 'stoffwechsel' && pr.research.level === 1, 'Forschung Stoffwechsel gestartet')
await rejects(call('research', { gene: 'panzerhaut' }), 'zweite Forschung gleichzeitig abgelehnt', 'bereits')
await adb.doc(`players/${uidA}`).update({ 'research.finishAt': Date.now() - 1000 })
await call('sync')
const pr2 = (await getDoc(doc(db, 'players', uidA))).data()
ok(pr2.genes.stoffwechsel === 1 && pr2.research === null, 'Gen Stoffwechsel erforscht')

// ───────────── Urkoloss ─────────────
await asB()
await rejects(withSession('launchFleet', 'geraet-bbbbbbbb', { target: 'urkoloss', ships: { jaeger: 1 } }), 'ohne Herde kein Angriff auf den Urkoloss', 'Herde')
await asA()
await adb.doc(`players/${uidA}`).update({ ships: { jaeger: 0, frachter: 0, lanze: 500 }, lastUpdate: Date.now() })
const bf = await call('launchFleet', { target: 'urkoloss', ships: { lanze: 250 } })
// Eigene Leiter je Herde (v0.100): Die Flotte merkt sich, welche Leiter sie angreift
const herdA = (await getDoc(doc(db, 'players', uidA))).data().herdId
const vhaalKey = (await adb.doc(`fleets/${bf.data.fleetId}`).get()).data().bossKey
ok(vhaalKey === `h-${herdA}`, `Angriff auf die Leiter der eigenen Herde (${vhaalKey})`)
const vhaalPath = `world/seraph7/boss/urkoloss__${vhaalKey}`
await adb.doc(`fleets/${bf.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await call('sync')
const bossReps = (await getDocs(query(collection(db, 'reports'), where('participants', 'array-contains', uidA))))
  .docs.map((d) => d.data()).filter((r) => r.targetKind === 'boss').sort((a, b) => b.createdAt - a.createdAt)
const bossRep = bossReps[0]
ok(!!bossRep, `Kampfbericht vom Urkoloss vorhanden (überlebende Lanzen: ${bossRep?.battle.attackerEnd.lanze ?? 0}/250)`)
ok(bossRep.targetKind === 'boss' && bossRep.boss.damage > 0, `Angriff auf den Urkoloss: ${bossRep.boss.damage} Schaden, Lebenskraft ${(bossRep.boss.healthAfter * 100).toFixed(1)} %`)
const bossDoc = (await getDoc(doc(db, vhaalPath))).data()
ok(bossDoc.damage[uidA] === bossRep.boss.damage && !bossDoc.killedAt, 'Schaden im Boss-Zustand gespeichert, Spieler können ihn lesen')
ok(Object.keys(bossRep.battle.defenderRebuilt).length === 0, 'Urkoloss regeneriert keine Verteidigung')

// v0.106 k5: Boss-Phase 1 und Wochenschwäche (p8)
{
  const libP8b = requireFn('./lib/src/shared/p8battle.js')
  ok(bossRep.boss.phase === 1 && bossRep.boss.phaseName === 'Panzerphase' && bossRep.boss.damage > 0, `Urkoloss bei voller Lebenskraft: Phase ${bossRep.boss.phase} (${bossRep.boss.phaseName}), Schaden ${Math.round(bossRep.boss.damage)} > 0`)
  ok(libP8b.BOSS_WEAK_SHIPS.includes(bossRep.boss.weak) && bossRep.boss.weak === libP8b.bossWeakness('urkoloss', Date.now()), `Wochenschwäche des Urkoloss im Bericht: ${bossRep.boss.weak}`)
}
// v0.106 k5 Ende: Boss-Phase 1

// Fast erlegt → letzter Schlag
await adb.doc(vhaalPath).update({ defense: { stachel: 3 } })
const erzBeforeKill = (await getDoc(doc(db, 'players', uidA))).data().res.erz
const kf = await call('launchFleet', { target: 'urkoloss', ships: { lanze: 100 } })
await adb.doc(`fleets/${kf.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await call('sync')
const killed = (await getDoc(doc(db, vhaalPath))).data()
ok(killed.killedAt && killed.respawnAt > Date.now() && killed.lastKiller === `Nova${rnd}`, 'Urkoloss erlegt, Wiedererwachen geplant')
// v0.106 k5: Boss-Phase 3 beim letzten Schlag (p8)
{
  const killRep = (await getDocs(query(collection(db, 'reports'), where('participants', 'array-contains', uidA)))).docs.map((d) => d.data()).filter((r) => r.targetKind === 'boss').sort((a, b) => b.createdAt - a.createdAt)[0]
  ok(killRep?.boss?.phase === 3 && killRep.boss.phaseName === 'Raserei' && killRep.boss.damage > 0, `Urkoloss fast erlegt: Phase ${killRep?.boss?.phase} (${killRep?.boss?.phaseName}), Schaden ${Math.round(killRep?.boss?.damage ?? 0)} > 0`)
}
// v0.106 k5 Ende: Boss-Phase 3
const erzAfterKill = (await getDoc(doc(db, 'players', uidA))).data().res.erz
ok(erzAfterKill - erzBeforeKill > 30000, `Beute nach Schadensanteil ausgezahlt (+${Math.round(erzAfterKill - erzBeforeKill)} Erz)`)
const myHerd = (await getDoc(doc(db, 'players', uidA))).data().herdId
ok((await getDoc(doc(db, 'herds', myHerd))).data().bossKills === 1, 'Herde erhält Trophäe (bossKills)')
await rejects(call('launchFleet', { target: 'urkoloss', ships: { lanze: 1 } }), 'ruhender Urkoloss kann nicht angegriffen werden', 'ruht')

// ───────────── Brutmutter (solo) ─────────────
await asB()
const bBefore = (await adb.doc(`players/${uidB}`).get()).data()
await adb.doc(`players/${uidB}`).update({ 'buildings.nervenzentrum': 1, ships: { jaeger: 0, frachter: 0, lanze: 400 }, lastUpdate: Date.now() })
await rejects(withSession('launchFleet', 'geraet-bbbbbbbb', { target: 'brutmutter', ships: { lanze: 10 } }), 'Brutmutter braucht Kolossherz 2', 'Kolossherz')
await adb.doc(`players/${uidB}`).update({ 'buildings.nervenzentrum': 2, lastUpdate: Date.now() })
const bmf = await withSession('launchFleet', 'geraet-bbbbbbbb', { target: 'brutmutter', ships: { lanze: 400 } })
ok(!!bmf.data.fleetId, 'Brutmutter ohne Herde angreifbar')
await adb.doc(`fleets/${bmf.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await withSession('sync', 'geraet-bbbbbbbb')
const bmDoc = (await getDoc(doc(db, `world/seraph7/boss/brutmutter__p-${uidB}`))).data()
ok(bmDoc && bmDoc.damage[uidB] > 0, `Brutmutter eigenes Dokument, Schaden ${bmDoc?.damage[uidB]}`)
const vhaalDoc = (await getDoc(doc(db, vhaalPath))).data()
ok(!vhaalDoc.damage[uidB], 'Schaden an der Brutmutter zählt nicht für Vhaal')
await adb.doc(`fleets/${bmf.data.fleetId}`).delete()
await adb.doc(`players/${uidB}`).update({ 'buildings.nervenzentrum': bBefore.buildings.nervenzentrum, ships: bBefore.ships, lastUpdate: Date.now() })
await asA()

// ───────────── Missionen ─────────────
const stA = (await getDoc(doc(db, 'players', uidA))).data()
ok(stA.stats?.raidsWon >= 1 && stA.stats?.bossHits >= 2 && stA.stats?.battles >= 3,
  `Kampfstatistik geführt (Raubzüge ${stA.stats?.raidsWon}, Urkoloss ${stA.stats?.bossHits}, Kämpfe ${stA.stats?.battles})`)
await rejects(call('claimQuest', { id: 'e2' }), 'Mission außer der Reihe abgelehnt', 'gesperrt')
await rejects(call('claimQuest', { id: 'f_raid5' }), 'freie Mission vor Ende der Einweisung gesperrt', 'gesperrt')
const erzQ = stA.res.erz
await call('claimQuest', { id: 'e1' })
const pq = (await getDoc(doc(db, 'players', uidA))).data()
ok(pq.quests.includes('e1') && pq.res.erz >= erzQ + 250, 'Mission e1 eingelöst, Belohnung erhalten')
const QUEST_CHRONIT_OK = pq.chronit === (stA.chronit ?? 40) + 15
await rejects(call('claimQuest', { id: 'e1' }), 'doppeltes Einlösen abgelehnt', 'bereits')
await adb.doc(`players/${uidA}`).update({ 'buildings.kristallsieb': 1, lastUpdate: Date.now() })
await rejects(call('claimQuest', { id: 'e2' }), 'unerfüllte Mission abgelehnt', 'nicht erfüllt')
await rejects(updateDoc(doc(db, 'players', uidA), { quests: ['e1', 'e2', 'e3'] }), 'Client kann Missionen nicht selbst abhaken', 'permission')
await rejects(call('claimQuest', { id: 'c08_1' }), 'Story-Kapitel 8 vor Ende der Einweisung gesperrt', 'gesperrt')
await rejects(call('chooseStory', { chapter: 12, key: 'a' }), 'Kapitel-Entscheidung außerhalb des Kapitels abgelehnt', 'nicht an')
await rejects(call('chooseStory', { chapter: 3, key: 'a' }), 'Unbekannte Kapitel-Entscheidung abgelehnt', 'gibt es nicht')
await rejects(updateDoc(doc(db, 'players', uidA), { storyStart: { 9: 1 } }), 'Client kann Kapitelzeiten nicht selbst setzen', 'permission')

// ───────────── Tagesmissionen ─────────────
const pd = (await getDoc(doc(db, 'players', uidA))).data()
ok(pd.daily?.counts?.battles >= 3 && pd.daily?.counts?.research >= 1, `Tageszähler laufen (Kämpfe ${pd.daily?.counts?.battles}, Forschung ${pd.daily?.counts?.research})`)
await rejects(call('claimDaily', { id: 'd_build' }), 'Tagesmission vor Ende der Einweisung gesperrt', 'Einweisung')
const libDaily = requireFn('./lib/src/shared/daily.js')
const today = libDaily.dayOf(Date.now())
const mine = libDaily.dailyFor(uidA, today)
const allQ = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'e10']
const counts = Object.fromEntries(mine.map((q) => [q.key, q.goal]))
await adb.doc(`players/${uidA}`).update({ quests: allQ, daily: { day: today, counts, claimed: [] } })
const erzD = (await getDoc(doc(db, 'players', uidA))).data().res.erz
for (const q of mine) await call('claimDaily', { id: q.id })
const pd2 = (await getDoc(doc(db, 'players', uidA))).data()
ok(pd2.daily.claimed.length === 3 && pd2.res.erz > erzD, 'drei Tagesmissionen eingelöst')
await rejects(call('claimDaily', { id: mine[0].id }), 'Tagesmission doppelt abgelehnt', 'bereits')
await call('claimDaily', { id: 'd_bonus' })
ok((await getDoc(doc(db, 'players', uidA))).data().daily.claimed.includes('d_bonus'), 'Tagestruhe geöffnet')
// Wochenaufträge: erst bei erfülltem Ziel, Truhe nach allen dreien
const week = libDaily.weekOf(Date.now())
const wq = libDaily.weeklyFor(uidA, week)
await rejects(call('claimDaily', { id: wq[0].id }), 'Wochenauftrag vor dem Ziel abgelehnt', 'nicht erfüllt')
await adb.doc(`players/${uidA}`).update({ 'daily.week': week, 'daily.wcounts': Object.fromEntries(wq.map((q) => [q.key, q.goal])), 'daily.wclaimed': [] })
const chrW = (await getDoc(doc(db, 'players', uidA))).data().chronit
for (const q of wq) await call('claimDaily', { id: q.id })
await call('claimDaily', { id: 'w_bonus' })
const pd4 = (await getDoc(doc(db, 'players', uidA))).data()
ok(pd4.daily.wclaimed.length === 4 && pd4.chronit === chrW + 3 * 12 + 40, `Wochenaufträge und Wochentruhe eingelöst (+${pd4.chronit - chrW} Chronit)`)

// ───────────── Admin & Ranglisten ─────────────
ok((await call('adminStatus')).data.admin === false, 'normaler Spieler ist kein Admin')
await rejects(call('adminSetFeedback', { id: fb.data.id, status: 'geplant' }), 'Nicht-Admin kann Status nicht setzen', 'Admins')
await rejects(call('adminListChats'), 'Nicht-Admin kann Chats nicht einsehen', 'Admins')
await signOut(auth)
await createUserWithEmailAndPassword(auth, 'admin@kolossmark.test', 'geheim123').catch(() => signInWithEmailAndPassword(auth, 'admin@kolossmark.test', 'geheim123'))
ok((await call('adminStatus')).data.admin === true, 'Admin erkannt')
await call('adminSetFeedback', { id: fb.data.id, status: 'geplant', reply: 'Kommt bald!' })
const fbA = (await getDoc(doc(db, 'feedback', fb.data.id))).data()
ok(fbA.status === 'geplant' && fbA.reply === 'Kommt bald!', 'Admin setzt Status und Antwort')
const chatsAdm = (await call('adminListChats')).data.herds
const withMsg = chatsAdm.find((h) => h.messages.length)
ok(chatsAdm.length >= 1, `Admin sieht ${chatsAdm.length} Herden-Chats`)
if (withMsg) {
  await call('adminDeleteMessage', { herdId: withMsg.id, msgId: withMsg.messages[0].id })
  ok(true, 'Admin löscht Chatnachricht')
}
// Betrieb: Nutzungszahlen, Entschädigung, Ticker
const usg = await call('adminUsage')
ok(Array.isArray(usg.data.days) && usg.data.config.dailyCallLimit >= 1000, `Nutzungszahlen lesbar (${usg.data.days[0]?.total ?? 0} Aufrufe heute)`)
const chA0 = (await adb.doc(`players/${uidA}`).get()).data().chronit
await call('adminGrant', { name: `Nova${rnd}`, erz: 100, kristall: 0, plasma: 0, chronit: 5, reason: 'Test' })
ok((await adb.doc(`players/${uidA}`).get()).data().chronit === chA0 + 5, 'Admin entschädigt einen Spieler')
await call('adminTicker', { text: 'Testmeldung' })
ok((await adb.collection('world/seraph7/ticker').where('text', '==', '📣 Testmeldung').get()).size === 1, 'Admin-Meldung im Ticker')
const rr = await call('refreshRankings')
const rank = (await getDoc(doc(db, 'world', 'seraph7', 'meta', 'rankings'))).data()
ok(rr.data.players >= 2 && rank.players[0].score >= rank.players[1].score && rank.herds.length >= 1,
  `Rangliste berechnet (${rank.players.length} Spieler, Platz 1: ${rank.players[0].name} mit ${rank.players[0].score} Punkten)`)
await rejects(setDoc(doc(db, 'world', 'seraph7', 'meta', 'rankings'), { players: [] }), 'Rangliste kann nicht gefälscht werden', 'permission')
await rejects(getDoc(doc(db, 'world', 'seraph7', 'meta', 'config')), 'Betriebseinstellungen sind nicht lesbar', 'permission')
await rejects(getDoc(doc(db, 'world', 'seraph7', 'meta', 'usage', 'days', '2026-01-01')), 'Nutzungszahlen sind nicht lesbar', 'permission')
ok((await getDoc(doc(db, 'world', 'seraph7', 'meta', 'rankings'))).exists(), 'Rangliste bleibt lesbar')

// ───────────── Grenzland: Piraten (Admin), Spionage, Expedition, Handel, Kolossherz ─────────────
const sp = await call('adminSpawnPirates', { uid: uidA })
ok(sp.data.ok, 'Admin löst Piratenüberfall aus')
await asA()
const pirF = (await getDocs(query(collection(db, 'fleets'), where('target', '==', uidA)))).docs.find((d) => d.data().owner === 'npc:piraten')
ok(!!pirF && pirF.data().from, 'A sieht die anfliegenden Piraten (mit Startpunkt)')
await adb.doc(`players/${uidA}`).update({ defense: { stachel: 400, plasmawerfer: 40, membran: 10 }, lastUpdate: Date.now() })
await adb.doc(`fleets/${pirF.id}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
const perlBefore = (await getDoc(doc(db, 'players', uidA))).data().goods?.perlen ?? 0
await call('sync')
ok(!(await getDoc(doc(db, 'fleets', pirF.id))).exists(), 'Piratenflotte nach dem Angriff verschwunden')
const pAfterPir = (await getDoc(doc(db, 'players', uidA))).data()
ok(pAfterPir.goods.perlen > perlBefore && pAfterPir.stats.piratesRepelled >= 1, `Piraten abgewehrt: +${pAfterPir.goods.perlen - perlBefore} Leerenperlen`)

// Spionage gegen B
await adb.doc(`players/${uidA}`).update({ ships: { jaeger: 50, frachter: 5, lanze: 20, spaeher: 10 }, lastUpdate: Date.now() })
await adb.doc(`players/${uidB}`).update({ session: null })
await rejects(call('launchFleet', { target: uidB, ships: { spaeher: 2, jaeger: 1 }, mission: 'scout' }), 'Spionage nur mit Drohnen', 'Drohnen')
const sf = await call('launchFleet', { target: uidB, ships: { spaeher: 8 }, mission: 'scout' })
await adb.doc(`fleets/${sf.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await call('sync')
const scoutRep = (await getDocs(query(collection(db, 'reports'), where('participants', 'array-contains', uidA))))
  .docs.map((d) => d.data()).find((r) => r.kind === 'scout')
ok(scoutRep?.intel?.level === 3 && scoutRep.intel.army && typeof scoutRep.intel.winChance === 'number',
  `Spionagebericht Stufe ${scoutRep?.intel?.level}, Siegchance ${Math.round((scoutRep?.intel?.winChance ?? 0) * 100)} %`)
ok(!(await adb.doc(`fleets/${sf.data.fleetId}`).get()).exists, 'Drohnen vergehen nach dem Bericht')

// v0.106 k5: Kampf p8 – Formationen, Verteidigungsformation, Tagesrätsel, Spähbericht mit Spannen
// (Der Spielstand von A und B wird am Ende wiederhergestellt; angemeldet ist am Ende A.)
{
  const { FieldValue: FV } = requireFn('firebase-admin/firestore')
  const libCombat = requireFn('./lib/src/shared/combat.js')
  const libP8 = requireFn('./lib/src/shared/p8battle.js')
  const dayNow = requireFn('./lib/src/shared/daily.js').dayOf(Date.now())
  await asA()
  const keepA = (await adb.doc(`players/${uidA}`).get()).data()
  const keepB = (await adb.doc(`players/${uidB}`).get()).data()
  // Rechnung: ohne Formation = Ausgewogen (bitgleich), Keil und Schildwall ändern den Kampf
  const sim = (m) => JSON.stringify(libCombat.simulate({ jaeger: 40, lanze: 10 }, { stachel: 30, nessel: 8 }, 4711, m))
  ok(sim({}) === sim({ attackerFormation: 'ausgewogen', defenderFormation: 'ausgewogen' }), 'Formation: Ausgewogen liefert genau das bisherige Ergebnis')
  ok(sim({}) !== sim({ attackerFormation: 'keil' }) && sim({}) !== sim({ attackerFormation: 'schildwall' }) && sim({ attackerFormation: 'keil' }) !== sim({ attackerFormation: 'schildwall' }), 'Formation: Keil und Schildwall verändern den Kampf')
  const kw = libCombat.simulate({ jaeger: 40, lanze: 10 }, { stachel: 30, nessel: 8 }, 4711, { attackerFormation: 'keil' })
  const bw = libCombat.simulate({ jaeger: 40, lanze: 10 }, { stachel: 30, nessel: 8 }, 4711, {})
  ok(kw.rounds.length !== bw.rounds.length || JSON.stringify(kw.attackerEnd) !== JSON.stringify(bw.attackerEnd), 'Formation: Keil ändert Verluste oder Dauer')
  // Server: die Formation wird mit der Flotte gespeichert, unbekannte Werte gelten als Ausgewogen
  await adb.doc(`players/${uidA}`).update({ ships: { ...keepA.ships, jaeger: 200, lanze: 20, spaeher: 8 }, lastUpdate: Date.now() })
  for (const [form, expect] of [['keil', 'keil'], ['schildwall', 'schildwall'], ['ausgewogen', undefined], ['quatsch', undefined], [undefined, undefined]]) {
    const lf = await call('launchFleet', { target: 'wild4', ships: { jaeger: 5 }, ...(form ? { formation: form } : {}) })
    const fd = (await adb.doc(`fleets/${lf.data.fleetId}`).get()).data()
    ok(fd.formation === expect, `Flotte mit Formation ${form ?? '(ohne)'} gespeichert als ${fd.formation ?? 'Ausgewogen (kein Feld)'}`)
    await adb.doc(`fleets/${lf.data.fleetId}`).delete()
    await adb.doc(`players/${uidA}`).update({ 'ships.jaeger': 200 })
  }
  // Server: Kampf mit Keil, Bericht nennt die Formation
  const kf = await call('launchFleet', { target: 'wild4', ships: { jaeger: 80 }, formation: 'keil' })
  await adb.doc(`fleets/${kf.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  const kfd = (await adb.doc(`fleets/${kf.data.fleetId}`).get()).data()
  const krep = kfd?.reportId ? (await adb.doc(`reports/${kfd.reportId}`).get()).data() : null
  ok(krep?.formation === 'keil' && krep.battle?.rounds?.length > 0, `Kampfbericht nennt die Formation (${krep?.formation})`)
  if (kfd?.reportId) await adb.doc(`reports/${kfd.reportId}`).delete()
  await adb.doc(`fleets/${kf.data.fleetId}`).delete().catch(() => {})
  // Verteidigungsformation speichern
  await rejects(call('setDefFormation', { formation: 'quatsch' }), 'Verteidigungsformation: unbekannter Wert abgelehnt', 'Unbekannte Formation')
  await rejects(call('setDefFormation', {}), 'Verteidigungsformation: ohne Angabe abgelehnt', 'Unbekannte Formation')
  await call('setDefFormation', { formation: 'schildwall' })
  ok((await adb.doc(`players/${uidA}`).get()).data().defFormation === 'schildwall', 'Verteidigungsformation Schildwall gespeichert')
  await call('setDefFormation', { formation: 'ausgewogen' })
  ok((await adb.doc(`players/${uidA}`).get()).data().defFormation === 'ausgewogen', 'Verteidigungsformation zurück auf Ausgewogen')
  // Tagesrätsel: einmal je Tag, serverseitig nachgerechnet
  const pz = libP8.dailyPuzzle(dayNow)
  ok(pz.solutions.length >= 1, `Tagesrätsel hat eine Lösung (${pz.solutions.join(', ')})`)
  const wrong = ['ausgewogen', 'keil', 'schildwall'].find((f) => !pz.solutions.includes(f))
  await adb.doc(`players/${uidA}`).update({ puzzle: FV.delete(), lastUpdate: Date.now() })
  await rejects(call('claimDailyPuzzle', { formation: 'quatsch' }), 'Tagesrätsel: unbekannte Formation abgelehnt', 'Unbekannte Formation')
  if (wrong) {
    const wr = await call('claimDailyPuzzle', { formation: wrong })
    ok(wr.data.rewarded === false && wr.data.already === false && !(await adb.doc(`players/${uidA}`).get()).data().puzzle?.done, `Tagesrätsel: falsche Formation (${wrong}) bringt nichts`)
  }
  const chz = (await adb.doc(`players/${uidA}`).get()).data().chronit ?? 0
  const good = await call('claimDailyPuzzle', { formation: pz.solutions[0] })
  const pa6 = (await adb.doc(`players/${uidA}`).get()).data()
  ok(good.data.rewarded === true && pa6.chronit === chz + 2 && pa6.puzzle?.day === dayNow && pa6.puzzle.done === true, 'Tagesrätsel gelöst: 2 Chronit und 600 Erz, Tag vermerkt')
  const again = await call('claimDailyPuzzle', { formation: pz.solutions[0] })
  ok(again.data.already === true && again.data.rewarded === false && (await adb.doc(`players/${uidA}`).get()).data().chronit === chz + 2, 'Tagesrätsel: zweite Belohnung am selben Tag abgelehnt')
  // Spähbericht: wenige Späher gegen Abwehr-Späher liefern Spannen, die die wahre Zahl enthalten
  await adb.doc(`players/${uidB}`).update({ 'ships.spaeher': 4, defense: { stachel: 15, plasmawerfer: 0, membran: 0 }, lastUpdate: Date.now() })
  await adb.doc(`players/${uidA}`).update({ 'ships.spaeher': 8, lastUpdate: Date.now() })
  const sfz = await call('launchFleet', { target: uidB, ships: { spaeher: 8 }, mission: 'scout' })
  await adb.doc(`fleets/${sfz.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  const repsA = (await getDocs(query(collection(db, 'reports'), where('participants', 'array-contains', uidA)))).docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => r.kind === 'scout').sort((a, b) => b.createdAt - a.createdAt)
  const fz = repsA[0]
  ok(fz?.intel?.level === 2 && fz.intel.fuzz === 0.2 && fz.intel.armyRange?.stachel?.length === 2, `Spähbericht mit Spannen (Stufe ${fz?.intel?.level}, Unschärfe ${fz?.intel?.fuzz})`)
  ok(fz.intel.armyRange.stachel[0] <= 15 && fz.intel.armyRange.stachel[1] >= 15 && fz.intel.armyRange.spaeher[0] <= 4 && fz.intel.armyRange.spaeher[1] >= 4, `Spanne enthält die wahre Zahl (Stachel ${fz.intel.armyRange.stachel.join('–')})`)
  ok(typeof fz.intel.winChance === 'number' && !fz.intel.buildings, 'Spähbericht Stufe 2: Siegchance, aber keine Gebäude')
  if (fz) await adb.doc(`reports/${fz.id}`).delete()
  // Mit vielen Spähern bleibt der Bericht exakt (ab 4× Abwehr-Späher + 6)
  await adb.doc(`players/${uidA}`).update({ 'ships.spaeher': 30, lastUpdate: Date.now() })
  const sfx = await call('launchFleet', { target: uidB, ships: { spaeher: 30 }, mission: 'scout' })
  await adb.doc(`fleets/${sfx.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  const repsX = (await getDocs(query(collection(db, 'reports'), where('participants', 'array-contains', uidA)))).docs.map((d) => ({ id: d.id, ...d.data() })).filter((r) => r.kind === 'scout').sort((a, b) => b.createdAt - a.createdAt)
  ok(repsX[0]?.intel?.fuzz === undefined && repsX[0].intel.army?.stachel === 15 && !repsX[0].intel.armyRange, 'Spähbericht mit vielen Spähern bleibt exakt (keine Spannen)')
  if (repsX[0]) await adb.doc(`reports/${repsX[0].id}`).delete()
  // Zustand zurücksetzen
  await adb.doc(`players/${uidA}`).set(keepA)
  await adb.doc(`players/${uidB}`).set(keepB)
}
// v0.106 k5 Ende: Kampf p8
// Expedition
await rejects(call('launchFleet', { ships: { jaeger: 5 }, mission: 'expedition', hours: 3 }), 'ungültige Expeditionsdauer abgelehnt', 'Dauer')
const ef = await call('launchFleet', { ships: { jaeger: 20, frachter: 3 }, mission: 'expedition', hours: 2 })
const efDoc = (await getDoc(doc(db, 'fleets', ef.data.fleetId))).data()
ok(efDoc.targetKind === 'void' && efDoc.arriveAt > Date.now() + 2 * 3600_000 - 60_000, 'Expedition unterwegs (mind. 2 h)')
await adb.doc(`fleets/${ef.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await call('sync')
const expRep = (await getDocs(query(collection(db, 'reports'), where('participants', 'array-contains', uidA))))
  .docs.map((d) => d.data()).find((r) => r.kind === 'expedition')
ok(!!expRep?.outcome?.kind && !!expRep.text, `Expedition ausgewertet: ${expRep?.outcome?.kind}`)

// Handel
const tA = (await getDoc(doc(db, 'players', uidA))).data()
const tr = await call('trade', { station: 's0', from: 'erz', to: 'kristall', amount: 1000 })
const tA2 = (await getDoc(doc(db, 'players', uidA))).data()
ok(tr.data.got > 0 && Math.round(tA.res.erz - tA2.res.erz) >= 999, `Handel Erz → ${tr.data.got} Kristall`)
await rejects(call('trade', { station: 's0', from: 'urkern', to: 'erz', amount: 999 }), 'Handel ohne Bestand abgelehnt', 'nicht genug')
await call('trade', { station: 's1', from: 'perlen', to: 'plasma', amount: 1 })
ok((await getDoc(doc(db, 'players', uidA))).data().stats.trades === 2, 'Handelsstatistik gezählt')
await call('trade', { station: 's0', from: 'erz', to: 'kristall', amount: 10 })
ok((await getDoc(doc(db, 'players', uidA))).data().stats.trades === 2, 'Staubhandel (unter 200 Erz Wert) zählt nicht für die Statistik')
// „Ich brauche …“: Server rechnet den Einsatz aus und liefert mindestens die Wunschmenge, aber nicht mit einem Einsatz weniger
{
  const w0 = (await getDoc(doc(db, 'players', uidA))).data()
  const tw = await call('trade', { station: 's0', from: 'erz', to: 'kristall', want: 50 })
  const w1 = (await getDoc(doc(db, 'players', uidA))).data()
  ok(tw.data.got >= 50 && tw.data.paid >= 1 && Math.round(w0.res.erz - w1.res.erz) >= tw.data.paid - 1, `Handel „Ich brauche“: ${tw.data.paid} Erz → ${tw.data.got} Kristall (Wunsch 50)`)
  const t2 = await call('trade', { station: 's0', from: 'erz', to: 'kristall', amount: tw.data.paid - 1 }).catch(() => null)
  ok(!t2 || t2.data.got < 50, 'Ein Erz weniger hätte nicht gereicht')
  await rejects(call('trade', { station: 's0', from: 'erz', to: 'kristall', want: 0.5 }), 'Ungültige Wunschmenge abgelehnt', 'Ungültige Menge')
}

// Kolossherz begrenzt Gebäude
await adb.doc(`players/${uidA}`).update({ 'buildings.erzbohrer': 5, 'buildings.nervenzentrum': 1, queue: null, lastUpdate: Date.now() })
await rejects(call('build', { building: 'erzbohrer' }), 'Ausbaugrenze durch Kolossherz', 'Kolossherz')

// Chronit: Beschleunigen und Abbrechen
await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 3, queue: null, chronit: 30, lastUpdate: Date.now() })
await atLeast(uidA, { lager: 2 }, { tiefbohrung: 1 })
await call('build', { building: 'erzbohrer' })
const sp1 = await call('speedUpQueue', { kind: 'build' })
const pSp = (await getDoc(doc(db, 'players', uidA))).data()
ok(pSp.buildings.erzbohrer === 6 && pSp.queue === null && pSp.chronit === 30 - sp1.data.paid, `Bau mit ${sp1.data.paid} Chronit sofort fertig`)
await call('build', { building: 'kristallsieb' })
const erzC = (await getDoc(doc(db, 'players', uidA))).data().res.erz
await call('cancelQueue', { kind: 'build' })
const pCx = (await getDoc(doc(db, 'players', uidA))).data()
ok(pCx.queue === null && pCx.res.erz > erzC, 'Bau abgebrochen, Kosten erstattet')
await rejects(call('cancelQueue', { kind: 'build' }), 'Abbrechen ohne Auftrag abgelehnt', 'nichts')
await adb.doc(`players/${uidA}`).update({ chronit: 0, unitQueue: [], 'buildings.hangar': 0 })
await rejects(call('buildUnits', { unit: 'jaeger', count: 500 }), 'Schwarmhangar voll', 'Schwarmhangar')
await adb.doc(`players/${uidA}`).update({ 'buildings.hangar': 12 })
await call('buildUnits', { unit: 'jaeger', count: 50 })
await rejects(call('speedUpQueue', { kind: 'units' }), 'Beschleunigen ohne Chronit abgelehnt', 'Chronit')
await call('cancelQueue', { kind: 'units', index: 0 })
const uqAfter = (await getDoc(doc(db, 'players', uidA))).data().unitQueue
ok(!uqAfter.some((o) => o.key === 'jaeger' && o.count >= 40), `Zuchtauftrag abgebrochen (verbleibend: ${JSON.stringify(uqAfter.map((o) => o.key + o.count))})`)
ok(QUEST_CHRONIT_OK, 'Missionen liefern Chronit')

// Schildkuppel
await adb.doc(`players/${uidA}`).update({ chronit: 100, 'buildings.nervenzentrum': 3, lastUpdate: Date.now() })
await rejects(call('buyShield', { hours: 72 }), '72-h-Schild braucht höheres Kolossherz', 'Kolossherz')
const sh = await call('buyShield', { hours: 8 })
const colSh = (await getDoc(doc(db, 'world', 'seraph7', 'colossi', uidA))).data()
ok(colSh.shieldUntil === sh.data.until && (await getDoc(doc(db, 'players', uidA))).data().chronit === 85, 'Schildkuppel 8 h gekauft (15 Chronit)')
await rejects(call('buyShield', { hours: 8 }), 'zweiter Schild abgelehnt', 'aktiv')
await asB()
await adb.doc(`players/${uidB}`).update({ ships: { jaeger: 30, frachter: 0, lanze: 0, spaeher: 5 }, herdId: null, lastUpdate: Date.now() })
await adb.doc(`world/seraph7/colossi/${uidB}`).update({ herdId: null, protectedUntil: 0 })
await adb.doc(`world/seraph7/colossi/${uidA}`).update({ protectedUntil: 0, herdId: 'x-test' })
await rejects(withSession('launchFleet', 'geraet-bbbbbbbb', { target: uidA, ships: { jaeger: 5 } }), 'Angriff auf geschützten Koloss abgelehnt', 'Schildkuppel')
// Schild-Abprall bei bereits fliegender Flotte
await adb.doc(`world/seraph7/colossi/${uidA}`).update({ shieldUntil: 0 })
const bf3 = await withSession('launchFleet', 'geraet-bbbbbbbb', { target: uidA, ships: { jaeger: 5 } })
await adb.doc(`world/seraph7/colossi/${uidA}`).update({ shieldUntil: Date.now() + 3600_000 })
await adb.doc(`fleets/${bf3.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await withSession('sync', 'geraet-bbbbbbbb')
const blk = (await getDocs(query(collection(db, 'reports'), where('participants', 'array-contains', uidB)))).docs.map((d) => d.data()).find((r) => r.kind === 'blocked')
ok(!!blk && (await getDoc(doc(db, 'fleets', bf3.data.fleetId))).data()?.status === 'returning', 'Flotte prallt an Schildkuppel ab und kehrt um')

// Tarnnebel (B hat eine Flotte unterwegs → erst nach Rückkehr)
await rejects(withSession('startCloak', 'geraet-bbbbbbbb'), 'Tarnnebel nur ohne Flotten unterwegs', 'Flotten')
await adb.doc(`fleets/${bf3.data.fleetId}`).delete()
await withSession('startCloak', 'geraet-bbbbbbbb')
ok((await getDoc(doc(db, 'world', 'seraph7', 'colossi', uidB))).data().cloakedSince > 0, 'Tarnnebel aktiv')
await rejects(withSession('launchFleet', 'geraet-bbbbbbbb', { target: 'wild0', ships: { jaeger: 1 } }), 'im Tarnnebel keine Flotten', 'Tarnnebel')
await rejects(withSession('endCloak', 'geraet-bbbbbbbb'), 'Tarnnebel hält mindestens 48 h', '48')
await asA()
await rejects(call('launchFleet', { target: uidB, ships: { spaeher: 1 }, mission: 'scout' }), 'getarnten Koloss nicht ausspionierbar', 'Tarnnebel')
await adb.doc(`players/${uidB}`).update({ cloakedSince: Date.now() - 49 * 3600_000 })
await asB()
await withSession('endCloak', 'geraet-bbbbbbbb')
ok(!(await getDoc(doc(db, 'world', 'seraph7', 'colossi', uidB))).data().cloakedSince, 'Tarnnebel nach 48 h beendet')

// Herdeneinladung: A (Anführer von Neubund) lädt B ein
await asA()
await adb.doc(`world/seraph7/colossi/${uidA}`).update({ herdId: myHerd2 })
await call('inviteToHerd', { name: `Kraal${rnd}` })
await rejects(call('inviteToHerd', { name: 'GibtsNichtXYZ' }), 'Einladung an Unbekannten abgelehnt', 'gibt es nicht')
await asB()
const invs = await getDocs(query(collection(db, 'herdInvites'), where('uid', '==', uidB)))
ok(invs.size === 1 && invs.docs[0].data().tag === tag, 'B sieht die Einladung')
await withSession('answerInvite', 'geraet-bbbbbbbb', { herdId: myHerd2, accept: true })
ok((await getDoc(doc(db, 'players', uidB))).data().herdId === myHerd2, 'B ist per Einladung beigetreten')
await rejects(getDocs(query(collection(db, 'herdInvites'), where('uid', '==', uidA))), 'fremde Einladungen nicht lesbar', 'permission')

// Tagesserie beim Einloggen
const st1 = await withSession('claimSession', 'geraet-cccccccc', { device: 'PC' })
ok(st1.data.bonus === null || st1.data.bonus.streak >= 1, 'Tagesserie: höchstens einmal pro Tag Bonus')
await adb.doc(`players/${uidB}`).update({ streak: { day: libDaily.dayOf(Date.now() - 24 * 3600_000), count: 4 } })
const st2 = await withSession('claimSession', 'geraet-dddddddd', { device: 'PC' })
ok(st2.data.bonus?.streak === 5 && st2.data.bonus.chronit === 6, `Tagesserie fortgesetzt: Tag ${st2.data.bonus?.streak}, +${st2.data.bonus?.chronit} Chronit`)
await adb.doc(`players/${uidB}`).update({ streak: { day: '2020-01-01', count: 8 } })
const st3 = await withSession('claimSession', 'geraet-eeeeeeee', { device: 'PC' })
ok(st3.data.bonus?.streak === 4, 'verpasster Tag halbiert die Serie (8 → 4)')
// Resonanzchor zahlt beim Tagesbonus Chronit an alle Mitglieder
await adb.doc(`herds/${myHerd2}`).update({ 'projects.resonanzchor': 2 })
await adb.doc(`players/${uidB}`).update({ streak: { day: libDaily.dayOf(Date.now() - 24 * 3600_000), count: 4 } })
const st4 = await withSession('claimSession', 'geraet-ffffffff', { device: 'PC' })
ok(st4.data.bonus?.herd === 2 && st4.data.bonus.chronit === 8, `Resonanzchor: +${st4.data.bonus?.herd} Chronit zusätzlich`)
// Willkommen zurück nach längerer Pause
ok(!st4.data.welcome, 'kein Willkommensgruß nach kurzer Pause')
await adb.doc(`players/${uidB}`).update({ 'session.at': Date.now() - 5 * 86_400_000 })
const chB0 = (await adb.doc(`players/${uidB}`).get()).data().chronit
const st5 = await withSession('claimSession', 'geraet-gggggggg', { device: 'PC' })
const chB1 = (await adb.doc(`players/${uidB}`).get()).data().chronit
ok(st5.data.welcome?.days === 5 && chB1 - chB0 === st5.data.welcome.chronit + (st5.data.bonus?.chronit ?? 0), `Willkommen zurück nach ${st5.data.welcome?.days} Tagen: +${st5.data.welcome?.chronit} Chronit`)
await withSession('claimSession', 'geraet-ffffffff', { device: 'PC' })
// Rückenwind: festhängender kleiner Koloss bekommt Schub, Chronit und eine kleine Flotte (höchstens alle 14 Tage)
{
  const b0 = (await adb.doc(`players/${uidB}`).get()).data()
  await adb.doc(`players/${uidB}`).update({ boostUntil: 0, catchUpAt: null, 'buildings.nervenzentrum': 3, ships: { jaeger: 0, frachter: 0, lanze: 0, spaeher: 0 } })
  const cu = await withSession('claimSession', 'geraet-rueck001', { device: 'PC' })
  const b1 = (await adb.doc(`players/${uidB}`).get()).data()
  ok(cu.data.catchUp?.ships?.jaeger === 20 && b1.ships.jaeger === 20 && b1.ships.lanze === 4 && b1.boostUntil > Date.now() + 2.9 * 86_400_000 && b1.chronit - b0.chronit >= 20, `Rückenwind: 3 Tage Schub, +${b1.chronit - b0.chronit} Chronit, ${b1.ships.jaeger} Jäger`)
  const cu2 = await withSession('claimSession', 'geraet-rueck002', { device: 'PC' })
  ok(!cu2.data.catchUp, 'Rückenwind nur einmal in 14 Tagen')
  await adb.doc(`players/${uidB}`).update({ ships: b0.ships, 'buildings.nervenzentrum': b0.buildings.nervenzentrum, boostUntil: b0.boostUntil ?? 0 })
}
// Saison: Startstand beim Besuch, Stufe einlösen, Monatswertung und Abrechnung
{
  const libSeason = requireFn('./lib/src/shared/season.js')
  const libSeasonFn = requireFn('./lib/functions/src/season.js')
  const sid = libSeason.seasonId(Date.now()), g0 = libSeason.seasonDef(sid).goals[0]
  const b0 = (await adb.doc(`players/${uidB}`).get()).data()
  await adb.doc(`players/${uidB}`).update({ 'buildings.nervenzentrum': 9, quests: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'e10'], seasonSnap: null, seasonGot: null, [`stats.${g0.stat}`]: 10, lastUpdate: Date.now() })
  await withSession('claimSession', 'geraet-ffffffff', { device: 'PC' })
  const sb = (await adb.doc(`players/${uidB}`).get()).data()
  ok(sb.seasonSnap?.id === sid && sb.seasonSnap.stats[g0.stat] === 10, `Saison ${sid}: Startstand beim ersten Besuch gemerkt`)
  await rejects(withSession('claimSeason', 'geraet-ffffffff', { goal: g0.id }), 'Saisonziel ohne Fortschritt abgelehnt', 'noch nicht')
  await adb.doc(`players/${uidB}`).update({ [`stats.${g0.stat}`]: 10 + libSeason.seasonTarget(sid, g0, 0) })
  const c0 = sb.chronit
  const cs = await withSession('claimSeason', 'geraet-ffffffff', { goal: g0.id })
  const sb2 = (await adb.doc(`players/${uidB}`).get()).data()
  const board = (await adb.doc(`world/seraph7/season/${sid}`).get()).data()
  ok(cs.data.tier === 1 && sb2.seasonGot?.[sid]?.[g0.id] === 1 && sb2.chronit - c0 >= 15 && board.points[uidB] === 1, `Saisonziel „${g0.name}“ Bronze eingelöst, 1 Punkt in der Monatswertung`)
  await rejects(withSession('claimSeason', 'geraet-ffffffff', { goal: g0.id }), 'Silber erst mit mehr Fortschritt', 'noch nicht')
  await adb.doc(`players/${uidB}`).update({ 'buildings.nervenzentrum': 7 })
  await rejects(withSession('claimSeason', 'geraet-ffffffff', { goal: g0.id }), 'Saison erst ab Kolossherz 8', 'Kolossherz 8')
  const cb = (await adb.doc(`players/${uidB}`).get()).data().chronit
  const paid = await libSeasonFn.paySeason(sid)
  const ca = (await adb.doc(`players/${uidB}`).get()).data().chronit
  ok(paid >= 1 && ca - cb >= 25 && (await adb.doc(`world/seraph7/season/${sid}`).get()).data().paid === true && (await libSeasonFn.paySeason(sid)) === 0, `Monatswertung ausgezahlt (+${ca - cb} Chronit), zweite Abrechnung zahlt nichts`)
  await adb.doc(`world/seraph7/season/${sid}`).delete()
  await adb.doc(`players/${uidB}`).update({ 'buildings.nervenzentrum': b0.buildings.nervenzentrum, quests: b0.quests ?? [], seasonGot: null, [`stats.${g0.stat}`]: b0.stats?.[g0.stat] ?? 0 })
  await withSession('claimSession', 'geraet-ffffffff', { device: 'PC' })
}
// Mentoren: B wählt A
const herzA0 = (await adb.doc(`players/${uidA}`).get()).data().buildings.nervenzentrum
const herzB0 = (await adb.doc(`players/${uidB}`).get()).data().buildings.nervenzentrum
await rejects(withSession('setMentor', 'geraet-ffffffff', { name: 'gibtsnichtxyz' }), 'unbekannter Mentor abgelehnt', 'gibt es nicht')
await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 2 })
await rejects(withSession('setMentor', 'geraet-ffffffff', { name: `Nova${rnd}` }), 'Mentor braucht Kolossherz 5', 'Kolossherz 5')
await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 5 })
await rejects(withSession('setMentor', 'geraet-ffffffff', { name: `Nova${rnd}` }), 'Frisches Mentor-Konto abgelehnt (Zweitkonten)', 'zu jung')
const joinedA0 = (await adb.doc(`players/${uidA}`).get()).data().joinedAt
await adb.doc(`players/${uidA}`).update({ joinedAt: Date.now() - 12 * 86_400_000 })
const chM0 = (await adb.doc(`players/${uidB}`).get()).data().chronit
await withSession('setMentor', 'geraet-ffffffff', { name: `Nova${rnd}` })
await adb.doc(`players/${uidA}`).update({ joinedAt: joinedA0 })
const bM = (await adb.doc(`players/${uidB}`).get()).data()
const aM = (await adb.doc(`players/${uidA}`).get()).data()
ok(bM.mentor === uidA && aM.mentees?.[uidB]?.paid === 0 && bM.chronit - chM0 === 20, 'Mentor gewählt, Startgeschenk für den Schützling (+20 Chronit)')
await rejects(withSession('setMentor', 'geraet-ffffffff', { name: `Nova${rnd}` }), 'Mentor nur einmal', 'schon einen Mentor')
await adb.doc(`players/${uidB}`).update({ 'buildings.nervenzentrum': 4 })
await asA()
await rejects(call('claimMentor'), 'Kolossherz 4 des Schützlings reicht nicht', 'nichts fällig')
await adb.doc(`players/${uidB}`).update({ 'buildings.nervenzentrum': 5 })
await rejects(call('claimMentor'), 'Mentor-Belohnung erst für Schützlinge ab 3 Tagen Kontoalter', 'zu neu')
const joinedB0 = (await adb.doc(`players/${uidB}`).get()).data().joinedAt
await adb.doc(`players/${uidB}`).update({ joinedAt: Date.now() - 4 * 86_400_000 })
const cm = await call('claimMentor')
await adb.doc(`players/${uidB}`).update({ joinedAt: joinedB0 })
ok(cm.data.chronit === 25, `Mentor-Belohnung für Kolossherz 5 des Schützlings: +${cm.data.chronit} Chronit`)
await rejects(call('claimMentor'), 'Meilenstein nur einmal', 'nichts fällig')
await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': herzA0 })
await adb.doc(`players/${uidB}`).update({ 'buildings.nervenzentrum': herzB0 })
{
  const tokX = `tok-${rnd}-` + 'x'.repeat(30)
  await call('registerPush', { token: tokX })
  await asB()
  await call('registerPush', { token: tokX })
  const pushA = ((await adb.doc(`players/${uidA}`).get()).data().pushTokens ?? []), pushB = ((await adb.doc(`players/${uidB}`).get()).data().pushTokens ?? [])
  ok(!pushA.includes(tokX) && pushB.includes(tokX), 'Push-Schlüssel wandert beim Kontowechsel am selben Gerät zum neuen Konto')
  await rejects(call('registerPush', { token: 'kurz' }), 'zu kurzer Push-Schlüssel abgelehnt', 'Token')
  await asA()
}

// Tagesmissionen neu würfeln (heute schon eingelöst → nicht mehr möglich)
await rejects(call('rerollDaily'), 'Neu würfeln nach Einlösen gesperrt', 'nicht mehr')

// ───────── Herdenverteidigung: A (Neubund) verstärkt B ─────────
await adb.doc(`players/${uidA}`).update({ session: null, 'ships.jaeger': 30, 'ships.lanze': 0, 'ships.frachter': 0, lastUpdate: Date.now() })
await adb.doc(`players/${uidB}`).update({ session: null, 'ships.jaeger': 0, 'ships.lanze': 0, 'ships.frachter': 0, 'defense.stachel': 0, 'defense.plasmawerfer': 0, 'defense.membran': 0, cloakedSince: null, lastUpdate: Date.now() })
await adb.doc(`world/seraph7/colossi/${uidB}`).update({ shieldUntil: 0, cloakedSince: null, protectedUntil: 0 })
await asA()
for (const d of (await adb.collection('fleets').where('owner', '==', uidA).get()).docs) await d.ref.delete()
await rejects(call('launchFleet', { target: uidB, ships: { jaeger: 5 }, mission: 'defend', hours: 3 }), 'ungültige Wachdauer abgelehnt', 'Dauer')
const wildId = libWorld.generateSystem(libWorld.WORLD_SEED).colossi[0]?.id
if (wildId) await rejects(call('launchFleet', { target: wildId, ships: { jaeger: 5 }, mission: 'defend', hours: 2 }), 'Verstärkung zu wildem Koloss abgelehnt', 'Herde')
const df = await call('launchFleet', { target: uidB, ships: { jaeger: 20 }, mission: 'defend', hours: 8 })
ok((await adb.doc(`fleets/${df.data.fleetId}`).get()).data().mission === 'defend', 'A schickt 20 Jäger als Verstärkung zu B')
await adb.doc(`fleets/${df.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await call('sync')
let dfd = (await adb.doc(`fleets/${df.data.fleetId}`).get()).data()
ok(dfd.status === 'stationed' && dfd.nextAt > Date.now() + 7 * 3600_000, 'Verstärkung ist beim Verbündeten stationiert')
ok((await adb.doc(`players/${uidA}`).get()).data().stats.defends >= 1, 'Statistik für Mission „Schulter an Schulter“')
// Piraten greifen B an: die Verstärkung kämpft mit
const pir = adb.collection('fleets').doc()
const colBNow = (await adb.doc(`world/seraph7/colossi/${uidB}`).get()).data()
await pir.set({ owner: 'npc:test', ownerName: 'Leerenpiraten', target: uidB, targetKind: 'player', targetName: colBNow.name, ships: { jaeger: 4, frachter: 0, lanze: 0, spaeher: 0 },
  speed: 100, launchAt: Date.now() - 60_000, arriveAt: Date.now() - 1000, point: { x: 0, y: 0 }, from: { x: 0, y: 0 }, status: 'outbound', returnAt: null, loot: null,
  nextAt: Date.now() - 1000, reportId: null, mission: 'attack' })
await asB()
await call('sync')
const drep = (await adb.collection('reports').where('participants', 'array-contains', uidA).orderBy('createdAt', 'desc').limit(1).get()).docs[0]?.data()
ok(drep?.kind === 'battle' && drep.allies?.[0]?.before?.jaeger === 20 && drep.battle.winner !== 'attacker', `Verstärkung kämpft mit (nachher ${drep?.allies?.[0]?.after?.jaeger} Jäger)`)
await asA()
await call('recallFleet', { fleetId: df.data.fleetId })
dfd = (await adb.doc(`fleets/${df.data.fleetId}`).get()).data()
ok(!dfd || dfd.status === 'returning', 'Verstärkung zurückgerufen')
await rejects(call('recallFleet', { fleetId: df.data.fleetId }), 'zweimal zurückrufen abgelehnt', 'Heimweg')
// Tresorkammer: Piraten plündern B, die Kammer sichert je Rohstoff eine feste Menge (Stufe 2: 3.240)
{
  const bSnap = (await adb.doc(`players/${uidB}`).get()).data()
  const keep = { ships: bSnap.ships, defense: bSnap.defense, res: bSnap.res, 'buildings.tresor': bSnap.buildings?.tresor ?? 0, 'buildings.deflektor': bSnap.buildings?.deflektor ?? 0 }
  const zero = (o) => Object.fromEntries(Object.keys(o ?? {}).map((k) => [k, 0]))
  await adb.doc(`players/${uidB}`).update({ ships: zero(bSnap.ships), defense: zero(bSnap.defense), res: { erz: 50000, kristall: 1000, plasma: 0 }, 'buildings.tresor': 2, 'buildings.deflektor': 0, lastUpdate: Date.now() })
  const pv = adb.collection('fleets').doc()
  await pv.set({ owner: 'npc:test', ownerName: 'Leerenpiraten', target: uidB, targetKind: 'player', targetName: colBNow.name, ships: { jaeger: 30, frachter: 40, lanze: 0, spaeher: 0 },
    speed: 100, launchAt: Date.now() - 60_000, arriveAt: Date.now() - 1000, point: { x: 0, y: 0 }, from: { x: 0, y: 0 }, status: 'outbound', returnAt: null, loot: null,
    nextAt: Date.now() - 1000, reportId: null, mission: 'attack' })
  await asB()
  await call('sync')
  const vrep = (await adb.collection('reports').where('participants', 'array-contains', uidB).orderBy('createdAt', 'desc').limit(1).get()).docs[0]?.data()
  ok(vrep?.battle?.winner === 'attacker' && vrep.loot.kristall === 0 && vrep.safe?.kristall >= 1000 && Math.abs(vrep.safe.erz - 3240) <= 1 && vrep.loot.erz > 0 && vrep.loot.erz <= (55000 - 3240) * 0.5,
    `Tresorkammer sichert Vorräte (Beute ${vrep?.loot?.erz} Erz / ${vrep?.loot?.kristall} Kristall, geschützt ${vrep?.safe?.erz} Erz / ${vrep?.safe?.kristall} Kristall)`)
  await adb.doc(`players/${uidB}`).update({ ...keep, lastUpdate: Date.now() })
  await asA()
}

// ───────── Herdenangriff: B schließt sich dem Angriff von A an ─────────
const jHerd = (await adb.doc(`players/${uidA}`).get()).data().herdId
const jWild = libWorld.generateSystem(libWorld.WORLD_SEED).colossi[3]
await adb.doc(`world/seraph7/wild/${jWild.id}`).set({ tamedBy: null }, { merge: true })
await adb.doc(`players/${uidA}`).update({ 'ships.lanze': 60, lastUpdate: Date.now() })
await adb.doc(`players/${uidB}`).update({ 'ships.lanze': 60, lastUpdate: Date.now() })
// Wal-Kette: Stufe 3 setzt Siege über Stufe 1 und 2 voraus
for (const u of [uidA, uidB]) await adb.doc(`players/${u}`).update({ 'wildWins.wild4': 1, 'wildWins.wild12': 1 })
const jl = await call('launchFleet', { target: jWild.id, ships: { lanze: 60 } })
const raidDoc = await adb.doc(`herds/${jHerd}/raids/${jl.data.fleetId}`).get()
ok(raidDoc.exists && raidDoc.data().ownerName === `Nova${rnd}`, 'Herdenangriff für die Herde angekündigt')
await asB()
await rejects(call('launchFleet', { target: 'brutmutter', ships: { lanze: 5 }, joinFleet: jl.data.fleetId }), 'anderes Ziel abgelehnt', 'anderes Ziel')
// Anführer-Flotte etwas später einschlagen lassen, damit B pünktlich sein kann
const jlDoc = (await adb.doc(`fleets/${jl.data.fleetId}`).get()).data()
await adb.doc(`fleets/${jl.data.fleetId}`).update({ arriveAt: jlDoc.arriveAt + 6 * 3600_000, nextAt: jlDoc.arriveAt + 6 * 3600_000 })
const jm = await call('launchFleet', { target: jWild.id, ships: { lanze: 60 }, joinFleet: jl.data.fleetId })
const jmDoc = (await adb.doc(`fleets/${jm.data.fleetId}`).get()).data()
ok(jmDoc.jointId === jl.data.fleetId && jmDoc.arriveAt === jlDoc.arriveAt + 6 * 3600_000 && jmDoc.nextAt > jmDoc.arriveAt, 'B schließt sich an: gleicher Einschlag')
await rejects(call('speedUpFleet', { fleetId: jm.data.fleetId }), 'Herdenangriff nicht beschleunigbar', 'gemeinsam')
await asA()
await adb.doc(`fleets/${jl.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await adb.doc(`fleets/${jm.data.fleetId}`).update({ arriveAt: Date.now() - 1000 })
await call('sync')
const jRep = (await adb.collection('reports').where('participants', 'array-contains', uidB).orderBy('createdAt', 'desc').limit(1).get()).docs[0]?.data()
ok(jRep?.joint?.length === 2 && jRep.battle.attackerStart.lanze === 120, `Gemeinsamer Kampf mit 120 Lanzen (${jRep?.battle?.winner})`)
const jmAfter = (await adb.doc(`fleets/${jm.data.fleetId}`).get()).data()
ok(!jmAfter || jmAfter.status === 'returning', 'Angeschlossene Flotte kehrt mit ihrem Anteil heim')
ok(!(await adb.doc(`herds/${jHerd}/raids/${jl.data.fleetId}`).get()).exists, 'Ankündigung nach dem Kampf entfernt')
for (const d of (await adb.collection('fleets').where('owner', 'in', [uidA, uidB]).get()).docs) await d.ref.delete()

// ───────── Trümmerfeld einsammeln ─────────
await adb.doc('world/seraph7/fields/d-test').set({ kind: 'debris', name: 'Trümmer bei Test', pos: { x: 300, y: 0 }, res: { erz: 9000, kristall: 3000, plasma: 0 }, createdAt: Date.now(), until: Date.now() + 48 * 3600_000 })
const shipsBeforeH = (await adb.doc(`players/${uidA}`).get()).data().ships
await adb.doc(`players/${uidA}`).update({ 'ships.frachter': 2, 'ships.lanze': 0, 'ships.jaeger': 0, lastUpdate: Date.now() })
await rejects(call('launchFleet', { target: 'd-gibtsnicht', ships: { frachter: 1 }, mission: 'harvest' }), 'verschwundenes Feld abgelehnt', 'verschwunden')
const hv = await call('launchFleet', { target: 'd-test', ships: { frachter: 2 }, mission: 'harvest' })
await adb.doc(`fleets/${hv.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await call('sync')
const hvF = (await adb.doc(`fleets/${hv.data.fleetId}`).get()).data()
const field = (await adb.doc('world/seraph7/fields/d-test').get()).data()
ok(hvF?.status === 'returning' && hvF.loot.erz > 0 && field.res.erz < 9000, `Trümmer eingesammelt: ${hvF?.loot?.erz} Erz, im Feld bleiben ${field?.res?.erz}`)
await adb.doc(`fleets/${hv.data.fleetId}`).delete()
await adb.doc(`players/${uidA}`).update({ ships: shipsBeforeH, lastUpdate: Date.now() })

// Angriff unterwegs abbrechen (Wal-Kette: Fortschritt für diesen Wal vorgeben)
const afWild = libWorld.generateSystem(libWorld.WORLD_SEED).colossi[0]
await adb.doc(`players/${uidA}`).update({ [`wildWins.${afWild.id}`]: 1 })
const af = await call('launchFleet', { target: afWild.id, ships: { jaeger: 3 } })
await call('recallFleet', { fleetId: af.data.fleetId })
const afd = (await adb.doc(`fleets/${af.data.fleetId}`).get()).data()
ok(afd?.status === 'returning' && !afd.reportId && afd.returnAt <= afd.launchAt + 2 * (Date.now() - afd.launchAt) + 60_000, `Angriff auf dem Hinweg abgebrochen, Flotte kehrt um (${afd?.status})`)

// ───────── Zweiter Bauplatz, Minispiel, Piratenschwarm, Sonar ─────────
await adb.doc(`players/${uidA}`).update({ chronit: 40, queue: null, queue2: null, slot2Until: 0, res: { erz: 90000, kristall: 90000, plasma: 30000 }, lastUpdate: Date.now(), 'buildings.nervenzentrum': 4, 'buildings.werft': 3, 'genes.klingenkiefer': 0 })
await atLeast(uidA, { lager: 5 }, { tiefbohrung: 2 })
await call('build', { building: 'erzbohrer' })
await rejects(call('build', { building: 'kristallsieb' }), 'ohne zweiten Bauplatz nur ein Bau', 'bereits')
await call('buyBuildSlot')
await call('build', { building: 'kristallsieb' })
let pa = (await adb.doc(`players/${uidA}`).get()).data()
ok(pa.queue?.building === 'erzbohrer' && pa.queue2?.building === 'kristallsieb' && pa.chronit === 10, 'Zweiter Bauplatz: zwei Gebäude gleichzeitig (30 Chronit)')
await call('cancelQueue', { kind: 'build2' })
ok(!(await adb.doc(`players/${uidA}`).get()).data().queue2, 'Zweiten Bauauftrag abgebrochen')
// Minispiel: Am Tag eines neuen Spiels (Paket p10) braucht die Einlösung eine vom Server gestartete Runde (Startzeit zurückdatiert)
const libMg = requireFn('./lib/src/shared/minigame.js')
const mgToday = libMg.gameOfDay(libDaily.dayOf(Date.now())).key
const mgP10 = ['walgesang', 'sternraetsel', 'nebelfahrt', 'bergung'].includes(mgToday)
const claimMg = async (score) => {
  if (mgP10) { await call('p10StartRound', { game: mgToday }); await adb.doc(`players/${uidA}`).update({ 'minigame.session.at': Date.now() - 90_000 }) }
  return call('claimMinigame', { score: mgP10 ? Math.min(score, 50) : score, game: mgToday })
}
const mg = await claimMg(20)
ok(mg.data.reward.res.erz > 0 && mg.data.reward.chronit === 1, `Minispiel: +${mg.data.reward.res.erz} Erz, +${mg.data.reward.chronit} Chronit`)
ok(mg.data.gear === null || Array.isArray(mg.data.gear?.pieces), 'Minispiel meldet Ausrüstungsbeute im Feld gear (oder null)')
await rejects(call('claimMinigame', { score: 20 }), 'Minispiel nicht sofort wieder', 'durchatmen')
await rejects(call('claimMinigame', { score: 99999 }), 'absurde Punktzahl abgelehnt', 'Punktzahl')
await adb.doc(`players/${uidA}`).update({ 'minigame.lastAt': 0 })
await claimMg(80)
await adb.doc(`players/${uidA}`).update({ 'minigame.lastAt': 0 })
await claimMg(30)
// p10: Rundenstart nur für das Spiel des Tages, Plausibilität der Punktzahl
{
  const otherP10 = mgToday === 'bergung' ? 'walgesang' : 'bergung'
  await rejects(call('p10StartRound', { game: 'splitterjagd' }), 'p10: kein neues Spiel abgelehnt', 'Unbekanntes')
  await rejects(call('p10StartRound', { game: otherP10 }), 'p10: nur das Spiel des Tages startet', 'nicht dran')
  await adb.doc(`players/${uidA}`).update({ 'minigame.lastAt': 0 })
  await rejects(call('claimMinigame', { score: 5, game: otherP10 }), 'p10: Einlösung für ein anderes Spiel abgelehnt', 'anderes Minispiel')
  if (mgP10) {
    const st = await call('p10StartRound', { game: mgToday })
    ok(Number.isInteger(st.data.seed) && st.data.seed >= 0, 'p10: Server vergibt den Seed der Runde')
    await rejects(call('claimMinigame', { score: 45, game: mgToday }), 'p10: 45 Punkte direkt nach dem Start unplausibel', 'Spielzeit')
    await adb.doc(`players/${uidA}`).update({ 'minigame.session.at': Date.now() - 30 * 60_000 })
    await rejects(call('claimMinigame', { score: 5, game: mgToday }), 'p10: abgelaufene Runde abgelehnt', 'abgelaufen')
  }
}
const libEvents = requireFn('./lib/src/shared/events.js')
if (libEvents.eventAt(Date.now())?.key !== 'piratenschwarm') {
  await rejects(call('launchFleet', { target: 'mutterschiff', ships: { jaeger: 5 } }), 'Mutterschiff nur am Schwarm-Tag', 'nicht im System')
}
await adb.doc(`players/${uidA}`).update({ 'buildings.sonar': 1 })
const sn = await call('sonarScan')
const snBer = (await adb.doc(`players/${uidA}`).get()).data().berufung
ok(sn.data.range === requireFn('./lib/src/shared/economy.js').sonarRange(1) * (snBer === 'seher' ? 1.15 : 1), 'Sonar-Reichweite folgt der neuen Formel (260 + 130 je Stufe)')
ok(sn.data.range > 0 && Array.isArray(sn.data.contacts), `Sonar Reichweite ${sn.data.range}, ${sn.data.contacts.length} Kontakte`)
await rejects(call('buildUnits', { unit: 'rochen', count: 1 }), 'Stachelrochen braucht Klingenkiefer', 'Genstufe')
// ───────── Kolonien, Spielermarkt, Forschungsplatz, Bestenliste ─────────
const wild0 = libWorld.generateSystem(libWorld.WORLD_SEED).colossi[1]
await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 8, res: { erz: 90000, kristall: 90000, plasma: 30000 }, goods: { splitter: 20, perlen: 10, urkern: 0 }, wildWins: { [wild0.id]: 2 }, colonies: [], queue: null, queue2: null, lastUpdate: Date.now() })
await rejects(call('tameColossus', { wildId: wild0.id }), 'Zähmen erst nach 3 Siegen', 'Siegen')
await adb.doc(`players/${uidA}`).update({ [`wildWins.${wild0.id}`]: 3 })
await call('tameColossus', { wildId: wild0.id })
pa = (await adb.doc(`players/${uidA}`).get()).data()
ok(pa.colonies?.[0]?.id === wild0.id && pa.goods.splitter === 12 && (await adb.doc(`world/seraph7/wild/${wild0.id}`).get()).data().tamedBy === uidA, 'Wilder Koloss gezähmt (Kolonie, Kosten abgezogen)')
await rejects(call('launchFleet', { target: wild0.id, ships: { jaeger: 1 } }), 'eigene Kolonie nicht angreifbar', 'Kolonie')
const wild1 = libWorld.generateSystem(libWorld.WORLD_SEED).colossi[2]
await adb.doc(`players/${uidA}`).update({ [`wildWins.${wild1.id}`]: 5 })
await rejects(call('tameColossus', { wildId: wild1.id }), 'Kolonie-Grenze durch Kolossherz', 'höchstens')
await call('upgradeColony', { id: wild0.id })
ok((await adb.doc(`players/${uidA}`).get()).data().colonies[0].level === 2, 'Kolonie auf Stufe 2 ausgebaut')
await rejects(call('upgradeColonyModule', { id: wild0.id, module: 'hack' }), 'unbekanntes Kolonie-Gebäude abgelehnt', 'Unbekannt')
await call('upgradeColonyModule', { id: wild0.id, module: 'erzader' })
await call('upgradeColonyModule', { id: wild0.id, module: 'erzader' })
const colM = (await adb.doc(`players/${uidA}`).get()).data().colonies[0]
ok(colM.modules?.erzader === 2, 'Kolonie-Gebäude Erzader-Bohrer auf Stufe 2')
await rejects(call('upgradeColonyModule', { id: wild0.id, module: 'kristallgarten' }), 'Kolonie-Bauplätze begrenzt durch Kolonie-Stufe', 'Bauplätze')
// Kolonie auflösen (v0.104): Platz wird frei, der Koloss wieder wild, ein anderer lässt sich zähmen
await rejects(call('releaseColony', { id: 'gibtsnicht' }), 'fremde/unbekannte Kolonie nicht auflösbar', 'nicht gefunden')
await call('releaseColony', { id: wild0.id })
const relP = (await adb.doc(`players/${uidA}`).get()).data()
ok(relP.colonies.length === 0 && !(await adb.doc(`world/seraph7/wild/${wild0.id}`).get()).data().tamedBy && relP.wildWins[wild0.id] === 3, 'Kolonie aufgelöst: Platz frei, Koloss wieder wild, Siege bleiben')
await call('tameColossus', { wildId: wild1.id })
ok((await adb.doc(`players/${uidA}`).get()).data().colonies[0]?.id === wild1.id, 'Nach dem Auflösen lässt sich ein anderer Koloss zähmen')
// Zustand für die folgenden Tests wiederherstellen
await adb.doc(`players/${uidA}`).update({ colonies: [colM] })
await adb.doc(`world/seraph7/wild/${wild1.id}`).set({ tamedBy: requireFn('firebase-admin/firestore').FieldValue.delete() }, { merge: true })
await adb.doc(`world/seraph7/wild/${wild0.id}`).set({ tamedBy: uidA, tamedName: 'Test', tamedAt: Date.now() }, { merge: true })
// Kolonie-Gebäude und Umbenennen (v0.106 k1)
{
  const k1Before = (await adb.doc(`players/${uidA}`).get()).data()
  await adb.doc(`players/${uidA}`).update({ colonies: [{ ...colM, level: 6, modules: {} }], res: { erz: 400000, kristall: 400000, plasma: 200000 }, lastUpdate: Date.now() })
  for (const m of ['brutstation', 'speicherkammer', 'handelsposten', 'sonarboje']) await call('upgradeColonyModule', { id: wild0.id, module: m })
  const k1Col = (await adb.doc(`players/${uidA}`).get()).data().colonies[0]
  ok(k1Col.modules?.brutstation === 1 && k1Col.modules?.speicherkammer === 1 && k1Col.modules?.handelsposten === 1 && k1Col.modules?.sonarboje === 1, 'Neue Kolonie-Gebäude (Brutstation, Speicherkammer, Handelsposten, Sonarboje) gebaut')
  await call('upgradeColonyModule', { id: wild0.id, module: 'brutstation' })
  await call('upgradeColonyModule', { id: wild0.id, module: 'brutstation' })
  await rejects(call('upgradeColonyModule', { id: wild0.id, module: 'brutstation' }), 'Brutstation über Kolonie-Bauplätze hinaus abgelehnt', 'Bauplätze')
  await rejects(call('renameColony', { id: wild0.id, name: 'x' }), 'Kolonie-Name zu kurz abgelehnt', '2 bis 24')
  await rejects(call('renameColony', { id: wild0.id, name: 'Besuche www.beispiel.de' }), 'Kolonie-Name mit Link abgelehnt', '2 bis 24')
  await rejects(call('renameColony', { id: 'gibtsnicht', name: 'Perlenbucht' }), 'fremde Kolonie nicht umbenennbar', 'nicht gefunden')
  await call('renameColony', { id: wild0.id, name: '  Perlenbucht ' })
  ok((await adb.doc(`players/${uidA}`).get()).data().colonies[0].name === 'Perlenbucht', 'Kolonie umbenannt')
  await adb.doc(`players/${uidA}`).update({ colonies: [colM], res: k1Before.res, lastUpdate: Date.now() })
}
// Außenposten in den Gürteln
const herzBeforeOp = (await adb.doc(`players/${uidA}`).get()).data().buildings.nervenzentrum
await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 5, outposts: [], res: { erz: 90000, kristall: 90000, plasma: 30000 }, lastUpdate: Date.now() })
await rejects(call('buildOutpost', { belt: 'b0' }), 'Außenposten erst ab Kolossherz 6', 'Kolossherz 6')
await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 6 })
await rejects(call('buildOutpost', { belt: 'zz' }), 'unbekannter Gürtel abgelehnt', 'Unbekannt')
await rejects(call('buildOutpost', { belt: 'a/b' }), 'Gürtelkennung mit Schrägstrich abgelehnt', 'Ungültige Angabe')
await call('buildOutpost', { belt: 'b0' })
await rejects(call('buildOutpost', { belt: 'b0' }), 'je Gürtel nur ein Außenposten', 'schon')
await rejects(call('buildOutpost', { belt: 'b1' }), 'zweiter Außenposten erst ab Kolossherz 9', 'Kolossherz 9')
await call('upgradeOutpost', { belt: 'b0' })
const opA = (await adb.doc(`players/${uidA}`).get()).data()
ok(opA.outposts?.length === 1 && opA.outposts[0].level === 2 && opA.res.erz < 90000 - 6000 - 10000, `Außenposten gebaut und auf Stufe ${opA.outposts?.[0]?.level} ausgebaut`)
// Verteidigbare Außenposten: öffentlicher Eintrag, Besatzung, Angriff, Beute
{
  const opId = `op:${uidA}:b0`
  const pubRef = adb.doc(`world/seraph7/outposts/${opId}`)
  // Koloss weit außerhalb der Gürtel parken: sonst liefert der Außenposten seinen Vorrat je nach Tageszeit sofort ab
  const colA0 = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
  await adb.doc(`world/seraph7/colossi/${uidA}`).update({ shieldUntil: 0, cloakedSince: null, protectedUntil: 0, baseRadius: 5000, wobble: 0 })
  await adb.doc(`players/${uidA}`).update({ cloakedSince: null })
  ok((await pubRef.get()).exists && (await pubRef.get()).data().level === 2, 'Außenposten ist öffentlich eingetragen (Stufe 2)')
  await pubRef.delete()
  await libOp.syncPublicOutposts(uidA)
  ok((await pubRef.get()).exists, 'Abgleich trägt fehlende öffentliche Außenposten nach')
  for (const d of (await adb.collection('fleets').where('owner', '==', uidA).get()).docs) await d.ref.delete()
  await adb.doc(`players/${uidA}`).update({ 'ships.jaeger': 200, 'ships.frachter': 5, protectedUntil: 0, 'outposts': [{ belt: 'b0', level: 2, builtAt: Date.now(), stock: 100000 }], lastUpdate: Date.now() })
  await rejects(call('launchFleet', { target: opId, ships: { jaeger: 10 } }), 'eigenen Außenposten angreifen abgelehnt', 'eigener')
  await rejects(call('launchFleet', { target: 'op:nobody:b0', ships: { jaeger: 10 }, mission: 'defend' }), 'Besatzung an fremdem unbekanntem Außenposten abgelehnt', 'nicht mehr')
  const gl = await call('launchFleet', { target: opId, ships: { jaeger: 100 }, mission: 'defend' })
  const glDoc = (await adb.doc(`fleets/${gl.data.fleetId}`).get()).data()
  ok(glDoc.targetKind === 'outpost' && glDoc.mission === 'defend' && glDoc.status === 'outbound', 'Besatzung fliegt zum Außenposten')
  await adb.doc(`fleets/${gl.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  const glAfter = (await adb.doc(`fleets/${gl.data.fleetId}`).get()).data()
  ok(glAfter.status === 'stationed' && glAfter.nextAt > Date.now() + 20 * 86_400_000, 'Besatzung ist stationiert (bis zum Rückruf)')

  // Angreifer D
  await signOut(auth)
  const du = await createUserWithEmailAndPassword(auth, `d${rnd}@test.de`, 'geheim123')
  const uidD = du.user.uid
  await call('joinWorld', { name: `Raub${rnd}`, colossusName: 'Raeuber' })
  await adb.doc(`players/${uidD}`).update({ 'ships.jaeger': 2500, 'ships.frachter': 3000, protectedUntil: 0, lastUpdate: Date.now() })
  await adb.doc(`world/seraph7/colossi/${uidD}`).update({ protectedUntil: 0 })
  const stockBefore = (await adb.doc(`players/${uidA}`).get()).data().outposts[0].stock
  await rejects(call('launchFleet', { target: opId, ships: { jaeger: 15 } }), 'Stärkeschutz gilt auch für Außenposten', 'Stärkeschutz')
  await adb.doc(`players/${uidD}`).update({ [`foes.${uidA}`]: Date.now() })
  // schwacher Angriff scheitert an Besatzung und Wachdrohnen
  const wk = await call('launchFleet', { target: opId, ships: { jaeger: 15 } })
  await adb.doc(`fleets/${wk.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  const wkRep = (await adb.collection('reports').where('participants', 'array-contains', uidA).get()).docs.map((d) => d.data()).find((r) => r.targetKind === 'outpost')
  ok(wkRep?.battle?.winner === 'defender' && wkRep.loot.erz === 0, 'Schwacher Angriff auf den Außenposten scheitert')
  ok((await adb.doc(`players/${uidA}`).get()).data().outposts[0].stock >= stockBefore, 'Vorrat blieb unberührt')
  // starker Angriff gewinnt und plündert einen Teil des Vorrats
  const st = await call('launchFleet', { target: opId, ships: { jaeger: 2400, frachter: 3000 } })
  await adb.doc(`fleets/${st.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  const reps = (await adb.collection('reports').where('participants', 'array-contains', uidA).get()).docs.map((d) => d.data()).filter((r) => r.targetKind === 'outpost' && r.kind === 'battle')
  const stRep = reps.find((r) => r.battle.winner === 'attacker')
  ok(!!stRep && stRep.loot.erz > 0 && stRep.loot.erz <= stockBefore * 0.5 + 1, `Starker Angriff plündert höchstens die Hälfte des Vorrats (${stRep?.loot?.erz} Erz)`)
  const aAfter = (await adb.doc(`players/${uidA}`).get()).data()
  ok(aAfter.outposts[0].stock <= stockBefore - stRep.loot.erz + 1 && aAfter.outposts[0].level === 2, 'Vorrat sank, Außenposten blieb stehen')
  ok(!(await adb.doc(`fleets/${gl.data.fleetId}`).get()).exists || (await adb.doc(`fleets/${gl.data.fleetId}`).get()).data().ships.jaeger < 100, 'Besatzung hat Verluste')
  // geschützte Ziele
  await adb.doc(`world/seraph7/colossi/${uidA}`).update({ shieldUntil: Date.now() + 3_600_000 })
  await rejects(call('launchFleet', { target: opId, ships: { jaeger: 5 } }), 'Schildkuppel schützt den Außenposten', 'Schildkuppel')
  await adb.doc(`world/seraph7/colossi/${uidA}`).update({ shieldUntil: 0 })
  await asA()
  const incOp = await getDocs(query(collection(db, 'fleets'), where('targetOwner', '==', uidA)))
  ok(incOp.docs.some((d) => d.data().owner !== uidA), 'Besitzer sieht fremde Flotten, die seinen Außenposten angreifen')
  await adb.doc(`world/seraph7/colossi/${uidA}`).update({ baseRadius: colA0.baseRadius, wobble: colA0.wobble })
  for (const d of (await adb.collection('fleets').where('target', '>=', 'op:').where('target', '<', 'op;').get()).docs) await d.ref.delete()
  await asA()
}
await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': herzBeforeOp, outposts: [], lastUpdate: Date.now() })
// Replikator (Sternenfahrer-Technik)
const resBeforeRep = (await adb.doc(`players/${uidA}`).get()).data().res
await adb.doc(`players/${uidA}`).update({ 'buildings.replikator': 0, res: { erz: 1000, kristall: 20000, plasma: 1000 }, lastUpdate: Date.now() })
await rejects(call('replicate', { from: 'kristall', to: 'erz', amount: 1000 }), 'Replikator nötig', 'Replikator')
await adb.doc(`players/${uidA}`).update({ 'buildings.replikator': 2 })
await rejects(call('replicate', { from: 'kristall', to: 'erz', amount: 999999 }), 'Replikator-Menge begrenzt', 'Menge')
await call('replicate', { from: 'kristall', to: 'erz', amount: 2000 })
const repA = (await adb.doc(`players/${uidA}`).get()).data()
ok(repA.res.kristall < 18100 && repA.res.erz > 2900, `Replikator: 2.000 Kristall → ${Math.round(repA.res.erz - 1000)} Erz`)
await adb.doc(`players/${uidA}`).update({ res: resBeforeRep, lastUpdate: Date.now() })
// Kolonie als Startpunkt
const shipsBeforeCol = (await adb.doc(`players/${uidA}`).get()).data().ships
await adb.doc(`players/${uidA}`).update({ 'ships.jaeger': 20, lastUpdate: Date.now() })
await rejects(call('launchFleet', { target: wild1.id, ships: { jaeger: 5 }, from: wild0.id }), 'Start von Kolonie erst ab Stufe 3', 'Kolonie-Stufe')
await rejects(call('launchFleet', { target: wild1.id, ships: { jaeger: 5 }, from: 'gibtsnicht' }), 'fremde Kolonie als Start abgelehnt', 'gehört dir nicht')
const colsNow = (await adb.doc(`players/${uidA}`).get()).data().colonies
await adb.doc(`players/${uidA}`).update({ colonies: colsNow.map((c) => c.id === wild0.id ? { ...c, level: 3 } : c) })
const cf = await call('launchFleet', { target: wild1.id, ships: { jaeger: 5 }, from: wild0.id })
const cfd = (await adb.doc(`fleets/${cf.data.fleetId}`).get()).data()
const w0p = libWorld.colossusPos(wild0, cfd.launchAt)
ok(cfd.originId === wild0.id && Math.hypot(cfd.from.x - w0p.x, cfd.from.y - w0p.y) < 1, 'Flotte startet an der Kolonie')
await adb.doc(`fleets/${cf.data.fleetId}`).delete()
await adb.doc(`players/${uidA}`).update({ ships: shipsBeforeCol, colonies: colsNow, lastUpdate: Date.now() })
// Sternenruf: gemeinsames Wochenziel
const libRuf = requireFn('./lib/src/shared/sternenruf.js')
const wk = libRuf.weekId(Date.now())
await adb.doc(`world/seraph7/ruf/${wk}`).set({ kind: libRuf.weekTheme(Date.now()).kind, target: 100, total: 70, contrib: { [uidB]: 1 }, names: {} })
await rejects(call('claimRuf', { week: wk }), 'Sternenruf ohne Beitrag nichts abzuholen', 'keine Stufe')
await adb.doc(`world/seraph7/ruf/${wk}`).update({ [`contrib.${uidA}`]: 20 })
const chrBefore = (await adb.doc(`players/${uidA}`).get()).data().chronit
const rc = await call('claimRuf', { week: wk })
const chrAfter = (await adb.doc(`players/${uidA}`).get()).data().chronit
ok(rc.data.tiers.join() === 'Bronze,Silber' && chrAfter - chrBefore === 30, `Sternenruf: ${rc.data.tiers.join(' + ')} abgeholt (+${chrAfter - chrBefore} Chronit)`)
await rejects(call('claimRuf', { week: wk }), 'Sternenruf nicht doppelt', 'keine Stufe')
await rejects(call('claimRuf', { week: 'w1' }), 'alte Woche abgelehnt', 'vorbei')
// Sprungtor nach Vorrh-12
const libVorrh = requireFn('./lib/src/shared/vorrh.js')
const vw = libVorrh.VORRH_COLOSSI[0]
await adb.doc(`players/${uidA}`).update({ [`wildWins.${vw.id}`]: 1 })   // Wal-Kette: Vorrh-Wale sind erst nach Fortschritt angreifbar
const shipsBeforeV = (await adb.doc(`players/${uidA}`).get()).data().ships
await adb.doc(`players/${uidA}`).update({ 'buildings.warpkern': 0, 'ships.lanze': 300, lastUpdate: Date.now() })
await rejects(call('launchFleet', { target: vw.id, ships: { lanze: 300 } }), 'Vorrh-12 braucht Warpkern 3', 'Warpkern')
await adb.doc(`players/${uidA}`).update({ 'buildings.warpkern': 3 })
await rejects(call('launchFleet', { target: vw.id, ships: { lanze: 10 }, mission: 'defend', hours: 2 }), 'keine Verstärkung nach Vorrh-12', 'Verstärkung')
const vf = await call('launchFleet', { target: vw.id, ships: { lanze: 300 } })
const vfd = (await adb.doc(`fleets/${vf.data.fleetId}`).get()).data()
ok(vfd.system === 'vorrh' && vfd.gateAt > vfd.launchAt && vfd.exitAt - vfd.gateAt === libVorrh.JUMP_MS && vfd.arriveAt > vfd.exitAt, 'Flug nach Vorrh-12 führt durchs Sprungtor')
await rejects(call('recallFleet', { fleetId: vf.data.fleetId }), 'kein Rückruf hinter dem Tor', 'Sprungtor')
await rejects(call('speedUpFleet', { fleetId: vf.data.fleetId }), 'Sprung nicht beschleunigbar', 'Sprung')
const herzBeforeHueter = (await adb.doc(`players/${uidA}`).get()).data().buildings.nervenzentrum
await adb.doc(`players/${uidA}`).update({ 'ships.lanze': 5, 'buildings.nervenzentrum': 7, lastUpdate: Date.now() })
await rejects(call('launchFleet', { target: 'v-hueter', ships: { lanze: 1 } }), 'Torhüter braucht Kolossherz 8', 'Kolossherz 8')
await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': herzBeforeHueter })
await adb.doc(`fleets/${vf.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
await call('sync')
const vfr = (await adb.doc(`fleets/${vf.data.fleetId}`).get()).data()
const vRep = (await getDocs(query(collection(db, 'reports'), where('participants', 'array-contains', uidA)))).docs.map((d) => d.data()).filter((r) => r.target === vw.id || r.defenderName === vw.name)
ok(!!vRep.length, `Kampf in Vorrh-12 ausgewertet (${vRep[0]?.battle?.winner ?? '?'})`)
ok(!vfr || (vfr.status === 'returning' && vfr.returnGateAt > Date.now() - 5000 && vfr.returnAt > vfr.returnGateAt), 'Rückflug durchs Sprungtor geplant')
if (vfr) await adb.doc(`fleets/${vf.data.fleetId}`).delete()
await adb.doc(`players/${uidA}`).update({ ships: shipsBeforeV, 'buildings.warpkern': 0, lastUpdate: Date.now() })
// Ruf bei den Fraktionen
const repBefore = (await adb.doc(`players/${uidA}`).get()).data()
await adb.doc(`players/${uidA}`).update({ res: { erz: 50000, kristall: 50000, plasma: 50000 }, lastUpdate: Date.now() })
await rejects(call('payTribute', { erz: 10, kristall: 0, plasma: 0 }), 'zu kleiner Tribut abgelehnt', 'lachen')
const tb = await call('payTribute', { erz: 20000, kristall: 0, plasma: 0 })
const repAfterT = (await adb.doc(`players/${uidA}`).get()).data()
ok(tb.data.gained === 20 && (repAfterT.rep?.piraten ?? 0) - (repBefore.rep?.piraten ?? 0) === 20 && repAfterT.res.erz < 30100, `Tribut an die Piraten: +${tb.data.gained} Ruf`)
await adb.doc(`players/${uidA}`).update({ res: repBefore.res, lastUpdate: Date.now() })
// Ehrentitel (kosmetisch)
await rejects(call('setTitle', { id: 'kriegsherr' }), 'unverdienter Titel abgelehnt', 'noch nicht verdient')
await rejects(call('setTitle', { id: 'quatsch' }), 'unbekannter Titel abgelehnt', 'Unbekannter')
await adb.doc(`players/${uidA}`).update({ 'stats.raidsWon': 30 })
await call('setTitle', { id: 'jaeger' })
ok((await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data().title === 'Jäger der Leere', 'Ehrentitel getragen und auf der Karte sichtbar')
await call('setTitle', { id: '' })
ok((await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data().title === null, 'Ehrentitel abgelegt')
// Spielermarkt: A bietet Erz gegen Kristall, B nimmt an
pa = (await adb.doc(`players/${uidA}`).get()).data()
await rejects(call('createOffer', { give: { key: 'kristall', amount: 50000 }, want: { key: 'erz', amount: 1 } }), 'Verschenken abgelehnt', 'unrealistisch')
await rejects(call('createOffer', { give: { key: 'erz', amount: 10000 }, want: { key: 'kristall', amount: 3000 } }), 'Neues Konto verschenkt keinen Wert per Dumpingpreis', 'Neue Konten')
await rejects(call('acceptOffer', { id: '' }), 'Angebot ohne Kennung abgelehnt (kein interner Fehler)', 'invalid-argument')
await rejects(call('bidOffer', { id: 'a/b', amount: 5 }), 'Angebotskennung mit Schrägstrich abgelehnt', 'invalid-argument')
await rejects(call('cancelOffer', { id: '../x' }), 'Kennung mit Punkten abgelehnt', 'invalid-argument')
await rejects(call('launchFleet', { target: 'x'.repeat(3000), ships: { jaeger: 1 } }), 'Flottenziel mit überlanger Kennung abgelehnt', 'Ungültiges Ziel')
const of = await call('createOffer', { give: { key: 'erz', amount: 10000 }, want: { key: 'kristall', amount: 6000 } })
const erzAfterOffer = (await adb.doc(`players/${uidA}`).get()).data().res.erz
await rejects(call('acceptOffer', { id: of.data.id }), 'eigenes Angebot nicht annehmbar', 'Eigene')
await asB()
await adb.doc(`players/${uidB}`).update({ session: null, res: { erz: 1000, kristall: 20000, plasma: 1000 }, lastUpdate: Date.now() })
await call('acceptOffer', { id: of.data.id })
const mb = (await adb.doc(`players/${uidB}`).get()).data()
const ma = (await adb.doc(`players/${uidA}`).get()).data()
ok(mb.res.erz >= 10900 && mb.res.kristall <= 14100 && ma.res.kristall - pa.res.kristall >= 5650 && !(await adb.doc(`market/${of.data.id}`).get()).exists, 'Marktangebot angenommen (5 % Gebühr)')
await rejects(call('acceptOffer', { id: of.data.id }), 'Angebot nur einmal', 'nicht mehr')
await asA()
const of2 = await call('createOffer', { give: { key: 'plasma', amount: 1000 }, want: { key: 'erz', amount: 3000 } })
await call('cancelOffer', { id: of2.data.id })
ok(!(await adb.doc(`market/${of2.data.id}`).get()).exists, 'Angebot zurückgezogen')
ok(erzAfterOffer < pa.res.erz, 'Ware liegt beim Einstellen in Treuhand')
// v0.106 k5: Wirtschaft p9 – Handelsaufträge, Forschungszweig, Nachtliste
// (A und B werden am Ende vollständig auf ihren Stand vor dem Abschnitt zurückgesetzt; angemeldet ist am Ende A.)
{
  const { FieldValue: FV } = requireFn('firebase-admin/firestore')
  const DAY = 86_400_000
  const keepA = (await adb.doc(`players/${uidA}`).get()).data()
  const keepB = (await adb.doc(`players/${uidB}`).get()).data()
  const fakeHerd = `k5herd${rnd}`
  const N = (s) => `k5${s}${rnd}`
  const erzOf = async (u) => (await adb.doc(`players/${u}`).get()).data().res
  const dropOrders = async () => { for (const d of (await adb.collection('tradeOrders').get()).docs) if ([uidA, uidB].includes(d.data().maker)) await d.ref.delete() }
  await dropOrders()
  const base = { res: { erz: 50000, kristall: 50000, plasma: 5000 }, queue: null, queue2: null, buildQueue: [], nightPlan: [], p9od: FV.delete(), herdId: null, lastUpdate: Date.now() }
  await adb.doc(`players/${uidA}`).update({ ...base, joinedAt: Date.now() })
  await adb.doc(`players/${uidB}`).update({ ...base, res: { erz: 1000, kristall: 30000, plasma: 1000 }, joinedAt: Date.now() })
  await asA()
  const give = { key: 'erz', amount: 10000 }, want = { key: 'kristall', amount: 6250 }   // Kurs 1,0
  // Neue Konten (unter 3 Tagen) handeln nicht mit Spielern
  await rejects(call('p9OrderCreate', { give, want, nonce: N('jung') }), 'Handelsauftrag: Konto unter 3 Tagen abgelehnt', 'Neue Konten')
  await adb.doc(`players/${uidA}`).update({ joinedAt: Date.now() - 5 * DAY })
  await adb.doc(`players/${uidB}`).update({ joinedAt: Date.now() - 5 * DAY })
  // Eingaben und Kursgrenze
  await rejects(call('p9OrderCreate', { give, want: { key: 'erz', amount: 100 }, nonce: N('gleich') }), 'Handelsauftrag: gleiche Ware abgelehnt', 'verschiedene')
  await rejects(call('p9OrderCreate', { give: { key: 'erz', amount: 1000 }, want: { key: 'kristall', amount: 4000 }, nonce: N('kurs') }), 'Handelsauftrag: Kurs über dem Dreifachen abgelehnt', 'Kurs')
  await rejects(call('p9OrderCreate', { give: { key: 'kristall', amount: 4000 }, want: { key: 'erz', amount: 1000 }, nonce: N('kurs2') }), 'Handelsauftrag: Kurs unter einem Drittel abgelehnt', 'Kurs')
  await rejects(call('p9OrderCreate', { give: { key: 'gold', amount: 10 }, want, nonce: N('ware') }), 'Handelsauftrag: unbekannte Ware abgelehnt', 'nicht handelbar')
  await rejects(call('p9OrderCreate', { give: { key: 'erz', amount: -5 }, want, nonce: N('menge') }), 'Handelsauftrag: negative Menge abgelehnt', 'Menge')
  await rejects(call('p9OrderCreate', { give, want, nonce: 'a/b' }), 'Handelsauftrag: ungültige Anfragenummer abgelehnt', 'Ungültig')
  await rejects(call('p9OrderCreate', { give: { key: 'erz', amount: 400000 }, want: { key: 'kristall', amount: 250000 }, nonce: N('tag') }), 'Handelsauftrag: Tageslimit (Wert) greift', 'Tageslimit')
  // Anlegen: Ware geht in Treuhand, doppelte Anfragenummer legt nichts doppelt an
  const a0 = await erzOf(uidA)
  const o1 = await call('p9OrderCreate', { give, want, nonce: N('eins') })
  const o1doc = (await adb.doc(`tradeOrders/${o1.data.id}`).get()).data()
  const a1 = await erzOf(uidA)
  ok(o1.data.dup === false && o1doc?.maker === uidA && o1doc.give.amount === 10000 && o1doc.expiresAt - o1doc.createdAt === 48 * 3_600_000, 'Handelsauftrag angelegt (48 h Laufzeit)')
  ok(Math.abs(a0.erz - a1.erz - 10000) < 150, `Angebotene Ware liegt in Treuhand (Erz ${Math.round(a0.erz)} → ${Math.round(a1.erz)})`)
  const o1b = await call('p9OrderCreate', { give, want, nonce: N('eins') })
  const a1b = await erzOf(uidA)
  ok(o1b.data.dup === true && o1b.data.id === o1.data.id && Math.abs(a1b.erz - a1.erz) < 150, 'Wiederholter Aufruf mit derselben Nummer legt nichts doppelt an')
  // Liste
  const lst = await call('p9OrderList', { limit: 30 })
  ok(lst.data.orders.some((o) => o.id === o1.data.id && o.mine === true && o.rate === 1), 'Auftragsliste zeigt den Auftrag samt Kurs')
  const mine = await call('p9OrderList', { mine: true })
  ok(mine.data.orders.some((o) => o.id === o1.data.id) && mine.data.returned === 0, 'Eigene Aufträge abrufbar')
  await rejects(call('p9OrderTake', { id: o1.data.id }), 'Handelsauftrag: eigenen Auftrag nicht annehmbar', 'Eigene Aufträge')
  // Annehmen: B ist zuerst zu jung, dann älter
  await asB()
  await adb.doc(`players/${uidB}`).update({ joinedAt: Date.now() })
  await rejects(call('p9OrderTake', { id: o1.data.id }), 'Handelsauftrag: Annehmen mit Konto unter 3 Tagen abgelehnt', 'Neue Konten')
  await adb.doc(`players/${uidB}`).update({ joinedAt: Date.now() - 5 * DAY })
  await rejects(call('p9OrderTake', { id: 'gibtsnicht' }), 'Handelsauftrag: unbekannter Auftrag abgelehnt', 'nicht mehr')
  await rejects(call('p9OrderCancel', { id: o1.data.id }), 'Handelsauftrag: fremder Auftrag nicht stornierbar', 'nicht dein')
  const b0 = await erzOf(uidB), am0 = await erzOf(uidA)
  const tk = await call('p9OrderTake', { id: o1.data.id })
  const b1 = await erzOf(uidB), am1 = await erzOf(uidA)
  ok(tk.data.got === 9500 && Math.abs(b1.erz - b0.erz - 9500) < 150 && Math.abs(b0.kristall - b1.kristall - 6250) < 150, `Annahme: 5 % Gebühr verbrennen (B bekommt ${tk.data.got} Erz, zahlt 6250 Kristall)`)
  ok(Math.abs(am1.kristall - am0.kristall - 5937) < 150, `Ausstellerin bekommt nach 5 % Gebühr ${Math.round(am1.kristall - am0.kristall)} Kristall`)
  ok(!(await adb.doc(`tradeOrders/${o1.data.id}`).get()).exists, 'Auftrag nach Annahme gelöscht')
  await rejects(call('p9OrderTake', { id: o1.data.id }), 'Handelsauftrag: zweite Annahme abgelehnt', 'nicht mehr')
  ok((await adb.doc(`players/${uidB}`).get()).data().p9od?.n === 1, 'Tageszähler des Annehmers zählt')
  // Innerhalb einer Herde gilt höchstens der Kurs 1,5 (hier: ein beliebiger Herdenbezug, auch ohne echtes Herdendokument)
  await adb.doc(`players/${uidA}`).update({ herdId: fakeHerd, 'p9od': FV.delete() })
  await adb.doc(`players/${uidB}`).update({ herdId: fakeHerd, res: { erz: 1000, kristall: 30000, plasma: 1000 } })
  await asA()
  const oUnfair = await call('p9OrderCreate', { give, want: { key: 'kristall', amount: 10000 }, nonce: N('herd1') })   // Kurs 1,6
  await asB()
  await rejects(call('p9OrderTake', { id: oUnfair.data.id }), 'Handelsauftrag: in derselben Herde Kurs über 1,5 abgelehnt', 'Herde')
  await asA()
  const oFair = await call('p9OrderCreate', { give, want: { key: 'kristall', amount: 8750 }, nonce: N('herd2') })   // Kurs 1,4
  await asB()
  const tkf = await call('p9OrderTake', { id: oFair.data.id })
  ok(tkf.data.got === 9500, 'Handelsauftrag: in derselben Herde ist Kurs 1,4 erlaubt')
  // Dieselbe unfaire Annahme klappt, sobald B die Herde verlassen hat (Kurs zählt nur innerhalb der Herde)
  await adb.doc(`players/${uidB}`).update({ herdId: null })
  const tku = await call('p9OrderTake', { id: oUnfair.data.id })
  ok(tku.data.got === 9500, 'Handelsauftrag: derselbe Kurs 1,6 geht für Spieler außerhalb der Herde')
  await adb.doc(`players/${uidA}`).update({ herdId: null })
  // Zurückziehen und Ablauf: Ware kommt vollständig zurück
  await asA()
  const a2 = await erzOf(uidA)
  const oc = await call('p9OrderCreate', { give: { key: 'erz', amount: 2000 }, want: { key: 'kristall', amount: 1250 }, nonce: N('stor') })
  await call('p9OrderCancel', { id: oc.data.id })
  const a3 = await erzOf(uidA)
  ok(!(await adb.doc(`tradeOrders/${oc.data.id}`).get()).exists && Math.abs(a3.erz - a2.erz) < 150, 'Stornieren gibt die Ware vollständig zurück')
  await rejects(call('p9OrderCancel', { id: oc.data.id }), 'Handelsauftrag: zweites Stornieren abgelehnt', 'nicht mehr')
  const oe = await call('p9OrderCreate', { give: { key: 'erz', amount: 3000 }, want: { key: 'kristall', amount: 1875 }, nonce: N('alt') })
  const a4 = await erzOf(uidA)
  await adb.doc(`tradeOrders/${oe.data.id}`).update({ expiresAt: Date.now() - 1000 })
  await asB()
  await rejects(call('p9OrderTake', { id: oe.data.id }), 'Handelsauftrag: abgelaufener Auftrag nicht annehmbar', 'abgelaufen')
  await asA()
  const ex = await call('p9OrderList', { mine: true })
  const a5 = await erzOf(uidA)
  ok(ex.data.returned === 1 && !(await adb.doc(`tradeOrders/${oe.data.id}`).get()).exists && Math.abs(a5.erz - a4.erz - 3000) < 150, 'Abgelaufener Auftrag: Ware kommt beim nächsten Abruf zurück')
  // Höchstens fünf offene Aufträge
  await adb.doc(`players/${uidA}`).update({ p9od: FV.delete() })
  for (let i = 0; i < 5; i++) await call('p9OrderCreate', { give: { key: 'erz', amount: 100 }, want: { key: 'kristall', amount: 62 }, nonce: N('k' + i) })
  await rejects(call('p9OrderCreate', { give: { key: 'erz', amount: 100 }, want: { key: 'kristall', amount: 62 }, nonce: N('k5') }), 'Handelsauftrag: sechster offener Auftrag abgelehnt', 'Höchstens 5')
  await dropOrders()
  // Forschungszweig im Genlabor
  await adb.doc(`players/${uidA}`).update({ 'buildings.genlabor': 2, spec: FV.delete(), chronit: 0, lastUpdate: Date.now() })
  await rejects(call('p9SetSpec', { key: 'haendlerin' }), 'Zweig: ohne Genlabor 3 abgelehnt', 'Genlabor')
  await adb.doc(`players/${uidA}`).update({ 'buildings.genlabor': 3 })
  await rejects(call('p9SetSpec', { key: 'zauberer' }), 'Zweig: unbekannter Zweig abgelehnt', 'gibt es nicht')
  await call('p9SetSpec', { key: 'haendlerin' })
  let sa = (await adb.doc(`players/${uidA}`).get()).data()
  ok(sa.spec?.key === 'haendlerin' && sa.chronit === 0, 'Zweig Händlerin gewählt (erste Wahl gratis)')
  await rejects(call('p9SetSpec', { key: 'haendlerin' }), 'Zweig: gleicher Zweig abgelehnt', 'schon gewählt')
  await rejects(call('p9SetSpec', { key: 'kriegerin' }), 'Zweig: Wechsel direkt danach gesperrt', 'gerade erst')
  // Händlerin: Förderung +5 %, vom Server eingerechnet
  const t9 = Date.now() - 3_600_000
  await adb.doc(`players/${uidA}`).update({ res: { erz: 0, kristall: 0, plasma: 0 }, lastUpdate: t9, queue: null, queue2: null })
  await call('sync')
  const pS = (await adb.doc(`players/${uidA}`).get()).data()
  const cA9 = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
  const belts9 = libWorld.generateSystem(libWorld.WORLD_SEED).belts
  const withS = lib.produce({ ...pS, lastUpdate: t9 }, cA9, belts9, t9, pS.lastUpdate, [], 1)
  const noS = lib.produce({ ...pS, spec: undefined, lastUpdate: t9 }, cA9, belts9, t9, pS.lastUpdate, [], 1)
  ok(Math.abs(pS.res.erz - withS.erz) < 1 && withS.erz > noS.erz * 1.02 && withS.erz < noS.erz * 1.06, `Händlerin: Server rechnet +5 % auf die Förderung (Kolonien zählen nicht mit) (${pS.res.erz.toFixed(1)} Erz statt ${noS.erz.toFixed(1)})`)
  // Händlerin zahlt nur 4 % Gebühr auf Handelsaufträge (Ausstellerin bekommt 6000 statt 5937 Kristall)
  await adb.doc(`players/${uidB}`).update({ res: { erz: 1000, kristall: 30000, plasma: 1000 }, lastUpdate: Date.now() })
  await adb.doc(`players/${uidA}`).update({ res: { erz: 50000, kristall: 50000, plasma: 5000 }, lastUpdate: Date.now(), p9od: FV.delete() })
  const of4 = await call('p9OrderCreate', { give, want, nonce: N('vier') })
  const af0 = await erzOf(uidA)
  await asB()
  await call('p9OrderTake', { id: of4.data.id })
  const af1 = await erzOf(uidA)
  ok(Math.abs(af1.kristall - af0.kristall - 6000) < 150, `Händlerin: 4 % Gebühr (${Math.round(af1.kristall - af0.kristall)} Kristall statt 5937)`)
  await asA()
  // Wechsel: kostet 25 Chronit und braucht drei Tage Wartezeit
  await adb.doc(`players/${uidA}`).update({ 'spec.at': Date.now() - 4 * DAY, chronit: 10 })
  await rejects(call('p9SetSpec', { key: 'kriegerin' }), 'Zweig: Wechsel ohne 25 Chronit abgelehnt', 'Chronit')
  await adb.doc(`players/${uidA}`).update({ chronit: 30 })
  await call('p9SetSpec', { key: 'kriegerin' })
  sa = (await adb.doc(`players/${uidA}`).get()).data()
  ok(sa.spec?.key === 'kriegerin' && sa.chronit === 5, 'Zweig Kriegerin: Wechsel kostet 25 Chronit')
  // Nachtliste: Vormerken ohne Zahlung, Start nach Bauende mit Zahlung
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 8, queue: null, queue2: null, buildQueue: [], nightPlan: [], res: { erz: 50000, kristall: 50000, plasma: 5000 }, lastUpdate: Date.now() })
  await unlockBuild(uidA, 'lager', (keepA.buildings.lager ?? 1) + 2)
  await unlockBuild(uidA, 'kristallsieb', (keepA.buildings.kristallsieb ?? 1) + 1)
  const bl = (await adb.doc(`players/${uidA}`).get()).data().buildings   // Voraussetzungen können Gebäude mit anheben
  const lagerLv = bl.lager ?? 1, ksLv = bl.kristallsieb ?? 1, ebLv = bl.erzbohrer ?? 1
  const fin = Date.now() + 3_600_000
  await adb.doc(`players/${uidA}`).update({ queue: { building: 'erzbohrer', level: ebLv + 1, startAt: Date.now() - 1000, finishAt: fin } })
  await rejects(call('p9NightAdd', { building: 'atombombe' }), 'Nachtliste: unbekanntes Gebäude abgelehnt', 'Unbekanntes')
  const resBefore = (await adb.doc(`players/${uidA}`).get()).data().res
  await call('p9NightAdd', { building: 'kristallsieb' })
  await call('p9NightAdd', { building: 'lager' })
  await call('p9NightAdd', { building: 'lager' })
  sa = (await adb.doc(`players/${uidA}`).get()).data()
  ok(JSON.stringify(sa.nightPlan) === JSON.stringify(['kristallsieb', 'lager', 'lager']) && sa.queue?.building === 'erzbohrer' && sa.res.erz >= resBefore.erz - 5, 'Nachtliste: drei Ausbauten vorgemerkt, nichts bezahlt, Bauplatz unverändert')
  await rejects(call('p9NightAdd', { building: 'lager' }), 'Nachtliste: vierter Eintrag abgelehnt', 'voll')
  await rejects(call('p9NightRemove', { index: 7 }), 'Nachtliste: ungültiger Eintrag abgelehnt', 'nicht mehr')
  await call('p9NightRemove', { index: 1 })
  sa = (await adb.doc(`players/${uidA}`).get()).data()
  ok(JSON.stringify(sa.nightPlan) === JSON.stringify(['kristallsieb']), 'Nachtliste: Streichen entfernt auch spätere Einträge desselben Gebäudes')
  await call('p9NightAdd', { building: 'lager' })
  // Bauende: der erste Eintrag startet automatisch und wird erst jetzt bezahlt
  await adb.doc(`players/${uidA}`).update({ 'queue.finishAt': Date.now() - 1000, lastUpdate: Date.now() - 5000 })
  const before = (await adb.doc(`players/${uidA}`).get()).data()
  await call('sync')
  sa = (await adb.doc(`players/${uidA}`).get()).data()
  const price = lib.cost('kristallsieb', ksLv + 1)
  ok(sa.buildings.erzbohrer === ebLv + 1 && sa.queue?.building === 'kristallsieb' && sa.queue.level === ksLv + 1 && JSON.stringify(sa.nightPlan) === JSON.stringify(['lager']), 'Nachtliste: nach Bauende startet der nächste Eintrag automatisch')
  const paid = ['erz', 'kristall', 'plasma'].reduce((s, k) => s + before.res[k] - sa.res[k], 0)
  const priceSum = price.erz + price.kristall + price.plasma
  ok(paid > priceSum - 100 && paid < priceSum + 100, `Nachtliste: Bezahlt wird erst beim Start (Kosten ca. ${Math.round(paid)}, Preis ${priceSum})`)
  // Zurücksetzen
  await dropOrders()
  await adb.doc(`players/${uidA}`).set(keepA)
  await adb.doc(`players/${uidB}`).set(keepB)
}
// v0.106 k5 Ende: Wirtschaft p9
// Zweiter Forschungsplatz
await adb.doc(`players/${uidA}`).update({ chronit: 40, research: null, research2: null, 'buildings.genlabor': 2, lastUpdate: Date.now() })
await call('research', { gene: 'stoffwechsel' })
await call('buyLabSlot')
await call('research', { gene: 'panzerhaut' })
pa = (await adb.doc(`players/${uidA}`).get()).data()
ok(pa.research?.gene === 'stoffwechsel' && pa.research2?.gene === 'panzerhaut', 'Zweiter Forschungsplatz: zwei Gene gleichzeitig')
const topDoc = (await adb.doc(`minigameTop/${libDaily.dayOf(Date.now())}`).get()).data()
ok(topDoc?.list?.some((e) => e.uid === uidA && e.score === 80) && topDoc.list.filter((e) => e.uid === uidA).length === 1, 'Splitterjagd-Bestenliste: bester Wert bleibt, ein Eintrag je Spieler')
// ───────── v0.15: Flug beschleunigen, Berichte löschen, Mutterschiff, Relikte, Auktion ─────────
await adb.doc(`players/${uidA}`).update({ chronit: 200, 'ships.jaeger': 20, lastUpdate: Date.now() })
for (const d of (await adb.collection('fleets').where('owner', '==', uidA).get()).docs) await d.ref.delete()
const sf2 = await call('launchFleet', { ships: { jaeger: 5 }, mission: 'expedition', hours: 1 })
const spd = await call('speedUpFleet', { fleetId: sf2.data.fleetId })
const sfd = (await adb.doc(`fleets/${sf2.data.fleetId}`).get()).data()
ok(spd.data.paid > 0 && (!sfd || sfd.status === 'returning'), `Expedition mit ${spd.data.paid} Chronit beschleunigt`)
const fakeAtk = adb.collection('fleets').doc()
await fakeAtk.set({ owner: uidA, ownerName: 'A', target: uidB, targetKind: 'player', targetName: 'B', ships: { jaeger: 1 }, speed: 300, launchAt: Date.now(), arriveAt: Date.now() + 3_600_000, point: { x: 0, y: 0 }, status: 'outbound', returnAt: null, loot: null, nextAt: Date.now() + 3_600_000, reportId: null, mission: 'attack' })
await rejects(call('speedUpFleet', { fleetId: fakeAtk.id }), 'Angriff auf Spieler nicht beschleunigbar', 'Vorwarnzeit')
await fakeAtk.delete()
const myReps = await adb.collection('reports').where('participants', 'array-contains', uidA).limit(3).get()
if (myReps.size) {
  await call('deleteReports', { id: myReps.docs[0].id })
  const after = (await adb.doc(`reports/${myReps.docs[0].id}`).get()).data()
  ok(!after || !after.participants.includes(uidA), 'Bericht gelöscht')
}
await call('deleteReports', { all: true })
ok((await adb.collection('reports').where('participants', 'array-contains', uidA).count().get()).data().count === 0, 'Alle eigenen Berichte gelöscht')
// Mutterschiff (A ist Anführer von Neubund)
await adb.doc(`herds/${myHerd2}`).update({ treasury: { erz: 30000, kristall: 20000, plasma: 10000 }, mothership: null })
await call('buildMothership')
let hm = (await adb.doc(`herds/${myHerd2}`).get()).data()
ok(hm.mothership?.level === 1 && hm.treasury.erz === 10000, 'Herden-Mutterschiff gebaut (aus dem Herdenschatz)')
await adb.doc(`herds/${myHerd2}`).update({ 'mothership.lastCollect': Date.now() - 3_600_000 })
await call('donateToHerd', { res: { erz: 1 } })
hm = (await adb.doc(`herds/${myHerd2}`).get()).data()
ok(hm.treasury.erz > 10000 + 400, `Mutterschiff produziert in den Schatz (${hm.treasury.erz} Erz)`)
// Relikt vollenden
const libRel = requireFn('./lib/src/shared/relics.js')
const fr = {}; for (let i = 1; i <= 6; i++) fr[`frag:gesang:${i}`] = i === 3 ? 2 : 1
await adb.doc(`players/${uidA}`).update({ fragments: fr, relics: [] })
await rejects(call('completeRelic', { relic: 'urpanzer' }), 'Relikt ohne Teile abgelehnt', 'fehlen')
await call('completeRelic', { relic: 'gesang' })
pa = (await adb.doc(`players/${uidA}`).get()).data()
ok(pa.relics.includes('gesang') && pa.fragments['frag:gesang:3'] === 1 && pa.fragments['frag:gesang:1'] === 0, 'Relikt „Gesang der Ahnen“ vollendet')
ok(libRel.relicProd(pa.relics) > 1, 'Relikt-Bonus aktiv')
// Fragmenttausch: doppelte gegen ein fehlendes Teil (Reste vollendeter Relikte zählen ganz)
const fragsBefore = pa.fragments
await adb.doc(`players/${uidA}`).update({ fragments: { 'frag:urpanzer:1': 5, 'frag:gesang:3': 1 } })
await rejects(call('swapFragments', { want: 'frag:gesang:2' }), 'Tausch für vollendetes Relikt abgelehnt', 'vollendet')
await rejects(call('swapFragments', { want: 'frag:urpanzer:1' }), 'Tausch eines vorhandenen Teils abgelehnt', 'besitzt')
await rejects(call('swapFragments', { want: 'frag:urpanzer:6' }), 'Seltenes Teil zu teuer abgelehnt', 'genug')
await call('swapFragments', { want: 'frag:urpanzer:2' })
pa = (await adb.doc(`players/${uidA}`).get()).data()
ok(pa.fragments['frag:urpanzer:2'] === 1 && pa.fragments['frag:urpanzer:1'] === 2 && pa.fragments['frag:gesang:3'] === 0, `Fragmenttausch bezahlt mit 4 Doppelten (${JSON.stringify(pa.fragments)})`)
await adb.doc(`players/${uidA}`).update({ fragments: fragsBefore })
// Relikt-Stufen: Verbesserung mit doppelten Fragmenten desselben Relikts
await rejects(call('upgradeRelic', { relic: 'quatsch' }), 'Unbekanntes Relikt bei Stufe abgelehnt', 'Unbekannt')
await rejects(call('upgradeRelic', { relic: 'urpanzer' }), 'Stufe für unvollendetes Relikt abgelehnt', 'noch nicht')
await rejects(call('upgradeRelic', { relic: 'gesang' }), 'Stufe ohne genug Doppelte abgelehnt', 'nicht genug')
await adb.doc(`players/${uidA}`).update({ fragments: { 'frag:gesang:1': 4, 'frag:gesang:2': 3, 'frag:urpanzer:1': 9 } })
await call('upgradeRelic', { relic: 'gesang' })
pa = (await adb.doc(`players/${uidA}`).get()).data()
ok(libRel.relicLevel(pa.relics, 'gesang') === 2 && pa.relics.includes('gesang'), `Relikt-Stufe 2 (${JSON.stringify(pa.relics)})`)
ok(pa.fragments['frag:gesang:1'] + pa.fragments['frag:gesang:2'] === 1 && pa.fragments['frag:urpanzer:1'] === 9, 'Stufe 2 kostet 6 Doppelte desselben Relikts, fremde bleiben')
ok(Math.abs(libRel.relicProd(pa.relics) - 1.072) < 1e-9, 'Stufenbonus wirkt (+7,2 % Produktion)')
await rejects(call('upgradeRelic', { relic: 'gesang' }), 'Stufe 3 braucht 12 Doppelte', 'nicht genug')
await adb.doc(`players/${uidA}`).update({ fragments: fragsBefore, relics: ['gesang'] })
// Auktion: A versteigert ein Fragment, B bietet, A2 … Sofortkauf durch B
const auc = await call('createOffer', { give: { key: 'frag:gesang:3', amount: 1 }, want: { key: 'erz', amount: 3500 }, auction: { minBid: 2000, hours: 6 } })
await asB()
await adb.doc(`players/${uidB}`).update({ session: null, res: { erz: 20000, kristall: 5000, plasma: 1000 }, lastUpdate: Date.now() })
await rejects(call('bidOffer', { id: auc.data.id, amount: 1500 }), 'Gebot unter Mindestgebot abgelehnt', 'mindestens')
await call('bidOffer', { id: auc.data.id, amount: 2500 })
let ao = (await adb.doc(`market/${auc.data.id}`).get()).data()
const erzB1 = (await adb.doc(`players/${uidB}`).get()).data().res.erz
ok(ao.auction.bid.uid === uidB && ao.auction.bid.amount === 2500 && erzB1 < 17600, 'Gebot abgegeben, Betrag in Treuhand')
await call('acceptOffer', { id: auc.data.id })
const pB = (await adb.doc(`players/${uidB}`).get()).data()
ok(pB.fragments?.['frag:gesang:3'] === 1 && !(await adb.doc(`market/${auc.data.id}`).get()).exists && pB.res.erz < erzB1, 'Sofortkauf nach eigenem Gebot (Gebot angerechnet)')
await asA()
// Ausrüstung
await adb.doc(`players/${uidA}`).update({ 'buildings.werft': 3, goods: { splitter: 5, perlen: 2, urkern: 0 }, res: { erz: 50000, kristall: 50000, plasma: 20000 }, equipment: {}, 'genes.sternenstrom': 0, lastUpdate: Date.now() })
await rejects(call('upgradeModule', { module: 'triebwerk' }), 'Ausrüstung muss erst erforscht werden', 'erforschen')
await adb.doc(`players/${uidA}`).update({ 'genes.sternenstrom': 1 })
await call('upgradeModule', { module: 'triebwerk' })
pa = (await adb.doc(`players/${uidA}`).get()).data()
ok(pa.equipment.triebwerk === 1 && pa.goods.splitter === 4, 'Ausrüstungsmodul verbessert (Splitter verbraucht)')
await rejects(call('upgradeModule', { module: 'quatsch' }), 'unbekanntes Modul abgelehnt', 'Unbekannt')

// Bauwarteschlange und Forschungsbaum
await adb.doc(`players/${uidA}`).update({ queue: null, queue2: null, buildQueue: [], slot2Until: 0, res: { erz: 400000, kristall: 400000, plasma: 90000 }, 'buildings.nervenzentrum': 6, 'buildings.erzbohrer': 4, 'buildings.kristallsieb': 4, 'buildings.lager': 5, 'genes.tiefbohrung': 1, lastUpdate: Date.now() })
await call('build', { building: 'erzbohrer' })
await call('queueBuild', { building: 'kristallsieb' })
await call('queueBuild', { building: 'erzbohrer' })
pa = (await adb.doc(`players/${uidA}`).get()).data()
ok(pa.buildQueue.length === 2 && pa.buildQueue[1].surcharge === 0.3 && pa.buildQueue[1].level === pa.queue.level + 1, 'Warteschlange: 2 Aufträge, Aufschlag steigt')
await call('unqueueBuild', { index: 0 })
ok((await adb.doc(`players/${uidA}`).get()).data().buildQueue.length === 1, 'Wartenden Auftrag gestrichen')
await adb.doc(`players/${uidA}`).update({ 'queue.finishAt': Date.now() - 1000 })
await call('sync')
pa = (await adb.doc(`players/${uidA}`).get()).data()
ok(pa.queue?.building === 'erzbohrer' && pa.buildQueue.length === 0, 'Nächster Auftrag startet automatisch')
await adb.doc(`players/${uidA}`).update({ research: null, research2: null, 'genes.stoffwechsel': 0, 'genes.tiefbohrung': 0, 'buildings.genlabor': 3 })
await rejects(call('research', { gene: 'tiefbohrung' }), 'Forschungsbaum: Vorstufe nötig', 'Voraussetzung')
// Tiefe Abhängigkeiten: Gebäude und Gene verlangen einander (Server lehnt mit Liste des Fehlenden ab)
await adb.doc(`players/${uidA}`).update({ queue: null, queue2: null, buildQueue: [], research: null, research2: null, unitQueue: [], 'buildings.nervenzentrum': 6, 'buildings.erzbohrer': 4, 'buildings.lager': 1, 'buildings.genlabor': 3, 'genes.stoffwechsel': 2, 'genes.tiefbohrung': 0, 'genes.klingenkiefer': 0, 'buildings.hangar': 1, 'buildings.plasmazapfer': 5, res: { erz: 900000, kristall: 900000, plasma: 900000 }, lastUpdate: Date.now() })
await rejects(call('build', { building: 'erzbohrer' }), 'Erzbohrer 5 braucht Lager 2 und Tiefbohrung 1', 'Tiefbohrung Stufe 1')
await rejects(call('build', { building: 'erzbohrer' }), 'Fehlermeldung nennt das Frachtgewölbe', 'Frachtgewölbe Stufe 2')
await adb.doc(`players/${uidA}`).update({ 'buildings.erzbohrer': 3 })
await rejects(call('research', { gene: 'tiefbohrung' }), 'Gen Tiefbohrung braucht Erzbohrer 4', 'Erzbohrer Stufe 4')
await adb.doc(`players/${uidA}`).update({ 'buildings.erzbohrer': 4 })
await call('research', { gene: 'tiefbohrung' })
ok((await adb.doc(`players/${uidA}`).get()).data().research?.gene === 'tiefbohrung', 'Forschung startet, sobald das Gebäude steht')
await adb.doc(`players/${uidA}`).update({ research: null, 'genes.klingenkiefer': 2, 'buildings.werft': 3 })
await rejects(call('buildUnits', { unit: 'rochen', count: 1 }), 'Stachelrochen braucht Schwarmhangar 2', 'Schwarmhangar Stufe 2')
await adb.doc(`players/${uidA}`).update({ 'buildings.hangar': 2 })
await call('buildUnits', { unit: 'rochen', count: 1 })
ok((await adb.doc(`players/${uidA}`).get()).data().unitQueue.some((u) => u.key === 'rochen'), 'Zucht startet, sobald die Voraussetzungen stehen')
await adb.doc(`players/${uidA}`).update({ unitQueue: [], 'genes.klingenkiefer': 0, 'genes.tiefbohrung': 0 })

// Piraten herausfordern
await adb.doc(`players/${uidA}`).update({ quests: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'e10'], lastPirateAt: 0 })
await adb.doc(`world/seraph7/colossi/${uidA}`).update({ shieldUntil: 0, cloakedSince: null })
for (const d of (await adb.collection('fleets').where('target', '==', uidA).get()).docs) await d.ref.delete()
await call('challengePirates')
const pf = (await adb.collection('fleets').where('target', '==', uidA).where('owner', '==', 'npc:piraten').get()).docs[0]?.data()
ok(!!pf && pf.arriveAt - Date.now() < 16 * 60_000, 'Piraten herausgefordert: Einschlag in höchstens 15 Minuten')
await rejects(call('challengePirates'), 'zweite Herausforderung abgelehnt', 'sammeln')
// Gebäude-Voraussetzungen
await adb.doc(`players/${uidA}`).update({ queue: null, buildQueue: [], 'buildings.werft': 3, 'buildings.genlabor': 0, 'buildings.heilnest': 0, 'buildings.nervenzentrum': 5, res: { erz: 90000, kristall: 90000, plasma: 30000 }, lastUpdate: Date.now() })
await rejects(call('build', { building: 'heilnest' }), 'Heilnest braucht ein Genlabor', 'Genlabor')

// Leerenturm: Etagen ohne Verluste, Niederlagen verbrauchen Versuche, Turmsold
// Flotten unterwegs zählen im Turm mit: für diese Prüfungen kurz beiseitelegen
const parkedFleets = (await adb.collection('fleets').where('owner', '==', uidA).get()).docs.map((d) => ({ id: d.id, data: d.data() }))
for (const p of parkedFleets) await adb.doc(`fleets/${p.id}`).delete()
await adb.doc(`players/${uidA}`).update({ ships: { jaeger: 0, frachter: 3, lanze: 0, spaeher: 0, wespe: 0, rochen: 0, tragwal: 0, leviathan: 0 }, tower: null, unitQueue: [], lastUpdate: Date.now() })
await rejects(call('towerFight', { count: 1 }), 'Turm ohne Kampfschiffe', 'keine Kampfschiffe')
await rejects(call('claimTowerSold'), 'Turmsold erst nach einer Etage', 'Turmsold')
await adb.doc(`players/${uidA}`).update({ 'ships.jaeger': 60, lastUpdate: Date.now() })
const twr = await call('towerFight', { count: 10 })
const pTw = (await adb.doc(`players/${uidA}`).get()).data()
ok(twr.data.cleared.length >= 2 && pTw.ships.jaeger === 60 && pTw.tower.best === twr.data.best && pTw.stats.towerFloor === twr.data.best, `Turm: ${twr.data.cleared.length} Etagen bezwungen, Schiffe unversehrt`)
ok(twr.data.won ? twr.data.cleared.length === 10 && pTw.tower.losses === 0 : pTw.tower.losses === 1, 'Turm: Sturmlauf stoppt bei der ersten Niederlage und kostet einen Versuch')
for (const p of parkedFleets) await adb.doc(`fleets/${p.id}`).set(p.data)
const twS = await call('claimTowerSold')
ok(twS.data.erz > 0, 'Turmsold abgeholt')
await rejects(call('claimTowerSold'), 'Turmsold nur einmal am Tag', 'einmal am Tag')
await adb.doc(`players/${uidA}`).update({ 'tower.losses': 5 })
await rejects(call('towerFight', { count: 1 }), 'Turm: keine Versuche mehr', 'alle Versuche')
await adb.doc(`players/${uidA}`).update({ 'tower.losses': 0, 'tower.best': 9, 'ships.lanze': 5000 })
await call('towerFight', { count: 1 })
const fameTw = (await adb.doc('world/seraph7/meta/fame').get()).data()
ok(!!fameTw?.firsts?.['tower-10'], 'Ruhmeshalle: erste(r) auf Etage 10')

// Kommandanten: Wechseln, Fähigkeiten neu verteilen, Ausrüstung anlegen, verstärken, schmieden, zerlegen
{
  const preG = (await adb.doc(`players/${uidA}`).get()).data()
  ok((preG.gear?.mats?.schrott ?? 0) > 0, 'Ausrüstung: der Leerenturm hat Material gebracht (Server würfelt die Beute)')
  const herzG = preG.buildings.nervenzentrum
  const pA = () => adb.doc(`players/${uidA}`)
  const rich = { erz: 900000, kristall: 900000, plasma: 400000 }
  await pA().update({ 'buildings.nervenzentrum': 8, heroes: {}, heroSwapAt: 0, res: rich, 'goods.splitter': 80, lastUpdate: Date.now(),
    gear: { mats: { schrott: 5000, kern: 200, essenz: 60, prisma: 20 }, seq: 10, inv: [
      { id: 't1', slot: 'kompass', tier: 0, lv: 0 }, { id: 't2', slot: 'harpune', tier: 0, lv: 9 }, { id: 't3', slot: 'kompass', tier: 1, lv: 0 }, { id: 't4', slot: 'siegel', tier: 2, lv: 0 },
    ] } })
  await call('recruitHero', { hero: 'ass' })
  await call('recruitHero', { hero: 'navi' })
  await rejects(call('recruitHero', { hero: 'quarti' }), 'Kommandanten: ohne freien Platz kein dritter', 'keine weiteren Kommandanten')
  // Wechseln: ins Quartier, Pause, Platz wird frei, Rückkehr nur mit freiem Platz
  await call('setHeroActive', { hero: 'ass', active: false })
  ok((await pA().get()).data().heroes.ass.bench === true, 'Kommandant ins Quartier geschickt, Erfahrung bleibt erhalten')
  await rejects(call('setHeroActive', { hero: 'ass', active: true }), 'Wechsel hat eine Pause', 'Wechsel')
  await pA().update({ heroSwapAt: 0, res: rich, 'goods.splitter': 80, lastUpdate: Date.now() })
  await call('recruitHero', { hero: 'quarti' })
  await rejects(call('setHeroActive', { hero: 'ass', active: true }), 'Zurückholen ohne freien Platz abgelehnt', 'Plätze')
  await pA().update({ heroSwapAt: 0 })
  await call('setHeroActive', { hero: 'quarti', active: false })
  await pA().update({ heroSwapAt: 0 })
  await call('setHeroActive', { hero: 'ass', active: true })
  ok(!(await pA().get()).data().heroes.ass.bench, 'Kommandant wieder eingesetzt, anderer im Quartier getauscht')
  // Fähigkeiten neu verteilen
  await pA().update({ 'heroes.ass.xp': 20, res: rich, 'goods.splitter': 80, lastUpdate: Date.now() })
  await call('choosePerk', { hero: 'ass', tier: 0, pick: 0 })
  await rejects(call('choosePerk', { hero: 'ass', tier: 0, pick: 1 }), 'Fähigkeit ohne Zurücksetzen nicht änderbar', 'Neu verteilen')
  const beforeRespec = (await pA().get()).data()
  await call('respecPerks', { hero: 'ass' })
  const afterRespec = (await pA().get()).data()
  ok(!afterRespec.heroes.ass.perks && afterRespec.heroes.ass.respecAt > 0 && afterRespec.res.erz < beforeRespec.res.erz && afterRespec.heroes.ass.xp === 20, 'Neu verteilen: Fähigkeiten weg, Rohstoffe bezahlt, Erfahrung bleibt')
  await call('choosePerk', { hero: 'ass', tier: 0, pick: 1 })
  await rejects(call('respecPerks', { hero: 'ass' }), 'Neu verteilen hat eine Pause', 'erst in')
  // Ausrüstung anlegen und tauschen
  await call('equipGear', { hero: 'ass', itemId: 't1' })
  let g = (await pA().get()).data()
  ok(g.heroes.ass.gear.kompass.id === 't1' && !g.gear.inv.some((i) => i.id === 't1'), 'Ausrüstung angelegt, Stück aus dem Lager genommen')
  await call('equipGear', { hero: 'ass', itemId: 't3' })
  g = (await pA().get()).data()
  ok(g.heroes.ass.gear.kompass.id === 't3' && g.gear.inv.some((i) => i.id === 't1'), 'Anlegen tauscht: altes Stück zurück ins Lager')
  await rejects(call('equipGear', { hero: 'ass', itemId: 'gibtsnicht' }), 'Unbekanntes Stück abgelehnt', 'Lager')
  // Verstärken
  const matsA = g.gear.mats
  const en = await call('enhanceGear', { hero: 'ass', slot: 'kompass', steps: 3 })
  g = (await pA().get()).data()
  ok(en.data.done === 3 && g.heroes.ass.gear.kompass.lv === 3 && g.gear.mats.schrott < matsA.schrott, 'Verstärken: drei Stufen, Material abgezogen')
  await call('enhanceGear', { itemId: 't2' })
  ok((await pA().get()).data().gear.inv.find((i) => i.id === 't2').lv === 10, 'Verstärken auch für Stücke im Lager')
  await rejects(call('enhanceGear', { itemId: 't2' }), 'Auf Höchststufe nicht weiter verstärkbar', 'Höchststufe')
  await rejects(call('forgeGear', { hero: 'ass', slot: 'kompass' }), 'Schmieden erst auf Höchststufe', 'Höchststufe')
  // Schmieden
  const mBefore = (await pA().get()).data().gear.mats
  const fg = await call('forgeGear', { itemId: 't2' })
  g = (await pA().get()).data()
  ok(fg.data.tier === 1 && g.gear.inv.find((i) => i.id === 't2').tier === 1 && g.gear.mats.essenz < mBefore.essenz && g.gear.inv.find((i) => i.id === 't2').lv === 10, 'Schmieden: Seltenheit steigt, Stufe bleibt, Essenz bezahlt')
  // Kein Material
  await pA().update({ 'gear.mats': { schrott: 0, kern: 0, essenz: 0, prisma: 0 } })
  await rejects(call('enhanceGear', { hero: 'ass', slot: 'kompass' }), 'Ohne Material kein Verstärken', 'Material')
  // Zerlegen
  const sv = await call('salvageGear', { itemIds: ['t4'] })
  g = (await pA().get()).data()
  ok(sv.data.got.schrott > 0 && !g.gear.inv.some((i) => i.id === 't4') && g.gear.mats.schrott === sv.data.got.schrott, 'Zerlegen: Stück weg, Material gutgeschrieben')
  // Ablegen
  await call('equipGear', { hero: 'ass', slot: 'kompass' })
  g = (await pA().get()).data()
  ok(!g.heroes.ass.gear?.kompass && g.gear.inv.some((i) => i.id === 't3'), 'Ablegen: Stück zurück ins Lager')
  await pA().update({ 'buildings.nervenzentrum': herzG, heroes: {}, lastUpdate: Date.now() })
}

// Winterschlaf und Archiv
{
  const DAYMS = 86_400_000
  await signOut(auth)
  const cu = await createUserWithEmailAndPassword(auth, `c${rnd}@test.de`, 'geheim123')
  const uidC = cu.user.uid
  const nameC = `Schlaf${rnd}`
  await call('joinWorld', { name: nameC, colossusName: 'Murmeltier' })
  await withSession('claimSession', 'geraet-schlaf001', { device: 'PC' })
  await adb.doc(`players/${uidC}`).update({ 'session.at': Date.now() - 15 * DAYMS })
  const r1 = await libDorm.sweepDormant(Date.now())
  const pS = (await adb.doc(`players/${uidC}`).get()).data()
  const cS = (await adb.doc(`world/seraph7/colossi/${uidC}`).get()).data()
  ok(r1.slept >= 1 && pS.dormant === 'sleep' && !!cS.cloakedSince && cS.hibernating === true, 'Winterschlaf nach 15 Tagen: Tarnnebel und Markierung gesetzt')
  const w1 = await withSession('claimSession', 'geraet-schlaf002', { device: 'PC' })
  const pW = (await adb.doc(`players/${uidC}`).get()).data()
  const cW = (await adb.doc(`world/seraph7/colossi/${uidC}`).get()).data()
  ok(w1.data.woke === 'sleep' && !pW.dormant && !cW.cloakedSince && !cW.hibernating && pW.protectedUntil > Date.now(), 'Login weckt den Koloss auf und gibt Schutz')
  await adb.doc(`players/${uidC}`).update({ 'session.at': Date.now() - 100 * DAYMS })
  const r2 = await libDorm.sweepDormant(Date.now())
  const pA = (await adb.doc(`players/${uidC}`).get()).data()
  const cA = await adb.doc(`world/seraph7/colossi/${uidC}`).get()
  const nA = await adb.doc(`names/${nameC.toLowerCase()}`).get()
  ok(r2.archived >= 1 && pA.dormant === 'archived' && !cA.exists && !nA.exists && !!pA.archivedColossus && !pA.session, 'Archiv nach 100 Tagen: Koloss und Name frei, Spielstand gesichert')
  const w2 = await withSession('claimSession', 'geraet-schlaf003', { device: 'PC' })
  const pR = (await adb.doc(`players/${uidC}`).get()).data()
  const cR = await adb.doc(`world/seraph7/colossi/${uidC}`).get()
  const nR = await adb.doc(`names/${nameC.toLowerCase()}`).get()
  ok(w2.data.woke === 'archived' && !pR.dormant && cR.exists && nR.exists && pR.name === nameC && pR.protectedUntil > Date.now(), 'Login stellt den Spielstand aus dem Archiv wieder her')
  await asA()
}
// Konto: Daten herunterladen, Konto löschen, Archiv nach zwölf Monaten endgültig löschen
{
  const { getAuth: adminAuth } = requireFn('firebase-admin/auth')
  const DAYMS = 86_400_000
  await signOut(auth)
  const eu = await createUserWithEmailAndPassword(auth, `e${rnd}@test.de`, 'geheim123')
  const uidE = eu.user.uid
  const nameE = `Weg${rnd}`
  await call('joinWorld', { name: nameE, colossusName: 'Abschied' })
  const ex = await call('exportMyData')
  ok(ex.data.ok && ex.data.spielstand?.name === nameE && !ex.data.spielstand.pushTokens && ex.data.koloss, 'Datenauskunft enthält Spielstand und Koloss')
  await rejects(call('deleteMyAccount', { confirm: 'nein' }), 'Löschen ohne Bestätigung abgelehnt', 'LÖSCHEN')
  await call('deleteMyAccount', { confirm: 'löschen' })
  const gone = !(await adb.doc(`players/${uidE}`).get()).exists && !(await adb.doc(`world/seraph7/colossi/${uidE}`).get()).exists && !(await adb.doc(`names/${nameE.toLowerCase()}`).get()).exists
  const authGone = await adminAuth().getUser(uidE).then(() => false, () => true)
  ok(gone && authGone, 'Konto gelöscht: Spielstand, Koloss, Name und Anmeldung sind weg')
  // Archiv wird nach einem Jahr endgültig gelöscht
  await signOut(auth)
  const fu = await createUserWithEmailAndPassword(auth, `f${rnd}@test.de`, 'geheim123')
  const uidF = fu.user.uid
  await call('joinWorld', { name: `Alt${rnd}`, colossusName: 'Staub' })
  await withSession('claimSession', 'geraet-alt00001', { device: 'PC' })
  await adb.doc(`players/${uidF}`).update({ 'session.at': Date.now() - 100 * DAYMS })
  await libDorm.sweepDormant(Date.now())
  const archF = (await adb.doc(`players/${uidF}`).get()).data()
  ok(archF?.dormant === 'archived', 'Zweites Archivkonto angelegt')
  await adb.doc(`players/${uidF}`).update({ archivedAt: Date.now() - 400 * DAYMS })
  const r3 = await libDorm.sweepDormant(Date.now())
  ok(r3.purged >= 1 && !(await adb.doc(`players/${uidF}`).get()).exists, 'Archiv wird nach einem Jahr endgültig gelöscht')
  await asA()
}
// v0.106 k5: Herdenduell p7 – Herausfordern, Antworten, Schutzregeln, Punkte, Ergebnis abholen
// (Zwei eigene Konten C und D mit je einer Herde; alles wird am Ende wieder gelöscht. Angemeldet ist am Ende A.)
{
  const { FieldValue: FV } = requireFn('firebase-admin/firestore')
  const DAY = 86_400_000
  const mkPlayer = async (key, name) => {
    await signOut(auth)
    const u = await createUserWithEmailAndPassword(auth, `${key}${rnd}@test.de`, 'geheim123')
    await call('joinWorld', { name: `${name}${rnd}`, colossusName: 'Streiter' })
    await adb.doc(`players/${u.user.uid}`).update({ res: { erz: 20000, kristall: 20000, plasma: 5000 }, lastUpdate: Date.now() })
    return u.user.uid
  }
  const uidC = await mkPlayer('duelc', 'DuelC')
  const tagC = `C${rnd.slice(0, 3).toUpperCase()}`
  const hidC = (await call('createHerd', { name: `Duellbund C ${rnd}`, tag: tagC, open: false })).data.herdId
  const uidD = await mkPlayer('dueld', 'DuelD')
  const tagD = `E${rnd.slice(0, 3).toUpperCase()}`
  const hidD = (await call('createHerd', { name: `Duellbund D ${rnd}`, tag: tagD, open: false })).data.herdId
  const asC = async () => { await signOut(auth); await signInWithEmailAndPassword(auth, `duelc${rnd}@test.de`, 'geheim123') }
  const asD = async () => { await signOut(auth); await signInWithEmailAndPassword(auth, `dueld${rnd}@test.de`, 'geheim123') }
  const fakeC = [`k5fc1${rnd}`, `k5fc2${rnd}`], fakeD = [`k5fd1${rnd}`, `k5fd2${rnd}`]
  const hC = adb.doc(`herds/${hidC}`), hD = adb.doc(`herds/${hidD}`)
  const duelOf = async (h) => (await adb.doc(`herds/${h}`).get()).data().p7duel
  await asC()
  // Schutzregeln: zu neu, zu klein, Einsteiger-Herde, zu unterschiedlich groß
  await rejects(call('p7DuelChallenge', { target: tagD }), 'Duell: zu neue Herde abgelehnt', 'zu neu')
  await hC.update({ createdAt: Date.now() - 10 * DAY })
  await hD.update({ createdAt: Date.now() - 10 * DAY })
  await rejects(call('p7DuelChallenge', { target: tagD }), 'Duell: weniger als 3 Mitglieder abgelehnt', 'mindestens 3 Mitglieder')
  await hC.update({ members: FV.arrayUnion(...fakeC), memberCount: 3 })
  await hD.update({ members: FV.arrayUnion(...fakeD), memberCount: 3 })
  await rejects(call('p7DuelChallenge', { target: 'gibtsnicht' }), 'Duell: unbekannte Herde abgelehnt', 'gibt es nicht')
  await rejects(call('p7DuelChallenge', { target: tagC }), 'Duell: die eigene Herde nicht herausfordern', 'eigene Herde')
  await hD.update({ newbie: true })
  await rejects(call('p7DuelChallenge', { target: tagD }), 'Duell: Einsteiger-Herde ist ausgenommen', 'zu neu')
  await hD.update({ newbie: FV.delete() })
  const bigD = Array.from({ length: 8 }, (_, i) => `k5fx${i}${rnd}`)
  await hD.update({ members: FV.arrayUnion(...bigD) })
  await rejects(call('p7DuelChallenge', { target: tagD }), 'Duell: Herden mit mehr als doppelter Größe abgelehnt', 'zu unterschiedlich')
  await hD.update({ members: FV.arrayRemove(...bigD) })
  // Herausfordern, Antwortfrist, Ablehnen
  const ch1 = await call('p7DuelChallenge', { target: tagD })
  const d1 = (await adb.doc(`p7duels/${ch1.data.id}`).get()).data()
  ok(d1.status === 'proposed' && d1.a === hidC && d1.b === hidD && d1.options.length === 3 && d1.respondBy - d1.createdAt === 24 * 3_600_000, 'Duell: Herausforderung mit drei Zeitfenstern und 24 h Frist')
  ok(d1.options.every((t) => t - d1.createdAt >= 72 * 3_600_000 - 1000) && new Set(d1.options).size === 3, 'Duell: alle Fenster liegen mindestens 48 h nach der Antwortfrist')
  ok(await duelOf(hidC) === ch1.data.id && await duelOf(hidD) === ch1.data.id, 'Duell: beide Herden verweisen auf das Duell')
  await rejects(call('p7DuelChallenge', { target: tagD }), 'Duell: zweite Herausforderung abgelehnt', 'schon ein Duell')
  await rejects(call('p7DuelRespond', { id: ch1.data.id, pick: 0 }), 'Duell: der Herausforderer kann nicht selbst antworten', 'herausgeforderten')
  await asD()
  await rejects(call('p7DuelRespond', { id: ch1.data.id, pick: 7 }), 'Duell: ungültiges Zeitfenster abgelehnt', 'Zeitfenster')
  await rejects(call('p7DuelRespond', { id: 'gibtsnicht', pick: 0 }), 'Duell: unbekanntes Duell abgelehnt', 'gibt es nicht')
  await rejects(call('p7DuelCancel', { id: ch1.data.id }), 'Duell: nur der Herausforderer zieht zurück', 'Herausforderers')
  await call('p7DuelRespond', { id: ch1.data.id, pick: 'decline' })
  ok((await adb.doc(`p7duels/${ch1.data.id}`).get()).data().status === 'declined' && !(await duelOf(hidC)) && !(await duelOf(hidD)), 'Duell: Ablehnen gibt beide Herden frei')
  const cool = (await hC.get()).data().p7cool
  ok(cool > Date.now() + 23 * 3_600_000, 'Duell: Herausforderer pausiert 24 Stunden nach der Ablehnung')
  await asC()
  await rejects(call('p7DuelChallenge', { target: tagD }), 'Duell: Herausforderer in der Pause abgelehnt', 'Duellpause')
  const st0 = await call('p7DuelStatus')
  ok(st0.data.inHerd && st0.data.isLeader && st0.data.duel === null && st0.data.cool > Date.now(), 'Duell: Status zeigt die Pause')
  // Zurückziehen
  await hC.update({ p7cool: FV.delete() })
  const ch2 = await call('p7DuelChallenge', { target: tagD })
  await call('p7DuelCancel', { id: ch2.data.id })
  ok((await adb.doc(`p7duels/${ch2.data.id}`).get()).data().status === 'cancelled' && !(await duelOf(hidC)) && !(await duelOf(hidD)), 'Duell: Zurückziehen gibt beide Herden frei')
  // Zweiter Versuch: Gegenseite wählt ein Fenster
  const ch3 = await call('p7DuelChallenge', { target: tagD })
  await asD()
  const rs = await call('p7DuelRespond', { id: ch3.data.id, pick: 0 })
  const d3 = (await adb.doc(`p7duels/${ch3.data.id}`).get()).data()
  ok(d3.status === 'scheduled' && d3.start === rs.data.start && d3.end - d3.start === 2 * 3_600_000 && d3.start - Date.now() >= 48 * 3_600_000, 'Duell: Fenster gewählt (2 Stunden, mindestens 48 h Vorlauf)')
  await rejects(call('p7DuelRespond', { id: ch3.data.id, pick: 1 }), 'Duell: zweite Antwort abgelehnt', 'nicht mehr offen')
  const st1 = await call('p7DuelStatus')
  ok(st1.data.duel?.phase === 'scheduled' && st1.data.duel.side === 'b' && st1.data.duel.score === null, 'Duell: Status „geplant“ ohne Punkte')
  await rejects(call('p7DuelClaim', { id: ch3.data.id }), 'Duell: Ergebnis vor dem Fenster nicht abholbar', 'noch nicht vorbei')
  // Fenster läuft: ein echter Angriff von C auf D zählt als Ereignis, dazu eingestreute Ereignisse
  const t0 = Date.now()
  await adb.doc(`p7duels/${ch3.data.id}`).update({ start: t0 - 10 * 60_000, end: t0 + 100 * 60_000 })
  await adb.doc(`players/${uidC}`).update({ ships: { jaeger: 200, frachter: 0, lanze: 0 }, lastUpdate: Date.now() })
  await adb.doc(`players/${uidD}`).update({ defense: { stachel: 0, plasmawerfer: 0, membran: 0 }, lastUpdate: Date.now() })
  await adb.doc(`world/seraph7/colossi/${uidD}`).update({ protectedUntil: 0 })
  await adb.doc(`players/${uidC}`).update({ [`foes.${uidD}`]: Date.now() - 60_000 })   // Vergeltung hebt den Stärkeschutz auf
  await asC()
  const stRun = await call('p7DuelStatus')
  ok(stRun.data.duel?.phase === 'running' && stRun.data.duel.side === 'a' && stRun.data.duel.score?.a === 0, 'Duell: Status „läuft“ mit 0 : 0')
  const af = await call('launchFleet', { target: uidD, ships: { jaeger: 120 } })
  await adb.doc(`fleets/${af.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await asD()
  await call('sync')
  const evReal = await adb.doc(`p7ev/${af.data.fleetId}`).get()
  ok(evReal.exists && evReal.data().ah === hidC && evReal.data().a === uidC && evReal.data().d === uidD && evReal.data().won === true, 'Duell: der echte Angriff schreibt ein Ereignis (Sieg von C über D)')
  const evs = [
    { a: uidC, ah: hidC, d: fakeD[0], won: true }, { a: uidC, ah: hidC, d: fakeD[1], won: true },
    { a: uidC, ah: hidC, d: fakeD[0], won: true },     // zweites Mal gegen dasselbe Ziel (zählt noch)
    { a: uidC, ah: hidC, d: fakeD[0], won: true },     // drittes Mal gegen dasselbe Ziel (zählt nicht mehr)
    { a: uidC, ah: hidC, d: uidD, won: false },        // abgewehrt: 2 Punkte für D
    { a: 'k5fremd', ah: 'andereherde', d: uidD, won: true }, // gehört nicht zu diesem Duell
  ]
  for (let i = 0; i < evs.length; i++) await adb.doc(`p7ev/k5-${rnd}-${i}`).set({ at: Date.now() - 5 * 60_000 + i, k: 'atk', ...evs[i] })
  await adb.doc(`p7ev/k5-${rnd}-boss`).set({ at: Date.now() - 4 * 60_000, k: 'boss', a: uidD, ah: hidD, dmg: 70_000 })   // 3 Punkte für D
  await adb.doc(`p7ev/k5-${rnd}-alt`).set({ at: t0 - 3 * 3_600_000, k: 'atk', a: uidC, ah: hidC, d: uidD, won: true })   // vor dem Fenster
  await asC()
  const stRun2 = await call('p7DuelStatus')
  // C: echter Sieg 3 + 3 + 3 + 3 (viertes gegen fakeD[0] zählt nicht) = 9 … plus fakeD[1] = 3 → 12; D: Abwehr 2 + Urkoloss 3 = 5
  ok(stRun2.data.duel.score.a === 12 && stRun2.data.duel.score.b === 5 && stRun2.data.duel.score.mine === 12, `Duell: Punkte ${stRun2.data.duel.score.a} : ${stRun2.data.duel.score.b} (3 je Sieg, 2 je Abwehr, Urkoloss 1 je 20.000, derselbe Gegner höchstens 2-mal)`)
  await asD()
  await rejects(call('p7DuelClaim', { id: ch3.data.id }), 'Duell: Ergebnis während des Fensters nicht abholbar', 'noch nicht vorbei')
  await asA()
  await rejects(call('p7DuelClaim', { id: ch3.data.id }), 'Duell: fremde Herde kann nicht abholen', 'nicht das Duell deiner Herde')
  // Fenster vorbei: Ergebnis abholen, Chronit nur einmal
  await adb.doc(`p7duels/${ch3.data.id}`).update({ end: Date.now() - 500 })
  const chC0 = (await adb.doc(`players/${uidC}`).get()).data().chronit ?? 0, chD0 = (await adb.doc(`players/${uidD}`).get()).data().chronit ?? 0
  await asD()
  const cl1 = await call('p7DuelClaim', { id: ch3.data.id })
  const chC1 = (await adb.doc(`players/${uidC}`).get()).data().chronit ?? 0, chD1 = (await adb.doc(`players/${uidD}`).get()).data().chronit ?? 0
  ok(cl1.data.winner === 'a' && cl1.data.a === 12 && cl1.data.b === 5 && cl1.data.mine === 5 && cl1.data.chronit === 5 && cl1.data.side === 'b', `Duell: Ergebnis ${cl1.data.a} : ${cl1.data.b}, Sieger Herausforderer`)
  ok(chC1 - chC0 === 10 && chD1 - chD0 === 5, 'Duell: Chronit für alle Beteiligten (Sieger 10, übrige 5)')
  const hCd = (await hC.get()).data(), hDd = (await hD.get()).data()
  ok(hCd.p7wins === 1 && hCd.p7badge === 'duell-1' && hCd.p7cool > Date.now() + 4.9 * DAY && !hCd.p7duel && hCd.p7last?.r === 'Sieg', 'Duell: Sieger bekommt Ehrentitel, 5 Tage Pause, Herde ist frei')
  ok((hDd.p7wins ?? 0) === 0 && hDd.p7last?.r === 'Niederlage' && hDd.p7cool > Date.now() + 4.9 * DAY && !hDd.p7duel, 'Duell: Verlierer pausiert ebenfalls, ohne Titel')
  ok(hCd.log.some((e) => e.text.includes('Herdenduell gegen')), 'Duell: Chronik der Herde nennt das Ergebnis')
  await asC()
  const cl2 = await call('p7DuelClaim', { id: ch3.data.id })
  const chC2 = (await adb.doc(`players/${uidC}`).get()).data().chronit ?? 0
  ok(cl2.data.winner === 'a' && cl2.data.mine === 12 && cl2.data.chronit === 0 && chC2 === chC1 && ((await hC.get()).data().p7wins === 1), 'Duell: zweites Abholen liefert dasselbe Ergebnis ohne Doppel-Chronit')
  await rejects(call('p7DuelChallenge', { target: tagD }), 'Duell: nach dem Duell 5 Tage Pause', 'Duellpause')
  const st2 = await call('p7DuelStatus')
  ok(st2.data.duel === null && st2.data.wins === 1 && st2.data.title === 'Herausforderer' && st2.data.last?.r === 'Sieg', 'Duell: Status zeigt Titel und letztes Ergebnis')
  // Aufräumen: Ereignisse, Duelle, Flotten, dann Konten (die Herden lösen sich mit dem letzten Mitglied auf)
  for (const q of [adb.collection('p7ev').where('ah', 'in', [hidC, hidD, 'andereherde'])]) for (const x of (await q.get()).docs) await x.ref.delete()
  for (const x of (await adb.collection('p7ev').get()).docs) if (x.id.startsWith(`k5-${rnd}`)) await x.ref.delete()
  for (const id of [ch1.data.id, ch2.data.id, ch3.data.id]) await adb.doc(`p7duels/${id}`).delete()
  for (const u of [uidC, uidD]) for (const f of (await adb.collection('fleets').where('owner', '==', u).get()).docs) await f.ref.delete()
  await hC.update({ members: [uidC], memberCount: 1 })
  await hD.update({ members: [uidD], memberCount: 1 })
  await asC()
  await call('deleteMyAccount', { confirm: 'löschen' })
  await asD()
  await call('deleteMyAccount', { confirm: 'löschen' })
  ok(!(await hC.get()).exists && !(await hD.get()).exists && !(await adb.doc(`players/${uidC}`).get()).exists && !(await adb.doc(`players/${uidD}`).get()).exists, 'Duell: Testkonten und Herden wieder entfernt')
  await asA()
}
// v0.106 k5 Ende: Herdenduell p7
// Berufung wählen
{
  const herz0 = (await adb.doc(`players/${uidA}`).get()).data().buildings.nervenzentrum
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 3, berufung: null, berufungAt: null })
  await rejects(call('chooseBerufung', { berufung: 'seher' }), 'Berufung erst ab Kolossherz 4', 'Kolossherz 4')
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 5 })
  await rejects(call('chooseBerufung', { berufung: 'dieb' }), 'unbekannte Berufung abgelehnt', 'Unbekannte')
  await call('chooseBerufung', { berufung: 'bollwerk' })
  const pb = (await adb.doc(`players/${uidA}`).get()).data(), cb = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
  ok(pb.berufung === 'bollwerk' && cb.berufung === 'bollwerk', 'Berufung gewählt und am Koloss sichtbar')
  await adb.doc(`players/${uidA}`).update({ chronit: 5 })
  await rejects(call('chooseBerufung', { berufung: 'seher' }), 'früher Wechsel ohne Chronit abgelehnt', 'Chronit')
  await adb.doc(`players/${uidA}`).update({ chronit: 100 })
  await call('chooseBerufung', { berufung: 'klingenwal' })
  { const x = (await adb.doc(`players/${uidA}`).get()).data(); ok(x.berufung === 'klingenwal' && x.chronit === 70, 'früher Wechsel kostet 30 Chronit') }
  await adb.doc(`players/${uidA}`).update({ berufungAt: Date.now() - 8 * 86_400_000 })
  await call('chooseBerufung', { berufung: 'seher' })
  ok((await adb.doc(`players/${uidA}`).get()).data().berufung === 'seher', 'Wechsel nach einer Woche möglich')
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': herz0 })
}
// Tauchgang: Die Prüfung
{
  const p0 = (await adb.doc(`players/${uidA}`).get()).data()
  const keep = { ships: p0.ships, herz: p0.buildings.nervenzentrum, chronit: p0.chronit }
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 5, berufung: 'bollwerk', berufungAt: Date.now(), tester: false, dive: null, diveDay: null, diveDone: null, marken: 0, ships: { ...p0.ships, jaeger: 700, lanze: 120 }, chronit: 10, lastUpdate: Date.now() })
  for (const d of (await adb.collection('fleets').where('target', '==', uidA).get()).docs) await d.ref.delete()
  // Seit der Freigabe darf jeder ab Kolossherz 4 mit Berufung tauchen (kein Testkonto nötig)
  await rejects(call('startDive', { depth: 'x' }), 'unbekannte Tiefe abgelehnt', 'Unbekannte')
  await rejects(call('startDive', { depth: 2 }), 'Tiefe 2 erst nach Tiefe 1', 'Tiefe 1')
  await call('startDive', { depth: 1 })
  const c1 = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
  ok(c1.divingUntil > Date.now(), 'Wal ist im Riss (unsichtbar)')
  await rejects(call('startDive', { depth: 1 }), 'nicht zweimal gleichzeitig eintauchen', 'schon im Riss')
  await rejects(call('launchFleet', { target: 'wild0', ships: { jaeger: 1 } }), 'im Riss keine Flotten', 'Riss')
  await rejects(call('diveAct', { orders: { card: 'rammen_gibts_nicht', ability: false } }), 'falsche Karte abgelehnt', 'Karte')
  await call('diveAct', { orders: { card: 'schildwall', ability: false } })
  { const mid = (await adb.doc(`players/${uidA}`).get()).data().dive
    ok(mid.act === 1 && RIFT_KEYS.includes(mid.event) && mid.acts[0].fx && typeof mid.acts[0].fx === 'object' && Array.isArray(mid.acts[0].tl), 'Ereignis wartet nach dem ersten Akt, Wirkung der Befehle wird gespeichert: ' + mid.event) }
  await rejects(call('diveAct', { auto: true, choice: 'x' }), 'unbekannte Ereignis-Antwort abgelehnt', 'Antwort')
  await call('diveAct', { auto: true, choice: 'a' })
  { const mid2 = (await adb.doc(`players/${uidA}`).get()).data().dive
    ok(mid2.acts[1].event?.opt === 'a' && RIFT_KEYS.includes(mid2.acts[1].event.key), 'Antwort auf das Ereignis wird im Verlauf gespeichert') }
  const r3 = (await call('diveAct', { auto: true })).data
  ok('gear' in r3, 'diveAct liefert die Beute (gear) in der Antwort')
  const pd = (await adb.doc(`players/${uidA}`).get()).data()
  ok(pd.dive.event == null && !!pd.dive.acts[2].event, 'Ohne Antwort gilt die sichere erste Antwort, nach dem Sieg wartet kein Ereignis')
  ok(r3.over === 'won' && pd.dive.over === 'won' && pd.dive.acts.length === 3, 'Prüfung mit dem Autopiloten bestanden: ' + pd.dive.acts.map((x) => x.rounds + ' Runden').join(', '))
  ok(pd.dive.reward.best && pd.marken === 12 + (pd.dive.reward.zeichen?.scrap ?? 0) && pd.chronit === 17 && pd.diveBest === 1 && pd.stats.diveBest === 1, 'Belohnung Tiefe 1: 12 Marken, 7 Chronit, Bestwert 1')
  { const z = pd.dive.reward.zeichen
    ok(z ? (z.equipped ? pd.walzeichen?.[z.slot]?.rarity === z.rarity && pd.zeichenPity === 0 : z.scrap > 0) : pd.zeichenPity === 1, z ? `Walzeichen gefunden: Seltenheit ${z.rarity}, ${z.equipped ? 'angelegt' : 'eingeschmolzen'}` : 'kein Walzeichen, Pech-Schutz steigt') }
  ok(((await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data().divingUntil ?? 0) === 0, 'Wal ist wieder aufgetaucht')
  await rejects(call('diveAct', { auto: true }), 'ohne Tauchgang kein Akt', 'nicht im Riss')
  await call('startDive', { depth: 1 })
  await call('leaveDive')
  ok((await adb.doc(`players/${uidA}`).get()).data().dive.over === 'left', 'früher Auftauchen möglich')
  await rejects(call('startDive', { depth: 1 }), 'höchstens zwei Tauchgänge pro Tag', 'schon 2')
  // Kolossherz ab Stufe 8 braucht Tiefenmarken (für Testkonten schon jetzt)
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 8, marken: 0, queue: null, queue2: null, buildQueue: [], 'res.erz': 1e9, 'res.kristall': 1e9, 'res.plasma': 1e9, lastUpdate: Date.now() })
  const preHerz = (await adb.doc(`players/${uidA}`).get()).data()
  await unlockBuild(uidA, 'nervenzentrum', 9)
  await rejects(call('build', { building: 'nervenzentrum' }), 'Kolossherz ohne Tiefenmarken abgelehnt', 'Tiefenmarken')
  await adb.doc(`players/${uidA}`).update({ marken: 500 })
  await call('build', { building: 'nervenzentrum' })
  { const x = (await adb.doc(`players/${uidA}`).get()).data(); ok(x.queue?.building === 'nervenzentrum' && x.marken === 500 - Math.round(25 * Math.pow(9 - 6, 1.6)), 'Kolossherz-Ausbau bezahlt Tiefenmarken: ' + x.marken + ' übrig') }
  await rejects(call('queueBuild', { building: 'nervenzentrum' }), 'Kolossherz lässt sich nicht einreihen', 'Tiefenmarken')
  await call('cancelQueue', { kind: 'build', index: 0 })
  { const x = (await adb.doc(`players/${uidA}`).get()).data(); ok(x.marken === 500 && !x.queue, 'Abbruch erstattet die Tiefenmarken') }
  await adb.doc(`players/${uidA}`).update({ buildings: { ...preHerz.buildings, nervenzentrum: 8 }, genes: preHerz.genes })
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 5, queue: null })
  // Zeitablauf, Berufungssperre und anfliegender Angriff
  await adb.doc(`players/${uidA}`).update({ diveDay: null })
  await call('startDive', { depth: 1 })
  await rejects(call('chooseBerufung', { berufung: 'seher' }), 'im Riss keine neue Berufung', 'Riss')
  await adb.doc(`players/${uidA}`).update({ 'dive.until': Date.now() - 1000 })
  const rt = (await call('diveAct', { auto: true })).data
  ok(rt.over === 'timeout' && ((await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data().divingUntil ?? 0) === 0, 'abgelaufene Tauchzeit beendet den Lauf')
  await adb.doc(`players/${uidA}`).update({ diveDay: null })
  const nowF = Date.now()
  await adb.doc('fleets/e2e-dive-attack').set({ id: 'e2e-dive-attack', owner: 'fremd-e2e', ownerName: 'Angreifer', target: uidA, targetKind: 'player', targetName: 'Ziel', ships: { jaeger: 5 }, speed: 300, launchAt: nowF - 1000, arriveAt: nowF + 3_600_000, point: { x: 1, y: 1 }, status: 'outbound', returnAt: null, loot: null, nextAt: nowF + 3_600_000, reportId: null, mission: 'attack' })
  await rejects(call('startDive', { depth: 1 }), 'vor einem Angriff nicht abtauchen', 'Angriff')
  await adb.doc('fleets/e2e-dive-attack').delete()
  // Tauchen mit der Herde: Das Echo von B übernimmt den Platz seiner Rolle und bekommt die Hälfte der Marken
  {
    const { FieldValue: AFV } = requireFn('firebase-admin/firestore')
    const hId = (await adb.doc(`players/${uidA}`).get()).data().herdId
    await adb.doc(`herds/${hId}`).update({ members: AFV.arrayUnion(uidB) })
    const pb0 = (await adb.doc(`players/${uidB}`).get()).data()
    await adb.doc(`players/${uidB}`).update({ herdId: hId, berufung: 'quellwal', 'buildings.nervenzentrum': 5, diveAssist: null, marken: 0, 'stats.diveAssists': 0 })
    await adb.doc(`players/${uidA}`).update({ diveDay: null, dive: null, 'buildings.nervenzentrum': 5 })
    const al = (await call('diveAllies')).data.allies
    ok(al.some((x) => x.uid === uidB && !x.why && x.berufung === 'quellwal'), 'B steht als Begleiter zur Wahl')
    await rejects(call('startDive', { depth: 1, ally: 'gibtsnicht' }), 'nur Herdenmitglieder tauchen mit', 'Herde')
    await call('startDive', { depth: 1, ally: uidB })
    const pa = (await adb.doc(`players/${uidA}`).get()).data()
    ok(pa.dive.slots.some((x) => x.id === uidB && !x.npc && x.role === 'heiler') && pa.dive.ally?.uid === uidB, 'Echo von B kämpft als Heiler mit')
    ok((await adb.doc(`players/${uidB}`).get()).data().diveAssist?.n === 1, 'Einsatz von B wird gezählt')
    for (let i = 0; i < 3; i++) await call('diveAct', { auto: true })
    const pa2 = (await adb.doc(`players/${uidA}`).get()).data(), pb2 = (await adb.doc(`players/${uidB}`).get()).data()
    ok(pa2.dive.over === 'won' && pa2.dive.reward.allyMarken === 6 && pb2.marken === 6 && pb2.stats.diveAssists === 1, `B bekommt ${pb2.marken} Tiefenmarken für die Hilfe`)
    await adb.doc(`players/${uidB}`).update({ berufung: 'bollwerk' })
    await rejects(call('startDive', { depth: 1, ally: uidB }), 'gleiche Rolle wie der Leiter abgelehnt', 'dieselbe Rolle')
    await adb.doc(`players/${uidB}`).update({ berufung: pb0.berufung ?? null, 'buildings.nervenzentrum': pb0.buildings.nervenzentrum, diveAssist: null, marken: pb0.marken ?? 0, herdId: pb0.herdId ?? null })
  }
// v0.106 k5: Freunde p7 – Anfrage, Annahme, Geschenke, Tageslimits, Konten unter 3 Tagen, Begleiter im Tauchgang
// (A und B werden am Ende vollständig auf ihren Stand vor dem Abschnitt zurückgesetzt; angemeldet ist am Ende A.)
{
  const { FieldValue: FV } = requireFn('firebase-admin/firestore')
  const libFr = requireFn('./lib/src/shared/p7friends.js')
  const DAY = 86_400_000
  const keepA = (await adb.doc(`players/${uidA}`).get()).data()
  const keepB = (await adb.doc(`players/${uidB}`).get()).data()
  const herdOfA = keepA.herdId ? (await adb.doc(`herds/${keepA.herdId}`).get()).data() : null
  const bWasMember = !!herdOfA?.members?.includes(uidB)
  const wipeFriends = async () => {
    for (const u of [uidA, uidB]) {
      const s = await adb.doc(`p7friends/${u}`).get()
      const c = s.data()?.code
      if (c) await adb.doc(`p7codes/${c}`).delete()
      if (s.exists) await s.ref.delete()
    }
  }
  await wipeFriends()
  await adb.doc(`players/${uidA}`).update({ joinedAt: Date.now(), lastUpdate: Date.now() })
  await adb.doc(`players/${uidB}`).update({ joinedAt: Date.now() - 5 * DAY, lastUpdate: Date.now() })
  await asA()
  // Code, Anfrage, Annahme
  const g0 = await call('p7FriendsGet')
  const codeA = g0.data.code
  ok(/^KM-[A-HJ-NP-Z2-9]{8}$/.test(codeA) && g0.data.friends.length === 0 && g0.data.giftsLeft === 5, `Freunde: eigener Code ${codeA}, noch keine Freunde`)
  ok((await call('p7FriendsGet')).data.code === codeA, 'Freunde: der Code bleibt gleich')
  await rejects(call('p7FriendRequest', { q: codeA }), 'Freunde: Anfrage an sich selbst abgelehnt', 'selbst')
  await rejects(call('p7FriendRequest', { q: 'KM-ZZZZZZZZ' }), 'Freunde: unbekannter Code abgelehnt', 'gibt es nicht')
  await rejects(call('p7FriendRequest', { q: '<b>' }), 'Freunde: ungültige Eingabe abgelehnt', 'Freundescode')
  await asB()
  const rq = await call('p7FriendRequest', { q: codeA })
  ok(rq.data.result === 'sent', 'Freunde: B schickt A eine Anfrage per Code')
  await rejects(call('p7FriendRequest', { q: codeA }), 'Freunde: zweite Anfrage abgelehnt', 'schon eine Anfrage')
  await asA()
  const g1 = await call('p7FriendsGet')
  ok(g1.data.incoming.some((x) => x.uid === uidB), 'Freunde: A sieht die offene Anfrage')
  await rejects(call('p7FriendRespond', { uid: 'fremd1234', accept: true }), 'Freunde: Antwort auf fehlende Anfrage abgelehnt', 'nicht mehr')
  await call('p7FriendRespond', { uid: uidB, accept: true })
  const g2 = await call('p7FriendsGet')
  ok(g2.data.incoming.length === 0 && g2.data.friends.length === 1 && g2.data.friends[0].uid === uidB && g2.data.friends[0].activity === 'week', 'Freunde: Annahme macht beide zu Freunden (Aktivität grob: diese Woche)')
  await adb.doc(`players/${uidB}`).update({ joinedAt: Date.now() - 20 * DAY })
  ok((await call('p7FriendsGet')).data.friends[0].activity === 'longer', 'Freunde: Aktivität „länger nicht da“')
  await adb.doc(`players/${uidB}`).update({ joinedAt: Date.now() - 5 * DAY })
  await asB()
  await rejects(call('p7FriendRequest', { q: codeA }), 'Freunde: erneute Anfrage an einen Freund abgelehnt', 'schon dein Freund')
  // Geschenke: Konto unter 3 Tagen, einmal täglich je Freund, Empfangslimit
  await asA()
  await rejects(call('p7FriendGift', { uid: uidB }), 'Geschenk: Konto unter 3 Tagen abgelehnt', 'zu neu')
  await adb.doc(`players/${uidA}`).update({ joinedAt: Date.now() - 5 * DAY })
  const eB0 = (await adb.doc(`players/${uidB}`).get()).data().res
  const gf = await call('p7FriendGift', { uid: uidB })
  const eB1 = (await adb.doc(`players/${uidB}`).get()).data().res
  ok(gf.data.gift.erz === 250 && eB1.erz - eB0.erz === 250 && eB1.kristall - eB0.kristall === 150 && eB1.plasma - eB0.plasma === 60, 'Geschenk: B bekommt 250 Erz, 150 Kristall, 60 Plasma')
  await rejects(call('p7FriendGift', { uid: uidB }), 'Geschenk: zweites am selben Tag abgelehnt', 'schon etwas geschickt')
  await rejects(call('p7FriendGift', { uid: uidA }), 'Geschenk: an sich selbst abgelehnt', 'nur an andere')
  await rejects(call('p7FriendGift', { uid: 'fremd1234' }), 'Geschenk: an einen Unbekannten abgelehnt', 'nicht mehr')
  ok((await call('p7FriendsGet')).data.friends[0].gifted === true, 'Geschenk: Liste merkt sich „heute schon beschenkt“')
  await adb.doc(`p7friends/${uidA}`).set({ recv: { day: libFr.giftDay(Date.now()), n: 5, from: ['a', 'b', 'c', 'd', 'e'] } }, { merge: true })
  await asB()
  await rejects(call('p7FriendGift', { uid: uidA }), 'Geschenk: Empfänger mit 5 Geschenken am Tag abgelehnt', 'genug Geschenke')
  await adb.doc(`p7friends/${uidA}`).update({ recv: FV.delete() })
  const eA0 = (await adb.doc(`players/${uidA}`).get()).data().res
  await call('p7FriendGift', { uid: uidA })
  const eA1 = (await adb.doc(`players/${uidA}`).get()).data().res
  ok(eA1.erz - eA0.erz === 250, 'Geschenk: nach dem Zurücksetzen der Empfangszahl geht es wieder')
  const gB = (await call('p7FriendsGet')).data
  ok(gB.giftsLeft === 4 && gB.receivedToday.length === 1, 'Geschenk: B hat heute ein Geschenk bekommen, vier Plätze frei')
  // Tauchen mit einem Freund außerhalb der Herde
  await asA()
  if (bWasMember) await adb.doc(`herds/${keepA.herdId}`).update({ members: FV.arrayRemove(uidB) })
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 5, berufung: 'bollwerk', berufungAt: Date.now(), tester: false, dive: null, diveDay: null, diveDone: null, marken: 0, ships: { ...keepA.ships, jaeger: 700, lanze: 120 }, lastUpdate: Date.now() })
  await adb.doc(`players/${uidB}`).update({ berufung: 'quellwal', 'buildings.nervenzentrum': 5, diveAssist: null, marken: 0, 'stats.diveAssists': 0, herdId: null })
  const al1 = (await call('diveAllies')).data.allies.find((x) => x.uid === uidB)
  ok(al1?.friend === true && /kurzem/.test(al1.why ?? ''), 'Tauchgang: ein neuer Freund steht mit Hinweis „erst seit kurzem“ in der Liste')
  await rejects(call('startDive', { depth: 1, ally: uidB }), 'Tauchgang: Freund unter 24 Stunden abgelehnt', 'kurzem')
  await adb.doc(`p7friends/${uidA}`).update({ [`friends.${uidB}.since`]: Date.now() - 25 * 3_600_000 })
  await adb.doc(`p7friends/${uidB}`).update({ [`friends.${uidA}.since`]: Date.now() - 25 * 3_600_000 })
  const al2 = (await call('diveAllies')).data.allies.find((x) => x.uid === uidB)
  ok(al2?.friend === true && !al2.why, 'Tauchgang: nach 24 Stunden ist der Freund wählbar')
  await call('startDive', { depth: 1, ally: uidB })
  const pd1 = (await adb.doc(`players/${uidA}`).get()).data()
  ok(pd1.dive.ally?.uid === uidB && pd1.dive.ally.friend === true && pd1.dive.slots.some((x) => x.id === uidB && !x.npc), 'Tauchgang: das Echo des Freundes kämpft mit (Freund-Marke)')
  for (let i = 0; i < 3; i++) await call('diveAct', { auto: true })
  const pd2 = (await adb.doc(`players/${uidA}`).get()).data(), pbd = (await adb.doc(`players/${uidB}`).get()).data()
  const share = Math.max(1, Math.floor(pd2.dive.reward.marken / 3))
  ok(pd2.dive.over === 'won' && pd2.dive.reward.allyMarken === share && pbd.marken === share && pbd.stats.diveAssists === 1, `Tauchgang: der Freund bekommt ein Drittel (${pbd.marken} von ${pd2.dive.reward.marken} Marken)`)
  // Freundschaft beenden: kein Geschenk, kein Tauchen mehr
  await call('p7FriendRemove', { uid: uidB })
  const g3 = await call('p7FriendsGet')
  ok(g3.data.friends.length === 0, 'Freunde: Entfernen löscht die Freundschaft')
  await rejects(call('p7FriendGift', { uid: uidB }), 'Geschenk: nach dem Entfernen abgelehnt', 'keine Freunde')
  await adb.doc(`players/${uidA}`).update({ dive: null, diveDay: null })
  await rejects(call('startDive', { depth: 1, ally: uidB }), 'Tauchgang: Nicht-Freund außerhalb der Herde abgelehnt', 'Freunde')
  // Anfrage ablehnen
  await asB()
  await call('p7FriendRequest', { q: codeA })
  await asA()
  await call('p7FriendRespond', { uid: uidB, accept: false })
  const g4 = await call('p7FriendsGet')
  ok(g4.data.friends.length === 0 && g4.data.incoming.length === 0, 'Freunde: abgelehnte Anfrage verschwindet')
  // Zurücksetzen
  await wipeFriends()
  if (bWasMember) await adb.doc(`herds/${keepA.herdId}`).update({ members: FV.arrayUnion(uidB) })
  await adb.doc(`players/${uidA}`).set(keepA)
  await adb.doc(`players/${uidB}`).set(keepB)
  await adb.doc(`world/seraph7/colossi/${uidA}`).update({ divingUntil: 0 })
  await asA()
}
// v0.106 k5 Ende: Freunde p7
  await adb.doc(`players/${uidA}`).update({ tester: false, dive: null, diveDay: null, diveDone: null, marken: 0, ships: keep.ships, 'buildings.nervenzentrum': keep.herz, chronit: keep.chronit, lastUpdate: Date.now() })
  await adb.doc(`world/seraph7/colossi/${uidA}`).update({ divingUntil: 0 })
}
// Plasma-Nachbrenner: kostet Plasma, Flotte fliegt 30 % schneller, nicht für Expeditionen
{
  const p0 = (await adb.doc(`players/${uidA}`).get()).data()
  await adb.doc(`players/${uidA}`).update({ 'ships.spaeher': 10, 'res.plasma': 50, lastUpdate: Date.now() })
  await rejects(call('launchFleet', { target: 'wild0', mission: 'scout', ships: { spaeher: 1 }, boost: true }), 'Nachbrenner ohne Plasma abgelehnt', 'Plasma')
  await adb.doc(`players/${uidA}`).update({ 'res.plasma': 100000, lastUpdate: Date.now() })
  const n1 = await call('launchFleet', { target: 'wild0', mission: 'scout', ships: { spaeher: 1 } })
  const b1 = await call('launchFleet', { target: 'wild0', mission: 'scout', ships: { spaeher: 1 }, boost: true })
  const nf = (await adb.doc(`fleets/${n1.data.fleetId}`).get()).data(), bf = (await adb.doc(`fleets/${b1.data.fleetId}`).get()).data()
  const pl = (await adb.doc(`players/${uidA}`).get()).data().res.plasma
  ok(bf.boosted === true && Math.abs(bf.speedMult / nf.speedMult - 1.3) < 0.001 && bf.arriveAt < nf.arriveAt && pl <= 100000 - 100 + 50, `Nachbrenner: Tempo ×${(bf.speedMult / nf.speedMult).toFixed(2)}, Plasma ${Math.round(pl)}`)
  await rejects(call('launchFleet', { mission: 'expedition', hours: 1, ships: { spaeher: 1 }, boost: true }), 'kein Nachbrenner für Expeditionen', 'Expedition')
  for (const id of [n1.data.fleetId, b1.data.fleetId]) await adb.doc(`fleets/${id}`).delete()
  await adb.doc(`players/${uidA}`).update({ ships: p0.ships, res: p0.res, lastUpdate: Date.now() })
}
// Karrieren: Reihen ohne Ende
{
  const p0 = (await adb.doc(`players/${uidA}`).get()).data()
  await adb.doc(`players/${uidA}`).update({ quests: ['e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7', 'e8', 'e9', 'e10'], careers: null, 'stats.raidsWon': 9, chronit: 100, marken: 0, lastUpdate: Date.now() })
  await rejects(call('claimCareer', { id: 'raids' }), 'Karriere ohne Fortschritt abgelehnt', 'noch nicht')
  await rejects(call('claimCareer', { id: 'nix' }), 'unbekannte Karriere abgelehnt', 'Unbekannte')
  await adb.doc(`players/${uidA}`).update({ 'stats.raidsWon': 15 })
  await call('claimCareer', { id: 'raids' })
  { const x = (await adb.doc(`players/${uidA}`).get()).data(); ok(x.careers.raids === 1 && x.chronit === 104, 'Karriere Raubzüge Stufe 1 eingelöst (+4 Chronit)') }
  await rejects(call('claimCareer', { id: 'raids' }), 'nächste Stufe verlangt mehr (21)', 'noch nicht')
  await adb.doc(`players/${uidA}`).update({ 'stats.raidsWon': 60 })
  await call('claimCareer', { id: 'raids' })
  { const x = (await adb.doc(`players/${uidA}`).get()).data(); ok(x.careers.raids === 2 && x.chronit === 111, 'Stufe 2 eingelöst (+7 Chronit)') }
  await adb.doc(`players/${uidA}`).update({ 'stats.diveBest': 3 })
  await call('claimCareer', { id: 'dive' })
  { const x = (await adb.doc(`players/${uidA}`).get()).data(); ok(x.careers.dive === 1 && x.marken === 4, 'Riss-Karriere zahlt Tiefenmarken') }
  await adb.doc(`players/${uidA}`).update({ quests: p0.quests ?? [], careers: null, marken: 0, 'stats.raidsWon': p0.stats?.raidsWon ?? 0, 'stats.diveBest': 0 })
}
// Flottenslots: zusätzliche Slots für 24 Stunden gegen Chronit
{
  await adb.doc(`players/${uidA}`).update({ chronit: 10, fleetSlots: null, lastUpdate: Date.now() })
  await rejects(call('buyFleetSlot'), 'Flottenslot ohne Chronit abgelehnt', '20 Chronit')
  await adb.doc(`players/${uidA}`).update({ chronit: 100 })
  await call('buyFleetSlot')
  { const x = (await adb.doc(`players/${uidA}`).get()).data(); ok(x.chronit === 80 && x.fleetSlots.length === 1 && x.fleetSlots[0] > Date.now() + 23 * 3_600_000, 'Flottenslot gekauft: 20 Chronit, gilt 24 Stunden') }
  await adb.doc(`players/${uidA}`).update({ chronit: 500, fleetSlots: [1, 2, 3, 4, 5].map((n) => Date.now() + n * 3_600_000) })
  await rejects(call('buyFleetSlot'), 'höchstens fünf Zusatz-Slots', 'Zusatz-Slots')
  // Spionageflüge belegen keinen Slot: fünf Scheinflotten (eine davon Spähflug) und kein Zusatz-Slot
  await adb.doc(`players/${uidA}`).update({ fleetSlots: null })
  const fake = []
  const busy0 = (await adb.collection('fleets').where('owner', '==', uidA).get()).docs.filter((d) => d.data().mission !== 'scout').length
  for (let i = 0; i < Math.max(1, 5 - busy0); i++) { const r = adb.collection('fleets').doc(); fake.push(r); await r.set({ owner: uidA, mission: i === 0 ? 'scout' : 'attack', status: 'returning', ships: { jaeger: 1 }, target: 'x', nextAt: Date.now() + 3_600_000, arriveAt: Date.now() + 3_600_000, sentAt: Date.now() }) }
  const slotProbe = await call('launchFleet', { target: 'wild0', mission: 'attack', ships: { jaeger: 1 } }).then(() => 'ok', (e) => String(e.message))
  ok(!/Maximal/.test(slotProbe), `Spähflug belegt keinen Slot (${slotProbe.slice(0, 60)})`)
  await fake[0].update({ mission: 'attack' })
  await rejects(call('launchFleet', { target: 'wild0', mission: 'attack', ships: { jaeger: 1 } }), 'Fünf Flotten belegen alle Slots', 'Maximal')
  for (const r of fake) await r.delete()
  for (const d of (await adb.collection('fleets').where('owner', '==', uidA).where('target', '==', 'wild0').get()).docs) await d.ref.delete()
  await adb.doc(`players/${uidA}`).update({ fleetSlots: null })
}
// Fremde Flotten ausspähen: nur mit Späherdrohnen, nur solange sie unterwegs sind
{
  await adb.doc(`players/${uidA}`).update({ ships: { jaeger: 5, spaeher: 5 }, lastUpdate: Date.now() })
  await rejects(call('launchFleet', { target: 'fl-gibtesnicht', ships: { jaeger: 1 }, mission: 'harvest' }), 'Fremde Flotte nur ausspähen oder abfangen', 'abfangen')
  await rejects(call('launchFleet', { target: 'fl-gibtesnicht', ships: { spaeher: 1 }, mission: 'scout' }), 'Flotte, die nicht mehr fliegt, abgelehnt', 'nicht mehr unterwegs')
}
// Abfangen: einen anfliegenden Angriff unterwegs stellen
{
  const cA = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
  const p0 = (await adb.doc(`players/${uidA}`).get()).data()
  await adb.doc(`players/${uidA}`).update({ ships: { ...p0.ships, jaeger: 400, lanze: 80 }, dive: null, lastUpdate: Date.now() })
  await adb.doc(`world/seraph7/colossi/${uidA}`).update({ divingUntil: 0 })
  for (const d of (await adb.collection('fleets').where('owner', '==', uidA).get()).docs) await d.ref.delete()
  const t0 = Date.now(), arr = t0 + 2 * 3_600_000
  const hit = libWorld.colossusPos(cA, arr)
  const from = { x: hit.x + 400, y: hit.y + 300 }
  const mk = (id, target, targetKind, ships) => adb.doc(`fleets/${id}`).set({ owner: uidB, ownerName: `Kraal${rnd}`, ownerHerd: null, target, targetKind, targetName: 'Ziel', ships: { jaeger: 0, frachter: 0, lanze: 0, spaeher: 0, ...ships }, speed: 250, launchAt: t0 - 60_000, arriveAt: arr, from, point: hit, status: 'outbound', returnAt: null, loot: null, nextAt: arr, reportId: null, mission: 'attack', hullMult: 1, attackMult: 1, shieldMult: 1 })
  await mk('e2e-ic-atk', uidA, 'player', { jaeger: 60 })
  await mk('e2e-ic-wild', 'wild0', 'wild', { jaeger: 5 })
  await rejects(call('launchFleet', { target: 'fl-e2e-ic-wild', mission: 'attack', ships: { jaeger: 10 } }), 'nur Angriffe auf Kolosse abfangen', 'Kolosse')
  await rejects(call('launchFleet', { target: 'fl-e2e-ic-atk', mission: 'harvest', ships: { jaeger: 10 } }), 'Flotten nur ausspähen oder abfangen', 'abfangen')
  const ic = await call('launchFleet', { target: 'fl-e2e-ic-atk', mission: 'attack', ships: { jaeger: 300, lanze: 80 } })
  const icf = (await adb.doc(`fleets/${ic.data.fleetId}`).get()).data()
  ok(icf.targetKind === 'fleet' && icf.arriveAt < arr - 20_000, `Abfangkurs gesetzt, Treffpunkt ${Math.round((arr - icf.arriveAt) / 60_000)} min vor dem Einschlag`)
  // Beide sind fällig: Das Abfangen wird zuerst ausgewertet, die Angreifer erreichen A nicht mehr
  await adb.doc(`fleets/${ic.data.fleetId}`).update({ arriveAt: Date.now() - 3000, nextAt: Date.now() - 3000 })
  await adb.doc('fleets/e2e-ic-atk').update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  const rep = (await adb.collection('reports').where('participants', 'array-contains', uidA).orderBy('createdAt', 'desc').limit(5).get()).docs.map((d) => d.data()).find((r) => r.intercept)
  const icAfter = (await adb.doc(`fleets/${ic.data.fleetId}`).get()).data()
  const pA = (await adb.doc(`players/${uidA}`).get()).data()
  ok(!!rep && rep.battle.winner === 'attacker' && !(await adb.doc('fleets/e2e-ic-atk').get()).exists && icAfter?.status === 'returning' && pA.stats.intercepts === 1, `Angriff abgefangen und vernichtet (${rep?.battle?.rounds?.length} Runden), eigene Flotte kehrt heim`)
  ok(!(await adb.collection('reports').where('participants', 'array-contains', uidA).get()).docs.some((d) => { const r = d.data(); return r.kind === 'battle' && !r.intercept && r.attackerName === `Kraal${rnd}` && r.createdAt > t0 }), 'Der abgefangene Angriff schlägt nicht mehr ein')
  for (const id of ['e2e-ic-wild', ic.data.fleetId]) await adb.doc(`fleets/${id}`).delete()
  await adb.doc(`players/${uidA}`).update({ ships: p0.ships, 'stats.intercepts': 0, lastUpdate: Date.now() })
}
// Kolossgesang: ab Kolossherz 5, Ruf beschleunigt den Start, Verwirrung schwächt Angreifer
{
  for (const d of (await adb.collection('fleets').where('owner', '==', uidA).get()).docs) await d.ref.delete()
  const p0 = (await adb.doc(`players/${uidA}`).get()).data()
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 4, 'res.plasma': 50000, ships: { ...p0.ships, jaeger: 50 }, lastUpdate: Date.now() })
  await adb.doc(`world/seraph7/colossi/${uidA}`).update({ song: null, cloakedSince: null, divingUntil: 0, shieldUntil: 0 })
  await rejects(call('singSong', { song: 'ruf' }), 'Kolossgesang erst ab Kolossherz 5', 'Kolossherz 5')
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 5 })
  await rejects(call('singSong', { song: 'tanz' }), 'unbekanntes Lied abgelehnt', 'kennt')
  const park = async () => { const r = await call('launchFleet', { target: 'pt:300,300', ships: { jaeger: 2 }, mission: 'defend' }); const sp = (await adb.doc(`fleets/${r.data.fleetId}`).get()).data().speedMult; await adb.doc(`fleets/${r.data.fleetId}`).delete(); return sp }
  const sp0 = await park()
  const pl0 = (await adb.doc(`players/${uidA}`).get()).data().res.plasma
  const sg = await call('singSong', { song: 'ruf' })
  const c1 = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
  const pl1 = (await adb.doc(`players/${uidA}`).get()).data().res.plasma
  ok(sg.data.ok && c1.song?.key === 'ruf' && c1.song.until > Date.now() && pl1 < pl0 - 1500, `Lied des Rufes erklingt (−${Math.round(pl0 - pl1)} Plasma)`)
  ok(((await adb.doc(`players/${uidA}`).get()).data().stats?.songs ?? 0) >= 1, 'Gesang für die Mission „Das erste Lied“ gezählt')
  await rejects(call('singSong', { song: 'lock' }), 'nächstes Lied erst nach der Erholung', 'erholen')
  const sp1 = await park()
  ok(Math.abs(sp1 / sp0 - 1.2) < 0.001, `Ruf beschleunigt den Start (×${(sp1 / sp0).toFixed(2)})`)
  // Verwirrung: Ein Angriff von B schlägt bei A ein, der Bericht vermerkt das Lied
  await adb.doc(`world/seraph7/colossi/${uidA}`).update({ song: { key: 'wirr', until: Date.now() + 3_600_000, readyAt: Date.now() + 3_600_000 } })
  const cA = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
  const at = Date.now() - 1000
  await adb.doc('fleets/e2e-song-atk').set({ owner: uidB, ownerName: `Kraal${rnd}`, ownerHerd: null, target: uidA, targetKind: 'player', targetName: 'Ziel', ships: { jaeger: 5, frachter: 0, lanze: 0, spaeher: 0 }, speed: 250, launchAt: at - 60_000, arriveAt: at, from: { x: 0, y: 0 }, point: libWorld.colossusPos(cA, at), status: 'outbound', returnAt: null, loot: null, nextAt: at, reportId: null, mission: 'attack', hullMult: 1, attackMult: 1, shieldMult: 1 })
  await call('sync')
  const sr = (await adb.collection('reports').where('participants', 'array-contains', uidA).orderBy('createdAt', 'desc').limit(8).get()).docs.map((d) => d.data()).find((r) => r.kind === 'battle' && r.createdAt === at)
  ok(sr?.song === 'wirr', 'Lied der Verwirrung wirkt im Kampf und steht im Bericht')
  if ((await adb.doc('fleets/e2e-song-atk').get()).exists) await adb.doc('fleets/e2e-song-atk').delete()
  await adb.doc(`world/seraph7/colossi/${uidA}`).update({ song: null })
  await adb.doc(`players/${uidA}`).update({ ships: p0.ships, 'buildings.nervenzentrum': p0.buildings.nervenzentrum, lastUpdate: Date.now() })
}
// Liederbuch: Lieder lernen und Meisterschaft (Regeln in src/shared/song.ts)
{
  const p0 = (await adb.doc(`players/${uidA}`).get()).data()
  const cref = adb.doc(`world/seraph7/colossi/${uidA}`)
  await cref.update({ song: null, cloakedSince: null, divingUntil: 0, shieldUntil: 0 })
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 5, 'res.plasma': 90000, relics: [], songbook: {}, 'stats.songs': 0, 'stats.raidsWon': 0, 'stats.defends': 0, 'stats.bossHits': 0, 'stats.towerFloor': 0, 'stats.divesWon': 0, lastUpdate: Date.now() })
  await rejects(call('singSong', { song: 'herd' }), 'Lied der Herde noch nicht gelernt', 'kennst du noch nicht')
  await rejects(call('singSong', { song: 'lock' }), 'Lied der Lockung noch nicht gelernt', 'kennst du noch nicht')
  const bk0 = (await call('getSongbook')).data.songs
  ok(bk0.find((e) => e.key === 'ruf').learned && !bk0.find((e) => e.key === 'herd').learned, 'Liederbuch: Ruf bekannt, Herdenchor noch nicht')
  await adb.doc(`players/${uidA}`).update({ 'stats.defends': 10 })
  const g1 = await call('singSong', { song: 'herd' })
  const c1 = (await cref.get()).data()
  ok(g1.data.ok && c1.song?.key === 'herd' && c1.song.lvl === 1 && Math.round((c1.song.until - c1.song.from) / 3_600_000) === 4, 'Lied der Herde gelernt (10 Verstärkungen) und angestimmt, Stufe 1, 4 h')
  ok((await adb.doc(`players/${uidA}`).get()).data().songbook?.herd === 1, 'Meisterschaft zählt das Singen')
  await adb.doc(`players/${uidA}`).update({ 'songbook.herd': 5 })
  await cref.update({ song: null })
  const g2 = await call('singSong', { song: 'herd' })
  ok(g2.data.level === 2 && (await cref.get()).data().song.lvl === 2, 'Meisterschaft Stufe 2 nach 5-mal Singen')
  await adb.doc(`players/${uidA}`).update({ 'songbook.herd': 15 })
  await cref.update({ song: null })
  await call('singSong', { song: 'herd' })
  const c3 = (await cref.get()).data()
  ok(c3.song.lvl === 3 && Math.round((c3.song.until - c3.song.from) / 3_600_000) === 5, 'Meisterschaft Stufe 3: eine Stunde länger')
  // alte Sänger behalten Verwirrung und Lockung
  await adb.doc(`players/${uidA}`).update({ 'stats.defends': 0 })
  await cref.update({ song: null })
  await call('singSong', { song: 'lock' })
  ok((await cref.get()).data().song.key === 'lock', 'Wer schon gesungen hat, kennt Lockung weiter')
  await cref.update({ song: null })
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': p0.buildings.nervenzentrum, songbook: p0.songbook ?? {}, 'stats.songs': p0.stats?.songs ?? 0, 'stats.raidsWon': p0.stats?.raidsWon ?? 0, 'stats.defends': p0.stats?.defends ?? 0, 'stats.bossHits': p0.stats?.bossHits ?? 0, 'stats.towerFloor': p0.stats?.towerFloor ?? 0, 'stats.divesWon': p0.stats?.divesWon ?? 0, relics: p0.relics ?? [], lastUpdate: Date.now() })
}// Parken im freien All: Punkt anfliegen, dort warten, zurückrufen
{
  for (const d of (await adb.collection('fleets').where('owner', '==', uidA).get()).docs) await d.ref.delete()
  await adb.doc(`players/${uidA}`).update({ ships: { jaeger: 10 }, lastUpdate: Date.now() })
  await rejects(call('launchFleet', { target: 'pt:90000,0', ships: { jaeger: 3 }, mission: 'defend' }), 'Parkpunkt zu weit draußen abgelehnt', 'zu weit')
  await rejects(call('launchFleet', { target: 'pt:300,300', ships: { jaeger: 3 }, mission: 'attack' }), 'Im All kann man nur parken', 'nur parken')
  const pk = await call('launchFleet', { target: 'pt:300,300', ships: { jaeger: 3 }, mission: 'defend' })
  { const fd = (await adb.doc(`fleets/${pk.data.fleetId}`).get()).data(); ok(fd.targetKind === 'point' && fd.point.x === 300 && fd.point.y === 300, 'Parkflug zum Punkt gestartet') }
  await adb.doc(`fleets/${pk.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  { const fd = (await adb.doc(`fleets/${pk.data.fleetId}`).get()).data(); ok(fd.status === 'stationed' && fd.nextAt > Date.now() + 23 * 3_600_000, 'Flotte parkt am Punkt (bis zu 24 Stunden)') }
  await call('recallFleet', { fleetId: pk.data.fleetId })
  { const fd = (await adb.doc(`fleets/${pk.data.fleetId}`).get()).data(); ok(fd.status === 'returning', 'Geparkte Flotte lässt sich zurückrufen') }
  for (const d of (await adb.collection('fleets').where('owner', '==', uidA).get()).docs) await d.ref.delete()
}
// Wochenwal: drei Kämpfe am Tag, Punkte in Prozent zerstörter Abwehr, Hälfte der Verluste kommt heim
{
  const libWk = requireFn('./lib/src/shared/weekly.js'), libRufW = requireFn('./lib/src/shared/sternenruf.js')
  const wkId = libRufW.weekId(Date.now())
  const p0 = (await adb.doc(`players/${uidA}`).get()).data()
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 2, ships: { jaeger: 300, lanze: 80 }, weekly: null, lastUpdate: Date.now() })
  await rejects(call('launchFleet', { target: 'wochenwal', ships: { jaeger: 10 } }), 'Wochenwal erst ab Kolossherz 3', 'Kolossherz 3')
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 4 })
  await rejects(call('launchFleet', { target: 'wochenwal', ships: { spaeher: 1 }, mission: 'scout' }), 'Wochenwal nur angreifen', 'nur angreifen')
  const wf = await call('launchFleet', { target: 'wochenwal', ships: { jaeger: 300, lanze: 80 } })
  { const fd = (await adb.doc(`fleets/${wf.data.fleetId}`).get()).data(); const pw = (await adb.doc(`players/${uidA}`).get()).data().weekly
    ok(fd.targetKind === 'weekly' && fd.wkHerz === 4 && pw.tries === 1 && pw.week === wkId, 'Wochenwal-Angriff gestartet, Kampf gezählt') }
  await adb.doc(`fleets/${wf.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  { const fd = (await adb.doc(`fleets/${wf.data.fleetId}`).get()).data()
    const rep = (await adb.collection('reports').where('participants', 'array-contains', uidA).orderBy('createdAt', 'desc').limit(1).get()).docs[0].data()
    const wdoc = (await adb.doc(`world/seraph7/weekly/${wkId}`).get()).data()
    const lost = 380 - ((rep.battle.attackerEnd.jaeger ?? 0) + (rep.battle.attackerEnd.lanze ?? 0))
    ok(rep.boss?.weekly === true && wdoc?.points?.[uidA] === rep.boss.points && rep.boss.points > 0, `Wochenwal-Kampf gewertet: ${rep.boss?.points} Punkte`)
    ok(((await adb.doc(`players/${uidA}`).get()).data().stats?.weeklyPoints ?? 0) >= rep.boss.points, 'Wochenwal-Punkte zählen für die Karriere')
    ok(!fd || (rep.boss.saved >= Math.floor(lost * 0.5) - 2), `Strömung trägt Verluste heim (${rep.boss?.saved} von ${lost})`) }
  for (const d of (await adb.collection('fleets').where('owner', '==', uidA).get()).docs) await d.ref.delete()
  await adb.doc(`players/${uidA}`).update({ weekly: { week: wkId, day: requireFn('./lib/src/shared/daily.js').dayOf(Date.now()), tries: 3, best: 0, total: 0 }, ships: { jaeger: 10 } })
  await rejects(call('launchFleet', { target: 'wochenwal', ships: { jaeger: 5 } }), 'höchstens drei Wochenwal-Kämpfe am Tag', 'Morgen')
  // Abrechnung: Platz 1 bekommt 30 Chronit, nur einmal
  await adb.doc('world/seraph7/weekly/w1').set({ key: 'panzer', points: { [uidA]: 500 }, names: { [uidA]: 'A' } })
  const ch0 = (await adb.doc(`players/${uidA}`).get()).data().chronit ?? 0
  const libWkFn = requireFn('./lib/functions/src/weekly.js')
  await libWkFn.payWeekly('w1'); await libWkFn.payWeekly('w1')
  ok(((await adb.doc(`players/${uidA}`).get()).data().chronit ?? 0) === ch0 + 30, 'Wochensieger bekommt 30 Chronit, nur einmal')
  // Gelöschtes Konto auf Platz 2: bekommt nichts, es entsteht kein halbes Spielerdokument
  await adb.doc('world/seraph7/weekly/w2').set({ key: 'panzer', points: { [uidA]: 500, geistvE: 400 }, names: { [uidA]: 'A', geistvE: 'Geist' } })
  await libWkFn.payWeekly('w2')
  ok(!(await adb.doc('players/geistvE').get()).exists, 'Wochenpreis für gelöschtes Konto legt kein Spielerdokument an')
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': p0.buildings?.nervenzentrum ?? 1, weekly: null })
}
// ───────── Herden-Alarm: Angriff auf ein Mitglied, Alarm, Verstärken, gemeinsames Abfangen ─────────
{
  const mkUser = async (tag, name) => {
    await signOut(auth)
    const u = await createUserWithEmailAndPassword(auth, `${tag}${rnd}@test.de`, 'geheim123')
    await call('joinWorld', { name: `${name}${rnd}`, colossusName: name })
    return u.user.uid
  }
  const loginAs = async (tag) => { await signOut(auth); await signInWithEmailAndPassword(auth, `${tag}${rnd}@test.de`, 'geheim123') }
  const shipsOf = (n) => ({ jaeger: n, frachter: 0, lanze: 0, spaeher: 0, wespe: 0, rochen: 0, tragwal: 0, leviathan: 0 })
  const uidE = await mkUser('e', 'Alarm')
  // Herdengründung kostet 1000 Erz und 500 Kristall: dem frischen Testspieler vorher geben
  await adb.doc(`players/${uidE}`).update({ 'res.erz': 60000, 'res.kristall': 60000, 'res.plasma': 20000, lastUpdate: Date.now() })
  const hcE = await call('createHerd', { name: `Wachbund ${rnd}`, tag: 'W' + rnd.slice(0, 3).toUpperCase(), open: true })
  const alarmHerd = hcE.data.herdId
  const uidF = await mkUser('f', 'Helfer')
  await call('joinHerd', { herdId: alarmHerd })
  const uidG = await mkUser('g', 'Dieb')
  for (const u of [uidE, uidF, uidG]) await adb.doc(`world/seraph7/colossi/${u}`).update({ protectedUntil: 0, shieldUntil: 0, cloakedSince: null })
  const setShips = async (u, n) => adb.doc(`players/${u}`).update({ ships: shipsOf(n), protectedUntil: 0, lastUpdate: Date.now() })
  await setShips(uidE, 120); await setShips(uidF, 300); await setShips(uidG, 60)
  await adb.doc(`players/${uidG}`).update({ [`foes.${uidE}`]: Date.now() })
  const farAway = async (fid) => { const t = Date.now() + 6 * 3600_000; await adb.doc(`fleets/${fid}`).update({ arriveAt: t, nextAt: t }); await adb.doc(`herds/${alarmHerd}/alerts/${fid}`).update({ arriveAt: t }) }
  const clearFleets = async (...us) => { for (const u of us) for (const d of (await adb.collection('fleets').where('owner', '==', u).get()).docs) await d.ref.delete() }

  // 1) G greift E an: Alarm entsteht, nur Mitglieder lesen ihn, keine genauen Zahlen
  await loginAs('g')
  const atk1 = await call('launchFleet', { target: uidE, ships: { jaeger: 60 } })
  const al1 = (await adb.doc(`herds/${alarmHerd}/alerts/${atk1.data.fleetId}`).get()).data()
  ok(!!al1 && al1.victim === uidE && al1.kind === 'player' && al1.size === 1 && al1.attackerName === `Dieb${rnd}` && al1.interceptable === true, 'Angriff auf Herdenmitglied: Alarm mit Größenklasse')
  ok(al1 && al1.ships === undefined && al1.arriveAt > Date.now(), 'Alarm verrät keine genaue Flottengröße')
  await rejects(getDoc(doc(db, 'herds', alarmHerd, 'alerts', atk1.data.fleetId)), 'Nicht-Mitglied kann den Alarm nicht lesen', 'permission')
  await loginAs('f')
  ok((await getDoc(doc(db, 'herds', alarmHerd, 'alerts', atk1.data.fleetId))).exists(), 'Herdenmitglied liest den Alarm')
  await rejects(addDoc(collection(db, 'herds', alarmHerd, 'alerts'), { x: 1 }), 'Alarm ist nicht beschreibbar', 'permission')

  // 2) F fängt den Angriff ab: Kampf, Angreifer vernichtet, Alarm weg, Bericht für Beteiligte
  await farAway(atk1.data.fleetId)
  const ic1 = await call('launchFleet', { target: 'fl-' + atk1.data.fleetId, ships: { jaeger: 300 }, mission: 'attack' })
  await adb.doc(`fleets/${ic1.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  ok(!(await adb.doc(`fleets/${atk1.data.fleetId}`).get()).exists, 'Abgefangener Angriff ist vernichtet')
  ok(!(await adb.doc(`herds/${alarmHerd}/alerts/${atk1.data.fleetId}`).get()).exists, 'Alarm verschwindet nach dem Abfangen')
  const icRep = (await adb.collection('reports').where('participants', 'array-contains', uidE).get()).docs.map((d) => d.data()).find((r) => r.intercept)
  ok(!!icRep && icRep.participants.includes(uidF) && icRep.participants.includes(uidG), 'Abfangbericht geht an Abfangenden, Angreifer und Opfer')
  await clearFleets(uidF, uidG)

  // 3) Zwei Mitglieder fangen nacheinander denselben starken Angriff ab; Rückruf entfernt den Alarm
  // Abfangende stark genug, dass der Angreifer Verluste hat (80 Jäger richten gegen 600 nichts aus)
  await setShips(uidG, 600); await setShips(uidF, 300); await setShips(uidE, 300)
  await loginAs('g')
  const atk2 = await call('launchFleet', { target: uidE, ships: { jaeger: 600 } })
  await farAway(atk2.data.fleetId)
  await loginAs('f')
  const icF = await call('launchFleet', { target: 'fl-' + atk2.data.fleetId, ships: { jaeger: 300 }, mission: 'attack' })
  await loginAs('e')
  const icE = await call('launchFleet', { target: 'fl-' + atk2.data.fleetId, ships: { jaeger: 300 }, mission: 'attack' })
  await adb.doc(`fleets/${icF.data.fleetId}`).update({ arriveAt: Date.now() - 2000, nextAt: Date.now() - 2000 })
  await adb.doc(`fleets/${icE.data.fleetId}`).update({ arriveAt: Date.now() - 1000, nextAt: Date.now() - 1000 })
  await call('sync')
  await loginAs('f'); await call('sync')
  const alAfter = (await adb.doc(`herds/${alarmHerd}/alerts/${atk2.data.fleetId}`).get()).data()
  const atkAfter = (await adb.doc(`fleets/${atk2.data.fleetId}`).get()).data()
  ok(!!atkAfter && !!alAfter && alAfter.intercepted === 2 && atkAfter.ships.jaeger < 600, `Zwei Abfangflotten kämpfen nacheinander (Rest ${atkAfter?.ships.jaeger}, Alarm: ${alAfter?.intercepted}× abgefangen)`)
  await loginAs('g')
  await call('recallFleet', { fleetId: atk2.data.fleetId })
  ok(!(await adb.doc(`herds/${alarmHerd}/alerts/${atk2.data.fleetId}`).get()).exists, 'Rückruf des Angriffs entfernt den Alarm')
  await clearFleets(uidE, uidF, uidG)

  // 4) Verstärkung vor dem Einschlag; zu späte Abfangflotte und Angriff auf Herdenfremde ohne Alarm
  await setShips(uidG, 60); await setShips(uidF, 300)
  const atk3 = await (async () => { await loginAs('g'); return call('launchFleet', { target: uidE, ships: { jaeger: 60 } }) })()
  await farAway(atk3.data.fleetId)
  await loginAs('f')
  const rf = await call('launchFleet', { target: uidE, ships: { jaeger: 100 }, mission: 'defend', hours: 2 })
  const rfDoc = (await adb.doc(`fleets/${rf.data.fleetId}`).get()).data()
  ok(rfDoc.mission === 'defend' && rfDoc.target === uidE && rfDoc.arriveAt < Date.now() + 6 * 3600_000, 'Herdenmitglied verstärkt das Opfer vor dem Einschlag')
  await adb.doc(`fleets/${atk3.data.fleetId}`).update({ arriveAt: Date.now() + 60_000, nextAt: Date.now() + 60_000 })
  await rejects(call('launchFleet', { target: 'fl-' + atk3.data.fleetId, ships: { jaeger: 100 }, mission: 'attack' }), 'Abfangen zu spät abgelehnt', 'schlagen ein')
  await clearFleets(uidE, uidF, uidG)
  await loginAs('g')
  await setShips(uidG, 60)
  const outsiderHerd = (await adb.collection(`herds/${alarmHerd}/alerts`).get()).size
  ok(outsiderHerd <= 1, 'Alarm-Liste bleibt klein (ein Eintrag je laufendem Angriff)')
  await adb.collection(`herds/${alarmHerd}/alerts`).get().then((s) => Promise.all(s.docs.map((d) => d.ref.delete())))
}
await signOut(auth); await signInWithEmailAndPassword(auth, `a${rnd}@test.de`, 'geheim123')
// Wal-Ringe: Nach Stufe 20 öffnet sich der nächste Ring (Stufen 21 bis 40, ohne Ende)
{
  const libCol = requireFn('./lib/src/shared/colonies.js'), libWild = requireFn('./lib/src/shared/wild.js'), libVorrh = requireFn('./lib/src/shared/vorrh.js')
  const top = libVorrh.VORRH_COLOSSI.find((c) => libCol.wildLevel(c) === 20)
  const p0 = (await adb.doc(`players/${uidA}`).get()).data()
  ok(libWild.wildMaxOf({ [top.id]: 1 }) === 20 && libWild.wildRingOf(20) === 1 && libWild.wildMaxOf({ ['r1:' + top.id]: 1 }) === 40, 'Ring-Stufen werden aus den Siegen berechnet')
  await adb.doc(`players/${uidA}`).update({ wildWins: { [top.id]: 1 } })
  await rejects(call('launchFleet', { target: 'wild0', ships: { jaeger: 5 } }), 'Ring 1: Wal mit Grundstufe 8 (Stufe 28) bleibt gesperrt', 'Stufe 27')
  await adb.doc(`players/${uidA}`).update({ wildWins: p0.wildWins ?? {} })
}
// Koloss-Evolution und Wiedergeburt (zum Schluss – setzt A zurück)
await adb.doc(`players/${uidA}`).update({ 'buildings.genlabor': 5, 'genes.panzerhaut': 6, 'res.erz': 1e6, 'res.kristall': 1e6, 'res.plasma': 1e6, research: null, research2: null, lastUpdate: Date.now() })
await atLeast(uidA, { werft: 2 })
await call('research', { gene: 'klingenkiefer' })
const colEvo = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
ok(colEvo.form === 'kampf' && colEvo.formStage >= 1, `Gestalt sichtbar: ${colEvo.form} ${colEvo.formStage}`)
for (const d of (await adb.collection('fleets').where('owner', '==', uidA).get()).docs) await d.ref.delete()
await rejects(call('rebirth', { confirm: 'NEU SCHLÜPFEN' }), 'Wiedergeburt erst ab Kolossherz 15', 'Kolossherz 15')
const chRb = (await adb.doc(`players/${uidA}`).get()).data().chronit
await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 15 })
await rejects(call('rebirth', { confirm: 'ja' }), 'Wiedergeburt braucht Bestätigung', 'bestätige')
// Außenposten: Der öffentliche Eintrag muss mit der Wiedergeburt verschwinden
await adb.doc(`players/${uidA}`).update({ outposts: [{ belt: 'b1', level: 2, builtAt: Date.now() }] })
await adb.doc(`world/seraph7/outposts/op:${uidA}:b1`).set({ id: `op:${uidA}:b1`, owner: uidA, ownerName: 'Nova', belt: 'b1', level: 2, pos: { x: 1, y: 1 }, builtAt: Date.now() })
const rbirth = await call('rebirth', { confirm: 'NEU SCHLÜPFEN' })
ok(!(await adb.doc(`world/seraph7/outposts/op:${uidA}:b1`).get()).exists, 'Wiedergeburt entfernt den öffentlichen Eintrag des Außenpostens')
const pRb = (await adb.doc(`players/${uidA}`).get()).data()
ok(rbirth.data.rebirths === 1 && pRb.buildings.nervenzentrum === 1 && pRb.rebirths === 1 && pRb.chronit >= chRb + 100, 'Wiedergeburt: neu geschlüpft, Chronit behalten, Bonus gespeichert')
const fameDoc = (await adb.doc('world/seraph7/meta/fame').get()).data()
ok(!!fameDoc?.firsts?.['rebirth-1'], 'Ruhmeshalle: erste Wiedergeburt eingetragen')

// ───────────── Wipe „Neues Zeitalter“ (ganz zum Schluss, setzt die gesamte Emulator-Welt zurück) ─────────────
{
  const WIPE_AT = Date.UTC(2026, 11, 31, 22, 59), WIPE_WINDOW = 6 * 3_600_000
  await asA()
  await rejects(call('adminWipePreview'), 'Wipe-Vorschau nur für Admins', 'Admins')
  await rejects(call('adminWipeConfig', { enabled: true }), 'Wipe-Schalter nur für Admins', 'Admins')
  await rejects(call('adminWipeRunTest'), 'Wipe-Testlauf nur für Admins', 'Admins')
  await signOut(auth)
  await signInWithEmailAndPassword(auth, 'admin@kolossmark.test', 'geheim123')
  const pv = (await call('adminWipePreview')).data
  ok(pv.enabled === false && pv.writes === 0 && pv.reset.players >= 2 && pv.backup.total > 0 && pv.at === WIPE_AT, `Wipe-Vorschau: Schalter aus, ${pv.reset.players} Spieler, ${pv.backup.total} Dokumente würden gesichert, ${pv.deleteTotal} gelöscht`)
  ok(pv.backup.counts['herds/messages'] !== undefined && pv.delete.fleets !== undefined, 'Wipe-Vorschau zählt Untersammlungen (Herdenchat) und Flotten')
  const cfg0 = (await adb.doc('world/seraph7/meta/config').get()).data()?.wipe
  ok(!cfg0?.enabled, 'Wipe-Schalter ist standardmäßig aus')
  // Ohne Schalter tut der Kern nichts (Datumsschutz und Schalter)
  const idle = (await call('adminWipeRunTest', { mode: 'guard', now: WIPE_AT + 1000 })).data
  ok(idle.ran === false && idle.reason === 'disabled', 'Wipe ohne Schalter: Nichtstun')
  if (Date.now() < WIPE_AT + WIPE_WINDOW) {
    const on = await call('adminWipeConfig', { enabled: true })
    ok(on.data.enabled === true && (await getDoc(doc(db, 'world', 'seraph7', 'meta', 'wipe'))).data().enabled === true, 'Admin aktiviert den Wipe (öffentlicher Hinweis lesbar)')
    const early = (await call('adminWipeRunTest', { mode: 'guard', now: WIPE_AT - 60_000 })).data
    ok(early.ran === false && early.reason === 'window', 'Wipe vor dem Zeitpunkt: Nichtstun')
    const late = (await call('adminWipeRunTest', { mode: 'guard', now: WIPE_AT + WIPE_WINDOW + 1000 })).data
    ok(late.ran === false && late.reason === 'window', 'Wipe nach dem Zeitfenster: Nichtstun')
    ok((await call('adminWipeConfig', { enabled: false })).data.enabled === false, 'Admin schaltet den Wipe wieder aus')
  } else {
    await rejects(call('adminWipeConfig', { enabled: true }), 'Wipe lässt sich nach dem Zeitpunkt nicht mehr aktivieren', 'Vergangenheit')
  }
  // Echter Ablauf über den Testpfad (nur Emulator): alles zurück auf Start
  const before = (await adb.doc(`players/${uidA}`).get()).data()
  const colBefore = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
  await adb.doc(`players/${uidA}`).update({ 'buildings.nervenzentrum': 7, 'res.erz': 123456, pushTokens: ['x'.repeat(30)], tester: true })
  await adb.collection('fleets').add({ owner: uidA, target: uidB, status: 'out' })
  const nPlayers = (await adb.collection('players').get()).size
  const run = (await call('adminWipeRunTest')).data
  ok(run.ran === true && !run.paused && run.players === nPlayers, `Wipe läuft durch (${run.players} Spieler zurückgesetzt)`)
  const after = (await adb.doc(`players/${uidA}`).get()).data()
  ok(after.name === before.name && after.buildings.nervenzentrum === 1 && after.res.erz === 500 && !after.rebirths, 'Spieler: Name bleibt, Stand wie bei einem neuen Spieler')
  ok(after.title === 'Pionier' && after.stats?.pionier === 1 && typeof after.wipeEpoch === 'number', 'Spieler bekommt den Titel Pionier und eine Wipe-Marke')
  ok(Array.isArray(after.pushTokens) && after.pushTokens.length === 1 && after.tester === true, 'Konto-Felder (Push-Schlüssel, Testkonto) bleiben')
  ok(!after.mentorName && !after.herdId && !(after.quests?.length) && after.joinedAt > before.joinedAt, 'Herde, Missionen und Mentor sind zurückgesetzt')
  const colAfter = (await adb.doc(`world/seraph7/colossi/${uidA}`).get()).data()
  ok(colAfter.name === colBefore.name && colAfter.owner === before.name && colAfter.title === 'Pionier' && colAfter.herz === 1, 'Koloss neu erzeugt (Name bleibt, Titel Pionier)')
  ok((await adb.doc(`names/${before.name.toLowerCase()}`).get()).data()?.uid === uidA, 'Namensreservierung bleibt')
  for (const c of ['fleets', 'herds', 'reports', 'market', 'rallies', 'herdTags', 'herdNames']) ok((await adb.collection(c).limit(1).get()).empty, `${c} ist leer`)
  ok((await adb.collection('world/seraph7/boss').limit(1).get()).empty, 'Uralten-Leitern sind gelöscht')
  ok((await adb.collection('world/seraph7/ticker').where('text', '==', '🌠 Ein neues Zeitalter beginnt').get()).size === 1, 'Ticker: „Ein neues Zeitalter beginnt“')
  const fame1 = (await adb.doc('world/seraph7/meta/fameEra1').get()).data(), fame2 = (await adb.doc('world/seraph7/meta/fame').get()).data()
  ok(fame1?.era === 1 && !!fame1.firsts?.['rebirth-1'] && Object.keys(fame2.firsts ?? {}).length === 0, 'Ruhmeshalle: Ära 1 archiviert, neue Halle leer')
  const w = (await adb.doc('world/seraph7/meta/config').get()).data()
  ok(w.wipe.status === 'done' && typeof w.wipe.doneAt === 'number' && w.wipe.enabled === false && !w.maintenance, 'Wipe-Zustand: erledigt, Schalter aus, keine Wartung')
  ok((await adb.doc('world/seraph7').get()).data().playerCount === nPlayers, 'Weltzähler passt zur Spielerzahl')
  ok((await adb.collection('adminLog').where('kind', '==', 'wipe').get()).size === 1, 'Admin-Protokoll-Eintrag geschrieben')
  const again = (await call('adminWipeRunTest')).data
  ok(again.ran === false && again.reason === 'done', 'Zweiter Lauf ist ein Nichtstun (idempotent)')
  ok((await adb.collection('world/seraph7/colossi').get()).size === nPlayers, 'Genau ein Koloss je Spieler')
}
// ───── p11: Kostenbericht, Missbrauchsmeldungen, Dispatcher ─────
{
  await asA()
  await rejects(httpsCallable(fns, 'adminCall')({ action: 'costReport' }), 'adminCall: Kostenbericht nur für Admins', 'Admins')
  await rejects(httpsCallable(fns, 'adminCall')({ action: 'abuseReport' }), 'adminCall: Missbrauchsmeldungen nur für Admins', 'Admins')
  await signOut(auth)
  await signInWithEmailAndPassword(auth, 'admin@kolossmark.test', 'geheim123')
  await rejects(httpsCallable(fns, 'adminCall')({ action: '__proto__' }), 'adminCall: unbekannte Aktion wird abgewiesen', 'Unbekannte')
  const cr = (await httpsCallable(fns, 'adminCall')({ action: 'costReport' })).data
  ok(cr.now?.week && Array.isArray(cr.now.top) && cr.now.eur.total >= 0 && cr.prev?.week, `Kostenbericht: Woche ${cr.now?.week}, ${cr.now?.total} Aufrufe, ≈ ${cr.now?.eur?.total} €`)
  const ab = (await httpsCallable(fns, 'adminCall')({ action: 'abuseReport' })).data
  ok(Array.isArray(ab.flags), `Missbrauchsmeldungen berechnet (${ab.flags.length} Hinweise)`)
}
console.log(failed ? `\n${failed} Test(s) fehlgeschlagen` : '\nAlle E2E-Tests bestanden')
process.exit(failed ? 1 : 0)
