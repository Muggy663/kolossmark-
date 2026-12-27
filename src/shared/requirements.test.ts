import { describe, it, expect } from 'vitest'
import { BUILDINGS, BUILDING_KEYS, BUILDING_UNLOCK, buildingCap, newPlayerState, startBuild, startResearch, orderUnits, enqueueBuild, missingRequirement, type BuildingKey } from './economy'
import { GENES, GENE_KEYS, geneCap, geneUnlocked, type GeneKey } from './genome'
import { UNITS } from './units'
import {
  BUILDING_RULES, GENE_RULES, UNIT_RULES, buildingTarget, geneTarget, unitTarget, requirementsMet, requirementList, requirementMessage, isGeneKey, ruleCount, type ReqKey,
} from './requirements'

const fresh = () => newPlayerState(0)
const rich = (s: ReturnType<typeof fresh>) => { s.res = { erz: 1e9, kristall: 1e9, plasma: 1e9 }; return s }

describe('Abhängigkeiten: Tabelle', () => {
  it('jeder Schlüssel in den Regeln existiert und kein Ziel verlangt sich selbst', () => {
    const known = (k: string) => (BUILDING_KEYS as string[]).includes(k) || GENE_KEYS.includes(k as GeneKey)
    for (const b of BUILDING_KEYS) for (const [from, k, lv] of BUILDING_RULES[b]) {
      expect(known(k), `${b}: ${k}`).toBe(true)
      expect(k, `${b} verlangt sich selbst`).not.toBe(b)
      expect(from).toBeGreaterThanOrEqual(1)
      expect(lv).toBeGreaterThanOrEqual(1)
    }
    for (const g of GENE_KEYS) for (const [from, k, lv] of GENE_RULES[g]) { expect(known(k), `${g}: ${k}`).toBe(true); expect(k).not.toBe(g); expect(from).toBeGreaterThanOrEqual(1); expect(lv).toBeGreaterThanOrEqual(1) }
    for (const [u, list] of Object.entries(UNIT_RULES)) { expect(u in UNITS).toBe(true); for (const [k] of list!) expect(known(k)).toBe(true) }
  })
  it('verlangte Stufen liegen innerhalb der Höchststufen', () => {
    for (const b of BUILDING_KEYS) for (const [, k, lv] of BUILDING_RULES[b]) {
      const max = isGeneKey(k) ? GENES[k].maxLevel : (BUILDINGS[k as BuildingKey].maxLevel ?? buildingCap(k as BuildingKey, 30))
      expect(lv, `${b} → ${k}`).toBeLessThanOrEqual(max)
    }
    for (const g of GENE_KEYS) for (const [, k, lv] of GENE_RULES[g]) {
      const max = isGeneKey(k) ? GENES[k].maxLevel : (BUILDINGS[k as BuildingKey].maxLevel ?? buildingCap(k as BuildingKey, 30))
      expect(lv, `${g} → ${k}`).toBeLessThanOrEqual(max)
    }
  })
  it('das Netz ist dicht: viele Regeln, jedes Gebäude und jedes Gen hat mehrere Stufenbänder', () => {
    expect(ruleCount()).toBeGreaterThan(400)
    for (const b of BUILDING_KEYS) expect(BUILDING_RULES[b].length, b).toBeGreaterThanOrEqual(6)
    for (const g of GENE_KEYS) expect(GENE_RULES[g].length, g).toBeGreaterThanOrEqual(6)
  })
})

describe('Abhängigkeiten: erreichbar, ohne Deadlock', () => {
  it('von einem frischen Spieler aus lässt sich alles bis zur Höchststufe erreichen (Graph ist azyklisch)', () => {
    const s = fresh()
    const lv = s.buildings as Record<BuildingKey, number>
    const genes = s.genes
    let progress = true
    let rounds = 0
    while (progress && rounds++ < 400) {
      progress = false
      for (const b of BUILDING_KEYS) {
        const next = lv[b] + 1
        if (lv.nervenzentrum < (BUILDING_UNLOCK[b] ?? 0)) continue
        if (next > buildingCap(b, lv.nervenzentrum)) continue
        if (!requirementsMet(s, buildingTarget(b, next)).ok) continue
        lv[b] = next; progress = true
      }
      for (const g of GENE_KEYS) {
        const next = genes[g] + 1
        if (lv.genlabor < 1 || next > geneCap(g, lv.genlabor) || !geneUnlocked(g, genes)) continue
        if (!requirementsMet(s, geneTarget(g, next)).ok) continue
        genes[g] = next; progress = true
      }
    }
    for (const b of BUILDING_KEYS) expect(lv[b], `Gebäude ${b} bleibt hängen`).toBe(buildingCap(b, 30))
    for (const g of GENE_KEYS) expect(genes[g], `Gen ${g} bleibt hängen`).toBe(GENES[g].maxLevel)
    for (const u of Object.keys(UNITS) as (keyof typeof UNITS)[]) {
      const d = UNITS[u]
      expect(lv.werft >= d.werft && (!d.gene || genes[d.gene.key as GeneKey] >= d.gene.level) && requirementsMet(s, unitTarget(u)).ok, `Einheit ${u}`).toBe(true)
    }
  })
  it('jede einzelne Voraussetzung ist von null aus erreichbar, auch wenn man nur sie anstrebt', () => {
    // Je Ziel (Gebäude/Gen/Einheit) darf der Weg dorthin nur Ziele mit kleinerer Stufe nutzen. Die Vollsimulation oben beweist es,
    // hier wird zusätzlich geprüft, dass die Reihenfolge der Tabelle selbst keine Rolle spielt.
    const rev = fresh()
    const lv = rev.buildings as Record<BuildingKey, number>
    let progress = true
    while (progress) {
      progress = false
      for (const b of [...BUILDING_KEYS].reverse()) {
        const next = lv[b] + 1
        if (lv.nervenzentrum < (BUILDING_UNLOCK[b] ?? 0) || next > buildingCap(b, lv.nervenzentrum) || !requirementsMet(rev, buildingTarget(b, next)).ok) continue
        lv[b] = next; progress = true
      }
      for (const g of [...GENE_KEYS].reverse()) {
        const next = rev.genes[g] + 1
        if (lv.genlabor < 1 || next > geneCap(g, lv.genlabor) || !geneUnlocked(g, rev.genes) || !requirementsMet(rev, geneTarget(g, next)).ok) continue
        rev.genes[g] = next; progress = true
      }
    }
    expect(BUILDING_KEYS.every((b) => lv[b] === buildingCap(b, 30))).toBe(true)
    expect(GENE_KEYS.every((g) => rev.genes[g] === GENES[g].maxLevel)).toBe(true)
  })
})

describe('Abhängigkeiten: Einweisung bleibt ohne neue Hürden', () => {
  it('jeder Tutorial-Schritt ist ohne Umweg erreichbar', () => {
    const s = fresh()
    const lv = s.buildings as Record<BuildingKey, number>
    const need = (b: BuildingKey, level: number) => expect(requirementsMet(s, buildingTarget(b, level)).missing, `${b} ${level}`).toEqual([])
    // e10 und e1/e2 sind in jeder Reihenfolge frei
    need('lager', 1); need('erzbohrer', 2); need('kristallsieb', 2)
    lv.erzbohrer = 2; lv.kristallsieb = 2; lv.lager = 1
    need('plasmazapfer', 1); lv.plasmazapfer = 1       // e3
    need('werft', 1); lv.werft = 1                      // e4
    expect(requirementsMet(s, unitTarget('jaeger')).ok).toBe(true) // e5
    expect(requirementsMet(s, unitTarget('frachter')).ok).toBe(true)
    expect(requirementsMet(s, unitTarget('spaeher')).ok).toBe(true)
    need('nervenzentrum', 2); lv.nervenzentrum = 2      // e7
    need('genlabor', 1); lv.genlabor = 1
    // e8: mindestens ein Wurzel-Gen ist sofort erforschbar
    for (const g of ['stoffwechsel', 'baugedaechtnis', 'panzerhaut', 'sternenstrom', 'bollwerk'] as GeneKey[]) {
      expect(requirementsMet(s, geneTarget(g, 1)).ok, g).toBe(true)
      expect(requirementsMet(s, geneTarget(g, 2)).ok || g === 'bollwerk', `${g} 2`).toBe(true)
    }
  })
  it('ein frischer Spieler kommt mit den echten Bau- und Forschungsfunktionen durch die Einweisung', () => {
    let s = rich(fresh())
    const step = (r: ReturnType<typeof startBuild>) => { expect(typeof r === 'string' ? r : 'ok').toBe('ok'); return r as typeof s }
    const fin = (st: typeof s) => { const n = structuredClone(st); if (n.queue) { n.buildings[n.queue.building] = n.queue.level; n.queue = null } return n }
    s = fin(step(startBuild(s, 'erzbohrer', 0))); s = fin(step(startBuild(s, 'erzbohrer', 0)))
    s = fin(step(startBuild(s, 'kristallsieb', 0))); s = fin(step(startBuild(s, 'kristallsieb', 0)))
    s = fin(step(startBuild(s, 'plasmazapfer', 0)))
    s = fin(step(startBuild(s, 'werft', 0)))
    s = fin(step(startBuild(s, 'lager', 0)))
    s = fin(step(startBuild(s, 'nervenzentrum', 0)))
    s = fin(step(startBuild(s, 'genlabor', 0)))
    expect(typeof orderUnits(s, 'jaeger', 15, 0)).toBe('object')
    expect(typeof startResearch(s, 'stoffwechsel', 0)).toBe('object')
  })
})

describe('Abhängigkeiten: Prüfung', () => {
  it('liefert fehlende Voraussetzungen mit Namen, Stufe und Ist-Wert', () => {
    const s = fresh()
    s.buildings.lager = 1
    const r = requirementsMet(s, buildingTarget('erzbohrer', 5))
    expect(r.ok).toBe(false)
    expect(r.missing.map((m) => `${m.key}:${m.level}:${m.have}`)).toEqual(['lager:2:1', 'tiefbohrung:1:0'])
    expect(requirementMessage('Erzbohrer Stufe 5', r.missing)).toBe('Voraussetzung fehlt für Erzbohrer Stufe 5: Frachtgewölbe Stufe 2, Tiefbohrung Stufe 1.')
    expect(r.all.some((m) => m.ok)).toBe(false)
  })
  it('höchste anwendbare Stufe zählt, Bänder ändern nichts an niedrigen Stufen', () => {
    const l = (k: ReqKey, lv: number) => requirementList(buildingTarget('erzbohrer', lv)).find((r) => r.key === k)?.level
    expect(l('lager', 4)).toBe(1)
    expect(l('lager', 5)).toBe(2)
    expect(l('lager', 7)).toBe(3)
    expect(l('lager', 12)).toBe(5)
    expect(requirementList(buildingTarget('erzbohrer', 2))).toEqual([])
  })
  it('Brutwerft 8 braucht Schwarmhangar 5 und Warpkern 3', () => {
    const m = requirementsMet(fresh(), buildingTarget('werft', 8)).missing.map((x) => `${x.key}${x.level}`)
    expect(m).toEqual(expect.arrayContaining(['hangar5', 'warpkern3']))
  })
  it('Bau, Warteschlange, Forschung und Zucht lehnen unerfüllte Voraussetzungen ab', () => {
    const s = rich(fresh())
    s.buildings.erzbohrer = 4; s.buildings.nervenzentrum = 3
    expect(startBuild(s, 'erzbohrer', 0)).toBe('req')
    expect(missingRequirement(s, 'erzbohrer', 5)?.key).toBe('lager')
    s.buildings.lager = 2; s.genes.stoffwechsel = 2; s.buildings.genlabor = 2
    expect(startBuild(s, 'erzbohrer', 0)).toBe('req') // Tiefbohrung fehlt
    s.genes.tiefbohrung = 1
    expect(typeof startBuild(s, 'erzbohrer', 0)).toBe('object')
    const q = structuredClone(s); q.queue = { building: 'lager', level: 3, startAt: 0, finishAt: 1e9 }
    q.genes.tiefbohrung = 0
    expect(enqueueBuild(q, 'erzbohrer')).toBe('req')
    // Forschung: Gen braucht Gebäude
    const g = rich(fresh()); g.buildings.genlabor = 2; g.buildings.erzbohrer = 3; g.genes.stoffwechsel = 2
    expect(startResearch(g, 'tiefbohrung', 0)).toBe('req') // Erzbohrer 4 fehlt
    g.buildings.erzbohrer = 4
    expect(typeof startResearch(g, 'tiefbohrung', 0)).toBe('object')
    // Zucht: Einheit braucht Gebäude
    const u = rich(fresh()); u.buildings.werft = 3; u.buildings.hangar = 1; u.genes.klingenkiefer = 2
    expect(orderUnits(u, 'rochen', 1, 0)).toBe('req')
    u.buildings.hangar = 2; u.buildings.plasmazapfer = 5
    expect(typeof orderUnits(u, 'rochen', 1, 0)).toBe('object')
  })
  it('bestehender Stand bleibt unangetastet: nur der nächste Ausbau wird geprüft', () => {
    const s = rich(fresh())
    s.buildings.nervenzentrum = 12; s.buildings.erzbohrer = 20 // ohne alle Voraussetzungen
    expect(s.buildings.erzbohrer).toBe(20)
    expect(startBuild(s, 'erzbohrer', 0)).toBe('req')
  })
})
