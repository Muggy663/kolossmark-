// Außenposten in den Gürteln von Seraph-7: je Gürtel einer, liefert rund um die Uhr dessen Rohstoff.
// Der Außenposten sammelt einen Vorrat (bis OUTPOST_STOCK_H Stunden) und liefert ihn, sobald der eigene Koloss durch den Gürtel zieht.
// Dort steigt zusätzlich der Gürtelbonus (Versorgung). So zählt die Flugbahn des Kolosses.
import { colossusPos, HOUR, SYSTEM_INNER, type Belt, type Colossus } from './world'

export interface Outpost {
  /** Gürtel-ID (b0 Erz, b1 Kristall, b2 Plasma). */
  belt: string
  level: number
  builtAt: number
  /** Vorrat im Rohstoff des Gürtels, wartet auf den nächsten Durchzug. */
  stock?: number
}
type Res = { erz: number; kristall: number; plasma: number }

export const OUTPOST_FIRST_HERZ = 6
/** Plätze: einer ab Kolossherz 6, zwei ab 9, drei ab 12 (je Gürtel höchstens einer). */
export const outpostSlots = (herz: number) => herz >= 12 ? 3 : herz >= 9 ? 2 : herz >= OUTPOST_FIRST_HERZ ? 1 : 0
export const OUTPOST_MAX_LEVEL = 10
/** Höchststufe: nie über dem Kolossherz. */
export const outpostCap = (herz: number) => Math.min(OUTPOST_MAX_LEVEL, herz)
/** Gürtelbonus mit eigenem Außenposten (sonst BELT_BONUS = 3). */
export const OUTPOST_BELT_BONUS = 4

const BASE: Res = { erz: 220, kristall: 150, plasma: 60 }
/** Förderung pro Stunde einer Stufe (nur der Rohstoff des Gürtels). */
export const outpostOutput = (res: keyof Res, level: number) => Math.round(BASE[res] * level * Math.pow(1.12, level))
/** Kosten für Stufe `level` (1 = Bau). */
export function outpostCost(level: number): Res {
  const f = Math.pow(1.7, level - 1)
  return { erz: Math.round(6000 * f), kristall: Math.round(4000 * f), plasma: Math.round(1500 * f) }
}
/** So viele Stunden Förderung passen in den Vorrat. */
export const OUTPOST_STOCK_H = 72
export const outpostCapStock = (res: keyof Res, level: number) => outpostOutput(res, level) * OUTPOST_STOCK_H
/** Nächster Zeitpunkt, an dem der Koloss im Band des Gürtels steht (Suche in 15-Minuten-Schritten, höchstens 10 Tage). */
export function nextBeltPass(c: Colossus, belt: Belt, from: number, horizonH = 240): number | null {
  for (let t = from; t <= from + horizonH * HOUR; t += 15 * 60_000) {
    const p = colossusPos(c, t), r = Math.hypot(p.x, p.y)
    if (r >= belt.inner && r <= belt.outer) return t
  }
  return null
}
/** Öffentlicher Eintrag in world/seraph7/outposts, damit andere Kommandanten den Außenposten sehen. */
export interface OutpostPublic { id: string; owner: string; ownerName: string; belt: string; level: number; pos: { x: number; y: number }; builtAt: number }
/** Ziel-ID eines Außenpostens: op:UID:GÜRTEL. */
export const outpostId = (uid: string, belt: string) => `op:${uid}:${belt}`
export function parseOutpostId(id: string | undefined | null): { uid: string; belt: string } | null {
  const m = /^op:([^:]+):([^:]+)$/.exec(id ?? '')
  return m ? { uid: m[1], belt: m[2] } : null
}
/** Wachdrohnen: jeder Außenposten verteidigt sich selbst, fällt aber ohne stationierte Flotte schnell. */
export const outpostBaseDefense = (level: number): { jaeger: number } => ({ jaeger: Math.round(6 * Math.pow(level, 1.5)) })
/** So lange bleibt eine stationierte Flotte am Außenposten, bevor sie heimkehrt. */
export const OUTPOST_GUARD_MS = 30 * 24 * HOUR
export const hasOutpost = (list: Outpost[] | null | undefined, beltId: string | undefined) => !!beltId && !!list?.some((o) => o.belt === beltId)
/** Summe aller Außenposten pro Stunde. */
export function outpostTotal(list: Outpost[] | null | undefined, belts: Belt[]): Res {
  const s: Res = { erz: 0, kristall: 0, plasma: 0 }
  for (const o of list ?? []) {
    const b = belts.find((x) => x.id === o.belt)
    if (b) s[b.resource] += outpostOutput(b.resource, o.level)
  }
  return s
}
/** Fester Platz auf dem Gürtel, je Spieler verschieden (Mitte des Gürtels). */
export function outpostPos(uid: string, beltId: string, belts: Belt[]): { x: number; y: number } | null {
  const b = belts.find((x) => x.id === beltId)
  if (!b) return null
  let h = 2166136261
  for (const ch of uid + beltId) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const a = ((h >>> 0) / 4294967296) * Math.PI * 2, r = (b.inner + b.outer) / 2
  return { x: Math.cos(a) * r, y: Math.sin(a) * r }
}
/** Zieht die Bahn des Kolosses (Mittelradius ± Schwankung) durch den Gürtel? */
export const beltOnOrbit = (c: Pick<Colossus, 'baseRadius' | 'wobble'>, belt: Pick<Belt, 'inner' | 'outer'>) =>
  c.baseRadius + c.wobble >= belt.inner && c.baseRadius - c.wobble <= belt.outer
/** Gürtel im Außenreich liefern nur Kolossen, deren Bahn hindurchführt (der Vorrat kommt beim Durchzug). Innere Gürtel bleiben wie immer für alle offen. */
export function beltReachBlock(c: Pick<Colossus, 'baseRadius' | 'wobble'>, belt: Pick<Belt, 'inner' | 'outer'>): string | null {
  if (belt.inner < SYSTEM_INNER || beltOnOrbit(c, belt)) return null
  return 'Die Bahn deines Kolosses führt nicht durch diesen Gürtel, der Vorrat käme nie an'
}
/** Warum ein Außenposten nicht gebaut werden kann (oder null). */
export function outpostBuildBlock(list: Outpost[] | null | undefined, beltId: string, herz: number, belts: Belt[]): string | null {
  if (!belts.some((b) => b.id === beltId)) return 'Unbekannter Gürtel'
  if (hasOutpost(list, beltId)) return 'In diesem Gürtel steht schon dein Außenposten'
  const slots = outpostSlots(herz)
  if (!slots) return `Außenposten gibt es ab Kolossherz ${OUTPOST_FIRST_HERZ}`
  if ((list?.length ?? 0) >= slots) return `Dein Kolossherz trägt ${slots} Außenposten. Weitere ab Kolossherz ${slots === 1 ? 9 : 12}`
  return null
}
