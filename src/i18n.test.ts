import { describe, it, expect } from 'vitest'
import { t, rich, lang, __setDict } from './i18n'

describe('Übersetzung', () => {
  __setDict('en', {
    'Bauen': 'Build',
    'Erz': 'Ore',
    'Kristall': 'Crystal',
    'Flugzeit {0}': 'Flight time {0}',
    '{0} von {1} Siegen': '{1} wins needed, {0} done',
    'Es fehlen: {0}': 'Missing: {0}',
    '{0} Erz': '{0} ore',
    'Stufe {0}': 'Level {0}',
    'Hallo{0} · {1} Erz': 'Hello{0} · {1} ore',
  })
  it('lässt Deutsch unverändert', () => {
    lang.value = 'de'
    expect(t('Bauen')).toBe('Bauen')
  })
  it('übersetzt genaue Treffer und behält Leerraum', () => {
    lang.value = 'en'
    expect(t('Bauen')).toBe('Build')
    expect(t(' Bauen ')).toBe(' Build ')
  })
  it('übersetzt Muster und tauscht Platzhalter', () => {
    lang.value = 'en'
    expect(t('Flugzeit 3m 20s')).toBe('Flight time 3m 20s')
    expect(t('2 von 5 Siegen')).toBe('5 wins needed, 2 done')
  })
  it('übersetzt eingesetzte Teile mit', () => {
    lang.value = 'en'
    expect(t('Es fehlen: 300 Erz')).toBe('Missing: 300 ore')
  })
  it('schreibt deutsche Zahlen in eingesetzten Teilen um', () => {
    lang.value = 'en'
    expect(t('Es fehlen: 1.200 Erz')).toBe('Missing: 1,200 ore')
    expect(t('Stufe 12')).toBe('Level 12')
    expect(t('Es fehlen: 1,091 Erz')).toBe('Missing: 1,091 ore')
    expect(t('Es fehlen: 1,5 Erz')).toBe('Missing: 1.5 ore')
  })
  it('übersetzt zusammengesetzte Texte abschnittsweise', () => {
    lang.value = 'en'
    expect(t('300 Erz · Bauen')).toBe('300 ore · Build')
    expect(t('✴ Bauen')).toBe('✴ Build')
  })
  it('erlaubt leere Platzhalter', () => {
    lang.value = 'en'
    expect(t('Hallo · 5 Erz')).toBe('Hello · 5 ore')
    expect(t('Hallo (Herde) · 5 Erz')).toBe('Hello (Herde) · 5 ore')
  })
  it('fällt bei unbekannten Texten auf Deutsch zurück', () => {
    lang.value = 'en'
    expect(t('Völlig unbekannt')).toBe('Völlig unbekannt')
    expect(t(null)).toBe('')
  })
  it('schreibt mehrere Zahlen und lässt Versionsnummern in Ruhe', () => {
    lang.value = 'en'
    expect(t('Es fehlen: 1.200 / 3.400')).toBe('Missing: 1,200 / 3,400')
    expect(t('Es fehlen: 0.102')).toBe('Missing: 0.102')
    expect(t('Es fehlen: 1.234.567')).toBe('Missing: 1,234,567')
    lang.value = 'fr'
    __setDict('fr', { 'Es fehlen: {0}': 'Il manque : {0}' })
    expect(t('Es fehlen: 1.200 / 3,5')).toBe('Il manque : 1\u202f200 / 3,5')
  })
  it('rich() lässt nur einfache Auszeichnung zu', () => {
    expect(rich('<b>fett</b> <img src=x onerror=alert(1)> <br>')).toBe('<b>fett</b> &lt;img src=x onerror=alert(1)&gt; <br>')
  })
})

describe('Wörterbücher en/fr', () => {
  it('bestehen die Kernprüfungen (Platzhalter, Tags, deutsche Reste, Glossar, Zahlen, Symbole)', async () => {
    const dir = '../scripts/'
    const core = await import(/* @vite-ignore */ `${dir}i18n-lint-core.mjs`)
    const en = (await import('./locales/en.json')).default as Record<string, string>
    const fr = (await import('./locales/fr.json')).default as Record<string, string>
    const found = core.lint(en, fr) as { check: string; lang: string; key: string; msg: string }[]
    const hard = found.filter((x) => ['leer', 'platzhalter', 'tags', 'deutsch', 'glossar', 'zahlen', 'symbole'].includes(x.check))
    expect(hard.map((x) => `${x.check}/${x.lang}: ${x.key.slice(0, 60)} (${x.msg})`)).toEqual([])
  })
  it('haben dieselben Schlüssel', async () => {
    const en = (await import('./locales/en.json')).default as Record<string, string>
    const fr = (await import('./locales/fr.json')).default as Record<string, string>
    expect(Object.keys(fr).filter((k) => !(k in en))).toEqual([])
    expect(Object.keys(en).filter((k) => !(k in fr))).toEqual([])
  })
})
