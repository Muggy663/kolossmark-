// Übernimmt fertige Übersetzungen aus test-output/i18n/done-<lang>-*.json in src/locales/<lang>.json.
// Prüft dabei: Platzhalter {0} {1} … gleich, erlaubte Tags gleich, nichts leer. Fehlerhafte Einträge werden gemeldet und nicht übernommen.
import fs from 'node:fs'
import { normalize } from './i18n-lint-core.mjs'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..')
const dir = path.join(ROOT, 'test-output', 'i18n')
const ph = (s) => (s.match(/\{\d+\}/g) ?? []).sort().join(',')
const tags = (s) => (s.match(/<\/?(b|strong|i|em|small|br)\s*\/?>/g) ?? []).map((x) => x.replace(/\s|\//g, '')).sort().join(',')
let bad = 0
for (const l of ['en', 'fr', 'es', 'pl', 'it']) {
  const p = path.join(ROOT, 'src', 'locales', `${l}.json`)
  const dict = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}
  let added = 0
  for (const f of fs.readdirSync(dir).filter((x) => x.startsWith(`done-${l}-`) && x.endsWith('.json')).sort()) {
    let part
    try { part = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) } catch (e) { console.log(`✗ ${f}: kein gültiges JSON (${e.message})`); bad++; continue }
    for (const [k, v] of Object.entries(part)) {
      if (typeof v !== 'string' || !v.trim()) { console.log(`✗ ${f}: leer: ${k.slice(0, 60)}`); bad++; continue }
      if (ph(k) !== ph(v)) { console.log(`✗ ${f}: Platzhalter ${ph(k)} ≠ ${ph(v)}: ${k.slice(0, 60)}`); bad++; continue }
      if (tags(k) !== tags(v)) { console.log(`✗ ${f}: Tags passen nicht: ${k.slice(0, 60)}`); bad++; continue }
      // Bestehende Einträge bleiben (spätere Korrekturen an den Wörterbüchern nicht von alten done-Dateien überschreiben); mit --overwrite doch.
      if (k in dict && !process.argv.includes('--overwrite')) continue
      const nv = normalize(l, k, v)
      if (dict[k] !== nv) { dict[k] = nv; added++ }
    }
  }
  const sorted = Object.fromEntries(Object.entries(dict).sort(([a], [b]) => a.localeCompare(b, 'de')))
  // Hinweis: Reihenfolge wie bisher nach localeCompare; danach `node scripts/i18n-lint.mjs` laufen lassen.
  fs.mkdirSync(path.dirname(p), { recursive: true })
  fs.writeFileSync(p, JSON.stringify(sorted, null, 1) + '\n')
  console.log(`${l}: ${added} neu oder geändert, ${Object.keys(sorted).length} insgesamt`)
}
console.log(bad ? `${bad} Einträge abgelehnt` : 'alles gültig')
