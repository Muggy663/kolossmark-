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
  { title: 'Lebendige Kolossansicht', desc: 'Deine Stadt wächst sichtbar auf dem Rücken deines Kolosses.', status: 'arbeit' },
  { title: 'Forschung: Genom des Kolosses', desc: 'Ein Techbaum, der deinen Koloss selbst verändert: schneller, größer, gepanzert.', status: 'geplant' },
  { title: 'Handelsbasare', desc: 'Marktplätze an den Stationen mit Angebot und Nachfrage.', status: 'geplant' },
  { title: 'Leerensturm (Event)', desc: 'Ein Sonnensturm zieht durchs System – Kolosse in seinem Weg müssen fliehen oder zusammenhalten.', status: 'geplant' },
  { title: 'Urkoloss (Herden-Boss)', desc: 'Ein riesiger wilder Koloss, den nur Herden gemeinsam erlegen können.', status: 'idee' },
  { title: 'Kolossgesang', desc: 'Kolosse können singen und so Verbündete herbeirufen oder Feinde verwirren.', status: 'idee' },
]

export interface ChangelogEntry { version: string; date: string; items: string[] }

export const CHANGELOG: ChangelogEntry[] = [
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
