// Sammelt alle deutschen Texte für die Übersetzung ein.
//   node scripts/i18n-extract.mjs            → Bericht: wie viele Texte fehlen je Sprache
//   node scripts/i18n-extract.mjs --todo N   → schreibt fehlende Texte in Paketen zu N Stück nach test-output/i18n/
//   node scripts/i18n-extract.mjs --prune    → entfernt Einträge aus den Wörterbüchern, die im Code nicht mehr vorkommen
// Quellen:
//  - alles in $t(…), $tr(…), t(…) und tr(…) (immer)
//  - deutsch aussehende Texte in .ts-Dateien und <script>-Blöcken (Spielinhalte, Servermeldungen)
// Template-Strings werden zu Mustern: `Flugzeit ${x}` → "Flugzeit {0}".
import fs from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..')
// en und fr: Release-Pflicht (0 fehlend). es, pl, it: nur Quote, fehlende Texte fallen auf Englisch zurück.
const REQUIRED = ['en', 'fr']
const OPTIONAL = ['es', 'pl', 'it']
const LANGS = [...REQUIRED, ...OPTIONAL]
const args = process.argv.slice(2)

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { if (!['node_modules', 'lib', 'locales', 'preview'].includes(e.name)) walk(p, out) }
    else if (/\.(ts|vue)$/.test(e.name) && !/\.test\.ts$|\.d\.ts$/.test(e.name) && e.name !== 'i18n.ts') out.push(p)
  }
  return out
}

/** Liest einen String ab Position i (Anführungszeichen bei i). Liefert Text mit {n} für ${…} und das Ende. */
function readString(src, i) {
  const q = src[i]
  let j = i + 1, text = '', n = 0, dynamic = false
  const nested = []
  while (j < src.length) {
    const c = src[j]
    if (c === '\\') {
      const nx = src[j + 1]
      text += nx === 'n' ? '\n' : nx === 't' ? '\t' : nx === 'u' ? String.fromCharCode(parseInt(src.slice(j + 2, j + 6), 16)) : nx
      j += nx === 'u' ? 6 : 2; continue
    }
    if (c === q) return { text, end: j + 1, dynamic, nested }
    if (q !== '`' && c === '\n') return null
    if (q === '`' && c === '$' && src[j + 1] === '{') {
      const e = skipExpr(src, j + 2)
      nested.push(src.slice(j + 2, e - 1))
      text += `{${n++}}`; dynamic = true; j = e; continue
    }
    text += c; j++
  }
  return null
}
/** Überspringt einen ${…}-Ausdruck (mit verschachtelten Klammern und Strings), gibt die Position hinter } zurück. */
function skipExpr(src, i) {
  let depth = 1
  while (i < src.length && depth > 0) {
    const c = src[i]
    if (c === "'" || c === '"' || c === '`') { const r = readString(src, i); i = r ? r.end : i + 1; continue }
    if (c === '{') depth++
    else if (c === '}') depth--
    i++
  }
  return i
}

const looksGerman = (s) => {
  const lit = s.replace(/\{\d+\}/g, ' ').trim()
  if (!/[A-Za-zÄÖÜäöüß]{2}/.test(lit)) return false
  if (/^(https?:|mailto:|\/|\.\/|#|@)/.test(lit)) return false
  if (/^\.[\w-]+|\[data-[\w-]+|^\([a-z-]+: [a-z-]+\)$|^\d{3} \{\d\}px |\{\d\}px |^\{\d\}models\/|^gs:\/\/|^(header|body|html)\b.*[.#][\w-]+/.test(lit) && !/[äöüß]/.test(lit)) return false   // CSS-Selektoren, Media-Queries, Schriftangaben, Pfade
    if (/\b\d+px\b|rgba?\(|hsla?\(|var\(--|cubic-bezier|linear-gradient|gl_[A-Z]\w*|^[.#]?[a-z][\w-]*(\s+[.#]?[a-z][\w-]*)*$/.test(lit) && !/[äöüß]/.test(lit)) return false
  if (/^[\w$.-]+(\/[\w${}.-]+)+$/.test(s)) return false   // Pfade wie world/x/colossi
  if (/^[\w.{}$:-]+$/.test(s) && /[.{:]/.test(s)) return false   // Feldnamen wie heroes.{0}.perks
  if (!/\s/.test(lit)) {
    // Einzelwort: groß geschrieben mit Kleinbuchstaben danach (Erz, Bauen) oder mit Umlaut
    if (/[äöüßÄÖÜ]/.test(lit)) return !/[_/]/.test(lit)
    return /^[A-ZÄÖÜ][a-zäöüß]+(-[A-ZÄÖÜ]?[a-zäöüß]+)*[.!?:]?$/.test(lit)
  }
  return /[a-zäöüß]{2}/.test(lit)
}

const T_CALL = /(?:\$tr|\$t|\b(?:t|tl|tr|tt))\(\s*$/
const keys = new Map()   // Text → Fundstelle
function add(text, where) {
  const k = text.trim()
  if (!k || !/[A-Za-zÄÖÜäöüß]{2}/.test(k.replace(/\{\d+\}/g, ''))) return
  if (!keys.has(k)) keys.set(k, where)
}
const SKIP_LINE = /^\s*(import |export \* from|\/\/|\*|logger\.|console\.)|\blogger\.(info|warn|error|debug)\(|console\.(log|warn|error)\(|localStorage\.|sessionStorage\.|querySelector|\.(get|set)Item\(/

function scanCode(src, file, lineOffset, onlyCalls) {
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (c === '/' && src[i + 1] === '/') { const e = src.indexOf('\n', i); i = e < 0 ? src.length : e; continue }
    if (c === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue }
    if (c === "'" || c === '"' || c === '`') {
      const r = readString(src, i)
      if (!r) { i++; continue }
      const before = src.slice(Math.max(0, i - 8), i)
      const ls = src.lastIndexOf('\n', i) + 1, le = src.indexOf('\n', i)
      const line = src.slice(ls, le < 0 ? src.length : le)
      const inCall = T_CALL.test(before)
      const where = `${file}:${lineOffset + src.slice(0, i).split('\n').length}`
      // Aufrufe in ${…} (z. B. tl(`Herz ${n}`) innerhalb eines anderen Template-Strings)
      for (const ex of r.nested ?? []) scanCode(ex, file, lineOffset + src.slice(0, i).split('\n').length - 1, true)
      if (inCall) add(r.text, where)
      else if (!onlyCalls && !SKIP_LINE.test(line) && looksGerman(r.text)) add(r.text, where)
      i = r.end; continue
    }
    i++
  }
}

function scanVue(src, file) {
  const scripts = [...src.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
  for (const m of scripts) scanCode(m[1], file, src.slice(0, m.index).split('\n').length - 1, false)
  const tm = src.match(/<template>([\s\S]*)<\/template>/)
  if (!tm) return
  const tpl = tm[1], off = src.slice(0, tm.index).split('\n').length - 1
  // Feste Titel an Komponenten, die selbst übersetzen (TipBox)
  for (const m of tpl.matchAll(/<TipBox[^>]*?\stitle="([^"]+)"/g)) add(m[1], `${file}:${off + tpl.slice(0, m.index).split('\n').length}`)
  // In Templates nur Aufrufe von $t/$tr: Argument ab der Klammer lesen
  for (const m of tpl.matchAll(/\$tr?\(\s*/g)) {
    const i = m.index + m[0].length
    if (!"'`\"".includes(tpl[i])) continue
    // Im Attribut "…" sind die Anführungszeichen des Attributs außen, innen ' oder `
    const r = readString(tpl, i)
    if (r) add(r.text, `${file}:${off + tpl.slice(0, i).split('\n').length}`)
  }
}

const files = [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'functions', 'src'))]
for (const f of files) {
  let src = fs.readFileSync(f, 'utf8')
  // Das Changelog bleibt Deutsch
  if (f.endsWith(path.join('shared', 'community.ts'))) src = src.slice(0, src.indexOf('export const CHANGELOG'))
  const rel = path.relative(ROOT, f).replace(/\\/g, '/')
  if (f.endsWith('.vue')) scanVue(src, rel)
  else scanCode(src, rel, 0, false)
}

const locDir = path.join(ROOT, 'src', 'locales')
fs.mkdirSync(locDir, { recursive: true })
const all = [...keys.keys()].sort((a, b) => a.localeCompare(b, 'de'))
const words = all.reduce((s, k) => s + k.split(/\s+/).length, 0)
console.log(`${all.length} Texte, etwa ${words} Wörter`)
for (const l of LANGS) {
  const p = path.join(locDir, `${l}.json`)
  const dict = fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {}
  const missing = all.filter((k) => !dict[k])
  console.log(`${l}: ${all.length - missing.length} übersetzt, ${missing.length} fehlen` + (OPTIONAL.includes(l) ? ` (Quote ${Math.round(((all.length - missing.length) / Math.max(1, all.length)) * 100)} %, optional)` : ''))
  if (args.includes('--prune')) {
    const keep = Object.fromEntries(Object.entries(dict).filter(([k]) => keys.has(k)))
    fs.writeFileSync(p, JSON.stringify(keep, null, 1) + '\n')
    console.log(`${l}: ${Object.keys(dict).length - Object.keys(keep).length} veraltete Einträge entfernt`)
  }
  const ti = args.indexOf('--todo')
  if (ti >= 0 && (REQUIRED.includes(l) || args.includes('--all-langs'))) {
    const size = Number(args[ti + 1] || 300)
    const dir = path.join(ROOT, 'test-output', 'i18n')
    fs.mkdirSync(dir, { recursive: true })
    for (const f of fs.readdirSync(dir)) if (f.startsWith(`todo-${l}-`)) fs.unlinkSync(path.join(dir, f))
    for (let i = 0, n = 1; i < missing.length; i += size, n++) {
      const chunk = Object.fromEntries(missing.slice(i, i + size).map((k) => [k, keys.get(k)]))
      fs.writeFileSync(path.join(dir, `todo-${l}-${String(n).padStart(2, '0')}.json`), JSON.stringify(chunk, null, 1) + '\n')
    }
  }
}
if (args.includes('--list')) fs.writeFileSync(path.join(ROOT, 'test-output', 'i18n-keys.txt'), all.map((k) => `${keys.get(k)}\t${k.replace(/\n/g, '\\n')}`).join('\n'))
