// v0.104 r8: Entscheidung ueber die Rate des globalen Sekundentakts (App.vue) und Zaehler fuer die Messhilfe (?fps=1).
export interface TickState {
  hidden: boolean
  saver: boolean
  /** Millisekunden seit der letzten Eingabe */
  idleMs: number
}
/** Abstand bis zum naechsten Takt in ms; Infinity = anhalten (Seite versteckt, Rueckkehr stellt die Uhr sofort). */
export function tickDelay(s: TickState): number {
  if (s.hidden) return Infinity
  if (s.saver) return s.idleMs > 180_000 ? 5000 : 2000
  return 1000
}
/** Takte der letzten Minute (nur im Speicher, nur fuer die Messhilfe). */
const stamps: number[] = []
export function countTick(at = Date.now()) {
  stamps.push(at)
  while (stamps.length && at - stamps[0] > 60_000) stamps.shift()
}
/** Takte pro Minute, auf die Fensterlaenge hochgerechnet. */
export function ticksPerMinute(at = Date.now()): number {
  while (stamps.length && at - stamps[0] > 60_000) stamps.shift()
  return stamps.length
}
export function resetTicks() { stamps.length = 0 }
