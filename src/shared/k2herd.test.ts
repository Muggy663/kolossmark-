import { describe, expect, it } from 'vitest'
import {
  K2_TECH_KEYS, k2TechCost, k2Lv, k2FoerderMult, k2HelpMult, k2HelpDaily, k2RallyMax, k2MonumentFactor, isTechKey,
  k2Rank, k2Can, permOf, parsePerms,
  storeDeposit, storeGive, storeToday, parseStoreRes, parseReqId, inNeed, storeCap, STORE_DEPOSIT_DAY, STORE_BASE_CAP,
  parseEvent, eventsPrune, rsvpCount, K2_EVENT_KEEP_MS, type K2Event,
  parsePoll, pollOpen, pollTally, pollsPrune, type K2Poll,
  K2_ACH, achNew, achUnlocked,
  parseRecruit, adScore,
  buildReport, weeklyReport, prevWeekId,
} from './k2herd'
import { weekId } from './sternenruf'
import { RALLY_MAX_FLEETS } from './rally'
import { HELP_DAILY_MAX } from './herds'

const NOW = Date.UTC(2026, 2, 11, 12, 0, 0) // Mittwoch
const herd = (extra: Record<string, unknown> = {}) => ({
  leader: 'L', officers: ['O'], members: ['L', 'O', 'M', 'R'], memberNames: { L: 'Lena', O: 'Olaf', M: 'Mia', R: 'Rob' }, memberCount: 4, ...extra,
}) as never

describe('k2 Forschung', () => {
  it('Stufen werden begrenzt, Kosten wachsen', () => {
    expect(K2_TECH_KEYS).toHaveLength(6)
    expect(k2Lv(herd({ k2: { tech: { foerderung: 99 } } }), 'foerderung')).toBe(5)
    expect(k2Lv(herd({ k2: { tech: { foerderung: -2 } } }), 'foerderung')).toBe(0)
    const c0 = k2TechCost('foerderung', 0), c2 = k2TechCost('foerderung', 2)
    expect(c2.erz).toBeGreaterThan(c0.erz * 3)
    expect(isTechKey('hilfe')).toBe(true)
    expect(isTechKey('quatsch')).toBe(false)
  })
  it('Wirkungen ohne Forschung sind neutral', () => {
    const h = herd()
    expect(k2FoerderMult(h)).toBe(1)
    expect(k2HelpMult(h)).toBe(1)
    expect(k2HelpDaily(h)).toBe(HELP_DAILY_MAX)
    expect(k2RallyMax(h)).toBe(RALLY_MAX_FLEETS)
    expect(k2MonumentFactor(h)).toBe(1)
  })
  it('Wirkungen wachsen mit der Stufe', () => {
    const h = herd({ k2: { tech: { foerderung: 5, hilfe: 5, kontingent: 5, rally: 3, bauwerk: 4 } } })
    expect(k2FoerderMult(h)).toBeCloseTo(1.05)
    expect(k2HelpMult(h)).toBeCloseTo(1.5)
    expect(k2HelpDaily(h)).toBe(HELP_DAILY_MAX + 20)
    expect(k2RallyMax(h)).toBe(RALLY_MAX_FLEETS + 3)
    expect(k2MonumentFactor(h)).toBeCloseTo(1.25)
  })
})

describe('k2 Rechte', () => {
  it('Ränge: Anführer, Offizier, Mitglied, Rekrut', () => {
    const h = herd({ k2: { recruits: ['R'] } })
    expect([k2Rank(h, 'L'), k2Rank(h, 'O'), k2Rank(h, 'M'), k2Rank(h, 'R')]).toEqual([3, 2, 1, 0])
  })
  it('Vorgabe entspricht dem alten Verhalten: Offiziere dürfen, Mitglieder nicht', () => {
    const h = herd()
    expect(permOf(h, 'invite')).toBe('officer')
    expect(k2Can(h, 'O', 'invite')).toBe(true)
    expect(k2Can(h, 'M', 'invite')).toBe(false)
    expect(k2Can(h, 'L', 'give')).toBe(true)
  })
  it('Mitglieder dürfen, wenn der Anführer es einstellt; Rekruten nie', () => {
    const h = herd({ k2: { recruits: ['R'], perms: { pin: 'member', poll: 'leader' } } })
    expect(k2Can(h, 'M', 'pin')).toBe(true)
    expect(k2Can(h, 'R', 'pin')).toBe(false)
    expect(k2Can(h, 'O', 'poll')).toBe(false)
    expect(k2Can(h, 'L', 'poll')).toBe(true)
  })
  it('Rohstoffrechte lassen sich nicht an Mitglieder geben', () => {
    expect(parsePerms({ give: 'member' })).toBeNull()
    expect(parsePerms({ tech: 'member' })).toBeNull()
    expect(parsePerms({ give: 'leader', pin: 'member' })).toEqual({ give: 'leader', pin: 'member' })
    expect(parsePerms({ quatsch: 'officer' })).toBeNull()
    expect(parsePerms(null)).toBeNull()
    // ungültiger gespeicherter Wert fällt auf die Vorgabe zurück
    expect(permOf(herd({ k2: { perms: { give: 'member' } } }), 'give')).toBe('officer')
  })
})

describe('k2 Herdenlager', () => {
  const give = { erz: 1000, kristall: 0, plasma: 0 }
  it('Einlegen: Tagesgrenze, Kapazität, Wiederholung', () => {
    const o = { day: 'd1', now: 1, uid: 'M', name: 'Mia', give, recruit: false, cap: STORE_BASE_CAP, reqId: 'req-0001' }
    const r1 = storeDeposit(null, o)
    expect(r1.ok && r1.next.res.erz).toBe(1000)
    if (!r1.ok) throw new Error()
    const dup = storeDeposit(r1.next, o)
    expect(dup.ok && dup.dup && dup.next.res.erz).toBe(1000)
    const big = storeDeposit(r1.next, { ...o, reqId: 'req-0002', give: { erz: STORE_DEPOSIT_DAY.member, kristall: 0, plasma: 0 } })
    expect(big.ok).toBe(false)
    const rec = storeDeposit(null, { ...o, recruit: true, give: { erz: STORE_DEPOSIT_DAY.recruit + 1, kristall: 0, plasma: 0 } })
    expect(rec.ok).toBe(false)
    const full = storeDeposit(null, { ...o, cap: 500 })
    expect(!full.ok && full.err).toContain('fasst')
  })
  it('Neuer Tag setzt Zähler zurück, Vorrat bleibt', () => {
    const r = storeDeposit(null, { day: 'd1', now: 1, uid: 'M', name: 'Mia', give, recruit: false, cap: 1e6, reqId: '' })
    if (!r.ok) throw new Error()
    const t = storeToday(r.next, 'd2')
    expect(t.res.erz).toBe(1000)
    expect(t.dep).toEqual({})
  })
  it('Verteilen: Bestand, Tagesgrenzen, Wiederholung', () => {
    const base = storeToday({ res: { erz: 10_000, kristall: 0, plasma: 0 }, day: 'd1', dep: {}, got: {}, out: {}, log: [], ids: [] }, 'd1')
    const o = { day: 'd1', now: 1, giver: 'O', giverName: 'Olaf', to: 'M', toName: 'Mia', give: { erz: 3000, kristall: 0, plasma: 0 }, targetMax: 5000, giverMax: 20_000, reqId: 'give-0001' }
    const a = storeGive(base, o)
    if (!a.ok) throw new Error(a.err)
    expect(a.next.res.erz).toBe(7000)
    expect(a.next.got.M).toBe(3000)
    expect(storeGive(a.next, o).ok && (storeGive(a.next, o) as { dup?: boolean }).dup).toBe(true)
    const b = storeGive(a.next, { ...o, reqId: 'give-0002' })
    expect(!b.ok && b.err).toContain('heute noch 2.000')
    const c = storeGive(a.next, { ...o, reqId: 'give-0003', to: 'R', toName: 'Rob', giverMax: 4000 })
    expect(c.ok).toBe(false)
    const d = storeGive(base, { ...o, give: { erz: 20_000, kristall: 0, plasma: 0 } })
    expect(!d.ok && d.err).toContain('nicht im Herdenlager')
  })
  it('Eingaben und Not', () => {
    expect(parseStoreRes({ erz: 10 })).toEqual({ erz: 10, kristall: 0, plasma: 0 })
    expect(parseStoreRes({ erz: 1.5 })).toBeNull()
    expect(parseStoreRes({ erz: -1 })).toBeNull()
    expect(parseStoreRes({})).toBeNull()
    expect(parseStoreRes({ erz: 999_999_999 })).toBeNull()
    expect(parseReqId('abc')).toBe('')
    expect(parseReqId('abcdef-1')).toBe('abcdef-1')
    expect(inNeed({ erz: 100, kristall: 9999, plasma: 0 }, { erz: 50, kristall: 0, plasma: 0 }, 1000)).toBe(true)
    expect(inNeed({ erz: 900, kristall: 0, plasma: 0 }, { erz: 50, kristall: 0, plasma: 0 }, 1000)).toBe(false)
    expect(storeCap(herd({ k2: { tech: { lager: 2 } } }))).toBe(STORE_BASE_CAP + 100_000)
  })
})

describe('k2 Kalender', () => {
  it('prüft Termine', () => {
    expect(parseEvent({ kind: 'x', at: NOW + 1e7 }, NOW)).toContain('Terminart')
    expect(parseEvent({ kind: 'rally', at: NOW + 1000 }, NOW)).toContain('fünf Minuten')
    expect(parseEvent({ kind: 'rally', at: NOW + 40 * 86_400_000 }, NOW)).toContain('30 Tage')
    expect(parseEvent({ kind: 'meet', at: NOW + 3_600_000, title: '  ' }, NOW)).toEqual({ kind: 'meet', title: 'Treffen', at: NOW + 3_600_000 })
    expect(parseEvent({ kind: 'duel', at: NOW + 3_600_000, title: 'Los\u200B  geht' }, NOW)).toMatchObject({ title: 'Los geht' })
  })
  it('entfernt alte Termine, sortiert, zählt Zusagen nur von Mitgliedern', () => {
    const mk = (id: string, at: number): K2Event => ({ id, kind: 'meet', title: id, at, by: 'L', byName: 'Lena', rsvp: { L: 'y', M: 'm', X: 'y', R: 'n' } })
    const list = eventsPrune([mk('b', NOW + 5000), mk('old', NOW - K2_EVENT_KEEP_MS - 1), mk('a', NOW + 1000)], NOW)
    expect(list.map((e) => e.id)).toEqual(['a', 'b'])
    expect(rsvpCount(list[0], ['L', 'M', 'R'])).toEqual({ y: 1, m: 1, n: 1 })
  })
})

describe('k2 Umfragen', () => {
  const poll = (extra: Partial<K2Poll> = {}): K2Poll => ({ id: 'p', q: 'Frage?', opts: ['A', 'B', 'C'], by: 'L', byName: 'Lena', at: NOW, until: NOW + 1000, votes: { M: 1, R: 1, L: 0, X: 2 }, ...extra })
  it('prüft die Eingabe', () => {
    expect(parsePoll({ q: 'Wann?', opts: ['Heute', 'Morgen'] })).toEqual({ q: 'Wann?', opts: ['Heute', 'Morgen'] })
    expect(parsePoll({ q: 'ab', opts: ['a', 'b'] })).toContain('3 Zeichen')
    expect(parsePoll({ q: 'Wann?', opts: ['Heute'] })).toContain('2 bis 4')
    expect(parsePoll({ q: 'Wann?', opts: ['1', '2', '3', '4', '5'] })).toContain('2 bis 4')
    expect(parsePoll({ q: 'Wann?', opts: ['A', 'a'] })).toContain('unterscheiden')
    expect(parsePoll({ q: 'Wann?', opts: 'A' })).toContain('2 bis 4')
  })
  it('zählt nur Mitglieder und beendet nach Ablauf', () => {
    expect(pollTally(poll(), ['L', 'M', 'R'])).toEqual([1, 2, 0])
    expect(pollOpen(poll(), NOW)).toBe(true)
    expect(pollOpen(poll(), NOW + 1000)).toBe(false)
    expect(pollOpen(poll({ closed: true }), NOW)).toBe(false)
  })
  it('behält höchstens sechs und verwirft alte beendete', () => {
    const many = Array.from({ length: 9 }, (_, i) => poll({ id: 'p' + i, at: NOW + i, until: NOW + 99_999_999 }))
    expect(pollsPrune(many, NOW)).toHaveLength(6)
    const old = poll({ id: 'old', until: NOW - 8 * 86_400_000 })
    expect(pollsPrune([old, poll({ id: 'new', until: NOW + 5 })], NOW).map((p) => p.id)).toEqual(['new'])
  })
})

describe('k2 Erfolge', () => {
  it('erkennt erreichte Meilensteine und trägt keine doppelt ein', () => {
    const h = herd({ monument: { level: 5, pts: 0, donors: { L: 600_000, O: 500_000 } }, bossKills: 1, k2: { cnt: { rallies: 10 }, ach: { bau5: 5 } } })
    const n = achNew(h)
    expect(n).toEqual(expect.arrayContaining(['rally1', 'rally10', 'boss1', 'spende1m']))
    expect(n).not.toContain('bau5')
    expect(n).not.toContain('bau10')
    expect(achUnlocked(h).map((a) => a.key)).toEqual(['bau5'])
  })
  it('hat eindeutige Schlüssel und Fortschritt ohne Daten', () => {
    expect(new Set(K2_ACH.map((a) => a.key)).size).toBe(K2_ACH.length)
    expect(achNew(herd())).toEqual([])
  })
})

describe('k2 Aushang', () => {
  it('prüft und bewertet', () => {
    expect(parseRecruit({ on: true, lang: 'xx', act: 'mid', goal: 'build' }, NOW)).toContain('Sprache')
    expect(parseRecruit({ on: true, lang: 'de', act: 'x', goal: 'build' }, NOW)).toContain('Aktivität')
    expect(parseRecruit({ on: true, lang: 'de', act: 'mid', goal: 'x' }, NOW)).toContain('Ziel')
    const ad = parseRecruit({ on: true, lang: 'de', act: 'mid', goal: 'build', text: ' Wir bauen  ' }, NOW)
    expect(ad).toMatchObject({ on: true, text: 'Wir bauen' })
    const h = herd({ k2: { recruit: ad } })
    expect(adScore(h, { lang: 'de', goal: 'build' })).toBe(5)
    expect(adScore(h, { lang: 'en' })).toBe(0)
    expect(adScore(herd({ newbie: true, k2: { recruit: ad } }), { lang: 'de' })).toBe(-1)
    expect(adScore(herd({ memberCount: 20, k2: { recruit: ad } }), { lang: 'de' })).toBe(-1)
    expect(adScore(herd({ k2: { recruit: { ...(ad as object), on: false } } }), { lang: 'de' })).toBe(-1)
  })
})

describe('k2 Wochenbericht', () => {
  const prev = prevWeekId(NOW)
  it('Vorwoche kommt aus dem Wochenziel', () => {
    const h = herd({ goal: { week: prev, pts: 120, by: { L: 70, M: 50, X: 99 } }, monument: { level: 3, pts: 0, donors: {} }, k2: { ach: { bau5: Date.UTC(2026, 2, 5) } } })
    const r = buildReport(h, NOW)
    expect(r).toMatchObject({ week: prev, pts: 120, monument: 3, done: true })
    expect(r!.top.map((t) => t.name)).toEqual(['Lena', 'Mia'])
    expect(r!.ach).toEqual(['bau5'])
  })
  it('liefert nichts für andere Wochen, nutzt sonst den gespeicherten Abzug', () => {
    expect(buildReport(herd({ goal: { week: weekId(NOW), pts: 5, by: {} } }), NOW)).toBeNull()
    const rep = { week: prev, pts: 7, target: 50, top: [], ach: [], monument: 0, done: false }
    expect(weeklyReport(herd({ goal: { week: weekId(NOW), pts: 5, by: {} }, k2: { rep } }), NOW)).toEqual(rep)
    expect(weeklyReport(herd({ k2: { rep: { ...rep, week: 'w1' } } }), NOW)).toBeNull()
  })
})
