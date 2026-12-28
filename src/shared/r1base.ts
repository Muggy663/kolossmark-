// Kleine Hilfsfunktionen für das Basisfenster (v0.104 Paket r1): Wartezeit bis bezahlbar, Lager zu klein,
// Kostenvergleich, Erstattung, Uhrzeit. Reine Rechnungen ohne Zustand, damit sie sich testen lassen.
import { outpostSlots } from './outposts'

type Key = 'erz' | 'kristall' | 'plasma'
export type Res3 = Record<Key, number>
const KEYS: Key[] = ['erz', 'kristall', 'plasma']

/** Zeit (ms), bis ein Preis bei gleichbleibender Förderung bezahlbar ist. 0 = schon bezahlbar, null = nie (Lager zu klein oder keine Förderung). */
export function waitMs(c: Res3, res: Res3, prod: Res3, cap: number): number | null {
  let ms = 0
  for (const k of KEYS) {
    if (c[k] > cap) return null
    const miss = c[k] - res[k]
    if (miss <= 0) continue
    if (prod[k] <= 0) return null
    ms = Math.max(ms, (miss / prod[k]) * 3600000)
  }
  return ms
}

/** Rohstoffe, deren Preis größer ist als das Lager (dann hilft nur ein größeres Lager). */
export function storageBlock(c: Res3, cap: number): Key[] {
  return KEYS.filter((k) => c[k] > cap)
}

/** Zeit (ms), bis das Lager für einen Rohstoff voll ist; null, wenn schon voll oder ohne Förderung. */
export function fullInMs(have: number, cap: number, perHour: number): number | null {
  const room = cap - have
  return room <= 0 || perHour <= 0 ? null : (room / perHour) * 3600000
}

/** Wie viel Prozent teurer die nächste Stufe gegenüber der aktuellen ist (Summe aller Rohstoffe). 0, wenn es keine Vorstufe gibt. */
export function costGrowthPct(prev: Res3, next: Res3): number {
  const a = prev.erz + prev.kristall + prev.plasma, b = next.erz + next.kristall + next.plasma
  return a > 0 ? Math.round((b / a - 1) * 100) : 0
}

/** Erstattung beim Abbrechen: Anteil (0 bis 1) der Kosten, je Rohstoff abgerundet. */
export function refundAmounts(c: Res3, share: number): Res3 {
  const s = Math.max(0, Math.min(1, share))
  return { erz: Math.floor(c.erz * s), kristall: Math.floor(c.kristall * s), plasma: Math.floor(c.plasma * s) }
}

/** Ab welchem Kolossherz es den nächsten Außenposten-Platz gibt (null, wenn alle offen sind). */
export function nextOutpostSlotHerz(herz: number): number | null {
  const now = outpostSlots(herz)
  for (let h = herz + 1; h <= 40; h++) if (outpostSlots(h) > now) return h
  return null
}

/** Summe mehrerer Förderungen je Rohstoff. */
export function sumRes(list: Res3[]): Res3 {
  const out: Res3 = { erz: 0, kristall: 0, plasma: 0 }
  for (const r of list) for (const k of KEYS) out[k] += r[k]
  return out
}

/** Uhrzeit eines Zeitpunkts: heute „14:32“, sonst mit Wochentag („Sa. 03:10“). */
export function clockLabel(ts: number, now: number, locale?: string): string {
  const d = new Date(ts), n = new Date(now)
  const same = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate()
  const time = d.toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })
  return same ? time : `${d.toLocaleDateString(locale, { weekday: 'short' })} ${time}`
}
