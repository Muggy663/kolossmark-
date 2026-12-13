# Kolossmark – Designnotizen und Ausbauplan

## Leitidee
Jeder Spieler lenkt einen lebenden Sternenkoloss. Ziele bewegen sich, Wirtschaft hängt an der Bahn,
Herden (Gilden) profitieren von Nähe. Spieler sollen sich frei entwickeln können; Missionen geben nur einen roten Faden.

## Umgesetzt (v0.9)
- Kolossherz als Hauptgebäude: Rang (Jungtier → Sternengott), Ausbaugrenzen, Freischaltungen
- Wirtschaft, Gürtelbonus, Lager, Leerensturm
- Flotten: Schwarmjäger, Frachtlarve, Lanzenkreuzer, Späherdrohne; Türme: Stachelturm, Plasmawerfer, Schildmembran
- Angriff, Spionage (Stufen nach Drohnenzahl, Siegchance), Expedition (7 Ausgänge)
- NPCs: wilde Kolosse, Urkoloss (Herdenboss), Leerenpiraten, Nomaden (Handel)
- Sondergüter: Sternensplitter, Leerenperlen, Urkern
- Missionen: Pflicht-Einweisung, Kapitel 2, freie Missionen, Würfel-Tagesmissionen
- Herden, Chat, Ranglisten, Community-Tafel, Admin

## Neu in v0.10
Chronit, Abbrechen nach Restzeit, Schildkuppel, Tarnnebel, Überladung, Herden-Empfehlungen und Einladungen,
Tagesserie, Push/PWA, Gen Spähersinn, neuer Look (siehe .kiro/steering/design-system.md).

## Neu in v0.10.1
Herdenschatz (Spenden, Auszahlung bis zur Lagergrenze des Empfängers, nicht an sich selbst), Herdenprojekte
(Brutverbund −4 % Zuchtzeit/Stufe, Leitstrahl +4 % Tempo/Stufe, Resonanzchor +1 Chronit/Tag/Stufe, je max. 5),
Heilnest (ab Kolossherz 3, repariert 8 % der Schiffsverluste je Stufe, max. 60 %), Story Kapitel 3.

## Neu in v0.11
Stadtansicht im 2030-Look (antippbar), Basisfenster überarbeitet, Systemereignisse nach Wochentag (src/shared/events.ts).

## Neu in v0.13
3D-Stadtansicht (Three.js, `Colossus3D.vue`, Fallback 2D), Klassen-System (leicht/schwer/Turm, `vs`-Faktoren in `units.ts`),
8 Schiffe und 5 Türme, Gene als Voraussetzung, 4 neue Gene, zweiter Bauplatz (Chronit), Piratenschwarm (`swarm.ts`),
Minispiel Splitterjagd (`minigame.ts`), Planeten-Besonderheiten (`planets.ts`), Sonar (`sonarScan`), Flotten-Abbruch.

## Neu in v0.14
Kolonien (`colonies.ts`, `tameColossus`, `upgradeColony`; Feld `colonies` im Spielstand, `wildWins`, `world/seraph7/wild/{id}.tamedBy`),
Spielermarkt (`market.ts`, Sammlung `market`, Treuhand, Preisgrenzen 40–250 % des Grundwerts), zweiter Forschungsplatz, Splitterjagd-Bestenliste (`minigameTop/{tag}`).

## Neu in v0.15
Map3D (Three.js-Ebene unter der 2D-Karte, orthografisch synchron), Herden-Mutterschiff (`herds.ts` mother*, `buildMothership`),
Relikte (`relics.ts`, Fragmente `frag:relikt:n`, `completeRelic`), Auktionen (`bidOffer`, `marketSettle` alle 10 min),
15 Minispiele (`MINIGAMES`, `gameOfDay`), Flug beschleunigen (`speedUpFleet`, nicht gegen Spieler), Berichte löschen (`deleteReports`, `reportsCleanup` 48 h).

## Roadmap (Stand v0.13)
1. ~~**Kolosse zähmen (Kolonien)**~~ – Grundversion in v0.14 (Produktion + Ausbau). Kolonie-Gebäude (v0.17), Kolonie als Startpunkt für Flotten (v0.18.1). Plan: wilder Koloss nach 3 Siegen + „Zähmungskern“ (Urkern + 10 Splitter)
   übernehmen; `players/{uid}/colonies/{id}` mit eigenem PlayerState; Umschalter im Basisfenster; Anzahl durch Kolossherz-Rang begrenzt.
2. ~~**Forschungs-Zweitplatz**~~ (v0.14), ~~**Ausrüstung**~~ (v0.16, equipment.ts) (Module: Panzerplatten, Triebwerke, Frachtnetze).
3. ~~**Spielermarkt**~~ (v0.14) an den Stationen (Angebote, Gebühr an Nomaden, nur Rohstoffe und Güter).
4. ~~**Bosse mit Stufen**~~ – Stufen + Beute nach Beteiligung (v0.16), drei Urkolosse: Brutmutter (solo), Vhaal, Sternfresser (v0.17).
5. ~~**Weitere Systeme**~~ (v0.20): Sprungtor nach Vorrh-12. Kolosse bleiben in Seraph-7 (Herden bleiben zusammen), nur Flotten springen; Vorrh-Kolonien als Außenposten. Offen: eigener Uralter in Vorrh-12.
5b. ~~**Sternenfahrer-Technik**~~ (v0.18): sechs Technik-Gebäude (Replikator, Traktorstrahl, Warpkern, Subraum-Relais, Deflektorgitter, Holokammer), Forschungszweig Technik, Kapitel 4. Kosten neu austariert (Kristall/Erz).
6. Weitere Minispiele (z. B. „Strömungsrennen“, Kristall-Puzzle) und tägliche Bestenliste der Splitterjagd.
7. Saisons – erst nach Rückmeldung.
Echtgeld: wenn überhaupt, nur Kosmetik oder Chronit-Pakete in Maßen – keine kaufbare Kampfkraft.

## Ideen aus der Recherche
- ~~**Herdenangriff**~~ (v0.25): Anführer-Flotte + bis zu 4 angeschlossene, gemeinsamer Einschlag, ein Kampf. Ankündigung in herds/{id}/raids.
- ~~**Herdenverteidigung**~~: umgesetzt in v0.12 (Mission defend, Status stationed, Verluste anteilig, für Späher unsichtbar).
- **Sonar** (vgl. Sensorphalanx): Gebäude, das Flottenbewegungen in Reichweite sichtbar macht.
- **Tagesserie** mit fairer Halbierung statt Neustart (umgesetzt).

## Nächste große Bausteine
1. **Kolosse zähmen (Kolonien)** – wilde Kolosse nach mehreren Siegen und mit einem „Zähmungskern“
   (aus Urkern + Splittern) übernehmen. Zweiter Koloss mit eigener Bahn, eigenen Gebäuden, eigener Flotte.
   Anzahl begrenzt durch Kolossherz-Rang (z. B. Titan = 2, Uralter = 3). Technisch: `players/{uid}/colonies/{id}`
   mit gleichem PlayerState pro Koloss, Umschalter in der Oberfläche.
2. **Spielermarkt** – Angebote an Stationen, Kauf/Verkauf zwischen Spielern, Gebühr an Nomaden.
3. **Weitere Systeme** – Sprungtor in der Leere; neues System mit eigenem Seed, eigener Sonne, eigenen Gefahren.
   Kolosse reisen langsam (Tage) hindurch; Herden können gemeinsam umziehen.
4. **Bosse mit Stufen** – mehrere Urkolosse unterschiedlicher Größe; Belohnung skaliert mit Herdengröße.
5. **Events** – umgesetzt: Brutzeit, Splitterregen, Beutezug (v0.11). Offen: Piraten-Invasion mit Mutterschiff.
6. **Reparaturbots** – Teil der verlorenen Schiffe nach Kampf zurück (Gebäude „Heilnest“).
7. **Saisons** – optional; Ruhmespunkte bleiben, Welt beginnt neu. Erst nach Rückmeldung der Community.
