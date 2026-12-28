// Einladungen und Herkunft: Beim ersten Öffnen werden ?mentor=Name und ?von=Quelle gemerkt,
// damit sie Registrierung und Google-Anmeldung überstehen. Beim Beitritt gehen sie an den Server.
const MENTOR_KEY = 'km-mentor'
const SOURCE_KEY = 'km-von'
const clean = (v: string | null, re: RegExp, max: number) => (v ?? '').trim().slice(0, max).match(re)?.[0] ?? ''

/** Einmal beim Start aufrufen. */
export function captureInvite() {
  try {
    const q = new URLSearchParams(location.search)
    const mentor = clean(q.get('mentor'), /^[\p{L}\p{N} _-]{3,20}$/u, 20)
    if (mentor) localStorage.setItem(MENTOR_KEY, mentor)
    // Herkunft nur beim allerersten Besuch merken (zählt der erste Kontakt)
    const von = clean(q.get('von'), /^[a-z0-9-]{1,20}$/, 20) || (mentor ? 'einladung' : '')
    if (von && !localStorage.getItem(SOURCE_KEY)) localStorage.setItem(SOURCE_KEY, von)
  } catch { /* privates Fenster ohne Speicher */ }
}
export const invitedBy = () => { try { return localStorage.getItem(MENTOR_KEY) ?? '' } catch { return '' } }
export const inviteSource = () => { try { return localStorage.getItem(SOURCE_KEY) ?? '' } catch { return '' } }
/** Nach dem Beitritt: Einladung ist verbraucht. */
export const clearInvite = () => { try { localStorage.removeItem(MENTOR_KEY) } catch { /* egal */ } }
/** Teilen über das Teilen-Menü des Geräts, sonst in die Zwischenablage kopieren. */
export async function shareOrCopy(title: string, text: string, url = ''): Promise<'shared' | 'copied' | 'failed'> {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      await navigator.share({ title, text, ...(url ? { url } : {}) })
      return 'shared'
    }
  } catch (e) {
    // Abbruch durch den Nutzer ist kein Fehler, dann nicht zusätzlich kopieren
    if ((e as { name?: string })?.name === 'AbortError') return 'shared'
  }
  return (await copyText(url ? `${text} ${url}` : text)) ? 'copied' : 'failed'
}
/** In die Zwischenablage kopieren. Fällt auf ein verstecktes Textfeld zurück (ältere iOS-Versionen, Seiten ohne HTTPS). */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true }
  } catch { /* weiter mit dem Rückfall */ }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
    document.body.appendChild(ta)
    ta.select(); ta.setSelectionRange(0, text.length)
    const ok = document.execCommand('copy')
    document.body.removeChild(ta)
    return ok
  } catch { return false }
}
/** Einladungslink eines Spielers. */
export const inviteLink = (name: string) => `https://kolossmark.de/?mentor=${encodeURIComponent(name)}`
