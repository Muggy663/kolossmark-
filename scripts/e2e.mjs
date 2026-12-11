// End-to-End-Test gegen die Firebase-Emulatoren (Auth, Firestore, Functions).
// Start: npm run e2e
import { initializeApp } from 'firebase/app'
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signOut } from 'firebase/auth'
import { getFirestore, connectFirestoreEmulator, doc, getDoc, setDoc, updateDoc, collection, getDocs } from 'firebase/firestore'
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

console.log(failed ? `\n${failed} Test(s) fehlgeschlagen` : '\nAlle E2E-Tests bestanden')
process.exit(failed ? 1 : 0)
