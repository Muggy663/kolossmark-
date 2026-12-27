// Kolossgesang: Ab Kolossherz 5 singt der Koloss einmal am Tag ein Lied, das er kennt.
// Der Gesang steht am öffentlichen Koloss (alle sehen ihn auf der Karte) und wirkt nur für eine Weile.
//  - Ruf:        eigene Flotten starten 20 % schneller, Verstärkung der Herde fliegt 50 % schneller zu dir
//  - Verwirrung: Angreifer, die bei dir einschlagen, kämpfen mit 15 % weniger Angriffskraft
//  - Lockung:    Siege über wilde Kolosse bringen 25 % mehr Beute
//  - Herdenchor: deine Verteidiger (auch stationierte Verstärkung der Herde) kämpfen mit 10 % mehr Angriffskraft
// Lieder lernt man durch das Spiel (Raubzüge, Uralte, Leerenturm, Tauchgänge, Relikt „Gesang der Ahnen“, Verstärkung).
// Jedes Lied wächst durch Singen: Meisterschaft Stufe 2 und 3 verstärken die Wirkung, Stufe 3 verlängert sie um 1 Stunde.
// Kostet nur Plasma, kein Chronit (kein Vorteil fürs Geld).
import { HOUR } from './world'
export type SongKey = 'ruf' | 'wirr' | 'lock' | 'herd'
export const SONG_KEYS: SongKey[] = ['ruf', 'wirr', 'lock', 'herd']
export const SONG_MIN_HERZ = 5
/** Nach dem Beginn eines Liedes dauert es so lange bis zum nächsten. */
export const SONG_COOLDOWN = 20 * HOUR
export interface SongDef {
  key: SongKey; name: string; icon: string; color: string; hours: number; desc: string
  /** Wer das Lied als Erste/r sang. */
  singer: string
  /** Die Geschichte des Liedes (erst im Liederbuch zu lesen, wenn man es kennt). */
  story: string
  /** Zeilen des Liedes selbst. */
  verse: string[]
  /** Zweite Strophe, im Liederbuch ab Meisterschaft „Geübt“ zu lesen. */
  verse2: string[]
  /** Wer das Lied zuletzt sang, je nach Stand der Geschichte (der letzte Eintrag, dessen Kapitel erreicht ist, gilt). */
  lastSung: { from: number; text: string }[]
  /** Kurzer Hinweis, wie man das Lied lernt. */
  learn: string
  /** Geheimnisvolle Andeutung, solange das Lied unbekannt ist. */
  teaser: string
}
export const SONGS: Record<SongKey, SongDef> = {
  ruf: { key: 'ruf', name: 'Lied des Rufes', icon: '📯', color: '#7fe3ff', hours: 3,
    desc: 'Deine Flotten starten 20 % schneller. Verstärkung deiner Herde fliegt 50 % schneller zu dir.',
    singer: 'Älteste Maren Tauk',
    story: 'In der Nacht nach dem Riss waren die Herden verstreut und jeder Koloss allein. Älteste Maren Tauk stimmte ein einziges Lied an, tief genug, dass es durch den Nebel getragen wurde. Am Morgen standen vierzig Kolosse um sie herum. Seitdem lernt jeder Koloss dieses Lied als erstes.',
    verse: ['Wer allein fliegt, fliegt nur halb.', 'Ruf mich, und ich bin schon da.'],
    verse2: ['Der Nebel trägt, was die Stimme gibt.', 'Hör mich, und ich höre dich.'],
    lastSung: [
      { from: 1, text: 'Zuletzt gesungen von Maren Tauk, in der Nacht nach dem Riss, vor vierzig Kolossen.' },
      { from: 8, text: 'Zuletzt gesungen im Kreis der Herden, als Maren Tauk dich zum ersten Mal in den Rat rief.' },
      { from: 16, text: 'Zuletzt gesungen am Eisrand von Ysmere. Das Eis hat die Strophe aufbewahrt.' },
      { from: 23, text: 'Zuletzt gesungen vor Nachtsaum, von allen Herden gleichzeitig. Karns Funker zählten die Stimmen und verloren die Übersicht.' },
      { from: 30, text: 'Zuletzt gesungen von dir, im Ton eines Uralten. Er trägt bis über den Rand des Systems.' },
    ],
    learn: 'Das kennt jeder Koloss ab Kolossherz 5.', teaser: 'Das erste Lied, das Maren Tauk lehrt.' },
  wirr: { key: 'wirr', name: 'Lied der Verwirrung', icon: '🌀', color: '#a99bff', hours: 6,
    desc: 'Angreifer, die in dieser Zeit bei deinem Koloss einschlagen, kämpfen mit 15 % weniger Angriffskraft.',
    singer: 'Hael Verran',
    story: 'Als Hael Verran gemeinsam mit Kor’thal den Riss verschloss, sang er dieses Lied, damit der Sternfresser den Weg zurück vergaß. Die Verwirrung wirkt bis heute: Wer dem Sänger nahe kommt, verliert für einen Augenblick die Richtung. Im Leerenturm hallt es als Echo in den Nebeln des Chors.',
    verse: ['Wo der Weg war, ist nun Nebel.', 'Wer mich sucht, hat sich vergessen.'],
    verse2: ['Ich war hier. Ich bin hier nicht mehr.', 'Wer mir folgt, folgt seinem eigenen Atem.'],
    lastSung: [
      { from: 1, text: 'Zuletzt gesungen von Hael Verran, am Riss, bevor er für lange Zeit schwieg.' },
      { from: 13, text: 'Zuletzt gesungen in einer Nacht, in der die Herden angegriffen wurden. Niemand weiß, wer es anstimmte.' },
      { from: 19, text: 'Zuletzt gesungen von Hael Verran, leise, in den Frachtbuchten. Niemand hat ihn dabei gestört.' },
      { from: 20, text: 'Zuletzt gesungen vor dem Gericht der Herden, von einem einzigen Mund, mit gesenktem Kopf.' },
      { from: 27, text: 'Zuletzt gesungen in der Wiege. Kor’thal hat zugehört und den Takt gehalten.' },
      { from: 30, text: 'Zuletzt gesungen im letzten Chor, von allen, die den Riss je gesehen haben.' },
    ],
    learn: 'Greife die Uralten 10-mal an, steige im Leerenturm bis Etage 20 oder gewinne 3 Tauchgänge.', teaser: 'Ein Lied von Hael Verran, gesungen am Riss.' },
  lock: { key: 'lock', name: 'Lied der Lockung', icon: '🎶', color: '#ffd76a', hours: 3,
    desc: 'Siege über wilde Kolosse bringen 25 % mehr Beute.',
    singer: 'Kapitänin Rhosa Zahn',
    story: 'Die Piraten von Rhosa Zahn fanden heraus, dass wilde Kolosse dieser Melodie folgen wie Fische dem Licht. Zahn nannte es ihren besten Trick und Maren Tauk ihren schlimmsten. Seit dem Handel mit Zahn singen auch die Herden das Lied, aber nur, um die Beute zu holen, die ohnehin in den Wilden schlummert.',
    verse: ['Komm näher, großer Schläfer,', 'dein Hunger ist mein Hunger.'],
    verse2: ['Beute fliegt nicht, Beute folgt.', 'Wer das Lied kennt, kennt den Preis.'],
    lastSung: [
      { from: 1, text: 'Zuletzt gesungen auf Zahns Mutterschiff, kurz vor dem ersten Zoll.' },
      { from: 11, text: 'Zuletzt gesungen von Rhosa Zahn selbst, laut und falsch, als du ihr Mutterschiff zum ersten Mal schlugst.' },
      { from: 17, text: 'Zuletzt gesungen in Kaldrun, über dem Hämmern der Schmiede. Die Wale in der Nähe wurden unruhig.' },
      { from: 25, text: 'Zuletzt gesungen von Rhosa Zahn und zweihundert Piraten, als Schwur. Es klang wie ein Gewitter.' },
      { from: 30, text: 'Zuletzt gesungen von Zahn allein, auf der Brücke, nachdem alle gegangen waren. Sie hat es niemandem erzählt.' },
    ],
    learn: 'Gewinne 10 Raubzüge oder stimme 5 Lieder an.', teaser: 'Ein Piratenlied von Kapitänin Zahn.' },
  herd: { key: 'herd', name: 'Lied der Herde', icon: '🐋', color: '#8affc1', hours: 4,
    desc: 'Deine Verteidiger, auch stationierte Verstärkung der Herde, kämpfen mit 10 % mehr Angriffskraft.',
    singer: 'Vhaal, Ysra und Kor’thal',
    story: 'Das Lied der Herde ist ein Splitter vom Gesang der Uralten, den die Zweite Flotte der Sternenfahrer ernten will. Es lässt sich nicht stehlen, solange viele es singen: Wer mitsingt, trägt die Strophe der anderen. Maren Tauk sagt: „Ein Lied, das viele singen, kann niemand stehlen.“ Verteidiger, die es hören, kämpfen, als stünde die ganze Herde hinter ihnen.',
    verse: ['Einer singt, und viele schweigen.', 'Viele singen, und das All hört zu.'],
    verse2: ['Der Chor ist keine Mauer, der Chor ist ein Dach.', 'Wer darunter steht, wird nicht nass.'],
    lastSung: [
      { from: 1, text: 'Zuletzt gesungen von den Uralten, vor Jahrhunderten. Seitdem nur noch als Echo.' },
      { from: 12, text: 'Zuletzt gesungen im Kreis der Herden, als der Chor zum ersten Mal wieder wuchs.' },
      { from: 15, text: 'Zuletzt gesungen von allen Herden gemeinsam, zum ersten Mal seit dem Riss.' },
      { from: 24, text: 'Zuletzt gesungen auf dem Rücken deines Kolosses in der Eisenzeit, von Maren Tauk, ohne Gesangbuch.' },
      { from: 29, text: 'Zuletzt gesungen vor der Zweiten Flotte, von jedem, der noch Stimme hatte. Auch von Vhaal.' },
      { from: 30, text: 'Zuletzt gesungen von dir, mit allen drei Uralten im Rücken.' },
    ],
    learn: 'Besitze das Relikt „Gesang der Ahnen“ oder schicke 10-mal Verstärkung zu Verbündeten.', teaser: 'Ein Splitter vom Gesang der Uralten.' },
}
/** Wer ein Lied zuletzt gesungen hat, passend zum erreichten Kapitel der Geschichte. */
export const lastSungLine = (key: SongKey, chapter: number): string => {
  const list = SONGS[key].lastSung
  let out = list[0].text
  for (const e of list) if (e.from <= chapter) out = e.text
  return out
}
export const SONG_RUF_SPEED = 1.2
export const SONG_RUF_ALLY_SPEED = 1.5
export const SONG_WIRR_ATTACK = 0.85
export const SONG_LOCK_LOOT = 1.25
export const SONG_HERD_ATTACK = 1.1
/** Plasmakosten: 400 je Kolossherz-Stufe. */
export const songCost = (herz: number) => 400 * Math.max(1, herz)

// ---- Meisterschaft ----
/** Wie oft man ein Lied gesungen haben muss: Stufe 1, 2, 3. */
export const MASTERY_AT = [0, 5, 15]
export const MASTERY_NAMES = ['Anfänger', 'Geübt', 'Meister']
/** Stufe 2 und 3 verstärken den Bonus des Liedes um 20 % bzw. 40 % (Stufe 3 zusätzlich +1 Stunde Dauer). */
export const MASTERY_BOOST = [1, 1.2, 1.4]
export const MASTERY_BONUS_HOURS = [0, 0, 1]
export function masteryLevel(count: number | undefined | null): number {
  const n = Math.max(0, Math.floor(Number(count) || 0))
  let lvl = 1
  for (let i = 1; i < MASTERY_AT.length; i++) if (n >= MASTERY_AT[i]) lvl = i + 1
  return lvl
}
/** Fortschritt zur nächsten Stufe: [bisher, nötig] oder null auf Meisterstufe. */
export function masteryNext(count: number | undefined | null): [number, number] | null {
  const lvl = masteryLevel(count)
  return lvl >= MASTERY_AT.length ? null : [Math.max(0, Math.floor(Number(count) || 0)), MASTERY_AT[lvl]]
}
const lvlOf = (s: { lvl?: number } | null | undefined) => Math.max(1, Math.min(MASTERY_AT.length, Math.floor(s?.lvl ?? 1) || 1))
const boost = (s: { lvl?: number } | null | undefined) => MASTERY_BOOST[lvlOf(s) - 1]
export const songHours = (key: SongKey, lvl: number) => SONGS[key].hours + MASTERY_BONUS_HOURS[Math.max(1, Math.min(MASTERY_AT.length, lvl)) - 1]
/** Wirkung je Meisterstufe als Faktor (Verwirrung < 1). */
export const songRufSpeed = (s?: { lvl?: number } | null) => 1 + (SONG_RUF_SPEED - 1) * boost(s)
export const songRufAllySpeed = (s?: { lvl?: number } | null) => 1 + (SONG_RUF_ALLY_SPEED - 1) * boost(s)
export const songWirrMult = (s?: { lvl?: number } | null) => 1 - (1 - SONG_WIRR_ATTACK) * boost(s)
export const songLockMult = (s?: { lvl?: number } | null) => 1 + (SONG_LOCK_LOOT - 1) * boost(s)
export const songHerdMult = (s?: { lvl?: number } | null) => 1 + (SONG_HERD_ATTACK - 1) * boost(s)
/** Kurzbeschreibung der Wirkung auf einer Meisterstufe (für die Anzeige). */
/** Wirkung eines Liedes als Muster mit Platzhaltern {0}, {1} … (übersetzbar mit tr(tpl, ...params)). */
export function songEffectParts(key: SongKey, lvl: number): { tpl: string; params: number[] } {
  const s = { lvl }
  const pct = (x: number) => Math.round(x * 100)
  const h = songHours(key, lvl)
  switch (key) {
    case 'ruf': return { tpl: 'Flotten +{0} % Tempo, Verstärkung zu dir +{1} % · {2} h', params: [pct(songRufSpeed(s) - 1), pct(songRufAllySpeed(s) - 1), h] }
    case 'wirr': return { tpl: 'Angreifer −{0} % Angriffskraft · {1} h', params: [pct(1 - songWirrMult(s)), h] }
    case 'lock': return { tpl: 'Wilde Kolosse +{0} % Beute · {1} h', params: [pct(songLockMult(s) - 1), h] }
    case 'herd': return { tpl: 'Verteidiger +{0} % Angriffskraft · {1} h', params: [pct(songHerdMult(s) - 1), h] }
  }
}
/** Deutscher Text der Wirkung (alte Schnittstelle, bleibt für bestehende Aufrufer). */
export function songEffectText(key: SongKey, lvl: number): string {
  const { tpl, params } = songEffectParts(key, lvl)
  return tpl.replace(/\{(\d+)\}/g, (_m, i: string) => String(params[Number(i)]))
}

// ---- Lernen ----
/** Was der Server über den Spieler weiß (lose Form, damit Client und Server dieselbe Funktion nutzen). */
export interface SongKnowledge {
  songs?: number; raidsWon?: number; bossHits?: number; towerFloor?: number; divesWon?: number; defends?: number
  relics?: string[]
}
/** Hat der Spieler dieses Lied gelernt? Wer schon vor der Einführung gesungen hat, kennt die drei alten Lieder weiter. */
export function songLearned(key: SongKey, k: SongKnowledge): boolean {
  const n = (x: number | undefined) => Number(x) || 0
  const legacy = n(k.songs) >= 1
  switch (key) {
    case 'ruf': return true
    case 'wirr': return legacy || n(k.bossHits) >= 10 || n(k.towerFloor) >= 20 || n(k.divesWon) >= 3
    case 'lock': return legacy || n(k.raidsWon) >= 10 || n(k.songs) >= 5
    case 'herd': return (k.relics ?? []).includes('gesang') || n(k.defends) >= 10
  }
}
export interface SongbookEntry { key: SongKey; learned: boolean; count: number; level: number }
export function songbookOf(k: SongKnowledge, counts: Record<string, number> | undefined | null): SongbookEntry[] {
  return SONG_KEYS.map((key) => { const count = Math.max(0, Math.floor(Number(counts?.[key]) || 0)); return { key, learned: songLearned(key, k), count, level: masteryLevel(count) } })
}

/** `from`: Beginn des Liedes. Kämpfe werden zum Einschlagzeitpunkt gewertet, ein später angestimmtes Lied zählt dafür nicht. `lvl`: Meisterstufe beim Anstimmen (fehlt bei alten Liedern = 1). */
export interface SongState { key: SongKey; until: number; readyAt: number; from?: number; lvl?: number }
export const isSongKey = (x: unknown): x is SongKey => x === 'ruf' || x === 'wirr' || x === 'lock' || x === 'herd'
/** Singt der Koloss zum Zeitpunkt t gerade dieses Lied (oder irgendeines, ohne key)? */
export function songActive(c: { song?: SongState | null } | null | undefined, t: number, key?: SongKey): boolean {
  const s = c?.song
  return !!s && (s.from ?? 0) <= t && s.until > t && (key == null || s.key === key)
}
export const songReady = (c: { song?: SongState | null } | null | undefined, now: number) => (c?.song?.readyAt ?? 0) <= now
/** Neuer Gesangszustand ab jetzt. */
export const startSong = (key: SongKey, now: number, lvl = 1): SongState => {
  const l = Math.max(1, Math.min(MASTERY_AT.length, Math.floor(lvl) || 1))
  return { key, from: now, until: now + songHours(key, l) * HOUR, readyAt: now + SONG_COOLDOWN, lvl: l }
}
/** Tempo beim Flottenstart: eigener Ruf, dazu Ruf des Ziels bei Verstärkung. */
export function songSpeed(own: { song?: SongState | null } | null | undefined, target: { song?: SongState | null } | null | undefined, defend: boolean, t: number): number {
  return (songActive(own, t, 'ruf') ? songRufSpeed(own?.song) : 1) * (defend && songActive(target, t, 'ruf') ? songRufAllySpeed(target?.song) : 1)
}
