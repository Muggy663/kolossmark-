---
inclusion: fileMatch
fileMatchPattern: "src/**/*.{vue,css}"
---

# Kolossmark Design-System (Look: 2030, nicht Retro)

## Grundsätze
- Ruhig, edel, leuchtend: dunkler Tiefraum, Glas-Flächen, sanfte Verläufe, feine Lichtkanten. Keine Pixel-Optik, keine harten Neonrahmen.
- Bewegung mit Sinn: weiche Übergänge (200–400 ms, `cubic-bezier(.2,.8,.3,1)`), Glow nur für Zustände (aktiv, bereit, Gefahr).
- Mobile zuerst mitdenken: Hochformat (≤ 760 px) und Querformat (Höhe ≤ 520 px). Auf kleinen Bildschirmen nie zwei große Fenster übereinander.

## Tokens (in `src/style.css`)
- Schrift: `--font` Inter (Text), `--display` Space Grotesk (Überschriften). Keine Orbitron/Retro-Fonts.
- Farben: `--bg #04050c`, Text `--text`, gedämpft `--muted`; Akzente `--cyan` (Info/Tempo), `--violet` (Tarnung/Story), `--mint` (Erfolg/bereit), `--gold` (Ressourcen/Belohnung), `--pink` (Plasma/Community), `--red` (Gefahr).
- Flächen: `linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72))`, `backdrop-filter: blur(18px) saturate(1.5)`, Rand `--line`, Radius 12–20 px, Schatten `0 18px 50px rgba(0,0,0,.45)`.

## Bedienelemente
- Icons: `lucide-vue-next` (ISC). In Leisten und Navigation keine Emojis; Emojis nur sparsam im Fließtext/Erzählung.
- Knöpfe: globale Basis in `style.css`; Primäraktion mit Verlauf Cyan → Violett → Pink, Gefahr rot getönt, Chronit cyan/violett.
- Zahlen mit Einheit und Kontext (z. B. „➤ 850 E/h“, „+290 Erz/h ➜ +479 Erz/h“).

## Canvas (Sternenkarte)
- Sterne rund mit leichtem Glanz, mehrlagige Nebel (`screen`), Sonne mit Korona und Strahlen, Planeten mit Atmosphäre und Tag/Nacht.
- Kolosse mit Körperverlauf und `shadowBlur`-Leuchtrand; Zustände: eigener Koloss gold, Verbündete mint, Schild = cyan Blase, Tarnung = Nebel.

## Stadtansicht (ColossusView)
- Gebäude als Glas-Module auf Leuchtplattform, Akzentfarbe je Gebäude (gleiche Farbe als Kante und Icon in der Bauliste).
- Baustelle = Hologramm der nächsten Stufe mit Scanlinie und Fortschrittsring, Stufen-Plakette darüber.

## 3D
- Three.js nur in der Stadtansicht (Colossus3D.vue, per defineAsyncComponent nachgeladen). Immer mit 2D-Fallback und Umschalter.
- Licht: warme Sonne + Gegenlicht in Kolossfarbe, Emissive statt Postprocessing (Akku auf dem iPhone). Pixelratio höchstens 2.

## Qualität
- Jede neue Ansicht im UI-Test (`scripts/ui-smoke.mjs`) mit Screenshot auf Desktop, Handy hoch und Handy quer prüfen.
- Texte auf Deutsch, kurz und konkret.
