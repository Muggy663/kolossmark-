// Community: Feedback-Kategorien, Roadmap und Änderungsprotokoll.

export const FEEDBACK_TITLE_MAX = 80
export const FEEDBACK_TEXT_MAX = 1500
export const FEEDBACK_PER_DAY = 5

export const FEEDBACK_CATEGORIES = [
  { key: 'idee', label: '💡 Idee', color: '#ffd76a' },
  { key: 'bug', label: '🐞 Fehler', color: '#ff8a8a' },
  { key: 'balance', label: '⚖️ Balancing', color: '#7fe3ff' },
  { key: 'optik', label: '🎨 Optik', color: '#ff8ae0' },
  { key: 'sonstiges', label: '💬 Sonstiges', color: '#b8c4e8' },
] as const

export const FEEDBACK_STATUS: Record<string, { label: string; color: string }> = {
  neu: { label: 'Neu', color: '#9fb4ff' },
  geprueft: { label: 'Geprüft', color: '#7fe3ff' },
  geplant: { label: 'Geplant', color: '#ffd76a' },
  umgesetzt: { label: 'Umgesetzt', color: '#7dffb0' },
  abgelehnt: { label: 'Nicht geplant', color: '#888' },
}

export interface RoadmapItem { title: string; desc: string; status: 'fertig' | 'arbeit' | 'geplant' | 'idee' }

export const ROADMAP: RoadmapItem[] = [
  { title: 'Sternenkarte & Kolosse', desc: 'Lebendes Sonnensystem, wandernde Sternenkolosse, Abfangkurse.', status: 'fertig' },
  { title: 'Wirtschaft', desc: 'Gebäude, Rohstoffe, Asteroidengürtel mit Bonus.', status: 'fertig' },
  { title: 'Flotten & Kampf', desc: 'Brutwerft, Angriffe auf wilde Kolosse und Spieler, Kampfwiedergabe.', status: 'fertig' },
  { title: 'Herden', desc: 'Gilden mit Chat, Rängen und Schwarmresonanz.', status: 'fertig' },
  { title: 'Community-Tafel', desc: 'Ideen einreichen, abstimmen, Roadmap verfolgen.', status: 'fertig' },
  { title: 'Lebendige Kolossansicht', desc: 'Deine Stadt wächst sichtbar auf dem Rücken deines Kolosses.', status: 'fertig' },
  { title: 'Genom des Kolosses', desc: 'Sechs Gensequenzen verändern deinen Koloss: Produktion, Zucht, Panzer, Tempo, Resonanz, Sturmschutz.', status: 'fertig' },
  { title: 'Leerensturm', desc: 'Ein Sturmkeil fegt regelmäßig durchs System: weniger Erz/Kristall, mehr Plasma, Herden schirmen ab.', status: 'fertig' },
  { title: 'Urkoloss (Herden-Boss)', desc: 'Ein Gigant, den Herden gemeinsam erlegen. Beute nach Schadensanteil.', status: 'fertig' },
  { title: 'Einführung & Missionen', desc: 'Pflicht-Einweisung mit Belohnungen, freie Missionen.', status: 'fertig' },
  { title: 'Tägliche Missionen', desc: 'Wechselnde Tagesaufgaben mit Bonusbelohnung.', status: 'fertig' },
  { title: 'Admin-Werkzeuge', desc: 'Status von Community-Beiträgen pflegen, Chat-Moderation.', status: 'fertig' },
  { title: 'Nomadenhandel', desc: 'Tausch mit NPC-Nomaden zu Tageskursen.', status: 'fertig' },
  { title: 'Spionage, Expeditionen, Piraten', desc: 'Späherdrohnen, Reisen in die Leere, NPC-Überfälle.', status: 'fertig' },
  { title: 'Schutz, Chronit, Benachrichtigungen', desc: 'Schildkuppel, Tarnnebel, Beschleunigen, Push und installierbare App.', status: 'fertig' },
  { title: 'Herdenangriff', desc: 'Mehrere Herdenmitglieder bündeln ihre Flotten zu einem gemeinsamen Schlag.', status: 'fertig' },
  { title: 'Spielermarkt', desc: 'Spieler handeln untereinander Rohstoffe und Sondergüter.', status: 'fertig' },
  { title: 'Kolosse erobern & besiedeln', desc: 'Wilde Kolosse zähmen und als Kolonien ausbauen.', status: 'fertig' },
  { title: 'Weitere Sternensysteme', desc: 'Vorrh-12 hinter dem Sprungtor ist offen. Weitere Systeme mit eigenen Gefahren folgen.', status: 'arbeit' },
  { title: 'Reparatur nach Kämpfen', desc: 'Das Heilnest stellt nach Kämpfen einen Teil der Flotte wieder her.', status: 'fertig' },
  { title: 'Leerenturm & Wochenwal', desc: 'Etage für Etage gegen Echo-Flotten und jede Woche ein Wal mit eigener Regel und Wertung.', status: 'fertig' },
  { title: 'Drei Sprachen', desc: 'Deutsch, Englisch und Französisch, mit Erkennung der Gerätesprache.', status: 'fertig' },
  { title: 'Ranglisten', desc: 'Bestenlisten für Kommandanten und Herden.', status: 'fertig' },
  { title: 'Saisons', desc: 'Jeden Monat ein Thema mit fünf Zielen in drei Stufen und einer Monatswertung (ab Kolossherz 8).', status: 'fertig' },
  { title: 'Tauchgänge mit der Herde', desc: 'Das Echo eines Herdenmitglieds taucht mit. Später: mehrere echte Spieler gleichzeitig und eine Gruppensuche.', status: 'arbeit' },
  { title: 'Kapitel 7: Endspiel-Geschichte', desc: 'Neue Story-Missionen für starke Kolosse nach dem Riss.', status: 'fertig' },
  { title: 'Sternenwinter', desc: 'Jahreswechsel-Ereignis mit goldenen Sternschnuppen, Winterlichtern und dem Ehrentitel „Lichterwal“.', status: 'fertig' },
  { title: 'Herden-Raid: Die Konjunktion', desc: 'Einmal pro Woche öffnet sich ein Tor. Die Herde plant gemeinsam, wessen Wal günstig steht.', status: 'idee' },
  { title: 'Kolossgesang', desc: 'Ab Kolossherz 5 singt dein Koloss einmal am Tag: Ruf, Verwirrung oder Lockung.', status: 'fertig' },
]

export interface ChangelogEntry { version: string; date: string; items: string[] }

export const CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.106.4', date: '2026-12-29',
    items: [
      '📱 Obere Leiste auf dem Handy: höchstens zwei Zeilen, auch mit vielen Knöpfen. Die Knöpfe werden dann etwas schmaler, die Rohstoffleiste bleibt ganz sichtbar',
    ],
  },
  {
    version: '0.106.3', date: '2026-12-29',
    items: [
      '🐋 Kolonie-Fenster repariert: Es lag unsichtbar unter Karte und Stadt. Jetzt ist es deckend, liegt über allem, und die Kolonien sind gut lesbar',
      '⚙ Das Einstellungsfenster hatte denselben Fehler und ist ebenfalls repariert',
      '✅ Neue automatische Prüfung: Jedes Fenster muss über allem liegen',
    ],
  },
  {
    version: '0.106.2', date: '2026-12-29',
    items: [
      '📱 Handy: Das Baumenü der Stadt (Gebäudekarte) ist deckend und wird nicht mehr unsichtbar – Ansichtswahl und Laufband liegen nicht mehr darüber',
      '📱 Fenster, die nach längerer Pause geöffnet werden, erscheinen sofort (die Leerlauf-Pause der Animationen endet jetzt mit dem ersten Tippen)',
      '🌀 Vorrh-12: „Springen zu“ hat auf dem Handy eine eigene Zeile und ragt nicht mehr aus dem Bild',
    ],
  },
  {
    version: '0.106.1', date: '2026-12-29',
    items: [
      '📱 Handy: Fenster flackern nicht mehr beim Öffnen (Animationen liefen auf Touch-Geräten dreimal hintereinander)',
      '📱 Fenster, Basis und Zielfenster haben auf dem Handy einen deckenden Grund – obere Leiste und Karte scheinen nicht mehr durch',
      '🗼 Leerenturm, Kolonien und Tauchgang werden im Hintergrund vorgeladen und öffnen beim ersten Tippen sofort',
      '🌐 Startseite auf dem Handy ohne Lücken: alle Abschnitte sind sofort sichtbar',
      '🔢 Obere Leiste zuckt nicht mehr im Sekundentakt (Ziffern mit fester Breite)',
      '🏙 3D-Ansichten auf dem Handy ohne Standbild-Tausch (kein kurzes Aufblitzen mehr)',
    ],
  },
  {
    version: '0.106.0', date: '2026-12-29',
    items: [
      '🐋 Kolonien haben ein eigenes Fenster: über den Knopf „Kolonien“ oder durch Antippen deiner Kolonie auf der Karte. Übersicht, Ausbau, Umbenennen, Auflösen und „Auf der Karte zeigen“. In der Basis bleibt nur eine kleine Kachel',
      '🏗 Kolonien bebauen: vier neue Kolonie-Gebäude – Brutstation (kürzere Zucht), Speicherkammer (mehr Lager), Handelsposten (besserer Nomadenkurs), Sonarboje (größere Sonar-Reichweite)',
      '🔬 Herdenforschung: sechs gemeinsame Techniken aus dem Herdenschatz',
      '📦 Herdenlager: Mitglieder legen ein, Offiziere helfen Mitgliedern in Not',
      '📅 Herdenplaner mit Terminen und Zusagen, dazu Umfragen im Chat',
      '🏅 13 Herdenerfolge mit Abzeichen, Aushang für neue Mitglieder, feine Rechte für Rollen bis zum neuen Rang „Rekrut“',
      '📰 Herden-Wochenbericht und ein gemeinsames Herdenziel als goldener Ring auf der Karte',
      '🎯 Zielwahl im Kampf: Front zuerst, Mitte oder Hinterlinie – ein Teil der Flotte feuert gezielt, dafür etwas weniger Gesamtschaden',
      '🐉 Kampfwiederholung in 3D mit eigenen Modellen für Wale, Uralte, Piraten, Mutterschiff, Riss-Gegner und Turm-Echos',
      '🗼 Jeder Turmwächter hat jetzt ein eigenes Bild',
      '🪟 Fenster schließen weich in 3D',
      '✅ Über 150 neue automatische Prüfungen für Herdenbauwerk, Duell, Freunde, Formationen und Handel',
    ],
  },
  {
    version: '0.105.0', date: '2026-12-29',
    items: [
      '🗣 Die Figuren sprechen: Kapitelkarten, Gespräche, Logbuch und Einweisung werden vorgelesen (Stimme deines Geräts, für jede Figur eigene Tonlage). Wer spricht, erscheint mit Porträt im Bild, wahlweise räumlich (3D), flach (2D) oder nur als Untertitel',
      '🎭 Neues Fenster „Szenen & Stimmen“: alle Kapitel, Logbücher und Gespräche noch einmal anhören, auch wenn du schon weiter bist',
      '🌍 Neue Sprachen: Español, Polski, Italiano',
      '⚙ Einstellungen an einem Ort: Leistung (Hoch / Ausgewogen / Sparsam), Vibration, Eine-Hand-Modus, größere Schrift, hoher Kontrast, weniger Bewegung, Stimme',
      '🪟 Fenster mit räumlicher Tiefe: Glas mit Lichtkante, Öffnen in 3D, sanfte Neigung zur Maus',
      '🔋 Akku: Karten zeichnen in Ruhe kaum noch, 3D-Szenen werden zum Standbild, bis du sie berührst, Verbindungen ruhen im Hintergrund. Akku-Protokoll mit ?fps=1',
      '📱 Handy: Reiter wechseln per Wischen, Fenster nach unten wegwischen, Vibration, langes Drücken auf ein Gebäude zeigt eine Schnellinfo, Offline-Leiste',
      '🌙 Die Stadt wird nachts dunkel und die Fenster leuchten, nach deiner Uhrzeit',
      '👋 Einstieg: Iria führt durch die ersten Minuten, Kurzvideos, ein Brief am zweiten Tag, Mentor-Vorschläge und die Neulingsbucht für die ersten drei Tage. Rückkehrer bekommen „Das hast du verpasst“',
      '📖 Geschichte: 5 Nebenwege mit eigenen Figuren, Entscheidungen mit späteren Folgen, Frühlings- und Sommerkapitel, Bestiarium, Galerie und „Was bisher geschah“ als Comic. Jedes Kapitel hat ein Titelbild',
      '🏛 Herde: Herdenbauwerk mit Bonus für alle, Banner-Baukasten, Wochenrollen, Reaktionen und angeheftete Nachrichten im Chat, Teamrang',
      '⚔ Herdenduell mit 48 Stunden Ansage und festem Zeitfenster, Freundesliste mit täglichem Geschenk, Freunde als Begleiter im Tauchgang',
      '🛡 Kampf: Formationen (Keil, Schildwall), Siegchance in Prozent, Zeitlupe beim entscheidenden Treffer, Tagesrätsel, Uralte mit Phasen und wöchentlicher Schwäche, ungenaue Spähberichte bei wenigen Spähern',
      '💱 Wirtschaft: Handelsaufträge zwischen Spielern, Forschungszweig Händlerin oder Kriegerin, Push vor vollem Lager, Planung „Was kann ich in 8 Stunden bauen?“ und eine Bauliste für die Nacht',
      '🎮 Vier neue Minispiele: Walgesang im Takt, Sternbild-Rätsel, Nebelfahrt und Bergung',
      '🖼 Neue Bilder und Videos aus Blender: Kapitelbilder, Gegnerbilder, bewegte Porträts, Comic-Panels und Erklärvideos',
      '🔧 Technik: Kostenbericht und Missbrauchsübersicht im Admin-Bereich, Admin-Funktionen gebündelt, nächtlicher Live-Check',
    ],
  },
  {
    version: '0.104.0', date: '2026-12-29',
    items: [
      '🐋 Kolonien lassen sich auflösen: Der Koloss wird wieder wild, der Platz ist frei. Deine Siege über ihn bleiben gezählt',
      '🧭 Geschichte: Hängt eine Mission an einer versteckten Hürde (z. B. dritter Kolonieplatz erst ab Kolossherz 14), steht das jetzt direkt darunter, mit Knopf zum richtigen Ort',
      '📖 Ersatzziele: „Das Dossier“ und „Vier Dörfer“ zählen auch, wenn alle offenen Plätze besetzt und die Kolonien hoch genug ausgebaut sind. Abfang-Missionen gehen für Einzelgänger auch über abgewehrte Piraten. „Fünf Dörfer“ war unerreichbar und heißt jetzt „Vier Dörfer“',
      '📔 Tagebuch: „Was fehlt noch?“ je Kapitel mit Fortschritt, Kapitelkarte nennt die Ziele',
      '✨ Neue Startseite: Sprachwahl als Globus-Menü (überdeckt auf dem Handy nichts mehr), Kommandanten und Uralte mit Porträts, Versprechen, häufige Fragen, sanfte Einblendungen',
      '🏗 Basis: „fertig um 14:32“, Erstattung vor dem Abbrechen sichtbar, Plakette „als Nächstes sinnvoll“, Wartezeit bis leistbar, Knopf „Zum Lager“, wenn das Lager zu klein ist',
      '📊 Rohstoffleiste antippen: Förderung pro Stunde und Tag, „Lager voll in …“',
      '⚔ Zielfenster: Siegchance in Worten, Verlust-Schätzung, „Empfohlen“-Flotte, Laderaum ergänzen, Schnellwahl aller Schiffe einer Art',
      '🚀 Flotten sortier- und gruppierbar, Heimkehrzeit beim Umkehren, Berichte mit 48-h-Bilanz, Filter und „Nochmal angreifen“',
      '🗺 Karte: Zoomknöpfe, Legende, Filter für Spieler und Uralte. Kampfwiederholung mit „Nächste Runde“',
      '🐋 Herde: Wochenziel mit Restzeit und Tempo, Beiträge je Mitglied, Sprache der Herde, Filter bei der Suche, Sammelangriff mit Countdown und Erinnerung',
      '💬 Chat: relative Zeiten, Entwurf bleibt erhalten, Zähler für neue Nachrichten. Rangliste mit „Zu mir springen“ und Aufsteigern der Woche',
      '🗼 Leerenturm, Tauchgang, Kommandanten, Genom und Werft: Escape schließt, Schließen-Knopf bleibt sichtbar, „bestes Stück anlegen“, Mengenwahl Hälfte/Alles, Uhrzeiten statt nur Restzeit',
      '🌌 Neue Inhalte: 8 Begegnungen im Riss, 12 Ehrentitel, 3 Laufbahnen, 4 Händlerangebote, neue Tagesmissionen und Stimmungszeilen im Leerenturm',
      '🔋 Akku: Im Hintergrund läuft kein Takt mehr, 3D-Szenen halten an, wenn sie nicht zu sehen sind. Endlos-Animationen im Akku-Modus begrenzt',
      '🔧 Schutz: strengere Prüfung aller Mengen und Kennungen, Bremsen für Einlöse-Aktionen, Logs ohne Konto-IDs',
    ],
  },
  {
    version: '0.103.0', date: '2026-12-29',
    items: [
      '🔋 Akku: Im Leerlauf zeichnet das Spiel nur noch 20 bis 30 Bilder pro Sekunde, im Hintergrund gar nicht. Auf dem Handy niedrigere Auflösung, keine Schatten, kein Weichzeichner',
      '🍃 Neuer Akku-Sparmodus: automatisch unter 20 % Akku oder von Hand im Menü. Er schaltet auf 2D, bremst die Bildrate und stoppt Zierbewegungen',
      '📱 Die Reiterleiste der Basis klebt beim Scrollen sauber oben, ohne Lücke und ohne durchscheinende Karten',
      '🖼 Neue Porträts: Kommandanten, alle Figuren der Geschichte, die Gegner im Riss und die Uralten haben Gesichter',
      '💡 Einweisung: Karte „Was jetzt?“ mit fehlenden Rohstoffen, Wartezeit und „Gratis fertig“. Kapitel 1 erscheint beim ersten Start, die ersten Meilensteine werden gefeiert',
      '🌠 Neue Ereignisse: Kometenschauer und Walzug am Mittwoch, Nebelflut am Freitag. Neue Tages- und Wochenmission rund um Tauchgänge',
      '🏅 9 neue Ehrentitel, 8 neue Karrieren und Meilensteine für die Anmeldeserie von 7 bis 365 Tagen',
      '🛒 Wöchentlicher Sternenfahrer-Händler mit fairen Tauschangeboten, dazu ein Walzeichen-Sammelbuch',
      '⚔ 3D-Kampf: Das letzte Schiff explodiert groß, die Kamera schwenkt, die Sieger feiern golden',
      '🏙 Stadt: Stufenaufstieg mit Plakette und Lichtblitz, Lieferdrohnen, dockendes Versorgungsschiff, Traktorstrahl, Sturmregen und ein Kolossherz, das mit der Stufe strahlt',
      '🗺 Karte: Merkliste und Zuletzt-Liste, Suchtreffer beim Tippen, Sprungziele, Entfernung und Flugzeit zum Ziel, Zielvergleich und Alarm-Chip bei Angriffen',
      '🚀 Flotten: Übersicht mit Angriff, Hülle, Laderaum und Tempo in allen Flottenfenstern, „Wie gegen dieses Ziel“ übernimmt die letzte Flotte',
      '🏗 Basis: „Förderung im Detail“ pro Stunde und Tag, Warnung „Lager voll in …“, sortierbare Bauliste, Werft-„max“ beachtet den Hangar',
      '🐋 Herde: Willkommenskarte, angeheftete Mitteilung, Zielfortschritt mit Restpunkten und „Herde teilen“. Benachrichtigungen einzeln wählbar',
      '⚖ Balance: Leerenturm ab Etage 100 sanfter, Tauchgang ohne Sprung bei Tiefe 7 bis 8, Uralte ab Stufe 10 flacher. Mentor-Konten müssen 10 Tage alt sein',
      '🔧 Schutz: Bremse je Aktion mit Wartezeit-Hinweis, Kontolöschung räumt große Datenmengen vollständig ab, sichere Abrechnung von Woche und Saison',
    ],
  },
  {
    version: '0.102.0', date: '2026-12-28',
    items: [
      '🧭 Fehlende Voraussetzungen führen jetzt direkt zur richtigen Karte, ob im Bauen-Tab, im Genom, in der Werft oder auf der Stadtkarte. Die Karte leuchtet kurz auf',
      '🗺 Neu: „Weg zum Ziel“ zeigt alle Schritte in der richtigen Reihenfolge, jeder mit „Hin“-Knopf. Gesperrte Knöpfe führen zur fehlenden Voraussetzung',
      '📔 Das Tagebuch lässt sich wieder schließen (großes X, auch mit Esc). Neu: Suche, Lesefortschritt und Sprung zum aktuellen Kapitel',
      '🎯 Missionen: „Dorthin“ findet sein Ziel zuverlässiger, abholbereite Missionen stehen oben',
      '🌊 Tauchgang: Rückblick Runde für Runde mit Schadenszahlen, zweite Phase der Brutmutter ab Tiefe 8, vier neue Ereignisse, Belohnungs-Vorschau, Beute und Verlauf deiner letzten Tauchgänge',
      '🗺 Karte: Filter (Meine, Herde, Wilde) und Namenssuche, Flugziele mit Restzeit und Uhrzeit, Vorrh-12 ohne überlappende Schilder',
      '🐋 Herde: Herdensuche mit Sortierung, Chat-Nachrichten ausblenden und Spieler stummschalten, Rückfragen beim Rauswerfen und bei der Führungsübergabe',
      '🏆 Rangliste mit Suche und „Mein Platz“. Berichte mit Suche, „Nur ungelesene“ und Kampfbilanz der letzten 48 Stunden',
      '🎒 Turm und Minispiel zeigen die genaue Ausrüstungsbeute. Teure Aktionen fragen einmal nach, Verstärken und Schmieden zeigen den Zuwachs vorab',
      '🏙 3D: Doppeltipp fokussiert eine Stelle in der Stadt, angetippte Gebäude leuchten. Die Auflösung passt sich auf dem Handy an, und Szenen pausieren außerhalb des Bildschirms',
      '⚔ 3D-Kampf: Teamringe zeigen, welches Schiff zu welcher Seite gehört. Der Turm ist auf dem Handy größer',
      '🚀 Schnellerer Start, im Hintergrund pausieren Takt, Sonar und Musik. Bilder und Modelle laden aus dem Cache. Bei Fehlern erscheint eine freundliche Meldung',
      '🌍 Übersetzungen vereinheitlicht: Pod und Clan, Chronite, Tour du Néant, französische Zeichensetzung, kürzere Knöpfe, Zahlen sprachrichtig',
      '⚖ Fairness: Neue Konten handeln in den ersten 3 Tagen nur zu fairen Preisen, die Mentor-Belohnung gibt es für Schützlinge ab 3 Tagen Kontoalter, reservierte Namen sind gesperrt',
      '🗼 Wächter im Leerenturm sind etwas weniger steil. Staubhandel zählt nicht mehr für Ziele. Push-Nachrichten gehen nur an das aktuelle Konto auf dem Gerät',
    ],
  },
  {
    version: '0.101.0', date: '2026-12-28',
    items: [
      '📱 Handy: Fenster und Basis-Leiste scrollen ruhig, kein Flimmern mehr am oberen Rand, keine Sprünge beim Wechsel von Unterpunkten',
      '🗣 Die Figuren sprechen jetzt zu jeder Story-Mission ab Kapitel 8, dazu Iria Calvanes Logbuch zu allen 30 Kapiteln',
      '👥 Neuer Tagebuch-Reiter „Figuren“: 13 Figuren mit Lebensgeschichte und Nebengeschichten, die mit den Kapiteln freischalten',
      '⚖ Deine Entscheidungen aus den Kapiteln 12, 15, 20 und 27 wirken in späteren Kapiteln deutlich nach. Die frühen Kapitel führen in den großen Bogen',
      '🗼 Leerenturm: Nach Etage 100 dreimal so viele Texte, die Etagen 111 bis 160 erzählen die Hauptgeschichte weiter',
      '🌊 Im Riss hat jeder Gegner seine Geschichte und jede Zone eine Einleitung. Jedes Lied hat eine zweite Strophe',
      '🏗 Kosten zeigen einen Vorratsbalken und wann es reicht. Neuer Tipp „Als Nächstes ausbauen“, Voraussetzungen als gut lesbare Marken, Genom-Filter „nur erforschbare“',
      '🚀 Angriff: Schnellwahl „Nur Kampfschiffe“ und „Wie zuletzt“, Warnung bei geringer Siegchance, bei altem Spionagebericht und zu kleinem Laderaum',
      '🛰 Flottenliste mit Ankunfts-Uhrzeiten und richtiger Slotzahl, nächster Einschlag zuerst. Kampfwiederholung mit Pause und Tempo bis 4×',
      '🗺 Karte: flüssigere Zwei-Finger-Bedienung, größere Tippflächen, sparsamer auf dem Handy und im Hintergrund',
      '🐋 Herde: Kurzleiste mit Sprungmarken, einklappbare Bereiche, Mitglieder mit Kolossherz und Wochenpunkten. Chat mit Tagestrennern, „Neu“-Marke und @Erwähnungen',
      '🏆 Rangliste: Herden nach Uralten-Stufen sortierbar, dein Platz bei Herden und im Turm. Ehrentitel aus der Geschichte stehen in der Titelliste',
      '📜 Berichte lassen sich filtern und alle als gelesen markieren. Esc schließt Fenster',
      '🎒 Neue Beute im Lager wird nach Turmkämpfen und Minispielen angezeigt. Das Lager zeigt, was zum Verstärken fehlt und was ein Stück beim Anlegen ändert',
      '💹 Markt sortierbar mit Preisvergleich zum üblichen Wert. „Ich brauche …“ markiert die günstigste Wahl',
      '🧩 Relikt-Fragmente fallen etwas öfter, Tausch kostet 4 statt 5 Doppelte. Bauvoraussetzungen bei Kolossherz 5 bis 8 etwas milder. Das Sonar reicht weiter',
      '🔧 Fehler behoben: Sammelangriff aus dem Tarnnebel, Belohnungen an gelöschte Konten, Session-Prüfung bei Ausrüstung, Verstärkung für Außenposten der Herde',
    ],
  },
  {
    version: '0.100.0', date: '2026-12-26',
    items: [
      '🔥 Eigene Stufenleiter der Uralten: Vhaal, der Sternfresser und der Torhüter haben je Herde eine eigene Stufe, die Brutmutter jeder Kommandant für sich. Ein starker Spieler treibt die Uralten nicht mehr für alle hoch, neue Spieler beginnen bei Stufe 1',
      '📈 Jede Stufe ist 45 % stärker als die vorige, ohne Obergrenze (bisher +50 % der Grundstärke je Stufe). Beute, Chronit und Urkerne wachsen mit: Chronit +25 % je Stufe, alle vier Stufen ein Urkern mehr',
      '🏆 „Erstbezwinger“ gilt weiter weltweit je Stufe: Wer als Erster Vhaal auf Stufe 10 erlegt, steht im Ruhm',
      '♻️ Bisherige Stufen wurden auf die neue Leiter umgerechnet, bei gleicher Stärke',
      '🤝 Sammelangriff: Die Herde sammelt Flotten am Koloss eines Mitglieds und greift Uralte oder wilde Kolosse gemeinsam an (Sammelfenster 30 Minuten bis 8 Stunden)',
      '🛠 Herdenhilfe: Mitglieder verkürzen sich gegenseitig Bau- und Forschungszeiten. Neues Wochenziel der Herde mit Chronit für alle, die beitragen',
      '🌌 Seraph-7 ist doppelt so groß: Im neuen Außenreich warten zwei Planeten (Ysmere, Kaldrun), zwei Gürtel und 20 weitere wilde Wale mit 25 % mehr Beute',
      '🧭 Karte: Zonenleiste, Grenzringe und Reisezeit-Ringe für 1, 3 und 8 Stunden Flug. Die Karte zoomt weiter heraus',
      '🗼 Der Leerenturm erzählt jetzt seine Geschichte: alle 10 Etagen ein Kapitel, auf jeder Wächter-Etage ein Fragment. Neue Szene mit Nebelwolken, ziehenden Echo-Walen und einer eigenen Farbwelt je Kapitel',
      '🌊 Tauchgänge werden Schritt für Schritt erklärt. Vor jedem Akt siehst du, was der Gegner vorhat, zwischen den Akten wählst du zwischen sicher und riskant. Neue Gegner mit Porträts, Tiefenkarte, Gegner-Lexikon und Niederlage-Tipp',
      '🧩 Relikt-Fragmente sind deutlich seltener, alle fünf Relikte zu sammeln dauert nun Monate. Dein erstes Fragment bekommst du sicher im Minispiel',
      '⭐ Neu: Relikt-Stufen. Vollendete Relikte verbesserst du mit doppelten Fragmenten bis Stufe 5, jede Stufe gibt 20 % mehr vom Bonus. Tausch: 5 doppelte Teile für ein Teil, 10 für das seltene sechste',
      '🏙 Alle Gebäude sind überarbeitet: Leuchtplatten mit Lichtkette, eigene Details je Gebäude, glasige Aufbauten ab Stufe 9 und 18. Das Kolossherz pulsiert mit Lichtsäule und kreisenden Ringen',
      '🐋 Deine Stadt ist einzigartig: eigene Bezirksfarben, Laternen, Sporenpflanzen und Anbauten, nachts leuchtet sie kräftiger. Baustellen zeigen Scanlinie und Fortschrittsring',
      '🚀 Schiffe, Mutterschiff, Wale und Uralte haben neue Lichter und Details, die Abwehrtürme im 3D-Kampf leuchtende Sockel. Der Wal trägt Hautfurchen und Leuchtmuster',
      '💱 Handel „Ich brauche …“: Gib die Wunschmenge ein, und die Nomaden rechnen aus, was du dafür geben musst. Im Spielermarkt gibt es einen Preisvorschlag',
      '🏗 Das Kolossherz steht im Baumenü nur noch unter „Forschung“',
      '🪟 Fenster: Das Schließen-X bleibt beim Scrollen sichtbar und hält Abstand zur Notch, ein Pfeil zeigt, wenn es weiter nach unten geht. Fenster öffnen sich mit mehr Tiefe und Bewegung, Esc schließt sie',
      '📖 Die Geschichte wächst auf 30 Kapitel: 23 neue Kapitel mit Orlo Dren, Kapitänin Rhosa Zahn, Iria Calvane, Hael Verran und den Uralten. Jedes Kapitel braucht Zeit, das nächste beginnt frühestens nach einigen Tagen',
      '⚖ Vier Entscheidungen in der Geschichte verändern spätere Kapitel und geben einen kleinen Bonus. Sechs neue Ehrentitel aus Kapitelfinalen',
      '📔 Neues Tagebuch mit allen Kapiteln, Texten und Entscheidungen, dazu eine Kapitelkarte zum Beginn jedes Kapitels',
      '🎮 Minispiele mit neuer 3D-Kulisse: Sternenebenen, Nebel, Funkenexplosionen, Leuchtschweife und Schockwellen. Neu: Leuchtkugeln für +3 Sekunden oder doppelte Punkte, Combo-Bonus ab 8 Treffern, ein Boss-Kristall und dein Bestwert auf dem Startbildschirm',
      '🖼 Gebäude-, Schiffs- und Genbilder sind mit den neuen 3D-Modellen neu erstellt, mit Bildern für mehr Ausbaustufen',
      '🏆 Neue Saisonziele: Sammelangriffe, Relikt-Stufen und Herdenhilfe. Die Herdenwertung zählt bezwungene Uralten-Stufen. Das Herden-Wochenziel bringt zusätzlich Rohstoffe',
      '🎁 Das Willkommensgeschenk wächst bis 14 Tage Pause (bis 56 Chronit) und kommt auch nach über 90 Tagen. Nach 5 bis 6 Tagen Pause erinnert eine zweite Nachricht daran',
      '🔧 Fehler behoben: Sammelangriff ohne freien Flottenslot gibt die Schiffe zurück, Wiedergeburt entfernt alte Außenposten von der Karte, Ranglisten werden sparsamer berechnet',
      '♿ Bedienung: Rohstoffleiste mit Lagergröße und Warnung ab 90 %, Offline-Hinweis, sichtbarer Tastaturfokus, kein Heranzoomen beim Tippen auf dem iPhone, „Neu laden“, wenn der Start hängt, Ticker pausiert beim Lesen',
      '🔗 Tiefere Technologie-Abhängigkeiten: Gebäudestufen, Gene und Einheiten verlangen andere Gebäude und Gene. Jeder Ausbau zeigt „Benötigt: …“ mit ✓ und ✗, Fehlendes antippen springt dorthin. Bereits Gebautes bleibt',
      '🛡 Herden-Alarm: Wird ein Mitglied angegriffen, siehst du Angreifer, Ziel und Einschlag und schickst mit einem Tipp Verstärkung oder fängst den Angriff ab',
      '🎖 Kommandanten lassen sich ins Quartier schicken und tauschen, Fähigkeiten gegen Rohstoffe neu verteilen',
      '⚔ Neue Kommandanten-Ausrüstung: 6 Plätze, Seltenheiten von Grau bis Rot, Satzbonus. Material aus Raubzügen, Uralten, Schwärmen, Turm, Tauchgängen, Missionen und Splitterjagd, Verstärken und Schmieden über Monate',
      '🎶 Liederbuch: Jeder Kolossgesang hat seine Geschichte. Lieder lernst du im Spiel und meisterst sie durch Singen (Stufe 1 bis 3). Neu: das Lied der Herde, das Verteidiger stärker macht',
    ],
  },
  {
    version: '0.99.0', date: '2026-12-26',
    items: [
      '🚀 Die Startseite ist schneller: Das Titelbild erscheint rund 1,5 Sekunden früher, die Bilder weiter unten laden erst danach und sind nur noch halb so groß',
      '🛡️ Der Bot-Schutz (reCAPTCHA) lädt für neue Besucher erst, wenn die Startseite steht. Wer schon angemeldet war, merkt keinen Unterschied',
      '🔎 Kolossmark ist für Suchmaschinen besser zu finden (Beschreibung, Sitemap, Spielinfos)',
    ],
  },
  {
    version: '0.98.0', date: '2026-12-26',
    items: [
      '⚡ Gratis fertig: Bauten und Forschung mit wenig Restzeit stellst du kostenlos sofort fertig. Bis Kolossherz 2 bei bis zu 10 Minuten, danach bei bis zu 3 Minuten. Die Zucht bleibt davon ausgenommen',
      '🚀 Die Startseite lädt schneller: Das Spiel selbst wird erst im Hintergrund nachgeladen, das Titelbild ist ein Drittel kleiner',
      '🏷️ Die Namensschilder in der 3D-Stadt folgen der Kamera jetzt direkt, statt hinterherzuschwimmen und sich kurz zu überdecken',
    ],
  },
  {
    version: '0.97.0', date: '2026-12-26',
    items: [
      '🤖 Die Rivalen melden sich im Ereignis-Ticker: wenn sie eine Punktemarke erreichen, wiedergeboren werden oder dich in der Rangliste überholen',
      '🏆 Überholst du selbst einen Rivalen, gibt es eine kurze Erfolgsmeldung',
      '⚡ Schnellerer Start: Ein Ladebildschirm erscheint sofort, statt dass die Seite auf langsamen Handys mehrere Sekunden leer bleibt',
      '🎬 Neuer Trailer in 1080p mit echtem Spielgeschehen',
    ],
  },
  {
    version: '0.96.0', date: '2026-12-26',
    items: [
      '👉 Zeigepfeil in der Einweisung: Das gesuchte Gebäude bzw. die Schiffsart leuchtet golden mit „Hier“, und die Bauliste springt selbst zum richtigen Unterpunkt (z. B. Brutwerft unter „Flotte“)',
      '🤖 Rivalen in der Rangliste: acht computergesteuerte Kolosse wachsen mit, werden wiedergeboren und zeigen dir, wen du als Nächstes überholen kannst. Sie zählen nicht für Belohnungen und lassen sich ausblenden',
      '🔔 Nach dem ersten gewonnenen Raubzug fragt dein Koloss einmal, ob er dir Bescheid geben soll, wenn Bauten fertig sind, die Flotte zurück ist oder ein Angriff droht. Erst nach „Ja, gerne“ fragt der Browser. Abschalten geht jederzeit im Menü',
      '📲 Auf dem Handy bietet Kolossmark einmal an, sich als App auf den Startbildschirm zu legen (auf dem iPhone mit kurzer Anleitung, dort klappen Benachrichtigungen nur so)',
    ],
  },
  {
    version: '0.95.0', date: '2026-12-26',
    items: [
      '📱 Handy: Ist ein Schritt der Einweisung geschafft, klappt die Bauliste ein und die Missionskarte mit „Belohnung abholen“ erscheint. Vorher lag sie versteckt hinter der Liste',
      '⚔ Während der Einweisung fliegen auch weitere Raubzüge auf Wale der Stufe 1 und 2 in höchstens zwei Minuten hin und zurück. So ist der Schritt „3 Raubzüge gewinnen“ in wenigen Minuten machbar',
      '🔒 Datenschutz: In Beiträgen auf der Community-Tafel sehen andere Spieler nur noch die Geräteart (PC oder Handy), nicht mehr die Browserkennung',
    ],
  },
  {
    version: '0.94.0', date: '2026-12-25',
    items: [
      '⚔ Schnellerer Einstieg: Der erste Raubzug kommt jetzt gleich nach der Brutwerft statt erst nach drei weiteren Schritten. Die Brutwerft bringt dafür 8 Schwarmjäger, beim ersten Angriff sind alle Schiffe schon ausgewählt, und der Flug zum ersten wilden Wal dauert höchstens zwei Minuten, hin wie zurück (vorher oft über 40 Minuten)',
      '🛡 Piratenüberfälle, das Minispiel und alle Bereiche öffnen sich erst nach der ganzen Einweisung, nicht schon mittendrin',
      '⚖ Nomadenhandel: Alle Stationen folgen jetzt einem gemeinsamen Tageskurs und weichen nur noch leicht davon ab. Kaufen an einer Station und Verkaufen an einer anderen bringt keinen Gewinn mehr',
      '🔧 Fehler behoben: Auktionen bleiben nicht mehr hängen, wenn ein Bieter sein Konto löscht, und sein Gebot geht zurück. Gleichzeitige Flottenstarts können die Flottenslots nicht mehr überziehen. Abgebrochene Aufträge zählen nicht mehr für Tagesmissionen. Der Leerenturm zählt Etagen auch bei viel Betrieb richtig',
      '✨ Kleinigkeiten: „Wird abgeholt …“ beim Einlösen von Missionen, auf der Startseite verdeckt die Sprachwahl nicht mehr den Anmelden-Knopf, Belohnungen nennen Schiffe auf Englisch und Französisch richtig',
    ],
  },
  {
    version: '0.93.0', date: '2026-12-25',
    items: [
      '🐋 Neuer Look für die Wale auf der Sternenkarte und die Uralten: Kehlfurchen am Bauch, Kiele am Schwanz, eine leuchtende Maulnaht, Brauenwülste und Höcker an der Schnauze. Die Brustflossen sind kräftig und rund wie beim Buckelwal, mit Höckern an der Vorderkante',
    ],
  },
  {
    version: '0.92.0', date: '2026-12-20',
    items: [
      '🐋 Schönerer Koloss in 3D: Die Haut hat jetzt Relief, Furchen und Platten fangen das Licht. Metall und Glas der Gebäude spiegeln ihre Umgebung',
      '🧬 Neue Genbilder: Jeder Zweig hat seine eigene Farbe, Bergbau orange, Wirtschaft grün, Kampf rot, Navigation blau, Technik violett, Verteidigung gold. Die Motive sind größer',
      '🏗️ Gebäude- und Werftbilder neu gerendert: heller, kräftiger und mit Gegenlicht in der Gebäudefarbe',
    ],
  },
  {
    version: '0.91.0', date: '2026-12-20',
    items: [
      '🪐 Schönere 3D-Sternenkarte: Jeder Planet hat jetzt eine eigene Oberfläche, Ozeanwelten mit Kontinenten und Wolken, Lavawelten, Gasriesen mit Bändern und Ringen, dazu eine leuchtende Atmosphäre. Die Sonne brodelt, und in den Asteroidengürteln treiben echte Felsbrocken',
      '🌌 Neue Galaxie: Die Spiralarme haben dunkle Staubbänder, helle Haufen junger Sterne und rosa Gasnebel. Der Kern leuchtet warm statt grell',
    ],
  },
  {
    version: '0.90.0', date: '2026-12-20',
    items: [
      '🌙 Rückkehr-Bericht: Wer mindestens sechs Stunden weg war, sieht auf einen Blick, was passiert ist: gewonnene und verlorene Raubzüge mit Beute, Angriffe auf den eigenen Koloss, Ernten, Expeditionen und Spionage. Dazu ein Hinweis, wenn das Lager übergelaufen ist',
      '🎆 Silvester: In der Neujahrsnacht steigt über der Sternenkarte ein Feuerwerk, schon ab dem Abend vereinzelte Raketen, nach Mitternacht zwei Stunden lang das volle Feuerwerk',
      '🎁 Neujahrsgeschenk: Eine neue Wintermission schenkt ab dem 1. Januar, 0 Uhr Rohstoffe und 27 Chronit. Sie ist schon jetzt bei den Wintermissionen zu sehen',
    ],
  },
  {
    version: '0.89.0', date: '2026-12-20',
    items: [
      '🏮 Lichterstadt: Im Sternenwinter entzündet jedes gefangene Winterlicht Lichterketten an einem weiteren Bauplatz deiner 3D-Stadt, vom Kolossherz nach außen. Bei 30 Lichtern leuchtet die ganze Stadt und ein goldener Stern steht über dem Herz',
      '✨ Über dem Koloss fällt im Winter goldener Sternenstaub',
      '❄ Neuer Winter-Knopf in der Stadt: zeigt deine Lichter, die Ziele 5, 15 und 30, wie du Lichter fängst und wie lange der Winter noch dauert',
    ],
  },
  {
    version: '0.88.0', date: '2026-12-20',
    items: [
      '❄ Sternenwinter vom 24. Dezember bis 6. Januar: Goldene Sternschnuppen regnen über Seraph-7. Für jeden Sieg über einen wilden Wal und jedes eingesammelte Feld gibt es ein Winterlicht, für jeden abgewehrten Piratenangriff zwei',
      '🎯 Drei Wintermissionen belohnen 5, 15 und 30 Winterlichter mit Rohstoffen und Chronit, die letzte zusätzlich mit dem Ehrentitel „Lichterwal“. Der Winter-Knopf oben in der Leiste erklärt alles',
      '🛠 Für die Betreiber: eine Übersicht, wie weit neue Spieler kommen (ohne Tracking, nur aus dem Spielstand)',
    ],
  },
  {
    version: '0.87.1', date: '2026-12-20',
    items: [
      '🎶 Lied der Lockung im Herdenangriff: Jeder, der selbst singt, bekommt auf seinen Beuteanteil 25 % mehr (vorher nur der Anführer)',
      '📯 Lied des Rufes wirkt nur auf dem Hinflug. Ein Lied, das erst nach dem Einschlag angestimmt wird, zählt für diesen Kampf nicht mehr',
      '🎯 Die Flugzeit-Vorschau beim Abfangen, beim Ausspähen fremder Flotten und bei Expeditionen rechnet jetzt alle Boni mit (Ruf, Relikte, Ausrüstung), so wie der Server',
      '🔁 Wer auf einem neuen Gerät weiterspielt, bekommt keine Neulings-Begrüßung und keine Pflicht-Einweisung mehr',
      '📱 Handy: Ist das Basisfenster ganz offen, liegen keine Kartenknöpfe mehr darüber. PC: Die Ansichtswahl unten wird bei mittleren Bildschirmbreiten nicht mehr von den runden Knöpfen verdeckt',
      '🌍 Englisch und Französisch: Tabs und obere Leiste passen besser, Namensschilder in der 3D-Stadt überlappen nicht mehr',
    ],
  },
  {
    version: '0.87.0', date: '2026-12-20',
    items: [
      '🐣 Neuer Start: Nach dem Schlüpfen begrüßt dich dein Wal, statt dass zuerst ein Alpha-Hinweis erscheint',
      '🎓 Die Einweisung ist kürzer (5 statt 9 Schritte) und beginnt gleich mit der ersten Aufgabe. Das Hinweisfenster verdeckt nicht mehr, was du antippen sollst, und der Knopf „Weiter“ ist klar hervorgehoben',
      '🛡 Neulingsschutz schützt jetzt auch vor dem Leerensturm: In den ersten Tagen bremst er deine Produktion nicht',
      '🏗 Für Einsteiger steht in der Bauliste der Erzbohrer oben, das Kolossherz rückt ans Ende',
      '🐛 Am ersten Tag erscheint kein „Willkommen zurück“ mehr, Übersetzungen mit optionalen Zusätzen klappen jetzt',
    ],
  },
  {
    version: '0.86.0', date: '2026-12-20',
    items: [
      '📖 Kapitel 7 · Erbe der Uralten: sechs neue Story-Missionen für starke Kolosse (Kolossherz 9, Leerenturm 70, 40 Angriffe auf Uralte, Wal der Stufe 16, 600 Wochenwal-Punkte, eine goldene Saison). Das Finale ist jetzt die Tiefe 10 im Riss',
      '🎵 Kolossgesang (Tab Genom, ab Kolossherz 5): Einmal am Tag stimmt dein Koloss ein Lied an. Ruf: Flotten starten 20 % schneller, Verstärkung deiner Herde kommt 50 % schneller. Verwirrung: Angreifer kämpfen 6 Stunden lang mit 15 % weniger Kraft. Lockung: 25 % mehr Beute bei wilden Walen. Kostet nur Plasma',
      '🗺 Singende Kolosse sieht man auf der Karte an farbigen Klangwellen, im Angriffsfenster steht, wenn das Ziel Verwirrung singt',
      '🎯 Neue Mission „Das erste Lied“',
    ],
  },
  {
    version: '0.85.1', date: '2026-12-20',
    items: [
      '🐋 Neues App-Icon: der Sternwal mit seiner leuchtenden Stadt und dem Kristall des Kolossherzens. Wer Kolossmark installiert hat, sieht es nach dem nächsten Neuinstallieren, im Browser sofort. Benachrichtigungen zeigen auf Android jetzt ein eigenes Wal-Symbol',
    ],
  },
  {
    version: '0.85.0', date: '2026-12-20',
    items: [
      '🌍 Kolossmark spricht jetzt auch Englisch und Französisch. Die Sprache wählst du im Menü oder oben rechts auf der Startseite. Beim ersten Besuch übernimmt das Spiel die Sprache deines Geräts, Zahlen und Uhrzeiten erscheinen im passenden Format',
      '🐛 Tagesaufgaben: Aus „Raubzugzüge“ und „Spionageflugflüge“ werden wieder Raubzüge und Spionageflüge',
      '🐛 Parkpunkt im All: Symbole im Fenster sind wieder sichtbar, die Meldung „zu weit draußen“ ist korrigiert',
      '📱 Die Tableiste im Basisfenster bleibt auch bei längeren Wörtern im Rahmen',
    ],
  },
  {
    version: '0.84.0', date: '2026-12-20',
    items: [
      '⚖ Stärkeschutz: Angreifen kannst du nur Kommandanten mit mindestens einem Fünftel deiner Ranglistenpunkte. Ausnahmen: Wer dich in den letzten 48 h angegriffen hat, darf zurückgeschlagen werden, und wer 7 Tage nicht mehr da war, ist frei. Gilt auch für Außenposten',
      '🖼 Bilder im Baumenü: Jedes Gebäude zeigt sein Modell, passend zur Ausbaustufe',
      '🚀 Bilder in der Werft für alle Schiffe und Türme, Bilder im Genlabor für alle 28 Gene',
      '🛸 Eigene 3D-Modelle im Kampf für Frachtlarve, Späherdrohne, Plasmawespe, Stachelrochen und Tragwal',
    ],
  },
  {
    version: '0.83.0', date: '2026-12-20',
    items: [
      '🤝 Freunde einladen (Menü): Teile deinen Link per WhatsApp und Co. Wer darüber startet, bekommt +20 Chronit und ein Rohstoffpaket, du wirst sein Mentor und bekommst Chronit, wenn er Kolossherz 5 und 8 erreicht',
      '🔗 Einladungen gehen nicht mehr verloren, auch wenn man sich erst registriert oder über Google anmeldet. Die Startseite zeigt, wer dich eingeladen hat',
      '📰 Neue Seite „Was ist neu“ unter kolossmark.de/neu, auch ohne Anmeldung lesbar',
      '🖼 Geteilte Links zeigen jetzt ein Vorschaubild mit Titel',
    ],
  },
  {
    version: '0.82.0', date: '2026-12-20',
    items: [
      '🏠 Neue Adresse: Kolossmark wohnt jetzt unter kolossmark.de. Dein Spielstand ist derselbe, du meldest dich dort nur einmal neu an. Die alte Adresse leitet automatisch weiter. Wer das Spiel als App installiert hat, installiert es auf kolossmark.de neu',
      '📱 Auf dem Handy hat die oberste Leiste zwei Zeilen: oben Sturm, Wochenwal und Ereignis gut lesbar, unten alle Knöpfe, jetzt auch Leerenturm und Tauchgänge',
      '☕ Wer mag, kann Kolossmark mit einem Kaffee unterstützen (Startseite und Menü). Das ist freiwillig und bringt im Spiel keinen Vorteil',
      '📄 Datenschutzerklärung aktualisiert: Hosting jetzt bei Google Firebase statt Vercel, dazu Hinweise zum Bot-Schutz und zu Spenden',
    ],
  },
  {
    version: '0.81.0', date: '2026-12-20',
    items: [
      '⚔ Angriffe abfangen: Tippe eine anfliegende Angriffsflotte auf der Karte an und schicke ihr deine Kampfschiffe entgegen. Sie stellen die Angreifer im All, bevor sie einschlagen. Überlebende fliegen geschwächt weiter, ohne Überlebende ist der Angriff vorbei. Das geht auch für Herdenmitglieder und Außenposten',
      '🔥 Der Plasma-Nachbrenner hilft beim Abfangen, wenn deine Schiffe sonst zu spät kämen',
      '🏅 Neuer Ehrentitel „Wächter der Bahnen“ für 5 vollständig abgefangene Angriffe',
    ],
  },
  {
    version: '0.80.0', date: '2026-12-20',
    items: [
      '🌊 Tauchgänge für alle ab Kolossherz 4 mit Berufung: Kapitel 6 „Der Riss“ ist jetzt sichtbar. Ab Kolossherz 8 braucht der Ausbau des Kolossherzens Tiefenmarken aus dem Riss',
      '💎 Walzeichen: Jeder Sieg im Riss kann ein Zeichen bringen, tiefer öfter und seltener (Grau bis Orange). Drei Plätze am Wal: Stirnplatte (Angriff), Flankenzeichen (Hülle), Herzkristall (beides). Sie wirken nur im Riss. Ein schwächerer Fund wird zu Tiefenmarken',
      '🤝 Mit der Herde tauchen: Das Echo eines Herdenmitglieds übernimmt den Platz seiner Rolle und bekommt bei einem Sieg die Hälfte deiner Tiefenmarken. Jedes Mitglied kann zweimal am Tag mittauchen',
      '🏆 Saison ab Kolossherz 8: Jeden Monat ein Thema mit fünf Zielen in Bronze, Silber und Gold, dazu eine Monatswertung mit Chronit für die Besten und der Titel „Held der Saison“. Im Dezember: Tiefenmond mit halben Zielen',
      '🔥 Plasma-Nachbrenner: Beim Flottenstart verbrennst du Plasma und fliegst 30 % schneller, hin und zurück',
      '🌬 Rückenwind: Kolosse, die bei Kolossherz 4 oder darunter festhängen, bekommen drei Tage +50 % Produktion, Chronit und eine kleine Flotte',
      '⚡ Selten genutzte Fenster laden erst beim Öffnen, Firebase und Vue liegen in eigenen Dateien. Das Spiel startet schneller und lädt nach Updates weniger neu',
    ],
  },
  {
    version: '0.79.0', date: '2026-12-20',
    items: [
      '🔐 Neues Gebäude Tresorkammer (ab Kolossherz 2, unter Rohstoffe): Ein gepanzerter Tresor sichert von jedem Rohstoff eine feste Menge vor Plünderung, Stufe 1 schon 1.800, jede Stufe deutlich mehr. Das Deflektorgitter schützt zusätzlich einen Anteil vom Rest',
      '🛡 Neben deiner Lagergrenze siehst du, wie viel die Tresorkammer gerade sichert. Kampfberichte zeigen, wie viel deiner Vorräte geschützt war',
      '🛰 Spionageberichte über Spieler nennen jetzt, wie viel ein Sieg höchstens einbringt: Tresorkammer, Deflektorgitter und die 50-%-Grenze sind schon eingerechnet',
    ],
  },
  {
    version: '0.78.0', date: '2026-12-20',
    items: [
      '🚀 Neue Schiffe: Jäger, Lanze und Leviathan sind von Grund auf neu gebaut, mit Panzerplatten, Cockpitglas, leuchtenden Triebwerken und abgerundeten Kanten. Deine Farbe liegt jetzt als Lackierung auf dem Rumpf',
      '🐋 Die wilden Wale und die Uralten haben einen neuen, runderen Walkörper mit feineren Flossen',
      '✨ Gebäude, Kolossherz und Mutterschiff haben weiche Kanten bekommen und fangen das Licht schöner ein',
      '🔭 Spähflüge belegen keinen Flottenplatz mehr. Du kannst also immer spähen, auch wenn alle Flotten unterwegs sind',
      '🔢 Der Flotten-Reiter zeigt jetzt auch im eingeklappten Fenster eine kleine Zahl, wie viele deiner Flotten unterwegs sind',
    ],
  },
  {
    version: '0.77.0', date: '2026-12-20',
    items: [
      '🧩 Fragmente tauschen: Doppelte Relikt-Teile tauschst du jetzt direkt im Relikt-Fenster gegen fehlende. Ein Teil kostet 3 doppelte, das seltene sechste 5. Reste schon vollendeter Relikte zählen komplett mit',
      '🏙 Die Stadt schwingt sich in einer sanften S-Kurve über den Rücken: Straßen, Bauplätze und Gebäude folgen dem Bogen, Bewohner und Rover laufen mit',
      '🐋 Dein Koloss hat eine echte Walform: vorne ein stumpfer, etwas höherer Kopf, nach hinten wird der Körper schmaler und flacher bis zum Schwanz',
      '🌌 Neue Startseite: Die echte 3D-Stadt leuchtet im Hintergrund, Spielmeldungen tauchen auf, das Anmelden ist sofort sichtbar. Darunter zeigen drei Schritte mit Bildern, wie das Spiel läuft',
    ],
  },
  {
    version: '0.76.1', date: '2026-12-20',
    items: [
      '✨ Design-Runde: Die Missionskarten haben farbige Ränder und weiche Verläufe bekommen',
      '🎯 Dein Jagdziel auf der Karte trägt jetzt ein eigenes Schild statt eines doppelten Namens',
      '❤ Die Lebensleiste der Bosse ist schlanker und leuchtet im Verlauf',
      '💬 Meldungen erscheinen am PC unten und verschwinden, solange das Menü offen ist',
    ],
  },
  {
    version: '0.76.0', date: '2026-12-20',
    items: [
      '🐋 Oben auf der Sternenkarte zeigt ein Knopf, wie viele Wochenwal-Kämpfe du heute noch hast. Antippen fliegt direkt zum Wal',
      '🌊 Neue Karriere „Wochenwal“: Deine Punkte aus allen Wochen zählen zusammen und bringen Belohnungen',
      '🏙 Die Stadt wirkt weniger wie ein Schachbrett: runde Bauplätze aus Gewebe mit Wurzelwulsten, die Gebäude sind leicht zum Kolossherz gedreht',
      '🐳 Der Wal hat größere Brustflossen und geschwungene Stirnkämme bekommen',
      '🔒 Mehr Schutz vor Betrug: Spielstände und Aktionen lassen sich nur noch aus der echten App heraus ändern (App Check)',
    ],
  },
  {
    version: '0.75.0', date: '2026-12-20',
    items: [
      '🐋 Wochenwal: Jede Woche zieht ein anderer großer Wal durchs System, jeder mit eigener Regel (Panzerwal, Dornenwal, Glutwal, Spiegelwal). Jeder kämpft allein gegen eine Abwehr passend zum eigenen Kolossherz, dreimal am Tag. 1 % zerstörte Abwehr = 1 Punkt, ein glatter Sieg bringt bis zu 50 Zusatzpunkte. Die Hälfte der Verluste kommt heim, zerstörte Abwehr bringt Rohstoffe. Montags bekommen die Besten Chronit (30, 20, 12, alle ab 100 Punkten 5)',
      '☀ Sonne und Asteroidengürtel auf der Karte lassen sich antippen und erklären, was sie bewirken',
      '🐳 Der Wal in der Stadtansicht hat Rückenstacheln auf dem Schwanz, leuchtende Laternen an den Flanken, Seepocken und Leuchtfäden am Kinn bekommen',
    ],
  },
  {
    version: '0.74.1', date: '2026-12-20',
    items: [
      '📱 Zurück aus dem Standby: Die App baut ihre Verbindung jetzt selbst neu auf, wenn du sie wieder öffnest. Warst du länger als 10 Minuten weg, lädt sie sich kurz frisch (nicht mitten im Tauchgang oder Kampf). Schließen und neu starten ist nicht mehr nötig',
    ],
  },
  {
    version: '0.74.0', date: '2026-12-19',
    items: [
      '? Flotten parken: Mit dem Anker-Knopf oben auf der Sternenkarte tippst du einen Punkt im freien All an und schickst Schiffe dorthin. Sie warten dort bis zum R?ckruf (h?chstens 24 Stunden), sind f?r andere unsichtbar und k?mpfen nicht. Antippen der geparkten Flotte zeigt Infos und den R?ckruf',
      '? Tr?mmerfelder neben oder unter einem Koloss (zum Beispiel beim Urkoloss) lassen sich jetzt antippen: Das Feld hat Vorrang vor dem gro?en K?rper',
      '?? Der Wal sieht lebendiger aus: L?ngsfurchen wie bei einem Furchenwal, helle Narben und leuchtende Adern, die sich ?ber den R?cken winden',
    ],
  },
  {
    version: '0.73.2', date: '2026-12-19',
    items: [
      '?? Die Stadt auf dem Kolossr?cken wirkt jetzt lebendig statt wie ein Raster: Die Wege sind leuchtende, geschwungene Adern mit Lichtperlen, die Baupl?tze haben runde Leuchtr?nder, und ?ber den R?cken wachsen Sporenpflanzen mit glimmenden Knospen',
    ],
  },
  {
    version: '0.73.1', date: '2026-12-19',
    items: [
      '?? Neue T?rme in der 3D-Kampfansicht: Stachelturm als Knochenhorn mit leuchtender Spitze, Nesselfeld mit wogenden F?den, Plasmawerfer als Kapsel mit Spulenringen, Sporenkanone mit Rohr und pulsierendem Sporensack, Membran als durchscheinende Zelle mit kreisenden Ringen. Bei Treffern leuchten sie auf',
    ],
  },
  {
    version: '0.73.0', date: '2026-12-19',
    items: [
      '?? Die App holt sich neue Versionen jetzt selbst: Sie pr?ft im Hintergrund und l?dt sich neu, sobald eine neue Version online ist (nicht mitten im Tauchgang). Nach diesem Update einmal von Hand komplett neu starten, danach nie wieder',
      '?? Flotten sind auf der Sternenkarte antippbar: eigene Flotten zeigen Ziel, Schiffe, Beute und Ankunft und lassen sich zur?ckrufen. Bei fremden Flotten und Angreifern kannst du Sp?herdrohnen losschicken, die sie unterwegs abfangen',
      '? Zus?tzliche Flottenslots: Im Flotten-Tab kaufst du f?r 20 Chronit einen Slot f?r 24 Stunden (bis zu 5 zus?tzlich)',
    ],
  },
  {
    version: '0.72.1', date: '2026-12-19',
    items: [
      '♻ Trümmer einsammeln: „Passend“ wählt jetzt erst Frachtlarven, dann Tragwale und danach weitere Schiffe, bis die Fracht zum Feld passt. Reicht die ganze Flotte nicht, steht eine Meldung da, wie viel du einsammeln kannst',
      '📱 Handy: Das Fenster für Trümmer und Außenposten ist jetzt so groß wie das Ziel-Fenster und nicht mehr nur halb hoch',
    ],
  },
  {
    version: '0.72.0', date: '2026-12-19',
    items: [
      '★ Elite-Wale: Jeden Tag sind sechs wilde Wale Elite, erkennbar am goldenen Stern auf der Karte. Sie sind gepanzert, rasend, hinter Schilden oder hüten einen großen Hort, zahlen dafür 2,5- bis 4-fache Beute und lassen fast sicher ein Relikt-Fragment fallen',
      '🏅 Die Mission „Legende der Leere“ erwähnt jetzt den nächsten Ring ab Stufe 21',
    ],
  },
  {
    version: '0.71.0', date: '2026-12-19',
    items: [
      '🐋 Wal-Ringe: Die wilden Wale enden nicht mehr bei Stufe 20. Wer Stufe 20 besiegt hat, öffnet den nächsten Ring. Dieselben Wale haben dann die Stufen 21 bis 40, danach 41 bis 60 und so weiter ohne Ende. Jede Stufe macht sie etwa 1,5-mal stärker und die Beute größer',
    ],
  },
  {
    version: '0.70.1', date: '2026-12-19',
    items: [
      '📱 Handy: Die Leiste mit Bauen, Genom, Werft und den anderen Reitern verschwindet nicht mehr hinter Meldungen. Im großen Fenster erscheinen Meldungen jetzt unten, im Querformat links',
    ],
  },
  {
    version: '0.70.0', date: '2026-12-19',
    items: [
      '🏅 Karrieren: Im Missionsfenster gibt es jetzt 15 Reihen ohne Ende (Raubzüge, Wal-Stufe, Leerenturm, Riss-Tiefe, Kolossherz, Flottenwert und mehr). Jede Stufe verlangt etwa das Doppelte der vorigen und zahlt Rohstoffe, Chronit und teils Tiefenmarken',
      '🌀 Der Riss (Test) hat jetzt Tiefen ohne Ende. Der Gegner wächst mit deiner Flottenstärke mit, die Akte werden mehr, und neue Mechaniken kommen dazu. Tiefenmarken werden später für den Ausbau des Kolossherzens gebraucht',
      '📦 Das Frachtgewölbe kommt jetzt gleich nach der Brutzucht in der Einweisung, vor dem ersten Raubzug. Wer einen Tag pausiert, bekommt einmal eine sanfte Erinnerung (nur mit erlaubten Benachrichtigungen)',
    ],
  },
  {
    version: '0.69.1', date: '2026-12-19',
    items: [
      '🌀 Neben deinem Wal leuchtet jetzt ein Riss auf der Sternenkarte (Tauchgänge, noch im Test). Antippen öffnet das Tauchgang-Fenster',
      '📱 Handy: Die obere Leiste passt auch bei langen Ereignis-Zeiten und sehr schmalen Bildschirmen',
    ],
  },
  {
    version: '0.69.0', date: '2026-12-19',
    items: [
      '🧭 Die Mission „Erster Raubzug“ führt jetzt zum Ziel: Beim Antippen fährt die Karte zum nächsten wilden Wal der passenden Stufe und wählt ihn aus. Das gilt auch für spätere Wal-Missionen',
      '🌊 Tauchgänge (Test): Drei Stufen, Normal, Heldenhaft und Mythisch, mit 3, 5 und 6 Akten. Neue Gegner-Mechaniken (Regeneration, Doppelschlag), und die Stärke deiner Flotte zählt bis zum Doppelten. Neue Titel: Tiefenmeister und Herr der Tiefe',
      '📦 Die Lager-Warnung ist eine Zeile statt eines großen roten Kastens, und die Berichteliste erklärt, wann Berichte entstehen',
    ],
  },
  {
    version: '0.68.1', date: '2026-12-18',
    items: [
      '📱 Handy: Die obere Leiste passt jetzt auch bei einem Angriffsalarm auf schmalen Handys, und das Missionsfenster liegt über dem unteren Fenster statt dahinter',
      '🌊 Tauchgänge (Test): Wer abtaucht, kann nicht mehr vor einem anfliegenden Angriff fliehen, die Berufung lässt sich im Riss nicht wechseln, und die Prüfung ist für schwache Wale freundlicher abgestimmt',
    ],
  },
  {
    version: '0.68.0', date: '2026-12-18',
    items: [
      '🌊 In Vorbereitung: Tauchgänge in einen Riss (nur für Testkonten sichtbar). Die Kampf-Engine, der Server und die Oberfläche der ersten Prüfung sind fertig und werden getestet',
      '🧬 Neuer Ehrentitel „Tiefenläufer“ für das Bestehen der Prüfung',
    ],
  },
  {
    version: '0.67.0', date: '2026-12-18',
    items: [
      '🏆 Die Ranglisten sind neu gestaltet: Die ersten Drei stehen auf einem Treppchen, danach folgt eine übersichtliche Liste mit Bau-, Gen-, Armee- und Raubzug-Werten. Dein eigener Platz ist hervorgehoben und steht oben als Hinweis',
      '🧬 Die Berufung lässt sich jetzt jederzeit wechseln: nach 7 Tagen kostenlos, früher gegen 30 Chronit',
    ],
  },
  {
    version: '0.66.0', date: '2026-12-17',
    items: [
      '🧬 Berufungen: Ab Kolossherz 4 wählst du, wofür dein Wal steht. Bollwerk (stärkere Verteidigung), Quellwal (bessere Heilung), Klingenwal (mehr Angriff) oder Seher (größere Sonar-Reichweite). Die erste Wahl ist frei, ein Wechsel geht nach 7 Tagen',
      '🎬 Beim Start des Spiels fliegt die Kamera in die Stadt ein, und neue Gebäudestufen werden mit Ring, Lichtstrahl und Funken gefeiert',
      '🎉 Feier-Effekte bei einem neuen Kolossherz und bei abgeschlossenen Missionen',
    ],
  },
  {
    version: '0.65.0', date: '2026-12-17',
    items: [
      '🎮 Die Minispiele sind jetzt in 3D: Kristalle, Goldmünzen, Quallen, Felsen, Karten, Ringe, dein Jäger und das schwarze Loch sind beleuchtete Körper, die sich drehen und funkeln. Wer kein WebGL hat, sieht wie bisher die 2D-Version',
      '🗼 Der Leerenturm ist jetzt eine echte 3D-Szene: Eine Säule aus leuchtenden Etagen im Weltraum, die Kamera umkreist sie und steigt nach Siegen hinauf. Wächter tragen Stacheln, und Siege senden Funken und Druckwellen aus',
      '📱 Handy: Fenster scrollen nicht mehr seitwärts (Leerenturm, Ehrentitel, Mentoren, Konto, große Fenster). Die Ranglisten haben ein neues Aussehen mit Platzierungs-Plaketten, und die Spalten stimmen jetzt für Kommandanten, Herden und Leerenturm',
      '🖼 Die Startseite zeigt jetzt echte Bilder aus dem Spiel: Stadt, Kampf, Sternenkarte, Leerenturm und Minispiel',
    ],
  },
  {
    version: '0.64.0', date: '2026-12-17',
    items: [
      '🎮 Minispiele sehen jetzt deutlich besser aus: Jedes Spiel hat eigene Farben und Stimmung, Splitter sind facettiert und funkeln, Goldmünzen drehen sich. Treffer lösen Funken und Ringe aus, Fehler schütteln den Bildschirm',
      '⏱ Neu im Spiel: Countdown 3, 2, 1 vor dem Start, eine Zeitleiste die in den letzten Sekunden rot pulsiert, eine Combo-Anzeige und ein Ergebnis mit hochzählenden Punkten, Sternen und Konfetti',
      '🗼 Der Leerenturm hat jetzt eine eigene Szene: Die Kamera steigt Etage für Etage nach oben, Siege lassen Funken sprühen, Wächter leuchten rosa, und eine Niederlage flackert rot',
      '✨ Die Startseite zeigt jetzt die neueste Version mit ihren Neuerungen, das aktuelle Ereignis im System und Zahlen, die direkt aus dem Spiel kommen. Dazu ein Knopf „Kostenlos loslegen“',
    ],
  },
  {
    version: '0.63.0', date: '2026-12-17',
    items: [
      '⚔ Klarere Kampfauswertung: Die Tabelle zeigt für beide Seiten „Vorher“, „Verloren“ und „Übrig“. Statt „1.233 → 1.111“ steht jetzt „−122 verloren, 1.111 übrig“, dazu die Prozente',
      '🩹 Reparatur und Wiederaufbau sind sichtbar: Wie viele Schiffe das Heilnest repariert und wie viele Türme neu gebaut wurden, steht direkt in der Zeile und ist schon abgezogen',
      '🏅 Du siehst sofort, ob es ein Sieg oder eine Niederlage war. Bei einem Herdenangriff siehst du deinen eigenen Anteil statt der ganzen Flotte',
      '📓 In der Berichteliste steht unter jedem Kampf eine Zeile mit deinen Verlusten und denen des Gegners',
    ],
  },
  {
    version: '0.62.0', date: '2026-12-17',
    items: [
      '🌌 Neuer Weltraum hinter Stadt und Kolossansicht: Der Himmel leuchtet in der Farbe deines Kolosses, mit driftenden Nebeln, Sternen in drei Größen (die hellen funkeln), einer Milchstraße, einer Sonne mit Korona und langsam vorbeiziehenden Asteroiden',
      '🌠 Alle halbe Minute zieht eine Sternschnuppe vorbei. Beim Drehen der Ansicht bewegen sich die Ebenen unterschiedlich schnell, das gibt Tiefe',
      '⛈ Im Sturm zucken violette Blitze durch den Nebel. Ein Komet oder ein Piratenschwarm im System ist jetzt auch am Himmel zu sehen',
      '☀ Das Licht auf der Stadt wechselt sanft mit der Tageszeit',
    ],
  },
  {
    version: '0.61.0', date: '2026-12-17',
    items: [
      '⚖ Impressum, Datenschutzerklärung und Nutzungsbedingungen sind da. Du findest sie auf der Startseite, bei der Namenswahl und im Menü unter „Konto & Datenschutz“',
      '🔒 Neu im Menü „Konto & Datenschutz“: „Meine Daten herunterladen“ und „Konto löschen“. Beim Registrieren bestätigst du Alter (ab 16) und Bedingungen, und es geht eine Bestätigungs-E-Mail raus',
      '🧹 Archivierte Konten werden nach zwölf Monaten endgültig gelöscht',
      '🅰 Die Schriften kommen jetzt von unserem eigenen Server statt von Google. Dabei wird keine IP-Adresse mehr an Google übertragen',
    ],
  },
  {
    version: '0.60.0', date: '2026-12-16',
    items: [
      '💡 Im Außenposten-Menü steht jetzt, dass andere Kommandanten deinen Posten sehen und plündern können, und wie du mit einer Besatzung dagegenhältst',
    ],
  },
  {
    version: '0.59.0', date: '2026-12-16',
    items: [
      '⚠ Angriffe auf deine Außenposten siehst du jetzt rechtzeitig: Die anrückende Flotte erscheint wie ein Angriff auf deinen Koloss in der Flottenliste und löst den Alarm vor dem Einschlag aus',
      '🛡 Stationierte Besatzung ist auf der Karte sichtbar: Ein grüner Ring um den Außenposten und die Schiffszahl im Namen',
    ],
  },
  {
    version: '0.58.0', date: '2026-12-16',
    items: [
      '🏆 Splitterjagd-Bestenliste repariert: Sie zählte nur bis 45 Punkte, danach blieb dein erster Wert stehen. Jetzt zählt die echte Punktzahl, und dein bester Wert des Tages bleibt erhalten',
      '🏆 Bist du nicht unter den ersten fünf, steht deine Platzierung als „Du“ darunter. Die Belohnung bleibt unverändert',
    ],
  },
  {
    version: '0.57.0', date: '2026-12-16',
    items: [
      '🏙 Feinere Stadtgebäude: Der Hangar hat Dachrippen, Landelichter und ein Shuttle auf dem Pad. Lager, Dock, Subraum-Relais und Replikator bekommen Leuchtpfosten, Frachtstapel, Datenfunken und Förderband',
    ],
  },
  {
    version: '0.56.0', date: '2026-12-16',
    items: [
      '🛰 Außenposten sind jetzt auf der Karte für alle sichtbar. Tippe einen an: Eigene und Herdenposten bekommen eine Besatzung, fremde kannst du angreifen',
      '🛡 Besatzung: Stationiere Schiffe an deinem Außenposten oder dem eines Herdenmitglieds. Sie kämpfen mit, bis du sie zurückrufst. Dazu hat jeder Außenposten Wachdrohnen, die mit der Stufe wachsen',
      '⚔ Ein Angriff plündert bis zur Hälfte des Vorrats, begrenzt durch den Laderaum. Der Außenposten bleibt stehen. Schildkuppel, Tarnnebel und Neulingsschutz des Besitzers schützen ihn, und der Besitzer wird gewarnt',
    ],
  },
  {
    version: '0.55.0', date: '2026-12-16',
    items: [
      '🌙 Winterschlaf: Wer 14 Tage nicht mehr kommt, dessen Koloss legt sich im Tarnnebel schlafen. Er ist nicht angreifbar und produziert langsamer. Beim nächsten Login wacht er auf und hat einen Tag Schutz',
      '📦 Archiv: Nach 90 Tagen ohne Login wird der Spielstand sicher abgelegt. Koloss, Name und Kolonien werden auf der Karte frei. Beim nächsten Login wird alles wiederhergestellt, mit drei Tagen Schutz',
      '🏆 Archivierte Spieler tauchen nicht mehr in den Ranglisten auf',
    ],
  },
  {
    version: '0.54.0', date: '2026-12-16',
    items: [
      '🏅 Neue freie Missionen für die Wal-Kette: Besiege einen Wal der Stufe 3, 5, 7, 9, 12, 16 und 20. Jede Mission gibt Rohstoffe und Chronit, bei der Legende der Leere über 3 Mio. Erz',
      '🎯 Im Jagd-Menü steht jetzt, bis zu welcher Stufe du schon gesiegt hast und welche Stufe als Nächstes dran ist (auch in Vorrh-12)',
      '💡 Der Tipp zu den Außenposten im Ladebildschirm stimmt jetzt mit der neuen Lieferung beim Durchzug überein',
    ],
  },
  {
    version: '0.53.0', date: '2026-12-16',
    items: [
      '🛰 Außenposten neu gedacht: Sie sammeln jetzt einen Vorrat (bis 72 Stunden Förderung) und liefern ihn, sobald dein Koloss durch ihren Gürtel zieht. Deine Flugbahn zählt, plane sie mit dem Fernrohr',
      '📊 Im Bauen-Tab zeigt jeder Außenposten seinen Vorrat als Balken und wann dein Koloss das nächste Mal durch den Gürtel zieht. Auf der Karte steht der Vorrat am Satelliten',
      '⚠ Bestehende Außenposten starten mit leerem Vorrat und füllen sich ab jetzt',
    ],
  },
  {
    version: '0.52.0', date: '2026-12-16',
    items: [
      '📱 Tippst du auf dem Handy einen Wal an, öffnet sich das Fenster groß bis zur oberen Leiste, genau wie beim Bauen. Mit „Angreifen“ oder dem ✕ schließt es sich wieder',
      '🐋 Dein Koloss wächst sichtbar mit dem Kolossherz: Größe und Aura ändern sich mit dem Rang. Ab Herz 3 ein Lichtkranz, ab 5 leuchtende Rückenplatten, ab 8 goldene Hörner, ab 12 kreisende Lichter, ab 16 ein Strahlenkranz. Das Herz steht auch am Namen und im Fenster anderer Kolosse',
      '🎨 Die Wale auf der Karte sind feiner: Rückenplatten und leuchtende Punkte an den Flanken',
      '✨ Die Startseite hat mehr Schwung: ziehende Farbwolken, funkelnde Sterne, Sternschnuppen, ein Laufband mit den Spielthemen und Zahlen zum Spiel',
      '⏳ Der Ladebildschirm erscheint nur noch für angemeldete Spieler. Wer die Seite zum ersten Mal besucht, sieht sofort die Startseite',
    ],
  },
  {
    version: '0.51.0', date: '2026-12-15',
    items: [
      '🐋 Wal-Kette: Wilde Wale haben jetzt 20 Stufen. Seraph-7 hat Stufe 1 bis 9, Vorrh-12 die Stufen 10 bis 20. Ein Wal ist erst angreifbar, wenn du einen Wal der Stufe davor besiegt hast',
      '🗺 Die Karte zeigt nur, was du angreifen darfst: deine Stufen, dazu die nächste als gedimmtes Ziel mit Schloss. Höhere Wale tauchen erst auf, wenn du sie freischaltest',
      '🎯 Neu: Jagd-Knopf auf der Karte. „Automatisch“ zeigt die Wale rund um deinen Fortschritt, du kannst auch nur eine Stufe oder alle freigeschalteten anzeigen. Ein Jagdkompass mit Pfeil und Ring führt dich zum nächsten Ziel',
      '⚖ Die Wale werden von Stufe zu Stufe deutlich stärker und geben mehr Beute: Stufe 1 rund 3.500 Erz, Stufe 9 rund 118.000, Stufe 20 über 2 Millionen. Ab Stufe 10 wird es sehr hart, damit auch ein voll ausgebauter Koloss noch Ziele hat',
      '⛽ Beute-Tank: Ein Wal füllt sich in 24 Stunden wieder auf. Ein kleiner Balken am Wal zeigt, wie voll er ist (grün = voll). Wer zu früh wiederkommt, bekommt nur den Teil, der nachgewachsen ist',
      '🔁 Kein Dauerfarmen: Greifst du denselben Wal am selben Tag noch einmal an, ist er stärker (+15 % je Angriff). Ab dem 9. Angriff auf Wale an einem Tag gibt es nur halbe Beute',
      '🏆 Der erste Sieg über eine neue Stufe gibt einmalig eine Prämie: Chronit, Sternensplitter und ab Stufe 4 Leerenperlen',
      '✨ Die Bestätigungsanimation vom Bauen (Karte leuchtet auf, die Kosten steigen als Text hoch) gibt es jetzt überall: beim Forschen, Züchten, bei Ausrüstung, Kolonien, Außenposten, Kommandanten, Herdenprojekten, Mutterschiff, Handel und Replikator',
      '⏳ Neuer Ladebildschirm beim Start mit Fortschrittsbalken, Tipps und Vorladen der 3D-Modelle. Stadt, Karte und Kampf starten danach ohne Nachladen',
      '🔧 Behoben: Beim App-Start blitzte kurz ein Fenster („Du spielst auf einem anderen Gerät“) auf. Es erscheint jetzt nur noch, wenn wirklich ein anderes Gerät übernommen hat',
      '✨ Die Startseite ist lebendiger: Karten steigen nacheinander auf und der Anmelde-Knopf glänzt',
    ],
  },
  {
    version: '0.50.0', date: '2026-12-15',
    items: [
      '🐋 Wilde Wale haben jetzt Stufen von 1 bis 10 (auf der Karte und im Zielfenster zu sehen). Je höher die Stufe, desto stärker die Verteidigung mit Stacheln, Membranen, Plasmawerfern, Nesseln und Sporenkanonen, und desto mehr Beute: Stufe 1 gibt rund 3.500 Erz, Stufe 9 rund 68.000 Erz',
      '⚖ Die großen Wale sind deutlich härter geworden. Stufe 9 braucht zum Beispiel rund 200 Jäger und 30 Lanzenkreuzer, Stufe 1 fällt mit 6 Jägern. Vorrh-12 beginnt bei Stufe 7',
      '🛡 Neulingsschutz ist jetzt auf der Karte zu sehen: ein grüner, gestrichelter Ring mit kleinem Schild um den Wal, und im Zielfenster steht „Neulingsschutz“. Die blaue Blase bleibt der gekaufte Schild',
      '🌀 Vorrh-12: Mit zwei Fingern kannst du jetzt zoomen und die Karte mitschieben, ohne dass die Anzeige springt',
      '💰 Im großen Fenster auf dem Handy bleibt eine schmale Rohstoffleiste oben stehen',
      '❗ Bei Genom und Werft steht jetzt wie beim Bauen, was zu einer Forschung oder Zucht noch fehlt',
    ],
  },
  {
    version: '0.49.0', date: '2026-12-15',
    items: [
      '📱 Auf dem Handy gibt es kein halbes Fenster mehr: Unten liegt eine schmale Leiste mit Bauplatz, Forschung, Angriffswarnung und kleinen Kästen für Bauen, Werft, Flotten und Co. Ein Tipp auf einen Kasten öffnet das Fenster ganz bis zur oberen Leiste, der Pfeil klappt es wieder ein',
      '🧹 Im großen Fenster verschwinden Ansichtswahl, Rohstoffe und Missionen darunter, damit nichts durchscheint',
      '🃏 Bau- und Schiffskarten auf dem Handy sind nur noch so hoch wie ihr Inhalt, ohne leere Flächen',
      '🏷 Die Kärtchen „Rückflug“, „Angriff“ und „Wache“ in der Flottenliste sind wieder klein und passen ins Fenster',
    ],
  },
  {
    version: '0.48.0', date: '2026-12-15',
    items: [
      '⚔ Kämpfe laufen jetzt in 3D: Schiffe aus Blender, der Rücken des Kolosses mit Abwehrtürmen, Schildkuppel, Laser, Plasmakugeln und Explosionen. Unten im Bild lässt sich auf 2D umschalten',
      '🛰 Neu: Außenposten in den Gürteln. Ab Kolossherz 6 baust du im Erzgürtel, Kristallschleier oder Plasmariff einen Außenposten (weitere ab Herz 9 und 12). Er fördert rund um die Uhr, und zieht dein Koloss durch diesen Gürtel, steigt der Gürtelbonus dort von ×3 auf ×4',
      '⬇ Das Fenster unten hat jetzt drei Größen: eingeklappt (nur eine Zeile mit Bau, Forschung und Angriffswarnung), normal und groß. Jeder Pfeil geht genau eine Stufe, ein Tipp reicht also zurück. So siehst du viel mehr von der Karte',
      '📱 Die ganze Seite lässt sich nicht mehr versehentlich mit zwei Fingern oder Doppeltipp zoomen. Karten und Stadt zoomen weiter wie gewohnt',
      '🚀 Schwarmjäger und Lanzenkreuzer haben neue Modelle mit Flügeln, Cockpit, Triebwerken und Emitterringen',
      '🎖 Führt ein Kommandant den Angriff, steht er im Kampfbericht und im Vorspann der Kampfszene',
      '🏗 Bauliste aufgeräumt: Kategorien in einer Zeile, die Tipps zur Bauzeit stehen jetzt unter der Liste',
    ],
  },
  {
    version: '0.47.0', date: '2026-12-15',
    items: [
      '✖ Das Schließen-Kreuz auf der Gebäudekarte in der 3D-Stadt ist jetzt hell und gut zu sehen',
      '🎖 Kommandanten begleiten jetzt auch Expeditionen und das Einsammeln im Gürtel. Brak Dunn bringt dort mehr Laderaum mit, Tamsin Oru mehr Tempo',
      '✦ Fähigkeiten: Auf Stufe 3, 6 und 9 wählt jeder Kommandant eine von zwei Fähigkeiten. Die Wahl gilt für immer, also in Ruhe entscheiden',
      '📖 Logbuch: Jeder Kommandant hat vier Kapitel Lebensgeschichte, die mit Stufe 1, 4, 7 und 10 freigeschaltet werden',
      '🌀 Vorrh-12 gibt es jetzt auch in 3D, mit blauer Sonne, Gürteln, Sprungtor und dem Torhüter Ul’Vas als eigenem Modell. Unten rechts lässt sich auf 2D umschalten',
    ],
  },
  {
    version: '0.46.0', date: '2026-12-15',
    items: [
      '🎖 Neu: Kommandanten. Ab Kolossherz 5 wirbst du in der Werft deinen ersten Kommandanten kostenlos an, weitere Plätze gibt es ab Kolossherz 8, 11 und 14',
      '🎯 Kira Vell (Jäger-Ass) stärkt den Angriff, Tamsin Oru (Navigatorin) das Tempo, Brak Dunn (Quartiermeister) den Laderaum und Saia Lume (Schildmeisterin) die Hülle',
      '✈ Ein Kommandant begleitet eine Flotte: im Zielfenster unter „Kommandant“ auswählen. Nach jedem Einsatz kommt er mit Erfahrung heim und steigt bis Stufe 10 auf. Erfahrung gibt es nur durch Einsätze, nie für Chronit',
      '🐉 Die Uralten auf der 3D-Karte haben eigene Modelle aus Blender: Brutmutter Ysra mit leuchtenden Brutsäcken, Urkoloss Vhaal mit Panzerplatten und Hörnern und Sternfresser Kor’thal mit Riesenmaul',
    ],
  },
  {
    version: '0.45.0', date: '2026-12-15',
    items: [
      '🪐 Das Sonnensystem ist jetzt räumlich: Die 3D-Karte blickt schräg von oben, Wale, Planeten, Gürtel und Sprungtor liegen in einer geneigten Ebene. Bahnen, Routen und Antippen passen dazu. Der Knopf „2D“ zeigt weiter die flache Karte',
    ],
  },
  {
    version: '0.44.0', date: '2026-12-15',
    items: [
      '🚀 Alle Flotten fliegen doppelt so schnell. Ein typischer Raubzug dauert jetzt knapp eine Stunde statt zwei',
      '🗼 Der Leerenturm kämpft mit deiner ganzen Flotte, auch mit Schiffen, die gerade unterwegs sind',
      '🧬 Ausrüstung muss jetzt erst erforscht werden: Chitinplatten brauchen Panzerhaut, Plasmadrüsen Klingenkiefer, Strömungsflossen Sternenstrom, Frachtnetze Frachtmagen',
      '🐋 Kolonien kommen später: die erste ab Kolossherz 8, weitere ab 11, 14 und 18. Bestehende Kolonien bleiben',
      '📋 Nach der Einweisung stecken die Missionen hinter dem neuen Knopf „Missionen“ oben. Jede Mission lässt sich antippen und führt direkt dorthin, wo man sie erledigt',
      '📜 Neue Berichte zeigen eine Zahl am Tab „Berichte“',
      '🏗 Gebäude in der Stadt antippen: die Karte zeigt jetzt Wirkung, Kosten und Bauzeit und baut direkt aus. Ausbauen erscheint nur, wenn Bauplatz oder Warteschlange frei sind. Die Karte schließt mit ✕, Escape oder einem Tipp daneben',
      '⚠ Fehler wie „zu wenig Rohstoffe“ erscheinen sofort oben als Meldung, fehlende Rohstoffe stehen direkt an der Gebäudekarte',
      '🖼 Stadt, System und Galaxie sehen gleich aus: Rohstoffleiste oben, Ticker darunter',
      '📱 Groß gezogen deckt das Basisfenster auf dem Handy alles bis zur oberen Leiste ab',
      '🔨 Der Hammer an „Rohstoffe“, „Flotte“ usw. zeigt, wo gerade gebaut wird',
      '☄ Asteroidenfeld: Der Jäger fliegt höher, darunter ist Platz für den Finger',
      '🧩 Die Relikt-Puzzles sind jetzt echte Sechseck-Puzzles, jedes Fragment ein leuchtendes Teil',
      '🛸 Das Herden-Mutterschiff ist neu aus Blender und wächst mit jeder Stufe: Seitentriebwerke, Hangar, Sensorturm, Flossen und Krone',
      '✨ Neue Startseite mit Sternenwal in 3D',
    ],
  },
  {
    version: '0.43.0', date: '2026-12-14',
    items: [
      '🌌 Die Galaxie ist jetzt echt 3D: zehntausende funkelnde Sterne in drei Spiralarmen, leuchtende Gasnebel, dunkle Staubbänder und ein glühender Kern. Ziehen dreht die Galaxie, zwei Finger oder das Mausrad zoomen',
      '🏷 Die Schilder der Sternsysteme weichen sich jetzt aus und überdecken sich nicht mehr, auch nicht auf dem Handy',
      '🐋 Auf der 3D-Sternenkarte schwimmen jetzt richtige Wale mit Kopf, Flossen, Fluke und leuchtenden Augen statt einfacher Körper',
      '🔋 Die 3D-Stadt braucht weniger als die Hälfte der Zeichenaufrufe: flüssiger und sparsamer beim Akku',
    ],
  },
  {
    version: '0.42.0', date: '2026-12-14',
    items: [
      '🏗 Alle Gebäude neu aus Blender: vom Erzbohrer mit drehendem Bohrkopf über das Kristallsieb mit schwebendem Kern bis zum Warpkern mit pulsierender Energiesäule',
      '📈 Jedes Gebäude wächst sichtbar mit: Ab bestimmten Stufen kommen Förderbänder, Pylone, Türme, Kräne, Kristalle oder Ringe dazu',
      '🗼 Leerenturm, Nomaden-Basar und Raumdock haben ebenfalls neue Modelle',
      '⚡ Alle 3D-Modelle sind jetzt stark komprimiert und laden auf dem Handy deutlich schneller',
    ],
  },
  {
    version: '0.41.0', date: '2026-12-14',
    items: [
      '🐋 Dein Koloss hat einen neuen Körper aus Blender: mächtiger Kopf mit leuchtenden Schlitzaugen, Brauenwülsten und Maullinie, langer Schwanz mit Rückenzacken und einer großen Fluke',
      '🌊 Die Brustflossen und die Fluke bewegen sich langsam, an den Flanken leuchten Organe und wachsen Kristalle. Alles in der Farbe deines Kolosses',
    ],
  },
  {
    version: '0.40.0', date: '2026-12-14',
    items: [
      '📊 Rohstoffleiste jetzt auch in der Galaxie: Erz, Kristall, Plasma und Chronit stehen in der Galaxie-Ansicht jetzt genauso oben wie in der Stadt',
      'Volle Lager leuchten dort ebenfalls rot, damit du nichts verschwendest',
    ],
  },
  {
    version: '0.39.0', date: '2026-12-14',
    items: [
      '🚀 Neue Schiffsmodelle aus Blender: Schwarmjäger, Lanzenkreuzer mit Plasmalanze und der gepanzerte Leviathan-Brecher mit Goldramme',
      '🛸 Über deiner Stadt kreist jetzt deine echte Flotte: Hast du Kreuzer oder Großschiffe, fliegen sie mit. Die Lackierung hat die Farbe deines Kolosses',
    ],
  },
  {
    version: '0.38.0', date: '2026-12-14',
    items: [
      '❤️ Neues Kolossherz in der 3D-Stadt, eigens in Blender modelliert: ein lebendes, pochendes Herz mit Leuchtadern in einem Käfig aus Metallrippen',
      '📈 Das Herz wächst mit jeder Stufe. Ab Stufe 5 kommen Kapseln dazu, ab 10 Kristallpylone, ab 15 schwebende Goldringe, ab 20 Strebebögen und ab 25 eine Kristallkrone',
    ],
  },
  {
    version: '0.37.0', date: '2026-12-14',
    items: [
      '⚔️ Längere, echtere Kämpfe: bis zu 8 Runden statt 4',
      '🏳 Rückzug: Hat der Angreifer 70 % seiner Stärke verloren, dreht er ab. Die Überlebenden fliegen heim, der Angriff gilt als abgewehrt. Verteidiger kämpfen auf ihrem eigenen Koloss bis zuletzt',
      '⚖️ Nach Punkten entscheidet nur noch, wer nach 8 Runden noch beide Seiten im Feld hat',
    ],
  },
  {
    version: '0.36.1', date: '2026-12-14',
    items: [
      '🩹 Die Tab-Leiste (Bauen, Genom …) verdeckt die Zeile mit Lager und Chronit nicht mehr',
      '🧹 Chronit steht in der Stadt nur noch einmal oben',
    ],
  },
  {
    version: '0.36.0', date: '2026-12-14',
    items: [
      '🎬 Neue Kampf-Wiedergabe wie im Actionfilm: Anflug mit Warpblitz, Kamerafahrten, Lebensbalken beider Seiten, Laser, Lanzenstrahlen, Plasmakugeln und Sporenbomben, Explosionen mit Druckwelle und Trümmern, Zeitlupe beim entscheidenden Treffer. Alle Schiffe und Türme haben jetzt ein eigenes Aussehen. Mit „Überspringen“ geht es direkt zum Ergebnis',
      '⚔️ Keine Unentschieden mehr: Steht nach 4 Runden noch jemand, entscheidet die verbliebene Stärke nach Punkten. Bei Gleichstand hält der Verteidiger',
      '🤏 3D-Stadt auf dem Handy: Mit zwei Fingern zoomen, drehen und verschieben. Gesten funktionieren jetzt auch, wenn der Finger auf einem Namensschild liegt. Am PC dreht die rechte Maustaste oder die Drehknöpfe',
      '🧹 Weniger doppelt: In der Stadt stehen die Rohstoffe nur noch oben (rot, wenn das Lager voll ist). Auf dem Handy zeigt das Basisfenster im System keine zweite Stadtansicht mehr',
      '✨ Schöneres Sonnensystem: Milchstraße, Sternschnuppen, brodelnde Sonne mit Protuberanzen und Lichtreflex, leuchtende Planetenbahnen, Ringe um große Planeten und eine Leuchtspur hinter jedem Koloss',
      '🏷 Namensschilder in der Stadt und Beschriftungen auf der Karte überlappen nicht mehr. Weniger wichtige werden zur kleinen Plakette oder ausgeblendet',
      '📜 Beim Scrollen im Basisfenster scheint kein Text mehr durch die Tab-Leiste',
      '🐋 Die Haut des Kolosses in der 3D-Stadt hat keine Streifen mehr',
    ],
  },
  {
    version: '0.35.0', date: '2026-12-14',
    items: [
      '🏙 Neue 3D-Stadt: Schrägsicht von oben auf den Rücken deines Kolosses. Gebäude stehen auf Bauplätzen an leuchtenden Straßen, deine Besatzung und Rover sind unterwegs, über der Stadt kreist deine Flotte',
      '🌫 Noch gesperrte Bauplätze liegen unter Nebel und Geröll – mit jeder Kolossherz-Stufe wird mehr Fläche frei. Leere Plätze zeigen ein Bau-Hologramm, Baustellen Gerüst, Kran und Arbeiter',
      '🏗 Gebäude wachsen sichtbar mit: Ab bestimmten Stufen kommen Anbauten dazu',
      '🔍 Weit herauszoomen geht jetzt überall, auch auf dem Handy',
      '📅 Neu: Wochenaufträge. Drei größere Aufgaben pro Woche (Montag bis Sonntag) mit je 12 Chronit und einer Wochentruhe mit 40 Chronit. Sie zählen automatisch mit deinen Tagesmissionen mit',
      '🔥 Deine Tagesserie steht jetzt im Missionsfenster, inklusive Bonus für morgen',
      '🙏 3D-Modelle: Kenney Space Kit (CC0)',
    ],
  },
  {
    version: '0.34.0', date: '2026-12-14',
    items: [
      '🐋 Die 3D-Stadt ist neu: Dein Koloss ist jetzt seitlich aufgeschnitten. Jedes Gebäude ist ein Raum auf einem von vier Decks, deine Besatzung läuft darin herum, ein Aufzug fährt zwischen den Decks',
      '🔍 Zoom: mit Mausrad, zwei Fingern oder den Lupen-Knöpfen bis ganz heraus – auch auf dem Handy siehst du jetzt den ganzen Koloss mit Leerenturm, Raumdock und Basar',
      '⬆️ Grüner Pfeil am Raumschild: Dieser Raum lässt sich jetzt ausbauen. Verschlossene Räume zeigen ein Schloss mit der nötigen Kolossherz-Stufe, leere Räume ein Bau-Hologramm',
      '🏗 Laufender Ausbau: Gerüst, Hologramm der nächsten Stufe, Fortschrittsbalken und zwei Arbeiter im Raum',
    ],
  },
  {
    version: '0.33.0', date: '2026-12-14',
    items: [
      '🏙 Neu: Deine Stadt ist jetzt die Startansicht. Ziehe über den Rücken deines Kolosses, zoome mit Mausrad oder zwei Fingern und drehe die Kamera. Jedes Gebäude trägt ein Namensschild mit Stufe und Baufortschritt – antippen öffnet eine Karte mit „Ausbauen“ und passenden Aktionen',
      '🗼 Leerenturm, Raumdock und Nomaden-Basar stehen jetzt sichtbar in deiner Stadt und lassen sich direkt antippen',
      '🧭 Unten wechselst du zwischen Stadt, Sonnensystem und Galaxie',
      '🌌 Neu: die Galaxie-Ansicht „Leerenspirale“. Seraph-7 öffnet die Sternenkarte, Vorrh-12 das Sprungtor, weitere Systeme warten noch im Dunkeln',
      '✨ 2D-Grafik neu: Schiffe haben eigene Silhouetten je Typ mit Glas-Glanz und Triebwerksglühen, Türme sind jetzt Kristalle, Kuppeln, Nesselfelder und Mörser. Flotten auf der Karte fliegen im Verband',
      '🏴‍☠️ Das Piraten-Mutterschiff ist während des wöchentlichen Piratenschwarms wieder auf der Karte zu sehen (es fehlte durch einen Fehler)',
      '🧱 Bau- und Werftkarten haben feste Größen und springen nicht mehr, Zahlen in der oberen Leiste wackeln nicht mehr, wenn Zeiten ablaufen',
      '📱 Handy: Der Ticker (Ruhmeshalle, nächster Konflikt) sitzt jetzt immer direkt über dem Basisfenster und wandert mit, wenn du es vergrößerst',
    ],
  },
  {
    version: '0.32.1', date: '2026-12-14',
    items: [
      '🖥 Obere Leiste neu sortiert: Sie passt jetzt auf jeden PC-Bildschirm. Hauptaktionen bleiben in der Leiste, alles Weitere (Ehrentitel, Mentoren, Ton, Hilfe, Abmelden …) steckt im Menü rechts neben deinem Avatar',
      '✨ Feinschliff: neue Knöpfe mit Glas-Optik und Tastatur-Fokus, bündige Eingabefelder im Angriffsfenster, ruhigere Überladen-Warnung, Bau-Unterpunkte ohne Umbruch, breiteres Basisfenster auf großen Bildschirmen, höchstens drei Meldungen gleichzeitig',
      '📱 Handy: Ist ein Zielfenster offen, verschwinden Ortungs- und 3D-Knopf, damit nichts mehr das Fenster überdeckt',
    ],
  },
  {
    version: '0.32.0', date: '2026-12-14',
    items: [
      '🗼 Neu: der Leerenturm (Knopf oben in der Leiste). Etage für Etage gegen immer stärkere Echo-Flotten – ohne Ende. Jede Etage hat eine eigene Regel (Schwarmflut, Kolossgrab, Bollwerk, Schildsturm …), jede 5. bewacht ein Wächter mit Chronit',
      '🗼 Deine Schiffe kämpfen gegen Spiegelbilder und gehen nicht verloren. Siege kosten nichts, Niederlagen verbrauchen einen von 5 Tagesversuchen. „Sturmlauf“ kämpft bis zu 10 Etagen am Stück',
      '🪙 Turmsold: einmal am Tag abholen – je höher du im Turm stehst, desto mehr. Dazu eine neue Tagesmission, eine Turm-Rangliste, Ruhmeshalle-Einträge für Etage 10/25/50/75/100 und die Titel „Turmstürmer“ und „Herr des Leerenturms“',
      '🛸 Späherdrohnen fliegen jetzt 3000 statt 850 E/h – rund 3,5-mal so schnell. Ein Spionagebericht ist meist nach wenigen Minuten da',
    ],
  },
  {
    version: '0.31.0', date: '2026-12-14',
    items: [
      '🧬 Koloss-Evolution: Dein Koloss verändert sein Aussehen auf der Sternkarte – je nachdem, welchen Genzweig du am weitesten erforschst. Vier Stufen bei 5, 15, 30 und 50 Genstufen',
      '🏛 Ruhmeshalle in der Rangliste: Rekorde und „Erste ihrer Art“ – wer einen Boss als Erster bezwingt oder als Erster wiedergeboren wird, bleibt dort verewigt',
      '🔥 Wiedergeburt ab Kolossherz 15: Neu schlüpfen mit +10 % Produktion je Wiedergeburt (bis +50 %) und 100 Chronit. Waren, Relikte, Ruf, Chronit und Kolonien bleiben. Neuer Titel „Phönix der Leere“',
    ],
  },
  {
    version: '0.30.0', date: '2026-12-14',
    items: [
      '📲 Als App installieren (Menü ☰): Kolossmark landet auf dem Startbildschirm und startet ohne Browserleiste. Auf dem iPhone: „Teilen → Zum Home-Bildschirm“. Spielbausteine werden zwischengespeichert – der Start ist schneller',
      '🛡 Hinter den Kulissen: tägliche Sicherung aller Spielstände (7 Tage aufbewahrt), Schutz vor Dauerfeuer und eine Kostenbremse, die den Server bei ungewöhnlich vielen Aufrufen bis Mitternacht anhält',
      '🛠 Admin-Werkzeuge: Nutzungszahlen der letzten 14 Tage, Wartungsmodus, Tagesgrenze, Spieler entschädigen und Meldungen im Ticker',
    ],
  },
  {
    version: '0.29.0', date: '2026-12-14',
    items: [
      '📱 Handy: Neuer Knopf ⤢ im Basisfenster zieht es fast bildschirmhoch – ideal für lange Listen. Noch einmal tippen macht es wieder klein',
      '🔔 Hinweise auf dem Handy: höchstens zwei gleichzeitig, kompakter und im Glas-Look – die Karte bleibt frei',
      '🗂 Kompaktere Karten in Bauen, Genom und Werft: Beschreibungen zweizeilig, Unterpunkte passen in eine Zeile',
    ],
  },
  {
    version: '0.28.1', date: '2026-12-14',
    items: [
      '🗂 Bauen in Unterpunkten wie beim Genom: Rohstoffe, Flotte, Forschung & Sinne, Technik. Das Kolossherz steht immer oben, ein Punkt zeigt, wo gerade gebaut wird. Antippen eines Gebäudes in der Stadt springt in den passenden Unterpunkt',
      '🚀 Werft: Schiffe getrennt nach Kampf und Fracht & Späher',
      '💡 Tipp-Kästen starten zugeklappt – die Bauliste steht wieder oben',
    ],
  },
  {
    version: '0.28.0', date: '2026-12-14',
    items: [
      '♻ Trümmerfelder (wie in OGame): Nach Kämpfen treiben 30 % der zerstörten Schiffe 48 Stunden lang als Trümmer am Kampfort. Antippen und mit Frachtlarven einsammeln – wer zuerst kommt, sammelt zuerst',
      '☄ Kometen: Alle 6 Tage zieht 2 Tage lang ein Komet quer durchs System – voll Kristall und Sternensplitter. Alle teilen sich seinen Vorrat',
      '📰 Ereignis-Ticker oben auf der Karte: neue Kolosse, gefallene Uralte, große Trümmerfelder und der nächste Komet',
      '📅 Wochenrückblick: Beim ersten Besuch einer neuen Woche siehst du, was du in der Vorwoche geschafft hast',
      '⏱ Lange Zeiten jetzt in Tagen (z. B. „6 T 23 h“)',
    ],
  },
  {
    version: '0.27.1', date: '2026-12-14',
    items: [
      '🛖 Neues Gebäude Schwarmhangar: Liegeplätze für deine Schiffe (ohne Hangar 300, jede Stufe +55 %). Jäger brauchen 1 Platz, große Schiffe mehr; Schiffe unterwegs und in der Zucht zählen mit. Türme brauchen keinen Platz. Die Belegung steht in der Werft',
      '🚀 Schnellauswahl rechnet jetzt vom Gesamtbestand (daheim + unterwegs): 20 % heißt 20 % deiner ganzen Flotte – gewählt werden höchstens die Schiffe, die daheim sind',
    ],
  },
  {
    version: '0.27.0', date: '2026-12-14',
    items: [
      '🌱 Ruhiger Start für neue Kommandanten: Zuerst gibt es nur „Bauen“. Werft, Flotten, Berichte, Genom, Herde und Handel erscheinen nach und nach mit der Einweisung – jeweils mit kurzer Erklärung',
      '🏗 Die Bauliste zeigt nur Gebäude, die bald erreichbar sind; die Warteschlange mit Aufpreis kommt erst nach den ersten Schritten. Die Einführung ist kürzer (9 statt 17 Schritte)',
      '🧭 Wer alles sehen will: Menü ☰ → „Alles anzeigen“ (ab Kolossherz 5 automatisch)',
      '🐣 Jungtier-Schub: Neue Kolosse produzieren in ihrer ersten Woche 50 % mehr, damit Neulinge aufholen können',
    ],
  },
  {
    version: '0.26.0', date: '2026-12-14',
    items: [
      '🤝 Ruf bei den Fraktionen (Tab Handel): Nomaden, Leerenpiraten und Sternenfahrer merken sich, was du tust. Fünf Stufen von „Fremd“ bis „Legende“',
      '🐪 Nomaden: Handel bringt Ruf, guter Ruf senkt die Gebühr beim Handel aus der Ferne (bis 5 % statt 15 %)',
      '☠ Piraten: Tribut zahlen bringt Ruf und macht Überfälle seltener – als Legende kommen sie gar nicht mehr. Wer sie besiegt, verliert Ruf. Du entscheidest',
      '🖖 Sternenfahrer: Technik-Gebäude, Technik-Gene und Siege in Vorrh-12 bringen Ruf und verkürzen die Technik-Forschung (bis −12 %)',
    ],
  },
  {
    version: '0.25.0', date: '2026-12-14',
    items: [
      '⚔ Herdenangriff: Jeder Angriff eines Herdenmitglieds wird im Tab Herde angekündigt. Wer dasselbe Ziel antippt, kann sich mit einem Haken anschließen – bis zu 5 Flotten schlagen gleichzeitig ein und kämpfen als eine Flotte',
      '🏆 Beute nach Laderaum, Schaden an Uralten nach Flottenwert, Zähmungsfortschritt und Statistik für alle Beteiligten. Wer zu langsam wäre, sieht das vor dem Start',
      '📜 Kampfberichte zeigen die Mitkämpfer und deinen eigenen Beuteanteil',
    ],
  },
  {
    version: '0.24.1', date: '2026-12-14',
    items: [
      '🚀 Schnellauswahl beim Schiffe-Auswählen: 20 %, 40 %, 60 %, 80 % oder alle Schiffe mit einem Tipp – bei Angriff, Spionage, Verstärkung und Expedition. „0“ leert die Auswahl',
    ],
  },
  {
    version: '0.24.0', date: '2026-12-14',
    items: [
      '🏰 Sechster Forschungszweig „Verteidigung“: Bollwerk (+8 % Hülle der Türme je Stufe), Stachelgift (+7 % Angriff der Türme), Wiederaufbau (zerstörte Türme wachsen öfter nach, bis 90 %) und das Meistergen Festung',
      '🧬 Die Zweige im Genom stehen jetzt in zwei Reihen – besser lesbar auf dem Handy',
    ],
  },
  {
    version: '0.23.0', date: '2026-12-14',
    items: [
      '✨ 3D-Karte: Das Sprungtor dreht sich mit drei schwebenden Ringen, die Asteroidengürtel funkeln in ihrer Rohstofffarbe und kreisen langsam, die Sonne atmet',
      '🎨 Obere Leiste: Auf mittelgroßen Bildschirmen passt wieder alles hinein (Sprungtor als Symbol, Name nur als Avatar)',
    ],
  },
  {
    version: '0.22.1', date: '2026-12-14',
    items: [
      '🎓 Mentor-Belohnungen erst ab Kolossherz 5 und 8 des Schützlings (25 und 50 Chronit) – Zweitkonten lohnen sich nicht. Startgeschenk für Schützlinge 5 Chronit',
      '📡 Sonar zeigt keine Flotten mehr, die gerade hinter dem Sprungtor sind; der Sprung lässt sich nicht mit Chronit überspringen',
      '🔋 Die Sternenkarte pausiert, solange Vorrh-12 offen ist (spart Akku)',
      '🔗 Ungültiger Mentor im Einladungslink wird jetzt gemeldet statt still ignoriert',
    ],
  },
  {
    version: '0.22.0', date: '2026-12-14',
    items: [
      '🎓 Mentoren (Menü ☰): Neue Spieler wählen in den ersten 7 Tagen einen erfahrenen Kommandanten (ab Kolossherz 5) und bekommen ein Startgeschenk. Erreicht der Schützling Kolossherz 3, 5 und 8, erhält der Mentor Chronit und Rohstoffe',
      '🔗 Einladungslink: Im Mentoren-Fenster gibt es deinen persönlichen Link – wer darüber startet, hat dich schon als Mentor eingetragen',
      '🌀 Sprungtor auf der Karte reagiert nur noch, wenn kein Koloss angetippt wurde; Torhüter ohne doppelten Namen; Sperrhinweis für Vorrh-12 in Rot',
    ],
  },
  {
    version: '0.21.0', date: '2026-12-14',
    items: [
      '🔥 Torhüter Ul’Vas: der stärkste Uralte wacht in Vorrh-12 (Herden ab Kolossherz 8, Flug durchs Sprungtor). Beute für alle Beteiligten, bis zu 25 Chronit und 3 Urkerne',
      '🏅 Ehrentitel (Menü ☰): 15 Titel für Taten – Jäger der Leere, Piratenschreck, Torgänger, Sternenfahrer … Einen davon trägst du sichtbar neben deinem Namen auf der Karte. Rein kosmetisch',
      '🐋 Willkommen zurück: Wer drei Tage oder länger weg war, bekommt beim nächsten Besuch Chronit und Rohstoffe als Starthilfe (bis zu 10 Tage angerechnet)',
    ],
  },
  {
    version: '0.20.0', date: '2026-12-14',
    items: [
      '🌀 Sprungtor nach Vorrh-12: Am Rand von Seraph-7 kreist ein Tor (oben „Vorrh-12“ oder das Tor auf der Karte antippen). Dein Koloss bleibt daheim bei seiner Herde – nur Flotten springen',
      '🐋 In Vorrh-12 ziehen größere wilde Kolosse (Klasse 4–7): doppelte Abwehr, 2,5-fache Beute. Man kann sie auch zähmen – eine Kolonie dort wird zum Außenposten für Flüge innerhalb von Vorrh-12',
      '⚙ Für den Sprung brauchst du einen Warpkern der Stufe 3. Der Sprung dauert 15 Minuten, Flotten hinter dem Tor lassen sich nicht zurückrufen',
      '📖 Kapitel 5 „Jenseits des Tores“ und die freie Mission „Torwächter“',
    ],
  },
  {
    version: '0.19.1', date: '2026-12-14',
    items: [
      '📱 Handy: Beim Antippen eines Tabs (Werft, Genom …) springt das Fenster direkt zum Inhalt, statt ihn unter der Stadtansicht zu verstecken',
      '🎨 Die Tableiste verdeckt beim Scrollen sauber den Text dahinter; die Missionsleiste versteckt sich, solange ein Zielfenster offen ist',
      '⚖ Replikator-Kurs höchstens 78 % (sonst ließ sich mit den Nomaden-Tageskursen Rohstoff aus dem Nichts erzeugen)',
      '🏗 Technik-Gebäude haben Höchststufen: Replikator 9, Deflektorgitter 8, Subraum-Relais und Holokammer 12, Warpkern und Traktorstrahl 15',
      '✨ Sternenruf: Abgebrochene Aufträge zählen nicht mehr; Belohnung der Vorwoche lässt sich noch abholen; nach Wochenwechsel erscheint der Knopf sofort',
      '🔥 Brutmutter (allein bezwingbar) gibt 4 Chronit und keinen Urkern mehr, der Sternfresser dafür 20 Chronit und 2 Urkerne. Angriffe auf ruhende Uralte zählen nicht als Treffer',
      '🚀 Startpunkt-Auswahl springt zurück auf den eigenen Koloss, wenn die gewählte Kolonie nicht mehr passt',
    ],
  },
  {
    version: '0.19.0', date: '2026-12-14',
    items: [
      '✨ Sternenruf: ein Wochenziel für alle Kommandanten zusammen – mit oder ohne Herde. Jede Woche ein anderes Thema (Jagdwoche, Brutwelle, Beuteflut, Baufieber, Uraltenhatz)',
      '🥉🥈🥇 Drei Stufen mit Chronit und Rohstoffen für alle, die mitgeholfen haben. Das Ziel wächst mit der Zahl aktiver Spieler',
      'Zu finden unter 📋 Missionen, ganz oben',
    ],
  },
  {
    version: '0.18.1', date: '2026-12-14',
    items: [
      '🚀 Kolonien als Startpunkt: Ab Kolonie-Stufe 3 öffnet sich eine Brutbucht. Angriffe und Spionageflüge können dort starten (Zielfenster → „Start von“) – kürzere Wege zu fernen Zielen. Der Rückflug geht immer zum eigenen Koloss',
    ],
  },
  {
    version: '0.18.0', date: '2026-12-14',
    items: [
      '🖖 Kapitel 4 „Das Wrack der Sternenfahrer“: Im Kristallschleier treibt ein verlassener Forschungskreuzer – seine Technik lässt sich bergen',
      '🏗 Sechs neue Gebäude, nach und nach freigeschaltet: Replikator (Herz 3), Traktorstrahl und Warpkern (Herz 4), Subraum-Relais und Deflektorgitter (Herz 5), Holokammer (Herz 6). Jedes braucht bestimmte Stufen anderer Gebäude',
      '🧊 Replikator im Tab Handel: Rohstoffe direkt an Bord umwandeln, fester Kurs 62–78 %',
      '🛡 Deflektorgitter schützt bis zu 40 % deiner Vorräte vor Plünderung',
      '🌀 Neuer Forschungszweig Technik: Warpfeldtheorie, Phaserbündelung, Schildharmonik, Replikatormatrix, Traktorfokus und Meistergen Transwarp',
      '⚖ Weniger Kristallüberschuss: Gebäude kosten jetzt mehr Kristall und weniger Erz (Frachtgewölbe z. B. 650 Erz + 380 Kristall statt 1.000 Erz)',
      '🐋 Einzelgänger willkommen: „Dein Weg“ (Herde oder 3 Raubzüge), „Das Herz des Giganten“ geht mit der Brutmutter auch allein, „Gleichklang oder eigener Takt“ (Spende oder 8 Raubzüge)',
      '📓 Logbuch mit Sternzeit in den Berichten',
    ],
  },
  {
    version: '0.17.0', date: '2026-12-13',
    items: [
      '🔥 Drei Uralte im System: Brutmutter Ysra (klein, auch allein angreifbar ab Kolossherz 2, erwacht nach 6 h), Urkoloss Vhaal (Herden, 12 h) und Sternfresser Kor’thal (riesig, Herden ab Kolossherz 6, 24 h)',
      '🐋 Kolonie-Gebäude: Erzader-Bohrer, Kristallgarten und Plasmaquelle (je +25 % pro Stufe, bis 5). Bauplätze = Kolonie-Stufe, also gut wählen',
      '📊 Jeder Uralte hat eigene Stufen, eigene Lebensanzeige und eigene Beute – Schaden zählt nur für den angegriffenen Boss',
    ],
  },
  {
    version: '0.16.1', date: '2026-12-12',
    items: [
      '☠ Piraten herausfordern (Flotten → „Wann kommen Piraten?“): Einschlag in 10–15 Minuten, höchstens alle 6 Stunden – ideal für die Mission „Piratenplage“',
      '🏗 Gebäude-Voraussetzungen: Gebäude brauchen jetzt andere Gebäude in bestimmter Stufe (z. B. Heilnest: Brutwerft 3 + Genlabor). Hohe Bohrer- und Siebstufen verlangen ein größeres Frachtgewölbe',
      '🌳 Vier Meister-Gene als dritte Stufe der Forschungsbäume: Asteroidenmagen, Brutkammern, Titanpanzer, Sternensegel',
    ],
  },
  {
    version: '0.16.0', date: '2026-12-12',
    items: [
      '🌳 Forschungsbäume: Bergbau, Wirtschaft, Kampf und Navigation – mit Voraussetzungen und drei neuen Bergbau-Genen (Tiefbohrung, Kristallsinn, Plasmaader)',
      '⏳ Bauwarteschlange: bis zu 3 Aufträge hinter dem laufenden Bau, mit Aufschlag (+15 %, +30 %, +50 %). Streichen erstattet alles',
      '🔧 Ausrüstung (Werft → Ausrüstung): Chitinplatten, Plasmadrüsen, Strömungsflossen und Frachtnetze für die ganze Flotte – bezahlt mit Rohstoffen, Sternensplittern und Leerenperlen',
      '🔥 Urkoloss mit Stufen: jede Stufe 50 % stärker, die Beute wächst zusätzlich mit jedem weiteren Angreifer (+10 % je Kommandant, bis +100 %)',
      '🧊 Hinweis, wenn 3D im Browser ausgeschaltet ist – mit Anleitung für Chrome/Edge und iPhone',
    ],
  },
  {
    version: '0.15.0', date: '2026-12-12',
    items: [
      '🧊 Sternenkarte in 3D: Sonne, Planeten und Kolosse als beleuchtete 3D-Körper (Umschalter 2D/3D unten rechts). Dazu eine edlere 3D-Stadt mit glänzender, leuchtender Haut',
      '🛸 Herden-Mutterschiff: aus dem Herdenschatz bauen, produziert Rohstoffe für die Herde und stärkt Angriffe auf den Urkoloss – mit 3D-Animation',
      '🧩 Relikt-Puzzles: Fragmente bei Raubzügen, Expeditionen, Piratenschwarm und Minispiel finden, tauschen und zu dauerhaften Boni zusammensetzen',
      '⚖ Markt wie im Auktionshaus: Auktionen mit Mindestgebot und Sofortkauf, Fragmente handelbar, automatische Abrechnung, Berichte bei Verkauf und Überbieten',
      '🎮 15 Minispiele – jeden Tag ein anderes, mit gemeinsamer Tagesbestenliste',
      '⚡ „Sofort fertig“ mit Chronit ist jetzt bei Bau und Forschung sichtbar (war versteckt), Flüge lassen sich ebenfalls beschleunigen',
      'Einweisung: 15 Chronit je Mission, Start mit 40 Chronit – die ersten Ausbauten gehen sofort',
      'Berichte einzeln oder alle löschen, nach 48 h verschwinden sie automatisch',
      'Neuer, heller Ausbau-Klang',
    ],
  },
  {
    version: '0.14.0', date: '2026-12-12',
    items: [
      '🐋 Kolonien: Besiege einen wilden Koloss 3-mal und zähme ihn. Er zieht weiter seine Bahn, liefert rund um die Uhr Rohstoffe und lässt sich bis Stufe 12 ausbauen (Plätze ab Kolossherz 3, 5, 8, 12)',
      'Gezähmte Kolosse stehen auf der Karte als „Kolonie von …“ und können nicht mehr überfallen werden',
      '⚖ Spielermarkt im Handel-Reiter: Angebote einstellen, annehmen, zurückziehen – Ware liegt in Treuhand, 5 % Gebühr, keine Wucher- oder Geschenkpreise',
      '🧬 Zweiter Forschungsplatz für 24 h gegen 35 Chronit: zwei Gene gleichzeitig',
      '✨ Splitterjagd mit Tagesbestenliste',
    ],
  },
  {
    version: '0.13.0', date: '2026-12-12',
    items: [
      '🧊 3D-Stadtansicht: dein Koloss als drehbares 3D-Modell mit wachsenden Gebäuden, Hologramm-Baustellen und kreisenden Schiffen (Umschalter 2D/3D)',
      '⚔ Stärken und Schwächen: leichte Schiffe, schwere Schiffe und Türme – jede Einheit zeigt, wogegen sie stark oder schwach ist',
      'Neue Schiffe: Plasmawespe, Stachelrochen (Bomber gegen Türme), Tragwal (7.000 Laderaum), Leviathan-Brecher (Flaggschiff)',
      'Neue Türme: Nesselfeld (gegen Jägerschwärme), Sporenkanone (gegen große Schiffe). Schildmembran stärkt jetzt die Schilde aller Verteidiger',
      'Neue Gene: Klingenkiefer (Angriff), Schildgewebe (Schilde), Frachtmagen (Laderaum), Baugedächtnis (kürzere Bauzeit). Manche Einheiten brauchen Gene',
      '⧗ Zweiter Bauplatz für 24 h gegen 30 Chronit: zwei Gebäude gleichzeitig',
      '☠ Piratenschwarm (montags): Mutterschiff freiwillig angreifen, Welle für Welle stärker, mit Belohnungen bis zum Urkern',
      '✨ Minispiel „Splitterjagd“ für die Wartezeit: 5 Runden am Tag, Belohnung nach deiner Produktion',
      '🪐 Planeten antippen: jeder hat eine Besonderheit und stärkt die Produktion, wenn dein Koloss nah vorbeizieht',
      '📡 Neues Gebäude Sonar: zeigt fremde Flotten in deiner Umgebung',
      'Flotten auf dem Hinweg abbrechen und umkehren lassen (auch Expeditionen)',
      'Späherdrohnen sind Einwegsonden und vergehen nach dem Bericht',
      'Werft getrennt in Schiffe und Verteidigung, mit Kampf-Erklärung',
    ],
  },
  {
    version: '0.11.0', date: '2026-12-12',
    items: [
      'Neue Stadtansicht: Glas-Module auf leuchtenden Plattformen, Herzschlag im Kolossherz, Leuchtadern, Ringplanet, Wabenschild',
      'Baustellen als Hologramm mit Scanlinie und Fortschrittsring, Stufen-Plaketten über jedem Gebäude',
      'Gebäude in der Stadtansicht antippen: die passende Karte in der Bauliste leuchtet auf',
      'Schickeres Basisfenster: Rohstoff-Kacheln mit Lagerfüllstand, Gebäude-Icons und Farbkanten, neue Knöpfe',
      'Systemereignisse: Brutzeit (Di, Zucht −25 %), Splitterregen (Do, doppelte Splitter), Beutezug (Sa+So, +50 % Beute bei wilden Kolossen) – Anzeige in der Leiste',
    ],
  },
  {
    version: '0.10.1', date: '2026-12-12',
    items: [
      'Fehler behoben: Spionage bei wilden Kolossen und beim Urkoloss blieb hängen – Bericht kommt jetzt, Drohnen kehren heim',
      'Spionageberichte erklären, was du siehst, wie viele Drohnen für mehr nötig sind und ob die Drohnen zurückkehren',
      'Kurze Meldung, sobald ein neuer Bericht eintrifft',
      'Schiffe unterwegs: neben „vorhanden“ steht jetzt „(gesamt X)“',
      'Herdenschatz: Mitglieder spenden Rohstoffe, der Anführer kann an Mitglieder auszahlen, Herdenchronik',
      'Herdenprojekte: Brutverbund (schnellere Zucht), Leitstrahl (schnellere Flotten), Resonanzchor (tägliches Chronit)',
      'Neues Gebäude Heilnest (ab Kolossherz 3): repariert nach Angriffen einen Teil der zerstörten Schiffe',
      'Story Kapitel 3 · Gleichklang mit fünf neuen Missionen',
      'Bauleiste, Zucht, Forschung und Handel erscheinen sofort nach dem Klick – kein Neuladen mehr nötig',
    ],
  },
  {
    version: '0.10.0', date: '2026-12-12',
    items: [
      'Neuer Look: Linien-Icons, Schriften Inter und Space Grotesk, leuchtende Sterne, Nebel, Sonne mit Korona, plastische Kolosse',
      'Handy: Fenster überdecken sich nicht mehr (Hoch- und Querformat), Missionen als schmale Leiste, GPS-Knopf zum eigenen Koloss',
      'Stabilere Verbindung: Änderungen erscheinen sofort, auch nach App-Wechsel',
      '⧗ Chronit: Bauten, Forschung und Zucht beschleunigen – aus Missionen, Tagesmissionen, Tagesserie und Piratenabwehr',
      'Abbrechen mit Erstattung nach Restzeit (max. 95 %)',
      'Tempoanzeige für alle Schiffe und Flotten; Späherdrohnen jetzt 850 E/h; neues Gen Spähersinn',
      'Schildkuppel (8/24/72 h) und Tarnnebel (Urlaubsmodus)',
      'Überladung: Überschuss über dem Lager verdunstet und lockt Piraten an',
      'Herden: Empfehlungen (Stärke, aktive Mitglieder, Nähe) und Einladungen',
      'Tagesserie: täglicher Bonus, ein verpasster Tag halbiert die Serie nur',
      'Benachrichtigungen und installierbare App (iPhone: Teilen → Zum Home-Bildschirm)',
      'Neue Hintergrundmusik, Sturmanzeige in der Leiste, Zielfenster schließt nach dem Start',
    ],
  },
  {
    version: '0.9.0', date: '2026-12-12',
    items: [
      '❤ Kolossherz als Hauptgebäude: Ränge vom Jungtier bis zum Sternengott, Ausbaugrenzen, Freischaltungen',
      '🛰 Späherdrohnen und Spionage mit Siegchance – je mehr Drohnen, desto genauer',
      '🌌 Expeditionen in die Leere (1–8 h) mit Funden und Gefahren',
      '☠ Leerenpiraten greifen nach der Einweisung an – Abwehr bringt Kopfgeld',
      '✴🔮🔥 Sondergüter: Sternensplitter, Leerenperlen, Urkern',
      '⚖ Nomadenhandel an den Stationen mit Tageskursen',
      '📖 Kapitel 2 „Die Leere ruft“ als optionaler roter Faden',
      '🎲 Tagesmissionen mit ausgewürfelten Zielen und Neu-Würfeln',
      '🔊 Klänge und Klangteppich (selbst erzeugt), neues Design, animierter Startbildschirm',
      'Behoben: Missionen hingen nach dem Einlösen; Handy: Kolossansicht einklappbar',
    ],
  },
  {
    version: '0.8.0', date: '2026-12-12',
    items: [
      '☀️ Tagesmissionen: täglich drei neue Aufgaben plus Tagestruhe',
      '🏆 Ranglisten für Kommandanten und Herden (alle 15 Minuten)',
      '🛠 Entwickler-Antworten auf der Community-Tafel',
    ],
  },
  {
    version: '0.7.0', date: '2026-12-12',
    items: [
      '📋 Missionen: Pflicht-Einweisung in 10 Schritten mit Belohnungen, danach 13 freie Missionen',
      'Gebäude zeigen jetzt, was der nächste Ausbau bringt',
      'Einführung ist für neue Kommandanten verpflichtend (über ❓ wiederholbar)',
      'Kampfstatistik (Raubzüge, Siege, Angriffe auf den Urkoloss)',
    ],
  },
  {
    version: '0.6.0', date: '2026-12-11',
    items: [
      '🧬 Genom-Forschung: Genlabor und sechs Gensequenzen',
      '⚡ Leerensturm: alle 6 Stunden fegt ein Sturmkeil durchs System',
      '🔥 Urkoloss Vhaal: Weltboss für Herden mit geteilter Beute',
      '🎓 Optionales Tutorial (jederzeit über ❓ startbar)',
      'Neue Tab-Leiste mit Symbolen, Blitze in der Kolossansicht',
    ],
  },
  {
    version: '0.5.0', date: '2026-12-11',
    items: [
      'Lebendige Kolossansicht: deine Gebäude wachsen sichtbar auf dem Rücken deines Kolosses',
      'Bau-Animationen und Erfolgsmeldungen beim Fertigstellen',
      'Community-Tafel: Ideen & Feedback einreichen und abstimmen, Roadmap, Änderungsprotokoll',
      'Nur noch ein aktives Gerät pro Konto',
      'Kolosspositionen nach Serverzeit – auf allen Geräten gleich',
      'Versionsnummer und Alpha-Hinweis',
    ],
  },
  {
    version: '0.4.0', date: '2026-12-11',
    items: ['Herden mit Chat, Rängen und Schwarmresonanz', 'Kartenvorschau klarer gekennzeichnet'],
  },
  {
    version: '0.3.0', date: '2026-12-11',
    items: ['Brutwerft, Schiffe und Türme', 'Angriffe auf wilde Kolosse und Spieler', 'Kampfberichte mit Wiedergabe'],
  },
  { version: '0.2.0', date: '2026-12-11', items: ['Login, Weltbeitritt, Gebäude und Rohstoffe'] },
  { version: '0.1.0', date: '2026-12-11', items: ['Erste Sternenkarte mit wandernden Kolossen'] },
]
