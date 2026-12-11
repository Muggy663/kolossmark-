// End-to-End-Test gegen die Firebase-Emulatoren (Auth, Firestore, Functions).
// Start: npm run e2e
import { initializeApp } from 'firebase/app'
import { createRequire } from 'node:module'
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import {
  getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where,
} from 'firebase/firestore'
import { getFunctions, connectFunctionsEmulator, httpsCallable } from 'firebase/functions'

const app = initializeApp({ apiKey: 'demo', projectId: 'kolossmark', authDomain: 'kolossmark.firebaseapp.com' })
const auth = getAuth(app)
const db = getFirestore(app)
const fns = getFunctions(app, 'europe-west3')
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
connectFunctionsEmulator(fns, '127.0.0.1', 5001)

const call = (n, d) => httpsCallable(fns, n)(d)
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
await rejects(call('joinWorld', { name: 'x', colossusName: 'Gut' }), 'zu kurzer Name abgelehnt')
await rejects(call('joinWorld', { name: '<script>', colossusName: 'Gut' }), 'Sonderzeichen im Namen abgelehnt')
await call('joinWorld', { name: `Nova${rnd}`, colossusName: 'Ankerherz' })
ok(true, 'Spieler A beigetreten')
await rejects(call('joinWorld', { name: `Nova${rnd}x`, colossusName: 'Zweiter' }), 'doppelter Beitritt abgelehnt')

const pA = (await getDoc(doc(db, 'players', uidA))).data()
ok(pA?.name === `Nova${rnd}` && pA.res.erz === 500, 'Spielstand A angelegt mit Startrohstoffen')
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
const adb = adminDb()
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

await call('buildUnits', { unit: 'lanze', count: 2 })
const qa = (await getDoc(doc(db, 'players', uidA))).data()
ok(qa.unitQueue.length === 1 && qa.unitQueue[0].key === 'lanze', 'Zuchtauftrag Lanzenkreuzer angelegt')
await rejects(call('buildUnits', { unit: 'lanze', count: -3 }), 'negative Stückzahl abgelehnt', 'Anzahl')

await rejects(call('launchFleet', { target: uidA, ships: { jaeger: 1 } }), 'Angriff auf sich selbst abgelehnt')
await rejects(call('launchFleet', { target: uidB, ships: { jaeger: 1 } }), 'Neulingsschutz greift', 'Neulingsschutz')
await rejects(call('launchFleet', { target: 'wild0', ships: { jaeger: 999 } }), 'zu viele Schiffe abgelehnt', 'genug')
await rejects(call('launchFleet', { target: 'wild0', ships: {} }), 'leere Flotte abgelehnt')

// PvE: wilder Koloss
const r1 = await call('launchFleet', { target: 'wild0', ships: { jaeger: 80, frachter: 4 } })
const fleetId = r1.data.fleetId
const f1 = (await getDoc(doc(db, 'fleets', fleetId))).data()
ok(f1?.status === 'outbound' && f1.arriveAt > Date.now(), `Flotte unterwegs, Ankunft in ${((f1.arriveAt - Date.now()) / 60000).toFixed(1)} min`)
const pa1 = (await getDoc(doc(db, 'players', uidA))).data()
ok(pa1.ships.jaeger === 40 && pa1.ships.frachter === 2, 'Schiffe vom Koloss abgezogen')

const past = Date.now() - 1000
await adb.doc(`fleets/${fleetId}`).update({ arriveAt: past, nextAt: past })
await call('sync')
const f2 = (await getDoc(doc(db, 'fleets', fleetId))).data()
ok(f2?.status === 'returning' && f2.reportId, 'Kampf ausgewertet, Flotte kehrt zurück')
const rep = (await getDoc(doc(db, 'reports', f2.reportId))).data()
ok(rep.battle.winner === 'attacker', `Kampfbericht lesbar, Sieger: ${rep.battle.winner}, ${rep.battle.rounds.length} Runden`)
ok(rep.loot.erz > 0, `Beute: ${rep.loot.erz} Erz, ${rep.loot.kristall} Kristall, ${rep.loot.plasma} Plasma`)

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
const r2 = await call('launchFleet', { target: uidB, ships: { jaeger: 40 } })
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

console.log(failed ? `\n${failed} Test(s) fehlgeschlagen` : '\nAlle E2E-Tests bestanden')
process.exit(failed ? 1 : 0)
