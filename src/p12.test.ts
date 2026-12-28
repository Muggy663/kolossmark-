import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest'
import { nextTick } from 'vue'
import { t, lang, __setDict, LANGS, isLang, detectLang, intlLocale } from './i18n'

describe('p12: neue Sprachen und Rückfall', () => {
  afterEach(() => { lang.value = 'de' })
  it('kennt es, pl, it', () => {
    expect(LANGS.map((l) => l.key)).toEqual(['de', 'en', 'fr', 'es', 'pl', 'it'])
    expect(LANGS.find((l) => l.key === 'es')?.label).toBe('Español')
    expect(LANGS.find((l) => l.key === 'pl')?.label).toBe('Polski')
    expect(LANGS.find((l) => l.key === 'it')?.label).toBe('Italiano')
    expect(isLang('pl')).toBe(true)
    expect(isLang('xx')).toBe(false)
  })
  it('Gerätesprache wird erkannt', () => {
    vi.stubGlobal('navigator', { languages: ['pl-PL', 'en'], language: 'pl-PL' })
    expect(detectLang()).toBe('pl')
    vi.stubGlobal('navigator', { languages: ['it-IT'], language: 'it-IT' })
    expect(detectLang()).toBe('it')
    vi.stubGlobal('navigator', { languages: ['ja-JP'], language: 'ja-JP' })
    expect(detectLang()).toBe('en')
    vi.unstubAllGlobals()
  })
  it('Zahlenformat je Sprache', () => {
    lang.value = 'pl'; expect(intlLocale()).toBe('pl-PL')
    lang.value = 'es'; expect(intlLocale()).toBe('es-ES')
    lang.value = 'it'; expect(intlLocale()).toBe('it-IT')
    lang.value = 'de'; expect(intlLocale()).toBe('de-DE')
  })
  it('fehlender Schlüssel: Landessprache → Englisch → Deutsch', () => {
    __setDict('en', { 'Bauen': 'Build', 'Erz': 'Ore' })
    __setDict('es', { 'Bauen': 'Construir' })
    lang.value = 'es'
    expect(t('Bauen')).toBe('Construir')       // eigene Übersetzung
    expect(t('Erz')).toBe('Ore')               // fehlt in es: Englisch
    expect(t('Nur Deutsch vorhanden')).toBe('Nur Deutsch vorhanden')   // fehlt überall: Deutsch
  })
  it('leeres Wörterbuch (pl, it) fällt auf Englisch zurück', () => {
    __setDict('en', { 'Flugzeit {0}': 'Flight time {0}' })
    __setDict('pl', {})
    lang.value = 'pl'
    expect(t('Flugzeit 5 min')).toBe('Flight time 5 min')
    __setDict('it', {})
    lang.value = 'it'
    expect(t('Flugzeit 7 min')).toBe('Flight time 7 min')
  })
  it('en und fr fallen nicht auf Englisch zurück', () => {
    __setDict('en', { 'Erz': 'Ore' })
    __setDict('fr', {})
    lang.value = 'fr'
    expect(t('Erz')).toBe('Erz')
  })
  it('Zahlen in Mustern: Polnisch mit geschütztem Leerzeichen, Spanisch wie Deutsch', () => {
    __setDict('pl', { '{0} Erz': '{0} rudy' })
    lang.value = 'pl'
    expect(t('1.200 Erz')).toBe('1\u00a0200 rudy')
    __setDict('es', { '{0} Erz': '{0} mineral' })
    lang.value = 'es'
    expect(t('1.200 Erz')).toBe('1.200 mineral')
  })
})

describe('p12: prefs-Klassen auf <html>', () => {
  const classes = new Set<string>()
  const fakeHtml = { classList: { toggle: (c: string, on?: boolean) => { if (on) classes.add(c); else classes.delete(c); return !!on } } }
  beforeAll(() => {
    vi.stubGlobal('document', { documentElement: fakeHtml })
  })
  it('setzt und entfernt die Klassen', async () => {
    const prefs = await import('./prefs')
    prefs.bigText.value = false; prefs.highContrast.value = false; prefs.lessMotion.value = false; prefs.oneHand.value = false; prefs.perfLevel.value = 'ausgewogen'
    prefs.applyPrefClasses()
    expect(classes.has('km-bigtext')).toBe(false)
    expect(classes.has('km-perf-ausgewogen')).toBe(true)
    prefs.bigText.value = true; prefs.highContrast.value = true; prefs.lessMotion.value = true; prefs.oneHand.value = true; prefs.perfLevel.value = 'sparsam'
    await nextTick()
    for (const c of ['km-bigtext', 'km-contrast', 'km-lessmotion', 'km-onehand', 'km-perf-sparsam']) expect(classes.has(c), c).toBe(true)
    expect(classes.has('km-perf-ausgewogen')).toBe(false)
    prefs.bigText.value = false; prefs.perfLevel.value = 'hoch'
    await nextTick()
    expect(classes.has('km-bigtext')).toBe(false)
    expect(classes.has('km-perf-hoch')).toBe(true)
    expect(classes.has('km-perf-sparsam')).toBe(false)
  })
})
