// Deterministische Weltsimulation. Alle Positionen sind reine Funktionen der Zeit,
// damit Client und Server ohne ständige Updates dasselbe Ergebnis berechnen.

export interface Vec { x: number; y: number }

export interface Planet {
  id: string
  name: string
  orbitRadius: number
  periodH: number      // Umlaufzeit in Stunden
  phase: number        // Startwinkel (rad)
  size: number
  color: string
}

export interface Belt {
  id: string
  name: string
  inner: number
  outer: number
  resource: 'erz' | 'kristall' | 'plasma'
}

export interface Station {
  id: string
  name: string
  pos: Vec            // feste Handelsplätze an Lagrange-ähnlichen Punkten
}

export interface Colossus {
  id: string
  name: string
  owner: string
  baseRadius: number   // mittlerer Bahnradius
  wobble: number       // Amplitude der Radiusschwankung
  wobblePeriodH: number
  periodH: number      // Umlaufzeit in Stunden (negativ = gegen den Uhrzeigersinn)
  phase: number
  size: number
  hue: number
  // Nur bei Spieler-Kolossen (öffentlich sichtbar)
  herdId?: string | null
  herdTag?: string | null
  protectedUntil?: number
  /** Kolossherz-Stufe (öffentlich): bestimmt Größe und Aura auf der Karte. */
  herz?: number
  shieldUntil?: number
  cloakedSince?: number | null
  /** Eingetaucht in einen Riss (Tauchgang): bis dahin unsichtbar und nicht angreifbar. */
  divingUntil?: number | null
  /** Getragener Ehrentitel (kosmetisch). */
  title?: string | null
  /** Kolossgesang (öffentlich): welches Lied bis wann, und ab wann das nächste geht. */
  song?: import('./song').SongState | null
  /** Gestalt (Koloss-Evolution) und Stufe I–IV. */
  form?: string
  formStage?: number
  rebirths?: number
}

export const HOUR = 3_600_000
const TAU = Math.PI * 2

/** Kleiner, deterministischer Zufallsgenerator (mulberry32). */
export function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function planetPos(p: Planet, t: number): Vec {
  const a = p.phase + (TAU * t) / (p.periodH * HOUR)
  return { x: Math.cos(a) * p.orbitRadius, y: Math.sin(a) * p.orbitRadius }
}

export function colossusPos(c: Colossus, t: number): Vec {
  const a = c.phase + (TAU * t) / (c.periodH * HOUR)
  const r = c.baseRadius + c.wobble * Math.sin((TAU * t) / (c.wobblePeriodH * HOUR) + c.phase * 3)
  return { x: Math.cos(a) * r, y: Math.sin(a) * r }
}

export function dist(a: Vec, b: Vec) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

/**
 * Früheste Ankunftszeit einer Flotte (Start `from` zur Zeit `now`, Tempo `speed` Einheiten/Stunde)
 * am wandernden Ziel. Gibt null zurück, wenn innerhalb von `maxH` Stunden kein Abfangen möglich ist.
 */
export function intercept(from: Vec, now: number, speed: number, target: Colossus, maxH = 72) {
  const step = HOUR / 12
  for (let t = now + step; t <= now + maxH * HOUR; t += step) {
    const reach = (speed * (t - now)) / HOUR
    if (reach >= dist(from, colossusPos(target, t))) {
      // Feinsuche per Bisektion im letzten Intervall
      let lo = t - step, hi = t
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2
        const ok = (speed * (mid - now)) / HOUR >= dist(from, colossusPos(target, mid))
        if (ok) hi = mid; else lo = mid
      }
      return { time: hi, point: colossusPos(target, hi) }
    }
  }
  return null
}

/** Erzeugt das Sonnensystem eines Servers aus einem Seed. */
export function generateSystem(seed: number) {
  const r = rng(seed)
  const planetNames = ['Varek', 'Ossim', 'Thalune', 'Krym', 'Aurelis', 'Nebbon']
  const planetColors = ['#c98b5a', '#6fa8dc', '#a3d977', '#d96f6f', '#e6c76a', '#9b7fd9']
  const planets: Planet[] = planetNames.map((name, i) => ({
    id: `p${i}`,
    name,
    orbitRadius: 140 + i * 110 + r() * 30,
    periodH: 24 * (2 + i * 1.6),
    phase: r() * TAU,
    size: 7 + r() * 9,
    color: planetColors[i],
  }))

  const belts: Belt[] = [
    { id: 'b0', name: 'Erzgürtel Sorn', inner: 300, outer: 340, resource: 'erz' },
    { id: 'b1', name: 'Kristallschleier', inner: 520, outer: 560, resource: 'kristall' },
    { id: 'b2', name: 'Plasmariff', inner: 760, outer: 800, resource: 'plasma' },
  ]

  const stations: Station[] = [
    { id: 's0', name: 'Basar Helion', pos: { x: 420, y: -240 } },
    { id: 's1', name: 'Freihafen Quill', pos: { x: -510, y: 380 } },
    { id: 's2', name: 'Tiefmarkt Ekkor', pos: { x: -120, y: -720 } },
  ]

  const syll = ['Gor', 'Ath', 'Mul', 'Vex', 'Ran', 'Tor', 'Ul', 'Bri', 'Sag', 'Hel']
  // Wilde Kolosse ohne Besitzer (später NPC-Ziele für Raubzüge)
  const colossi: Colossus[] = Array.from({ length: 16 }, (_, i) => {
    const dir = r() < 0.7 ? 1 : -1
    return {
      name: syll[Math.floor(r() * syll.length)] + syll[Math.floor(r() * syll.length)].toLowerCase() + 'oth',
      id: `wild${i}`,
      owner: '',
      baseRadius: 200 + r() * 650,
      wobble: 40 + r() * 120,
      wobblePeriodH: 6 + r() * 18,
      periodH: dir * (48 + r() * 120),
      phase: r() * TAU,
      size: 10 + r() * 10,
      hue: Math.floor(r() * 360),
    }
  })

  return { planets, belts, stations, colossi }
}

export type GameSystem = ReturnType<typeof generateSystem>

export const WORLD_ID = 'seraph7'
// ── Sprungtor nach Vorrh-12 (feste Punkte; Details in vorrh.ts) ──
export const GATE_SERAPH: Vec = { x: 960, y: -260 }
export const GATE_VORRH: Vec = { x: -880, y: 300 }
/** Dauer des Sprungs durch das Tor. */
export const JUMP_MS = 15 * 60_000
export const WORLD_SEED = 1337

/** Erzeugt die Bahn eines neuen Spieler-Kolosses. Index = laufende Nummer der Anmeldung. */
export function makePlayerColossus(index: number, id: string, name: string, owner: string): Colossus {
  const r = rng(WORLD_SEED * 31 + index * 7919)
  return {
    id,
    name,
    owner,
    baseRadius: 230 + r() * 600,
    wobble: 60 + r() * 100,
    wobblePeriodH: 8 + r() * 16,
    periodH: (r() < 0.75 ? 1 : -1) * (60 + r() * 100),
    phase: r() * TAU,
    size: 14,
    hue: Math.floor(r() * 360),
  }
}
