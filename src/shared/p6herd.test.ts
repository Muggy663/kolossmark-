import { describe, it, expect } from 'vitest'
import {
  monumentCost, monumentPoints, monumentMult, monumentApply, monumentTotal, MONUMENT_MAX, MONUMENT_DONORS_MAX,
  parseBanner, bannerOf, BANNER_DEFAULT, roleScore, roleContribution, roleTarget, roleViews, rolesOf,
  toggleReaction, pinsApply, countMentions, teamPoints, REACTION_MAX_USERS, isReaction, type ChatPin, type HerdRolesDoc,
} from './p6herd'

describe('Herdenbauwerk', () => {
  it('Kosten wachsen, Bonus ist gedeckelt', () => {
    expect(monumentCost(1)).toBe(20000)
    expect(monumentCost(2)).toBe(30000)
    expect(monumentCost(10)).toBeGreaterThan(monumentCost(9))
    expect(monumentMult(null)).toBe(1)
    expect(monumentMult({ level: 3 })).toBeCloseTo(1.03)
    expect(monumentMult({ level: 99 })).toBeCloseTo(1.1)
    expect(monumentMult({ level: -4 })).toBe(1)
  })
  it('Punkte wiegen Rohstoffe', () => {
    expect(monumentPoints({ erz: 1000, kristall: 1000, plasma: 1000 })).toBe(5500)
  })
  it('Spende füllt Stufen auf und merkt Überschuss', () => {
    const r = monumentApply(null, 'a', 25000)
    expect(r.next.level).toBe(1)
    expect(r.next.pts).toBe(5000)
    expect(r.ups).toBe(1)
    expect(r.next.donors.a).toBe(25000)
    const r2 = monumentApply(r.next, 'b', 25000)
    expect(r2.next.level).toBe(2)
    expect(r2.next.pts).toBe(0)
    expect(r2.next.donors).toEqual({ a: 25000, b: 25000 })
  })
  it('Auf Stufe 10 wird nichts mehr angenommen', () => {
    const full = { level: MONUMENT_MAX, pts: 0, donors: {} }
    const r = monumentApply(full, 'a', 1000)
    expect(r.used).toBe(0)
    expect(r.next.donors).toEqual({})
    const big = monumentApply(null, 'a', 1e9)
    expect(big.next.level).toBe(MONUMENT_MAX)
    expect(big.used).toBe(monumentTotal(big.next))
  })
  it('Spenderliste bleibt begrenzt', () => {
    let m = null as ReturnType<typeof monumentApply>['next'] | null
    for (let i = 0; i < MONUMENT_DONORS_MAX + 5; i++) m = monumentApply(m, 'u' + i, 10 + i).next
    expect(Object.keys(m!.donors).length).toBe(MONUMENT_DONORS_MAX)
    expect(m!.donors['u0']).toBeUndefined()
  })
})

describe('Banner', () => {
  it('prüft Eingaben', () => {
    expect(parseBanner({ c: 1, c2: 2, i: 'crown', p: 'stars' })).toEqual({ c: 1, c2: 2, i: 'crown', p: 'stars' })
    expect(parseBanner({ c: 99, c2: 2, i: 'crown', p: 'stars' })).toBeNull()
    expect(parseBanner({ c: 1, c2: 2, i: '<script>', p: 'stars' })).toBeNull()
    expect(parseBanner({ c: 1.5, c2: 2, i: 'crown', p: 'none' })).toBeNull()
    expect(parseBanner(null)).toBeNull()
    expect(bannerOf(undefined)).toEqual(BANNER_DEFAULT)
  })
})

describe('Rollenquests', () => {
  it('Rollenwert zählt passende Statistiken', () => {
    expect(roleScore('sammler', { donated: 10000, trades: 2 })).toBe(7)
    expect(roleScore('kaempfer', { raidsWon: 2, rallies: 1 })).toBe(5)
    expect(roleScore('kundschafter', { scouts: 3, expeditions: 1, defends: 1 })).toBe(5)
    expect(roleScore('kaempfer', undefined)).toBe(0)
  })
  it('Beitrag ist gedeckelt und nie negativ', () => {
    expect(roleContribution('kaempfer', 10, { raidsWon: 8 })).toBe(0)
    expect(roleContribution('kaempfer', 10, { raidsWon: 500 })).toBe(20)
    expect(roleContribution('kaempfer', 10, { raidsWon: 15 })).toBe(5)
  })
  it('Ziel wächst mit den Teilnehmern', () => {
    expect(roleTarget(0)).toBe(20)
    expect(roleTarget(5)).toBe(50)
  })
  it('Ansicht zählt nur Mitglieder und alte Wochen verfallen', () => {
    const d: HerdRolesDoc = { week: 'w5', picks: { a: { role: 'sammler', base: 0 }, b: { role: 'sammler', base: 0 }, x: { role: 'kaempfer', base: 0 } }, prog: { a: 12, b: 30, x: 99 } }
    const v = roleViews(d, 'w5', ['a', 'b'])
    expect(v[0]).toMatchObject({ role: 'sammler', picked: 2, total: 32, target: 20, done: true })
    expect(v[1]).toMatchObject({ role: 'kaempfer', picked: 0, total: 0, done: false })
    expect(rolesOf(d, 'w6').picks).toEqual({})
    expect(roleViews(d, 'w6', ['a'])[0].picked).toBe(0)
  })
})

describe('Chat', () => {
  it('Reaktion schaltet um und bleibt begrenzt', () => {
    let m = toggleReaction(null, 'fire', 'a')
    expect(m.fire).toEqual(['a'])
    m = toggleReaction(m, 'fire', 'b')
    expect(m.fire).toEqual(['a', 'b'])
    m = toggleReaction(m, 'fire', 'a')
    expect(m.fire).toEqual(['b'])
    m = toggleReaction(m, 'fire', 'b')
    expect(m.fire).toBeUndefined()
    let big = {}
    for (let i = 0; i < REACTION_MAX_USERS + 5; i++) big = toggleReaction(big, 'like', 'u' + i)
    expect((big as { like: string[] }).like.length).toBe(REACTION_MAX_USERS)
    expect(isReaction('like')).toBe(true)
    expect(isReaction('💀')).toBe(false)
  })
  it('höchstens drei Pins', () => {
    const p = (id: string): ChatPin => ({ id, uid: 'l', name: 'L', text: id, at: 1 })
    let pins = pinsApply([], p('1'), null)!
    pins = pinsApply(pins, p('2'), null)!
    pins = pinsApply(pins, p('3'), null)!
    expect(pins.map((x) => x.id)).toEqual(['3', '2', '1'])
    expect(pinsApply(pins, p('4'), null)).toBeNull()
    expect(pinsApply(pins, p('2'), null)!.length).toBe(3)
    expect(pinsApply(pins, null, '2')!.map((x) => x.id)).toEqual(['3', '1'])
  })
  it('Erwähnungen werden gezählt', () => {
    const msgs = [
      { uid: 'o', text: 'hallo @Muggy komm', at: 10 },
      { uid: 'o', text: 'mail@Muggy.de', at: 11 },
      { uid: 'me', text: '@Muggy selbst', at: 12 },
      { uid: 'o', text: '@muggy!', at: 3 },
      { uid: 'o', text: '@Muggy2 nein', at: 13 },
    ]
    expect(countMentions(msgs, 'Muggy', 'me', 5)).toBe(1)
    expect(countMentions(msgs, 'Muggy', 'me', 0)).toBe(2)
    expect(countMentions(msgs, '', 'me', 0)).toBe(0)
  })
})

describe('Teamrang', () => {
  it('gewichtet die Teamarbeit', () => {
    expect(teamPoints({ goalPts: 10, helps: 20, rallies: 2, donated: 50000, monumentLevel: 3 })).toBe(50 + 20 + 20 + 10 + 120)
    expect(teamPoints({ goalPts: -5, helps: -1, rallies: 0, donated: 0, monumentLevel: 0 })).toBe(0)
  })
})
