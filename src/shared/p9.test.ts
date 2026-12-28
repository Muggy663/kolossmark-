import { describe, it, expect } from 'vitest'
import { newPlayerState, resolve, startBuild, cloneState, buildTime, cost, NIGHT_PLAN_MAX, type PlayerState } from './economy'
import { generateSystem, makePlayerColossus, HOUR, WORLD_SEED } from './world'
import { chooseSpec, specProd, specAttack, specSpeed, specTradeRate, specOrderFee, SPEC_SWITCH_CHRONIT, SPEC_SWITCH_WAIT_MS, SPEC_MIN_GENLABOR } from './p9branch'
import { baseFleetMults } from './fleetMults'
import {
  ORDER_DAILY_COUNT, ORDER_FEE, ORDER_TTL_MS, afterFee, bumpOrderDaily, checkNewOrder, checkTake, orderRate, orderView, pageLimit, orderFeeOf, type TradeOrder,
} from './p9trade'
import { planBuilds, addNight, removeNight, storageFullAt, hourlyRates, p9Fields } from './p9plan'
import { storageWarnDue, STORAGE_WARN_LEAD_MS } from './p9push'

const { belts } = generateSystem(WORLD_SEED)
const T0 = Date.UTC(2025, 0, 1)
const col = makePlayerColossus(0, 'u1', 'Testkoloss', 'Tester')
const rich = (): PlayerState => { const s = newPlayerState(T0); s.res = { erz: 4500, kristall: 4500, plasma: 2500 }; s.boostUntil = 0; return s }

describe('p9 Zweige', () => {
  it('ohne Wahl sind alle Faktoren exakt 1 (Kampf und Produktion bleiben bitgleich)', () => {
    expect(specProd(undefined)).toBe(1); expect(specAttack(undefined)).toBe(1); expect(specSpeed(undefined)).toBe(1); expect(specTradeRate(undefined)).toBe(1)
    expect(specOrderFee(undefined, ORDER_FEE)).toBe(ORDER_FEE)
    const s = rich()
    const a = baseFleetMults(s, { droneOnly: false })
    const b = baseFleetMults({ ...s, spec: undefined }, { droneOnly: false })
    expect(b).toEqual(a)
  })
  it('Zweig wirkt: Kriegerin Angriff und Tempo, Händlerin Produktion', () => {
    const s = rich()
    const k = baseFleetMults({ ...s, spec: { key: 'kriegerin', at: T0 } }, { droneOnly: false })
    const n = baseFleetMults(s, { droneOnly: false })
    expect(k.attack).toBeCloseTo(n.attack * 1.05); expect(k.speed).toBeCloseTo(n.speed * 1.06)
    const h = baseFleetMults({ ...s, spec: { key: 'haendlerin', at: T0 } }, { droneOnly: false })
    expect(h.attack).toBe(n.attack)
    expect(specProd({ key: 'haendlerin' })).toBe(1.05)
    const base = resolve({ ...rich(), lastUpdate: T0 }, col, belts, T0 + 2 * HOUR)
    const more = resolve({ ...rich(), spec: { key: 'haendlerin', at: T0 }, lastUpdate: T0 }, col, belts, T0 + 2 * HOUR)
    expect(more.res.erz - 4500).toBeGreaterThan((base.res.erz - 4500) * 1.04)
  })
  it('Wahl: erst ab Genlabor 3, erste Wahl gratis, Wechsel kostet und wartet', () => {
    expect(chooseSpec(undefined, 0, SPEC_MIN_GENLABOR - 1, 'kriegerin', T0)).toBe('lab')
    expect(chooseSpec(undefined, 0, 3, 'unsinn', T0)).toBe('unknown')
    const first = chooseSpec(undefined, 10, 3, 'kriegerin', T0)
    expect(first).toEqual({ spec: { key: 'kriegerin', at: T0 }, chronit: 10 })
    const cur = (first as { spec: { key: 'kriegerin'; at: number } }).spec
    expect(chooseSpec(cur, 99, 3, 'kriegerin', T0 + 1)).toBe('same')
    expect(chooseSpec(cur, 99, 3, 'haendlerin', T0 + 1000)).toBe('wait')
    expect(chooseSpec(cur, 5, 3, 'haendlerin', T0 + SPEC_SWITCH_WAIT_MS)).toBe('chronit')
    expect(chooseSpec(cur, 30, 3, 'haendlerin', T0 + SPEC_SWITCH_WAIT_MS)).toEqual({ spec: { key: 'haendlerin', at: T0 + SPEC_SWITCH_WAIT_MS }, chronit: 30 - SPEC_SWITCH_CHRONIT })
  })
  it('Händlerin zahlt weniger Gebühr', () => { expect(specOrderFee({ key: 'haendlerin' }, 0.05)).toBeCloseTo(0.04) })
})

const g = (key: string, amount: number) => ({ key, amount }) as never
const order = (o: Partial<TradeOrder> = {}): TradeOrder => ({ maker: 'a', makerName: 'A', makerHerd: null, give: g('erz', 1000), want: g('kristall', 625), createdAt: T0, expiresAt: T0 + ORDER_TTL_MS, ...o })
describe('p9 Handelsaufträge', () => {
  const old = T0 - 10 * 86_400_000
  it('Kursgrenze: höchstens Faktor 3 in beide Richtungen', () => {
    expect(checkNewOrder(g('erz', 1000), g('kristall', 625), old, T0)).toBeNull()
    expect(checkNewOrder(g('erz', 1000), g('kristall', 1875), old, T0)).toBeNull() // Wert 3000 = Faktor 3
    expect(checkNewOrder(g('erz', 1000), g('kristall', 2000), old, T0)).toBe('rate')
    expect(checkNewOrder(g('erz', 3000), g('kristall', 500), old, T0)).toBe('rate')
    expect(orderRate(g('erz', 1000), g('plasma', 333))).toBeCloseTo(0.999, 2)
  })
  it('Eingaben und neue Konten', () => {
    expect(checkNewOrder(g('erz', 10), g('erz', 10), old, T0)).toBe('same')
    expect(checkNewOrder(g('gold', 10), g('erz', 10), old, T0)).toBe('key')
    expect(checkNewOrder(g('erz', 0), g('kristall', 10), old, T0)).toBe('amount')
    expect(checkNewOrder(g('erz', 1.5), g('kristall', 10), old, T0)).toBe('amount')
    expect(checkNewOrder(g('erz', 100), g('kristall', 60), T0 - 2 * 86_400_000, T0)).toBe('young')
    expect(checkNewOrder(g('erz', 100), g('kristall', 60), T0 - 3 * 86_400_000, T0)).toBeNull()
  })
  it('Gebühr verbrennt 5 % (aufgerundet, nie mehr als die Menge)', () => {
    expect(orderFeeOf(1000)).toBe(50); expect(afterFee(1000)).toBe(950); expect(afterFee(1)).toBe(0); expect(orderFeeOf(3)).toBe(1)
    expect(afterFee(1000, 0.04)).toBe(960)
  })
  it('Annahme: nicht eigener, nicht abgelaufener, nicht neuer Konten', () => {
    const o = order()
    expect(checkTake(o, { uid: 'a', joinedAt: old }, T0 + 1)).toBe('own')
    expect(checkTake(o, { uid: 'b', joinedAt: old }, T0 + ORDER_TTL_MS)).toBe('expired')
    expect(checkTake(o, { uid: 'b', joinedAt: T0 }, T0 + 1)).toBe('young')
    expect(checkTake(o, { uid: 'b', joinedAt: old }, T0 + 1)).toBeNull()
  })
  it('Mehrfachkonten: in derselben Herde nur Kurse bis 1,5', () => {
    const extreme = order({ makerHerd: 'h1', give: g('erz', 1000), want: g('kristall', 1000) }) // Kurs 1,6
    expect(checkTake(extreme, { uid: 'b', joinedAt: old, herd: 'h1' }, T0 + 1)).toBe('herd')
    expect(checkTake(extreme, { uid: 'b', joinedAt: old, herd: 'h2' }, T0 + 1)).toBeNull()
    expect(checkTake(order({ makerHerd: 'h1' }), { uid: 'b', joinedAt: old, herd: 'h1' }, T0 + 1)).toBeNull()
  })
  it('Tageslimit zählt je Tag und setzt am nächsten Tag zurück', () => {
    let d = undefined as ReturnType<typeof bumpOrderDaily> | undefined
    for (let i = 0; i < ORDER_DAILY_COUNT; i++) { d = bumpOrderDaily(d ?? undefined, 'd1', 100); expect(d).not.toBeNull() }
    expect(bumpOrderDaily(d ?? undefined, 'd1', 100)).toBeNull()
    expect(bumpOrderDaily(d ?? undefined, 'd2', 100)).toEqual({ day: 'd2', n: 1, v: 100 })
    expect(bumpOrderDaily(undefined, 'd1', 1_000_000)).toBeNull()
  })
  it('Liste: Seitengröße begrenzt, Ansicht ohne Treuhand-Interna', () => {
    expect(pageLimit(undefined)).toBe(20); expect(pageLimit(500)).toBe(30); expect(pageLimit(0)).toBe(1); expect(pageLimit('x')).toBe(20)
    const v = orderView('x', order(), 'a', T0)
    expect(v).toMatchObject({ id: 'x', mine: true, maker: 'ich', expired: false })
    expect(orderView('x', order(), 'b', T0 + ORDER_TTL_MS).expired).toBe(true)
    expect(JSON.stringify(v)).not.toContain('makerHerd')
  })
})

describe('p9 Planer', () => {
  it('plant leistbare Ausbauten in sinnvoller Reihenfolge innerhalb des Fensters', () => {
    const s = rich()
    const p = planBuilds(s, 4, T0)
    expect(p.steps.length).toBeGreaterThan(0)
    let t = 0
    for (const st of p.steps) { expect(st.startH).toBeGreaterThanOrEqual(t - 1e-9); expect(st.endH).toBeLessThanOrEqual(4 + 1e-9); t = st.endH }
    expect(['erzbohrer', 'kristallsieb', 'plasmazapfer']).toContain(p.steps[0].building)
  })
  it('längeres Fenster schafft mindestens so viel; ohne Rohstoffe wartet der Plan auf Produktion', () => {
    const s = rich()
    expect(planBuilds(s, 12, T0).steps.length).toBeGreaterThanOrEqual(planBuilds(s, 2, T0).steps.length)
    const poor = newPlayerState(T0); poor.res = { erz: 0, kristall: 0, plasma: 0 }; poor.boostUntil = 0
    const p = planBuilds(poor, 2, T0)
    for (const st of p.steps) expect(st.startH).toBeGreaterThan(0)
  })
  it('zählt laufenden Bau mit und ändert den Spielstand nicht', () => {
    const s = rich()
    const run = startBuild(s, 'erzbohrer', T0) as PlayerState
    const snap = JSON.stringify(run)
    const p = planBuilds(run, 8, T0)
    expect(JSON.stringify(run)).toBe(snap)
    expect(p.steps[0]?.building === 'erzbohrer' ? p.steps[0].level : 3).toBeGreaterThanOrEqual(3)
  })
  it('Lager-voll-Zeitpunkt: 0 wenn voll, sonst in der Zukunft; wird mit dem Spielstand gespeichert', () => {
    const s = newPlayerState(T0); s.boostUntil = 0
    const at = storageFullAt(s)
    expect(at).toBeGreaterThan(T0)
    const full = cloneState(s); full.res = { erz: 1e9, kristall: 1e9, plasma: 1e9 }
    expect(storageFullAt(full)).toBe(0)
    expect(p9Fields(s).fullAt).toBe(at)
    expect(hourlyRates(s).erz).toBeGreaterThan(0)
  })
})

describe('p9 Nachtliste', () => {
  it('höchstens drei Einträge, nichts wird beim Vormerken bezahlt', () => {
    let s = startBuild(rich(), 'erzbohrer', T0) as PlayerState
    const before = { ...s.res }
    for (const b of ['kristallsieb', 'plasmazapfer', 'erzbohrer'] as const) { const r = addNight(s, b, T0); expect(typeof r).not.toBe('string'); s = r as PlayerState }
    expect(s.nightPlan).toEqual(['kristallsieb', 'plasmazapfer', 'erzbohrer'])
    expect(s.res).toEqual(before)
    expect(addNight(s, 'lager', T0)).toBe('full')
    expect(NIGHT_PLAN_MAX).toBe(3)
  })
  it('startet nacheinander, sobald der Bauplatz frei ist, und bezahlt genau einmal', () => {
    let s = rich()
    s = startBuild(s, 'erzbohrer', T0) as PlayerState
    s = addNight(s, 'kristallsieb', T0) as PlayerState
    s = addNight(s, 'plasmazapfer', T0) as PlayerState
    const resBefore = { ...s.res }
    const dur1 = buildTime('erzbohrer', 2, 1)
    const mid = resolve(s, col, belts, T0 + dur1 + 1000)
    expect(mid.buildings.erzbohrer).toBe(2)
    expect(mid.queue?.building).toBe('kristallsieb')
    expect(mid.queue!.startAt).toBe(T0 + dur1)
    expect(mid.nightPlan).toEqual(['plasmazapfer'])
    // Abbuchung: genau die Kosten von Kristallsieb Stufe 2 (Produktion kommt dazu, deshalb nur nach oben abgeschätzt)
    const c = cost('kristallsieb', 2)
    expect(mid.res.erz).toBeGreaterThanOrEqual(resBefore.erz - c.erz - 1)
    const end = resolve(mid, col, belts, T0 + 40 * HOUR)
    expect(end.buildings.kristallsieb).toBe(2); expect(end.buildings.plasmazapfer).toBe(1)
    expect(end.nightPlan ?? []).toEqual([])
    // Ein zweites Auflösen desselben Standes ändert nichts mehr (keine doppelte Abbuchung)
    expect(resolve(end, col, belts, end.lastUpdate).res).toEqual(end.res)
  })
  it('wartet auf Rohstoffe, ohne sich zu verlieren, und startet beim Reichen', () => {
    let s = rich()
    s = startBuild(s, 'erzbohrer', T0) as PlayerState
    s = addNight(s, 'lager', T0) as PlayerState
    s.res = { erz: 0, kristall: 0, plasma: 0 }
    const soon = resolve(s, col, belts, T0 + 5 * 60_000)
    expect(soon.queue?.building).not.toBe('lager')
    expect(soon.nightPlan).toEqual(['lager'])
    const later = resolve(s, col, belts, T0 + 400 * HOUR)
    expect(later.queue?.building === 'lager' || later.buildings.lager === 1).toBe(true)
    expect(later.nightPlan ?? []).toEqual([])
  })
  it('bei freiem Bauplatz startet der erste Eintrag sofort; unmögliche Einträge fallen weg', () => {
    const s = rich()
    const r = addNight(s, 'erzbohrer', T0) as PlayerState
    expect(r.queue?.building).toBe('erzbohrer'); expect(r.nightPlan ?? []).toEqual([])
    const bad = cloneState(s); bad.nightPlan = ['warpkern', 'kristallsieb']
    const out = resolve(bad, col, belts, T0 + 1000)
    expect(out.queue?.building).toBe('kristallsieb')
  })
  it('streichen entfernt spätere Einträge desselben Gebäudes mit', () => {
    let s = startBuild(rich(), 'lager', T0) as PlayerState
    for (const b of ['erzbohrer', 'kristallsieb', 'erzbohrer'] as const) s = addNight(s, b, T0) as PlayerState
    const r = removeNight(s, 0) as PlayerState
    expect(r.nightPlan).toEqual(['kristallsieb'])
    expect(removeNight(s, 9)).toBe('none')
  })
  it('ohne Nachtliste bleibt resolve unverändert', () => {
    const s = rich()
    const a = resolve(startBuild(s, 'erzbohrer', T0) as PlayerState, col, belts, T0 + 3 * HOUR)
    expect(a.nightPlan).toBeUndefined()
    expect(Object.prototype.hasOwnProperty.call(cloneState(s), 'nightPlan')).toBe(false)
  })
})

describe('p9 Lager-Warnung', () => {
  const now = T0
  const base = { fullAt: now + 30 * 60_000, pushTokens: ['t'.repeat(30)] }
  it('meldet in der letzten Stunde vor dem Überlauf, einmal je Füllung', () => {
    expect(storageWarnDue(base, now)).toBe(true)
    expect(storageWarnDue({ ...base, fullAt: now + STORAGE_WARN_LEAD_MS + 1 }, now)).toBe(false)
    expect(storageWarnDue({ ...base, fullAt: now - 1 }, now)).toBe(false)
    expect(storageWarnDue({ ...base, fullPushedAt: base.fullAt - 60_000 }, now)).toBe(false)
    expect(storageWarnDue({ ...base, fullPushedAt: base.fullAt - 20 * 3_600_000 }, now)).toBe(true)
  })
  it('respektiert Abschalten und fehlende Geräte', () => {
    expect(storageWarnDue({ ...base, p9PushOff: true }, now)).toBe(false)
    expect(storageWarnDue({ ...base, pushTokens: [] }, now)).toBe(false)
    expect(storageWarnDue({ fullAt: 0, pushTokens: base.pushTokens }, now)).toBe(false)
  })
})
