// Genom-Forschung: Der Koloss selbst verändert sich. Jede Gensequenz hat Stufen.
import { HOUR } from './world'

export type GeneKey = 'stoffwechsel' | 'brutinstinkt' | 'panzerhaut' | 'sternenstrom' | 'schwarmsinn' | 'sturmhaut' | 'spaehsinn'
  | 'klingenkiefer' | 'schildgewebe' | 'frachtmagen' | 'baugedaechtnis'
export type Genes = Record<GeneKey, number>

export interface GeneDef {
  name: string
  icon: string
  desc: string
  effect: (lvl: number) => string
  baseCost: { erz: number; kristall: number; plasma: number }
  maxLevel: number
}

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
}

export const GENE_KEYS = Object.keys(GENES) as GeneKey[]

export const emptyGenes = (): Genes => ({
  stoffwechsel: 0, brutinstinkt: 0, panzerhaut: 0, sternenstrom: 0, schwarmsinn: 0, sturmhaut: 0, spaehsinn: 0,
  klingenkiefer: 0, schildgewebe: 0, frachtmagen: 0, baugedaechtnis: 0,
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
