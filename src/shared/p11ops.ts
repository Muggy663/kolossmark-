// p11: reine Logik für Kostenbericht, Missbrauchsmeldungen und Admin-Dispatcher (Server und Tests).

/** Kurz-Hash (FNV-1a, 6 Hex-Zeichen) für Logs: erlaubt Wiedererkennen, nennt aber keine Namen oder UIDs. */
export function shortHash(s: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16).padStart(8, '0').slice(0, 6)
}

// ───────── Kosten ─────────
/**
 * Firestore-Preise je 100.000 Vorgänge, Region europe-west3 (Frankfurt), USD.
 * Quelle: https://firebase.google.com/pricing (Cloud Firestore, Stand 2025): Lesen 0,038 $, Schreiben 0,115 $, Löschen 0,013 $
 * je 100.000 Dokumente. Frei pro Tag: 50.000 Lesezugriffe, 20.000 Schreibzugriffe, 20.000 Löschungen (Spark-/Blaze-Freikontingent).
 * Cloud Functions (2. Gen.): 2 Mio. Aufrufe/Monat frei, danach 0,40 $ je Mio.; Rechenzeit ist hier nicht enthalten.
 * Alle Werte sind Schätzungen und gehören bei Preisänderung angepasst.
 */
export const PRICE = {
  readPer100k: 0.038, writePer100k: 0.115, freeReadsPerDay: 50_000, freeWritesPerDay: 20_000,
  callPerMillion: 0.40, freeCallsPerMonth: 2_000_000, usdToEur: 0.92,
}
/** Grobe Zugriffe je Aufruf (Lesen, Schreiben) nach Namensmuster. Nur eine Schätzung ohne echte Messung. */
export const OPS_PER_CALL: { re: RegExp; r: number; w: number }[] = [
  { re: /^(sync|getprofile|p7friendsget|p7friendsget)$/i, r: 4, w: 1 },
  { re: /^admin|ranking|funnel|export/i, r: 20, w: 2 },
  { re: /tick|schedule|settle|cron/i, r: 30, w: 5 },
  { re: /^(buy|build|upgrade|launch|research|train|trade|create|accept|bid|claim|sing|dive|tame|equip|enhance|forge|salvage|recruit|choose|pay|speed|recall|release|respec|rebirth|donate)/i, r: 5, w: 3 },
]
export const DEFAULT_OPS = { r: 3, w: 1 }
export function opsOf(fn: string): { r: number; w: number } {
  const m = OPS_PER_CALL.find((x) => x.re.test(fn))
  return m ?? DEFAULT_OPS
}
export interface UsageDay { day: string; total: number; users: number; calls: Record<string, number> }
export interface FnRow { fn: string; calls: number; reads: number; writes: number }
export interface WeekSum { week: string; days: number; total: number; maxUsers: number; rows: FnRow[]; reads: number; writes: number }

/** ISO-Woche „2026-W05“ zu einem Tag „2026-01-27“. */
export function weekOf(day: string): string {
  const d = new Date(day + 'T00:00:00Z')
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7))
  const y = t.getUTCFullYear()
  const w = Math.ceil(((t.getTime() - Date.UTC(y, 0, 1)) / 86_400_000 + 1) / 7)
  return `${y}-W${String(w).padStart(2, '0')}`
}
export function sumWeek(week: string, days: UsageDay[]): WeekSum {
  const by = new Map<string, number>()
  let total = 0, maxUsers = 0, n = 0
  for (const d of days) {
    if (weekOf(d.day) !== week) continue
    n++; total += d.total; maxUsers = Math.max(maxUsers, d.users)
    for (const [k, c] of Object.entries(d.calls ?? {})) by.set(k, (by.get(k) ?? 0) + (Number.isFinite(c) ? c : 0))
  }
  const rows: FnRow[] = [...by].map(([fn, calls]) => { const o = opsOf(fn); return { fn, calls, reads: calls * o.r, writes: calls * o.w } }).sort((a, b) => b.calls - a.calls)
  return { week, days: n, total, maxUsers, rows, reads: rows.reduce((a, r) => a + r.reads, 0), writes: rows.reduce((a, r) => a + r.writes, 0) }
}
/** Schätzung in Euro für die Woche (Freikontingente je Tag abgezogen, soweit Tage vorhanden). */
export function estimateEur(s: Pick<WeekSum, 'days' | 'reads' | 'writes' | 'total'>): { firestore: number; functions: number; total: number } {
  const r = Math.max(0, s.reads - s.days * PRICE.freeReadsPerDay)
  const w = Math.max(0, s.writes - s.days * PRICE.freeWritesPerDay)
  const fs = (r / 100_000 * PRICE.readPer100k + w / 100_000 * PRICE.writePer100k) * PRICE.usdToEur
  const freeCalls = PRICE.freeCallsPerMonth * (s.days / 30)
  const fn = (Math.max(0, s.total - freeCalls) / 1_000_000 * PRICE.callPerMillion) * PRICE.usdToEur
  const rd = (x: number) => Math.round(x * 100) / 100
  return { firestore: rd(fs), functions: rd(fn), total: rd(fs + fn) }
}
export const topN = (rows: FnRow[], n = 10) => rows.slice(0, n)

// ───────── Missbrauch ─────────
export interface Flag { kind: 'geschenke' | 'handel' | 'bremse' | 'minispiel'; who: string; hash: string; detail: string; level: 1 | 2 }
const flag = (kind: Flag['kind'], who: string, detail: string, level: 1 | 2 = 1): Flag => ({ kind, who, hash: shortHash(who), detail, level })

/** Geschenke: Absender, der heute bei vielen verschiedenen Empfängern auftaucht, und Empfänger am Tageslimit mit nur 1–2 Absendern. */
export function giftFlags(recvDocs: { uid: string; name?: string; day: string; n: number; from: string[] }[], today: string, cap = 5, senderMin = 4): Flag[] {
  const out: Flag[] = []
  const bySender = new Map<string, number>()
  for (const d of recvDocs) {
    if (d.day !== today) continue
    for (const f of new Set(d.from)) bySender.set(f, (bySender.get(f) ?? 0) + 1)
    if (d.n >= cap && new Set(d.from).size <= 2) out.push(flag('geschenke', d.name ?? d.uid, `Tageslimit erreicht, aber nur ${new Set(d.from).size} verschiedene Absender`))
  }
  for (const [s, c] of bySender) if (c >= senderMin) out.push(flag('geschenke', s, `Heute Geschenke an ${c} verschiedene Konten`, c >= senderMin * 2 ? 2 : 1))
  return out
}
/** Handel: dasselbe Paar (Käufer → Verkäufer) tauscht oft; Gegenseitigkeit zählt stärker. */
export function tradeFlags(pairs: { a: string; b: string }[], min = 5): Flag[] {
  const c = new Map<string, number>()
  for (const p of pairs) { if (!p.a || !p.b || p.a === p.b) continue; const k = [p.a, p.b].sort().join('\u0000'); c.set(k, (c.get(k) ?? 0) + 1) }
  const out: Flag[] = []
  for (const [k, n] of c) if (n >= min) { const [a, b] = k.split('\u0000'); out.push(flag('handel', `${a} ↔ ${b}`, `${n} Geschäfte zwischen denselben zwei Konten`, n >= min * 2 ? 2 : 1)) }
  return out
}
/** Bremse-Treffer (Aufruf-Begrenzung) aus den Tageszählern: Funktionen mit auffällig vielen Treffern. */
export function brakeFlags(days: { day: string; hits?: Record<string, number>; hitUsers?: Record<string, number> }[], min = 20): Flag[] {
  const out: Flag[] = []
  const fn = new Map<string, number>(), usr = new Map<string, number>()
  for (const d of days) {
    for (const [k, n] of Object.entries(d.hits ?? {})) fn.set(k, (fn.get(k) ?? 0) + n)
    for (const [k, n] of Object.entries(d.hitUsers ?? {})) usr.set(k, (usr.get(k) ?? 0) + n)
  }
  for (const [k, n] of fn) if (n >= min) out.push(flag('bremse', k, `${n} abgewiesene Aufrufe (Funktion)`))
  for (const [k, n] of usr) if (n >= min) out.push({ kind: 'bremse', who: `Konto #${k}`, hash: k, detail: `${n} abgewiesene Aufrufe (Kurz-Hash)`, level: n >= min * 5 ? 2 : 1 })
  return out
}
/** Minispiel: Tagesbestenliste mit Ergebnissen an der oder über der Obergrenze. */
export function minigameFlags(lists: { day: string; list: { uid: string; name: string; score: number }[] }[], boardMax: number): Flag[] {
  const out: Flag[] = []
  for (const l of lists) for (const e of l.list) if (e.score >= boardMax) out.push(flag('minispiel', e.name || e.uid, `${e.score} Punkte am ${l.day} (Obergrenze ${boardMax})`, e.score > boardMax ? 2 : 1))
  return out
}

// ───────── Dispatcher ─────────
/** Aktionen des gebündelten Admin-Aufrufs `adminCall`. */
export const ADMIN_ACTIONS = ['usage', 'config', 'grant', 'ticker', 'setFeedback', 'deleteFeedback', 'listChats', 'deleteMessage', 'funnel', 'spawnPirates', 'refreshRankings', 'wipePreview', 'wipeConfig', 'costReport', 'abuseReport'] as const
export type AdminAction = typeof ADMIN_ACTIONS[number]
export const isAdminAction = (v: unknown): v is AdminAction => typeof v === 'string' && (ADMIN_ACTIONS as readonly string[]).includes(v)
