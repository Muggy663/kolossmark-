// Tests für v0.102 (Paket p5): Markt, Mentor, Turm, Minispiel, Namen, Handel, Uralte, Voraussetzungen, Ausrüstung, Server-Quelltext.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  offerRatio, newbieTransfer, MARKET_NEWBIE_MS, MARKET_NEWBIE_MIN, MARKET_NEWBIE_MAX, offerValid, NEWBIE_MARKET_TEXT,
} from './market'
import { mentorDue, MENTOR_PAYOUT_MIN_AGE_MS, MENTOR_STEPS } from './mentor'
import { boardScore, MINIGAME_BOARD_MAX, MINIGAME_MAX_SCORE, MINIGAME_MIN_GAP_MS, MINIGAME_SECONDS } from './minigame'
import { guardianStep, floorValue, towerFloor, towerMods, GUARDIAN_POWER, TOWER_GROWTH } from './tower'
import { nameProblem, nameKey, pirateCooldownActive, SONAR_MAX_FLEETS, SONAR_CACHE_MS } from './guards'
import { tradeCounts, tradeRep, TRADE_COUNT_MIN_VALUE } from './factions'
import { BOSSES, BOSS_GROWTH, BOSS_REWARD_GROWTH, bossArmy, bossBonus, bossReward, armyValue, BOSS_BONUS_MAX_GEN, BOSS_IDS } from './boss'
import { BUILDING_RULES, GENE_RULES, type ReqKey } from './requirements'
import { GEAR_SLOTS, gearBonus, levelCap, TIER_MAX, type Worn } from './gear'
import { seasonTop } from './season'
import { weeklyTop } from './weekly'
import { newPlayerState } from './economy'

describe('Markt: neue Konten verschieben keinen Wert', () => {
  const erz = (amount: number) => ({ key: 'erz' as const, amount })
  const kristall = (amount: number) => ({ key: 'kristall' as const, amount })
  const day = 86_400_000
  it('fairer Preis ist immer erlaubt', () => {
    expect(newbieTransfer(1, 0, 0)).toBeNull()
    expect(newbieTransfer(MARKET_NEWBIE_MIN, 0, 0)).toBeNull()
    expect(newbieTransfer(MARKET_NEWBIE_MAX, 0, 0)).toBeNull()
  })
  it('Dumpingpreis sperrt neue Verkäufer, Wucherpreis neue Käufer', () => {
    const cheap = offerRatio(erz(10000), kristall(3000))   // 0,48
    expect(offerValid(erz(10000), kristall(3000))).toBe(true)   // sonst erlaubt …
    expect(newbieTransfer(cheap, day, Infinity)).toBe('seller')
    expect(newbieTransfer(cheap, 10 * day, 0)).toBeNull()   // … und der Käufer gibt hier nichts weg
    const dear = offerRatio(erz(1000), kristall(1000))      // 1,6 → noch erlaubt
    expect(newbieTransfer(dear, 0, 0)).toBeNull()
    const wucher = offerRatio(erz(1000), kristall(1500))    // 2,4
    expect(newbieTransfer(wucher, Infinity, day)).toBe('buyer')
    expect(newbieTransfer(wucher, 0, 4 * day)).toBeNull()   // alter Käufer darf großzügig sein
  })
  it('Grenze liegt bei 3 Tagen und die Meldung nennt die Regel', () => {
    expect(newbieTransfer(0.5, MARKET_NEWBIE_MS - 1, Infinity)).toBe('seller')
    expect(newbieTransfer(0.5, MARKET_NEWBIE_MS, Infinity)).toBeNull()
    expect(NEWBIE_MARKET_TEXT).toContain('Neue Konten')
  })
})

describe('Mentor: Belohnung erst für Schützlinge ab 3 Tagen', () => {
  it('ohne Altersangabe wie bisher, mit Alter gesperrt bis zur Grenze', () => {
    expect(mentorDue(5, 0)).toEqual([0])
    expect(mentorDue(8, 0)).toEqual([0, 1])
    expect(mentorDue(8, 0, MENTOR_PAYOUT_MIN_AGE_MS - 1)).toEqual([])
    expect(mentorDue(8, 0, MENTOR_PAYOUT_MIN_AGE_MS)).toEqual([0, 1])
    expect(mentorDue(8, 1, 10 * 86_400_000)).toEqual([1])
  })
  it('Belohnung bleibt klein (kein Anreiz für Zweitkonten)', () => {
    expect(MENTOR_STEPS.reduce((a, s) => a + s.chronit, 0)).toBeLessThanOrEqual(80)
  })
})

describe('Minispiel: Bestenliste und Abstand', () => {
  it('Bestenlisten-Punkte sind ganze Zahlen im Rahmen', () => {
    expect(boardScore(30.9)).toBe(30)
    expect(boardScore(-5)).toBe(0)
    expect(boardScore(NaN)).toBe(0)
    expect(boardScore(179)).toBe(MINIGAME_BOARD_MAX)
    expect(MINIGAME_BOARD_MAX).toBe(MINIGAME_MAX_SCORE * 2)
  })
  it('Mindestabstand liegt knapp unter der Rundenzeit', () => {
    expect(MINIGAME_MIN_GAP_MS).toBe(MINIGAME_SECONDS * 1000 - 2000)
    expect(MINIGAME_MIN_GAP_MS).toBeGreaterThan(20_000)
  })
})

describe('Leerenturm: Wächter nicht steiler als 1,6', () => {
  it('Wächter ist 1,3- bis 1,6-mal so stark wie die Etage davor (Wert × Hülle × Angriff)', () => {
    expect(guardianStep()).toBeGreaterThan(1.3)
    expect(guardianStep()).toBeLessThan(1.6)
    for (const g of [5, 10, 15, 20, 25, 30, 35, 40]) {
      const prev = towerFloor(g - 1), cur = towerFloor(g)
      if (cur.scale > 1 || prev.scale > 1) continue   // ab hier sind die Echos gedeckelt und zäher
      expect(cur.guardian).toBe(true)
      const s = (f: typeof cur) => f.value * (towerMods(newPlayerState(0), f).defenderHull ?? 1) * (towerMods(newPlayerState(0), f).defenderAttack ?? 1) / (f.rule.id === 'panzer' ? 1.3 : 1)
      const step = s(cur) / s(prev)
      expect(step).toBeGreaterThan(1.2)
      expect(step).toBeLessThan(1.7)
      expect(floorValue(g) / floorValue(g - 1)).toBeCloseTo(TOWER_GROWTH * 1.2, 1)
    }
    expect(GUARDIAN_POWER).toBe(1.05)
  })
  it('normale Etagen wachsen gleichmäßig', () => {
    for (let f = 2; f < 80; f++) if (f % 5 !== 0 && (f - 1) % 5 !== 0) expect(floorValue(f) / floorValue(f - 1)).toBeCloseTo(TOWER_GROWTH, 1)
  })
})

describe('Namen', () => {
  it('reservierte Namen und Tarnschreibweisen', () => {
    for (const n of ['Admin', 'ADMIN', 'adm1n', '4dm1n', 'Kolossmark', 'Koloss-Mark', 'Sys_tem', 'Support', 'Urkoloss', 'Nomaden', 'Pirat']) expect(nameProblem(n), n).toMatch(/reserviert/)
  })
  it('Namen ohne Buchstaben oder Ziffern', () => {
    for (const n of ['___', '- - -', '_a_', ' - ']) expect(nameProblem(n), n).toMatch(/zwei Buchstaben/)
  })
  it('normale Namen bleiben erlaubt', () => {
    for (const n of ['Muggy', 'Nova7', 'Kraalab12', 'Dornrücken', 'Adminus', 'Pirat Paul', 'Äh Ö']) expect(nameProblem(n), n).toBeNull()
    expect(nameKey('4dm1n')).toBe('admin')
  })
})

describe('Handel: Staubhandel zählt nicht', () => {
  it('unter 200 Erz Wert zählt nicht für Statistik und Ruf', () => {
    expect(tradeCounts(TRADE_COUNT_MIN_VALUE - 1)).toBe(false)
    expect(tradeCounts(TRADE_COUNT_MIN_VALUE)).toBe(true)
    expect(tradeCounts(1000)).toBe(true)
    expect(tradeRep(1000)).toBeGreaterThanOrEqual(1)
  })
})

describe('Server-Schutz', () => {
  it('Piraten-Vorabprüfung', () => {
    expect(pirateCooldownActive(undefined, 1000, 5000)).toBe(false)
    expect(pirateCooldownActive(4500, 1000, 5000)).toBe(true)
    expect(pirateCooldownActive(3999, 1000, 5000)).toBe(false)
  })
  it('Sonar-Grenzen sind sinnvoll', () => {
    expect(SONAR_MAX_FLEETS).toBeLessThanOrEqual(300)
    expect(SONAR_CACHE_MS).toBeGreaterThanOrEqual(10_000)
  })
})

describe('Uralte: Leiter', () => {
  it('Beute wächst langsamer als Stärke, fällt aber nie unter die Hälfte (Stufen 0–12)', () => {
    expect(BOSS_REWARD_GROWTH).toBeLessThan(BOSS_GROWTH)
    for (const id of BOSS_IDS) {
      const r0 = bossReward(0, id), a0 = armyValue(bossArmy(0, id))
      const base = (r0.erz + r0.kristall + r0.plasma) / a0
      let last = base
      for (let g = 1; g <= 12; g++) {
        const r = bossReward(g, id)
        const ratio = (r.erz + r.kristall + r.plasma) / armyValue(bossArmy(g, id))
        expect(ratio, `${id} Stufe ${g}`).toBeLessThanOrEqual(last * 1.02)
        expect(ratio, `${id} Stufe ${g}`).toBeGreaterThan(base * 0.5)
        last = ratio
      }
    }
  })
  it('Chronit-Bonus wächst nur bis Stufe 8', () => {
    for (const id of BOSS_IDS) {
      const b = BOSSES[id].bonus.chronit
      expect(bossBonus(BOSS_BONUS_MAX_GEN, id).chronit).toBe(Math.round(b * 3))
      expect(bossBonus(40, id).chronit).toBe(bossBonus(BOSS_BONUS_MAX_GEN, id).chronit)
      expect(bossBonus(40, id).urkern).toBeGreaterThan(bossBonus(8, id).urkern)   // Urkerne wachsen weiter
    }
  })
})

describe('Voraussetzungen Kolossherz', () => {
  const need = (h: number) => {
    const m: Record<string, number> = {}
    for (const [from, key, lv] of BUILDING_RULES.nervenzentrum) if (from <= h) m[key] = Math.max(m[key] ?? 0, lv)
    return m
  }
  const sum = (h: number) => Object.values(need(h)).reduce((a, b) => a + b, 0)
  it('Anforderungen für Kolossherz 5 bis 10 wachsen gleichmäßig (kein Sprung, kein Stillstand)', () => {
    for (let h = 5; h <= 10; h++) {
      const step = sum(h) - sum(h - 1)
      expect(step, `Herz ${h}`).toBeGreaterThanOrEqual(3)
      expect(step, `Herz ${h}`).toBeLessThanOrEqual(10)
    }
  })
  it('keine Voraussetzung verlangt eine höhere Stufe als das Gebäude hat (Schleifen)', () => {
    // Gebäude X Stufe n verlangt Y Stufe m; Y Stufe m darf nicht (auch über Umwege) X auf Stufe ≥ n verlangen.
    const rulesOf = (k: string) => (BUILDING_RULES as Record<string, [number, ReqKey, number][]>)[k] ?? (GENE_RULES as Record<string, [number, ReqKey, number][]>)[k] ?? []
    const reqs = (k: string, lv: number) => { const m = new Map<string, number>(); for (const [from, key, l] of rulesOf(k)) if (from <= lv) m.set(key, Math.max(m.get(key) ?? 0, l)); return m }
    const bad: string[] = []
    for (const start of [...Object.keys(BUILDING_RULES), ...Object.keys(GENE_RULES)]) {
      const maxLv = Math.max(0, ...rulesOf(start).map((r) => r[0])) + 1
      for (const lv of [maxLv]) {
        const seen = new Set<string>()
        const walk = (k: string, l: number, depth: number) => {
          if (depth > 40) { bad.push(`${start}: zu tief`); return }
          for (const [rk, rl] of reqs(k, l)) {
            if (rk === start && rl >= lv) { bad.push(`${start} ${lv} ← ${k} ${l}`); continue }
            const id = `${rk}:${rl}`
            if (seen.has(id)) continue
            seen.add(id); walk(rk, rl, depth + 1)
          }
        }
        walk(start, lv, 0)
      }
    }
    expect(bad).toEqual([])
  })
})

describe('Ausrüstung: Rot bleibt im Rahmen', () => {
  it('volle rote Ausrüstung bringt auf einen Wert höchstens +50 % (mit Satzbonus)', () => {
    const worn: Worn = {}
    GEAR_SLOTS.forEach((slot, i) => { worn[slot] = { id: 'x' + i, slot, tier: TIER_MAX, lv: levelCap(TIER_MAX) } })
    for (const stat of ['attack', 'hull', 'speed', 'cargo'] as const) {
      expect(gearBonus(worn, stat, stat), stat).toBeLessThanOrEqual(0.5)
      expect(gearBonus(worn, stat, stat), stat).toBeGreaterThan(0.1)
    }
  })
})

describe('Wertungen: Gleichstand', () => {
  const d = { points: { u3: 10, u1: 10, u2: 12, u4: 10 }, names: { u1: 'Zora', u2: 'Mira', u3: 'Anton', u4: 'Anton' } }
  it('bei gleichen Punkten entscheidet der Name, dann die Kennung', () => {
    const order = (top: { uid: string }[]) => top.map((t) => t.uid)
    expect(order(seasonTop(d, 10))).toEqual(['u2', 'u3', 'u4', 'u1'])
    expect(order(weeklyTop({ ...d, key: 'x' } as never, 10))).toEqual(['u2', 'u3', 'u4', 'u1'])
    expect(order(seasonTop({ points: { b: 5, a: 5 }, names: {} }, 10))).toEqual(['a', 'b'])
  })
})

describe('Server-Quelltext', () => {
  const fn = (f: string) => readFileSync(join(__dirname, '../../functions/src', f), 'utf8')
  it('index.ts lädt die Optionen zuerst', () => {
    expect(fn('index.ts').split(/\r?\n/)[0].trim()).toBe("import './options'")
  })
  it('Kennungen aus Client-Daten laufen über docIdOf (Markt, Berichte, Beiträge, Flotten, Sammelangriffe)', () => {
    for (const f of ['market.ts', 'reports.ts', 'community.ts', 'rally.ts']) expect(fn(f), f).not.toMatch(/String\(req\.data\?\.id \?\? ''\)|str\(req\.data\?\.rallyId\)/)
    expect(fn('index.ts')).not.toMatch(/String\(req\.data\?\.fleetId \?\? ''\)/)
  })
  it('keine knappen Fehlermeldungen mehr („Spielstand fehlt.“, „Kein Spielstand vorhanden.“)', () => {
    for (const f of ['mentor.ts', 'common.ts', 'index.ts', 'herds.ts', 'rally.ts', 'song.ts', 'berufung.ts', 'community.ts']) expect(fn(f), f).not.toMatch(/'Spielstand fehlt\.'|'Kein Spielstand vorhanden\.'/)
  })
  it('alle Zeitpläne laufen in europe-west3', () => {
    for (const f of ['index.ts', 'admin.ts', 'market.ts', 'season.ts', 'weekly.ts', 'reports.ts', 'dormant.ts', 'comeback.ts']) {
      const src = fn(f)
      const n = (src.match(/onSchedule\(\{/g) ?? []).length
      const ok = (src.match(/onSchedule\(\{[^}]*region: 'europe-west3'/g) ?? []).length
      expect(ok, f).toBe(n)
    }
  })
})
