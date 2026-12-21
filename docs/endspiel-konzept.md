# Endspiel und Langzeit-Missionen: nach oben offen denken
Stand: 19.12.2026. Anlass: Ein Konto hat nach 6 Tagen mit unregelmäßigem Spielen Kolossherz 11, Leerenturm 51, Wal-Stufe 16 und fast alle Missionen erledigt. Wer das Spiel gezielt sucht, ist schneller. Das Spiel darf deshalb nicht bei einem festen Endpunkt enden. Regel für alles Neue: **Ziele wachsen exponentiell, Belohnungen wachsen mit, und es gibt immer eine nächste Stufe.**

## 1. Grundsätze
1. **Einstieg einfach, Mitte Freude, Ende fordernd.** Die ersten zehn Minuten sind geführt. Danach öffnet sich das Spiel in Schritten. Das Endspiel soll auch sehr starke Spieler Tage kosten.
2. **Kein harter Deckel.** Wo eine Zahl feststeht (20 Wal-Stufen, 30 Kolossherzen, 4 Uralte), braucht es einen Mechanismus, der darüber hinaus weiterführt.
3. **Gegner passen sich an.** Im Riss wächst der Gegner mit der Flottenstärke des Spielers. Stärke lohnt sich trotzdem (Exponent 0,8), und die Tiefe bleibt eine echte Herausforderung.
4. **Belohnungen führen zu mehr Fortschritt.** Tiefenmarken sind nötig, um das Kolossherz ab Stufe 8 weiter auszubauen. Der Riss ist damit der Weg zu mehr Herzen und kein Nebenspiel.
5. **Nichts davon ist Pay-to-win.** Chronit bleibt Zeitwährung und kauft keine Marken, Tiefen oder Missionen.

## 2. Was jetzt gebaut ist (v0.70)
### Karrieren (Missionen ohne Ende)
15 Reihen: Raubzüge, Kommandanten, Uralte, Wal-Stufe, Leerenturm, Riss-Tiefe, Kolossherz, Flottenwert, Bauwerke, Genom, Expeditionen, Spionage, Handel, Herdenschatz, Wiedergeburt. Jede Stufe verlangt mehr als die vorige (meist mal 2 bis 3). Beispiel Raubzüge: 10, 21, 44, 93, 195, 410 … über 680.000 bei Stufe 16. Die Reihen laufen so lange, wie jemand spielt.
- **Belohnung:** Rohstoffe wachsen mit dem Ausbau des Spielers und mal 1,4 je Stufe, dazu Chronit (4 + 3 je Stufe) und bei Wal-Stufe, Turm, Riss und Wiedergeburt Tiefenmarken.
- **Wo:** im Missionsfenster unter „Karrieren“. Fertige Stufen zählen im „bereit“-Zähler mit.
- **Server:** `claimCareer` prüft Fortschritt und Stufe selbst. Jede Stufe nur einmal.
### Der Riss ohne Ende
- Man wählt die **Tiefe**, höchstens eine über der besten bestandenen. Tiefe 1 ist die Prüfung.
- Tiefe 1 und 2 haben 3 Akte, danach alle zwei Tiefen einen mehr, höchstens 8. Neue Mechaniken mit der Tiefe (Doppelschlag ab 3, Regeneration ab 8, Panzer ab 12).
- Der Gegner skaliert mit der Flotte des Spielers. Die Simulation zeigt: Der Autopilot schafft etwa Tiefe 6 bis 7, gutes Spiel eine bis zwei mehr, Tiefe 14 niemand.
- **Belohnung:** Tiefenmarken (8 + 4 je Tiefe), beim ersten Erreichen einer neuen Bestleistung Chronit und Titel (Tiefe 1, 5, 10).
### Kolossherz kostet ab Stufe 8 Tiefenmarken
`25 · (Stufe − 6)^1,6`: Stufe 8: 76, Stufe 9: 145, Stufe 10: 230, Stufe 12: 440, Stufe 15: 840, Stufe 20: 1.700, Stufe 30: 4.000. Im Riss gibt eine Tiefe 7 etwa 36 Marken, zwei Tauchgänge am Tag also gut 70. Stufe 10 dauert damit rund drei Tage, Stufe 15 rund zwei Wochen. Wer tiefer taucht, verdient mehr. Dadurch ist das Kolossherz im Endspiel an den Riss gebunden. Die Sperre gilt nur für Testkonten, bis `DIVE_PUBLIC` auf `true` steht.
### Spielerstärke
Der Stärkefaktor ist bis 3 begrenzt (vorher 1,4), damit sehr große Flotten im Riss spürbar mehr bewirken.

## 3. Nächste Schritte (nach Priorität)
1. **Wal-Ringe (Endlos-Wale): gebaut in v0.71.** Wer Stufe 20 besiegt hat, öffnet den nächsten Ring. Dieselben Wale zeigen dann die Stufen 21 bis 40, danach 41 bis 60 und so weiter ohne Ende. Der Ring ergibt sich aus den Siegen (Schlüssel „r1:id“ in `wildWins`), es gibt kein eigenes Feld. Stärke: Jede Stufe über 20 macht die Wale um den Faktor 1,5 stärker (Stufe 40: etwa 3.300-fach, Stufe 60: etwa 11 Millionen-fach), die Beute wächst um 1,3 je Stufe. Die Zusammensetzung bleibt die der Stufe 20, die Wucht kommt über Hülle und Angriff der Verteidigung, damit die Kampfsimulation nicht größer wird (etwa 1,4 Sekunden je Kampf). Erste Siege je Stufe zahlen weiter Chronit und Splitter, die Karriere „Wal-Stufe“ geht mit. Zähmen bleibt an die Grundstufe gebunden.
2. **Mehr Gegner.** **Elite-Wale: gebaut in v0.72.** Jeden Tag sind sechs wilde Wale Elite (Stern auf der Karte): Gepanzert, Rasend, Schildwall oder Hortwächter. Sie sind zäher oder wütender, zahlen 2,5- bis 4-fache Beute und lassen mit 90 % ein Relikt-Fragment fallen. Die Auswahl ergibt sich aus Wal und Tag (kein Speicher), alle Spieler sehen dieselben. Noch offen: wechselnde Wochenbosse mit Rangliste und weitere Uralte jenseits von Vorrh-12 (neue Systeme).
3. **Mehr Systeme.** Ein drittes und viertes System mit eigenen Walen, Gürteln und Händlern. Das ist der größte Posten (Weltgenerierung, Karte, Reise). Es lohnt sich erst, wenn die Ringe gespielt werden.
4. **Kolossherz über 30 / mehrere Wiedergeburts-Stufen.** Wiedergeburt gibt heute einen Produktionsbonus. Ein zweiter Bonus (z. B. Marken-Rabatt oder neue Berufungs-Fähigkeit) macht sie zu einer echten Endspiel-Schleife.
5. **Saison-Missionen.** Alle vier Wochen ein Thema mit eigener Rangliste und kosmetischen Belohnungen.
6. **Gruppen-Risse.** Mit echten Spielern, Walzeichen als Beute (siehe `docs/konzept-tauchgaenge.md`).

## 4. Wie wir das messen
- Anteil der Spieler je Karriere-Stufe (aus den Spielständen, ohne Zusatz-Tracking). Wenn die ersten fünf Stufen von fast allen in der ersten Woche erreicht werden, sind sie richtig. Stufe 10 und höher soll Wochen dauern.
- Bester Riss-Tiefenwert je Kolossherz. Er soll nicht flach bleiben, sondern mit dem Ausbau steigen.
- Tage bis Kolossherz 15, 20 und 25. Mit der Marken-Sperre sollen sie klar länger dauern als heute.

## 5. Saison (gebaut in v0.80, 21.12.2026)

Das Endspiel ab Kolossherz 8 ist eine **monatliche Saison**: ein Thema, fünf Ziele, je drei Stufen (Bronze, Silber, Gold) und eine Monatswertung.

- **Was zählt:** nur, was im laufenden Monat dazukommt. Beim ersten Besuch im Monat merkt sich der Server den Stand der Statistik (`players/{uid}.seasonSnap`), der Fortschritt ist der Unterschied dazu. So braucht es keine neuen Zähler.
- **Belohnung je Stufe:** Chronit 15/30/60, Tiefenmarken 10/25/50, Rohstoffe 1/2/4 Tagesbelohnungen (wachsen mit dem Ausbau). Dazu Wertungspunkte 1/2/3.
- **Monatswertung:** `world/seraph7/season/<monat>`. Am Ersten um 02:15 Uhr zahlt `seasonPayout` Platz 1 bis 3 aus (60/40/25 Chronit) und meldet den Sieger im Ticker. Wer alle Ziele auf Gold bringt, bekommt den Titel „Held der Saison“.
- **Themen:** Jagdmond (Raubzüge, Uralte, Mutterschiff, Wochenwal, Turm), Tiefenmond (Tauchgänge, Tiefen, Expeditionen, Vorrh-12, Piraten), Bündnismond (Verstärkung, Herdenschatz, Handel, Spionage, Kommandanten). Ohne eigenen Eintrag wechseln sie sich monatlich ab.

### Monatliche Pflege (eine Datei: `src/shared/season.ts`)
1. **Werte ansehen:** In der Firebase-Konsole `world/seraph7/season/<monat>` öffnen. Viele Spieler mit 20+ Punkten in der ersten Woche: Ziele zu leicht. Kaum Bronze nach drei Wochen: zu schwer.
2. **Schwierigkeit:** `SEASON_SCALE['s2027-02'] = 1.5` hebt alle Ziele des Monats um 50 %. Für viele Spieler im Endspiel eher höher, bei wenigen eher niedriger.
3. **Eigenes Thema:** `SEASONS['s2027-02'] = { name, lore, goals: [...] }` ergänzen. Mögliche Zähler stehen in `SeasonStat` (alles aus `players.stats`).
4. **Belohnungen** stehen in `SEASON_CHRONIT`, `SEASON_MARKEN`, `SEASON_RES`, die Monatspreise in `SEASON_PRIZES`.
5. Testen (`npx vitest run`, `npm run e2e`), Changelog-Eintrag, ausliefern. Die Änderung gilt sofort für den laufenden Monat; schon eingelöste Stufen bleiben.

Dezember 2026 ist als Beispiel gesetzt: Tiefenmond mit halben Zielen, weil die Saison am 21. beginnt.
