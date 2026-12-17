// Belohnungs-Prüfung: Wie viele Stunden der eigenen Produktion sind die Missionsbelohnungen wert?
// Aufruf: cd functions && npx tsc -p . && cd .. && node scripts/reward-audit.cjs
// Ergebnis: Tabelle auf der Konsole und docs/belohnungs-audit.md
const fs = require('fs')
const q = require('../functions/lib/src/shared/quests.js')
const eco = require('../functions/lib/src/shared/economy.js')
const gen = require('../functions/lib/src/shared/genome.js')

/** Beispielspieler bei Kolossherz h: Förderer auf 80 % der Grenze, Gene im Mittel auf Stufe h/2. */
function production(herz) {
  const cap = herz * 3 + 2, lvl = Math.max(1, Math.round(cap * 0.8))
  const b = Object.fromEntries(eco.BUILDING_KEYS.map((k) => [k, 0]))
  Object.assign(b, { erzbohrer: lvl, kristallsieb: lvl, plasmazapfer: Math.max(0, lvl - 2), nervenzentrum: herz })
  const p = eco.baseProduction(b)
  const g = {}; for (const k of Object.keys(gen.GENES)) g[k] = Math.floor(herz / 2)
  const m = gen.productionMult(g)
  return { erz: p.erz * m, kristall: p.kristall * m, plasma: p.plasma * m }
}
const HERZ = [1, 3, 6, 9, 12]
const prod = Object.fromEntries(HERZ.map((h) => [h, production(h)]))
/** Stunden der Produktion, die diese Belohnung wert ist (nach dem knappsten Rohstoff mit Belohnung). */
function hours(r, h) {
  const p = prod[h], ks = ['erz', 'kristall', 'plasma'].filter((k) => (r[k] ?? 0) > 0)
  return ks.length ? Math.max(...ks.map((k) => r[k] / Math.max(1, p[k]))) : 0
}
const rows = q.QUESTS.map((x) => ({ id: x.id, chain: x.chain, title: x.title, r: x.reward, h: Object.fromEntries(HERZ.map((k) => [k, hours(x.reward, k)])) }))
// Orientierung: ab welchem Kolossherz ist die Mission realistisch? Einweisung 1, Rest nach Reihenfolge der Kette
const idx = { einweisung: 0, story: 0, frei: 0 }
for (const x of rows) { const n = idx[x.chain] ?? 0; idx[x.chain] = n + 1; x.base = x.chain === 'einweisung' ? (n < 6 ? 1 : 3) : Math.min(12, 1 + Math.floor(n / 3) * 1.5) }
const target = (chain) => (chain === 'einweisung' ? 2 : 4)
const nearest = (b) => HERZ.reduce((a, c) => (Math.abs(c - b) < Math.abs(a - b) ? c : a), HERZ[0])
let out = '# Belohnungs-Audit\n\nStunden der eigenen Produktion, die eine Belohnung wert ist (Beispielspieler je Kolossherz). Zielwerte: Einweisung höchstens 2 h, übrige Missionen höchstens 4 h.\n\n'
out += '| Mission | Kette | Belohnung | ' + HERZ.map((h) => `H${h}`).join(' | ') + ' | geschätzt h | Urteil |\n|---|---|---|' + HERZ.map(() => '---').join('|') + '|---|---|\n'
let flagged = 0
for (const x of rows) {
  const at = x.h[nearest(x.base)], flag = at > target(x.chain)
  if (flag) flagged++
  const rw = ['erz', 'kristall', 'plasma', 'chronit'].filter((k) => x.r[k]).map((k) => `${x.r[k]} ${k}`).join(', ') + (x.r.ships ? ' + Schiffe' : '')
  out += `| ${x.title} | ${x.chain} | ${rw} | ${HERZ.map((h) => x.h[h].toFixed(1)).join(' | ')} | ${at.toFixed(1)} | ${flag ? '**zu hoch**' : 'ok'} |\n`
}
out += `\n${flagged} von ${rows.length} Missionen liegen über dem Zielwert.\n`
fs.writeFileSync('docs/belohnungs-audit.md', out)
console.log(out.split('\n').filter((l) => l.includes('zu hoch') || l.startsWith('|---') || l.includes('Mission |')).join('\n'))
console.log(`\n${flagged} von ${rows.length} Missionen liegen über dem Zielwert.`)
console.log('Produktion/h:', JSON.stringify(Object.fromEntries(HERZ.map((h) => [h, Object.fromEntries(Object.entries(prod[h]).map(([k, v]) => [k, Math.round(v)]))]))))
