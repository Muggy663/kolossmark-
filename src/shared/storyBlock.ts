// Versteckte Hürden einer Mission erkennen: Wenn ein Ziel erst mit höherem Kolossherz, einem Gebäude, einem Tauchgang-Fortschritt usw.
// überhaupt möglich wird (z. B. „Besitze 3 gezähmte Kolonien“, aber das Herz trägt erst 2), sagt die Mission das offen und zeigt den Weg.
// Die Hürden je Mission stehen strukturiert in r4gates.ts, die Auswertung hier. Alle Texte sind Musterschlüssel für die Übersetzung ({0} = eingesetzte Zahl).
import { colonySlots, herzForColonySlot, COLONY_FIRST_HERZ, TAME_WINS } from './colonies'
import { outpostSlots, outpostCap, OUTPOST_FIRST_HERZ } from './outposts'
import { BUILDINGS, BUILDING_UNLOCK, buildingCap, type BuildingKey, type PlayerState } from './economy'
import { buildingTarget, geneTarget, unitTarget, nextStep, requirementsMet, stepText, missingText, type ChainStep } from './requirements'
import { GENES, type GeneKey } from './genome'
import { UNITS } from './units'
import { HERZ_MARKEN_FROM, herzMarken, herzGateOn } from './herzgate'
import { SONG_MIN_HERZ } from './song'
import { WEEKLY_MIN_HERZ } from './weekly'
import { SEASON_MIN_HERZ } from './season'
import { DIVE_MIN_HERZ, DIVE_MAX_PER_DAY } from './dungeon'
import { BERUFUNG_MIN_HERZ } from './berufung'
import { GATE_WARPKERN } from './vorrh'
import { SWARM_MAX_WAVES } from './swarm'
import { repLevel, REP_NAMES } from './factions'
import { RELIC_KEYS } from './relics'
import { MODULES, MODULE_KEYS, MODULE_MAX, moduleWerft, moduleResearchMissing } from './equipment'
import { STORY_GATES, type Gate } from './r4gates'
import type { QuestContext } from './quests'

/** Wohin der Knopf unter der Hürde führt (passt zu QuestNav im Client). */
export interface GateNav { tab?: string; building?: BuildingKey; view?: 'system'; tower?: boolean; gate?: boolean; wild?: boolean; dive?: boolean }
export interface StoryBlock {
  /** Deutscher Text (Musterschlüssel für die Übersetzung) */
  text: string
  /** Benötigte Kolossherz-Stufe, wenn die Hürde daran hängt */
  herz?: number
  /** Sprungziel des Knopfes. Fehlt es, gibt es keinen Knopf. */
  nav?: GateNav
  /** Beschriftung des Knopfes */
  label?: string
}

const NUM: Record<string, number> = { eine: 1, einen: 1, zwei: 2, drei: 3, vier: 4 }
const num = (w: string) => NUM[w.toLowerCase()] ?? Number(w)

/** Hürde zur Missionsbeschreibung oder null. `have*` sind die aktuellen Bestände. (Ältere Form: nur Kolonien und Außenposten, per Text erkannt.) */
export function storyBlock(desc: string, herz: number, haveColonies: number, haveOutposts: number): StoryBlock | null {
  const col = desc.match(/Besitze (\w+) gezähmte Kolonien?/)
  if (col) {
    const n = num(col[1])
    if (n > 0 && haveColonies < n && colonySlots(herz) < n) {
      const h = herzForColonySlot(n)
      if (h) return { herz: h, text: `Dein Kolossherz trägt erst ${colonySlots(herz)} Kolonien. Der ${n}. Kolonieplatz öffnet sich mit Kolossherz ${h} (du hast ${herz}).` }
    }
  }
  const op = desc.match(/Betreibe (\w+) Außenposten/)
  if (op) {
    const n = num(op[1])
    if (n > 0 && haveOutposts < n && outpostSlots(herz) < n) {
      let h = herz + 1
      while (h < 40 && outpostSlots(h) < n) h++
      if (h < 40) return { herz: h, text: `Dein Kolossherz trägt erst ${outpostSlots(herz)} Außenposten. Der ${n}. Platz öffnet sich mit Kolossherz ${h} (du hast ${herz}).` }
    }
  }
  return null
}

const HERZ_NAV: GateNav = { tab: 'bau', building: 'nervenzentrum' }
const herzBlock = (text: string, herz: number): StoryBlock => ({ text, herz, nav: HERZ_NAV, label: 'Zum Kolossherz' })
const stepNav = (st: Pick<ChainStep, 'kind' | 'key'>): GateNav => st.kind === 'gene' ? { tab: 'genom' } : { tab: 'bau', building: st.key as BuildingKey }
const REQ_LABEL = 'Dorthin'

/** Hürde beim Ausbau eines Gebäudes auf `target`: Freischaltung, Kolossherz-Grenze, Voraussetzung, Tiefenmarken. Null, wenn der nächste Schritt frei ist. */
export function buildBlock(s: PlayerState, key: BuildingKey, target: number): StoryBlock | null {
  const cur = s.buildings[key] ?? 0
  if (cur >= target || s.queue?.building === key || s.queue2?.building === key) return null
  const next = cur + 1, herz = s.buildings.nervenzentrum, name = BUILDINGS[key].name
  const unlock = BUILDING_UNLOCK[key] ?? 0
  if (herz < unlock) return herzBlock(`${name} gibt es erst ab Kolossherz ${unlock} (du hast ${herz}).`, unlock)
  if (key !== 'nervenzentrum' && next > buildingCap(key, herz)) {
    const h = Math.ceil((next - 2) / 3)
    return herzBlock(`${name} Stufe ${next} geht erst mit Kolossherz ${h} (du hast ${herz}).`, h)
  }
  const step = nextStep(s, buildingTarget(key, next))
  if (step) return { text: `Für ${name} Stufe ${next} fehlt zuerst: ${stepText(step)}.`, nav: stepNav(step), label: REQ_LABEL }
  if (key === 'nervenzentrum' && herzGateOn() && next >= HERZ_MARKEN_FROM && (s.marken ?? 0) < herzMarken(next)) {
    return { text: `Kolossherz ${next} kostet ${herzMarken(next)} Tiefenmarken (du hast ${s.marken ?? 0}). Marken bringen bestandene Tauchgänge im Riss.`, nav: { dive: true, view: 'system' }, label: 'Zum Riss' }
  }
  return null
}

const TECH: GeneKey[] = ['warpfeld', 'phaser', 'schildharmonik', 'replikatormatrix', 'traktorfokus', 'transwarp']

function vorrhBlock(c: QuestContext): StoryBlock | null {
  const s = c.s, herz = s.buildings.nervenzentrum, w = s.buildings.warpkern ?? 0
  if (herz < 3) return herzBlock(`Das Sprungtor zeigt sich erst ab Kolossherz 3 (du hast ${herz}).`, 3)
  if (w >= GATE_WARPKERN) return null
  return buildBlock(s, 'warpkern', GATE_WARPKERN) ?? { text: `Das Sprungtor öffnet sich erst mit Warpkern Stufe ${GATE_WARPKERN} (du hast ${w}).`, nav: { tab: 'bau', building: 'warpkern' }, label: 'Zum Warpkern' }
}

function evalGate(g: Gate, c: QuestContext): StoryBlock | null {
  const s = c.s, st = c.stats, herz = s.buildings.nervenzentrum
  switch (g.k) {
    case 'build': return buildBlock(s, g.key, g.level)
    case 'feature': {
      const need = { song: SONG_MIN_HERZ, weekly: WEEKLY_MIN_HERZ, season: SEASON_MIN_HERZ, berufung: BERUFUNG_MIN_HERZ }[g.what]
      if (herz >= need) return null
      const text = {
        song: `Der Kolossgesang erwacht erst ab Kolossherz ${need} (du hast ${herz}).`,
        weekly: `Der Wochenwal erscheint erst ab Kolossherz ${need} (du hast ${herz}).`,
        season: `Die Saison beginnt erst ab Kolossherz ${need} (du hast ${herz}).`,
        berufung: `Berufungen gibt es erst ab Kolossherz ${need} (du hast ${herz}).`,
      }[g.what]
      return herzBlock(text, need)
    }
    case 'vorrhColony': {
      const list = s.colonies ?? []
      if (herz < COLONY_FIRST_HERZ) return herzBlock(`Kolonien gibt es erst ab Kolossherz ${COLONY_FIRST_HERZ} (du hast ${herz}).`, COLONY_FIRST_HERZ)
      if (list.some((x) => x.id.startsWith('v-'))) return null
      const slots = colonySlots(herz)
      if (list.length >= slots) return { text: `Alle ${slots} Kolonieplätze sind belegt. Löse eine Kolonie auf (Tab Bauen → Kolonien), dann kannst du einen Vorrh-Koloss zähmen.`, nav: { tab: 'bau' }, label: 'Zu den Kolonien' }
      return null
    }
    case 'colonies': {
      const list = s.colonies ?? [], have = list.length, slots = colonySlots(herz)
      if (have >= g.n || slots >= g.n) return null
      const h = herzForColonySlot(g.n)
      if (!h) return null
      if (slots < 1) return herzBlock(`Kolonien gibt es erst ab Kolossherz ${COLONY_FIRST_HERZ} (du hast ${herz}).`, COLONY_FIRST_HERZ)
      const sum = list.reduce((a, x) => a + x.level, 0)
      return { herz: h, nav: { tab: 'bau' }, label: 'Zu den Kolonien',
        text: `Dein Kolossherz trägt erst ${slots} Kolonien, der ${g.n}. Platz öffnet sich mit Kolossherz ${h}. Bis dahin zählt: alle ${slots} Plätze besetzen (jetzt ${have}) und die Kolonien zusammen auf Stufe ${g.altLevels} bringen (jetzt ${sum}).` }
    }
    case 'colonyLv': {
      if (herz < COLONY_FIRST_HERZ) return herzBlock(`Kolonien gibt es erst ab Kolossherz ${COLONY_FIRST_HERZ} (du hast ${herz}).`, COLONY_FIRST_HERZ)
      if (!(s.colonies ?? []).length) return { text: `Du hast noch keine Kolonie. Besiege einen wilden Koloss ${TAME_WINS}-mal, dann kannst du ihn im Zielfenster zähmen.`, nav: { view: 'system' }, label: 'Zur Karte' }
      return null
    }
    case 'outposts': {
      const have = (s.outposts ?? []).length, slots = outpostSlots(herz)
      if (have >= g.n || slots >= g.n) return null
      let h = herz + 1
      while (h < 40 && outpostSlots(h) < g.n) h++
      if (h >= 40) return null
      if (slots < 1) return herzBlock(`Außenposten gibt es erst ab Kolossherz ${OUTPOST_FIRST_HERZ} (du hast ${herz}).`, OUTPOST_FIRST_HERZ)
      return herzBlock(`Dein Kolossherz trägt erst ${slots} Außenposten. Der ${g.n}. Platz öffnet sich mit Kolossherz ${h} (du hast ${herz}).`, h)
    }
    case 'outpostLv': {
      const slots = outpostSlots(herz), capLv = outpostCap(herz)
      if (slots * capLv >= g.total) return null
      let h = herz + 1
      while (h < 40 && outpostSlots(h) * outpostCap(h) < g.total) h++
      if (h >= 40) return null
      if (slots < 1) return herzBlock(`Außenposten gibt es erst ab Kolossherz ${OUTPOST_FIRST_HERZ} (du hast ${herz}).`, OUTPOST_FIRST_HERZ)
      return herzBlock(`Mit Kolossherz ${herz} schaffen deine Außenposten höchstens ${slots * capLv} Stufen (${slots} Plätze, je höchstens Stufe ${capLv}). Für ${g.total} brauchst du Kolossherz ${h}.`, h)
    }
    case 'vorrh': return vorrhBlock(c)
    case 'wild': return g.level >= 10 ? vorrhBlock(c) : null
    case 'dive': {
      if (herz < DIVE_MIN_HERZ) return herzBlock(`Der Riss öffnet sich erst ab Kolossherz ${DIVE_MIN_HERZ} (du hast ${herz}).`, DIVE_MIN_HERZ)
      if (!c.berufung) return { text: 'Wähle zuerst eine Berufung für deinen Wal (Tab Genom → Berufung).', nav: { tab: 'genom' }, label: 'Zum Genom' }
      const best = st.diveBest ?? 0
      if (g.depth > best + 1) return { text: `Du tauchst Tiefe für Tiefe: Dein Rekord ist ${best}, als Nächstes kommt Tiefe ${best + 1}. Pro Tag sind ${DIVE_MAX_PER_DAY} Tauchgänge möglich.`, nav: { dive: true, view: 'system' }, label: 'Zum Riss' }
      return null
    }
    case 'boss': {
      if (herz < 2) return herzBlock(`Die Brutmutter Ysra lässt sich erst ab Kolossherz 2 angreifen (du hast ${herz}).`, 2)
      if (g.n >= 10 && !c.inHerd && (st.bossHits ?? 0) < g.n) return { text: 'Ohne Herde kannst du nur die Brutmutter Ysra angreifen. Sie kehrt alle 6 Stunden zurück. Vhaal und der Sternfresser brauchen eine Herde.', nav: { tab: 'herde' }, label: 'Zur Herde' }
      return null
    }
    case 'swarm': {
      const left = g.n - (st.swarmWins ?? 0)
      if (left <= 0) return null
      return { text: `Das Piraten-Mutterschiff kommt nur montags, mit höchstens ${SWARM_MAX_WAVES} Wellen je Montag. Dir fehlen noch ${left} Wellen, also mindestens ${Math.ceil(left / SWARM_MAX_WAVES)} Montage.`, nav: { tab: 'flotten' }, label: 'Zu den Flotten' }
    }
    case 'equip': {
      const eq = s.equipment ?? {}
      if (MODULE_KEYS.reduce((a, k) => a + (eq[k] ?? 0), 0) >= g.n) return null
      const open = MODULE_KEYS.filter((k) => (eq[k] ?? 0) < MODULE_MAX)
      const why = open.map((k) => {
        const next = (eq[k] ?? 0) + 1, w = s.buildings.werft
        if (w < moduleWerft(next)) return `${MODULES[k].name} Stufe ${next} braucht Brutwerft Stufe ${moduleWerft(next)} (du hast ${w}).`
        const m = moduleResearchMissing(k, next, s.genes)
        return m ? `${MODULES[k].name} Stufe ${next} braucht das Gen ${GENES[m.gene as GeneKey]?.name ?? m.gene} Stufe ${m.level}.` : null
      })
      if (!open.length || why.some((x) => !x)) return null
      return { text: `Die Ausrüstung hängt. ${why[0]}`, nav: { tab: 'werft' }, label: 'Zur Werft' }
    }
    case 'rep': {
      const have = repLevel(s.rep?.[g.f])
      if (have >= g.lv) return null
      if (g.f === 'nomaden') return { text: `Dein Ruf bei den Nomaden: ${REP_NAMES[have]}. Gebraucht: ${REP_NAMES[g.lv]}. Der Ruf wächst mit jedem Handel.`, nav: { tab: 'handel' }, label: 'Zum Handel' }
      return { text: `Dein Ruf bei den Sternenfahrern: ${REP_NAMES[have]}. Gebraucht: ${REP_NAMES[g.lv]}. Er wächst, wenn du ihre Technik baust oder erforschst (Warpkern, Replikator, Traktorstrahl, Subraum-Relais, Holokammer, Warpfeld).`, nav: { tab: 'bau' }, label: 'Zum Bau' }
    }
    case 'season': {
      const have = st.seasonsGold ?? 0
      if (have >= g.n || herz < SEASON_MIN_HERZ) return null
      return { text: `Saison-Gold zählt pro Monat: Nur wenn alle Saisonziele des Monats auf Gold stehen. Bisher ${have} von ${g.n} Monaten.` }
    }
    case 'relics': {
      const have = RELIC_KEYS.filter((k) => (s.relics ?? []).includes(k)).length
      if (have >= g.n) return null
      return { text: `Relikte entstehen aus Fragmenten. Sie fallen bei Raubzügen, Expeditionen, Piratenwellen und im Minispiel. Doppelte Fragmente tauschst du im Relikt-Menü. Dir fehlen noch ${g.n - have} Relikte.` }
    }
    case 'perlen': {
      const have = s.goods?.perlen ?? 0
      if (have >= g.n) return null
      return { text: `Leerenperlen bekommst du aus Piratenwellen (montags), Expeditionen und Piratenwracks. Dir fehlen noch ${g.n - have}.`, nav: { tab: 'flotten' }, label: 'Zu den Flotten' }
    }
    case 'tech': {
      const genes = s.genes as Record<string, number>
      if (TECH.reduce((a, k) => a + (genes[k] ?? 0), 0) >= g.n) return null
      const free = TECH.some((k) => (genes[k] ?? 0) < GENES[k].maxLevel && requirementsMet(s, geneTarget(k, (genes[k] ?? 0) + 1)).ok)
      if (free) return null
      const first = TECH[0]
      const step = nextStep(s, geneTarget(first, (genes[first] ?? 0) + 1))
      return step ? { text: `Sternenfahrer-Technik braucht zuerst: ${stepText(step)}.`, nav: stepNav(step), label: REQ_LABEL } : null
    }
    case 'leviathan': {
      if ((s.ships.leviathan ?? 0) >= g.n) return null
      const d = UNITS.leviathan, miss: string[] = []
      if (s.buildings.werft < d.werft) miss.push(`Brutwerft Stufe ${d.werft}`)
      if (d.gene && (s.genes[d.gene.key as GeneKey] ?? 0) < d.gene.level) miss.push(`${GENES[d.gene.key as GeneKey]?.name ?? d.gene.key} Stufe ${d.gene.level}`)
      const m = requirementsMet(s, unitTarget('leviathan')).missing
      if (m.length) miss.push(missingText(m))
      return miss.length ? { text: `Der Leviathan-Brecher braucht: ${miss.join(', ')}.`, nav: { tab: 'werft' }, label: 'Zur Werft' } : null
    }
  }
}

/** Erste versteckte Hürde einer Story-Mission (oder null). Ohne Eintrag in r4gates.ts gilt die Textprüfung auf Kolonien und Außenposten. */
export function storyBlockFor(q: { id: string; desc: string }, c: QuestContext): StoryBlock | null {
  const gates = STORY_GATES[q.id]
  if (gates) for (const g of gates) { const b = evalGate(g, c); if (b) return b }
  const s = c.s
  return storyBlock(q.desc, s.buildings.nervenzentrum, (s.colonies ?? []).length, (s.outposts ?? []).length)
}
