import { describe, it, expect } from 'vitest'
import {
  callLimit, DEFAULT_CALL_LIMIT, CALL_LIMITS, retryAfterSec, rateLimitText, chunk, drainQuery, cleanScore, isPushToken, capPushes,
  challengeLeftMs, PIRATE_CHALLENGE_GAP_MS, mentorOldEnough, MENTOR_MIN_ACCOUNT_AGE_MS, staleMentees, weekOver, seasonOver, validDailyLimit,
} from './harden103'
import { slidingWindow, shouldRecomputeRankings, RANKINGS_MIN_AGE_MS, RANKINGS_MAX_AGE_MS } from './guards'
import {
  floorValue, floorGrowth, guardianStep, towerFloor, floorReward, TOWER_GROWTH, TOWER_SOFT_FROM, TOWER_SOFT_GROWTH, TOWER_BASE, TOWER_CHRONIT_MAX, isGuardian, GUARDIAN_VALUE,
} from './tower'
import { diveDef, diveBossEase, DIVE_MOTHER_REGEN_FROM } from './dungeon'
import { bossArmy, bossReward, bossStrengthFactor, bossRewardFactor, armyValue, BOSS_GROWTH, BOSS_REWARD_GROWTH, BOSS_SOFT_FROM, BOSSES } from './boss'
import { newPlayerState } from './economy'

describe('Aufruf-Bremse je Funktion', () => {
  it('teure Funktionen sind enger begrenzt als der Standard, unbekannte bekommen den Standard', () => {
    for (const [k, v] of Object.entries(CALL_LIMITS)) { expect(k).toBe(k.toLowerCase()); expect(v).toBeLessThan(DEFAULT_CALL_LIMIT) }
    expect(callLimit('towerFight')).toBe(8)
    expect(callLimit('TOWERFIGHT')).toBe(8)
    expect(callLimit('build')).toBe(DEFAULT_CALL_LIMIT)
    expect(callLimit(undefined)).toBe(DEFAULT_CALL_LIMIT)
  })
  it('das Fenster je Funktion lässt genau das Limit durch und sperrt dann', () => {
    const lim = callLimit('claimMinigame')
    let list: number[] | undefined
    for (let i = 0; i < lim; i++) { const w = slidingWindow(list, 1000 + i, 10_000, lim); expect(w.ok).toBe(true); list = w.list }
    const bad = slidingWindow(list, 1100, 10_000, lim)
    expect(bad.ok).toBe(false)
    const ok = slidingWindow(bad.list, 1000 + 10_000, 10_000, lim)   // der älteste Aufruf ist raus
    expect(ok.list.length).toBeLessThanOrEqual(lim + 1)
  })
  it('Wartezeit: mindestens 1 s, höchstens die Fensterlänge, und sie sinkt mit der Zeit', () => {
    const list = [0, 1000, 2000, 3000, 4000]
    const a = retryAfterSec(list, 4500, 10_000, 4)   // Limit 4: der älteste Aufruf (0) muss herausfallen
    expect(a).toBe(6)
    expect(retryAfterSec(list, 9000, 10_000, 4)).toBe(1)
    expect(retryAfterSec([], 5, 10_000, 4)).toBe(1)
    expect(a).toBeLessThanOrEqual(10)
  })
  it('Meldungstext nennt die Sekunden', () => {
    expect(rateLimitText(1)).toBe('Etwas langsamer, Kommandant – bitte warte 1 s.')
    expect(rateLimitText(7)).toContain('warte 7 s.')
  })
})

describe('Löschen in Runden', () => {
  it('chunk teilt in Stücke', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(chunk([], 3)).toEqual([])
    expect(chunk([1, 2], 0)).toEqual([[1], [2]])
  })
  it('drainQuery räumt mehr als eine Stapelgröße ab (früher blieb der Rest über 500 liegen)', async () => {
    const store = Array.from({ length: 1234 }, (_, i) => i)
    const handled: number[] = []
    const n = await drainQuery(async () => store.slice(0, 500), async (b) => { handled.push(...b); store.splice(0, b.length) }, 500)
    expect(n).toBe(1234)
    expect(handled.length).toBe(1234)
    expect(store.length).toBe(0)
  })
  it('drainQuery bricht bei Dokumenten ab, die sich nicht entfernen lassen (Rundengrenze)', async () => {
    let calls = 0
    const n = await drainQuery(async () => { calls++; return [1, 2, 3] }, async () => {}, 3, 4)
    expect(calls).toBe(4)
    expect(n).toBe(12)
  })
  it('drainQuery macht bei leerer Abfrage nichts', async () => {
    let handled = 0
    expect(await drainQuery(async () => [], async () => { handled++ }, 10)).toBe(0)
    expect(handled).toBe(0)
  })
})

describe('Eingaben', () => {
  it('Punktzahl: nur echte Zahlen im Bereich, abgerundet', () => {
    expect(cleanScore(30, 180)).toBe(30)
    expect(cleanScore(30.9, 180)).toBe(30)
    for (const bad of ['30', [30], true, null, undefined, NaN, Infinity, -1, 181, {}]) expect(cleanScore(bad, 180)).toBeNull()
    expect(cleanScore(0, 180)).toBe(0)
  })
  it('Push-Token: nur Token-Zeichen', () => {
    expect(isPushToken('a'.repeat(30) + ':APA91b_x-y.z')).toBe(true)
    for (const bad of ['', 'kurz', 'a'.repeat(5000), 'a'.repeat(30) + ' <script>', 'a'.repeat(30) + '/x', 5, null, ['a'.repeat(30)]]) expect(isPushToken(bad)).toBe(false)
  })
  it('Meldungen: höchstens drei je Empfänger, Reihenfolge bleibt', () => {
    const list = [{ uid: 'a', n: 1 }, { uid: 'a', n: 2 }, { uid: 'b', n: 3 }, { uid: 'a', n: 4 }, { uid: 'a', n: 5 }, { uid: 'b', n: 6 }]
    expect(capPushes(list).map((p) => p.n)).toEqual([1, 2, 3, 4, 6])
    expect(capPushes(list, 1).map((p) => p.n)).toEqual([1, 3])
  })
  it('Tagesgrenze der Kostenbremse bleibt im sinnvollen Bereich', () => {
    expect(validDailyLimit(300_000)).toBe(true)
    for (const bad of [999, 5_000_001, 1.5, '300000', null, NaN]) expect(validDailyLimit(bad)).toBe(false)
  })
})

describe('Abrechnungen nur nach Ablauf', () => {
  it('Woche', () => {
    expect(weekOver('w153', 'w154')).toBe(true)
    expect(weekOver('w154', 'w154')).toBe(false)
    expect(weekOver('w155', 'w154')).toBe(false)
    expect(weekOver('x1', 'w154')).toBe(false)
  })
  it('Monat', () => {
    expect(seasonOver('s2026-12', 's2027-01')).toBe(true)
    expect(seasonOver('s2027-01', 's2027-01')).toBe(false)
    expect(seasonOver('s2027-02', 's2027-01')).toBe(false)
    expect(seasonOver('2026-12', 's2027-01')).toBe(false)
  })
})

describe('Ranglisten kosten weniger Lesezugriffe', () => {
  const now = 10_000_000
  it('mit Mindestabstand rechnet ein 15-Minuten-Zeitplan nur etwa alle 30 Minuten neu', () => {
    expect(shouldRecomputeRankings(now - 15 * 60_000, now, true, RANKINGS_MIN_AGE_MS)).toBe(false)
    expect(shouldRecomputeRankings(now - 30 * 60_000, now, true, RANKINGS_MIN_AGE_MS)).toBe(true)
    expect(shouldRecomputeRankings(now - 30 * 60_000, now, false, RANKINGS_MIN_AGE_MS)).toBe(false)
  })
  it('altes Ergebnis, fehlendes Ergebnis und Uhr-Sprung rechnen immer neu', () => {
    expect(shouldRecomputeRankings(now - RANKINGS_MAX_AGE_MS, now, false, RANKINGS_MIN_AGE_MS)).toBe(true)
    expect(shouldRecomputeRankings(null, now, false, RANKINGS_MIN_AGE_MS)).toBe(true)
    expect(shouldRecomputeRankings(now + 5000, now, false, RANKINGS_MIN_AGE_MS)).toBe(true)
  })
  it('ohne Mindestabstand bleibt das alte Verhalten', () => {
    expect(shouldRecomputeRankings(now - 60_000, now, true)).toBe(true)
  })
})

describe('Piraten herausfordern', () => {
  it('Sperre 6 Stunden nach der letzten Flotte, auch innerhalb einer Transaktion', () => {
    const now = 1e12
    expect(challengeLeftMs(undefined, now)).toBe(0)
    expect(challengeLeftMs(now, now)).toBe(PIRATE_CHALLENGE_GAP_MS)
    expect(challengeLeftMs(now - PIRATE_CHALLENGE_GAP_MS, now)).toBe(0)
    expect(challengeLeftMs(now - 1000, now)).toBeGreaterThan(0)
  })
})

describe('Mentoren', () => {
  it('Mentor-Konto muss alt genug sein (ohne Angabe gilt es als alt)', () => {
    const now = 1e12
    expect(mentorOldEnough(undefined, now)).toBe(true)
    expect(mentorOldEnough(now - 2 * 86_400_000, now)).toBe(false)
    expect(mentorOldEnough(now - MENTOR_MIN_ACCOUNT_AGE_MS, now)).toBe(true)
  })
  it('verschwundene Schützlinge werden erkannt', () => {
    expect(staleMentees(['a', 'b', 'c'], new Set(['a', 'c']))).toEqual(['b'])
    expect(staleMentees([], new Set())).toEqual([])
  })
})

describe('Leerenturm über Etage 100', () => {
  it('bis Etage 100 unverändert', () => {
    for (const f of [1, 10, 50, 99, 100]) expect(floorValue(f)).toBe(Math.round(TOWER_BASE * Math.pow(TOWER_GROWTH, f - 1) * (isGuardian(f) ? GUARDIAN_VALUE : 1)))
    expect(guardianStep()).toBeCloseTo(TOWER_GROWTH * GUARDIAN_VALUE * 1.05 * 1.05, 6)
  })
  it('danach wächst der Wert je Etage nur noch um den weichen Faktor', () => {
    expect(floorGrowth(101) / floorGrowth(100)).toBeCloseTo(TOWER_SOFT_GROWTH, 6)
    expect(floorGrowth(130) / floorGrowth(129)).toBeCloseTo(TOWER_SOFT_GROWTH, 6)
    expect(TOWER_SOFT_FROM).toBe(100)
    expect(floorValue(150)).toBeLessThan(TOWER_BASE * Math.pow(TOWER_GROWTH, 149))
  })
  it('Wächter-Sprung über 100 ist kleiner als darunter, die Etagen bleiben streng steigend', () => {
    expect(guardianStep(105)).toBeLessThan(guardianStep(95))
    expect(guardianStep(105)).toBeLessThan(1.45)
    for (const g of [105, 125, 150, 200]) expect(floorValue(g) / floorValue(g - 1)).toBeLessThan(floorValue(95) / floorValue(94))
  })
  it('der Wert wächst je Etage über 100 höchstens um 1,3 (Wächter) bzw. 1,08 (sonst); die Echo-Flotte bleibt rechenbar', () => {
    for (let f = 102; f < 220; f++) {
      const r = floorValue(f) / floorValue(f - 1)
      if (isGuardian(f)) expect(r).toBeLessThan(1.3); else expect(r).toBeLessThanOrEqual(1.0801)
      expect(floorValue(f)).toBeGreaterThan(0)
    }
    for (const f of [120, 160, 200]) expect(Object.values(towerFloor(f).army).reduce((a, n) => a + (n ?? 0), 0)).toBeLessThanOrEqual(1510)
  })
  it('Wächter-Chronit bleibt ab Etage 100 bei 24', () => {
    const s = newPlayerState(0)
    expect(floorReward(s, 5).chronit).toBe(5)
    expect(floorReward(s, 100).chronit).toBe(TOWER_CHRONIT_MAX)
    expect(floorReward(s, 150).chronit).toBe(TOWER_CHRONIT_MAX)
    expect(floorReward(s, 500).chronit).toBe(TOWER_CHRONIT_MAX)
    expect(floorReward(s, 101).chronit).toBe(0)
  })
})

describe('Tauchgang Tiefe 7 auf 8', () => {
  const boss = (d: number) => diveDef(d, 1000).acts.slice(-1)[0]
  it('die Brutmutter regeneriert schon ab Tiefe 7, nicht erst mit der zweiten Phase', () => {
    expect(DIVE_MOTHER_REGEN_FROM).toBe(7)
    expect(boss(6).mech).not.toContain('regen')
    expect(boss(7).mech).toContain('regen')
    expect(boss(8).mech).toContain('regen')
    expect(boss(7).phase).toBeFalsy()
    expect(boss(8).phase).toBe(true)
  })
  it('Angriff und Leben der Brutmutter wachsen von Tiefe zu Tiefe ohne Sprung', () => {
    for (let d = 5; d < 14; d++) {
      const a = boss(d + 1).atk / boss(d).atk
      expect(a).toBeGreaterThan(0.95)
      expect(a).toBeLessThan(1.08)
      const h = boss(d + 1).hp / boss(d).hp
      expect(h).toBeGreaterThan(1.0)
      expect(h).toBeLessThan(1.08)
    }
  })
  it('der Ausgleich klingt ab und endet nach Tiefe 10', () => {
    expect(diveBossEase(7)).toBe(1)
    expect(diveBossEase(8)).toBeLessThan(diveBossEase(9))
    expect(diveBossEase(9)).toBeLessThan(diveBossEase(10))
    expect(diveBossEase(11)).toBe(1)
  })
})

describe('Uralten-Leiter ab Stufe 10', () => {
  it('bis Stufe 10 wie bisher', () => {
    for (const g of [0, 1, 5, 10]) {
      expect(bossStrengthFactor(g)).toBeCloseTo(Math.pow(BOSS_GROWTH, g), 9)
      expect(bossRewardFactor(g)).toBeCloseTo(Math.pow(BOSS_REWARD_GROWTH, g), 9)
    }
  })
  it('danach flacher, aber weiter steigend, und die Beute bleibt unter der Stärke', () => {
    expect(BOSS_SOFT_FROM).toBe(10)
    for (let g = 10; g < 25; g++) {
      expect(bossStrengthFactor(g + 1)).toBeGreaterThan(bossStrengthFactor(g))
      expect(bossStrengthFactor(g + 1) / bossStrengthFactor(g)).toBeLessThan(BOSS_GROWTH)
      expect(bossRewardFactor(g + 1) / bossRewardFactor(g)).toBeLessThan(bossStrengthFactor(g + 1) / bossStrengthFactor(g))
    }
  })
  it('Armee und Beute folgen dem Faktor', () => {
    const v10 = armyValue(bossArmy(10)), v14 = armyValue(bossArmy(14))
    expect(v14 / v10).toBeCloseTo(bossStrengthFactor(14) / bossStrengthFactor(10), 1)
    expect(v14 / v10).toBeLessThan(Math.pow(BOSS_GROWTH, 4))
    const id = Object.keys(BOSSES)[0] as keyof typeof BOSSES
    expect(bossReward(14, id).erz).toBeLessThanOrEqual(Math.round(BOSSES[id].reward.erz * Math.pow(BOSS_REWARD_GROWTH, 14)))
  })
})
