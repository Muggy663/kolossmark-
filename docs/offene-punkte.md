# Offene Punkte und Wünsche (Stand 20.12.2026)
## Erledigt seit dem 19.12.
- v0.73: Die App holt neue Versionen selbst (`version.json`), Flottenslots gegen Chronit, Flotten auf der Karte antippbar, Drohnen auf fremde Flotten, neue Biotürme in der 3D-Kampfansicht, Stadt mit Adern und Sporenpflanzen.
- v0.74: Flotten im freien All parken (Anker-Knopf), Trümmer neben Kolossen antippbar, Walhaut mit Furchen und Adern, Wiederverbinden nach dem Standby (ab 10 Minuten lädt die App frisch).
- v0.75: Wochenwal (ein Wal pro Woche mit eigener Regel, Abwehr nach dem eigenen Kolossherz, drei Kämpfe am Tag, Wertung in Prozent zerstörter Abwehr, Chronit für die Besten). Sonne und Asteroidengürtel antippbar mit Erklärung.
## Erledigt seit dem 17.12.
- Kampfanzeige, Minispiele und Leerenturm in 3D, Startseiten-Galerie, neue Ranglisten, Berufungen (Wechsel gegen 30 Chronit), Handy-Leiste mit Angriffsalarm.
- Tauchgänge (Test): Engine, Server, Oberfläche, Riss-Tiefen, Riss auf der Karte, Kapitel 6 der Story (unsichtbar bis `DIVE_PUBLIC`).
- Geführter erster Raubzug, Lager in der Einweisung vor dem ersten Raubzug, sanfte Rückkehr-Erinnerung (Push, einmal je Abwesenheit).
- App Check mit reCAPTCHA Enterprise („Fraud Defense“) ist angebunden. Beobachtungsphase läuft.
- Verwaiste Testkonten gelöscht, Live-Check räumt jetzt selbst auf.
## Nächste Schritte
1. **Spieltest der Tauchgänge** durch Marcel und seine Frau (Testkonto im Admin-Fenster freischalten). Danach Balance nachziehen.
2. Entscheidung, wann `DIVE_PUBLIC` auf `true` geht (macht Tauchgänge, den Riss und Kapitel 6 für alle sichtbar). Dann auch Menüeintrag und Riss für alle zeigen (`diveShown` in `src/App.vue`).
3. App Check nach 2 bis 3 Tagen auswerten, dann zuerst Firestore erzwingen, später die Functions (`enforceAppCheck`). Für den Live-Check ein Debug-Token anlegen.
4. Wochenwal nach der ersten Woche auswerten: Sind 3 Kämpfe am Tag richtig? Ist die Abwehr (×1,3 je Kolossherz) zu stark oder zu schwach?
5. Wal in der Stadtansicht: neue Körperform in Blender (bisher nur Haut und Rücken überarbeitet).
6. Weitere Ideen: Endspiel-Missionen nach Kapitel 6, Gruppen-Tauchgänge mit echten Spielern, Walzeichen als Beute (siehe `docs/konzept-tauchgaenge.md`).
## Noch zu erledigen von Marcel
- AVV bei Google und Vercel abschließen (Google: Datenverarbeitungsbedingungen in der Firebase-Konsole annehmen, Vercel: DPA online).
- Rechtstexte durchlesen. Die PLZ 37574 ist bestätigt.
- Budget-Alarm ist eingerichtet.
