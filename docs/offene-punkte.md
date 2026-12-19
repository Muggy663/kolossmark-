# Offene Punkte und Wünsche (Stand 19.12.2026)
## Erledigt seit dem 17.12.
- Kampfanzeige, Minispiele und Leerenturm in 3D, Startseiten-Galerie, neue Ranglisten, Berufungen (Wechsel gegen 30 Chronit), Handy-Leiste mit Angriffsalarm.
- Tauchgänge (Test): Engine, Server, Oberfläche, drei Stufen, Riss auf der Karte, Kapitel 6 der Story (unsichtbar bis `DIVE_PUBLIC`).
- Geführter erster Raubzug, Lager in der Einweisung vor dem ersten Raubzug, sanfte Rückkehr-Erinnerung (Push, einmal je Abwesenheit).
- App Check mit reCAPTCHA Enterprise („Fraud Defense“) ist angebunden. Beobachtungsphase läuft.
- Verwaiste Testkonten gelöscht, Live-Check räumt jetzt selbst auf.
## Nächste Schritte
1. **Spieltest der Tauchgänge** durch Marcel und seine Frau (Testkonto im Admin-Fenster freischalten). Danach Balance nachziehen.
2. Entscheidung, wann `DIVE_PUBLIC` auf `true` geht (macht Tauchgänge, den Riss und Kapitel 6 für alle sichtbar). Dann auch Menüeintrag und Riss für alle zeigen (`diveShown` in `src/App.vue`).
3. App Check nach 2 bis 3 Tagen auswerten, dann zuerst Firestore erzwingen, später die Functions (`enforceAppCheck`). Für den Live-Check ein Debug-Token anlegen.
4. Weitere Ideen: Endspiel-Missionen nach Kapitel 6, Gruppen-Tauchgänge mit echten Spielern, Walzeichen als Beute (siehe `docs/konzept-tauchgaenge.md`).
## Noch zu erledigen von Marcel
- AVV bei Google und Vercel abschließen (Google: Datenverarbeitungsbedingungen in der Firebase-Konsole annehmen, Vercel: DPA online).
- Rechtstexte durchlesen. Die PLZ 37574 ist bestätigt.
- Budget-Alarm ist eingerichtet.
