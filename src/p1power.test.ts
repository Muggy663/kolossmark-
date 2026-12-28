import { describe, it, expect } from 'vitest'
import {
  resolveSaver, resolveDpr, resolveAa, resolveFrameInterval, perfProfile, slowTickDue, slowTickInterval,
  shouldPauseSubs, nextPauseCheckIn, needsRedraw, shouldFreezeScene, REST_AFTER_MS, type RedrawState,
} from './p1power'
import { pushSample, fpsOf, drainPerHour, type LogSample } from './p1log'
import { pictureSources, swapExt, srcsetFor } from './p1img'

const rs = (o: Partial<RedrawState> = {}): RedrawState => ({ dirty: false, animating: false, idleMs: 60_000, sinceLastDraw: 0, lessMotion: false, fullRate: false, ...o })

describe('Leistungsstufe', () => {
  it('Sparmodus je Stufe', () => {
    expect(resolveSaver('sparsam', false, false)).toBe(true)
    expect(resolveSaver('hoch', null, true)).toBe(false) // Akku-Automatik aus
    expect(resolveSaver('hoch', true, false)).toBe(true)
    expect(resolveSaver('ausgewogen', null, true)).toBe(true)
    expect(resolveSaver('ausgewogen', null, false)).toBe(false)
    expect(resolveSaver('ausgewogen', false, true)).toBe(false)
  })
  it('Pixelverhaeltnis, Glaettung', () => {
    expect(resolveDpr('hoch', false, 3, true)).toBe(2)
    expect(resolveDpr('ausgewogen', false, 3, true)).toBe(1.5)
    expect(resolveDpr('ausgewogen', false, 3, false)).toBe(2)
    expect(resolveDpr('sparsam', true, 3, false)).toBe(1)
    expect(resolveAa('hoch', false, true)).toBe(true)
    expect(resolveAa('ausgewogen', false, true)).toBe(false)
    expect(resolveAa('ausgewogen', false, false)).toBe(true)
    expect(resolveAa('hoch', true, false)).toBe(false)
  })
  it('Bildabstand', () => {
    expect(resolveFrameInterval('hoch', false, false, 99_000)).toBe(0)
    expect(resolveFrameInterval('ausgewogen', false, false, 500)).toBe(0)
    expect(resolveFrameInterval('ausgewogen', false, false, 5000)).toBe(33)
    expect(resolveFrameInterval('ausgewogen', false, false, 30_000)).toBe(50)
    expect(resolveFrameInterval('sparsam', true, false, 5000)).toBe(66)
    expect(resolveFrameInterval('hoch', false, true, 0)).toBe(Infinity)
  })
  it('Standbild nur ohne "hoch"', () => {
    expect(perfProfile('hoch').freezeScenes).toBe(false)
    expect(shouldFreezeScene('hoch', 10, false)).toBe(false)
    expect(shouldFreezeScene('ausgewogen', 10, false)).toBe(true)
    expect(shouldFreezeScene('sparsam', 2, false)).toBe(false)
    expect(shouldFreezeScene('sparsam', 5, true)).toBe(false)
  })
})

describe('langsamer Takt', () => {
  it('Abstand und Faelligkeit', () => {
    expect(slowTickInterval(false, 0)).toBe(15_000)
    expect(slowTickInterval(true, 0)).toBe(30_000)
    expect(slowTickInterval(false, 200_000)).toBe(30_000)
    expect(slowTickDue(20_000, 0, false, 0)).toBe(true)
    expect(slowTickDue(10_000, 0, false, 0)).toBe(false)
    expect(slowTickDue(20_000, 0, true, 0)).toBe(false)
  })
})

describe('Abos pausieren', () => {
  it('mit Push nach 3 min, ohne nach 10 min', () => {
    expect(shouldPauseSubs(2 * 60_000, true)).toBe(false)
    expect(shouldPauseSubs(3 * 60_000, true)).toBe(true)
    expect(shouldPauseSubs(5 * 60_000, false)).toBe(false)
    expect(shouldPauseSubs(10 * 60_000, false)).toBe(true)
    expect(nextPauseCheckIn(true)).toBe(180_000)
    expect(nextPauseCheckIn(false)).toBe(600_000)
  })
})

describe('Zeichnen noetig?', () => {
  it('Bewegung oder Aenderung zeichnet immer', () => {
    expect(needsRedraw(rs({ dirty: true }))).toBe(true)
    expect(needsRedraw(rs({ animating: true }))).toBe(true)
    expect(needsRedraw(rs({ idleMs: REST_AFTER_MS - 1 }))).toBe(true)
    expect(needsRedraw(rs({ fullRate: true }))).toBe(true)
  })
  it('Ruhe: nur ein Lebenszeichen pro Sekunde, bei weniger Bewegung alle 2 s', () => {
    expect(needsRedraw(rs({ sinceLastDraw: 100 }))).toBe(false)
    expect(needsRedraw(rs({ sinceLastDraw: 1000 }))).toBe(true)
    expect(needsRedraw(rs({ sinceLastDraw: 1200, lessMotion: true }))).toBe(false)
    expect(needsRedraw(rs({ sinceLastDraw: 2000, lessMotion: true }))).toBe(true)
  })
})

describe('Protokoll', () => {
  const smp = (at: number, battery: number | null, charging = false): LogSample => ({ at, fps: 30, tpm: 60, battery, charging })
  it('behaelt die letzten 60 Punkte', () => {
    let l: LogSample[] = []
    for (let i = 0; i < 75; i++) l = pushSample(l, smp(i, 1))
    expect(l.length).toBe(60)
    expect(l[0].at).toBe(15)
  })
  it('Bildrate', () => { expect(fpsOf(300, 10_000)).toBe(30); expect(fpsOf(5, 0)).toBe(0) })
  it('Verbrauch pro Stunde', () => {
    expect(drainPerHour([smp(0, 0.8), smp(3_600_000, 0.7)])).toBe(10)
    expect(drainPerHour([smp(0, 0.8)])).toBeNull()
    expect(drainPerHour([smp(0, 0.5, true), smp(3_600_000, 0.6, true)])).toBeNull()
    expect(drainPerHour([smp(0, null), smp(3_600_000, null)])).toBeNull()
  })
})

describe('Bild-Helfer', () => {
  it('Quellen', () => {
    expect(swapExt('/a/b.jpg?v=2', 'avif')).toBe('/a/b.avif?v=2')
    expect(pictureSources('/a.webp').map((s) => s.type)).toEqual(['image/avif'])
    expect(pictureSources('/a.png')[1].srcset).toBe('/a.webp')
    expect(srcsetFor('/a.webp', [400, 800])).toBe('/a-400.webp 400w, /a-800.webp 800w')
  })
})
