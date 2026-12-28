// Paket p2 (v0.105): Gestenerkennung, Offline-Warteschlange, Nachtfaktor, Vibration, Eine-Hand-Menü.
import { describe, expect, it } from 'vitest'
import { classifySwipe, neighbourTab, inGrip, SWIPE_DEFAULTS } from './p2gestures'
import { createOfflineQueue, OFFLINE_OK, OfflineError, MSG_REFUSED, MSG_QUEUED } from './p2offline'
import { nightFactorAt, nightFactor, extraLightsAllowed } from './p2night'
import { hapticForToast, haptic } from './p2haptics'
import { menuTopFor } from './p2onehand'

describe('Wischgesten', () => {
  it('erkennt waagerechtes Wischen ab der Schwelle', () => {
    expect(classifySwipe(-80, 5, 200)).toBe('left')
    expect(classifySwipe(80, -10, 200)).toBe('right')
    expect(classifySwipe(SWIPE_DEFAULTS.minX - 1, 0, 200)).toBeNull()
  })
  it('lehnt zu schräge, zu langsame und leere Bewegungen ab', () => {
    expect(classifySwipe(80, 60, 200)).toBeNull() // ca. 37 Grad
    expect(classifySwipe(80, 30, 200)).toBe('right') // ca. 20 Grad
    expect(classifySwipe(-120, 0, 900)).toBeNull()
    expect(classifySwipe(0, 0, 100)).toBeNull()
    expect(classifySwipe(100, 0, -5)).toBeNull()
  })
  it('senkrecht braucht mehr Weg (Scrollen soll nicht schließen)', () => {
    expect(classifySwipe(0, 70, 200)).toBeNull()
    expect(classifySwipe(10, 120, 300)).toBe('down')
    expect(classifySwipe(0, -120, 300)).toBe('up')
  })
  it('wechselt zum Nachbar-Reiter, nicht über die Enden hinaus', () => {
    const tabs = ['bau', 'genom', 'werft'] as const
    expect(neighbourTab(tabs, 'bau', 'left')).toBe('genom')
    expect(neighbourTab(tabs, 'genom', 'right')).toBe('bau')
    expect(neighbourTab(tabs, 'bau', 'right')).toBeNull()
    expect(neighbourTab(tabs, 'werft', 'left')).toBeNull()
    expect(neighbourTab(tabs, 'herde' as never, 'left')).toBeNull()
  })
  it('nur der Kopf des Fensters ist Griff', () => {
    expect(inGrip(110, 100)).toBe(true)
    expect(inGrip(250, 100)).toBe(false)
    expect(inGrip(90, 100)).toBe(false)
  })
})

describe('Offline-Warteschlange', () => {
  it('merkt nur erlaubte Aktionen vor', () => {
    const q = createOfflineQueue()
    expect(q.add('claimQuest', { id: 'q1' })).toBe('queued')
    expect(q.add('build', { building: 'werft' })).toBe('refused')
    expect(q.add('speedUpQueue', { kind: 'bau' })).toBe('refused')
    expect(q.add('queueBuild', { building: 'werft' })).toBe('refused')
    expect(q.size).toBe(1)
    for (const n of OFFLINE_OK) expect(n.startsWith('claim')).toBe(true)
  })
  it('verhindert doppelte Einträge und begrenzt die Länge', () => {
    const q = createOfflineQueue({ max: 2 })
    expect(q.add('claimQuest', { id: 'a' })).toBe('queued')
    expect(q.add('claimQuest', { id: 'a' })).toBe('duplicate')
    expect(q.add('claimQuest', { id: 'b' })).toBe('queued')
    expect(q.add('claimQuest', { id: 'c' })).toBe('full')
  })
  it('reicht in Reihenfolge nach, verwirft zu alte, Fehler stoppen den Rest nicht', async () => {
    let t = 0
    const sizes: number[] = []
    const q = createOfflineQueue({ now: () => t, ttlMs: 1000, onChange: (n) => sizes.push(n) })
    q.add('claimQuest', { id: 'alt' })
    t = 900
    q.add('claimDaily', { id: 'd1' })
    q.add('claimSeason', { goal: 'g' })
    t = 1500
    const seen: string[] = []
    const fails: string[] = []
    const r = await q.drain(async (a) => { seen.push(a.name); if (a.name === 'claimDaily') throw new Error('schon abgeholt') }, (a) => fails.push(a.name))
    expect(r).toEqual({ ok: 1, failed: 1, expired: 1 })
    expect(seen).toEqual(['claimDaily', 'claimSeason'])
    expect(fails).toEqual(['claimDaily'])
    expect(q.size).toBe(0)
    expect(sizes.at(-1)).toBe(0)
  })
  it('Fehlermeldungen sind lesbar', () => {
    expect(new OfflineError('refused').message).toBe(MSG_REFUSED)
    expect(new OfflineError('queued').message).toBe(MSG_QUEUED)
  })
})

describe('Nacht nach Ortszeit', () => {
  it('Tag, Nacht und weiche Dämmerung', () => {
    expect(nightFactorAt(12)).toBe(0)
    expect(nightFactorAt(18)).toBe(0)
    expect(nightFactorAt(20)).toBe(1)
    expect(nightFactorAt(23.5)).toBe(1)
    expect(nightFactorAt(3)).toBe(1)
    expect(nightFactorAt(8)).toBe(0)
    const dusk = nightFactorAt(19.25), dawn = nightFactorAt(6.75)
    expect(dusk).toBeGreaterThan(0.3); expect(dusk).toBeLessThan(0.7)
    expect(dawn).toBeGreaterThan(0.3); expect(dawn).toBeLessThan(0.7)
    expect(nightFactorAt(19)).toBeLessThan(nightFactorAt(19.5))
    expect(nightFactorAt(6.5)).toBeGreaterThan(nightFactorAt(7))
  })
  it('liest die lokale Uhrzeit und kommt mit Werten außerhalb 0–24 zurecht', () => {
    expect(nightFactor(new Date(2026, 11, 28, 22, 0))).toBe(1)
    expect(nightFactor(new Date(2026, 11, 28, 13, 0))).toBe(0)
    expect(nightFactorAt(-2)).toBe(1)
    expect(nightFactorAt(36)).toBe(0)
  })
  it('keine Zusatzlichter bei Leistung „sparsam“', () => {
    expect(extraLightsAllowed('sparsam')).toBe(false)
    expect(extraLightsAllowed('ausgewogen')).toBe(true)
    expect(extraLightsAllowed('hoch')).toBe(true)
  })
})

describe('Vibration', () => {
  it('ordnet Meldungen Mustern zu', () => {
    expect(hapticForToast('epic', '🎁 Belohnung')).toBe('reward')
    expect(hapticForToast('epic', 'Ausbau abgeschlossen')).toBe('build')
    expect(hapticForToast('warn', '⚠ Angriff im Anflug')).toBe('attack')
    expect(hapticForToast('warn', 'Sammelangriff startet')).toBeNull()
    expect(hapticForToast('warn', 'Zu wenig Erz')).toBeNull()
    expect(hapticForToast('info', 'Hallo')).toBeNull()
  })
  it('still ohne Vibration (iPhone, Node) oder wenn abgeschaltet', () => {
    expect(haptic('reward', true)).toBe(false)
    expect(haptic('reward', false)).toBe(false)
  })
})

describe('Eine-Hand-Menü', () => {
  it('endet unten am Bildschirm, ragt nie über den oberen Rand', () => {
    // Bildschirm 800 hoch, Leiste beginnt bei 10, Menü 400 hoch: Unterkante bei 800 - 76
    expect(menuTopFor(800, 10, 400) + 10 + 400).toBe(724)
    expect(menuTopFor(500, 10, 700)).toBe(-2)
  })
})
