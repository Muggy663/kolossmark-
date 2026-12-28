// p11: Kostenbericht und Missbrauchsmeldungen für den Admin-Bereich. Nur auf Knopfdruck, nur Admin (über adminCall).
import { logger } from 'firebase-functions/v2'
import { db, usageDay, usageRef } from './common'
import { sumWeek, weekOf, estimateEur, topN, shortHash, giftFlags, tradeFlags, brakeFlags, minigameFlags, type UsageDay, type Flag } from '../../src/shared/p11ops'
import { MINIGAME_BOARD_MAX } from '../../src/shared/minigame'

const dayList = (n: number) => Array.from({ length: n }, (_, i) => usageDay(Date.now() - i * 86_400_000))

/** Wochenbericht aus den vorhandenen Tageszählern (14 Lesezugriffe, kein zusätzlicher Dauer-Schreibzugriff). */
export async function costReportImpl() {
  const ids = dayList(14)
  const snaps = (await db.getAll(...ids.map((d) => usageRef(d)))).filter((d) => d.exists)
  const days: UsageDay[] = snaps.map((d) => { const x = d.data() as { total?: number; calls?: Record<string, number>; users?: Record<string, boolean> }; return { day: d.id, total: x.total ?? 0, users: Object.keys(x.users ?? {}).length, calls: x.calls ?? {} } })
  const thisWeek = weekOf(usageDay())
  const lastWeek = weekOf(usageDay(Date.now() - 7 * 86_400_000))
  const pack = (w: string) => {
    const s = sumWeek(w, days)
    return { week: w, days: s.days, total: s.total, maxUsers: s.maxUsers, reads: s.reads, writes: s.writes, eur: estimateEur(s), rows: s.rows.slice(0, 40), top: topN(s.rows, 10) }
  }
  return { now: pack(thisWeek), prev: pack(lastWeek), note: 'Schätzung: Lese-/Schreibzugriffe je Aufruf sind Richtwerte (src/shared/p11ops.ts), Rechenzeit der Funktionen fehlt.' }
}

/** Verdächtige Muster aus vorhandenen Daten. Liest begrenzt: Freundesdokumente, Handelsberichte, Bestenlisten, Tageszähler. */
export async function abuseReportImpl() {
  const today = usageDay()
  const flags: Flag[] = []
  // Geschenke (p7friends): heute empfangene Geschenke mit Absendern
  const fr = await db.collection('p7friends').where('recv.day', '==', today).limit(1000).get().catch(() => null)
  if (fr) {
    flags.push(...giftFlags(fr.docs.map((d) => { const r = (d.data() as { recv?: { day: string; n: number; from?: string[] } }).recv!; return { uid: d.id, day: r.day, n: r.n, from: r.from ?? [] } }), today))
  }
  // Handel: Berichte der letzten 7 Tage, Zeitfilter im Speicher (kein neuer Index nötig; Käufer = attackerName, Verkäufer = defenderName)
  const since = Date.now() - 7 * 86_400_000
  const rep = await db.collection('reports').where('kind', '==', 'market').limit(1500).get().catch(() => null)
  if (rep) flags.push(...tradeFlags(rep.docs.filter((d) => ((d.data() as { createdAt?: number }).createdAt ?? 0) >= since).map((d) => { const x = d.data() as { attackerName?: string; defenderName?: string }; return { a: x.attackerName ?? '', b: x.defenderName ?? '' } })))
  // Bremse-Treffer der letzten 7 Tage und Minispiel-Bestenlisten der letzten 3 Tage
  const usageSnaps = (await db.getAll(...dayList(7).map((d) => usageRef(d)))).filter((d) => d.exists)
  flags.push(...brakeFlags(usageSnaps.map((d) => { const x = d.data() as { hits?: Record<string, number>; hitUsers?: Record<string, number> }; return { day: d.id, hits: x.hits, hitUsers: x.hitUsers } })))
  const mg = (await db.getAll(...dayList(3).map((d) => db.doc(`minigameTop/${d}`)))).filter((d) => d.exists)
  flags.push(...minigameFlags(mg.map((d) => ({ day: d.id, list: ((d.data() as { list?: { uid: string; name: string; score: number }[] }).list ?? []) })), MINIGAME_BOARD_MAX))
  // Logs nur mit Kurz-Hash, keine Namen oder UIDs
  logger.info('Missbrauchsbericht', { flags: flags.length, hashes: flags.slice(0, 30).map((f) => `${f.kind}:${f.hash}`), run: shortHash(String(Date.now())) })
  return { at: Date.now(), flags: flags.sort((a, b) => b.level - a.level) }
}
