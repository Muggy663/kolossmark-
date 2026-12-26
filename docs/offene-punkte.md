# Offene Punkte und Wünsche (Stand 26.12.2026)
## Nacht 25./26.12. (autonome Runde)
- Spielerdaten (nur gelesen): 4 Spieler. „BroDude“ kam über itch, spielte 11 Minuten und blieb bei Einweisung 3 stehen (Belohnung nicht abgeholt). „Bsbsb“ (Handy) hat nach dem Erwecken nichts mehr getan.
- Nachspiel als neuer Spieler (Skripte `test-output/playtest.mjs`, `test-output/playtest-m.mjs`, Start über `test-output/pt.ps1`): Vor v0.94 kam der erste Kampf erst bei Schritt 7, und der Flug dauerte über 40 Minuten. Jetzt ist der erste Kampf nach etwa 9 Minuten gewonnen.
- Handy: Die große Bauliste verdeckte die Missionskarte samt Abholknopf. Jetzt klappt sie während der Einweisung ein, sobald ein Schritt erfüllt ist.
- Sicherheitsprüfung der Functions (v0.94): Markt bei gelöschten Konten, Slot- und Kommandantenprüfung in der Transaktion, Wiedergeburt und Tarnnebel, Turmkampf bei Neuversuchen, Tagesmissionen beim Abbrechen, Admin-Erkennung nur mit bestätigter Adresse, Betriebsdaten in den Regeln gesperrt, Nomadenhandel ohne Gewinnschleife.
- Bewusst offen gelassen: Die Minispiel-Bestenliste vertraut der Punktzahl des Browsers (Belohnung ist gedeckelt). Marktpreise erlauben Werttransfer zwischen eigenen Konten (5 % Gebühr). Feedback-Dokumente zeigen allen das Gerät des Absenders (z. B. „PC“).
## 26.12. (v0.99)
- App Check startet verzögert (`startAppCheck` in `src/firebase.ts`): sofort, wenn der Merker `km-signed` gesetzt ist (setzt `App.vue` bei Anmeldung) oder beim Anmelden selbst, sonst nach dem `load`-Ereignis im Leerlauf (`src/preloadGame.ts`). Firestore und Functions übernehmen App Check auch nachträglich (geprüft im SDK). Beobachten: Meldungen „Unauthenticated“ oder „permission-denied“ direkt nach dem ersten Login.
- Startseite: Galeriebilder als WebP und erst nach `load`; Titelbild wird für neue Besucher in `index.html` vorgeladen. Messung `vite preview`, 4G langsam, CPU 4x: LCP 4,9 → 3,3 s, Anmeldeformular 2,9 → 3,4 s (bewusst: Titelbild zuerst). Ohne Vorladen wären es 2,9 s und LCP 4,2 s.
- Suchmaschinen: `robots.txt`, `sitemap.xml`, JSON-LD (VideoGame) und Kurzbeschreibung im Ladebildschirm. Kolossmark war bei der Websuche am 26.12. nicht zu finden. IndexNow-Schlüssel `public/8641e22e7b76448893712aa408ccc337.txt` (Bing, Yandex). Google Search Console: Property „URL-Präfix https://kolossmark.de/“ am 26.12. über das Meta-Tag `google-site-verification` in `index.html` bestätigt. Das Tag darf nicht entfernt werden, sonst verfällt die Bestätigung.
- Trailer-Musik: eigene Komposition per Code (`test-output/music.mjs`, 112 BPM, Raster ab 4,6 s an den Schnitten), `itch/trailer-musik.wav` und `itch/kolossmark-trailer-musik.mp4` (nicht im Git).
## 26.12. (v0.98)
- Gratis fertig (`speedFree`, `FREE_FINISH_MS`/`FREE_FINISH_NEW_MS` in `src/shared/economy.ts`): Bau und Forschung kostenlos sofort fertig bei Restzeit bis 10 min (bis Kolossherz 2) bzw. 3 min. Zucht ausgenommen (sonst Zerlegen in Kleinaufträge). Grund: In der Einweisung nach dem ersten Raubzug summierten sich rund 20 Minuten Wartezeit (Frachtgewölbe 5,6 min, Kolossherz 2 6,5 min, Genlabor 3,5 min, erstes Gen 3 min). Beobachten, ob das spätere Spiel spürbar schneller wird; Stellschraube `FREE_FINISH_MS`.
- Startseite: Spielkomponenten in `App.vue` per `defineAsyncComponent`, Vorladen im Leerlauf (`src/preloadGame.ts`). Startpaket gepackt 236 → 112 KB. Titelbild als WebP (110 → 77 KB). Messung `vite preview` mit 4G langsam und CPU 4x: Anmeldeformular 3,5 → 2,6 s, LCP 5,8 → 4,9 s.
## 26.12. (v0.96)
- Zeigepfeil der Einweisung (`src/tutfocus.ts`, Feld `focus` an den Missionen in `src/shared/quests.ts`): Bauliste und Werft springen zum richtigen Unterpunkt, die gesuchte Karte leuchtet mit „👉 Hier“.
- Rivalen (`src/shared/rivals.ts`): acht KI-Kolosse, nur in der Ranglisten-Ansicht, reine Berechnung aus der Uhrzeit. Zählen nicht für Belohnungen, Stärkeschutz, Saison oder Wochenwal. Stellschrauben: `days`, `cap`, `phase` je Rivale. Beobachten, ob Einsteiger sie als Ziel annehmen; ggf. später auf der Karte als angreifbare Kolosse zeigen.
- Installations-Hinweis auf dem Handy (`src/install.ts`, `InstallAsk.vue`) nach Einweisung e5. Auf dem iPhone die Voraussetzung für Benachrichtigungen.
- Trailer (v0.97, zweite Fassung): Aufnahme `test-output/trailer2.mjs` Bild für Bild mit angehaltener Spieluhr (requestAnimationFrame und performance.now virtuell), 1920 × 1080, Bedienelemente per CSS ausgeblendet. Karten `test-output/cards.mjs` (CARD_DPR=1.5), Schnitt in Blender mit Überblendungen (Szene „Trailer2“, nicht gespeichert), GIF `test-output/mkgif.mjs` (PINGPONG, DELAY, CROP). Während der Aufnahme keine Dateien unter `src/` oder `index.html` ändern, sonst lädt Vite die Seite neu. Ergebnis: `itch/kolossmark-trailer.mp4` (nicht im Git) und `itch/cover-animiert.gif`. Noch ohne Ton: eine lizenzfreie Musik müsste Marcel aussuchen.
- Ladezeit (Messung `test-output/loadtime.mjs`, 4G langsam, CPU 4x gebremst): vorher erstes Bild nach 3,3 bis 5 s, LCP 5,8 bis 7 s, 1,2 MB. v0.97 zeigt sofort einen Ladebildschirm aus `index.html`. Noch offen: reCAPTCHA (App Check) lädt schon auf der Startseite rund 360 KB; Firebase verlangt App Check vor den anderen Diensten, ein späterer Start wäre ein Umbau mit Risiko.
## Erledigt am 21.12.
- v0.84 bis v0.86: Stärkeschutz (1/5 der Ranglistenpunkte, Ausnahmen Vergeltung 48 h und 7 Tage inaktiv), Bilder in Baumenü, Werft und Genlabor, eigene 3D-Schiffe; Englisch und Französisch (`src/i18n.ts`, Texte sammeln mit `node scripts/i18n-extract.mjs`); neues App-Icon; Roadmap aktualisiert; Kapitel 7 „Erbe der Uralten“ (s26 bis s31, Finale s25 Tiefe 10); Kolossgesang (`src/shared/song.ts`, `functions/src/song.ts`).
- v0.78: Neue Schiffe, neuer Walkörper, Fasen an Gebäuden; Spähflüge ohne Flottenslot; Flottenzahl im eingeklappten Reiter.
- v0.79: Tresorkammer (feste Menge je Rohstoff vor Plünderung sicher), plünderbare Menge im Spionagebericht, geschützte Vorräte im Kampfbericht. Alte Testkonten gelöscht.
- v0.80: Tauchgänge für alle (Kapitel 6 sichtbar, Tiefenmarken für das Kolossherz ab Stufe 8 gelten jetzt für alle). Walzeichen als Beute (drei Plätze, fünf Seltenheiten, nur im Riss wirksam). Echo eines Herdenmitglieds taucht mit. Saison als Endspiel ab Kolossherz 8 (monatlich nachjustierbar, siehe `docs/endspiel-konzept.md` Abschnitt 5). Plasma-Nachbrenner beim Flottenstart. Rückenwind für festhängende Kolosse bis Kolossherz 4. Selten genutzte Fenster laden erst bei Bedarf.
- Wochenwal: erste Abrechnung am 21.12. um 01:30 Uhr hat geklappt (Woche w154, ein Teilnehmer mit 147 Punkten). Für eine Anpassung der Stärke ist das zu wenig. Erst nach zwei, drei Wochen mit mehreren Teilnehmern nachziehen.
## Erledigt seit dem 19.12.
- v0.73: Die App holt neue Versionen selbst (`version.json`), Flottenslots gegen Chronit, Flotten auf der Karte antippbar, Drohnen auf fremde Flotten, neue Biotürme in der 3D-Kampfansicht, Stadt mit Adern und Sporenpflanzen.
- v0.74: Flotten im freien All parken (Anker-Knopf), Trümmer neben Kolossen antippbar, Walhaut mit Furchen und Adern, Wiederverbinden nach dem Standby (ab 10 Minuten lädt die App frisch).
- v0.75 und v0.76: Wochenwal mit eigener Regel und Wertung, Wochenwal-Knopf und Karriere, runde organische Bauplätze.
- App Check wird erzwungen (20.12.): Firestore und alle Functions. Der Live-Check nutzt einen Debug-Token aus `.env.livecheck` (nicht im Git). Zurückschalten bei Problemen: `node test-output/acenforce.cjs firestore UNENFORCED` und in `functions/src/index.ts` `enforceAppCheck` auf `false`.
## Erledigt seit dem 17.12.
- Kampfanzeige, Minispiele und Leerenturm in 3D, Startseiten-Galerie, neue Ranglisten, Berufungen (Wechsel gegen 30 Chronit), Handy-Leiste mit Angriffsalarm.
- Tauchgänge: Engine, Server, Oberfläche, Riss-Tiefen, Riss auf der Karte, Kapitel 6 der Story.
- Geführter erster Raubzug, Lager in der Einweisung vor dem ersten Raubzug, sanfte Rückkehr-Erinnerung (Push, einmal je Abwesenheit).
## Weitere Ideen
- Endspiel-Missionen nach Kapitel 6, Gruppen-Tauchgänge mit mehreren echten Spielern gleichzeitig (siehe `docs/konzept-tauchgaenge.md`).
## Nächste Schritte
0. Kolossgesang beobachten: Wird er genutzt, ist die Verwirrung (−15 % Angriff, 6 h) zu stark? Stellschrauben in `src/shared/song.ts` (SONG_WIRR_ATTACK, SONGS.*.hours, songCost, SONG_COOLDOWN).
1. Ende Dezember: Saison-Wertung `world/seraph7/season/s2026-12` ansehen und Januar per `SEASON_SCALE` einstellen. Die Auszahlung läuft am 1.1. um 02:15 Uhr.
2. Leerenturm: Wächteretagen (jede 5.) sind etwa 1,7- bis 1,8-mal so stark wie die Etage davor. Beobachten, ob das zu steil ist (Stellschrauben: `1.3` in `floorValue` und `g = 1.1` in `towerMods`).
3. Tauchgänge Stufe 3 aus dem Konzept: mehrere echte Spieler gleichzeitig, Gruppensuche (braucht eine Ergänzung der Datenschutzerklärung).
4. Beobachten, ob jemand wegen App Check nicht mehr spielen kann (Meldungen „Unauthenticated“).
## Noch zu erledigen von Marcel
- AVV: Firebase-Bedingungen zur Datenverarbeitung in der Firebase-Konsole prüfen (Projekteinstellungen, Datenschutz). Bei Vercel gilt der Vertrag zur Auftragsverarbeitung nur für Pro- und Enterprise-Tarife.
- Budget-Alarm ist eingerichtet. Rechtstexte sind geprüft.
