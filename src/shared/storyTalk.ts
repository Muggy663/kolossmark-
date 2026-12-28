// Zeilen der Figuren zu den Story-Missionen von Kapitel 8–30: je Mission eine Zeile, solange sie läuft, und eine, wenn sie erfüllt ist.
// Reine Texte (keine Spielwerte). Die Namen der Sprecher werden nicht übersetzt.
export interface MissionTalk { who: string; active: string; done: string }

const MA = 'Maren Tauk', OR = 'Orlo Dren', ZA = 'Rhosa Zahn', IR = 'Iria Calvane', HV = 'Hael Verran'
const KI = 'Kira Vell', TA = 'Tamsin Oru', BR = 'Brak Dunn', SA = 'Saia Lume', VH = 'Vhaal', YS = 'Ysra', KT = 'Kor’thal'

const rows: [string, string, string, string][] = [
  // 8 Nachhall
  ['c08_1', MA, 'Im Rat zählt Gewicht. Wachse, dann reden wir.', 'Dein Herz schlägt jetzt schwer genug. Setz dich in den Kreis.'],
  ['c08_2', TA, 'Sing weiter. Ich schreibe jeden Ton mit, den zurückkommt.', 'Fünf Gesänge, und der sechste Ton gehörte nicht dir. Ich habe ihn markiert.'],
  ['c08_3', BR, 'Mehr Hangar heißt mehr Lärm. Ich bin dafür.', 'Der Hangar steht. Ich habe schon Dellen für ihn reserviert.'],
  ['c08_4', TA, 'Die Ränder der Karte sind nicht leer. Sie sind nur unbeschriftet.', 'Sechzig Flüge, sechzig Striche. Jetzt sieht man, wo etwas singt.'],
  ['c08_5', KI, 'Die großen Wale drehen alle in dieselbe Richtung. Das ist kein Zufall.', 'Der Wal hat nicht gekämpft. Er hat gehorcht, und das gefällt mir nicht.'],
  // 9 Das Rufzeichen
  ['c09_1', TA, 'Das Logbuch will Schlüssel, keine Gewalt. Lass dein Genom wachsen.', 'Der erste Schlüssel passt. Zeile eins ist ein Name: Calvane.'],
  ['c09_2', KI, 'Ich fliege hin, ich sehe nach, ich bin wieder da. Mehr nicht.', 'Hundert Flüge. In der Leere stehen Baken, ordentlich gesetzt. Jemand plant dort.'],
  ['c09_3', SA, 'Der Turm spielt die drei Töne nach. Höher, und sie werden deutlicher.', 'Etage 80. Der Ton hat jetzt eine Stimme, und sie ist müde.'],
  ['c09_4', SA, 'Zwei Lagen Panzer, dann eine dritte. Ich frage nicht, wofür.', 'Gut. Das hält einen Treffer aus, den wir noch nicht kennen.'],
  ['c09_5', MA, 'Die Uralten wissen mehr, als sie sagen. Geh sie nicht freundlich an.', 'Sie schweigen noch, aber anders als vorher. Sie warten auf eine Antwort.'],
  // 10 Das Gesetz der Nomaden
  ['c10_1', OR, 'Ein guter Kurs ist wie ein guter Freund: selten und sein Geld wert.', 'Achtzig Geschäfte und keine Klage. Du bist in Helion bekannt.'],
  ['c10_2', OR, 'Zwei Posten, sagst du? Wo genau, wenn man fragen darf?', 'Zwei Posten. Gut gewählt. Beinahe zu gut.'],
  ['c10_3', MA, 'Wer bei Fremden kauft, zahlt zu Hause mit. So lebt eine Herde.', 'Die Kasse ist voll. Orlo hat gefragt, wie voll. Merk dir das.'],
  ['c10_4', OR, 'Geschätzt. Ein schönes Wort, es kostet mich nur nichts.', 'Die Nomaden nennen dich jetzt beim Namen. Das tun sie sonst nie.'],
  ['c10_5', OR, 'Drei Kolosse an der Leine. Dann zeige ich dir die Akte.', 'Hier. Dünn, kalt, genau. Lies sie, bevor du sie weitergibst.'],
  // 11 Piratenzoll
  ['c11_1', ZA, 'Vierzig Überfälle, und du lebst noch. Meine Leute sind beleidigt.', 'Vierzig. Sie schimpfen nicht mehr, sie wetten auf dich.'],
  ['c11_2', KI, 'Abfangen ist Fangen spielen mit Rumpf. Ich liebe es.', 'Fünf Sonden abgefangen. Auf einer stand Zahns Revier mit Datum.'],
  ['c11_3', TA, 'Hinter dem Tor sind die Wale schneller und die Funkstille länger.', 'Der Sturmwal ist gefallen. In seinem Rachen steckte ein Peilsender.'],
  ['c11_4', ZA, 'Schlag erst mein Mutterschiff. Ich rede nur mit Siegern.', 'Zehn Wellen. Ich schulde dir ein Gespräch, und ich hasse Schulden.'],
  ['c11_5', ZA, 'Menschen sind schlimmer als Wale. Zeig mir, dass du das aushältst.', 'Fünf Kommandanten. Gut. Setz dich, Käptn.'],
  // 12 Der Preis des Lichts
  ['c12_1', IR, 'Ehre die Technik der Fahrer, und das Logbuch öffnet sich ein Stück weiter.', 'Der Kristall flackert. Er hat dich eben als Besatzung gezählt.'],
  ['c12_2', MA, 'Ein Lied, das viele singen, kann niemand stehlen.', 'Zwanzig Gesänge. Hörst du den Chor? Er wird größer.'],
  ['c12_3', TA, 'Jede Woche kehrt der Wal mit einer Strophe zurück. Ich sammle sie.', 'Viertausend Punkte, vier Strophen. Sie reimen sich nicht, aber sie passen.'],
  ['c12_4', MA, 'Der Rat hört auf den, der den Boden zittern lässt.', 'Elf. Der Kreis hat sich ein Stück zur Seite geschoben, für dich.'],
  ['c12_5', KI, 'Orlo funkt über den Subraum. Wer mithören will, braucht ein besseres Relais.', 'Das Relais steht. Es fängt Rauschen, und im Rauschen steckt Orlos Takt.'],
  // 13 Verrat in Helion
  ['c13_1', SA, 'Wenn sie wiederkommen, sollen sie sich dabei wehtun.', 'Hundert Dornen. Nachts klingt der Hang jetzt wie ein Igel.'],
  ['c13_2', MA, 'Wer nachts angegriffen wird, braucht jemanden, der wach ist.', 'Du warst wach. Die Herde hat es gesehen.'],
  ['c13_3', KI, 'Ich will nicht wissen, wer ihn bezahlt. Ich will wissen, wohin das Geld läuft.', 'Das Geld läuft in einen Hafen, den es nicht geben dürfte. Ich schicke dir die Koordinaten.'],
  ['c13_4', BR, 'Söldner fliegen sauber, solange sie bezahlt werden. Hör auf, sie zu bezahlen.', 'Zehn Söldner weniger. Wer sie angeheuert hat, zählt jetzt nach.'],
  ['c13_5', BR, 'Die Welt dreht sich weiter. Wir jagen, was wir brauchen.', 'Vierhundert Beutezüge. Orlos Stand ist leer, aber unsere Laderäume sind es nicht.'],
  // 14 Aschenwind
  ['c14_1', BR, 'Er kannte unser Lager. Also bauen wir Mauern, die ihn vergessen lassen.', 'Das Gitter hält. Es riecht nach frischem Eisen und nach Trotz.'],
  ['c14_2', OR, 'Fester Stand ist alles im Handel. Das hat man mir einmal beigebracht.', 'Fünfzehn Stufen Boden unter den Füßen. Orlo hätte das Rechnen geliebt.'],
  ['c14_3', TA, 'Neue Routen, ohne einen Umweg über Helion. Ich streiche jede Linie dort durch.', 'Hundertfünfzig Flüge. Die Karte kommt ohne ihn aus.'],
  ['c14_4', MA, 'Eine wachsende Kolonie ist ein Dorf. Dörfer vergisst man nicht so leicht.', 'Stufe acht. Die ersten Kinder dort kennen deinen Namen schon.'],
  ['c14_5', ZA, 'Nomaden vergeben nicht. Sie rechnen. Das ist beinahe dasselbe.', 'Verbündet. Es hält nicht aus Liebe, sondern aus Vernunft. Besser so.'],
  // 15 Zwei Lieder
  ['c15_1', IR, 'Mein Schiff flog mit einem Kern, der zuhört. Bau ihn, aber nicht blind.', 'Neun. Er summt in Moll. So klang meiner, bevor er versagte.'],
  ['c15_2', MA, 'Das Lied braucht viele Münder. Deiner ist einer davon.', 'Vierzig Gesänge. Selbst die Skeptiker summen mit, wenn sie glauben, niemand hört es.'],
  ['c15_3', YS, 'Zwei Fragmente der Ahnen. Du hältst mein Gedächtnis in der Hand.', 'Zwei Relikte, ganz. Sie wärmen die Hände und kühlen den Mut.'],
  ['c15_4', SA, 'Ob Lied oder Kern: Schilde schaden nie.', 'Zwanzig Stufen. Egal, welchen Weg du wählst, du kommst nicht nackt dort an.'],
  ['c15_5', KT, 'Hundert Stufen. Komm näher. Ich zähle schon deine Schritte.', 'Etage 100. Der Turm fragt nicht mehr. Er antwortet, und zwar dir.'],
  // 16 Ysmere
  ['c16_1', TA, 'Ysmeres Schwerkraft zieht an allem, was zu leicht ist.', 'Zwölf. Du stehst, wo andere abgetragen werden.'],
  ['c16_2', BR, 'Am Kristallsturz bringt ein Posten mehr als eine ganze Flotte. Wenn man ihn hält.', 'Drei Fäden. Das Netz hat jetzt eine Kante, die zieht.'],
  ['c16_3', ZA, 'Perlen sind Kinderkram. Gib her, ich zähle sie nur nach.', 'Zehn Perlen. Ich habe nur drei davon behalten. Wirklich.'],
  ['c16_4', SA, 'Der Riss und Ysmere singen in derselben Tonart. Das ist kein Zufall.', 'Tiefe 16. Unten klang es wie Eis, das atmet.'],
  ['c16_5', YS, 'Die Glaswale verteidigen etwas. Frag nicht, was. Geh vorsichtig.', 'Er hat nicht geschlagen. Er hat getragen, was du kaum halten konntest.'],
  // 17 Kaldrun
  ['c17_1', ZA, 'Der Turm wird heißer, je höher du kommst. In Kaldrun nennen sie das Aufstieg.', 'Etage 110. Ich habe vom Mutterschiff aus gewunken. Hast du es gesehen?'],
  ['c17_2', ZA, 'Ein Brecher ist ein Argument, drei sind ein Gespräch.', 'Drei. Das Gespräch kann beginnen.'],
  ['c17_3', KI, 'Das Netz hängt noch nicht, aber seine Fäden sind schon da.', 'Fünfzehn Fäden gekappt. Jeder davon endete in derselben Richtung: Nachtsaum.'],
  ['c17_4', BR, 'Wale mit Erz im Maul. Was für ein Tag zum Jagen.', 'Gefallen. Ich habe Funken in den Flossen gesehen. Unsere Flossen auch, beinahe.'],
  ['c17_5', ZA, 'Mein Bauch ist ein Labyrinth. Zeig, dass du den Weg kennst.', 'Fünfundzwanzig Wellen. Ich zeige dir die Pläne, die ich gar nicht habe.'],
  // 18 Die Ernte
  ['c18_1', IR, 'Fangen Sie unten an. Alles Wichtige liegt unten.', 'Tiefe 18. Genau dort steht das Protokoll. Es war nie verschlüsselt, nur vergessen.'],
  ['c18_2', TA, 'Je mehr Relikte du hältst, desto mehr Zeilen des Protokolls ergeben Sinn.', 'Drei Relikte. Die dritte Zeile ist ein Eingeständnis.'],
  ['c18_3', TA, 'Es ist wie Atmen. Es klappt nur, wenn man nicht nachdenkt.', 'Sechzig Gesänge. Man hört deinen Ton im Chor, auch wenn man ihn nicht sucht.'],
  ['c18_4', KI, 'Wer die Sichel finden will, muss sie sehen, bevor sie ihn sieht.', 'Dreihundertfünfzig Flüge. Ich sehe sie. Sie sieht uns noch nicht.'],
  ['c18_5', VH, 'Weck mich nicht. Noch nicht. Aber klopf an, damit ich weiß, dass du da bist.', 'Das war ein gutes Klopfen. Ich erinnere mich an dich.'],
  // 19 Hael Verrans Schweigen
  ['c19_1', HV, 'Wer festen Boden hat, kann dem Sturm trotzen. Das lehrte ich dich.', 'Gut gebaut. Lern auch, was Boden kostet.'],
  ['c19_2', TA, 'In deinen Genen steht, was Verran dir sagen wollte und nicht konnte.', 'Zweihundert Stufen. Die Zeile über ihn endet mitten im Satz.'],
  ['c19_3', YS, 'Dein Relikt klingt dichter. Verran verstummt bei dem Ton.', 'Zwei auf Stufe drei. Er hat die Hände vors Gesicht gelegt.'],
  ['c19_4', BR, 'Seine Frachter fliegen nachts. Wer sie fangen will, muss wach sein.', 'Zwanzig Frachter. Leer, bis auf Kisten ohne Absender.'],
  ['c19_5', MA, 'Nicht alle, die ihn decken, tragen Wal-Flaggen. Such sie.', 'Zwanzig Kommandanten. Einer sagte: Frag Verran, was er Kor’thal versprochen hat.'],
  // 20 Das Gericht der Herden
  ['c20_1', MA, 'Im Kreis spricht, wer schwer genug ist, nicht davongetragen zu werden.', 'Dreizehn. Die Herde macht dir Platz. Nutze ihn.'],
  ['c20_2', MA, 'Gerechtigkeit ist teuer. Aber die Herde zahlt sie, wenn du sie führst.', 'Die Kasse ist gefüllt. Niemand sagt, es sei für den Prozess. Alle wissen es.'],
  ['c20_3', TA, 'Vier Dörfer, vier Zeugen. Sie haben nichts gesehen, aber sie hören.', 'Vier Kolonien. Das Archiv der Herde hat jetzt Fenster in alle Richtungen.'],
  ['c20_4', MA, 'Beweise sind gut. Beweise mit Panzer sind besser.', 'Der Wal der Zeugen ist gefallen. Der Kreis nickt, ohne dass jemand es sagt.'],
  ['c20_5', HV, 'Der Turm vergisst keinen Namen. Meinen auch nicht.', 'Etage 120. Mein Name steht dort. Schreib daneben, was du für richtig hältst.'],
  // 21 Der Schlafende
  ['c21_1', SA, 'Unter Tiefe zwanzig wird es leise, so leise, dass man seinen Puls hört.', 'Tiefe 20. Dein Puls und der Takt unter dir sind jetzt derselbe.'],
  ['c21_2', VH, 'Die Gezeiten sind mein Atem. Wer sie hält, hält mich.', 'Zwei Monate Gold. Mein Atem geht ruhiger. Danke.'],
  ['c21_3', TA, 'Der Wochenwal singt Vhaals Strophen, ohne zu wissen, wessen Lied er trägt.', 'Fünfzehntausend. Die Strophe endet mit einem Gähnen. Er schläft nicht mehr tief.'],
  ['c21_4', BR, 'Tausend Siege. Ich habe mitgezählt, weil niemand sonst es tut.', 'Tausend. Ich lade dich zum Essen ein. Ich koche nicht, aber ich lade ein.'],
  ['c21_5', VH, 'Hinter mir ziehen Wale, die so alt sind wie mein Traum. Weck sie nicht alle.', 'Du bist durch sie hindurchgeschwommen. Ich habe es im Schlaf gespürt.'],
  // 22 Kor’thals Hunger
  ['c22_1', KT, 'Schwer. Alles ist schwer. Trag nur, was du tragen kannst.', 'Etage 125. Du trägst mehr, als du denkst. Das merkt der Turm zuerst.'],
  ['c22_2', TA, 'Dein Genom soll einen Hunger ertragen, der nicht deiner ist.', 'Zweihundertfünfzig Stufen. Es summt in einer Tonart, die du nicht gewählt hast.'],
  ['c22_3', SA, 'Wer den Riss gemeinsam betritt, kommt gemeinsam wieder heraus.', 'Das Echo hat gehalten. Ich bin stolz auf die Herde. Sag ihr das nicht.'],
  ['c22_4', YS, 'Vier Stimmen des Liedes. Das fünfte hat Kor’thal gegessen.', 'Vier Relikte. Hörst du die Lücke? Das ist sein Hunger.'],
  ['c22_5', KT, 'Berühr mich. Einmal. Dann weißt du, was ich trage.', 'Es war nicht Hass, den du gefühlt hast. Es war Müdigkeit.'],
  // 23 Nachtsaum
  ['c23_1', MA, 'Wer nach Nachtsaum fliegt, muss wissen, wie Menschen kämpfen. Übe.', 'Fünfunddreißig Kommandanten. Gut. Das reicht für einen Kriegsrat.'],
  ['c23_2', SA, 'Lagen. Mehr Lagen. Und eine Lage Dornen darüber.', 'Dreißig Stufen. Wenn du das nicht überlebst, überlebt es keiner.'],
  ['c23_3', ZA, 'Sechs Brecher machen aus einem Gespräch eine Debatte.', 'Sechs. Ich will sie nicht nur sehen, ich will sie hören.'],
  ['c23_4', KI, 'Ihre Späher fliegen unter Tarnung. Ich mag Tarnung. Ich mag Wegfliegen mehr.', 'Dreißig Späher. Sie haben alle dasselbe Zeichen: ein Netz, offen wie eine Hand.'],
  ['c23_5', SA, 'Das Echo im Turm zählt Schiffe. Es zählt zu viele.', 'Etage 135. Ich habe mitgezählt. Es sind genau so viele wie am Nachtsaum.'],
  // 24 Die Eisenzeit der Herden
  ['c24_1', MA, 'Ein schweres Herz trägt eine ganze Herde. Mach es schwer.', 'Vierzehn. Das Herz schlägt für alle, nicht nur für dich.'],
  ['c24_2', MA, 'Es gibt keinen besseren Schild. Er muss nur auch halten.', 'Acht. Er hält. Ich habe selbst dagegen geklopft.'],
  ['c24_3', IR, 'Der Kern wartet auf diesen Tag. Gib ihm einen Grund zu leuchten.', 'Zwölf. Er klingt jetzt wie meiner an dem Tag, an dem ich zum ersten Mal ablegte.'],
  ['c24_4', BR, 'Für Leviathane braucht es Höhlen, nicht Hangars. Der Fels macht es.', 'Acht Stufen. Die Höhlen sind tief. Ich verlaufe mich darin gern.'],
  ['c24_5', MA, 'Alles kostet. Am Ende zahlt die Herde, und gemeinsam geht es leichter.', 'Bezahlt. Mehr haben wir nicht. Wir brauchen auch nicht mehr.'],
  // 25 Der Schwur der Piraten
  ['c25_1', ZA, 'Zeig mir, dass du nicht aufgibst. Dann schwöre ich.', 'Fünfzig Wellen. Du gibst nicht auf. Das nervt mich zutiefst.'],
  ['c25_2', ZA, 'Hundert Überfälle. Das hat noch keiner geschafft. Ich beleidige dich damit.', 'Hundert. Ich ziehe den Hut, und ich trage keinen.'],
  ['c25_3', KI, 'In Orruns Wirbel verlieren Wale ihre eigenen Schatten. Pass auf deinen auf.', 'Dein Schatten ist noch da. Meiner war kurz weg.'],
  ['c25_4', MA, 'Fünf Relikte, ein Chor. Ich habe so etwas nie gehört.', 'Alle fünf. Zahn hat geweint. Sag ihr nie, dass ich es gesehen habe.'],
  ['c25_5', ZA, 'Ein Schwur braucht etwas, das bleibt. Relikte bleiben.', 'Vier. Ich schwöre. Jetzt halt den Mund und lass mich feierlich sein.'],
  // 26 Die Wiege
  ['c26_1', YS, 'Du hörst, was ich höre. Gut. Steig weiter.', 'Tiefe 22. Ich öffne dir die Tür. Geh leise.'],
  ['c26_2', BR, 'Alle Posten voll, und das System hält dich. Das habe ich noch nie gesehen.', 'Dreißig Stufen. Wenn das Netz fällt, fällt es auf uns alle.'],
  ['c26_3', MA, 'Eine volle Kolonie ist ein kleiner Koloss mit eigener Stimme.', 'Stufe zwölf. Sie singt dir zu, wenn du vorbeifliegst.'],
  ['c26_4', TA, 'Was dem Genom jetzt fehlt, lässt sich nicht erforschen.', 'Dreihundert Stufen. Die letzte Zeile ist leer. Sie ist für etwas anderes bestimmt.'],
  ['c26_5', YS, 'Letzte Prüfung. Ich schlage, wie ich es gelernt habe.', 'Hundertachtzig Schläge. Du bist kein Gast mehr in meiner Wiege.'],
  // 27 Der Pakt
  ['c27_1', KT, 'Ich atme im Takt der Gezeiten. Wer verhandeln will, atmet mit.', 'Vier Monate. Wir atmen jetzt gemeinsam. Das ist selten.'],
  ['c27_2', HV, 'Der Turm stellt dir eine letzte Frage: Wer bist du, wenn niemand zusieht?', 'Etage 150. Ich weiß die Antwort. Du weißt sie auch.'],
  ['c27_3', TA, 'Der Wochenwal singt jetzt die Strophe, die zu Kor’thals Takt gehört.', 'Dreißigtausend. Die Strophe passt, als hätte sie nur auf uns gewartet.'],
  ['c27_4', YS, 'Auch im Pakt bleibt Respekt. Zeig, dass du zuschlagen könntest.', 'Zweihundert Schläge. Genug. Ich höre dir jetzt zu.'],
  ['c27_5', MA, 'Der Pakt wird nicht gesprochen. Er wird gesungen, hundertfünfzig Mal.', 'Hundertfünfzig. Es ist laut in der Wiege. Das ist ein gutes Zeichen.'],
  // 28 Die Ernteflotte
  ['c28_1', BR, 'Sechzehnhundert Siege. Das ist erst der Anfang. Nimm es als Trost.', 'Sechzehnhundert. Karn wird es hören, wenn er zuhört.'],
  ['c28_2', KI, 'Hinter Kaldrun liegen Wale, die selbst Piraten meiden.', 'Du nicht. Ich merke es mir.'],
  ['c28_3', KI, 'Jede abgefangene Sonde ist ein Loch im Netz.', 'Vierzig Löcher. Das Netz sieht aus wie ein Kinderstrumpf.'],
  ['c28_4', ZA, 'Meine Mannschaft kämpft an deiner Seite, solange du bezahlst, wie es sich gehört.', 'Siebzig Wellen. Die Mannschaft hat deinen Namen auf die Bordwand gemalt.'],
  ['c28_5', VH, 'Wir kämpfen mit. Es ist lange her.', 'Zweihundertfünfzig Schläge. Wir haben auch ein paar eigene gesetzt.'],
  // 29 Das letzte Lied
  ['c29_1', IR, 'Auf Stufe fünf klingen die Relikte, als wären sie nie verstummt.', 'Drei auf fünf. Der Kristall im Wrack singt mit. Es ist das erste Mal seit Jahren.'],
  ['c29_2', TA, 'Die tiefste Strophe steht ganz unten. Wer sie singen will, muss sie erst hören.', 'Tiefe 25. Ich habe sie aufgeschrieben. Es sind nur drei Wörter.'],
  ['c29_3', TA, 'Der Wochenwal singt den Refrain. Er braucht dich, um ihn zu beenden.', 'Fünfzigtausend. Der Refrain ist fertig. Er endet mit einem Atemzug.'],
  ['c29_4', OR, 'Ein Lied wie dieses kostet. Das habe ich nie bestritten. Komm, ich zeige dir den Preis.', 'Fünfhundert Geschäfte. Wir sind quitt. Fast.'],
  ['c29_5', YS, 'Am Rand der Welt wartet ein Wal, der nur auf dich gewartet hat.', 'Er hat dich erkannt. Das ist mehr, als die meisten schaffen.'],
  // 30 Der neue Uralte
  ['c30_1', MA, 'Ein Uralter muss tragen können. Auch sich selbst.', 'Fünfzehn. Ich habe dich schlüpfen sehen. Ich sage das nur einmal.'],
  ['c30_2', HV, 'Der Turm lässt dich passieren, weil er dich schon kennt.', 'Etage 160. Hinter dir steht niemand mehr. Vor dir auch nicht.'],
  ['c30_3', YS, 'Ganz unten, hinter der Wiege, liegt der Anfang. Ich habe ihn offengelassen.', 'Tiefe 26. Du siehst, wo wir herkommen. Behalte es.'],
  ['c30_4', TA, 'Jede Note, die ich je aufgeschrieben habe, steht in deinem Genom.', 'Dreihundertvierzig. Sie klingen zusammen. Ich weine nicht. Ich habe nur Staub im Auge.'],
  ['c30_5', SA, 'Mehr Panzer gibt es nicht. Ich habe nachgesehen.', 'Vierzig Stufen. Das war meine ganze Kunst. Sie gehört dir.'],
  ['c30_6', KT, 'Wir lassen uns ein letztes Mal herausfordern. Dann hören wir zu.', 'Dreihundert. Jetzt singen wir. Du auch.'],
]

export const MISSION_TALK: Record<string, MissionTalk> = Object.fromEntries(rows.map(([id, who, active, done]) => [id, { who, active, done }]))
/** Zeile der Figur zu einer Mission (laufend oder erfüllt), oder null, wenn die Mission keine hat (Kapitel 1–7). */
export const missionTalk = (id: string, done: boolean): { who: string; line: string } | null => {
  const t = MISSION_TALK[id]
  return t ? { who: t.who, line: done ? t.done : t.active } : null
}
