import { t, lang, intlLocale } from './i18n'
/** Rohstoffnamen in der aktuellen Sprache (Getter, damit ein Sprachwechsel sofort greift). */
export const RES_LABEL: Record<string, string> = {
  get erz() { return t('Erz') }, get kristall() { return t('Kristall') }, get plasma() { return t('Plasma') },
}
export const fmt = (n: number) => Math.floor(n).toLocaleString(intlLocale())
export function fmtDur(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  // Ab zwei Tagen in Tagen und Stunden (z. B. „6 T 23 h“)
  if (h >= 48) return `${Math.floor(h / 24)} ${({ en: 'd', fr: 'j', es: 'd', pl: 'd', it: 'g' } as Record<string, string>)[lang.value] ?? 'T'} ${h % 24} h`
  return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`
}
export const fmtClock = (ts: number) =>
  new Date(ts).toLocaleString(intlLocale(), { weekday: 'short', hour: '2-digit', minute: '2-digit' })
/** Sternzeit für Logbuch-Einträge (eigene Zählung ab Serverstart 2026). */
export function stardate(ts: number): string {
  const d = (ts - Date.UTC(2026, 0, 1)) / 86_400_000
  const v = (47000 + d * 2.74).toFixed(1)
  return lang.value === 'en' ? v : v.replace('.', ',')
}
/** „Es fehlen: 1.200 Erz · 300 Plasma“ – leer, wenn alles da ist. */
export function lackOf(have: Record<'erz' | 'kristall' | 'plasma', number>, need: Partial<Record<'erz' | 'kristall' | 'plasma', number>>): string {
  return (['erz', 'kristall', 'plasma'] as const).filter((k) => (need[k] ?? 0) > have[k]).map((k) => `${fmt(Math.ceil((need[k] ?? 0) - have[k]))} ${RES_LABEL[k]}`).join(' · ')
}
