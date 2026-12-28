// Herdenduell (v0.105, Paket p7): Regeln, Fensterwahl und Punkte. Reine Funktionen, gemeinsam für Client und Server.
// Ablauf: Anführer fordert heraus -> Gegenseite wählt binnen 24 h eines von 3 Zeitfenstern (oder lehnt ab) ->
// mindestens 48 h später läuft das 2-h-Fenster -> danach holt ein Mitglied das Ergebnis ab.

export const DUEL_RESPOND_MS = 24 * 3_600_000
export const DUEL_LEAD_MS = 48 * 3_600_000
export const DUEL_WINDOW_MS = 2 * 3_600_000
export const DUEL_COOLDOWN_MS = 5 * 86_400_000
/** Wer eine Herausforderung gestellt hat, die abgelehnt wurde oder verfiel, wartet so lange. */
export const DUEL_DECLINE_COOLDOWN_MS = 24 * 3_600_000
export const DUEL_MIN_MEMBERS = 3
export const DUEL_MIN_AGE_MS = 7 * 86_400_000
/** Stärke und Größe dürfen höchstens um diesen Faktor auseinanderliegen. */
export const DUEL_MAX_RATIO = 2
/** Uhrzeiten (Europe/Berlin) der drei Vorschläge. */
export const DUEL_HOURS = [10, 16, 20] as const

export const DUEL_POINTS = { win: 3, repel: 2, bossMax: 5 } as const
/** Schaden am Urkoloss je Punkt (nur Schaden der eigenen Mitglieder, höchstens bossMax Punkte je Angriff). */
export const DUEL_BOSS_DMG_PER_POINT = 20_000
/** Höchstens so viele Punkte kann ein einzelnes Mitglied beitragen. */
export const DUEL_MEMBER_CAP = 15
/** Derselbe Angreifer gegen dasselbe Ziel zählt höchstens so oft (gegen abgesprochenes Hochzählen). */
export const DUEL_PAIR_CAP = 2
/** Unter dieser Gesamtpunktzahl bleibt das Duell ohne Ergebnis. */
export const DUEL_MIN_TOTAL = 6
/** Mindestabstand der Punkte für einen Sieg. */
export const DUEL_MIN_LEAD = 2
export const DUEL_CHRONIT = { win: 10, other: 5 } as const

export type DuelStatus = 'proposed' | 'scheduled' | 'declined' | 'expired' | 'cancelled' | 'done'
export interface DuelDoc {
  id: string
  a: string; b: string            // a = Herausforderer, b = Herausgeforderte (Herden-IDs)
  aName: string; bName: string
  aTag: string; bTag: string
  aLeader: string; bLeader: string
  status: DuelStatus
  createdAt: number
  respondBy: number
  options: number[]               // drei Startzeiten
  start?: number; end?: number
  result?: DuelResult | null
}
export interface DuelResult { a: number; b: number; winner: 'a' | 'b' | 'draw' | 'void'; settledAt: number; by: Record<string, number> }
export type DuelPhase = 'proposed' | 'expired' | 'scheduled' | 'running' | 'ended' | 'declined' | 'cancelled' | 'done'

/** Zustand eines Duells zum Zeitpunkt `now`. „expired“ = die Antwortfrist ist verstrichen, „ended“ = das Fenster ist vorbei, das Ergebnis wartet. */
export function duelPhase(d: Pick<DuelDoc, 'status' | 'respondBy' | 'start' | 'end'>, now: number): DuelPhase {
  if (d.status === 'proposed') return now > d.respondBy ? 'expired' : 'proposed'
  if (d.status === 'scheduled') {
    const s = d.start ?? 0, e = d.end ?? 0
    return now < s ? 'scheduled' : now < e ? 'running' : 'ended'
  }
  return d.status
}
/** Eine Herde hat ein offenes Duell, solange es vorgeschlagen (nicht verfallen), geplant oder noch nicht abgeholt ist. */
export const duelOpen = (p: DuelPhase) => p === 'proposed' || p === 'scheduled' || p === 'running' || p === 'ended'

// ───────── Zeit (Europe/Berlin) ─────────
const BERLIN = 'Europe/Berlin'
function berlinParts(t: number): { y: number; m: number; d: number; h: number; mi: number; s: number } {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: BERLIN, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
  const o: Record<string, number> = {}
  for (const p of f.formatToParts(new Date(t))) if (p.type !== 'literal') o[p.type] = Number(p.value)
  return { y: o.year, m: o.month, d: o.day, h: o.hour, mi: o.minute, s: o.second }
}
/** UTC-Zeit für „Jahr-Monat-Tag Stunde:00“ nach Berliner Ortszeit (Tag darf über den Monat hinauslaufen). */
export function berlinTime(y: number, m: number, d: number, h: number): number {
  const wall = Date.UTC(y, m - 1, d, h, 0, 0)
  let t = wall
  for (let i = 0; i < 3; i++) {
    const p = berlinParts(t)
    t += wall - Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s)
  }
  return t
}
/** Berliner Stunde (0-23) einer Zeit. */
export const berlinHour = (t: number) => berlinParts(t).h

/** Drei Startzeiten zu verschiedenen Tageszeiten (10, 16, 20 Uhr Berliner Zeit) an drei aufeinanderfolgenden Tagen, alle frühestens bei `earliest`. */
export function duelOptions(earliest: number): number[] {
  const p = berlinParts(earliest)
  const out: number[] = []
  for (let i = 0; i < DUEL_HOURS.length; i++) {
    let t = berlinTime(p.y, p.m, p.d + i, DUEL_HOURS[i])
    if (t < earliest) t = berlinTime(p.y, p.m, p.d + i + 1, DUEL_HOURS[i])
    out.push(t)
  }
  return out
}
/** Frühester Start eines Vorschlags, der jetzt gestellt wird: Antwortfrist plus 48 h Vorlauf. */
export const duelEarliest = (now: number) => now + DUEL_RESPOND_MS + DUEL_LEAD_MS

/** Antwort der Herausgeforderten prüfen: gültiger Vorschlag, noch rechtzeitig, mit mindestens 48 h Vorlauf. Gibt den Start zurück oder null. */
export function pickStart(d: Pick<DuelDoc, 'options' | 'respondBy'>, pick: unknown, now: number): number | null {
  if (typeof pick !== 'number' || !Number.isInteger(pick) || pick < 0 || pick >= d.options.length) return null
  if (now > d.respondBy) return null
  const s = d.options[pick]
  return s - now >= DUEL_LEAD_MS ? s : null
}

// ───────── Berechtigung ─────────
export interface DuelHerdInfo {
  memberCount: number; createdAt: number; newbie?: boolean; p7cool?: number
  /** Offenes Duell dieser Herde (Phase), falls vorhanden. */
  open?: DuelPhase | null
}
/** Grund, warum eine Herde nicht an einem Duell teilnehmen kann (null = kann). `self` = Text für die eigene Herde. */
export function duelBlock(h: DuelHerdInfo, now: number, self: boolean): string | null {
  const who = self ? 'Eure Herde' : 'Diese Herde'
  if (h.newbie === true || now - (h.createdAt ?? 0) < DUEL_MIN_AGE_MS) return `${who} ist noch zu neu für Duelle (mindestens ${Math.round(DUEL_MIN_AGE_MS / 86_400_000)} Tage).`
  if ((h.memberCount ?? 0) < DUEL_MIN_MEMBERS) return `${who} braucht mindestens ${DUEL_MIN_MEMBERS} Mitglieder.`
  if (h.open && duelOpen(h.open)) return `${who} hat schon ein Duell.`
  if ((h.p7cool ?? 0) > now) return `${who} macht noch Duellpause.`
  return null
}
/** Stärke einer Herde: Summe der Wertungen ihrer acht stärksten Mitglieder. */
export const herdPower = (scores: readonly number[]) => [...scores].sort((a, b) => b - a).slice(0, 8).reduce((s, x) => s + Math.max(0, x), 0)
/** Ähnlich stark: Größe und Stärke höchstens um den Faktor DUEL_MAX_RATIO verschieden. */
export function herdsSimilar(a: { members: number; power: number }, b: { members: number; power: number }): boolean {
  const ok = (x: number, y: number) => Math.max(x, y) <= Math.max(1, Math.min(x, y)) * DUEL_MAX_RATIO
  return ok(a.members, b.members) && ok(a.power, b.power)
}

// ───────── Punkte ─────────
/** Kampf-Ereignis, das der Server bei Angriffen von Herdenmitgliedern festhält (Sammlung p7ev). */
export interface DuelEvent {
  at: number
  k: 'atk' | 'boss'
  /** Angreifer (bei „boss“: das Mitglied, das Schaden gemacht hat) und dessen Herde. */
  a: string; ah: string
  /** Verteidiger (nur „atk“) und ob der Angreifer gewonnen hat. */
  d?: string; won?: boolean
  dmg?: number
}
export interface DuelSide { id: string; members: readonly string[] }
export interface DuelScore { a: number; b: number; by: Record<string, number>; counted: number }

/** Punkte je Seite aus den Ereignissen im Fenster [start, end). Erfolgreiche Angriffe auf die Gegnerherde: 3. Abgewehrte Angriffe der Gegnerherde: 2 für den Verteidiger. Urkoloss-Schaden: 1 je 20.000, höchstens 5 je Angriff. */
export function scoreDuel(events: readonly DuelEvent[], start: number, end: number, A: DuelSide, B: DuelSide): DuelScore {
  const inA = new Set(A.members), inB = new Set(B.members)
  const res: DuelScore = { a: 0, b: 0, by: {}, counted: 0 }
  const pair = new Map<string, number>()
  const list = events.filter((e) => e.at >= start && e.at < end).sort((x, y) => x.at - y.at)
  const give = (uid: string, side: 'a' | 'b', pts: number) => {
    const had = res.by[uid] ?? 0
    const add = Math.max(0, Math.min(pts, DUEL_MEMBER_CAP - had))
    if (!add) return
    res.by[uid] = had + add
    res[side] += add
    res.counted++
  }
  for (const e of list) {
    if (e.k === 'boss') {
      const side = e.ah === A.id && inA.has(e.a) ? 'a' : e.ah === B.id && inB.has(e.a) ? 'b' : null
      const pts = Math.min(DUEL_POINTS.bossMax, Math.floor((e.dmg ?? 0) / DUEL_BOSS_DMG_PER_POINT))
      if (side && pts > 0) give(e.a, side, pts)
      continue
    }
    // Angriff Herde gegen Herde
    const fromA = e.ah === A.id && inA.has(e.a) && !!e.d && inB.has(e.d)
    const fromB = e.ah === B.id && inB.has(e.a) && !!e.d && inA.has(e.d)
    if (!fromA && !fromB) continue
    const key = `${e.a}>${e.d}`
    const n = pair.get(key) ?? 0
    if (n >= DUEL_PAIR_CAP) continue
    pair.set(key, n + 1)
    if (e.won) give(e.a, fromA ? 'a' : 'b', DUEL_POINTS.win)
    else give(e.d!, fromA ? 'b' : 'a', DUEL_POINTS.repel)
  }
  return res
}

/** Sieger nach Punkten: zu wenig Betrieb = ohne Ergebnis, knapper Abstand = Unentschieden. */
export function duelWinner(a: number, b: number): DuelResult['winner'] {
  if (a + b < DUEL_MIN_TOTAL) return 'void'
  if (Math.abs(a - b) < DUEL_MIN_LEAD) return 'draw'
  return a > b ? 'a' : 'b'
}
/** Chronit für ein Mitglied: nur wer mindestens einen Punkt beigetragen hat. Sieger 10, sonst 5, ohne Ergebnis 0. */
export function duelChronit(winner: DuelResult['winner'], side: 'a' | 'b', pts: number): number {
  if (winner === 'void' || pts < 1) return 0
  return winner === side ? DUEL_CHRONIT.win : DUEL_CHRONIT.other
}

// ───────── Ehrentitel ─────────
export const DUEL_TITLES: { wins: number; key: string; name: string }[] = [
  { wins: 1, key: 'duell-1', name: 'Herausforderer' },
  { wins: 3, key: 'duell-3', name: 'Wettstreiter' },
  { wins: 10, key: 'duell-10', name: 'Duellmeister' },
]
/** Höchster Ehrentitel für die Zahl gewonnener Duelle (null = noch keiner). */
export function duelTitle(wins: number): { key: string; name: string } | null {
  let best: { key: string; name: string } | null = null
  for (const t of DUEL_TITLES) if (wins >= t.wins) best = { key: t.key, name: t.name }
  return best
}
