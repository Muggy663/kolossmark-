// Systemereignisse: feste Wochentage mit Sonderregeln. Deterministisch aus der Zeit,
// damit Client (Anzeige) und Server (Regeln) ohne Speicher dasselbe Ereignis sehen.
export type EventKey = 'brutzeit' | 'splitterregen' | 'beutezug' | 'piratenschwarm'

export interface GameEventDef { key: EventKey; name: string; icon: string; desc: string }

export const EVENTS: Record<EventKey, GameEventDef> = {
  brutzeit: { key: 'brutzeit', name: 'Brutzeit', icon: '🥚', desc: 'Die Kolosse sind fruchtbar: Zucht von Schiffen und Türmen 25 % schneller.' },
  splitterregen: { key: 'splitterregen', name: 'Splitterregen', icon: '✴', desc: 'Ein Meteorschauer zieht durchs System: Siege über wilde Kolosse bringen doppelt so viele Sternensplitter.' },
  beutezug: { key: 'beutezug', name: 'Beutezug', icon: '💰', desc: 'Die wilden Kolosse sind vollgefressen: Raubzüge gegen sie bringen 50 % mehr Beute.' },
  piratenschwarm: { key: 'piratenschwarm', name: 'Piratenschwarm', icon: '☠', desc: 'Ein Piraten-Mutterschiff kreuzt durchs System. Greife es freiwillig an: Jede besiegte Welle bringt Rohstoffe, Leerenperlen und Chronit – die nächste Welle ist stärker.' },
}

import { extraBreedMult, extraSplitterMult, extraCargoMult } from './content103q7'
const DAY = 86_400_000
/** Ereignis je Wochentag (UTC, 0 = Sonntag). */
const BY_WEEKDAY: (EventKey | null)[] = ['beutezug', 'piratenschwarm', 'brutzeit', null, 'splitterregen', null, 'beutezug']

export interface ActiveEvent extends GameEventDef { startsAt: number; endsAt: number }

function eventOfDay(day: number): EventKey | null {
  return BY_WEEKDAY[new Date(day * DAY).getUTCDay()]
}

/** Laufendes Ereignis zum Zeitpunkt t oder null. */
export function eventAt(t: number): ActiveEvent | null {
  const day = Math.floor(t / DAY)
  const key = eventOfDay(day)
  if (!key) return null
  // Gleiche Ereignisse an Folgetagen (Wochenende) zu einem Zeitraum zusammenfassen
  let start = day, end = day + 1
  while (eventOfDay(start - 1) === key) start--
  while (eventOfDay(end) === key) end++
  return { ...EVENTS[key], startsAt: start * DAY, endsAt: end * DAY }
}

/** Nächstes Ereignis, das nach t beginnt. */
export function nextEvent(t: number): ActiveEvent | null {
  const cur = eventAt(t)
  let day = Math.floor((cur ? cur.endsAt : t) / DAY) + (cur ? 0 : 1)
  for (let i = 0; i < 8; i++, day++) {
    const e = eventAt(day * DAY)
    if (e && e.startsAt >= day * DAY) return e
  }
  return null
}

export const eventBreedMult = (t: number) => (eventAt(t)?.key === 'brutzeit' ? 0.75 : 1) * extraBreedMult(t)
export const eventSplitterMult = (t: number) => (eventAt(t)?.key === 'splitterregen' ? 2 : 1) * extraSplitterMult(t)
export const eventRaidCargoMult = (t: number) => (eventAt(t)?.key === 'beutezug' ? 1.5 : 1) * extraCargoMult(t)
