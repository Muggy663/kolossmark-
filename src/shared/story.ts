// Kapitel der Geschichte: Fortschritt, Zeitschranke und Übernahme alter Spielstände (reine Funktionen, auch für Tests).
import { QUEST_BY_ID, currentStory, currentTutorial, type Quest } from './quests'
import { CHAPTERS, CHAPTER_BY_NO, chapterNoOf, chapterOpensAt, finaleIdOf, type ChapterDef } from './storyChapters'

export { CHAPTERS, CHAPTER_BY_NO, CHAPTER_COUNT, STORY_TITLES, STORY_TITLE_BY_ID, introWithEchoes, chosenOption, chapterNoOf, chapterOfId, isFinaleId, chapterOpensAt, nextChapterStart, DAY_MS } from './storyChapters'
export type { ChapterDef, ChoiceOption } from './storyChapters'
export { missionTalk } from './storyTalk'
export { LOGBOOK, CAST, castEntriesFor, castKnown } from './storyCast'

export type ChapterState = 'done' | 'current' | 'waiting' | 'locked'
const has = (claimed: string[], id: string) => claimed.includes(id)

/** Wie viele Missionen eines Kapitels sind abgeholt (sichtbare Missionen, also ohne ausgeblendete)? */
export function chapterCounts(ch: ChapterDef, claimed: string[]): [number, number] {
  const ids = ch.ids.filter((id) => QUEST_BY_ID.has(id))
  return [ids.filter((id) => has(claimed, id)).length, ids.length]
}
export const chapterDone = (ch: ChapterDef, claimed: string[]) => { const [a, b] = chapterCounts(ch, claimed); return a >= b }

/** Das Kapitel, in dem der Spieler gerade steht (Einweisung = Kapitel 1), oder null, wenn alles erledigt ist. */
export function currentChapter(claimed: string[]): ChapterDef | null {
  if (currentTutorial(claimed)) return CHAPTER_BY_NO.get(1) ?? null
  const q = currentStory(claimed)
  const no = q ? chapterNoOf(q.id) : null
  return no ? CHAPTER_BY_NO.get(no) ?? null : null
}
/** Wartezeit bis zum Beginn eines Kapitels in ms (0 = offen). */
export const waitMs = (no: number, storyStart: Record<string, number> | null | undefined, now: number) => Math.max(0, chapterOpensAt(no, storyStart) - now)

/** Zustand eines Kapitels für das Tagebuch. */
export function chapterState(ch: ChapterDef, claimed: string[], storyStart: Record<string, number> | null | undefined, now: number): ChapterState {
  if (chapterDone(ch, claimed)) return 'done'
  const cur = currentChapter(claimed)
  if (cur?.no !== ch.no) return 'locked'
  return waitMs(ch.no, storyStart, now) > 0 ? 'waiting' : 'current'
}

/** Die nächste Mission des laufenden Kapitels (nach der Einweisung). */
export const currentMission = (claimed: string[]): Quest | null => currentStory(claimed)
/** Ist die aktuelle Mission das Finale des Kapitels? */
export const isLastMission = (q: Quest | null) => !!q && (() => { const no = chapterNoOf(q.id); const ch = no ? CHAPTER_BY_NO.get(no) : null; return !!ch && finaleIdOf(ch) === q.id })()

/** Übernahme eines alten Spielstands: Welche Kapitel zählen als abgeschlossen, wo geht es weiter? Die IDs der alten Missionen bleiben gültig. */
export function migration(claimed: string[]): { done: number[]; current: number | null } {
  return { done: CHAPTERS.filter((c) => chapterDone(c, claimed)).map((c) => c.no), current: currentChapter(claimed)?.no ?? null }
}

/** Höchste Kapitelnummer, die der Spieler erreicht hat (laufend oder abgeschlossen). Schaltet Logbuch und Nebengeschichten frei. */
export function reachedChapter(claimed: string[]): number {
  const cur = currentChapter(claimed)
  if (cur) return cur.no
  return CHAPTERS.every((c) => chapterDone(c, claimed)) ? CHAPTERS.length : 1
}
