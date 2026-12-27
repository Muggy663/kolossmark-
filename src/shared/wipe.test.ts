import { describe, it, expect } from 'vitest'
import { WIPE_AT, WIPE_WINDOW_MS, wipeWindowOpen, wipeAnnounced, wipeCountdown, wipeBackupPath } from './wipe'

describe('Wipe: Datumsschutz', () => {
  it('der Zeitpunkt ist der 31.12.2026 um 23:59 Uhr in Berlin', () => {
    const f = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false })
    expect(f.format(new Date(WIPE_AT)).replace(/\u202f/g, ' ')).toBe('31.12.2026, 23:59')
  })
  it('läuft nur im Fenster nach dem Zeitpunkt', () => {
    expect(wipeWindowOpen(WIPE_AT - 1)).toBe(false)
    expect(wipeWindowOpen(WIPE_AT)).toBe(true)
    expect(wipeWindowOpen(WIPE_AT + 60_000)).toBe(true)
    expect(wipeWindowOpen(WIPE_AT + WIPE_WINDOW_MS - 1)).toBe(true)
    expect(wipeWindowOpen(WIPE_AT + WIPE_WINDOW_MS)).toBe(false)
  })
  it('tut an anderen Tagen und in anderen Jahren nichts', () => {
    expect(wipeWindowOpen(Date.UTC(2025, 11, 31, 22, 59))).toBe(false)
    expect(wipeWindowOpen(Date.UTC(2027, 11, 31, 22, 59))).toBe(false)
    expect(wipeWindowOpen(Date.UTC(2026, 5, 30, 22, 59))).toBe(false)
    expect(wipeWindowOpen(Date.now())).toBe(false)
  })
  it('ein abweichender Zeitpunkt in der Konfiguration öffnet das Fenster nicht', () => {
    const t = Date.UTC(2026, 6, 1, 12)
    expect(wipeWindowOpen(t, t)).toBe(false)
  })
  it('Sicherungsordner trägt das Datum', () => {
    expect(wipeBackupPath(WIPE_AT)).toBe('backups/wipe-2026-12-31')
  })
})

describe('Wipe: Ankündigung', () => {
  const on = { enabled: true, at: WIPE_AT }
  it('erst ab sieben Tage vorher und nur aktiv geschaltet', () => {
    expect(wipeAnnounced(on, WIPE_AT - 8 * 86_400_000)).toBe(false)
    expect(wipeAnnounced(on, WIPE_AT - 6 * 86_400_000)).toBe(true)
    expect(wipeAnnounced({ enabled: false, at: WIPE_AT }, WIPE_AT - 3_600_000)).toBe(false)
    expect(wipeAnnounced(null, WIPE_AT - 3_600_000)).toBe(false)
  })
  it('verschwindet nach dem Wipe', () => {
    expect(wipeAnnounced({ ...on, doneAt: WIPE_AT + 1000 }, WIPE_AT + 2000)).toBe(false)
    expect(wipeAnnounced(on, WIPE_AT + WIPE_WINDOW_MS + 1)).toBe(false)
  })
  it('Countdown', () => {
    expect(wipeCountdown(WIPE_AT, WIPE_AT - (2 * 86_400_000 + 3 * 3_600_000 + 5 * 60_000))).toEqual({ d: 2, h: 3, m: 5, over: false })
    expect(wipeCountdown(WIPE_AT, WIPE_AT + 5).over).toBe(true)
  })
})
