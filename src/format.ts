export const RES_LABEL: Record<string, string> = { erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma' }

export const fmt = (n: number) => Math.floor(n).toLocaleString('de-DE')

export function fmtDur(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60
  return h ? `${h}h ${m}m` : m ? `${m}m ${sec}s` : `${sec}s`
}

export const fmtClock = (t: number) =>
  new Date(t).toLocaleString('de-DE', { weekday: 'short', hour: '2-digit', minute: '2-digit' })
