// Ruhiger Start: Neue Spieler sehen zuerst nur das Nötigste. Bereiche schalten sich mit der Einweisung frei.
// Wer alles sehen will, schaltet im Menü die volle Ansicht ein (ab Kolossherz 5 automatisch).
import { ref } from 'vue'
import { BUILDING_UNLOCK, type BuildingKey, type PlayerState } from './shared/economy'
import { tutorialDone } from './shared/quests'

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
  werft: { title: '🚀 Neu: Werft', text: 'In der Brutwerft züchtest du Schiffe für Angriffe und Türme, die deinen Rücken verteidigen.' },
  flotten: { title: '✈ Neu: Flotten', text: 'Hier siehst du deine Flotten unterwegs. Späherdrohnen verraten Abwehr und Siegchance, Expeditionen führen in die Leere.' },
  berichte: { title: '📜 Neu: Berichte', text: 'Kampf- und Spionageberichte landen hier – mit Wiederholung des Kampfes.' },
  genom: { title: '🧬 Neu: Genom', text: 'Mit dem Genlabor veränderst du deinen Koloss selbst: mehr Produktion, schnellere Zucht, härtere Panzer.' },
  herde: { title: '🐋 Neu: Herde', text: 'Schließe dich einer Herde an: Verbündete in der Nähe steigern deine Produktion, gemeinsam besiegt ihr Uralte.' },
  handel: { title: '⚖ Neu: Handel', text: 'Nomaden tauschen an drei Stationen Rohstoffe und Sondergüter. Später kommen Markt, Replikator und Ruf dazu.' },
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
