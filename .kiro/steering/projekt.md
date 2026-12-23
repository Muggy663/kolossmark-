---
inclusion: always
---

# Kolossmark – Projektregeln

## Kurzprofil
- Browsergame „Kolossmark“: Vue 3 + TypeScript + Vite, Firebase-Projekt `kolossmark` (Region `europe-west3`), Welt `seraph7`.
- Live auf https://kolossmark.de (Firebase Hosting), außerdem auf itch.io (muggy663.itch.io/kolossmark).
- Antworten an den Nutzer auf Deutsch. Spieloberfläche: Deutsch, dazu Englisch und Französisch.
- Leitplanken: kein Pay-to-win, Firebase-Kosten 5–10 € im Monat, Handy hoch, Handy quer und iPhone müssen funktionieren.
- Vor jedem Release wird getestet (siehe `release.md`).

## Aufbau
- `src/shared/` Spiellogik, die Client und Server gemeinsam nutzen (mit `*.test.ts` für Vitest).
- `functions/src/` Cloud Functions (Callables, Zeitpläne). Server ist die Wahrheit, der Client zeigt nur Vorschauen.
- `src/components/` Vue-Komponenten. Design nach `design-system.md`.
- `scripts/` Test- und Werkzeugskripte (E2E, UI-Rauchtest, Design-Check, i18n, Live-Check, Bilder).
- `test-output/` ist in `.gitignore`: Logs, Screenshots, Hilfsskripte (z. B. `rel88.cjs` als Muster für Changelog-Einträge).
- Changelog und Roadmap stehen in `src/shared/community.ts`. Offene Punkte in `docs/offene-punkte.md`.

## Dateien bearbeiten (Windows/PowerShell)
- Dateien mit Umlauten nie mit `Get-Content`/`Set-Content` umschreiben, das zerstört die Kodierung. Stattdessen `str_replace`, `fs_write` oder ein Node-Patchskript.
- In Node-Patchskripten CRLF normalisieren und vorher prüfen, dass der Suchtext genau einmal vorkommt (`s.split(a).length === 2`). Ersetzen mit `split(a).join(b)` statt `String.replace` (wegen `$` im Ersatztext).
- Keine PowerShell-Variablen `$b`, `$c`, `$d` in Einzeilern verwenden.
- In Vue-Templates keine TypeScript-Casts.
- Kein `:global(x) .y` in scoped CSS (prüft `src/styleguard.test.ts`). Sprachabhängiges CSS gehört global in `src/style.css` (`html:not([lang=de]) …`).
- Nach Massenänderungen `node test-output\scan.cjs` laufen lassen (findet kaputte Dateien).

## Übersetzung (i18n)
- Eigene kleine Lösung in `src/i18n.ts` (`t`, `tr`, `rich`, in Templates `$t`/`$tr`). Kein vue-i18n.
- Der deutsche Text ist der Schlüssel. Wörterbücher: `src/locales/en.json`, `src/locales/fr.json`.
- Platzhalter `{0}`, `{1}` … in Musterschlüsseln. Zahlen über `localNum`.
- Neue Texte: `node scripts/i18n-extract.mjs --todo N` zeigt fehlende, `i18n-merge.mjs` führt Übersetzungen ein, `i18n-check.mjs` prüft. Ziel: 0 fehlende Texte vor dem Release. Glossar in `test-output/i18n/glossar.md`.
- Deutsch bleiben: Changelog, Rechtstexte, Admin-Bereich, Server-Pushnachrichten.

## Terminal
- Das Terminal hängt manchmal (leere Ausgabe, „Exit Code: unknown“). Dann Wirkung prüfen statt neu starten; lange Logs mit kurzen `node -e`-Filtern lesen.
- Wartezeiten mit `Start-Sleep` höchstens 238 s pro Aufruf.

## Spielerdaten
- Echte Spieler nicht anfassen, nur lesen. Admin-UID (Muggy): `NwcHfK0a7cNyz32SHxva54WHNLC2`.
- Keine Tracking-Daten sammeln. Auswertungen (z. B. Einsteiger-Übersicht `src/shared/funnel.ts`) nur aus vorhandenen Spielerdokumenten.

## Jährliche Pflege
- Sternenwinter (`src/shared/winter.ts`): vor dem nächsten Winter `WINTER_YEAR` hochsetzen.
- Monatssaison: Werte über `SEASON_SCALE` abstimmen.
