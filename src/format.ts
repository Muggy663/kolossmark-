export const RES_LABEL: Record<string, string> = { erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma' }

export const fmt = (n: number) => Math.floor(n).toLocaleString('de-DE')

export function fmtDur(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  // Ab zwei Tagen in Tagen und Stunden (z. B. „6 T 23 h“)
  if (h >= 48) return `${Math.floor(h / 24)} T ${h % 24} h`
  return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`
}

export const fmtClock = (t: number) =>
  new Date(t).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })
/** Sternzeit für Logbuch-Einträge (eigene Zählung ab Serverstart 2026). */
export function stardate(t: number): string {
  const d = (t - Date.UTC(2026, 0, 1)) / 86_400_000
  return (47000 + d * 2.74).toFixed(1).replace('.', ',')
}

/** „Es fehlen: 1.200 Erz · 300 Plasma“ – leer, wenn alles da ist. */
export function lackOf(have: Record<'erz' | 'kristall' | 'plasma', number>, need: Partial<Record<'erz' | 'kristall' | 'plasma', number>>): string {
  return (['erz', 'kristall', 'plasma'] as const).filter((k) => (need[k] ?? 0) > have[k]).map((k) => `${fmt(Math.ceil((need[k] ?? 0) - have[k]))} ${RES_LABEL[k]}`).join(' · ')
}
