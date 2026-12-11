# Kolossmark

Browser-Strategiespiel: Jeder Spieler baut seine Stadt auf dem Rücken eines **Sternenkolosses**,
eines riesigen Wesens, das auf einer Bahn durch das Sonnensystem Seraph-7 treibt.
Ziele bewegen sich, Angriffe müssen auf die vorausberechnete Route geplant werden (Abfangkurs).

## Stand
- Sternenkarte (Canvas): Sonne, Planeten, Asteroidengürtel (Erz/Kristall/Plasma), Handelsstationen,
  wilde und Spieler-Kolosse, Routen, Abfangkurs, Zoom/Pan inkl. Touch, Zeit-Vorschau
- Login per E-Mail/Passwort und Google, Weltbeitritt mit Namensreservierung
- Wirtschaft: 5 Gebäude, Bauwarteschlange, Lager, Gürtelbonus ×3 auf der aktuellen Route
- Brutwerft: 3 Schiffe (Schwarmjäger, Frachtlarve, Lanzenkreuzer), 3 Türme (Stachelturm, Plasmawerfer, Schildmembran)
- Flotten auf Abfangkurs gegen wilde Kolosse (PvE, Beute wächst nach) und Spieler (3 Tage Neulingsschutz)
- Kampf: deterministisch, max. 4 Runden, Schilde/Hülle, 70 % der Türme regenerieren, Beute bis 50 %
- Kampfberichte mit animierter Wiedergabe, Angriffswarnung für Verteidiger
- Server-autoritativ: Cloud Functions `joinWorld`, `build`, `buildUnits`, `launchFleet`, `sync`
  und `tick` (minütlich, löst fällige Flotten auf); Clients dürfen nichts schreiben

## Aufbau
| Pfad | Inhalt |
|---|---|
| `src/shared/` | Spielregeln (Welt, Wirtschaft), von Client **und** Functions genutzt |
| `src/components/` | Vue-Oberfläche |
| `functions/` | Cloud Functions (Region europe-west3) |
| `firestore.rules` | Sicherheitsregeln (nur Lesen für Clients) |
| `scripts/` | Emulator-Start, E2E- und UI-Tests |

## Befehle
| Befehl | Zweck |
|---|---|
| `npm run dev:emu` | Firebase-Emulatoren starten (eigenes Terminal) |
| `npm run dev:local` | Spiel lokal gegen die Emulatoren, http://localhost:5173 |
| `npm test` | Unit-Tests der Spielregeln |
| `npm run e2e` | End-to-End-Tests (Functions + Security Rules) |
| `npm run ui-test` | Browser-Rauchtest mit Screenshots in `test-output/` |
| `npm run build` | Produktions-Build |

Die Emulatoren brauchen Java. Eine portable Java-Laufzeit liegt in `%USERPROFILE%\.kolossmark-tools`
und wird von `scripts/emu.ps1` automatisch genutzt.

## Veröffentlichen (benötigt Blaze-Tarif für Functions)
```
firebase deploy --only firestore:rules,functions,hosting
```
