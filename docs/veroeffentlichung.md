# Veröffentlichung (Stufe 2: offene Alpha)

Alle Texte sind zum Kopieren gedacht. Bilder: `public/og.jpg` (Vorschau, 1200×630) und `public/shots/*.jpg` (Stadt, Kampf, Karte, Turm, Minispiel).
Link immer mit Herkunft, damit wir sehen, woher Spieler kommen: `https://kolossmark.de/?von=reddit`, `?von=itch`, `?von=verzeichnis`.

Reihenfolge: erst itch.io (ruhiger Start, sammelt Rückmeldungen), eine Woche später Reddit, die Verzeichnisse nebenbei.

## Reddit

Regeln jedes Subreddits vorher lesen. Viele erlauben Eigenwerbung nur selten oder an festen Tagen (r/incremental_games: „Feedback Friday“ bzw. eigener Post mit Flair „Game“). Nicht mehrere Subreddits am selben Tag. Auf Kommentare in den ersten zwei Stunden antworten.

### r/WebGames, r/browsergames (englisch)
**Titel:** Kolossmark – build a glowing city on the back of a space whale (free browser strategy, no pay-to-win)

**Text:**
> I've been building this as a hobby project for a few weeks and it's now in open alpha.
>
> You build a city on the back of a giant space whale that drifts through a star system. Your whale's orbit decides which asteroid belts you mine. You breed swarms, raid wild whales, join a herd with other players, dive into a rift with role-based group fights and climb a tower floor by floor. There's a monthly season with goals for the late game.
>
> - Free, no ads, no pay-to-win (Chronit, the only "premium" currency, is earned in game)
> - Runs in the browser, installable as an app on phones
> - Short sessions: check in, queue builds, send a fleet, done
> - English, German and French
>
> https://kolossmark.de/?von=reddit
>
> I'd love feedback on the first 15 minutes: what's confusing, what's fun.

### r/de, r/Spiele, r/germangaming (deutsch)
**Titel:** Ich habe ein kostenloses Browser-Strategiespiel gebaut: Eine Stadt auf dem Rücken eines Sternenwals

**Text:**
> Seit ein paar Wochen baue ich in meiner Freizeit an Kolossmark, jetzt ist es in der offenen Alpha.
>
> Du baust eine Stadt auf dem Rücken eines riesigen Weltraumwals, der durch ein Sternsystem zieht. Seine Umlaufbahn bestimmt, welche Asteroidengürtel du abbaust. Du züchtest Schwärme, überfällst wilde Wale, schließt dich mit anderen zu einer Herde zusammen, tauchst in einen Riss mit Rollen wie in einem Gruppenspiel und steigst im Leerenturm Etage für Etage auf. Für Fortgeschrittene gibt es jeden Monat eine Saison mit eigenen Zielen.
>
> - Kostenlos, ohne Werbung, ohne Pay-to-Win
> - Im Browser, auf dem Handy als App installierbar
> - Kurze Runden: reinschauen, Bauaufträge setzen, Flotte losschicken
>
> https://kolossmark.de/?von=reddit
>
> Ich freue mich über ehrliche Rückmeldungen, vor allem zu den ersten 15 Minuten.

### r/incremental_games (englisch, Flair „Game“)
Gleicher Text wie oben, ergänzt um: „Progress continues while you're away: buildings finish, fleets fly, your whale keeps moving.“

## itch.io

Aktuelle Seitentexte, Tags und Dateien: `itch/seite.md`.

Kostenloses Konto, „Create new project“:
- **Kind of project:** HTML (nur als Link) oder „Downloadable“ ohne Datei. Einfacher: Art „HTML“ wählen und im Text auf kolossmark.de verlinken, keine Spieldateien hochladen (das Spiel braucht die eigene Adresse für Anmeldung und Bot-Schutz).
- **Title:** Kolossmark
- **Short description:** Baue eine Stadt auf dem Rücken eines Sternenwals. Kostenloses Weltraum-Strategiespiel im Browser.
- **Genre:** Strategy · **Tags:** browser, strategy, space, idle, multiplayer, city-builder, free, german
- **Pricing:** No payments (Spenden-Knopf aus, die Spende läuft über den Kaffee-Link im Spiel)
- **Cover:** `public/og.jpg` (itch schneidet auf 630×500 zu: vorher prüfen) · **Screenshots:** alle aus `public/shots`
- **Beschreibung:** der deutsche Reddit-Text, Link `https://kolossmark.de/?von=itch`
- **Community:** Kommentare an, so kommt Rückmeldung direkt auf der Seite an

## Verzeichnisse für Browserspiele (deutsch)

Vor dem Eintragen jeweils die Bedingungen prüfen. Manche verlangen einen Gegenlink oder nehmen nur Spiele mit vielen Spielern.
- browsergames.de: „Spiel eintragen“
- browserspiele-portal / spielen.de: Kontaktformular für Entwickler
- mmorpg.de: Redaktion per E-Mail anschreiben (kurze Vorstellung plus Vorschaubild)
- Kurztext für Formulare (bis 300 Zeichen): *Kolossmark ist ein kostenloses Weltraum-Strategiespiel im Browser. Du baust eine Stadt auf dem Rücken eines Sternenwals, züchtest Schwärme, jagst mit deiner Herde Uralte und tauchst in den Riss. Ohne Werbung, ohne Pay-to-Win, auch als App auf dem Handy.*

## Was ich messe
- Neue Konten pro Tag und Herkunft (`?von=`), wie weit Neulinge in der Einweisung kommen, wer nach 3 und 7 Tagen wiederkommt.
- Firebase-Kosten pro Woche. Ab etwa 100 aktiven Spielern rechne ich die Kosten neu.
