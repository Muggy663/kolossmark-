import { describe, it, expect } from 'vitest'
import { CAST } from './shared/storyCast'
import { PROFILES, NARRATOR_ID, castIdFor, pickVoice, profileFor, splitSentences, cleanForSpeech, utteranceParams, voiceGender, SpeechQueue, estimateMs, langMatches } from './p4voices'

describe('Stimmprofile', () => {
  it('jede Figur aus CAST hat ein Profil', () => {
    for (const c of CAST) expect(PROFILES[c.id], c.id).toBeTruthy()
    expect(PROFILES[NARRATOR_ID]).toBeTruthy()
  })
  it('Uralte sind tief und langsam', () => {
    for (const id of ['vhaal', 'korthal', 'ysra']) { expect(PROFILES[id].pitch).toBeLessThan(0.6); expect(PROFILES[id].rate).toBeLessThan(0.8) }
  })
  it('Namen werden zugeordnet', () => {
    expect(castIdFor('Iria Calvane', CAST)).toBe('iria')
    expect(castIdFor('Kor’thal', CAST)).toBe('korthal')
    expect(castIdFor('Admiral Karn', CAST)).toBe('karn')
    expect(castIdFor('Hael Verran', CAST)).toBe('verran')
    expect(castIdFor('Zahn', CAST)).toBe('zahn')
    expect(castIdFor('Erzähler', CAST)).toBe(NARRATOR_ID)
    expect(castIdFor('Unbekannt', CAST)).toBe(NARRATOR_ID)
    expect(profileFor('gibtsnicht')).toBe(PROFILES[NARRATOR_ID])
  })
})

describe('Stimmauswahl', () => {
  const voices = [
    { name: 'Microsoft Katja Online (Natural) - German (Germany)', lang: 'de-DE', localService: false },
    { name: 'Microsoft Stefan - German (Germany)', lang: 'de-DE', localService: true },
    { name: 'Microsoft Hortense - French (France)', lang: 'fr-FR', localService: true },
    { name: 'Samantha', lang: 'en_US', localService: true },
    { name: 'Daniel', lang: 'en-GB', localService: true },
  ]
  it('wählt nach Sprache', () => {
    expect(pickVoice(voices, 'fr', PROFILES.iria, 'iria')?.name).toContain('Hortense')
    expect(pickVoice(voices, 'it', PROFILES.iria, 'iria')).toBeNull()
  })
  it('erkennt Unterstrich-Sprachcodes', () => {
    expect(langMatches('en_US', 'en')).toBe(true)
    expect(pickVoice(voices, 'en', PROFILES.iria, 'iria')?.name).toBe('Samantha')
    expect(pickVoice(voices, 'en', PROFILES.brak, 'brak')?.name).toBe('Daniel')
  })
  it('bevorzugt Geschlecht und natürliche Stimme', () => {
    expect(pickVoice(voices, 'de', PROFILES.iria, 'iria')?.name).toContain('Katja')
    expect(pickVoice(voices, 'de', PROFILES.brak, 'brak')?.name).toContain('Stefan')
  })
  it('ist stabil und verteilt bei Gleichstand', () => {
    const same = [{ name: 'A1', lang: 'de-DE' }, { name: 'A2', lang: 'de-DE' }, { name: 'A3', lang: 'de-DE' }]
    expect(pickVoice(same, 'de', PROFILES.erzaehler, 'x')).toBe(pickVoice(same, 'de', PROFILES.erzaehler, 'x'))
    const names = new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => pickVoice(same, 'de', PROFILES.erzaehler, id)?.name))
    expect(names.size).toBeGreaterThan(1)
  })
  it('Geschlecht aus dem Namen', () => {
    expect(voiceGender('Google UK English Male')).toBe('m')
    expect(voiceGender('Google UK English Female')).toBe('f')
    expect(voiceGender('Xyz')).toBe('n')
  })
  it('Parameter werden begrenzt', () => {
    const p = utteranceParams({ gender: 'm', pitch: 5, rate: 2 }, 9, 2)
    expect(p.pitch).toBe(2); expect(p.volume).toBe(1); expect(p.rate).toBeLessThanOrEqual(3)
    expect(utteranceParams(PROFILES.vhaal, 1, 0.9).rate).toBeCloseTo(0.62)
  })
})

describe('Text', () => {
  it('entfernt Markup und Zierzeichen', () => {
    expect(cleanForSpeech('<b>Hallo</b> ▶ Welt  ')).toBe('Hallo Welt')
  })
  it('teilt in Sätze und kurze Stücke', () => {
    const parts = splitSentences('Eins. Zwei! Drei?', 8)
    expect(parts.join(' ')).toBe('Eins. Zwei! Drei?')
    expect(parts.length).toBeGreaterThan(1)
    const long = splitSentences('wort '.repeat(100), 60)
    expect(long.every((p) => p.length <= 60)).toBe(true)
    expect(long.join(' ').replace(/\s+/g, ' ')).toBe('wort '.repeat(100).trim())
    expect(splitSentences('   ')).toEqual([])
  })
  it('schätzt die Dauer', () => {
    expect(estimateMs('a')).toBeGreaterThanOrEqual(2200)
    expect(estimateMs('wort '.repeat(20), 2)).toBeLessThan(estimateMs('wort '.repeat(20), 1))
  })
})

describe('Warteschlange', () => {
  it('spielt der Reihe nach', () => {
    const q = new SpeechQueue<string>()
    q.push('a'); q.push('b')
    expect(q.start()).toBe('a')
    expect(q.start()).toBeNull() // läuft noch
    q.finish()
    expect(q.start()).toBe('b')
    q.finish()
    expect(q.start()).toBeNull()
  })
  it('Unterbrechen verwirft alles Alte', () => {
    const q = new SpeechQueue<string>()
    q.push('a'); q.push('b'); q.start()
    q.push('neu', true)
    expect(q.current).toBeNull()
    expect(q.size).toBe(1)
    expect(q.start()).toBe('neu')
    q.clear()
    expect(q.size).toBe(0); expect(q.current).toBeNull()
  })
})
