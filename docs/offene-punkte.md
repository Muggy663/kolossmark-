# Offene Punkte und Wünsche (Stand 17.12.2026)

## Sofort
- **Version 0.63 (Kampfauswertung) ist fertig, aber noch nicht veröffentlicht.** Die Änderungen liegen ungepusht im Arbeitsordner (`src/shared/battleSummary.ts`, `BattleReplay.vue`, `ReportList.vue`, `App.vue`, Changelog und Version in `package.json`). Unit-Tests (189) und Typecheck sind grün, die Vorschau sieht gut aus. Es fehlen: UI-Test, Design-Check, Build, Push, Live-Prüfung (`scripts/live-check.mjs`).
- Das Konzept `docs/konzept-tauchgaenge.md` ist in Fassung 2 (kleinerer Prototyp zuerst).

## Wünsche von Marcel
1. **Minispiele grafisch aufarbeiten** (Splitterjagd und die anderen Tagesspiele in `MiniGame.vue`): bessere Optik, Animationen, Effekte, klarere Rückmeldung bei Treffern und Combos.
2. **Leerenturm mit mehr Animationen** (`TowerModal.vue`): Etagenwechsel, Kampfauftakt, Siegesszene, Turm-Aufstieg.
3. **Startseite (Index) laufend verschönern und aktuell halten.** Sie muss ein Blickfang sein und neugierig machen:
   - aktuelle Infos (neue Version, Ereignis der Woche, Zahlen aus dem Spiel),
   - Bildmaterial und kleine Animationen (3D-Wal, Himmel aus `skyBackdrop.ts`),
   - bei jeder neuen Funktion prüfen, ob sie auf die Startseite gehört (Laufband, Kacheln, Neuigkeiten).
4. **Kampfanzeige:** erledigt in 0.63 (sobald veröffentlicht).

## Später (aus dem Konzept)
- Stufe 0: Belohnungen messen und angleichen, Einstieg entschlacken.
- Stufe 1: Berufungen, Seltenheitsfarben, Erfolge.
- Stufe 2: Prototyp „Die Prüfung“. Danach Spieltest, dann entscheiden.

## Noch zu erledigen von Marcel (aus dem Rechtsteil)
- Budget-Alarm in der Google Cloud einrichten.
- App Check: reCAPTCHA-v3-Schlüssel anlegen und `VITE_APPCHECK_KEY` in Vercel setzen.
- Auftragsverarbeitung (AVV) bei Google und Vercel prüfen.
- Rechtstexte durchlesen, besonders Anschrift und Angaben zu Vercel und Google.
