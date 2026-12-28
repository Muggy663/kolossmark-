// v0.105 Paket p5: Bestiarium, Galerie und „Was bisher geschah“ als reine Funktionen (testbar, ohne Netz und DOM).
// Medien kommen als Manifest-Objekte von außen (src/p5media.ts); fehlt eins, greifen die Rückfälle.
import { generateSystem, WORLD_SEED, type Colossus } from './world'
import { VORRH_COLOSSI } from './vorrh'
import { wildLevel } from './colonies'
import { wildDefense } from './missions'
import { WILD_LEVELS } from './wild'
import { BOSS_IDS, BOSSES, type BossId } from './boss'
import { FOES, FOE_ORDER, foeFirstDepth, ZONES } from './dungeon'
import { swarmArmy, SWARM_MAX_WAVES } from './swarm'
import { towerFloor, TOWER_RULES } from './tower'
import { UNITS, UNIT_KEYS, CLASS_NAME, type UnitClass, type UnitKey } from './units'
import type { Army } from './combat'
import { CHAPTERS, CHAPTER_BY_NO } from './storyChapters'
import { CAST, castKnown } from './storyCast'
import type { QuestContext } from './quests'

export type BeastGroup = 'wal' | 'uralt' | 'pirat' | 'riss' | 'turm'
export const BEAST_GROUPS: { id: BeastGroup; name: string }[] = [
  { id: 'wal', name: 'Wilde Wale' }, { id: 'uralt', name: 'Uralte' }, { id: 'pirat', name: 'Piraten' },
  { id: 'riss', name: 'Der Riss' }, { id: 'turm', name: 'Leerenturm' },
]
export interface Weakness { cls: UnitClass; pct: number; counters: UnitKey[] }
export interface Beast {
  key: string; group: BeastGroup; name: string; blurb: string
  /** Bildschlüssel im Manifest /img/enemies/manifest.json */
  imgKey: string
  /** Rückfallbild (Datei unter /img/…), falls das Manifest den Schlüssel nicht kennt. */
  fallback: string | null
  army: Army | null
  weak: Weakness | null
  where: string
  /** Entdeckt, sobald der Spielstand es hergibt. */
  seen: (c: QuestContext) => boolean
  /** Kurzer Hinweis, wie man ihn entdeckt. */
  how: string
}

/** Stärken und Schwächen aus den echten Einheitenwerten: Welche Klasse stellt die Armee (nach Hülle), und wer ist gegen diese Klasse am stärksten? */
export function weaknessOf(army: Army | null | undefined): Weakness | null {
  if (!army) return null
  const sum: Record<UnitClass, number> = { leicht: 0, schwer: 0, turm: 0 }
  let all = 0
  for (const k of UNIT_KEYS) { const n = army[k] ?? 0; if (n > 0) { const h = n * UNITS[k].hull; sum[UNITS[k].cls] += h; all += h } }
  if (all <= 0) return null
  const cls = (Object.keys(sum) as UnitClass[]).reduce((a, b) => (sum[b] > sum[a] ? b : a))
  const counters = UNIT_KEYS.filter((k) => UNITS[k].kind === 'ship' && (UNITS[k].vs?.[cls] ?? 1) > 1).sort((a, b) => (UNITS[b].vs?.[cls] ?? 1) - (UNITS[a].vs?.[cls] ?? 1)).slice(0, 3)
  return { cls, pct: Math.round(sum[cls] / all * 100), counters }
}
export const classLabel = (c: UnitClass) => CLASS_NAME[c]

const ALL_WILD: Colossus[] = [...generateSystem(WORLD_SEED).colossi, ...VORRH_COLOSSI]
/** Ein Vertreter je Wal-Stufe (der erste mit dieser Stufe) und sein Fundort. */
function wildOfLevel(level: number): { c: Colossus; vorrh: boolean } | null {
  const c = ALL_WILD.find((x) => wildLevel(x) === level)
  return c ? { c, vorrh: c.id.startsWith('v-') } : null
}
const BOSS_BLURB: Record<BossId, string> = { brutmutter: 'Die kleinste der Uralten. Jeder Kommandant jagt seine eigene.', urkoloss: 'Der erste Uralte. Seine Panzer wachsen nicht nach.', sternfresser: 'Er frisst ganze Sonnen.', 'v-hueter': 'Der Wächter des Sprungtors.' }
/** Wann ein Uralter als entdeckt gilt (die Statistik zählt Angriffe auf alle Uralten gemeinsam). */
const BOSS_SEEN: Record<BossId, (c: QuestContext) => boolean> = {
  brutmutter: (c) => c.stats.bossHits >= 1,
  urkoloss: (c) => c.stats.bossHits >= 3,
  sternfresser: (c) => c.stats.bossHits >= 10,
  'v-hueter': (c) => (c.stats.vorrhRaids ?? 0) >= 5 && c.stats.bossHits >= 3,
}

let cache: Beast[] | null = null
export function bestiary(): Beast[] {
  if (cache) return cache
  const out: Beast[] = []
  for (const L of WILD_LEVELS) {
    const w = wildOfLevel(L)
    if (!w) continue
    const army = wildDefense(w.c)
    out.push({
      key: `wal${L}`, group: 'wal', name: `Wal Stufe ${L}`, blurb: L <= 3 ? 'Ein einsamer Wal, kaum gepanzert.' : L <= 9 ? 'Ein wilder Koloss mit wachsender Abwehr.' : 'Ein alter Wal hinter dem Sprungtor.',
      imgKey: `wal${L}`, fallback: null, army, weak: weaknessOf(army), where: w.vorrh ? 'Vorrh-12 (hinter dem Sprungtor)' : 'Seraph-7, Systemkarte',
      seen: (c) => (c.wild ?? 0) >= L, how: `Besiege einen Wal der Stufe ${L}.`,
    })
  }
  for (const id of BOSS_IDS) {
    const b = BOSSES[id]
    out.push({
      key: id, group: 'uralt', name: b.colossus.name, blurb: BOSS_BLURB[id] ?? b.lore, imgKey: id, fallback: `/img/boss/${id}.webp`,
      army: b.army, weak: weaknessOf(b.army), where: id.startsWith('v-') ? 'Vorrh-12' : 'Seraph-7, Systemkarte',
      seen: BOSS_SEEN[id], how: id === 'brutmutter' ? 'Greife die Brutmutter an.' : 'Greife die Uralten an.',
    })
  }
  const swarm = swarmArmy(0)
  out.push({
    key: 'piraten', group: 'pirat', name: 'Leerenpiraten', blurb: 'Überfälle auf deinen Koloss. Stacheltürme und Schiffe halten sie auf.', imgKey: 'piraten', fallback: null,
    army: null, weak: null, where: 'Überfälle auf deinen Koloss', seen: (c) => c.stats.piratesRepelled >= 1, how: 'Wehre einen Überfall ab.',
  })
  out.push({
    key: 'mutterschiff', group: 'pirat', name: 'Piraten-Mutterschiff', blurb: `Montags in ${SWARM_MAX_WAVES} immer stärkeren Wellen. Viele leichte Schiffe, dazu Kreuzer.`, imgKey: 'mutterschiff', fallback: null,
    army: swarm, weak: weaknessOf(swarm), where: 'Systemkarte, montags', seen: (c) => c.stats.swarmWins >= 1, how: 'Besiege eine Welle.',
  })
  for (const name of FOE_ORDER) {
    const f = FOES[name], d = foeFirstDepth(name)
    out.push({
      key: `riss-${f.key}`, group: 'riss', name: f.name, blurb: f.tag, imgKey: `riss-${f.key}`, fallback: `/img/dive/${f.img}.webp`,
      army: null, weak: null, where: d ? `Riss, ab Tiefe ${d} (${ZONES.find((z) => z.from <= d)?.name ?? 'Riss'})` : 'Riss',
      seen: (c) => d != null && (c.stats.diveBest ?? 0) >= d, how: d ? `Erreiche im Riss die Tiefe ${d}.` : 'Tauche im Riss.',
    })
  }
  const g = towerFloor(5)
  out.push({
    key: 'turmwaechter', group: 'turm', name: 'Turmwächter', blurb: 'Alle 5 Etagen steht ein Wächter. Er ist stärker als die Echos davor.', imgKey: 'turmwaechter', fallback: null,
    army: g.army, weak: weaknessOf(g.army), where: 'Leerenturm, jede 5. Etage', seen: (c) => (c.stats.towerFloor ?? 0) >= 5, how: 'Bezwinge Etage 5 im Leerenturm.',
  })
  for (const r of Object.values(TOWER_RULES)) {
    if (r.id === 'normal') continue
    const fl = Array.from({ length: 60 }, (_, i) => i + 3).find((n) => towerFloor(n).rule.id === r.id && !towerFloor(n).guardian)
    out.push({
      key: `turm-${r.id}`, group: 'turm', name: r.name, blurb: r.desc, imgKey: `turm-${r.id}`, fallback: null, army: null, weak: null,
      where: fl ? `Leerenturm, zum Beispiel Etage ${fl}` : 'Leerenturm', seen: (c) => fl != null && (c.stats.towerFloor ?? 0) >= fl, how: fl ? `Erreiche Etage ${fl} im Leerenturm.` : 'Steige im Turm.',
    })
  }
  return (cache = out)
}
export const beastsSeen = (c: QuestContext) => bestiary().filter((b) => b.seen(c))
/** Bildpfad: Manifest zuerst, sonst Rückfall, sonst null (Platzhalter). */
export const beastImage = (b: Beast, manifest: Record<string, string> | null | undefined): string | null => manifest?.[b.imgKey] ?? b.fallback

// ───── Galerie ─────
export type GalleryKind = 'figur' | 'uralt' | 'kapitel' | 'szene'
export interface GalleryItem { id: string; kind: GalleryKind; title: string; sub: string; src: string }
/** Alle freigeschalteten Bilder: Porträts der Figuren (nach Fortgang), Uralte (nach Entdeckung), Kapitelbilder (Manifest), Szenen des Risses. */
export function galleryItems(reached: number, c: QuestContext | null | undefined, chapters: Record<string, string> | null | undefined): GalleryItem[] {
  const out: GalleryItem[] = []
  for (const m of CAST) if (castKnown(m, reached)) out.push({ id: `figur-${m.id}`, kind: 'figur', title: m.name, sub: m.role, src: `/img/cast/${m.id}.webp` })
  if (c) for (const id of BOSS_IDS) if (BOSS_SEEN[id](c)) out.push({ id: `uralt-${id}`, kind: 'uralt', title: BOSSES[id].colossus.name, sub: 'Uralter', src: `/img/boss/${id}.webp` })
  for (const ch of CHAPTERS) { const s = chapters?.[String(ch.no)]; if (s && ch.no <= reached) out.push({ id: `kap-${ch.no}`, kind: 'kapitel', title: ch.title, sub: `Kapitel ${ch.no}`, src: s }) }
  if (c) for (const z of ZONES) if ((c.stats.diveBest ?? 0) >= z.from) out.push({ id: `szene-${z.key}`, kind: 'szene', title: z.name, sub: 'Der Riss', src: `/img/dive/${z.key}.webp` })
  return out
}

// ───── Was bisher geschah ─────
export interface RecapFrame { src: string | null; who: string; text: string; castId?: string }
/** Sätze eines Textes (für Sprechblasen). */
const sentences = (s: string) => (s.match(/[^.!?]+[.!?]+["“”]?/g) ?? [s]).map((x) => x.trim()).filter(Boolean)
/** 3–4 Bilder zum Rückblick auf das Kapitel vor `no`: Comic-Seiten (Manifest), sonst Kapitelbild bzw. Porträts, Sprechblasen aus dem Epilog. */
export function recapFor(no: number, media: { comic?: Record<string, string[]> | null; chapters?: Record<string, string> | null } = {}): RecapFrame[] | null {
  const prev = CHAPTER_BY_NO.get(no - 1)
  if (!prev || no < 3) return null
  const text = [prev.epilogue, prev.epilogueExtra].filter(Boolean).join(' ')
  const lines = sentences(text).slice(0, 4)
  while (lines.length < 3) lines.push(prev.intro ? sentences(prev.intro)[lines.length] ?? prev.title : prev.title)
  const comic = media.comic?.[String(prev.no)] ?? []
  const cover = media.chapters?.[String(prev.no)] ?? null
  const faces = CAST.filter((m) => m.from <= prev.no).slice(-4).reverse()
  const n = Math.min(4, lines.length)
  return lines.slice(0, n).map((line, i) => {
    const face = faces[i % Math.max(1, faces.length)]
    return { src: comic[i] ?? (i === 0 ? cover : null) ?? (face ? `/img/cast/${face.id}.webp` : null), who: i === 0 || !face ? 'Chronik' : face.name, text: line, castId: face?.id }
  })
}
/** Bild für die StoryCard eines Kapitels (Kapitelbild aus dem Manifest oder null). Für p4: `chapterImage(no, manifest)`. */
export const chapterImage = (no: number, manifest: Record<string, string> | null | undefined): string | null => manifest?.[String(no)] ?? null
