// Prüft ein Übersetzungspaket, ohne etwas zu übernehmen: node scripts/i18n-check.mjs 03
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..')
const dir = path.join(ROOT, 'test-output', 'i18n')
const n = String(process.argv[2] ?? '').padStart(2, '0')
const ph = (s) => (s.match(/\{\d+\}/g) ?? []).sort().join(',')
const tags = (s) => (s.match(/<\/?(b|strong|i|em|small|br)\s*\/?>/g) ?? []).map((x) => x.replace(/\s|\//g, '')).sort().join(',')
let bad = 0
for (const l of ['en', 'fr', 'es', 'pl', 'it']) {
  // Pakete gibt es je Sprache; fehlt todo-<lang>-NN.json (z. B. für es/pl/it), wird die Sprache übersprungen
  if (!fs.existsSync(path.join(dir, `todo-${l}-${n}.json`))) { console.log(`${l}: kein Paket ${n}, übersprungen`); continue }
  const todo = JSON.parse(fs.readFileSync(path.join(dir, `todo-${l}-${n}.json`), 'utf8'))
  const fp = path.join(dir, `done-${l}-${n}.json`)
  if (!fs.existsSync(fp)) { console.log(`${l}: Datei fehlt: ${fp}`); bad++; continue }
  let done
  try { done = JSON.parse(fs.readFileSync(fp, 'utf8')) } catch (e) { console.log(`${l}: kein gültiges JSON: ${e.message}`); bad++; continue }
  const missing = Object.keys(todo).filter((k) => !(k in done))
  const extra = Object.keys(done).filter((k) => !(k in todo))
  for (const k of missing) { console.log(`${l}: fehlt: ${JSON.stringify(k).slice(0, 90)}`); bad++ }
  for (const k of extra) { console.log(`${l}: Schlüssel nicht im Paket (Tippfehler im deutschen Schlüssel?): ${JSON.stringify(k).slice(0, 90)}`); bad++ }
  for (const [k, v] of Object.entries(done)) {
    if (typeof v !== 'string' || !v.trim()) { console.log(`${l}: leer: ${k.slice(0, 70)}`); bad++ }
    else if (ph(k) !== ph(v)) { console.log(`${l}: Platzhalter ${ph(k)} ≠ ${ph(v)}: ${k.slice(0, 70)}`); bad++ }
    else if (tags(k) !== tags(v)) { console.log(`${l}: Tags passen nicht: ${k.slice(0, 70)}`); bad++ }
  }
  console.log(`${l}: ${Object.keys(done).length}/${Object.keys(todo).length} Einträge`)
}
console.log(bad ? `${bad} Probleme` : 'Paket ist vollständig und gültig')
process.exit(bad ? 1 : 0)
