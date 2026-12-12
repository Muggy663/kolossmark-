// Genom-Forschung: Der Koloss selbst verändert sich. Jede Gensequenz hat Stufen.
import { HOUR } from './world'

export type GeneKey = 'stoffwechsel' | 'brutinstinkt' | 'panzerhaut' | 'sternenstrom' | 'schwarmsinn' | 'sturmhaut' | 'spaehsinn'
  | 'klingenkiefer' | 'schildgewebe' | 'frachtmagen' | 'baugedaechtnis' | 'tiefbohrung' | 'kristallsinn' | 'plasmaader'
export type Genes = Record<GeneKey, number>

export interface GeneDef {
  name: string
  icon: string
  desc: string
  effect: (lvl: number) => string
  baseCost: { erz: number; kristall: number; plasma: number }
  maxLevel: number
  /** Forschungszweig und Voraussetzung im Forschungsbaum. */
  branch?: BranchKey
  requires?: { gene: GeneKey; level: number }
}

export type BranchKey = 'bergbau' | 'wirtschaft' | 'kampf' | 'navigation'
export const BRANCHES: { key: BranchKey; name: string; icon: string; desc: string; genes: GeneKey[] }[] = [
  { key: 'bergbau', name: 'Bergbau', icon: '⛏', desc: 'Mehr Rohstoffe aus jedem Asteroiden.', genes: ['stoffwechsel', 'tiefbohrung', 'kristallsinn', 'plasmaader'] },
  { key: 'wirtschaft', name: 'Wirtschaft', icon: '🏗', desc: 'Schneller bauen, züchten und mehr heimbringen.', genes: ['baugedaechtnis', 'brutinstinkt', 'frachtmagen'] },
  { key: 'kampf', name: 'Kampf', icon: '⚔', desc: 'Härtere Panzer, schärfere Waffen, stärkere Schilde.', genes: ['panzerhaut', 'klingenkiefer', 'schildgewebe'] },
  { key: 'navigation', name: 'Navigation & Sinne', icon: '🧭', desc: 'Tempo, Spionage, Herdensinn und Sturmschutz.', genes: ['sternenstrom', 'spaehsinn', 'schwarmsinn', 'sturmhaut'] },
]
export const GENES: Record<GeneKey, GeneDef> = {
  stoffwechsel: {
    name: 'Stoffwechsel', icon: '🫀', desc: 'Der Koloss verdaut Asteroiden effizienter.',
    effect: (l) => `+${l * 6} % Produktion`, baseCost: { erz: 400, kristall: 300, plasma: 100 }, maxLevel: 20,
  },
  brutinstinkt: {
    name: 'Brutinstinkt', icon: '🥚', desc: 'Schnellere Zucht von Schiffen und Türmen.',
    effect: (l) => `−${Math.round((1 - Math.pow(0.92, l)) * 100)} % Zuchtzeit`, baseCost: { erz: 300, kristall: 400, plasma: 150 }, maxLevel: 15,
  },
  panzerhaut: {
    name: 'Panzerhaut', icon: '🛡', desc: 'Verhärtete Haut stärkt alle eigenen Einheiten.',
    effect: (l) => `+${l * 10} % Hülle aller Einheiten`, baseCost: { erz: 600, kristall: 300, plasma: 200 }, maxLevel: 15,
  },
  sternenstrom: {
    name: 'Sternenstrom', icon: '🌠', desc: 'Der Koloss lenkt Gravitationsströme zu seinen Flotten.',
    effect: (l) => `+${l * 8} % Flottentempo`, baseCost: { erz: 300, kristall: 500, plasma: 250 }, maxLevel: 15,
  },
  schwarmsinn: {
    name: 'Schwarmsinn', icon: '📡', desc: 'Spürt Verbündete auf größere Entfernung.',
    effect: (l) => `+${l * 40} Resonanzreichweite`, baseCost: { erz: 200, kristall: 400, plasma: 200 }, maxLevel: 10,
  },
  spaehsinn: {
    name: 'Spähersinn', icon: '🛰', desc: 'Schärft die Sinne der Späherdrohnen: schneller und schwerer abzufangen.',
    effect: (l) => `+${l * 12} % Drohnentempo · +${l * 10} % Spionagestärke`, baseCost: { erz: 200, kristall: 500, plasma: 150 }, maxLevel: 10,
  },
  sturmhaut: {
    name: 'Sturmhaut', icon: '⚡', desc: 'Schützt vor den Folgen des Leerensturms.',
    effect: (l) => `−${Math.min(100, l * 15)} % Sturmschaden`, baseCost: { erz: 500, kristall: 500, plasma: 100 }, maxLevel: 7,
  },
  klingenkiefer: {
    name: 'Klingenkiefer', icon: '🦷', desc: 'Schärfere Waffen für alle Schiffe und Türme. Ab Stufe 2 können Stachelrochen gezüchtet werden.',
    effect: (l) => `+${l * 6} % Angriff`, baseCost: { erz: 700, kristall: 400, plasma: 250 }, maxLevel: 15,
  },
  schildgewebe: {
    name: 'Schildgewebe', icon: '🔰', desc: 'Lebende Schildzellen laden sich stärker auf.',
    effect: (l) => `+${l * 8} % Schilde`, baseCost: { erz: 400, kristall: 700, plasma: 250 }, maxLevel: 15,
  },
  frachtmagen: {
    name: 'Frachtmagen', icon: '🎒', desc: 'Dehnbare Mägen: Schiffe tragen mehr Beute heim.',
    effect: (l) => `+${l * 10} % Ladekapazität`, baseCost: { erz: 500, kristall: 300, plasma: 100 }, maxLevel: 10,
  },
  baugedaechtnis: {
    name: 'Baugedächtnis', icon: '🏗', desc: 'Der Koloss erinnert sich, wie er gewachsen ist. Alle Gebäude wachsen schneller.',
    effect: (l) => `−${Math.round((1 - Math.pow(0.95, l)) * 100)} % Bauzeit`, baseCost: { erz: 600, kristall: 600, plasma: 200 }, maxLevel: 10,
  },
  tiefbohrung: {
    name: 'Tiefbohrung', icon: '🪨', desc: 'Der Koloss frisst sich tiefer in die Asteroiden.',
    effect: (l) => `+${l * 6} % Erz`, baseCost: { erz: 500, kristall: 250, plasma: 80 }, maxLevel: 15,
  },
  kristallsinn: {
    name: 'Kristallsinn', icon: '💠', desc: 'Feine Sinne spüren Kristalladern auf.',
    effect: (l) => `+${l * 6} % Kristall`, baseCost: { erz: 300, kristall: 450, plasma: 100 }, maxLevel: 15,
  },
  plasmaader: {
    name: 'Plasmaader', icon: '🩸', desc: 'Neue Adern leiten mehr Plasma aus dem Kreislauf.',
    effect: (l) => `+${l * 6} % Plasma`, baseCost: { erz: 400, kristall: 400, plasma: 200 }, maxLevel: 15,
  },
}
// Voraussetzungen im Baum (Zweig wird aus BRANCHES gesetzt)
const REQ: Partial<Record<GeneKey, [GeneKey, number]>> = {
  tiefbohrung: ['stoffwechsel', 2], kristallsinn: ['stoffwechsel', 2], plasmaader: ['stoffwechsel', 3],
  brutinstinkt: ['baugedaechtnis', 1], frachtmagen: ['baugedaechtnis', 2],
  klingenkiefer: ['panzerhaut', 1], schildgewebe: ['panzerhaut', 2],
  spaehsinn: ['sternenstrom', 1], schwarmsinn: ['sternenstrom', 1], sturmhaut: ['schwarmsinn', 2],
}
for (const b of BRANCHES) for (const g of b.genes) {
  GENES[g].branch = b.key
  const r = REQ[g]
  if (r) GENES[g].requires = { gene: r[0], level: r[1] }
}
/** Ist die Voraussetzung im Forschungsbaum erfüllt? */
export const geneUnlocked = (g: GeneKey, genes: Partial<Genes>) => { const r = GENES[g].requires; return !r || (genes[r.gene] ?? 0) >= r.level }

export const GENE_KEYS = Object.keys(GENES) as GeneKey[]

export const emptyGenes = (): Genes => ({
  stoffwechsel: 0, brutinstinkt: 0, panzerhaut: 0, sternenstrom: 0, schwarmsinn: 0, sturmhaut: 0, spaehsinn: 0,
  klingenkiefer: 0, schildgewebe: 0, frachtmagen: 0, baugedaechtnis: 0, tiefbohrung: 0, kristallsinn: 0, plasmaader: 0,
})

export interface ResearchQueue { gene: GeneKey; level: number; finishAt: number; startAt?: number }

export function geneCost(g: GeneKey, level: number) {
  const b = GENES[g].baseCost, f = Math.pow(1.8, level - 1)
  return { erz: Math.floor(b.erz * f), kristall: Math.floor(b.kristall * f), plasma: Math.floor(b.plasma * f) }
}

/** Forschungszeit in ms. Höheres Genlabor forscht schneller. */
export function geneTime(g: GeneKey, level: number, genlabor: number, worldSpeed: number): number {
  const c = geneCost(g, level)
  const hours = (c.erz + c.kristall + c.plasma) / 2000 / (1 + genlabor) / worldSpeed
  return Math.max(15_000, Math.round(hours * HOUR))
}

/** Höchste erforschbare Stufe hängt vom Genlabor ab. */
export const geneCap = (g: GeneKey, genlabor: number) => Math.min(GENES[g].maxLevel, genlabor * 2)

// Effekte
export const productionMult = (g: Partial<Genes>) => 1 + (g.stoffwechsel ?? 0) * 0.06
export const breedMult = (g: Partial<Genes>) => Math.pow(0.92, g.brutinstinkt ?? 0)
export const hullMult = (g: Partial<Genes>) => 1 + (g.panzerhaut ?? 0) * 0.1
export const speedMult = (g: Partial<Genes>) => 1 + (g.sternenstrom ?? 0) * 0.08
/** Tempo-Faktor einer Flotte: reine Drohnenflüge profitieren zusätzlich vom Spähersinn. */
export const fleetSpeedMult = (g: Partial<Genes>, droneOnly: boolean) => speedMult(g) * (droneOnly ? 1 + (g.spaehsinn ?? 0) * 0.12 : 1)
export const scoutPower = (g: Partial<Genes>) => 1 + (g.spaehsinn ?? 0) * 0.1
export const rangeBonus = (g: Partial<Genes>) => (g.schwarmsinn ?? 0) * 40
export const stormResist = (g: Partial<Genes>) => Math.min(1, (g.sturmhaut ?? 0) * 0.15)
export const attackMult = (g: Partial<Genes>) => 1 + (g.klingenkiefer ?? 0) * 0.06
export const shieldMult = (g: Partial<Genes>) => 1 + (g.schildgewebe ?? 0) * 0.08
export const cargoMult = (g: Partial<Genes>) => 1 + (g.frachtmagen ?? 0) * 0.1
export const buildGeneMult = (g?: Partial<Genes>) => Math.pow(0.95, g?.baugedaechtnis ?? 0)
/** Zusätzlicher Produktionsfaktor je Rohstoff (Bergbau-Zweig). */
export const resGeneMult = (g: Partial<Genes>, k: 'erz' | 'kristall' | 'plasma') => 1 + (k === 'erz' ? g.tiefbohrung ?? 0 : k === 'kristall' ? g.kristallsinn ?? 0 : g.plasmaader ?? 0) * 0.06
