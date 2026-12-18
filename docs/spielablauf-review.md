# Spielablauf-Review: von der Anmeldung bis zum Top-Spieler
Stand: 18.12.2026. Grundlage: Quellcode, Tests und die echten Spielstände aus der Live-Datenbank (nur lesend). Es gibt zwei echte Konten: Muggy (Kolossherz 11, Top-Stand) und Cpt Mama (Kolossherz 2, Einsteiger). Die Datenbank wurde nur gelesen, außer dem Löschen von 38 verwaisten Testkonten (siehe unten).

## 1. Was die Daten zeigen
### Einsteigerkonto (Cpt Mama)
- Eingeloggt zuletzt am 15.12. Einweisung e1 bis e5 geschafft (Erzbohrer, Kristallsieb, Plasmazapfer, Brutwerft, 15 Schwarmjäger), 17 Jäger vorhanden, **eine** Schlacht, **keine** gewonnene.
- Sie bleibt also genau an Einweisung **e6 „Erster Raubzug“** stehen: „Grauen Koloss auf der Karte anklicken, Angriff starten“. Der Hinweis sagte nur, sie solle die Karte benutzen. Auf der Karte gibt es viele Punkte, und welcher Wal der richtige ist, steht nirgends.
- Rohstoffe liegen auf dem Lagerlimit von 5.000 (Lager Stufe 0). Das Lager kommt erst in der letzten Einweisungsmission (e10).
- **Folge:** Wer nach dem Aufbau nicht weiß, wohin, hört auf. Das ist der gefährlichste Punkt im ganzen Spiel.
### Top-Konto (Muggy)
- Kolossherz 11, alle 21 Story-Missionen und fast alle freien Missionen abgeschlossen, Leerenturm Etage 51, Wal-Stufe 16 besiegt, 1.041 Jäger, 33 Leviathane, 599 Rochen.
- Die erste Prüfung im Tauchgang war nach 3 Minuten vorbei: 3, 4 und 4 Runden pro Akt. Sein Stärkefaktor lag am Deckel (1,4), der Gegner war viel zu schwach.
- **Folge:** Spieler am oberen Ende haben keine Ziele mehr (Missionen leer), und neue Inhalte müssen mit der Flottenstärke mitwachsen.

## 2. Was ich geändert habe (v0.69)
1. **Erster Raubzug führt zum Ziel.** Tippt man die Mission an, fährt die Karte zum nächsten wilden Wal der richtigen Stufe und wählt ihn aus. Der Angriff-Knopf erscheint direkt. Das gilt auch für spätere Wal-Missionen mit demselben Muster.
2. **Tauchgänge in drei Stufen** (Normal 3 Akte, Heldenhaft 5 Akte, Mythisch 6 Akte). Die Stufe wird passend zur Flotte empfohlen. Der Stärkedeckel liegt jetzt bei 2,0, die Gegner wachsen mit. Neue Mechaniken: Regeneration und Doppelschlag. Fähigkeiten laden sich bei langen Tauchgängen wieder auf. Heldenhaft verlangt Kolossherz 6 und die bestandene Prüfung, Mythisch Kolossherz 9 und Heldenhaft.
3. **Neue Missionsreihe „Kapitel 6 · Der Riss“** (Berufung wählen, Prüfung, Heldenhaft, Mythisch). Sie ist fertig, aber noch unsichtbar (Schalter `DIVE_PUBLIC` in `src/shared/quests.ts`), bis die Tauchgänge für alle öffnen.
4. **Neue Titel:** Tiefenläufer, Tiefenmeister, Herr der Tiefe.
5. **Hinweis „Lager voll“** ist jetzt eine Zeile statt eines dreizeiligen roten Kastens. Die Erklärung steht im Tooltip.
6. **Waisen-Testkonten bereinigt:** Der Live-Check hatte 38 Testkonten angelegt, deren Spielstände blieben stehen (Ranglisten-Rauschen). Sie sind gelöscht. Der Live-Check löscht jetzt zuerst den Spielstand.
7. **Handy:** Obere Leiste passt mit Angriffsalarm (360 px und schmaler), Missionsfenster liegt über dem unteren Fenster.

## 3. Der Ablauf Schritt für Schritt (Beurteilung)
| Phase | Ablauf | Urteil |
|---|---|---|
| Registrieren | E-Mail, Passwort, Einwilligung, Name, Koloss wählen | Klar. Rechtliches ist verlinkt. |
| Erste 10 Minuten | Einweisung e1 bis e5: Bauzeiten 1 bis 6 Minuten, Belohnungen in kleinen Schritten | Gut, kurz und sichtbar. |
| Erster Raubzug (e6) | War der Abbruchpunkt | Jetzt geführt (siehe oben). |
| Genom und Herde (e7 bis e9) | Kolossherz 2, Genlabor, erstes Gen, Herde oder 3 Raubzüge | Logisch. „Einzelgänger oder Herde“ ist eine echte Entscheidung. |
| Vorräte (e10) | Frachtgewölbe | Kommt zu spät. Wer lange nicht spielt, stößt vorher ans Limit. Vorschlag: Lager schon nach e5 anbieten (nicht gemacht, weil es gespeicherte Fortschritte verschiebt). |
| Story Kapitel 2 bis 5 | Spähen, Expeditionen, Nomaden, Piraten, Uralte, Herde, Technik-Gebäude, Vorrh-12 | Sehr gut aufeinander aufgebaut. Jede Mission führt zu einer neuen Spielfunktion. |
| Mittelfeld | Wilde Wale Stufe 1 bis 20, Leerenturm, Kommandanten, Außenposten | Viel Inhalt, aber wenig Führung: Nach Kapitel 5 gibt es keine Hauptreihe mehr. Kapitel 6 (Der Riss) füllt das, sobald es öffentlich ist. |
| Oberes Ende | Wiedergeburt ab Kolossherz 15, Ranglisten, Mythisch-Tauchgang | Ziele fehlten. Mythisch und die Titel geben jetzt eines. |

## 4. Offene Punkte und Empfehlungen
1. **Lager früher einführen** (nach e5) oder das Startlimit auf 8.000 anheben. Entscheidung offen.
2. **Benachrichtigungen:** Wer 3 Tage nicht kommt, bekommt nichts. Der Push-Dienst ist vorhanden, aber nur bei Angriffen und Bauende aktiv. Vorschlag: eine sanfte Erinnerung nach 24 Stunden Pause („Dein Wal wartet“), einmal, nicht öfter.
3. **Missionen für das Endspiel:** Wöchentliche Herausforderungen existieren. Es fehlt eine Reihe über Kapitel 6 hinaus (Saison-Ziele). Sinnvoll erst, wenn sich zeigt, wie Spieler die Tauchgänge nutzen.
4. **Handy:** Die obere Leiste hat bis zu acht Elemente. Bei jeder neuen Funktion droht Überlauf. Der UI-Test prüft das jetzt bei 390, 360 und 320 px.
5. **Datenbank-Pflege:** Berichte werden nach einigen Tagen gelöscht. Das ist gewollt. Für Balancing-Auswertungen wäre ein kleiner, anonymer Zähler sinnvoll (Siege, Niederlagen je Wal-Stufe), ohne Berichtstexte. Nicht gebaut.
6. **App Check:** Die Web-App ist in der Firebase-Konsole noch nicht registriert (Fehler „App not registered“). Erst danach ist die Überprüfung wirksam.
