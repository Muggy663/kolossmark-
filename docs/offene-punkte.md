# Offene Punkte und Wünsche (Stand 20.12.2026)
## Erledigt seit dem 19.12.
- v0.73: Die App holt neue Versionen selbst (`version.json`), Flottenslots gegen Chronit, Flotten auf der Karte antippbar, Drohnen auf fremde Flotten, neue Biotürme in der 3D-Kampfansicht, Stadt mit Adern und Sporenpflanzen.
- v0.74: Flotten im freien All parken (Anker-Knopf), Trümmer neben Kolossen antippbar, Walhaut mit Furchen und Adern, Wiederverbinden nach dem Standby (ab 10 Minuten lädt die App frisch).
- v0.75: Wochenwal (ein Wal pro Woche mit eigener Regel, Abwehr nach dem eigenen Kolossherz, drei Kämpfe am Tag, Wertung in Prozent zerstörter Abwehr, Chronit für die Besten). Sonne und Asteroidengürtel antippbar mit Erklärung.
- v0.76: Wochenwal-Knopf auf der Karte, Karriere „Wochenwal“, runde organische Bauplätze, Wal mit größeren Flossen und Stirnkämmen.
- App Check wird erzwungen (20.12.): Firestore und alle Functions. Der Live-Check nutzt einen Debug-Token aus `.env.livecheck` (nicht im Git). Zurückschalten bei Problemen: `node test-output/acenforce.cjs firestore UNENFORCED` und in `functions/src/index.ts` `enforceAppCheck` auf `false`.
## Erledigt seit dem 17.12.
- Kampfanzeige, Minispiele und Leerenturm in 3D, Startseiten-Galerie, neue Ranglisten, Berufungen (Wechsel gegen 30 Chronit), Handy-Leiste mit Angriffsalarm.
- Tauchgänge (Test): Engine, Server, Oberfläche, Riss-Tiefen, Riss auf der Karte, Kapitel 6 der Story (unsichtbar bis `DIVE_PUBLIC`).
- Geführter erster Raubzug, Lager in der Einweisung vor dem ersten Raubzug, sanfte Rückkehr-Erinnerung (Push, einmal je Abwesenheit).
## Nächste Schritte
1. **Spieltest der Tauchgänge** durch Marcel (Admin, darf schon tauchen). Cpt Mama hat erst Kolossherz 2, Tauchgänge gibt es ab Kolossherz 4 mit Berufung. Danach entscheiden, wann `DIVE_PUBLIC` auf `true` geht.
2. Montag 21.12. nach 01:30 Uhr: erste Wochenwal-Abrechnung prüfen (Ticker-Meldung, Chronit gutgeschrieben, `paid: true` im Dokument `world/seraph7/weekly/<woche>`). Stärke des Wochenwals nach der ersten Woche nachziehen.
3. In den ersten Tagen beobachten, ob jemand wegen App Check nicht mehr spielen kann (Meldungen „Unauthenticated“).
4. Weitere Ideen: Endspiel-Missionen nach Kapitel 6, Gruppen-Tauchgänge mit echten Spielern, Walzeichen als Beute (siehe `docs/konzept-tauchgaenge.md`).
## Noch zu erledigen von Marcel
- AVV bei Google und Vercel abschließen (Google: Datenverarbeitungsbedingungen in der Firebase-Konsole annehmen, Vercel: DPA online).
- Rechtstexte durchlesen. Die PLZ 37574 ist bestätigt.
- Budget-Alarm ist eingerichtet.
