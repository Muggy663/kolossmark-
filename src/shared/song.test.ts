import { describe, it, expect } from 'vitest'
import { songActive, songReady, startSong, songSpeed, songCost, SONG_COOLDOWN, SONG_RUF_SPEED, SONG_RUF_ALLY_SPEED, SONGS, SONG_KEYS, masteryLevel, masteryNext, songWirrMult, songLockMult, songHerdMult, songLearned, songbookOf, isSongKey } from './song'
import { HOUR } from './world'

const now = 1_000_000_000_000
describe('Kolossgesang', () => {
  it('wirkt für die Dauer des Liedes und ist danach wieder bereit', () => {
    const song = startSong('wirr', now)
    expect(song.until - now).toBe(SONGS.wirr.hours * HOUR)
    expect(songActive({ song }, now + HOUR, 'wirr')).toBe(true)
    expect(songActive({ song }, now + HOUR, 'ruf')).toBe(false)
    expect(songActive({ song }, song.until + 1)).toBe(false)
    expect(songReady({ song }, now + HOUR)).toBe(false)
    expect(songReady({ song }, now + SONG_COOLDOWN)).toBe(true)
    expect(songReady({}, now)).toBe(true)
  })
  it('Ruf beschleunigt eigene Flotten und Verstärkung zum Rufenden', () => {
    const ruf = { song: startSong('ruf', now) }
    expect(songSpeed(ruf, null, false, now)).toBeCloseTo(SONG_RUF_SPEED)
    expect(songSpeed(null, ruf, true, now)).toBeCloseTo(SONG_RUF_ALLY_SPEED)
    expect(songSpeed(null, ruf, false, now)).toBe(1)
    expect(songSpeed(ruf, ruf, true, now + 4 * HOUR)).toBe(1)
  })
  it('wirkt nicht rückwirkend auf Kämpfe vor dem Beginn des Liedes', () => {
    const song = startSong('wirr', now)
    expect(songActive({ song }, now - 1000, 'wirr')).toBe(false)
    expect(songActive({ song }, now, 'wirr')).toBe(true)
    // ältere Spielstände ohne Startzeit gelten weiter
    expect(songActive({ song: { key: 'wirr', until: now + HOUR, readyAt: now } }, now - 1000, 'wirr')).toBe(true)
  })
  it('kostet Plasma nach Kolossherz', () => {
    expect(songCost(5)).toBe(2000)
    expect(songCost(11)).toBe(4400)
  })

  it('Meisterschaft: Stufen nach 0, 5 und 15 Malen', () => {
    expect([0, 4, 5, 14, 15, 99].map(masteryLevel)).toEqual([1, 1, 2, 2, 3, 3])
    expect(masteryNext(3)).toEqual([3, 5])
    expect(masteryNext(20)).toBeNull()
  })
  it('höhere Meisterschaft verstärkt, Stufe 3 verlängert um eine Stunde', () => {
    expect(songWirrMult({ lvl: 1 })).toBeCloseTo(0.85)
    expect(songWirrMult({ lvl: 3 })).toBeLessThan(songWirrMult({ lvl: 2 }))
    expect(songLockMult({ lvl: 3 })).toBeCloseTo(1.35)
    expect(songWirrMult(undefined)).toBeCloseTo(0.85)
    const s3 = startSong('lock', now, 3)
    expect(s3.until - now).toBe((SONGS.lock.hours + 1) * HOUR)
    expect(startSong('lock', now).lvl).toBe(1)
    const ruf = startSong('ruf', now, 3)
    expect(songSpeed({ song: ruf }, null, false, now)).toBeCloseTo(1.28)
    expect(songSpeed({ song: { key: 'ruf', until: now + HOUR, readyAt: now } }, null, false, now + 2 * HOUR)).toBe(1)
  })
  it('Lernen: Ruf ist frei, alte Sänger behalten ihre Lieder, Herdenchor braucht Relikt oder Verstärkung', () => {
    expect(songLearned('ruf', {})).toBe(true)
    expect(songLearned('wirr', {})).toBe(false)
    expect(songLearned('lock', {})).toBe(false)
    expect(songLearned('wirr', { songs: 1 })).toBe(true)
    expect(songLearned('lock', { songs: 1 })).toBe(true)
    expect(songLearned('herd', { songs: 50 })).toBe(false)
    expect(songLearned('herd', { relics: ['gesang'] })).toBe(true)
    expect(songLearned('herd', { defends: 10 })).toBe(true)
    expect(songLearned('wirr', { bossHits: 10 })).toBe(true)
    expect(songLearned('wirr', { towerFloor: 20 })).toBe(true)
    expect(songLearned('wirr', { divesWon: 3 })).toBe(true)
    expect(songLearned('lock', { raidsWon: 10 })).toBe(true)
  })
  it('Liederbuch und Lieder-Texte sind vollständig', () => {
    const b = songbookOf({ songs: 1 }, { ruf: 6 })
    expect(b.map((e) => e.key)).toEqual(SONG_KEYS)
    expect(b[0].level).toBe(2)
    for (const k of SONG_KEYS) { expect(SONGS[k].verse.length).toBeGreaterThanOrEqual(2); expect(SONGS[k].story.length).toBeGreaterThan(80); expect(isSongKey(k)).toBe(true) }
  })
  it('Herdenchor stärkt Verteidiger', () => {
    expect(songHerdMult({ lvl: 1 })).toBeCloseTo(1.1)
    expect(songHerdMult({ lvl: 3 })).toBeCloseTo(1.14)
  })})
