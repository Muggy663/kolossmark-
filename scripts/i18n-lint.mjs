// Prüft src/locales/en.json und fr.json: node scripts/i18n-lint.mjs [--all] [--check=glossar]
// Ausgabe: Zusammenfassung je Prüfung, mit --all alle Funde.
import fs from 'node:fs'
import path from 'node:path'
import { lint } from './i18n-lint-core.mjs'
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..')
const rd = (l) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'locales', `${l}.json`), 'utf8'))
const only = (process.argv.find((a) => a.startsWith('--check=')) ?? '').slice(8)
const all = process.argv.includes('--all') || !!only
let res = lint(rd('en'), rd('fr'))
if (only) res = res.filter((r) => r.check === only)
const by = {}
for (const r of res) (by[`${r.check}/${r.lang}`] ??= []).push(r)
for (const [k, list] of Object.entries(by).sort()) {
  console.log(`${k}: ${list.length}`)
  if (all) for (const r of list.slice(0, Number(process.env.LINT_MAX ?? 400))) console.log(`   ${JSON.stringify(r.key.slice(0, 80))}  → ${r.msg}`)
}
console.log(res.length ? `${res.length} Funde` : 'Keine Funde')
process.exit(res.length ? 1 : 0)
