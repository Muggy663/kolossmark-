// Berufungen: Jeder Wal wählt ab Kolossherz 4 eine Rolle. Sie gibt kleine Vorteile im ganzen Spiel
// und ist die Grundlage für Gruppeninhalt (Wächter, Heiler, Schaden, Seher), siehe docs/konzept-tauchgaenge.md.
import { HOUR } from './world'

export type BerufungKey = 'bollwerk' | 'quellwal' | 'klingenwal' | 'seher'
export const BERUFUNG_KEYS: BerufungKey[] = ['bollwerk', 'quellwal', 'klingenwal', 'seher']
export const BERUFUNG_MIN_HERZ = 4
/** Danach ist ein Wechsel wieder kostenlos möglich. Früher kostet er Chronit. */
export const BERUFUNG_WECHSEL_MS = 7 * 24 * HOUR
export const BERUFUNG_WECHSEL_CHRONIT = 30

export interface BerufungDef {
  key: BerufungKey
  name: string
  role: 'Wächter' | 'Heiler' | 'Schaden' | 'Seher'
  /** Ein Satz, wofür die Berufung steht. */
  desc: string
  /** Vorteil im ganzen Spiel. */
  plus: string
  /** Wal-Fähigkeit in Gruppeninhalten (kommt mit den Tauchgängen). */
  ability: string
}
export const BERUFUNGEN: Record<BerufungKey, BerufungDef> = {
  bollwerk: { key: 'bollwerk', name: 'Bollwerk', role: 'Wächter', desc: 'Dein Wal hält den Schlag aus, damit die anderen kämpfen können.', plus: '+10 % Hülle bei der Verteidigung deines Kolosses', ability: 'Schildkuppel: fängt zwei Runden lang einen Teil des Gruppenschadens ab' },
  quellwal: { key: 'quellwal', name: 'Quellwal', role: 'Heiler', desc: 'Lebensenergie fließt durch deinen Wal und flickt seine Flotten.', plus: '+10 Prozentpunkte beim Heilnest (mehr Schiffe werden nach Kämpfen repariert)', ability: 'Lebensstrom: heilt die ganze Gruppe' },
  klingenwal: { key: 'klingenwal', name: 'Klingenwal', role: 'Schaden', desc: 'Scharfe Zähne, schneller Angriff: dein Wal geht nach vorn.', plus: '+5 % Angriff deiner Flotten', ability: 'Sternenstoß: ein gewaltiger Einzelschlag' },
  seher: { key: 'seher', name: 'Seher', role: 'Seher', desc: 'Dein Wal spürt, was andere übersehen.', plus: '+15 % Sonar-Reichweite', ability: 'Sonar-Puls: deckt Schwächen auf und entschärft eine Boss-Mechanik' },
}
export const isBerufung = (v: unknown): v is BerufungKey => typeof v === 'string' && (BERUFUNG_KEYS as string[]).includes(v)

// ── Wirkung im Spiel (klein, damit kein Stil den anderen übertrifft) ──
export const berufungHull = (b: unknown) => b === 'bollwerk' ? 1.1 : 1
export const berufungAttack = (b: unknown) => b === 'klingenwal' ? 1.05 : 1
/** Zusätzliche Heilnest-Stufen (je 8 %), 10 Prozentpunkte entsprechen 1,25 Stufen. */
export const berufungHealLevels = (b: unknown) => b === 'quellwal' ? 1.25 : 0
export const berufungSonar = (b: unknown) => b === 'seher' ? 1.15 : 1

/** Warum jetzt nicht gewählt werden kann (oder null). Die erste Wahl ist immer frei. */
export function berufungBlock(herz: number, current: unknown, changedAt: number | undefined, now: number, want: BerufungKey): string | null {
  if (herz < BERUFUNG_MIN_HERZ) return `Berufungen gibt es ab Kolossherz ${BERUFUNG_MIN_HERZ}.`
  if (current === want) return 'Diese Berufung hast du schon.'
  return null
}
/** Chronit-Kosten eines Wechsels: 0 bei der ersten Wahl und nach einer Woche, sonst ein fester Preis. */
export function berufungWechselKosten(current: unknown, changedAt: number | undefined, now: number): number {
  return current && changedAt && now - changedAt < BERUFUNG_WECHSEL_MS ? BERUFUNG_WECHSEL_CHRONIT : 0
}
/** Wie lange der Wechsel noch kostet, als Text (z. B. "3 Tagen"). */
export function berufungWartezeit(changedAt: number, now: number): string {
  const h = Math.max(1, Math.ceil((BERUFUNG_WECHSEL_MS - (now - changedAt)) / HOUR))
  return h >= 48 ? Math.ceil(h / 24) + ' Tagen' : h + ' Stunden'
}
