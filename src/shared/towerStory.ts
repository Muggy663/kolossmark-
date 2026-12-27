// Leerenturm: die Geschichte zum Aufstieg. Reine Daten, keine Spielwerte.
// Alle 10 Etagen beginnt ein Kapitel (Farbwelt, Einleitung). Auf jeder 5. Etage (Wächter) wartet ein Fragment.
// Die ersten 16 Kapitel (Etage 1–160) sind von Hand geschrieben. Die Kapitel 12–16 (Etage 111–160) knüpfen an die Hauptgeschichte an
// (Kaldrun, Verrans Urteil, Nachtsaum, der Pakt, der neue Uralte). Danach setzen sich Kapitel und Fragmente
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
  { title: 'Hinter der Hundert', parts: ['Die erste Etage nach der Hundert ist leer. Nur dein eigenes Echo steht an der Wand und wartet, dass du es überholst.'] },
  { title: 'Die Schmiedetreppe', parts: ['Die Stufen glühen schwach, als käme Wärme aus Kaldrun durch die Wände. Auf jedem Absatz liegt Schlacke, und in der Schlacke stecken Zeichnungen: ein Netz, Faden für Faden. Die Sichel hat hier ihr Vorbild.'] },
  { title: 'Die Halle des Urteils', parts: ['Der Turm hat Hael Verrans Namen in den Boden geschrieben. Er hat auch den Namen deines Urteils bereitgelegt, noch leer. Wer hier geht, geht über beide hinweg.'] },
  { title: 'Das Zählwerk', parts: ['Über dir zählt der Turm Lichter. Dreihundert, wie am Nachtsaum, und für jedes ein Echo, das nicht kämpfen will. Admiral Karns Höflichkeit liegt wie Reif auf den Geländern.'] },
  { title: 'Die Pakthalle', parts: ['Die Wände atmen im Takt der Gezeiten, langsam, in vier Zügen. Kor’thal ist hier kein Gegner, sondern eine Last, die der Turm für ihn trägt, solange er schläft.'] },
  { title: 'Die Mitte', parts: ['Die Etagen werden ganz still. Du hörst deinen Koloss singen, und der Turm singt mit, tiefer, als er je gesungen hat. Ysra, Vhaal und Kor’thal stehen an den Rändern und lassen dir Platz.'] },
]
const GEN_TITLES = [
  'Die Glasnebel',
  'Der Aschegarten',
  'Die Leuchtkammern',
  'Das Wolkenarchiv',
  'Die schwarze Brücke',
  'Der Wiegenstern',
  'Die Gezeitenhalle',
  'Der Kristallchor',
  'Die Funkenwiese',
  'Der lange Schatten',
  'Die Spiegelwüste',
  'Das Sternenbett',
  'Der Salzgang',
  'Die Bernsteinhalle',
  'Das Nadelfeld',
  'Die Wasseruhr',
  'Der Rußwald',
  'Die lautlosen Stufen',
  'Die Mondschmiede',
  'Das Federmeer',
  'Der Rostbalkon',
  'Die Tintenkammer',
  'Die Zwillingstreppe',
  'Das Glockenlager',
  'Der Wintergarten',
  'Die Silberfurt',
  'Die Nachtwiese',
  'Das Echolot',
  'Der Kerzenhang',
  'Die schlafenden Bögen',
  'Das Rauchglas',
  'Die leise Brandung',
  'Der Staubstern',
  'Die Papierstadt',
  'Die Kieselhalle',
  'Der letzte Balkon',
]
const GEN_INTRO_A = [
  'Der Nebel ist hier dichter und riecht nach Regen aus fremden Welten.',
  'Die Etagen stehen weiter auseinander, als wären sie gewachsen.',
  'Kristalle treiben wie Schnee durch die Hallen.',
  'Die Wände summen leise, als erinnerten sie sich an jemanden.',
  'Das Licht kommt von unten, vom Weg, den du schon gegangen bist.',
  'Ein warmer Wind aus dem Nichts streicht über die Treppe.',
  'Die Stufen sind hier aus dunklem Glas und zeigen den Weg darunter.',
  'Irgendwo tropft etwas, obwohl es hier kein Wasser gibt.',
  'Der Turm riecht nach Eisen und frisch gewaschener Wäsche.',
  'Die Decke fehlt. Stattdessen hängen Sterne in Reihen, wie zum Trocknen.',
  'Auf jedem Absatz steht eine leere Schale, als hätte jemand Besuch erwartet.',
  'Der Boden ist warm. Wer lange steht, spürt einen langsamen Puls.',
  'Zwischen den Etagen schweben Aschenflocken, die im Licht zu Funken werden.',
  'Die Wände sind mit Strichen übersät, wie Zählmarken auf einem Pfosten.',
  'Alles klingt hier eine Oktave tiefer, auch deine Schritte.',
  'Der Nebel teilt sich vor dir und schließt sich hinter dir, ohne Eile.',
  'Ein feiner Regen aus Licht fällt von oben und hinterlässt keine Spur.',
  'Die Treppe windet sich so, dass du manchmal glaubst, dir selbst zu begegnen.',
]
const GEN_INTRO_B = [
  'Die Echos fliegen ruhiger, aber sie zielen genauer.',
  'Etwas vor dir hat den Weg schon einmal genommen.',
  'Du bist nicht mehr der Erste, aber vielleicht der Letzte hier.',
  'Kein Wächter ist je zweimal derselbe.',
  'Dein Wal singt, und der Turm singt einen Ton tiefer zurück.',
  'Hier endet jede Karte, und der Turm zeichnet eine neue.',
  'Die Wächter nicken, bevor sie angreifen. Es ist eine Art Gruß.',
  'Du erkennst deine eigenen Fehler in den Echos wieder, nur größer.',
  'Jede Etage kostet etwas, das du nicht beziffern kannst.',
  'Hier oben verlangt der Turm keine Stärke, sondern Geduld.',
  'Die Echos kämpfen so, wie du vor einem Jahr gekämpft hast.',
  'Der Turm schlägt dich nicht. Er wartet, bis du dich selbst schlägst.',
  'Hier hat noch niemand gewonnen. Man kommt nur weiter.',
  'Die Wächter kennen deine Schiffe beim Namen.',
  'Was unten Mut war, ist hier Gewohnheit.',
  'Der Turm lernt aus jedem Kampf, auch aus deinen.',
  'Hinter dir wird es dunkel, vor dir wird es nicht heller. Beides ist in Ordnung.',
  'Ein leises Lied liegt über den Etagen. Du erkennst nicht, wessen.',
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
  105: 'Auf dieser Etage steht ein leerer Rahmen an der Wand. Der Turm hat ihn für jemanden freigehalten, der noch nicht gekommen ist.',
  110: 'Hitze steigt durch den Boden. Kaldrun schmiedet, und der Turm hört den Hammer. Auf einem Echo steht ein Zeichen, das Zahns Flotte noch nie gebaut hat.',
  115: 'In die Wand ist ein Netz geritzt, Faden für Faden: die Sichel. Jemand hat es dem Turm gezeigt, bevor es gespannt wurde.',
  120: 'In den Stein ist ein Name geschrieben: Hael Verran. Daneben ist Platz. Der Turm weiß, dass noch jemand urteilen wird.',
  125: 'Das Gewicht, das Kor’thal trägt, ist hier zu spüren. Jede Stufe wiegt ein Jahrhundert, und der Turm trägt sie mit, ohne zu klagen.',
  130: 'Vor dir steht eine Nische aus Kristall, in der etwas schläft, das die Form einer Wiege hat. Der Turm hat sie gebaut, um sie nicht zu vergessen.',
  135: 'Dreihundert Lichter schweben im Raum, jedes ein Schiff, das noch nicht gekommen ist. Der Turm zählt sie, weil niemand sonst es tut.',
  140: 'An einem Geländer hängt ein Zettel, in sauberer Schrift: „Bitte nicht stören.“ Das Papier ist neu. Die Schrift ist alt. Sie gehört einem Navigator.',
  145: 'Die Wände halten den Atem an. Dahinter pocht etwas im Takt der Gezeiten, und der Turm pocht mit, damit es nicht allein ist.',
  150: 'Hier steht eine einzige Frage in den Stein geschrieben: Wer bist du, wenn niemand zusieht? Darunter ist Raum für eine Antwort. Er ist leer.',
  155: 'Hundertfünfzig Gesänge klingen in den Etagen nach, einer über dem anderen. Der Turm hat sie bewahrt wie ein Kind seine Muscheln.',
  160: 'Oben ist der Turm kein Gebäude mehr. Er ist eine Stimme. Sie ruft deinen Namen, nicht als Frage, sondern als Anfang eines Lieds.',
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
  'Ein Echo fliegt rückwärts durch einen Kampf, den du schon gewonnen hast.',
  'Im Geländer steckt ein Splitter, der nach Wal klingt.',
  'Ein Funkspruch ohne Absender wiederholt dein Rufzeichen und lässt eine Silbe aus.',
  'Zwischen zwei Etagen hängt ein Schiff, das nie gebaut wurde.',
  'Auf dem Boden liegen Kreidestriche. Jemand hat hier gezählt und aufgegeben.',
  'Ein Wächter stellt seine Waffe ab und setzt sich. Es dauert nur einen Atemzug.',
  'Dein Schatten ist einen Schritt voraus. Er wartet an der Treppe.',
  'Ein kleines Echo folgt dir drei Etagen lang und fliegt dann weg.',
  'Die Nebel formen für einen Moment Kira Vells Schulterlinie. Dann sind sie wieder Nebel.',
  'Im Stein zeichnet sich eine Flosse ab. Sie bewegt sich, wenn du nicht hinsiehst.',
  'Ein Echo schickt einen Gruß, den nur du verstehst: dein Rufzeichen von damals.',
  'Hinter der Wand klopft jemand dreimal. Du klopfst zurück.',
  'Der Wächter erzählt von seiner Etage, ohne ein Wort zu sagen.',
  'Irgendwo summt Brak Dunn. Es ist nur der Turm, aber der Ton stimmt.',
  'Auf der Treppe liegt ein Handschuh, größer als jede Hand.',
  'Der Nebel riecht kurz nach Salz. Du hast nie ein Meer gesehen.',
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
  'Etwas in dir antwortet, bevor du fragst.',
  'Der Turm schweigt höflich über alles, was du ausgelassen hast.',
  'Du bist nicht allein, aber du bist der Einzige, der steigt.',
  'Jede Stufe ist ein Satz in einem Brief, den du nicht lesen musst.',
  'Hier oben ist selbst Stille eine Art Lied.',
  'Der Turm gibt dir nichts zurück und nimmt dir nichts. Das ist selten.',
  'Du wirst diese Etage nicht vergessen. Der Turm auch nicht.',
  'Etwas an dieser Etage erinnert dich an Zuhause, obwohl du nie hier warst.',
  'Der Turm wird nie fertig, und das tröstet dich seltsam.',
  'Wer hier ankommt, hat längst aufgehört, nach dem Ende zu fragen.',
  'Auf dieser Etage endet nichts. Es hört nur kurz auf.',
  'Dein Atem und der des Turms sind für einen Schlag derselbe.',
  'Alles, was du bist, passt in diese eine Stufe.',
  'Vom Boden aus gesehen, bist du nur ein Funke. Der Turm braucht Funken.',
  'Das Echo, das du bezwingst, gehört morgen zum Turm.',
  'Ein stiller Dank. Du weißt nicht, von wem.',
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
  return { floor, parts: [GEN_FRAG_A[(n * 5 + (n >> 3)) % GEN_FRAG_A.length], GEN_FRAG_B[(n * 7 + (n >> 2)) % GEN_FRAG_B.length]] }
}
/** Alle freigeschalteten Fragmente, das neueste zuerst. */
export function towerFragments(best: number): TowerFragment[] {
  const out: TowerFragment[] = []
  for (let f = Math.floor(best / FRAGMENT_EVERY) * FRAGMENT_EVERY; f >= FRAGMENT_EVERY; f -= FRAGMENT_EVERY) out.push(towerFragment(f)!)
  return out
}
/** Nächste Etage mit Fragment nach `best`. */
export const nextFragmentFloor = (best: number) => (Math.floor(best / FRAGMENT_EVERY) + 1) * FRAGMENT_EVERY
