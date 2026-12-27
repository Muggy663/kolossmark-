// Zusatztexte zur Geschichte: Logbuch von Iria Calvane, Rahmen für die Kapitel 1–7, weitere Echos der Entscheidungen
// und die Figuren mit ihren Nebengeschichten. Reine Texte, keine Spielwerte; alles lässt sich pro Kapitel freischalten.

// ───── Logbuch (Iria Calvane) ─────
export interface LogEntry { day: number; text: string }
/** Ein Eintrag je Kapitel, sichtbar im Tagebuch, sobald das Kapitel begonnen ist. */
export const LOGBOOK: Record<number, LogEntry> = {
  1: { day: 1, text: 'Abflug von Port Ilvane. Die Zweite Flotte schickt uns voraus, um Seraph-7 zu vermessen. Wir sollen nur zählen. Ich habe das Wort zweimal unterstrichen.' },
  2: { day: 19, text: 'Das System singt. Nicht laut, aber ohne Pause. Der Funker meldet Signale vom Rand. Ich habe ihm befohlen, sie nicht zu beantworten.' },
  3: { day: 31, text: 'Die Wale ziehen in Herden und rufen einander beim Namen. Wir haben Zahlen für sie, die Herden haben Lieder. Ich bin mir nicht sicher, wer genauer ist.' },
  4: { day: 44, text: 'Der Warpkern stottert. Ich lasse den Kristallschleier ansteuern, um das Schiff zu entlasten. Falls jemand das liest: Ich wollte hier nicht bleiben.' },
  5: { day: 52, text: 'Hinter drei Lichtringen liegt Vorrh-12. Auf unseren Karten stand dort nichts. Jetzt steht dort alles, und es sieht uns an.' },
  6: { day: 60, text: 'Im Riss ist kein Boden. Wir haben es mit Ankersonden versucht, dann mit Schweigen. Unten atmet etwas. Ich nenne es nicht Wesen, noch nicht.' },
  7: { day: 71, text: 'Ein Uralter hat zu uns gesprochen, ohne Wörter. Es war eine Warnung. Ich habe sie notiert und versiegelt. Die Flotte darf sie nie lesen.' },
  8: { day: 74, text: 'Ich lasse das Rufzeichen alle elf Stunden senden. Es soll sagen: Hier ist jemand, der nicht ernten will. Wenn die Falschen es hören, sterben wir daran.' },
  9: { day: 80, text: 'Das Schiff liegt still. Die Besatzung ist weg, ich bin der Kristall. Ich höre euch, wenn ihr die Formeln lest. Ich hoffe, ihr seid freundlich.' },
  10: { day: 88, text: 'Die Händler von Helion fragten mich nach Preisen für Karten. Ich nannte keine. Einer lächelte zu freundlich. Ich merke mir Gesichter, die zu freundlich lächeln.' },
  11: { day: 93, text: 'Die Piraten hier schießen laut und lügen schlecht. Ihre Kapitänin gefällt mir. Wer so offen droht, hat selten etwas zu verbergen.' },
  12: { day: 97, text: 'Ich habe meine Pläne geteilt, nicht alle. Die Hälfte wäre zu gefährlich in falschen Händen, die andere Hälfte zu wertvoll, um sie zu verbrennen.' },
  13: { day: 101, text: 'Jemand hat die Herden verraten. Ich sah das Muster in den Funksprüchen: dieselbe Handschrift wie in meiner Liste der Zuträger. Es tut mir leid, Orlo.' },
  14: { day: 106, text: 'Die Nomaden schließen Helion aus. Sie tun es ohne Wut. Das ist die schlimmste Form von Strafe, und die gerechteste.' },
  15: { day: 111, text: 'Zwei Wege liegen vor dir: Schilde oder Lied. Ich habe beide gebaut und beide verloren. Wähle nicht nach Vernunft, wähle nach dem, was du tragen kannst.' },
  16: { day: 118, text: 'Ysmere ist schön, und deshalb gefährlich. Das Eis hier hat Verse. Ich habe einen gelesen: Geht. Nehmt nichts mit. Wir nahmen etwas.' },
  17: { day: 124, text: 'In Kaldrun schmieden sie, ohne zu fragen, wofür. Das Netz der Flotte heißt Sichel. Ich habe seinen Bauplan gezeichnet, als ich noch Kommandantin war.' },
  18: { day: 129, text: 'Das Protokoll der Ernte. Ich habe es selbst unterschrieben. Wir ernten keinen Stoff, wir ernten Gesang, und die Uralten verstummen dabei. Ich wusste es nicht. Das ist keine Entschuldigung.' },
  19: { day: 133, text: 'Hael Verran war damals dabei, als der Riss sich schloss. Er kennt den Preis. Wenn er schweigt, dann nicht aus Feigheit, sondern aus Gewohnheit.' },
  20: { day: 138, text: 'Die Herden richten über einen der Ihren. Ich habe nie erlebt, dass so ein Gericht sich selbst mehr fürchtet als den Angeklagten.' },
  21: { day: 143, text: 'Vhaal ist wach genug, um zu hören. Ich wollte ihn nicht stören, aber die Flotte tut es bald. Besser, wir sind zuerst da.' },
  22: { day: 147, text: 'Kor’thal ist kein Fresser. Er ist ein Pfropfen. Wir hielten ihn für die Gefahr, dabei hält er den Riss zu. Die Flotte hat die Karten falsch gelesen, und ich auch.' },
  23: { day: 152, text: 'Dreihundert Lichter am Nachtsaum. Admiral Karn, ich kenne dich. Du warst mein Navigator. Du wolltest immer wissen, wohin ein Lied geht, bevor es verklingt.' },
  24: { day: 157, text: 'Die Herden bauen Eisen. Ich bin nicht stolz darauf, aber ich bin froh, dass es endlich jemand tut.' },
  25: { day: 161, text: 'Eine Piratin schwört auf ein Relikt. Ich habe in meinem Leben viele Schwüre gehört. Dieser hat Gewicht, und er ist ehrlich.' },
  26: { day: 166, text: 'Die Wiege. Ich dachte, ich fände Eier. Es sind Lieder, in Kristall gefroren. Ich glaube, mein eigener Kristall stammt von hier.' },
  27: { day: 171, text: 'Du hast gewählt. Egal wie: Ich bin nicht dein Richter. Ich bin ein Logbuch, und Logbücher haben keine Meinung, nur Daten.' },
  28: { day: 175, text: 'Die Ernteflotte setzt sich in Bewegung. Karn hat meine alten Befehle. Er benutzt sie besser, als ich es getan hätte. Das ist mein Fehler.' },
  29: { day: 179, text: 'Das letzte Lied. Ich habe vierzig Jahre gebraucht, um zu verstehen, dass es nie gestohlen werden sollte. Nur gesungen.' },
  30: { day: 183, text: 'Letzter Eintrag. Ich bin kein Kommandant mehr, nur eine Erinnerung im Kristall. Wenn du das liest, Uralter von Seraph-7: Sing weiter. Ich höre zu.' },
}

// ───── Rahmen für die alten Kapitel 1–7 ─────
export interface LegacyFrame { intro: string; epilogue: string }
/** Zusatzabsatz am Anfang und am Ende der Kapitel 1–7: Er verbindet den Einstieg mit dem großen Bogen. */
export const LEGACY_FRAME: Record<number, LegacyFrame> = {
  1: { intro: 'Weit draußen zählt jemand Wale. Dein Schlüpfen steht in keiner Liste, noch nicht.', epilogue: 'Irgendwo in der äußeren Leere antwortet etwas leise auf den Schlag deines Herzens. Du hörst es nicht. Die Brut hört es.' },
  2: { intro: 'Die Signale haben ein Muster. Tamsin Oru wird es später erkennen. Heute sind es nur Töne am Rand.', epilogue: 'Eines der Signale war nicht natürlich. Tamsin Oru hebt es auf, ohne zu wissen, wofür.' },
  3: { intro: 'Ob Herde oder allein: Beides wird Gewicht haben, wenn der Rat später fragt, wo du standest.', epilogue: 'Wer so wählt, wird im Rat gefragt, wie er es gemeint hat. Das Gespräch kommt, nur nicht heute.' },
  4: { intro: 'Iria Calvane hat noch nichts gesagt. Für den Moment ist sie nur ein Name auf einer Hülle.', epilogue: 'Der Kristall in der Holokammer flackert einmal, als hätte er jemanden erkannt.' },
  5: { intro: 'Vorrh-12 ist auf keiner Sternkarte verzeichnet. Wer es dennoch kennt, kennt auch den Weg zurück nicht.', epilogue: 'Hinter dem Tor liegt ein zweites System, das schon lange auf Besuch wartet. Du bist nicht der Erste.' },
  6: { intro: 'Der Riss hat keinen Namen in den Herdenliedern. Das ist ungewöhnlich, und Maren Tauk weiß es.', epilogue: 'Wer den Riss gesehen hat, vergisst ihn nicht. Er hat dich auch nicht vergessen.' },
  7: { intro: 'Die Uralten reden selten. Wenn sie es tun, ist es ein Auftrag, kein Gespräch.', epilogue: 'Von nun an steht dein Name in den Chroniken der Herden. Dort steht er neben einer Frage, die niemand zu beantworten wagt.' },
}

// ───── Weitere Echos früherer Entscheidungen ─────
export interface ExtraEcho { chapter: number; from: number; key: string; text: string }
export const EXTRA_ECHOES: ExtraEcho[] = [
  // Entscheidung in Kapitel 12 (Dossier)
  { chapter: 16, from: 12, key: 'a', text: 'Die Herden kennen das Dossier. Am Eisrand grüßen dich Wachposten, die du nie gesehen hast.' },
  { chapter: 16, from: 12, key: 'b', text: 'Orlos Funkfreunde schweigen. Am Eisrand liegt ein Funkspruch, der dich nur beiläufig erwähnt, und das ist verdächtig.' },
  { chapter: 19, from: 12, key: 'a', text: 'Marens Blick ist offen, seit du ihr das Dossier gabst. Verran weicht ihm trotzdem aus.' },
  { chapter: 19, from: 12, key: 'b', text: 'Orlo hielt das Dossier fest, und doch sprechen jetzt alle von dem, was darin stand. Papier behält nichts für sich.' },
  { chapter: 24, from: 12, key: 'a', text: 'Die Herden haben einen Namen für dich: Dossierträgerin. Er ist nicht ganz freundlich gemeint, aber er stimmt.' },
  { chapter: 24, from: 12, key: 'b', text: 'Orlos Hälfte jedes Fundes kam nie an. Du hast es nie gefordert. Das spricht sich herum.' },
  // Entscheidung in Kapitel 15 (Technik oder Lied)
  { chapter: 22, from: 15, key: 'a', text: 'Irias Schilde glühen an den Panzern der Herde. Kor’thal hat sie berührt und nichts gesagt.' },
  { chapter: 22, from: 15, key: 'b', text: 'Das Lied der Herden liegt über allem. Kor’thal hört es und wird für einen Atemzug ruhiger.' },
  { chapter: 26, from: 15, key: 'a', text: 'In der Wiege reagiert Irias Kristall auf deine Technik. Er klingt wie ein Instrument, das stimmt.' },
  { chapter: 26, from: 15, key: 'b', text: 'In der Wiege klingt dein Lied zurück. Die Kristalle antworten im selben Takt wie die Herden.' },
  { chapter: 28, from: 15, key: 'a', text: 'Karns Späher erkennen Sternenfahrer-Schilde. Sie zögern, weil sie wissen, wessen Handschrift sie sind.' },
  { chapter: 28, from: 15, key: 'b', text: 'Die Herden singen auf dem Weg zum Tor. Karns Funker meldet erstaunt: Das war nicht geplant.' },
  // Entscheidung in Kapitel 20 (Verran)
  { chapter: 23, from: 20, key: 'a', text: 'Verran sitzt in Nachtsaum an der Wache, ohne Stimme und ohne Rang. Er zählt Lichter wie früher.' },
  { chapter: 23, from: 20, key: 'b', text: 'Die Wahrheit über Verran hat die Herden hart gemacht, aber nicht gespalten. Auf dem Weg nach Nachtsaum redet niemand mehr leise.' },
  { chapter: 25, from: 20, key: 'a', text: 'Zahn nennt dich weich, und sie meint es als Lob. „Wer Gnade kennt, bricht seine Schwüre selten.“' },
  { chapter: 25, from: 20, key: 'b', text: 'Zahn nennt dich hart, und sie meint es als Lob. „Wer die Wahrheit sagt, schwört nicht umsonst.“' },
  { chapter: 29, from: 20, key: 'a', text: 'Verran, ohne Stimme, summt am Rand des Chors. Niemand hindert ihn daran.' },
  { chapter: 29, from: 20, key: 'b', text: 'Verran steht im Chor und singt zum ersten Mal laut, was er verschwiegen hat. Die Herden lassen ihn singen.' },
  // Entscheidung in Kapitel 27 (Kor’thal)
  { chapter: 29, from: 27, key: 'a', text: 'Kor’thal ist frei und hört zu. Aus dem offenen Riss steigt eine Wärme, die nach Salz und Ozon riecht.' },
  { chapter: 29, from: 27, key: 'b', text: 'Kor’thal hält den Riss und hört zu. Aus der Tiefe kommt ein Ton, der Zustimmung sein könnte, und er bleibt.' },
  { chapter: 30, from: 27, key: 'a', text: 'Ysra sagt leise: „Er wäre sonst gebrochen. Danke.“ Du hörst ihr nicht an, ob sie die Wiege meint oder ihn.' },
  { chapter: 30, from: 27, key: 'b', text: 'Ysra sagt leise: „Er hat es dir gegönnt. Das ist ein Geschenk.“ Du hörst ihr an, dass sie es nicht ganz glaubt.' },
  { chapter: 30, from: 27, key: 'a', text: 'Am Rand des Systems wird die Zweite Flotte langsamer. Ihre Funker melden einen Riss, der leuchtet.' },
  { chapter: 30, from: 27, key: 'b', text: 'Am Rand des Systems wird die Zweite Flotte langsamer. Ihre Funker melden einen Riss, der schweigt.' },
]

// ───── Figuren und ihre Nebengeschichten ─────
export interface CastEntry { chapter: number; title: string; text: string }
export interface CastMember { id: string; name: string; role: string; color: string; from: number; bio: string; entries: CastEntry[] }
export const CAST: CastMember[] = [
  { id: 'maren', name: 'Maren Tauk', role: 'Älteste der Herden', color: '#8affc1', from: 1,
    bio: 'Sie führt den Kreis der Herden, seit sie jung genug war, Streit zu schlichten, und alt genug, ihn zu bereuen. Sie spricht wenig und singt tief.',
    entries: [
      { chapter: 3, title: 'Die erste Frage', text: 'Maren fragte dich nach deinem Platz, nicht nach deinem Namen. „Namen vergisst man. Plätze bleiben.“' },
      { chapter: 8, title: 'Der Kreis', text: 'Im Kreis sitzen vierzig Älteste. Maren sitzt nicht in der Mitte. Sie sagt: „Wer in der Mitte sitzt, hört niemanden mehr.“' },
      { chapter: 15, title: 'Das Lied der Hundert', text: 'Als Kind lernte Maren ein Lied von hundert Strophen. Heute kennt sie nur noch neunzig. Die letzten zehn, sagt sie, hat die Herde für sie gesungen.' },
      { chapter: 24, title: 'Eisen und Lied', text: 'In der Eisenzeit hängt Maren ihr Gesangsbuch an den Mast des Kolosses, damit es mitkommt. Sie sagt, es sei der beste Panzer, den die Herde hat.' },
    ] },
  { id: 'orlo', name: 'Orlo Dren', role: 'Marktmeister von Helion', color: '#ffd76a', from: 10,
    bio: 'Er tauscht alles, nur keine Zeit. Sein Lächeln ist freundlich, sein Gedächtnis ist es nicht. Bei Orlo kostet alles etwas, auch Vertrauen.',
    entries: [
      { chapter: 10, title: 'Ein Platz am Tisch', text: 'Orlo bot dir einen Platz an seinem Tisch an. Auf dem Tisch lag eine Waage, aber keine Gewichte. „Die bringt jeder selbst mit.“' },
      { chapter: 13, title: 'Ein kalter Stand', text: 'Der Stand ist leer, das Pult kalt. Auf der Rückseite hat Orlo etwas in das Holz geritzt: ein Netz mit drei Knoten. Du verstehst es noch nicht.' },
      { chapter: 17, title: 'Unter fremder Flagge', text: 'Zahns Späher sahen Orlo in Kaldrun, unter einer Flagge mit einem Netz. Er wirkte nicht stolz, nur müde.' },
      { chapter: 29, title: 'Ein später Preis', text: 'Orlo schickt eine Nachricht ohne Absender: „Ich habe es verkauft, weil man mir sagte, es wäre das Ende des Krieges. Das war gelogen. Ich zahle jetzt.“' },
    ] },
  { id: 'zahn', name: 'Rhosa Zahn', role: 'Kapitänin der Piraten', color: '#ff7a8c', from: 11,
    bio: 'Sie lacht laut, droht offen und hält Schwüre länger als jeder Händler. Ihre Mannschaft hat zweihundert Münder und keinen höflichen.',
    entries: [
      { chapter: 11, title: 'Der Zoll', text: 'Zahn nimmt Zoll, aber nie mehr, als sie nennt. „Wer lügt, ist ein Händler. Ich bin Pirat.“' },
      { chapter: 17, title: 'Die Schmiede', text: 'In Kaldrun zeigt Zahn dir ihre Werft. An der Wand hängt ein Bild ihrer Mutter, einer Schiffbauerin. „Sie baute für andere. Ich baue für mich.“' },
      { chapter: 25, title: 'Der Schwur', text: 'Zahn schwört nur auf Dinge, die sie anfassen kann. Heute schwor sie auf dein Relikt. „Wenn das bricht, breche ich auch.“' },
      { chapter: 28, title: 'Namen an der Bordwand', text: 'Die Mannschaft malt deinen Namen auf die Bordwand der Flotte. Zahn fragt, ob es dir recht ist. Zum ersten Mal fragt sie.' },
    ] },
  { id: 'iria', name: 'Iria Calvane', role: 'Kommandantin, Stimme im Kristall', color: '#7fe3ff', from: 4,
    bio: 'Einst Kommandantin der Sternenfahrer, jetzt ein Gedächtnis in der Holokammer. Sie spricht ruhig, bereut viel und entschuldigt sich nie.',
    entries: [
      { chapter: 9, title: 'Das Erwachen', text: 'Als der Kristall erwacht, fragt Iria zuerst nicht nach der Flotte. Sie fragt: „Ist das Meer noch blau?“ Es gibt hier keins. Sie schweigt lange.' },
      { chapter: 12, title: 'Die Namensliste', text: 'Iria besaß eine Liste ihrer Zuträger. Sie hat sie nie gelöscht. „Wer sie verbrennt, vergisst, wen er verraten hat.“' },
      { chapter: 18, title: 'Die Unterschrift', text: 'Das Protokoll der Ernte trägt ihre Unterschrift. Sie spricht nicht darüber, bis du fragst. Dann nur: „Ich habe gelesen, was ich unterschrieb. Ich habe es nicht verstanden.“' },
      { chapter: 26, title: 'Die Heimat', text: 'In der Wiege erkennt Iria die Kristalle wieder. „Mein Schiff hat einen Splitter davon im Rumpf. Ich war nie fremd hier. Ich wusste es nur nicht.“' },
    ] },
  { id: 'verran', name: 'Hael Verran', role: 'Ältester der Ältesten', color: '#c9b6ff', from: 3,
    bio: 'Er hat dir das Fliegen beigebracht und vieles, was nicht zum Fliegen gehört. Er ist ruhig, seit du ihn kennst. Zu ruhig, sagt Kira.',
    entries: [
      { chapter: 6, title: 'Der erste Flug', text: 'Verran ließ dich vor dem Riss kreisen, ohne ein Wort. Danach sagte er: „Du hast nicht gezittert. Ich habe gezittert, als ich zum ersten Mal hier war.“' },
      { chapter: 19, title: 'Das Schweigen', text: 'Nachts geht Verran in die Frachtbuchten und sitzt dort bis zum Morgen. Wer ihn fragt, bekommt nur eine Antwort: „Ich zähle.“' },
      { chapter: 20, title: 'Die Aussage', text: 'Vor dem Kreis sagt Verran nur drei Dinge: den Namen des Uralten, den Namen des Preises und seinen eigenen. Er sagt sie ohne Zittern.' },
      { chapter: 27, title: 'Nach dem Urteil', text: 'Verran sitzt am Rand der Wiege und sieht zu. Er fragt nichts. Wenn du vorbeigehst, nickt er, als hätte er etwas zu danken.' },
    ] },
  { id: 'karn', name: 'Admiral Teodor Karn', role: 'Befehlshaber der Zweiten Flotte', color: '#9fb3ff', from: 18,
    bio: 'Er war Navigator unter Iria Calvane, später Admiral. Er ist höflich, gleichgültig und überzeugt, dass Ernten kein Verbrechen ist, sondern Rechnen.',
    entries: [
      { chapter: 18, title: 'Der Navigator', text: 'Auf alten Karten steht Karns Handschrift neben Irias. Sie sind sauber, ohne Korrektur. Er hat nie einen Fehler gemacht, nur einen Befehl befolgt.' },
      { chapter: 23, title: 'Die höfliche Botschaft', text: 'Karn schließt jeden Funkspruch mit „Bitte“. Er meint es ernst. Auch dort, wo es nur ein Wort ist.' },
      { chapter: 28, title: 'Die zögernde Hand', text: 'Als das erste Netz reißt, legt Karn die Hand auf das Pult und wartet drei Atemzüge. Dann gibt er den Rückzug. Niemand an Bord sagt etwas.' },
      { chapter: 30, title: 'Der Zuhörer', text: 'Im letzten Moment öffnet Karn den Funk. Er sagt nichts. Auf der Brücke legt jemand die Hand auf sein Handgelenk. Er lässt es zu.' },
    ] },
  { id: 'kira', name: 'Kira Vell', role: 'Kundschafterin', color: '#7fffd0', from: 2,
    bio: 'Sie fliegt hin, sieht nach, fliegt zurück. Alles andere nennt sie Zeitverschwendung. Wer ihr zuhört, hört meistens mehr, als sie sagt.',
    entries: [
      { chapter: 6, title: 'Der lachende Riss', text: 'Kira schwört, der Riss lache. Sie hat es auf Band. Es klingt wie ein Husten, aber sie lässt niemanden Zweifel äußern.' },
      { chapter: 13, title: 'Das Geldspiel', text: 'Kira verfolgt Geld, nicht Menschen. „Menschen lügen. Geld hinterlässt eine Spur.“ Die Spur führte zu Orlo.' },
      { chapter: 17, title: 'Die Fäden', text: 'Kira hat in Kaldrun die Fäden des Netzes gezählt. Es waren einhundertdreiundzwanzig. Sie hat sich die Zahl auf den Handschuh geschrieben.' },
      { chapter: 23, title: 'Das Zeichen', text: 'Auf jeder Spähersonde sitzt dasselbe Zeichen: ein Netz, offen wie eine Hand. Kira malt es auf ihre Schläfe. „Damit ich es nicht vergesse.“' },
    ] },
  { id: 'tamsin', name: 'Tamsin Oru', role: 'Kartografin und Funkerin', color: '#ffb0f0', from: 2,
    bio: 'Sie hört, was andere für Rauschen halten. Ihre Karten sind voller Notizen am Rand, und die Notizen sind besser als die Karten.',
    entries: [
      { chapter: 4, title: 'Der zweite Satz', text: 'Tamsin las den letzten Satz im Logbuch zweimal. Beim dritten Mal sprach sie ihn laut. Seitdem schläft sie mit dem Licht an.' },
      { chapter: 8, title: 'Drei Töne', text: 'Tamsin schreibt die drei Töne des Rufzeichens auf Notenpapier. Es ist keine Melodie. Es ist eine Anschrift.' },
      { chapter: 16, title: 'Verse im Eis', text: 'Am Eis von Ysmere findet Tamsin Schrift, die sich bewegt. Sie liest sie wie ein Kind, das Buchstaben lernt, und weint nicht.' },
      { chapter: 29, title: 'Die tiefste Strophe', text: 'Die tiefste Strophe besteht aus drei Wörtern. Tamsin verrät sie nicht. „Man muss sie hören, nicht lesen.“' },
    ] },
  { id: 'brak', name: 'Brak Dunn', role: 'Werftmeister', color: '#ffb36a', from: 4,
    bio: 'Er liebt Lärm, Lack und Dellen. Er nennt jedes Schiff Du und jede Reparatur Gespräch. Wer ihn beleidigt, bekommt einen Schraubenschlüssel geschenkt.',
    entries: [
      { chapter: 4, title: 'Der Sack voller Probleme', text: 'Brak nennt das Wrack einen Sack voller Probleme und baut daraus drei Panzer, zwei Hangars und einen Tisch.' },
      { chapter: 8, title: 'Ein Hangar für Ärger', text: 'Der neue Hangar riecht nach Öl und Hoffnung. Brak malt ein Schild: Dieser Hangar ist nicht zum Parken da.' },
      { chapter: 14, title: 'Mauern', text: 'Nach Helion baut Brak Mauern, jeden Tag eine mehr. „Man muss sie lieben, sonst halten sie nicht.“' },
      { chapter: 21, title: 'Tausend', text: 'Brak hat tausend Siege gezählt und mit Kreide an die Werftwand geschrieben. Der tausendste Strich ist größer. Daneben steht dein Name.' },
    ] },
  { id: 'saia', name: 'Saia Lume', role: 'Panzerbauerin und Taucherin', color: '#7fb0ff', from: 5,
    bio: 'Sie spricht leise, taucht tief und baut Schilde, die man nicht sieht. Wenn Saia sagt, es sei ruhig, ist es nicht ruhig.',
    entries: [
      { chapter: 6, title: 'Der Atem', text: 'Saia sagt, der Riss atme. Sie hat es dreißig Tage lang gezählt: elf Sekunden ein, elf aus. Wie das Rufzeichen.' },
      { chapter: 9, title: 'Zwei Lagen', text: 'Saia legt zwei Lagen Panzer um dein Schiff und eine dritte um ihr eigenes. „Die dritte ist für den Fall, dass ich recht habe.“' },
      { chapter: 21, title: 'Unter zwanzig', text: 'Unterhalb von Tiefe zwanzig hört Saia ihren eigenen Puls. Sie sagt, es sei der einzige Ort, wo sie keine Angst hat.' },
      { chapter: 30, title: 'Nachgesehen', text: 'Saia hat nachgesehen: Es gibt keinen besseren Panzer. Sie baut trotzdem einen, aus Gewohnheit. Er ist der leiseste, den sie je gebaut hat.' },
    ] },
  { id: 'vhaal', name: 'Vhaal', role: 'Der Schlafende', color: '#b99cff', from: 7,
    bio: 'Der älteste der Uralten. Er schläft, weil er schweigen muss, und er schweigt, weil er sonst gefunden würde. Wenn er träumt, bebt das System.',
    entries: [
      { chapter: 18, title: 'Klopfzeichen', text: 'Du klopfst an, und tief unten antwortet ein Takt. Vhaal sagt nichts. Er lässt dich wissen, dass er zuhört.' },
      { chapter: 21, title: 'Das Auge', text: 'Vhaal öffnet ein Auge, so groß wie ein Mond. „Ihr nennt uns Uralte. Wir sind nur die, die geblieben sind.“' },
      { chapter: 28, title: 'Wach', text: 'Als die Flotte kommt, steht Vhaal auf. Es dauert einen Tag, und das ganze System hält den Atem an.' },
    ] },
  { id: 'ysra', name: 'Ysra', role: 'Wächterin der Wiege', color: '#ff9cc8', from: 7,
    bio: 'Sie bewacht den Ort, an dem Lieder geboren werden. Sie prüft, bevor sie vertraut, und sie prüft mit den Fäusten.',
    entries: [
      { chapter: 15, title: 'Das Gedächtnis', text: 'Ysra gibt dir zwei Relikte, ohne dich anzusehen. „Ich trage sie nicht mehr. Du trägst sie, solange du es verträgst.“' },
      { chapter: 26, title: 'Die Prüfung', text: 'Ysra schlägt härter, als du dachtest. Danach hält sie still und sagt: „Ich habe nur geprüft, ob du fällst. Du fällst nicht.“' },
      { chapter: 30, title: 'Offengelassen', text: 'Ysra hat die Tür zum Anfang offengelassen. „Ich habe sie nie geschlossen. Ich wartete nur auf jemanden, der sie sieht.“' },
    ] },
  { id: 'korthal', name: 'Kor’thal', role: 'Der Stöpsel im Riss', color: '#ff8a5a', from: 7,
    bio: 'Man nannte ihn den Sternfresser. In Wahrheit hält er den Riss geschlossen und hungert dabei seit Jahrhunderten. Er spricht in Takten, nicht in Wörtern.',
    entries: [
      { chapter: 15, title: 'Der Zähler', text: 'Bei Etage hundert zählt Kor’thal deine Schritte. Es ist keine Drohung. Es ist die einzige Art, wie er Gesellschaft kennt.' },
      { chapter: 22, title: 'Dein Takt', text: 'Kor’thal singt dir den Takt deines Herzens vor. Er hat ihn aus der Ferne gelernt, wie man ein Lied lernt, das man nie singen darf.' },
      { chapter: 27, title: 'Der Pakt', text: 'Kor’thal wartet. Egal, was du entscheidest: Er wird dir nicht grollen. Er ist müde, nicht nachtragend.' },
    ] },
]
export const CAST_BY_ID = new Map(CAST.map((c) => [c.id, c]))
/** Eintrag der Figur ist sichtbar, sobald das Kapitel begonnen wurde (`reached` = höchste begonnene Kapitelnummer). */
export const castEntriesFor = (c: CastMember, reached: number): CastEntry[] => c.entries.filter((e) => e.chapter <= reached)
/** Figur ist bekannt, sobald ihr Kapitel erreicht ist. */
export const castKnown = (c: CastMember, reached: number) => c.from <= reached
