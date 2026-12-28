// Missionen anklickbar: aus Ziel und Hinweis ableiten, wohin der Spieler muss.
import { BUILDINGS, BUILDING_KEYS, type BuildingKey } from './shared/economy'
import type { MainView } from './view'

export interface QuestNav {
  tab?: string
  building?: BuildingKey
  view?: MainView
  /** Leerenturm öffnen */
  tower?: boolean
  /** Sprungtor nach Vorrh-12 öffnen */
  gate?: boolean
  /** Den nächsten passenden wilden Wal auf der Karte auswählen */
  wild?: boolean
  /** Tauchgänge (Riss) öffnen. `view: system` steht dabei, damit ein Elternfenster ohne diese Unterstützung wenigstens die Karte zeigt. */
  dive?: boolean
}

/** Gebäude im Text finden (längster Name zuerst, damit „Kolossherz“ nicht in einem anderen Wort steckt). */
const KEYS_BY_NAME_LEN = [...BUILDING_KEYS].sort((a, b) => BUILDINGS[b].name.length - BUILDINGS[a].name.length)
function buildingIn(text: string): BuildingKey | undefined {
  const keys = KEYS_BY_NAME_LEN
  // Im Hinweis steht das Gebäude hinter dem Pfeil („Tab Bauen → Erzbohrer“)
  const part = text.includes('→') ? text.slice(text.indexOf('→')) : text
  return keys.find((k) => part.includes(BUILDINGS[k].name)) ?? keys.find((k) => text.includes(BUILDINGS[k].name))
}

export function navForQuest(q: { target?: string; hint?: string; desc?: string }): QuestNav | null {
  const hint = q.hint ?? ''
  const text = `${hint} ${q.desc ?? ''}`
  const tab = q.target?.match(/data-tab=(\w+)/)?.[1]
  if (q.target === '.tb.gate' || /Vorrh-12/.test(hint)) return { gate: true }
  if (/Leerenturm/.test(text)) return { tower: true }
  if (/Tauchgang|Tauchgänge|im Riss|Riss die Tiefe/.test(text) && !/Berufung/.test(text)) return { dive: true, view: 'system' }
  // Kolonien (zähmen, ausbauen, auflösen) liegen im Tab Bauen
  if (/Kolonie/.test(text) && tab === 'bau') return { tab: 'bau' }
  if (tab === 'bau' || (!tab && /Baue|Errichte|ausbauen|Bauen/.test(text))) {
    const b = buildingIn(hint) ?? buildingIn(text)
    return { tab: 'bau', building: b }
  }
  if (tab) return { tab }
  if (q.target === '.wrap > canvas' && /wilde?n? Koloss|Wal der Stufe|Raubzug/.test(text)) return { view: 'system', wild: true }
  if (q.target === '.wrap > canvas' || /Wochenwal|Karte|Koloss|Raubz|Spion|Uralt|Brutmutter|Pirat/.test(text)) return { view: 'system' }
  if (/Züchte|Werft|Schiffe|Drohne|Türme/.test(text)) return { tab: 'werft' }
  if (/\bGene?\b|Genom|Genlabor|Mutation|erforsch/i.test(text)) return { tab: 'genom' }
  if (/Expedition|Flotte/.test(text)) return { tab: 'flotten' }
  if (/Handel|Nomaden|Basar/.test(text)) return { tab: 'handel' }
  if (/Herde/.test(text)) return { tab: 'herde' }
  return null
}

/** Tages- und Wochenaufträge nach Zähler. */
const DAILY_NAV: Record<string, QuestNav> = {
  builds: { tab: 'bau' }, units: { tab: 'werft' }, research: { tab: 'genom' },
  raids: { view: 'system' }, battles: { view: 'system' }, boss: { view: 'system' }, scouts: { view: 'system' },
  expeditions: { tab: 'flotten' }, tower: { tower: true }, dives: { view: 'system' }, trades: { tab: 'handel' },
}
export const navForDaily = (key: string): QuestNav | null => DAILY_NAV[key] ?? null
