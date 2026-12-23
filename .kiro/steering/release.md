---
inclusion: always
---

# Kolossmark – Test und Release

## Schnelle Prüfungen (nach jeder Änderung)
```
node test-output\scan.cjs
node node_modules/vue-tsc/bin/vue-tsc.js --noEmit
cd functions; node ..\node_modules\typescript\bin\tsc -p . ; cd ..
cmd /c "npx vitest run > test-output\vtNN.log 2>&1"
```

## Große Testsuite (vor jedem Release)
1. Reste beenden: Java- und Node-Prozesse, deren Befehlszeile `firebase|emulator|ui-smoke|design-check|e2e.mjs|vite.js` enthält, mit `Stop-Process` beenden.
2. Im Hintergrund starten (Emulatoren laufen nacheinander, nicht parallel):
   ```
   $env:FUNCTIONS_DISCOVERY_TIMEOUT='90'; Start-Process -WindowStyle Hidden cmd -ArgumentList '/c','npm run e2e > test-output\eNN.log 2>&1 & npm run ui-test > test-output\uiNN.log 2>&1 & npm run design-check > test-output\designNN.log 2>&1 & set KM_LANG=fr& npm run design-check > test-output\design-frNN.log 2>&1'
   ```
   Für Englisch zusätzlich `set KM_LANG=en&`.
3. Erfolgsmarker in den Logs:
   - E2E: „Alle E2E-Tests bestanden“ (ca. 6–8 min)
   - UI: „UI-Rauchtest ohne Fehler“ (ca. 20 min)
   - Design: „Design-Check ohne Befund“
   - jeweils „Script exited successfully“
4. Screenshots des Design-Checks liegen in `test-output/` und dürfen angesehen werden (z. B. `handy-390.png`).

## Release
1. Version in `package.json` erhöhen, Changelog-Eintrag in `src/shared/community.ts` ergänzen (Muster: `test-output/rel88.cjs`).
2. Build: `cmd /c "npm run build > test-output\buildNN.log 2>&1"`
3. Deploy: `cmd /c "npx firebase deploy --only functions,hosting --project kolossmark --non-interactive > test-output\fdeployNN.log 2>&1"`
   - Bei rund 100 Funktionen greift oft das Google-Kontingent („mutation requests per minute“). Dann bricht der Deploy ab, und Hosting wird nicht veröffentlicht.
   - Auswertung: ANSI-Codes entfernen, erfolgreiche Funktionen über `functions[NAME(europe-west3)] Successful` sammeln, fehlgeschlagene über `failed to (update|create) function …/NAME` und `invoker function NAME`.
   - Nach 60 s nur die fehlgeschlagenen Funktionen plus Hosting nachdeployen: `--only functions:A,functions:B,hosting`.
   - Fertig ist es erst bei „Deploy complete!“ und „hosting[kolossmark]: release complete“.
4. Git: `git add -A -- . ":!semantic-review"; git commit -q -m "vX.Y.Z: …"; git push -q`
5. Live-Check: `cmd /c "node scripts/live-check.mjs > test-output\liveNN.log 2>&1"`. Erwartet: „Live-Version stimmt mit dem lokalen Build überein“.
6. Dem Nutzer auf Deutsch berichten: was neu ist, was getestet wurde, was noch offen ist.
