// Besonderheiten der Planeten von Seraph-7. Schwimmt ein Koloss nah an einem Planeten vorbei, wirkt dessen Einfluss.
import { colossusPos, dist, generateSystem, planetPos, WORLD_SEED, type Colossus, type Planet } from './world'

export const PLANET_RANGE = 130
export interface PlanetTrait {
  title: string
  lore: string
  effect: string
  /** Produktionsfaktoren in der Nähe (1 = neutral). */
  prod?: { erz?: number; kristall?: number; plasma?: number }
}
export const PLANET_TRAITS: Record<string, PlanetTrait> = {
  Varek: { title: 'Glutwelt', lore: 'Ein glühender Felsball mit Lavameeren. Sein Magnetfeld reißt Erzbrocken aus den Asteroiden.', effect: '+25 % Erz in der Nähe', prod: { erz: 1.25 } },
  Ossim: { title: 'Eismond-Riese', lore: 'Ewiges Eis, in dem Kristalle wachsen wie Wälder. Die Kolosse kämmen sie im Vorbeiziehen ab.', effect: '+25 % Kristall in der Nähe', prod: { kristall: 1.25 } },
  Thalune: { title: 'Gartenwelt', lore: 'Grüne Ozeane voller Leuchtplankton. Hier tanken die Kolosse Plasma wie Nektar.', effect: '+30 % Plasma in der Nähe', prod: { plasma: 1.3 } },
  Krym: { title: 'Rote Wüste', lore: 'Ein Staubplanet mit gewaltigen Stürmen. Der Staub legt sich auf alles – auch auf die Bohrer.', effect: '−10 % Erz, +15 % Kristall in der Nähe', prod: { erz: 0.9, kristall: 1.15 } },
  Aurelis: { title: 'Goldener Ringplanet', lore: 'Sein Ring aus Goldstaub nährt alles, was ihn streift. Ein Sammelpunkt für Herden.', effect: '+10 % auf alle Rohstoffe in der Nähe', prod: { erz: 1.1, kristall: 1.1, plasma: 1.1 } },
  Ysmere: { title: 'Kristallfrostwelt', lore: 'Ein eisblauer Riese am Rand des Innenreichs. Auf seinen Gletschern wachsen Kristalle, groß wie Türme.', effect: '+35 % Kristall in der Nähe', prod: { kristall: 1.35 } },
  Kaldrun: { title: 'Schmiedewelt', lore: 'Weit draußen glüht ein Planet aus Erz und Magma. Wer hier vorbeizieht, kommt mit schwerer Beute zurück.', effect: '+35 % Erz, +10 % Plasma in der Nähe', prod: { erz: 1.35, plasma: 1.1 } },
  Nebbon: { title: 'Nebelriese', lore: 'Ein Gasriese voller violetter Schleier. Seine Strömungen treiben Plasma aus dem Inneren nach oben.', effect: '+15 % Plasma, −5 % Kristall in der Nähe', prod: { plasma: 1.15, kristall: 0.95 } },
}
export const PLANETS: Planet[] = generateSystem(WORLD_SEED).planets
export const traitOf = (p: Planet): PlanetTrait | null => PLANET_TRAITS[p.name] ?? null

/** Planeten in Reichweite des Kolosses zum Zeitpunkt t. */
export function planetsNear(c: Colossus, t: number): Planet[] {
  const pos = colossusPos(c, t)
  return PLANETS.filter((p) => dist(pos, planetPos(p, t)) <= PLANET_RANGE)
}
/** Kombinierter Produktionsfaktor aller Planeten in Reichweite. */
export function planetFactors(c: Colossus, t: number) {
  const f = { erz: 1, kristall: 1, plasma: 1 }
  for (const p of planetsNear(c, t)) {
    const pr = traitOf(p)?.prod
    if (!pr) continue
    f.erz *= pr.erz ?? 1; f.kristall *= pr.kristall ?? 1; f.plasma *= pr.plasma ?? 1
  }
  return f
}
