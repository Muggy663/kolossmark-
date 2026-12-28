import { describe, it, expect } from 'vitest'
import {
  duelOptions, duelEarliest, berlinHour, berlinTime, pickStart, duelPhase, duelBlock, herdsSimilar, herdPower, scoreDuel, duelWinner, duelChronit, duelTitle,
  DUEL_RESPOND_MS, DUEL_LEAD_MS, DUEL_MEMBER_CAP, DUEL_PAIR_CAP, DUEL_MIN_AGE_MS, DUEL_WINDOW_MS, type DuelEvent, type DuelDoc,
} from './p7war'
import {
  parseFriendQuery, makeFriendCode, giftBlock, giftsLeft, recvAfter, activityOf, friendDuoBlock, giftDay, FRIEND_CODE_RE, GIFT_RECV_DAILY, GIFT_SEND_MIN_AGE_MS, DUO_FRIEND_MIN_MS,
} from './p7friends'
import { allyMarkenShare, friendAllyShare, companionShare } from './dungeon'

const H = 3_600_000, DAY = 86_400_000

describe('Herdenduell: Fensterwahl', () => {
  it('liefert drei Startzeiten zu verschiedenen Tageszeiten (Berlin) mit 48 h Vorlauf nach der Antwortfrist', () => {
    const now = Date.UTC(2027, 0, 15, 12, 0, 0)
    const o = duelOptions(duelEarliest(now))
    expect(o).toHaveLength(3)
    expect(o.map(berlinHour)).toEqual([10, 16, 20])
    expect(new Set(o).size).toBe(3)
    for (const s of o) expect(s - now).toBeGreaterThanOrEqual(DUEL_RESPOND_MS + DUEL_LEAD_MS)
    // höchstens gut 3 Tage nach dem frühesten Zeitpunkt
    for (const s of o) expect(s - duelEarliest(now)).toBeLessThan(4 * DAY)
  })
  it('Sommerzeit: 20 Uhr Berlin ist im Sommer 18 Uhr UTC, im Winter 19 Uhr UTC', () => {
    expect(new Date(berlinTime(2027, 7, 10, 20)).getUTCHours()).toBe(18)
    expect(new Date(berlinTime(2027, 1, 10, 20)).getUTCHours()).toBe(19)
  })
  it('über Monats- und Jahresgrenze', () => {
    const o = duelOptions(Date.UTC(2027, 11, 30, 23, 0, 0))
    expect(o.map(berlinHour)).toEqual([10, 16, 20])
    expect(o[0]).toBeGreaterThanOrEqual(Date.UTC(2027, 11, 30, 23, 0, 0))
  })
  const d = { options: [1000 * H, 1030 * H, 1060 * H], respondBy: 100 * H }
  it('pickStart: gültige Wahl, rechtzeitig, mit Vorlauf', () => {
    expect(pickStart(d, 1, 90 * H)).toBe(1030 * H)
    expect(pickStart(d, 3, 90 * H)).toBeNull()
    expect(pickStart(d, '1', 90 * H)).toBeNull()
    expect(pickStart(d, -1, 90 * H)).toBeNull()
    expect(pickStart(d, 0, 101 * H)).toBeNull()          // Frist vorbei
    expect(pickStart(d, 0, 1000 * H - 47 * H)).toBeNull() // zu spät (und Frist)
  })
  it('Phasen', () => {
    const p = { status: 'proposed' as const, respondBy: 100 }
    expect(duelPhase(p, 50)).toBe('proposed')
    expect(duelPhase(p, 101)).toBe('expired')
    const s = { status: 'scheduled' as const, respondBy: 0, start: 1000, end: 1000 + DUEL_WINDOW_MS }
    expect(duelPhase(s, 999)).toBe('scheduled')
    expect(duelPhase(s, 1000)).toBe('running')
    expect(duelPhase(s, 1000 + DUEL_WINDOW_MS)).toBe('ended')
    expect(duelPhase({ status: 'done', respondBy: 0 } as Pick<DuelDoc, 'status' | 'respondBy'>, 5)).toBe('done')
  })
})

describe('Herdenduell: Schutz', () => {
  const now = 100 * DAY
  const ok = { memberCount: 6, createdAt: now - 30 * DAY, open: null as null }
  it('normale Herde darf', () => expect(duelBlock(ok, now, true)).toBeNull())
  it('Einsteiger-Herde (Flag, jung, zu klein) ist ausgenommen', () => {
    expect(duelBlock({ ...ok, newbie: true }, now, false)).toMatch(/zu neu/)
    expect(duelBlock({ ...ok, createdAt: now - DUEL_MIN_AGE_MS + 1 }, now, false)).toMatch(/zu neu/)
    expect(duelBlock({ ...ok, memberCount: 2 }, now, true)).toMatch(/mindestens 3/)
  })
  it('ein Duell je Herde gleichzeitig, danach Abkühlzeit', () => {
    expect(duelBlock({ ...ok, open: 'scheduled' }, now, true)).toMatch(/schon ein Duell/)
    expect(duelBlock({ ...ok, open: 'expired' }, now, true)).toBeNull()
    expect(duelBlock({ ...ok, p7cool: now + 1 }, now, true)).toMatch(/Duellpause/)
    expect(duelBlock({ ...ok, p7cool: now }, now, true)).toBeNull()
  })
  it('nur ähnlich starke Herden', () => {
    expect(herdsSimilar({ members: 10, power: 1000 }, { members: 12, power: 1500 })).toBe(true)
    expect(herdsSimilar({ members: 10, power: 1000 }, { members: 12, power: 2100 })).toBe(false)
    expect(herdsSimilar({ members: 4, power: 1000 }, { members: 10, power: 1000 })).toBe(false)
    expect(herdsSimilar({ members: 3, power: 0 }, { members: 3, power: 0 })).toBe(true)
  })
  it('Herdenstärke zählt die acht Stärksten', () => expect(herdPower([5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 100])).toBe(100 + 5 + 6))
})

describe('Herdenduell: Punkte', () => {
  const A = { id: 'A', members: ['a1', 'a2', 'a3'] }
  const B = { id: 'B', members: ['b1', 'b2', 'b3'] }
  const S = 1000, E = S + DUEL_WINDOW_MS
  const atk = (at: number, a: string, ah: string, d: string, won: boolean): DuelEvent => ({ at, k: 'atk', a, ah, d, won })
  it('Erfolgreicher Angriff 3, abgewehrter Angriff 2 für den Verteidiger', () => {
    const r = scoreDuel([atk(S + 1, 'a1', 'A', 'b1', true), atk(S + 2, 'b2', 'B', 'a2', false), atk(S + 3, 'a3', 'A', 'b3', false)], S, E, A, B)
    expect(r.a).toBe(3 + 2)   // a1 gewinnt (3) + a2 wehrt b2 ab (2)
    expect(r.b).toBe(2)       // b3 wehrt a3 ab
    expect(r.by).toEqual({ a1: 3, a2: 2, b3: 2 })
  })
  it('nur Fenster, nur Mitglieder der beiden Herden', () => {
    const r = scoreDuel([atk(S - 1, 'a1', 'A', 'b1', true), atk(E, 'a1', 'A', 'b1', true), atk(S + 5, 'a1', 'A', 'x9', true), atk(S + 6, 'x1', 'A', 'b1', true), atk(S + 7, 'a1', 'A', 'a2', true)], S, E, A, B)
    expect(r.a + r.b).toBe(0)
  })
  it('gleicher Angreifer gegen dasselbe Ziel zählt nur begrenzt', () => {
    const ev = Array.from({ length: 6 }, (_, i) => atk(S + i, 'a1', 'A', 'b1', true))
    expect(scoreDuel(ev, S, E, A, B).a).toBe(3 * DUEL_PAIR_CAP)
  })
  it('ein Mitglied trägt höchstens 15 Punkte bei', () => {
    const ev = ['b1', 'b2', 'b3'].flatMap((d, k) => [0, 1].map((i) => atk(S + k * 10 + i, 'a1', 'A', d, true)))   // 6 Angriffe = 18 Punkte
    const r = scoreDuel(ev, S, E, A, B)
    expect(r.by.a1).toBe(DUEL_MEMBER_CAP)
    expect(r.a).toBe(DUEL_MEMBER_CAP)
  })
  it('Urkoloss-Schaden: 1 Punkt je 20.000, höchstens 5', () => {
    const r = scoreDuel([{ at: S + 1, k: 'boss', a: 'a1', ah: 'A', dmg: 45_000 }, { at: S + 2, k: 'boss', a: 'b1', ah: 'B', dmg: 900_000 }, { at: S + 3, k: 'boss', a: 'b2', ah: 'B', dmg: 10_000 }, { at: S + 4, k: 'boss', a: 'zz', ah: 'A', dmg: 90_000 }], S, E, A, B)
    expect(r.a).toBe(2)
    expect(r.b).toBe(5)
  })
  it('Sieger, Unentschieden, ohne Ergebnis', () => {
    expect(duelWinner(10, 4)).toBe('a')
    expect(duelWinner(3, 9)).toBe('b')
    expect(duelWinner(8, 7)).toBe('draw')
    expect(duelWinner(3, 2)).toBe('void')
  })
  it('Chronit 10/5, nur mit Beitrag, nicht ohne Ergebnis', () => {
    expect(duelChronit('a', 'a', 3)).toBe(10)
    expect(duelChronit('a', 'b', 2)).toBe(5)
    expect(duelChronit('draw', 'a', 1)).toBe(5)
    expect(duelChronit('a', 'a', 0)).toBe(0)
    expect(duelChronit('void', 'a', 9)).toBe(0)
  })
  it('Ehrentitel', () => {
    expect(duelTitle(0)).toBeNull()
    expect(duelTitle(1)?.name).toBe('Herausforderer')
    expect(duelTitle(4)?.name).toBe('Wettstreiter')
    expect(duelTitle(10)?.name).toBe('Duellmeister')
  })
})

describe('Freunde und Geschenke', () => {
  const now = Date.UTC(2027, 2, 3, 12)
  const friend = { name: 'Zora', since: now - 5 * DAY }
  const base = { senderAge: 10 * DAY, friend, recv: undefined, now }
  it('Name oder Code', () => {
    expect(parseFriendQuery('KM-ABCD2345')).toEqual({ kind: 'code', code: 'ABCD2345' })
    expect(parseFriendQuery('abcd2345')).toEqual({ kind: 'name', name: 'abcd2345' })
    expect(parseFriendQuery('  Zora  ')).toEqual({ kind: 'name', name: 'zora' })
    expect(parseFriendQuery('a/b')).toBeNull()
    expect(parseFriendQuery(5)).toBeNull()
    expect(parseFriendQuery('x'.repeat(61))).toBeNull()
  })
  it('Codes passen zum Muster', () => {
    for (let i = 0; i < 50; i++) expect(makeFriendCode(Math.random)).toMatch(FRIEND_CODE_RE)
    expect(makeFriendCode(() => 0.999999)).toMatch(FRIEND_CODE_RE)
  })
  it('Geschenk geht', () => expect(giftBlock(base)).toBeNull())
  it('Konten unter 3 Tagen dürfen nicht senden', () => {
    expect(giftBlock({ ...base, senderAge: GIFT_SEND_MIN_AGE_MS - 1 })).toMatch(/zu neu/)
    expect(giftBlock({ ...base, senderAge: GIFT_SEND_MIN_AGE_MS })).toBeNull()
    expect(giftBlock({ ...base, senderAge: undefined })).toBeNull()
  })
  it('einmal täglich je Freund', () => {
    expect(giftBlock({ ...base, friend: { ...friend, sent: giftDay(now) } })).toMatch(/schon etwas geschickt/)
    expect(giftBlock({ ...base, friend: { ...friend, sent: giftDay(now - DAY) } })).toBeNull()
    expect(giftBlock({ ...base, friend: undefined })).toMatch(/keiner deiner Freunde/)
  })
  it('Tageslimit empfangener Geschenke', () => {
    let recv = undefined as ReturnType<typeof recvAfter> | undefined
    for (let i = 0; i < GIFT_RECV_DAILY; i++) { expect(giftBlock({ ...base, recv })).toBeNull(); recv = recvAfter(recv, now, 'F' + i) }
    expect(giftsLeft(recv, now)).toBe(0)
    expect(giftBlock({ ...base, recv })).toMatch(/genug Geschenke/)
    // am nächsten Tag wieder frei
    expect(giftsLeft(recv, now + DAY)).toBe(GIFT_RECV_DAILY)
    expect(recvAfter(recv, now + DAY, 'X').n).toBe(1)
  })
  it('grobe Aktivität', () => {
    expect(activityOf(now - 2 * H, now)).toBe('today')
    expect(activityOf(now - 3 * DAY, now)).toBe('week')
    expect(activityOf(now - 20 * DAY, now)).toBe('longer')
  })
})

describe('Tauchgang zu zweit: Begleiter', () => {
  it('Freunde bekommen ein Drittel, Herdenmitglieder die Hälfte (mindestens 1)', () => {
    expect(allyMarkenShare(12)).toBe(6)
    expect(friendAllyShare(12)).toBe(4)
    expect(companionShare(12, true)).toBe(4)
    expect(companionShare(12, false)).toBe(6)
    expect(friendAllyShare(1)).toBe(1)
    expect(friendAllyShare(0)).toBe(1)
  })
  it('Freundschaft muss 24 h alt sein', () => {
    const now = 10 * DAY
    expect(friendDuoBlock(undefined, now)).toBe('ist kein Freund')
    expect(friendDuoBlock({ name: 'x', since: now - DUO_FRIEND_MIN_MS + 1 }, now)).toMatch(/kurzem/)
    expect(friendDuoBlock({ name: 'x', since: now - DUO_FRIEND_MIN_MS }, now)).toBeNull()
  })
})
