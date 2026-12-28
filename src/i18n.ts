// Mehrsprachigkeit: Deutsch ist die Quellsprache und zugleich der Schlüssel.
//  - t('Bauen') → 'Build' (genauer Treffer im Wörterbuch)
//  - t(`Flugzeit ${x}`) → Muster 'Flugzeit {0}' → 'Flight time {0}'. Eingesetzte Teile werden selbst wieder übersetzt.
//  - Fehlt eine Übersetzung, bleibt der deutsche Text stehen (nichts geht kaputt).
// Wörterbücher liegen in src/locales/<lang>.json und werden erst bei Bedarf geladen.
// Neue Texte sammelt `node scripts/i18n-extract.mjs` ein.
import { ref, type Ref } from 'vue'

export type Lang = 'de' | 'en' | 'fr' | 'es' | 'pl' | 'it'
export const LANGS: { key: Lang; label: string; short: string }[] = [
  { key: 'de', label: 'Deutsch', short: 'DE' },
  { key: 'en', label: 'English', short: 'EN' },
  { key: 'fr', label: 'Français', short: 'FR' },
  { key: 'es', label: 'Español', short: 'ES' },
  { key: 'pl', label: 'Polski', short: 'PL' },
  { key: 'it', label: 'Italiano', short: 'IT' },
]
const STORE = 'km-lang'
export const isLang = (x: unknown): x is Lang => typeof x === 'string' && LANGS.some((l) => l.key === x)
/** Sprachen mit vollständigem Wörterbuch (Release-Pflicht). Die übrigen fallen bei fehlenden Texten auf Englisch zurück. */
const FULL: Lang[] = ['de', 'en', 'fr']

/** Gespeicherte Wahl, sonst Sprache des Geräts (eine der unterstützten, sonst Englisch). */
export function detectLang(): Lang {
  try {
    const s = localStorage.getItem(STORE)
    if (isLang(s)) return s
  } catch { /* privater Modus */ }
  const list = typeof navigator !== 'undefined' ? (navigator.languages?.length ? navigator.languages : [navigator.language]) : []
  for (const l of list) {
    const p = (l || '').slice(0, 2).toLowerCase()
    if (isLang(p)) return p
  }
  return list.length ? 'en' : 'de'
}

export const lang: Ref<Lang> = ref<Lang>('de')
/** Steigt, sobald ein Wörterbuch geladen ist (damit alle t()-Aufrufe neu rendern). */
const version = ref(0)

interface Pattern { re: RegExp; out: string; order: number[] }
interface Dict { exact: Map<string, string>; patterns: Pattern[] }
const dicts: Partial<Record<Lang, Dict>> = {}
const cache = new Map<string, string>()
/** Texte ohne Übersetzung (nur zur Kontrolle im UI-Test: window.__i18nMiss). */
const misses = new Set<string>()

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function compile(raw: Record<string, string>): Dict {
  const exact = new Map<string, string>()
  const patterns: (Pattern & { lit: number })[] = []
  for (const [k, v] of Object.entries(raw)) {
    if (!v) continue
    if (!/\{\d+\}/.test(k)) { exact.set(k, v); continue }
    const order: number[] = []
    const parts = k.split(/\{(\d+)\}/)
    let src = '^'
    for (let i = 0; i < parts.length; i++) {
      // Platzhalter dürfen auch leer sein (z. B. optionale Zusätze wie „ (davon 2 vom Chor)“)
      if (i % 2) { order.push(Number(parts[i])); src += '([\\s\\S]*?)' } else src += esc(parts[i])
    }
    const lit = k.replace(/\{\d+\}/g, '')
    if (!/[A-Za-zÄÖÜäöüß]{2}/.test(lit)) continue   // reine Platzhalter-Muster würden alles treffen
    patterns.push({ re: new RegExp(src + '$'), out: v, order, lit: lit.length })
  }
  // Spezifische Muster (mehr fester Text) zuerst
  patterns.sort((a, b) => b.lit - a.lit)
  return { exact, patterns }
}

/** Polnisch braucht die latin-ext-Schnitte (ą ć ę ł ń ó ś ź ż); sie werden nur dort nachgeladen. */
const fontsDone = new Set<Lang>()
async function loadFonts(l: Lang) {
  if (l !== 'pl' || fontsDone.has(l)) return
  fontsDone.add(l)
  try {
    await Promise.all([
      import('@fontsource/inter/latin-ext-400.css'), import('@fontsource/inter/latin-ext-500.css'),
      import('@fontsource/inter/latin-ext-600.css'), import('@fontsource/inter/latin-ext-700.css'),
      import('@fontsource/space-grotesk/latin-ext-500.css'), import('@fontsource/space-grotesk/latin-ext-600.css'),
      import('@fontsource/space-grotesk/latin-ext-700.css'),
    ])
  } catch { /* offline: Systemschrift springt ein */ }
}

async function load(l: Lang) {
  if (l === 'de') return
  // Rückfall-Sprache Englisch wird für es/pl/it mitgeladen
  if (!FULL.includes(l)) await load('en')
  void loadFonts(l)
  if (dicts[l]) return
  const mods = import.meta.glob<{ default: Record<string, string> }>('./locales/*.json')
  const m = mods[`./locales/${l}.json`]
  if (!m) return
  dicts[l] = compile((await m()).default)
  cache.clear()
  version.value++
}

let switchId = 0
export async function setLang(l: Lang) {
  const id = ++switchId
  try { await load(l) } catch { return }   // Wörterbuch nicht ladbar (offline): Sprache bleibt
  if (id !== switchId) return
  try { localStorage.setItem(STORE, l) } catch { /* egal */ }
  lang.value = l
  cache.clear()
  if (typeof document !== 'undefined') document.documentElement.lang = l
}
export async function initI18n() {
  const l = detectLang()
  lang.value = l
  if (typeof document !== 'undefined') document.documentElement.lang = l
  await load(l)
}

function lookup(d: Dict, s: string, depth: number): string | null {
  const e = d.exact.get(s)
  if (e != null) return e
  if (depth > 3 || s.length > 600) return null
  for (const p of d.patterns) {
    const m = p.re.exec(s)
    if (!m) continue
    // Platzhalter: {0} im Ziel bekommt den Wert, der im deutschen Text an Stelle {0} stand
    const val: Record<number, string> = {}
    p.order.forEach((idx, i) => { val[idx] = translatePart(d, m[i + 1], depth + 1) })
    return p.out.replace(/\{(\d+)\}/g, (_, n) => val[Number(n)] ?? '')
  }
  // Rückfall für zusammengesetzte Texte: „300 Erz · 150 Kristall“ abschnittsweise, „✴ Sternensplitter“ ohne Symbol
  if (s.includes(' · ')) {
    const parts = s.split(' · ')
    const out = parts.map((x) => translatePart(d, x, depth + 1))
    if (out.some((x, i) => x !== parts[i])) return out.join(' · ')
  }
  const pre = /^([^A-Za-zÄÖÜäöüß0-9]+)([\s\S]*[A-Za-zÄÖÜäöüß][\s\S]*)$/.exec(s)
  if (pre) {
    const rest = lookup(d, pre[2], depth + 1)
    if (rest != null) return pre[1] + rest
  }
  return null
}
const NUM_GROUP: Record<Lang, string> = { de: '.', en: ',', fr: '\u202f', es: '.', pl: '\u00a0', it: '.' }
/** Mehrere Zahlen in einem Text ohne Wörter („1.200 / 3.400“, „+1.500 – 2.000“) einzeln umschreiben. */
function localNums(s: string): string {
  if (lang.value === 'de') return s
  const one = localNum(s)
  if (one !== s) return one
  return s.replace(/(?<![\d.,])\d{1,3}(?:\.\d{3})+(?:,\d+)?(?![\d.])|(?<![\d.,])\d+,\d{1,2}(?![\d,])/g, (x) => localNum(x))
}
/** Deutsch formatierte Zahl (1.234 oder 1.234,5) in das Format der Zielsprache umschreiben. */
function localNum(s: string): string {
  const m = /^([+−-]?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?$/.exec(s)
  if (!m || (!m[2].includes('.') && m[3] == null)) return s
  // „0.102“ ist eine Versionsnummer, keine Tausendergruppe (deutsche Zahlen beginnen nie mit 0.)
  if (m[2].includes('.') && m[2].startsWith('0')) return s
  // „1,091“ ohne Punkt ist schon englisch gruppiert (fmt() formatiert bereits in der Zielsprache)
  if (!m[2].includes('.') && m[3]?.length === 3) return s
  const int = m[2].replace(/\./g, '')
  const grp = NUM_GROUP[lang.value]
  const dec = lang.value === 'en' ? '.' : ','
  return m[1] + int.replace(/\B(?=(\d{3})+(?!\d))/g, grp) + (m[3] != null ? dec + m[3] : '')
}
function translatePart(d: Dict, s: string, depth: number): string {
  if (!/[A-Za-zÄÖÜäöüß]{2}/.test(s)) { const lead = s.match(/^\s*/)![0], tail = s.match(/\s*$/)![0]; return lead + localNums(s.trim()) + tail }
  const lead = s.match(/^\s*/)![0], tail = s.match(/\s*$/)![0]
  const core = s.slice(lead.length, s.length - tail.length)
  return lead + (lookup(d, core, depth) ?? core) + tail
}

/** Übersetzt einen deutschen Text in die aktuelle Sprache. Leere Werte und Deutsch bleiben, wie sie sind. */
export function t(s: string | null | undefined): string {
  void version.value
  const l = lang.value
  if (s == null) return ''
  if (l === 'de' || !s) return s
  const d = dicts[l]
  if (!d) return s
  const hit = cache.get(s)
  if (hit != null) return hit
  const lead = s.match(/^\s*/)![0], tail = s.match(/\s*$/)![0]
  const core = s.slice(lead.length, s.length - tail.length)
  let found = lookup(d, core, 0)
  // Rückfall: fehlt der Text in es/pl/it, kommt die englische Fassung (dann erst Deutsch)
  if (found == null && !FULL.includes(l) && dicts.en) found = lookup(dicts.en, core, 0)
  if (found == null && core && /[A-Za-zÄÖÜäöüß]{2}/.test(core)) { misses.add(core); if (misses.size > 2000) misses.clear() }
  const out = found == null ? s : lead + found + tail
  if (cache.size > 4000) cache.clear()
  cache.set(s, out)
  return out
}

/** Sicherer Rich-Text für v-html: alles wird maskiert, nur <b>, <strong>, <i>, <em>, <small>, <br> bleiben erlaubt. */
export function rich(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
    .replace(/&lt;(\/?)(b|strong|i|em|small)&gt;/g, '<$1$2>').replace(/&lt;br ?\/?&gt;/g, '<br>')
}
/** t() und rich() in einem. */
export const tr = (s: string) => rich(t(s))

/** Nur für Tests: Wörterbuch direkt setzen. */
export function __setDict(l: Lang, raw: Record<string, string>) { dicts[l] = compile(raw); cache.clear(); version.value++ }

/** Sprachcode für Intl (Zahlen, Uhrzeiten). */
const INTL: Record<Lang, string> = { de: 'de-DE', en: 'en-GB', fr: 'fr-FR', es: 'es-ES', pl: 'pl-PL', it: 'it-IT' }
export const intlLocale = () => INTL[lang.value]

if (typeof window !== 'undefined') (window as unknown as { __i18nMiss: () => string[] }).__i18nMiss = () => [...misses]
