// Ruhiger Start: Neue Spieler sehen zuerst nur das Nötigste. Bereiche schalten sich mit der Einweisung frei.
// Wer alles sehen will, schaltet im Menü die volle Ansicht ein (ab Kolossherz 5 automatisch).
import { ref } from 'vue'
import {
  BUILDING_UNLOCK, BUILDINGS, NEWBIE_BOOST, baseProduction, capacity, cost, freeFinishMs, speedFree,
  type BuildingKey, type PlayerState, type ResourceKey,
} from './shared/economy'
import { buildingTarget, requirementChain } from './shared/requirements'
import { tutorialDone } from './shared/quests'

/** p3: Erklärvideo je neuem Tab (Schlüssel aus public/vid/manifest.json), z. B. mit `videoFor` aus p3media.ts anzeigen. */
export { TAB_VIDEO } from './shared/p3onboard'
export type TabKey = 'bau' | 'genom' | 'werft' | 'flotten' | 'berichte' | 'handel' | 'herde'
const KEY = 'km-expert'
/** Volle Ansicht von Hand eingeschaltet. */
export const expertFlag = ref(localStorage.getItem(KEY) === '1')
export function setExpert(on: boolean) { expertFlag.value = on; localStorage.setItem(KEY, on ? '1' : '0') }
export const isExpert = (s: Pick<PlayerState, 'buildings'> | null | undefined) => expertFlag.value || (s?.buildings.nervenzentrum ?? 1) >= 5

/** Ab welcher abgeschlossenen Mission ein Tab erscheint (oder wenn er schon genutzt wird). */
const TAB_AFTER: Record<TabKey, string | null> = {
  bau: null, werft: 'e3', flotten: 'e4', berichte: 'e4', genom: 'e6', herde: 'e8', handel: 'e9',
}
export function tabVisible(t: TabKey, quests: string[], s: PlayerState, inHerd: boolean): boolean {
  if (isExpert(s) || tutorialDone(quests)) return true
  const after = TAB_AFTER[t]
  if (!after || quests.includes(after)) return true
  if (t === 'werft') return s.buildings.werft > 0
  if (t === 'genom') return s.buildings.genlabor > 0
  if (t === 'herde') return inHerd
  return false
}
/** Gebäude in der Bauliste: freigeschaltete und die der nächsten Kolossherz-Stufe. */
export function buildingVisible(b: BuildingKey, s: PlayerState): boolean {
  if (isExpert(s) || (s.buildings[b] ?? 0) > 0) return true
  return (BUILDING_UNLOCK[b] ?? 0) <= s.buildings.nervenzentrum + 1
}
/** Kurze Erklärung, wenn ein Bereich neu erscheint. */
export const TAB_INFO: Record<TabKey, { title: string; text: string }> = {
  bau: { title: 'Bauen', text: 'Hier wächst deine Stadt.' },
  werft: { title: '🚀 Neu: Werft', text: 'In der Brutwerft züchtest du Schiffe für Angriffe und Türme, die deinen Rücken verteidigen. Die Zucht läuft auch offline weiter.' },
  flotten: { title: '✈ Neu: Flotten', text: 'Hier siehst du deine Flotten unterwegs. Späherdrohnen verraten Abwehr und Siegchance, Expeditionen führen in die Leere.' },
  berichte: { title: '📜 Neu: Berichte', text: 'Kampf- und Spionageberichte landen hier – mit Wiederholung des Kampfes.' },
  genom: { title: '🧬 Neu: Genom', text: 'Mit dem Genlabor veränderst du deinen Koloss selbst: mehr Produktion, schnellere Zucht, härtere Panzer.' },
  herde: { title: '🐋 Neu: Herde', text: 'Schließe dich einer Herde an: Verbündete in der Nähe steigern deine Produktion, gemeinsam besiegt ihr Uralte.' },
  handel: { title: '⚖ Neu: Handel', text: 'Nomaden tauschen an drei Stationen Rohstoffe und Sondergüter. Ist dein Lager voll, ist Handel der beste Weg, Überschuss zu nutzen. Später kommen Markt, Replikator und Ruf dazu.' },
}
/** Der nächste konkrete Handgriff in der Einweisung („Was jetzt?“). Texte setzt die Karte im MissionTracker zusammen. */
export interface NowInfo {
  kind: 'claim' | 'wait' | 'save' | 'build' | 'raid' | 'breed' | 'research' | 'herd'
  /** Gebäude, das jetzt gebaut wird (kann eine Voraussetzung des eigentlichen Ziels sein) */
  name?: string
  level?: number
  /** Eigentliches Ziel, wenn `name` nur dessen Voraussetzung ist */
  via?: string
  /** Fehlende Rohstoffe */
  missing?: { k: ResourceKey; n: number }[]
  /** Geschätzte Minuten, bis alles da ist (null = keine Produktion) */
  minutes?: number | null
  /** Bei „wait“: Restzeit, gratis ab dieser Restzeit, Minutengrenze */
  remainMs?: number
  freeInMs?: number
  freeMin?: number
  count?: number
  goal?: number
}
export function whatNow(s: PlayerState, q: { id: string } | null, done: boolean, now: number, focus: string | null): NowInfo | null {
  if (!q) return null
  if (done) return { kind: 'claim' }
  const freeMin = Math.round(freeFinishMs(s) / 60_000)
  const running = (k: 'build' | 'research') => {
    const x = k === 'build' ? s.queue : s.research
    if (!x) return null
    const remainMs = Math.max(0, x.finishAt - now)
    return { kind: 'wait', remainMs, freeInMs: speedFree(s, k, now) ? 0 : Math.max(0, remainMs - freeFinishMs(s)), freeMin } as NowInfo
  }
  if (q.id === 'e6') return { kind: 'raid', count: s.ships.jaeger }
  if (q.id === 'e5') return { kind: 'breed', count: s.ships.jaeger, goal: 15 }
  if (q.id === 'e9') return { kind: 'herd' }
  if (q.id === 'e8') return running('research') ?? { kind: 'research' }
  if (!focus || !(focus in BUILDINGS)) return null
  const run = running('build')
  if (run) return run
  const f = focus as BuildingKey
  const step = requirementChain(s, buildingTarget(f, (s.buildings[f] ?? 0) + 1))[0]
  const b = (step && step.kind === 'building' ? step.key : f) as BuildingKey
  const lv = (s.buildings[b] ?? 0) + 1
  const c = cost(b, lv)
  const missing = (['erz', 'kristall', 'plasma'] as ResourceKey[]).map((k) => ({ k, n: Math.ceil(c[k] - s.res[k]) })).filter((x) => x.n > 0)
  const via = b !== f ? BUILDINGS[f].name : undefined
  if (!missing.length) return { kind: 'build', name: BUILDINGS[b].name, level: lv, via }
  const prod = baseProduction(s.buildings)
  const boost = now < (s.boostUntil ?? 0) ? NEWBIE_BOOST : 1
  let minutes: number | null = 0
  for (const m of missing) {
    const rate = prod[m.k] * boost / 60
    if (rate <= 0) { minutes = null; break }
    minutes = Math.max(minutes, Math.ceil(m.n / rate))
  }
  return { kind: 'save', name: BUILDINGS[b].name, level: lv, via, missing, minutes }
}
/** Rohstoffe, deren Lager fast voll ist (Überschuss verdunstet). */
export function storageNearFull(s: PlayerState): ResourceKey[] {
  const cap = capacity(s.buildings.lager)
  return (['erz', 'kristall', 'plasma'] as ResourceKey[]).filter((k) => s.res[k] >= cap * 0.9)
}
/** Vorlage für die Rückkehr nach längerer Pause: nur Zahlen, Text baut die Anzeige. */
export function catchUp(s: PlayerState, ready: number, awayMs: number) {
  return { hours: Math.floor(awayMs / 3_600_000), ready, idleBuild: !s.queue, full: storageNearFull(s) }
}
const SEEN = 'km-seen-tabs'
/** Gibt die Tabs zurück, die neu sichtbar und noch nie erklärt wurden (und merkt sie sich). */
export function newlyVisible(tabs: TabKey[]): TabKey[] {
  const raw = localStorage.getItem(SEEN)
  // Erster Aufruf (z. B. erfahrene Spieler): alles Sichtbare gilt als bekannt, keine Erklärflut
  if (raw === null) { localStorage.setItem(SEEN, JSON.stringify(tabs)); return [] }
  const seen = new Set<string>(JSON.parse(raw))
  const fresh = tabs.filter((t) => t !== 'bau' && !seen.has(t))
  if (fresh.length) { for (const t of fresh) seen.add(t); localStorage.setItem(SEEN, JSON.stringify([...seen])) }
  return fresh
}
