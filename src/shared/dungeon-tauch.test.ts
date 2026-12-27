import { describe, it, expect } from 'vitest'
import { autopilot, CARD_USE, ROLE_INFO, CARDS, diveRewardFor, diveRewardPreview, diveMarken, diveChronit, FOES, foeOf, foesSeen, foeFirstDepth, zoneOf, ZONES, RIFT_EVENTS, eventFor, eventOption, applyEvent, foeIntent, lossTip, forecast, MECH_TIP, FX_NAME, diveDef, playDive, playAct, makeSlot, NPC_FOR, ROLES, BERUFUNG_ROLE, type Slot } from './dungeon'
import type { BerufungKey } from './berufung'
const party = (b: BerufungKey, pm: number): Slot[] => ROLES.map((r) => r === BERUFUNG_ROLE[b] ? makeSlot('me', 'Ich', r, { pm, berufung: b }) : makeSlot(NPC_FOR[r].id, NPC_FOR[r].name, r, { pm: Math.min(2.4, Math.max(0.85, pm * 0.85)), npc: true }))
describe('Tauchgang: Gegner, Ereignisse, Hinweise', () => {
  it('jeder Gegner in jeder Tiefe hat Porträt, Name und Beschreibung', () => {
    for (let d = 1; d <= 20; d++) for (const a of diveDef(d, 1).acts) { const f = foeOf(a); expect(FOES[a.name], a.name).toBeTruthy(); expect(f.tag.length).toBeGreaterThan(5); expect(f.img).toMatch(/^[a-z]+$/) }
  })
  it('Tiefe 1 bis 3 bleiben wie bisher, danach wechseln die mittleren Gegner', () => {
    expect(diveDef(1, 1).acts.map((a) => a.name)).toEqual(['Wächter der Brut', 'Der Panzerschwarm', 'Die Brutwächterin'])
    expect(diveDef(3, 1).acts[2].name).toBe('Die Nesselkönigin')
    expect(diveDef(4, 1).acts[2].name).toBe('Der Giftkessel')
    const names = new Set(Array.from({ length: 8 }, (_, i) => diveDef(i + 3, 1).acts[2].name)); expect(names.size).toBe(5)
    expect(diveDef(13, 1).acts).toHaveLength(8)
  })
  it('Lexikon: Gegner werden mit der Tiefe bekannt', () => {
    expect(foesSeen(0)).toEqual([]); expect(foesSeen(1)).toContain('Wächter der Brut'); expect(foesSeen(1)).not.toContain('Die Nesselkönigin')
    expect(foeFirstDepth('Die Nesselkönigin')).toBe(3); expect(foesSeen(30)).toHaveLength(Object.keys(FOES).length)
  })
  it('Zonen wachsen mit der Tiefe', () => { expect(zoneOf(1).key).toBe('zone1'); expect(zoneOf(4).key).toBe('zone2'); expect(zoneOf(7).key).toBe('zone3'); expect(zoneOf(50).key).toBe('zone4'); expect(ZONES).toHaveLength(4) })
  it('Ereignisse sind deterministisch und haben je zwei Antworten', () => {
    expect(eventFor(1700000000000, 1).key).toBe(eventFor(1700000000000, 1).key)
    const seen = new Set(Array.from({ length: 400 }, (_, i) => eventFor(1700000000000 + i * 1000, 1).key)); expect(seen.size).toBe(RIFT_EVENTS.length)
    for (const e of RIFT_EVENTS) { expect(e.options).toHaveLength(2); expect(eventOption(e, 'gibtsnicht')).toBe(e.options[0]); expect(eventOption(e, 'b')).toBe(e.options[1]) }
  })
  it('Ereignis: Bergen heilt, Waffen ausbauen schwächt den Gegner und kostet Hülle, nie bis zum Tod', () => {
    const act = diveDef(1, 1).acts[0]
    const p = party('bollwerk', 1).map((s) => ({ ...s, hull: Math.round(s.maxHull * 0.5) }))
    const wrack = RIFT_EVENTS.find((e) => e.key === 'wrack')!
    const a = applyEvent(p, act, ['seher'], wrack.options[0]); expect(a.slots[0].hull).toBe(Math.round(p[0].hull + p[0].maxHull * 0.2)); expect(a.act.hp).toBe(act.hp); expect(a.used).toEqual(['seher'])
    const b = applyEvent(p, act, ['seher'], wrack.options[1]); expect(b.act.hp).toBe(Math.round(act.hp * 0.9)); expect(b.slots[0].hull).toBeLessThan(p[0].hull)
    const low = p.map((s) => ({ ...s, hull: 5 })); expect(applyEvent(low, act, [], wrack.options[1]).slots.every((s) => s.hull >= 1)).toBe(true)
    const stimme = RIFT_EVENTS.find((e) => e.key === 'stimme')!; expect(applyEvent(p, act, ['seher', 'heiler'], stimme.options[1]).used).toEqual([])
    const full = p.map((s) => ({ ...s, hull: s.maxHull })); expect(applyEvent(full, act, [], wrack.options[0]).slots.every((s) => s.hull <= s.maxHull)).toBe(true)
  })
  it('Hinweise: jede Mechanik hat Tipp und Absicht', () => {
    for (const m of Object.keys(MECH_TIP)) expect(MECH_TIP[m as keyof typeof MECH_TIP].length).toBeGreaterThan(10)
    const boss = diveDef(9, 1).acts.at(-1)!; const lines = foeIntent(boss); expect(lines.length).toBeGreaterThan(boss.mech.length); expect(lines[0]).toContain(String(boss.atk))
  })
  it('Wirkung der Befehle wird gezählt', () => {
    const p = party('bollwerk', 1); const act = diveDef(3, 1).acts[2]
    const ord = Object.fromEntries(p.map((s) => [s.id, { card: s.role === 'waechter' ? 'schildwall' : s.role === 'heiler' ? 'barriere' : s.role === 'seher' ? 'stoerfeld' : 'larven', ability: true }]))
    const r = playAct(p, act, ord)
    expect(r.fx).toBeTruthy(); expect(r.fx!.schildwall).toBeGreaterThan(0); expect(r.fx!.barriere).toBeGreaterThan(0); expect(r.fx!.larvenfokus).toBeGreaterThan(0)
    for (const k of Object.keys(r.fx!)) expect(FX_NAME[k], k).toBeTruthy()
  })
  it('Prognose und Niederlage-Tipp', () => {
    expect(forecast(diveDef(1, 1), party('bollwerk', 1)).won).toBe(true)
    const def = diveDef(14, 1); const f = forecast(def, party('bollwerk', 1)); expect(f.won).toBe(false); expect(f.reached).toBeLessThan(f.total)
    const r = playDive(def, party('bollwerk', 1)); const last = r.acts.at(-1)!
    expect(lossTip(def.acts[r.reachedAct], last).length).toBeGreaterThan(20)
  })
})

describe('Tauchgang v0.102: Runden-Rückblick, Boss-Phase, Ereignisse, Belohnung', () => {
  it('Runden-Rückblick: eine Zeile je Runde, Gegner-Lebenskraft sinkt, Treffer und Heilung stimmen mit den Zahlen überein', () => {
    const p = party('quellwal', 1); const act = diveDef(2, 1).acts[1]
    const r = playAct(p, act, Object.fromEntries(p.map((s) => [s.id, autopilot(s.role, act, 1)])))
    expect(r.tl).toHaveLength(r.rounds)
    expect(r.tl!.map((x) => x.r)).toEqual(Array.from({ length: r.rounds }, (_, i) => i + 1))
    const dealt = r.tl!.reduce((s, x) => s + x.dealt, 0), stat = r.stats.reduce((s, x) => s + x.dmg, 0)
    expect(Math.abs(dealt - stat)).toBeLessThanOrEqual(r.rounds * 4)
    const taken = r.tl!.reduce((s, x) => s + x.hits.reduce((a, h) => a + h.dmg, 0), 0), tstat = r.stats.reduce((s, x) => s + x.taken, 0)
    expect(Math.abs(taken - tstat)).toBeLessThanOrEqual(r.rounds * 8)
    if (r.won) expect(r.tl!.at(-1)!.foe).toBe(0)
    expect(r.tl![0].foe).toBeLessThanOrEqual(100)
  })
  it('Boss-Phase: nur die Brutmutter ab Tiefe 8, sie schlägt in Phase 2 härter und das steht im Verlauf', () => {
    expect(diveDef(8, 1).acts.at(-1)!.phase).toBe(true); expect(diveDef(7, 1).acts.at(-1)!.phase).toBeUndefined(); expect(diveDef(1, 1).acts.some((a) => a.phase)).toBe(false)
    expect(foeIntent(diveDef(8, 1).acts.at(-1)!).some((l) => l.includes('Zweite Phase'))).toBe(true)
    const p = party('bollwerk', 2); const base = { name: 'Test', lore: '', hp: 1600, atk: 40, mech: [] as never[] }
    const ord = (a: typeof base) => Object.fromEntries(p.map((s) => [s.id, autopilot(s.role, a, 0)]))
    const withP = playAct(p, { ...base, phase: true }, ord(base)), without = playAct(p, base, ord(base))
    expect(withP.log.some((l) => l.includes('Zweite Phase'))).toBe(true); expect(without.log.some((l) => l.includes('Zweite Phase'))).toBe(false)
    expect(withP.stats.reduce((s, x) => s + x.taken, 0)).toBeGreaterThan(without.stats.reduce((s, x) => s + x.taken, 0))
  })
  it('neue Ereignisse: Schlüssel einmalig, Antwort a heilt nur, Gegner-Schaden-Faktor wirkt, nie Tod durch Kosten', () => {
    expect(RIFT_EVENTS.length).toBeGreaterThanOrEqual(7); expect(new Set(RIFT_EVENTS.map((e) => e.key)).size).toBe(RIFT_EVENTS.length)
    const act = diveDef(2, 1).acts[1]; const p = party('seher', 1)
    for (const e of RIFT_EVENTS) { const a = e.options[0].fx; expect(a.heal, e.key).toBeGreaterThan(0); expect(a.hullCost, e.key).toBeUndefined(); expect(a.foeHp, e.key).toBeUndefined() }
    const strom = RIFT_EVENTS.find((e) => e.key === 'strom')!
    const r = applyEvent(p, act, [], strom.options[1]); expect(r.act.atk).toBe(Math.round(act.atk * 0.85)); expect(r.act.hp).toBe(act.hp)
    for (const e of RIFT_EVENTS) for (const o of e.options) expect(applyEvent(p.map((s) => ({ ...s, hull: 3 })), act, [], o).slots.every((s) => s.hull >= 1)).toBe(true)
  })
  it('Belohnung: Server und Vorschau rechnen gleich', () => {
    const rw = { chronit: 9, marken: 20, titel: 'X' }
    expect(diveRewardFor(rw, 5, 4)).toEqual({ chronit: 9, marken: 20, titel: 'X', first: true, best: true })
    expect(diveRewardFor(rw, 4, 4)).toEqual({ chronit: 0, marken: 20, titel: null, first: false, best: false })
    expect(diveRewardFor(rw, 2, 4).marken).toBe(6); expect(diveRewardFor({ ...rw, marken: 2 }, 1, 4).marken).toBe(1)
    const pv = diveRewardPreview(4, 3); expect(pv.map((x) => x.depth)).toEqual([5, 6, 7]); expect(pv[0].marken).toBe(diveMarken(5)); expect(pv[0].chronit).toBe(diveChronit(5)); expect(pv[0].titel).toBe('Tiefenmeister')
    expect(pv[2].marken).toBeGreaterThan(pv[0].marken)
  })
  it('Karten-Beispiele und Rollen-Erklärungen sind vollständig', () => {
    for (const r of ROLES) { expect(ROLE_INFO[r].job.length).toBeGreaterThan(10); expect(ROLE_INFO[r].example).toContain('Beispiel'); for (const c of CARDS[r]) expect(CARD_USE[c.key], c.key).toBeTruthy() }
  })
  it('Schwierigkeitskurve: Tiefe 1 bis 6 schafft der Autopilot bei jeder Stärke, Tiefe 16 nicht, und kein Lauf endet im ersten Akt', () => {
    for (const pm of [0.85, 1, 1.5, 2.5]) for (const b of ['bollwerk', 'quellwal', 'klingenwal', 'seher'] as BerufungKey[]) {
      for (let d = 1; d <= 6; d++) expect(playDive(diveDef(d, pm), party(b, pm)).won, `pm ${pm} ${b} Tiefe ${d}`).toBe(true)
      expect(playDive(diveDef(16, pm), party(b, pm)).won).toBe(false)
      for (let d = 7; d <= 16; d++) expect(playDive(diveDef(d, pm), party(b, pm)).reachedAct, `pm ${pm} ${b} Tiefe ${d}`).toBeGreaterThanOrEqual(1)
    }
  })
})
