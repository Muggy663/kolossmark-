// Paket r5: Orientierungshilfen für Fenster (Zeit bis leistbar, Mengenwahl, Uhrzeit). Reine Rechenhilfen, keine Spiellogik.
import { baseProduction, RESOURCE_KEYS, type PlayerState } from './economy'
import { productionMult, emptyGenes } from './genome'
import { relicProd } from './relics'
import { rebirthMult } from './evolution'

type Res = Record<'erz' | 'kristall' | 'plasma', number>

/** Grobe Erzeugung pro Stunde (Gebäude, Gene, Relikte, Wiedergeburt). Ohne Gürtel, Planeten und Resonanz: nur für „etwa in …“. */
export function ratesPerHour(s: Pick<PlayerState, 'buildings' | 'genes' | 'relics' | 'rebirths'>): Res {
  const base = baseProduction(s.buildings)
  const m = productionMult(s.genes ?? emptyGenes()) * relicProd(s.relics) * rebirthMult(s.rebirths)
  return { erz: base.erz * m, kristall: base.kristall * m, plasma: base.plasma * m }
}

/** Wartezeit in ms, bis alle Rohstoffe für den Preis da sind. 0 = jetzt leistbar, null = nie (Rate 0 bei Fehlbetrag). */
export function etaAfford(have: Res, need: Partial<Res>, perHour: Res): number | null {
  let worst = 0
  for (const k of RESOURCE_KEYS) {
    const lack = (need[k] ?? 0) - have[k]
    if (lack <= 0) continue
    if (perHour[k] <= 0) return null
    worst = Math.max(worst, (lack / perHour[k]) * 3_600_000)
  }
  return worst
}

/** Größte Menge n (0…cap), die sich noch bezahlen lässt, bei Stückpreis cost. */
export function maxAffordable(have: Res, cost: Partial<Res>, cap = Infinity): number {
  let n = cap
  for (const k of RESOURCE_KEYS) { const c = cost[k] ?? 0; if (c > 0) n = Math.min(n, Math.floor(have[k] / c)) }
  return Number.isFinite(n) ? Math.max(0, n) : 0
}

/** Menge für „Hälfte“: abgerundet, mindestens 1, wenn überhaupt etwas geht. */
export const halfOf = (max: number) => (max <= 0 ? 0 : Math.max(1, Math.floor(max / 2)))

/** Fertig-Zeitpunkt als Uhrzeit, mit Wochentag nur wenn nicht heute (locale z. B. 'de-DE'). */
export function clockAt(ts: number, now: number, locale = 'de-DE'): string {
  const d = new Date(ts), n = new Date(now)
  const same = d.toDateString() === n.toDateString()
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  return same ? time : `${d.toLocaleDateString(locale, { weekday: 'short' })} ${time}`
}
