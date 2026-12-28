// Paket p4: reine Logik der Sprachausgabe (ohne Browser-APIs, daher testbar).
// Stimmprofile je Figur, Auswahl der Gerätestimme, Satz-Zerlegung und eine kleine Warteschlange.

export type Gender = 'f' | 'm' | 'n'
export interface VoiceProfile {
  /** bevorzugtes Stimm-Geschlecht ('n' = egal, dann tiefere Stimme bevorzugt) */
  gender: Gender
  /** Tonhöhe 0 … 2 (1 = normal) */
  pitch: number
  /** Tempo-Faktor, wird mit dem Reglerwert multipliziert */
  rate: number
}

export const NARRATOR_ID = 'erzaehler'

/** Stimmprofile; Schlüssel = CAST-Id aus src/shared/storyCast.ts, dazu der Erzähler. */
export const PROFILES: Record<string, VoiceProfile> = {
  [NARRATOR_ID]: { gender: 'n', pitch: 0.95, rate: 0.92 },
  iria: { gender: 'f', pitch: 1.0, rate: 0.95 },
  kira: { gender: 'f', pitch: 1.22, rate: 1.1 },
  orlo: { gender: 'm', pitch: 1.05, rate: 1.0 },
  saia: { gender: 'f', pitch: 0.92, rate: 1.0 },
  maren: { gender: 'f', pitch: 0.82, rate: 0.9 },
  zahn: { gender: 'f', pitch: 1.12, rate: 1.08 },
  brak: { gender: 'm', pitch: 0.7, rate: 1.0 },
  tamsin: { gender: 'f', pitch: 1.08, rate: 1.0 },
  verran: { gender: 'm', pitch: 0.8, rate: 0.88 },
  karn: { gender: 'm', pitch: 0.9, rate: 0.98 },
  // Uralte: tief und langsam
  vhaal: { gender: 'm', pitch: 0.3, rate: 0.62 },
  ysra: { gender: 'f', pitch: 0.55, rate: 0.75 },
  korthal: { gender: 'm', pitch: 0.2, rate: 0.66 },
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))

export function profileFor(castId: string): VoiceProfile {
  return PROFILES[castId] ?? PROFILES[NARRATOR_ID]
}

export interface CastLite { id: string; name: string }

/** Sprecher-Name → Figuren-Id. Unbekannte Namen und „Erzähler“ führen zum Erzähler. */
export function castIdFor(who: string, cast: CastLite[]): string {
  const w = (who ?? '').toLowerCase().replace(/[’']/g, '').trim()
  if (!w || /^(erz[aä]hler|narrator|narrateur|logbuch$)/.test(w)) return NARRATOR_ID
  for (const c of cast) if (c.name.toLowerCase().replace(/[’']/g, '') === w) return c.id
  for (const c of cast) {
    const n = c.name.toLowerCase().replace(/[’']/g, '')
    if (n.includes(w) || w.includes(n)) return c.id
  }
  for (const c of cast) {
    const toks = c.name.toLowerCase().replace(/[’']/g, '').split(/\s+/).filter((x) => x.length >= 4)
    if (toks.some((x) => w.split(/\s+/).includes(x))) return c.id
  }
  return NARRATOR_ID
}

// ───── Auswahl der Gerätestimme ─────
export interface DevVoice { name: string; lang: string; localService?: boolean; default?: boolean; voiceURI?: string }

const FEMALE = /(female|weiblich|femme|katja|hedda|marlene|vicki|anna|petra|marie|amelie|am[eé]lie|hortense|julie|denise|eloise|brigitte|virginie|zira|hazel|susan|samantha|victoria|karen|moira|tessa|fiona|serena|sonia|libby|maisie|ava|allison|joana|paulina|elsa|isabella|sara|helena|laura|google (deutsch|fran[cç]ais|uk english female))/i
const MALE = /(\bmale\b|m[aä]nnlich|homme|stefan|conrad|hans|markus|florian|claude|paul|henri|david|mark|daniel|alex\b|thomas|fred|george|ryan|guy|antoine|killian|maxime|jacques|oliver|arthur|google uk english male)/i

export const normLang = (l: string) => (l || '').toLowerCase().replace('_', '-')
export const langMatches = (voiceLang: string, lang: string) => { const v = normLang(voiceLang), l = normLang(lang); return v === l || v.startsWith(l + '-') || v.split('-')[0] === l.split('-')[0] }

function hash(s: string): number { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h }

export function voiceGender(name: string): Gender {
  if (/\bfemale\b|weiblich|femme/i.test(name)) return 'f'
  if (/\bmale\b|m[aä]nnlich|homme/i.test(name)) return 'm'
  if (FEMALE.test(name)) return 'f'
  if (MALE.test(name)) return 'm'
  return 'n'
}

export function voiceScore(v: DevVoice, profile: VoiceProfile): number {
  let s = 0
  if (v.localService) s += 2
  if (/natural|neural|online|enhanced|premium/i.test(v.name)) s += 3
  if (/compact/i.test(v.name)) s -= 1
  if (/espeak/i.test(v.name)) s -= 3
  const g = voiceGender(v.name)
  if (profile.gender === 'n') { if (g === 'm') s += 1 }
  else if (g === profile.gender) s += 4
  else if (g !== 'n') s -= 2
  return s
}

/**
 * Wählt aus den Gerätestimmen eine passende zur Sprache und zum Profil.
 * Bei gleich guten Stimmen entscheidet die Figuren-Id (stabil, damit verschiedene Figuren verschieden klingen).
 * Gibt null zurück, wenn keine Stimme der Sprache existiert (dann bleibt die Ausgabe still).
 */
export function pickVoice<T extends DevVoice>(voices: T[], lang: string, profile: VoiceProfile, castId = ''): T | null {
  const pool = voices.filter((v) => langMatches(v.lang, lang))
  if (!pool.length) return null
  // exakte Region vor anderer Region (z. B. de-DE vor de-AT) nur als Nebenkriterium
  const scored = pool.map((v) => ({ v, s: voiceScore(v, profile) })).sort((a, b) => b.s - a.s || a.v.name.localeCompare(b.v.name))
  const top = scored.filter((x) => x.s === scored[0].s)
  return top[hash(castId) % top.length].v
}

/** Tonhöhe und Tempo einer Figur, gedeckelt auf die Grenzen der Web Speech API. */
export function utteranceParams(profile: VoiceProfile, userRate: number, userVolume: number) {
  return { pitch: clamp(profile.pitch, 0.1, 2), rate: clamp(profile.rate * clamp(userRate, 0.5, 1.6), 0.1, 3), volume: clamp(userVolume, 0, 1) }
}

// ───── Text ─────
/** Entfernt Markup und Zierzeichen, die nicht gesprochen werden sollen. */
export function cleanForSpeech(s: string): string {
  return (s ?? '').replace(/<[^>]*>/g, ' ').replace(/[▶►★☆✦✧•·→←↑↓]/g, ' ').replace(/\*\*?|__|`/g, '').replace(/\s+/g, ' ').trim()
}

/** Teilt in Sätze und danach in Stücke bis maxLen Zeichen (Chrome bricht sehr lange Äußerungen ab). */
export function splitSentences(text: string, maxLen = 180): string[] {
  const clean = cleanForSpeech(text)
  if (!clean) return []
  const sentences = clean.match(/[^.!?…]+[.!?…]*["“”„»«]?\s*/g) ?? [clean]
  const out: string[] = []
  let cur = ''
  for (let s of sentences) {
    s = s.trim()
    if (!s) continue
    while (s.length > maxLen) {
      let cut = s.lastIndexOf(',', maxLen)
      if (cut < maxLen * 0.4) cut = s.lastIndexOf(' ', maxLen)
      if (cut < 1) cut = maxLen
      const head = s.slice(0, cut + 1).trim()
      if (cur) { out.push(cur); cur = '' }
      out.push(head)
      s = s.slice(cut + 1).trim()
    }
    if (!s) continue
    if (cur && (cur + ' ' + s).length > maxLen) { out.push(cur); cur = s } else cur = cur ? cur + ' ' + s : s
  }
  if (cur) out.push(cur)
  return out
}

/** Geschätzte Sprechdauer in ms (für die Einblendung, wenn keine Stimme verfügbar ist). */
export function estimateMs(text: string, rate = 1): number {
  const words = cleanForSpeech(text).split(' ').filter(Boolean).length
  return clamp(Math.round((words * 380) / Math.max(0.4, rate)) + 900, 2200, 30000)
}

// ───── Warteschlange ─────
export class SpeechQueue<T> {
  private items: T[] = []
  private cur: T | null = null
  get current(): T | null { return this.cur }
  get size(): number { return this.items.length }
  /** interrupt = laufende Zeile und Wartende verwerfen (neue Szene). */
  push(item: T, interrupt = false): void {
    if (interrupt) { this.items = []; this.cur = null }
    this.items.push(item)
  }
  /** Nächstes Element starten, falls gerade keines läuft. */
  start(): T | null {
    if (this.cur) return null
    this.cur = this.items.shift() ?? null
    return this.cur
  }
  /** Aktuelles Element ist fertig. */
  finish(): void { this.cur = null }
  clear(): void { this.items = []; this.cur = null }
}
