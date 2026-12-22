import { describe, it, expect } from 'vitest'
import { songActive, songReady, startSong, songSpeed, songCost, SONG_COOLDOWN, SONG_RUF_SPEED, SONG_RUF_ALLY_SPEED, SONGS } from './song'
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
})
