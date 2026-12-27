// Leerenturm: die Geschichte zum Aufstieg. Reine Daten, keine Spielwerte.
// Alle 10 Etagen beginnt ein Kapitel (Farbwelt, Einleitung). Auf jeder 5. Etage (Wächter) wartet ein Fragment.
// Die ersten 10 Kapitel (Etage 1–100) sind von Hand geschrieben, danach setzen sich Kapitel und Fragmente
// aus Bausteinen zusammen, deterministisch aus der Etagenzahl (für alle Spieler gleich).
// Freigeschaltet ist alles bis zur höchsten bezwungenen Etage. Texte bestehen aus Teilen, die einzeln übersetzt werden.

export const CHAPTER_LEN = 10
export const FRAGMENT_EVERY = 5

export interface TowerTheme { a: number; b: number; accent: number }
/** Farbwelten der Kapitel (Nebel A, Nebel B, Leuchtfarbe). */
export const TOWER_THEMES: TowerTheme[] = [
  { a: 0x6a58ff, b: 0x2a7aff, accent: 0x9fe8ff },
  { a: 0x1fb6a6, b: 0x2a58d0, accent: 0x9fffe0 },
  { a: 0xc04ad0, b: 0x5a3aff, accent: 0xffb0f0 },
  { a: 0xd08a2a, b: 0x8a3ad0, accent: 0xffe0a0 },
  { a: 0xd0384a, b: 0x6a2ab0, accent: 0xffa0b0 },
  { a: 0x2ab070, b: 0x2a8ad0, accent: 0xb0ffc8 },
  { a: 0x6ab0ff, b: 0x8a7aff, accent: 0xe0f4ff },
  { a: 0x9a8aa8, b: 0xd0a04a, accent: 0xfff0d0 },
]

export interface TowerChapter { index: number; no: number; from: number; to: number; title: string; parts: string[]; theme: TowerTheme }
export interface TowerFragment { floor: number; parts: string[] }

const HAND_CHAPTERS: { title: string; parts: string[] }[] = [
  { title: 'Die Schwelle', parts: ['Der Eingang ist still. Zwischen den Etagen hängt Nebel, der nach kaltem Metall riecht. Etwas darin kennt dein Schiffsmuster.'] },
  { title: 'Die Spiegelhallen', parts: ['Die Wände werfen deine Flotte zurück, leicht verzerrt. Hier lernt der Turm, wie du kämpfst.'] },
  { title: 'Das Archiv der Flotten', parts: ['Reihen aus Licht, jede ein vergangener Kampf. Du gehst durch Erinnerungen, die niemandem mehr gehören.'] },
  { title: 'Der Chor', parts: ['Aus den Nebeln steigt ein tiefer Ton. Es sind die Stimmen der Kolosse, die der Turm gesammelt hat.'] },
  { title: 'Die Wächtergänge', parts: ['Hier stehen die Wächter dichter. Sie lassen dich passieren, wenn du sie ernst nimmst.'] },
  { title: 'Der Sternfriedhof', parts: ['Dunkle Nebel, Reste erloschener Sterne. Zwischen ihnen treiben Kristalle wie Asche.'] },
  { title: 'Die stille Strömung', parts: ['Der Turm fühlt sich hier leichter an. Etwas zieht die Etagen langsam nach oben, wie Wasser.'] },
  { title: 'Der Riss unter dem Turm', parts: ['Du spürst den Riss aus den Tauchgängen. Er liegt unter dir, und er hört zu.'] },
  { title: 'Die Krone', parts: ['Die Etagen werden schmaler, das Licht heller. Der Turm endet nicht, er wird nur dünner.'] },
  { title: 'Die Treppe ohne Ende', parts: ['Ab hier gibt es keine Karte mehr. Der Turm schreibt sich, während du steigst.'] },
]
const GEN_TITLES = [
  'Die Glasnebel', 'Der Aschegarten', 'Die Leuchtkammern', 'Das Wolkenarchiv', 'Die schwarze Brücke', 'Der Wiegenstern',
  'Die Gezeitenhalle', 'Der Kristallchor', 'Die Funkenwiese', 'Der lange Schatten', 'Die Spiegelwüste', 'Das Sternenbett',
]
const GEN_INTRO_A = [
  'Der Nebel ist hier dichter und riecht nach Regen aus fremden Welten.',
  'Die Etagen stehen weiter auseinander, als wären sie gewachsen.',
  'Kristalle treiben wie Schnee durch die Hallen.',
  'Die Wände summen leise, als erinnerten sie sich an jemanden.',
  'Das Licht kommt von unten, vom Weg, den du schon gegangen bist.',
  'Ein warmer Wind aus dem Nichts streicht über die Treppe.',
]
const GEN_INTRO_B = [
  'Die Echos fliegen ruhiger, aber sie zielen genauer.',
  'Etwas vor dir hat den Weg schon einmal genommen.',
  'Du bist nicht mehr der Erste, aber vielleicht der Letzte hier.',
  'Kein Wächter ist je zweimal derselbe.',
  'Dein Wal singt, und der Turm singt einen Ton tiefer zurück.',
  'Hier endet jede Karte, und der Turm zeichnet eine neue.',
]
const HAND_FRAGMENTS: Record<number, string> = {
  5: 'Die Echos sind keine Feinde. Sie sind Abdrücke: Der Turm kopiert jede Flotte, die an ihm vorbeizieht, und hält die Kopie fest.',
  10: 'An der Wand steht kein Text, sondern ein Gesang. Er klingt wie ein Wal in tiefem Wasser. Der Turm hört den Kolossen zu.',
  15: 'Die Uralten bauten den Turm als Gedächtnis. Alles, was kämpft, soll in ihm weiterkämpfen, damit nichts ganz verloren geht.',
  20: 'Ein Echo fliegt dein altes Manöver. Es ist nicht schlechter als du. Es hat nur keine Angst.',
  25: 'Wer zuerst hier stand, ist in den Stein geschrieben. Der Turm vergisst keine Namen, nur Gesichter.',
  30: 'In der Wand stecken weiße, glatte Knochen. Die Sternenwale kamen vor dir hierher. Manche blieben.',
  35: 'Das Echo eines Herdenmitglieds steht still in einer Nische. Es wartet, bis jemand es zum Tauchen ruft.',
  40: 'Unter dir pocht etwas. Die Tauchgänge führen in den Riss, und der Riss führt hierher. Der Turm ist sein Gegengewicht.',
  45: 'Die Wächter sind keine Fremden. Es sind Brutwächter der Uralten, die beschlossen haben zu bleiben. Sie schlafen nicht.',
  50: 'Eine Inschrift: „Wer bis hierher klettert, hat genug gesehen, um zu gehen.“ Darunter, kleiner: „Bleib.“',
  55: 'Die Uralten wollten die Leere nicht besiegen. Sie wollten sie ordnen, Etage für Etage, Echo für Echo.',
  60: 'Vhaal hat diese Hallen einmal durchquert und nichts hinterlassen als Hunger. Die Wände sind abgenagt.',
  65: 'Du erkennst ein Echo wieder: deine eigene Flotte von vor einem Monat. Der Turm sieht dich länger, als du dachtest.',
  70: 'Der Torhüter der Uralten steht nicht im Turm, sondern davor. Der Turm ist das, was er bewacht.',
  75: 'Die Nebel zwischen den Etagen sind Reste gefallener Sterne. Der Turm atmet sie ein und gibt Licht zurück.',
  80: 'Auf dieser Etage gibt es kaum Echos, nur Stille. Dann hörst du es: Dein Wal singt zurück.',
  85: 'Je höher du steigst, desto weniger gleichen die Echos deinen Gegnern. Sie gleichen dem, was du werden könntest.',
  90: 'Die Uralten haben den Turm nie fertiggestellt. In der Krone fehlt ein Stein, so groß wie ein Wal.',
  95: 'Es gibt kein Oben. Jede Etage, die du bezwingst, baut die nächste. Der Turm wächst mit jedem, der ihn besteigt.',
  100: 'Hundert. Du stehst auf dem Fundament eines Archivs, das nie zu Ende geschrieben wird. Hinter dir leuchtet deine Spur, vor dir wartet der Nebel.',
}
const GEN_FRAG_A = [
  'Ein Echo hält mitten im Flug inne und sieht dich an.',
  'An einer Wand steht ein Name, den du nicht kennst. Er ist noch warm.',
  'Ein Schwarm Kristalle singt einen einzelnen Ton.',
  'Ein Nebelband zieht die Gestalt eines Wals nach.',
  'Die Treppe knackt, als wäre der Turm gewachsen, während du schliefst.',
  'Aus einer Nische grüßt dich das Echo eines Herdenmitglieds.',
  'Der Wächter dieser Etage senkt die Waffen, bevor er sie hebt.',
  'Ein Stück Uraltenschrift glimmt im Boden auf und erlischt.',
]
const GEN_FRAG_B = [
  'Der Turm merkt sich, wie du kämpfst.',
  'Du hörst sie nicht, aber du spürst die Hunderte unter dir.',
  'Es bleibt, was du hier getan hast.',
  'Weiter oben wartet etwas, das nicht kämpfen will.',
  'Der Nebel nimmt es hin und gibt dir Licht zurück.',
  'Einen Augenblick lang ist der Turm kleiner als dein Wal.',
  'Vielleicht ist das Oben nur ein Echo von Unten.',
  'Er schreibt dich in seine Wände.',
]

/** Kapitelnummer (0 = Etage 1–10, 1 = Etage 11–20 …). */
export const chapterIndex = (floor: number) => Math.max(0, Math.floor((Math.max(1, floor) - 1) / CHAPTER_LEN))
export const towerTheme = (floor: number): TowerTheme => TOWER_THEMES[chapterIndex(floor) % TOWER_THEMES.length]

export function towerChapter(floor: number): TowerChapter {
  const i = chapterIndex(floor)
  const from = i * CHAPTER_LEN + 1
  const theme = TOWER_THEMES[i % TOWER_THEMES.length]
  const hand = HAND_CHAPTERS[i]
  if (hand) return { index: i, no: i + 1, from, to: from + CHAPTER_LEN - 1, title: hand.title, parts: hand.parts, theme }
  const g = i - HAND_CHAPTERS.length
  return {
    index: i, no: i + 1, from, to: from + CHAPTER_LEN - 1, theme,
    title: GEN_TITLES[g % GEN_TITLES.length],
    parts: [GEN_INTRO_A[(g * 5 + 1) % GEN_INTRO_A.length], GEN_INTRO_B[(g * 7 + (g >> 2)) % GEN_INTRO_B.length]],
  }
}

/** Fragment einer Etage oder null (nur jede 5. Etage hat eins). */
export function towerFragment(floor: number): TowerFragment | null {
  if (floor < 1 || floor % FRAGMENT_EVERY !== 0) return null
  const hand = HAND_FRAGMENTS[floor]
  if (hand) return { floor, parts: [hand] }
  const n = floor / FRAGMENT_EVERY
  return { floor, parts: [GEN_FRAG_A[(n * 3 + (n >> 3)) % GEN_FRAG_A.length], GEN_FRAG_B[(n * 5 + (n >> 2)) % GEN_FRAG_B.length]] }
}
/** Alle freigeschalteten Fragmente, das neueste zuerst. */
export function towerFragments(best: number): TowerFragment[] {
  const out: TowerFragment[] = []
  for (let f = Math.floor(best / FRAGMENT_EVERY) * FRAGMENT_EVERY; f >= FRAGMENT_EVERY; f -= FRAGMENT_EVERY) out.push(towerFragment(f)!)
  return out
}
/** Nächste Etage mit Fragment nach `best`. */
export const nextFragmentFloor = (best: number) => (Math.floor(best / FRAGMENT_EVERY) + 1) * FRAGMENT_EVERY
