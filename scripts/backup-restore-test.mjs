// Wiederherstellungstest für die Wipe-Sicherung (NDJSON aus functions/src/wipe.ts).
// Liest einen heruntergeladenen Sicherungsordner, importiert ihn in den Firestore-EMULATOR und prüft Stichproben.
// Schreibt NIE gegen Produktion: Ohne FIRESTORE_EMULATOR_HOST bricht das Skript ab.
//
//   Ordner prüfen:  firebase emulators:exec --only firestore "node scripts/backup-restore-test.mjs <ordner>"
//   Trockenprobe:   firebase emulators:exec --only firestore "node scripts/backup-restore-test.mjs --selftest"
//   Optionen:       --samples N (Stichproben je Sammlung, Standard 5)
// Sicherung holen (nur lesen): gsutil -m cp -r gs://kolossmark.firebasestorage.app/backups/wipe-2026-12-31 test-output/backup
import { createRequire } from 'node:module'
import { createReadStream, existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync, mkdtempSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const requireFn = createRequire(new URL('../functions/package.json', import.meta.url))
const { initializeApp } = requireFn('firebase-admin/app')
const { getFirestore, Timestamp, GeoPoint } = requireFn('firebase-admin/firestore')

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.error('Abbruch: FIRESTORE_EMULATOR_HOST fehlt. Dieses Skript schreibt nur in den Emulator (firebase emulators:exec --only firestore "node scripts/backup-restore-test.mjs …").')
  process.exit(2)
}
const args = process.argv.slice(2)
const selftest = args.includes('--selftest')
const si = args.indexOf('--samples')
const SAMPLES = si >= 0 ? Math.max(1, Number(args[si + 1]) || 5) : 5
let dir = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--samples')

// ── Trockenprobe: kleine künstliche Sicherung im gleichen Format
if (selftest) {
  dir = mkdtempSync(join(tmpdir(), 'km-backup-'))
  const w = (name, rows) => writeFileSync(join(dir, name), rows.map((r) => JSON.stringify(r)).join('\n') + '\n')
  w('players.ndjson', [1, 2, 3].map((i) => ({ path: `players/u${i}`, data: { name: `P${i}`, buildings: { nervenzentrum: i }, res: { erz: 100 * i }, lastUpdate: { __ts: 1_700_000_000_000 + i } } })))
  w('names.ndjson', [1, 2, 3].map((i) => ({ path: `names/p${i}`, data: { uid: `u${i}` } })))
  w('world__colossi.ndjson', [1, 2, 3].map((i) => ({ path: `world/seraph7/colossi/u${i}`, data: { name: `K${i}`, owner: `P${i}`, pos: { __geo: [1, 2] } } })))
  w('herds__messages.ndjson', [{ path: 'herds/h1/messages/m1', data: { text: 'Hallo', createdAt: { __ts: 1_700_000_000_000 } } }])
  writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ kind: 'kolossmark-wipe-backup', createdAt: Date.now(), counts: { players: 3, names: 3, 'world/colossi': 3, 'herds/messages': 1 } }))
  console.log(`Trockenprobe mit künstlicher Sicherung in ${dir}`)
}
if (!dir || !existsSync(dir)) { console.error('Aufruf: node scripts/backup-restore-test.mjs <sicherungsordner> | --selftest'); process.exit(2) }

const db = (initializeApp({ projectId: 'kolossmark-restore-test' }), getFirestore())
const fails = []
const ok = (c, m) => { console.log(`${c ? '✓' : '✗'} ${m}`); if (!c) fails.push(m) }

/** Marker aus dem Sicherungsformat zurück in Firestore-Typen. */
function de(v) {
  if (v === null || typeof v !== 'object') return v
  if (Array.isArray(v)) return v.map(de)
  const k = Object.keys(v)
  if (k.length === 1 && k[0] === '__ts') return Timestamp.fromMillis(v.__ts)
  if (k.length === 1 && k[0] === '__geo') return new GeoPoint(v.__geo[0], v.__geo[1])
  if (k.length === 1 && k[0] === '__ref') return db.doc(v.__ref)
  if (k.length === 1 && k[0] === '__bytes') return Buffer.from(v.__bytes, 'base64')
  return Object.fromEntries(k.map((x) => [x, de(v[x])]))
}
const manifestPath = join(dir, 'manifest.json')
ok(existsSync(manifestPath), 'manifest.json vorhanden')
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { counts: {} }
const files = readdirSync(dir).filter((f) => f.endsWith('.ndjson'))
ok(files.length > 0, `${files.length} Sicherungsdateien gefunden`)

const counts = {}, samples = {}
let bad = 0
for (const f of files) {
  const pattern = f.replace(/\.ndjson$/, '').replace(/__/g, '/')
  const rl = createInterface({ input: createReadStream(join(dir, f), { encoding: 'utf8' }), crlfDelay: Infinity })
  let batch = db.batch(), n = 0
  for await (const line of rl) {
    if (!line.trim()) continue
    let row
    try { row = JSON.parse(line) } catch { bad++; continue }
    if (typeof row?.path !== 'string' || row.path.split('/').length % 2 !== 0 || typeof row.data !== 'object') { bad++; continue }
    batch.set(db.doc(row.path), de(row.data))
    counts[pattern] = (counts[pattern] ?? 0) + 1
    // gleichmäßig verteilte Stichproben: die ersten SAMPLES Dokumente je Sammlung
    if ((samples[pattern] ??= []).length < SAMPLES) samples[pattern].push({ path: row.path, data: de(row.data) })
    if (++n % 400 === 0) { await batch.commit(); batch = db.batch() }
  }
  if (n % 400) await batch.commit()
}
ok(bad === 0, `Alle Zeilen lesbar (${bad} fehlerhaft)`)

// 1) Anzahl je Sammlung wie im Manifest
for (const [k, want] of Object.entries(manifest.counts ?? {})) ok((counts[k] ?? 0) === want, `Anzahl ${k}: ${counts[k] ?? 0} von ${want}`)
// 2) Zurückgelesene Dokumente stimmen mit der Datei überein
const same = (a, b) => JSON.stringify(a, (_, v) => (v instanceof Timestamp ? { t: v.toMillis() } : v?.latitude !== undefined && v?.longitude !== undefined ? { g: [v.latitude, v.longitude] } : v?.path && v?.firestore ? { r: v.path } : v)) === JSON.stringify(b, (_, v) => (v instanceof Timestamp ? { t: v.toMillis() } : v?.latitude !== undefined && v?.longitude !== undefined ? { g: [v.latitude, v.longitude] } : v?.path && v?.firestore ? { r: v.path } : v))
for (const [p, list] of Object.entries(samples)) {
  let good = 0
  for (const s of list) { const g = await db.doc(s.path).get(); if (g.exists && same(g.data(), s.data)) good++ }
  ok(good === list.length, `Stichprobe ${p}: ${good}/${list.length} Dokumente identisch`)
}
// 3) Fachliche Plausibilität
for (const s of samples.players ?? []) ok(!!s.data.name && !!s.data.buildings && !!s.data.res, `Spieler ${s.path.split('/')[1].slice(0, 6)}…: Name, Gebäude, Rohstoffe vorhanden`)
const names = samples.names ?? []
for (const s of names.slice(0, 3)) {
  const pl = await db.doc(`players/${s.data.uid}`).get()
  if (counts.players) ok(pl.exists, `Namensreservierung ${s.path.split('/')[1]} zeigt auf einen vorhandenen Spieler`)
}
const cols = samples['world/colossi'] ?? []
for (const s of cols.slice(0, 3)) ok(!!s.data.name, `Koloss ${s.path.split('/').pop().slice(0, 6)}…: Name vorhanden`)

console.log(fails.length ? `\n${fails.length} Prüfung(en) fehlgeschlagen` : '\nWiederherstellungstest ohne Befund')
process.exit(fails.length ? 1 : 0)
