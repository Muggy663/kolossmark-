// Ruf bei den Fraktionen: Nomaden (Handel), Piraten (Tribut oder Kampf), Sternenfahrer (Technik).
// Ruf entsteht durch Taten und bringt kleine, dauerhafte Vorteile.
export type FactionKey = 'nomaden' | 'piraten' | 'sternenfahrer'
export interface FactionDef { key: FactionKey; name: string; icon: string; desc: string; how: string; perks: string[] }
export const FACTIONS: Record<FactionKey, FactionDef> = {
  nomaden: {
    key: 'nomaden', name: 'Nomaden', icon: '🐪', desc: 'Händler der drei Stationen. Sie merken sich, wer fair mit ihnen tauscht.',
    how: 'Handeln an den Stationen (je 2.000 Erz Wert ein Punkt).',
    perks: ['', 'Gebühr fern vom Basar 13 % statt 15 %', 'Gebühr 11 %', 'Gebühr 9 %', 'Gebühr nur noch 5 %'],
  },
  piraten: {
    key: 'piraten', name: 'Leerenpiraten', icon: '☠', desc: 'Gesetzlose der äußeren Bahnen. Mit Tribut erkauft man Ruhe – wer sie besiegt, macht sie wütend.',
    how: 'Tribut zahlen (je 1.000 Erz Wert ein Punkt). Abgewehrte Überfälle kosten 15, besiegte Mutterschiff-Wellen 10 Punkte.',
    perks: ['', 'Überfälle 25 % seltener', 'Überfälle 50 % seltener', 'Überfälle 75 % seltener', 'Keine Überfälle mehr (Herausforderungen gehen weiter)'],
  },
  sternenfahrer: {
    key: 'sternenfahrer', name: 'Sternenfahrer', icon: '🖖', desc: 'Die Erbauer des Forschungskreuzers. Ihr Logbuch öffnet sich dem, der ihre Technik ehrt.',
    how: 'Technik-Gebäude bauen (10), Technik-Gene erforschen (10), Siege in Vorrh-12 (5).',
    perks: ['', '−3 % Forschungszeit Technik', '−6 % Forschungszeit Technik', '−9 % Forschungszeit Technik', '−12 % Forschungszeit Technik'],
  },
}
export const FACTION_KEYS = Object.keys(FACTIONS) as FactionKey[]
export const REP_LEVELS = [0, 100, 300, 700, 1500]
export const REP_NAMES = ['Fremd', 'Bekannt', 'Geschätzt', 'Verbündet', 'Legende']
export type Reputation = Partial<Record<FactionKey, number>>
/** Rufstufe 0…4 aus Punkten (negativer Ruf zählt als Stufe 0). */
export function repLevel(points: number | undefined): number {
  let l = 0
  REP_LEVELS.forEach((t, i) => { if ((points ?? 0) >= t) l = i })
  return l
}
/** Fortschritt zur nächsten Stufe (0…1). */
export function repProgress(points: number | undefined) {
  const p = Math.max(0, points ?? 0), l = repLevel(p)
  if (l >= REP_LEVELS.length - 1) return 1
  return (p - REP_LEVELS[l]) / (REP_LEVELS[l + 1] - REP_LEVELS[l])
}
// Effekte
/** Nomaden-Ruf senkt die Gebühr beim Handel aus der Ferne (am Basar gibt es ohnehin keine – so bleibt der beste Kurs unverändert). */
export const nomadFeeCut = (r?: Reputation) => [0, 0.02, 0.04, 0.06, 0.1][repLevel(r?.nomaden)]
/** Faktor auf den Tauschkurs (fee = Grundgebühr der Ferne). */
export const nomadBonus = (r: Reputation | undefined, atBazaar: boolean, fee: number) => atBazaar ? 1 : (1 - fee + nomadFeeCut(r)) / (1 - fee)
/** Faktor für die Wartezeit zwischen Piratenüberfällen (Infinity = keine Überfälle). */
export const pirateCooldownMult = (r?: Reputation) => [1, 1 / 0.75, 2, 4, Infinity][repLevel(r?.piraten)]
export const sternResearchMult = (r?: Reputation) => 1 - 0.03 * repLevel(r?.sternenfahrer)
/** Punkte für einen Tausch/Tribut nach Wert in Erz. */
export const tradeRep = (erzValue: number) => Math.max(1, Math.floor(erzValue / 2000))
/** Kleinsthandel (Wert unter 200 Erz) zählt nicht für Ruf, Statistik, Tages- und Saisonziele (sonst genügt Staubhandel gegen die Ziele). */
export const TRADE_COUNT_MIN_VALUE = 200
export const tradeCounts = (erzValue: number) => erzValue >= TRADE_COUNT_MIN_VALUE
export const tributeRep = (erzValue: number) => Math.floor(erzValue / 1000)
export const TRIBUTE_MIN = 1000
export const REP = { pirateRepelled: -15, swarmWin: -10, techBuild: 10, techGene: 10, vorrhWin: 5 }
