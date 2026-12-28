<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import { X, Play } from 'lucide-vue-next'
import { navForQuest, navForDaily, type QuestNav } from '../questNav'
import {
  QUESTS, TUTORIAL, currentTutorial, currentStory, isDone, rewardText, type Quest, type QuestContext,
} from '../shared/quests'
import {
  dailyList, dailyState, dailyReward, dailyChronit, nextReset, canReroll, DAILY_BONUS, type DailyDef, type DailyState,
  weeklyFor, weeklyReward, weeklyChronit, nextWeek, WEEKLY_BONUS, loginStreakBonus, nextLoginStreak, dayOf, type LoginStreak,
} from '../shared/daily'
import { api, errMsg, failMsg } from '../firebase'
import { toast } from '../toast'
import { celebrate } from '../celebrate'
import { fmtDur } from '../format'
import { t as tl, intlLocale } from '../i18n'
import SternenrufCard from './SternenrufCard.vue'
import Q7Card from './Q7Card.vue'
import { winterShown } from '../winterView'
import { tutFocus } from '../tutfocus'
import { whatNow, storageNearFull, catchUp } from '../onboarding'
import { storyBlockFor } from '../shared/storyBlock'
import { STORY_GATES } from '../shared/r4gates'
import SeasonCard from './SeasonCard.vue'
import { SEASON_MIN_HERZ, seasonId, seasonDef, seasonClaimable, type SeasonSnap, type SeasonGot } from '../shared/season'
import StoryCard from './StoryCard.vue'
import PortraitImg from './PortraitImg.vue'
import { CAST } from '../shared/story'
import { speakLine, setStoryReached } from '../voice'
import { voiceOn } from '../prefs'
import { t } from '../i18n'
import { sideGroups, type SideGroup } from '../shared/p5side'
import P5Recap from './P5Recap.vue'
import StoryJournal from './StoryJournal.vue'
import { reachedChapter, currentChapter, chapterCounts, waitMs, isLastMission, chapterNoOf, CHAPTER_BY_NO, missionTalk, type ChapterDef } from '../shared/story'
import { CAREERS, careerTier, careerProgress, careerReady, careerReward, careerRewardText } from '../shared/careers'

const props = defineProps<{ careers?: Record<string, number> | null; ctx: QuestContext; claimed: string[]; uid: string; daily: DailyState | null | undefined; streak?: LoginStreak | null; now: number; ruf?: Record<string, number>
  seasonSnap?: SeasonSnap | null; seasonGot?: SeasonGot | null
  /** Aus dem Menü geöffnet: ganz ausgeklappt mit Schließen-Knopf */
  popup?: boolean }>()
const emit = defineEmits<{ go: [nav: QuestNav]; close: []; state: [s: { tut: boolean; ready: number }] }>()

const open = ref(!!props.popup)
// Auf dem Handy startet der Tracker als schmale Leiste
const mini = ref(!props.popup && (window.innerWidth <= 760 || window.innerHeight <= 520))
watch(() => props.popup, (p) => { if (p) { open.value = true; mini.value = false } })
const busy = ref('')
const error = ref('')
const burst = ref(0)

// Sofort lokal als erledigt merken – unabhängig davon, wann der Server-Stand ankommt
const localClaimed = ref<string[]>([])
const claimedAll = computed(() => [...new Set([...props.claimed, ...localClaimed.value])])

const tut = computed(() => currentTutorial(claimedAll.value))
const story = computed(() => currentStory(claimedAll.value))
// Versteckte Hürde der aktuellen Story-Mission (z. B. dritter Kolonieplatz erst mit Kolossherz 14)
const storyBlk = computed(() => {
  const q = story.value
  if (!q || isDone(q, props.ctx)) return null
  return storyBlockFor(q, props.ctx)
})
// „Was jetzt?“ auch für Story-Missionen, die ein Gebäude verlangen: nächster Bauschritt samt Rechnung (nur ohne versteckte Hürde)
const storyNow = computed(() => {
  const q = story.value
  if (!q || chapWait.value > 0 || storyBlk.value || isDone(q, props.ctx)) return ''
  const g = (STORY_GATES[q.id] ?? []).find((x) => x.k === 'build')
  if (!g || g.k !== 'build' || (props.ctx.s.buildings[g.key] ?? 0) >= g.level) return ''
  const n = whatNow(props.ctx.s, q, false, props.now, g.key)
  if (!n) return ''
  if (n.kind === 'wait') return tl(`Dein Bau läuft noch ${fmtDur(n.remainMs ?? 0)}.`)
  if (n.kind === 'build') return tl(`Alles da: Baue ${n.name} auf Stufe ${n.level}.`) + (n.via ? ' ' + tl(`Danach kommt ${n.via} an die Reihe.`) : '')
  if (n.kind !== 'save') return ''
  const miss = (n.missing ?? []).map((m) => `${m.n.toLocaleString(intlLocale())} ${tl(RES_NAME[m.k])}`).join(', ')
  const via = n.via ? tl(`Für ${n.via} brauchst du zuerst ${n.name} auf Stufe ${n.level}.`) + ' ' : ''
  return via + tl(`Es fehlen ${miss}.`) + (n.minutes != null ? ' ' + tl(`Deine Minen liefern das in ${nowMin(n.minutes)}. Du kannst die App zwischendurch schließen.`) : '')
})
// Kapitel: Karte beim Beginn, Tagebuch, Wartezeit und Entscheidung
const chap = computed(() => tut.value ? null : currentChapter(claimedAll.value))
const chapCnt = computed(() => chap.value ? chapterCounts(chap.value, claimedAll.value) : [0, 0])
const chapWait = computed(() => chap.value ? waitMs(chap.value.no, props.ctx.storyStart, props.now) : 0)
const localChoice = ref<Record<string, string>>({})
const choicesAll = computed(() => ({ ...(props.ctx.choices ?? {}), ...localChoice.value }))
const needChoice = computed(() => {
  const ch = chap.value
  return !!(ch?.choice && story.value && isLastMission(story.value) && !choicesAll.value[ch.no] && !chapWait.value)
})
const journalOpen = ref(false)
// Zeile einer Figur zur laufenden Story-Mission (solange sie läuft, und wenn sie erfüllt ist)
const talk = computed(() => story.value ? missionTalk(story.value.id, isDone(story.value, props.ctx)) : null)
const talkCastId = computed(() => { const w = talk.value?.who; return w ? CAST.find((c) => c.name === w || c.name.includes(w))?.id ?? '' : '' })
// Sprachausgabe (p4): ▶ liest die Zeile vor; beim Öffnen aus dem Menü einmal automatisch, wenn die Sprachausgabe an ist
const readTalk = (force = true) => { const tk = talk.value; if (tk) speakLine(tk.who, t(tk.line), { translated: true, force }) }
let talkSpoken = ''
watch([talk, () => props.popup], () => { const tk = talk.value; if (!props.popup || !tk || !voiceOn.value || talkSpoken === tk.line) return; talkSpoken = tk.line; readTalk(false) }, { immediate: true })
watch(claimedAll, (c) => setStoryReached(reachedChapter(c)), { immediate: true })
const card = ref<{ chapter: ChapterDef; mode: 'intro' | 'epilogue' } | null>(null)
const SEEN = 'km-story-seen'
const seenNo = () => { try { return Number(localStorage.getItem(SEEN) ?? 0) || 0 } catch { return 0 } }
const setSeen = (n: number) => { try { localStorage.setItem(SEEN, String(n)) } catch { /* egal */ } }
// Beginnt ein Kapitel (offen, noch nicht gezeigt), erscheint seine Karte. Kapitel 1 ist die Einweisung und hat keine.
watch(() => [chap.value?.no, chapWait.value > 0] as const, ([no, waiting]) => {
  if (!no || waiting || no < 2 || no <= seenNo() || card.value) return
  setSeen(no); card.value = { chapter: CHAPTER_BY_NO.get(no)!, mode: 'intro' }
}, { immediate: true })
// Erster Start: Kapitel 1 als Karte. Der Merker hängt am Startzeitpunkt des Kolosses (boostUntil), damit ein Neustart nach einem Weltwipe
// wieder bei null beginnt (auch der Kapitel-Merker wird dann zurückgesetzt).
const START_KEY = 'km-story-start'
onMounted(() => {
  const s = props.ctx.s
  if (props.popup || props.claimed.length || !s.boostUntil) return
  try {
    const mark = props.uid + ':' + s.boostUntil
    if (localStorage.getItem(START_KEY) === mark) return
    localStorage.setItem(START_KEY, mark)
    // Wer alle Karten abgeschaltet hat (Merker > 99, z. B. in den UI-Tests), sieht auch diese nicht
    if (seenNo() > 99) return
    setSeen(1)
    const ch = CHAPTER_BY_NO.get(1)
    if (ch && !card.value) card.value = { chapter: ch, mode: 'intro' }
  } catch { /* egal */ }
})
// Rückblick „Was bisher geschah“ (p5): einmal je Kapitel nach der Kapitelkarte
const recapNo = ref<number | null>(null)
const RECAP = 'km-p5-recap'
function maybeRecap(no: number) { try { if (no < 3 || Number(localStorage.getItem(RECAP) ?? 0) >= no) return; localStorage.setItem(RECAP, String(no)); recapNo.value = no } catch { /* egal */ } }
function closeCard() {
  const was = card.value; card.value = null
  if (was?.mode === 'intro') maybeRecap(was.chapter.no)
  // Nach dem Kapitelende gleich die Karte des nächsten Kapitels, falls es schon offen ist
  if (was?.mode === 'epilogue') {
    const n = currentChapter(claimedAll.value)
    if (n && n.no > was.chapter.no && n.no > seenNo() && !waitMs(n.no, props.ctx.storyStart, props.now)) { setSeen(n.no); card.value = { chapter: n, mode: 'intro' } }
  }
}
async function choose(no: number, key: string) {
  busy.value = 'choice'; error.value = ''
  try { await api.chooseStory({ chapter: no, key }); localChoice.value = { ...localChoice.value, [no]: key } }
  catch (e) { error.value = failMsg(e) } finally { busy.value = '' }
}
const tutIndex = computed(() => tut.value ? TUTORIAL.indexOf(tut.value) + 1 : TUTORIAL.length)
// „Was jetzt?“: der nächste konkrete Handgriff der Einweisung, mit Rechnung statt Rätselraten
const newbie = computed(() => props.ctx.s.buildings.nervenzentrum <= 2)
const nowInfo = computed(() => whatNow(props.ctx.s, tut.value, !!tut.value && isDone(tut.value, props.ctx), props.now, tutFocus.value))
const RES_NAME: Record<string, string> = { erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma' }
const nowMissing = computed(() => (nowInfo.value?.missing ?? []).map((m) => `${m.n.toLocaleString(intlLocale())} ${tl(RES_NAME[m.k])}`).join(', '))
const nowMin = (m: number) => m < 1 ? tl('unter 1 Minute') : m === 1 ? tl('etwa 1 Minute') : tl(`etwa ${m} Minuten`)
const fullRes = computed(() => storageNearFull(props.ctx.s).map((k) => tl(RES_NAME[k])).join(', '))
// Kurzer Satz für die schmale Leiste (Handy)
const pillNow = computed(() => {
  const n = nowInfo.value
  if (!n || !tut.value) return ''
  if (n.kind === 'claim') return tl('Belohnung abholen')
  if (n.kind === 'wait') return n.freeInMs === 0 ? tl('Gratis fertig tippen') : tl(`Bau läuft ${fmtDur(n.remainMs ?? 0)}`)
  if (n.kind === 'save') return n.minutes == null ? '' : tl(`Noch ${n.minutes} Min. sammeln`)
  return ''
})
// Wintermissionen nur im Sternenwinter (oder solange ein erfüllter Auftrag noch einzulösen ist)
const winterOn = computed(() => winterShown(props.now).active)
// Nebenwege und Saisonkapitel (p5) stehen in eigener Gruppe
const sideGroupList = computed(() => sideGroups(claimedAll.value, props.ctx, props.now))
const sayAloud = (g: SideGroup) => { const s = g.current?.side; if (s) speakLine(s.who, t(s.say), { translated: true, force: true }) }
const listed = (q: Quest) => q.chain === 'frei' && !q.side && (!q.winter || winterOn.value || claimedAll.value.includes(q.id) || isDone(q, props.ctx))
// Abholbereite zuerst, dann nach Fortschritt
const free = computed(() => QUESTS.filter((q) => listed(q) && !claimedAll.value.includes(q.id)).map((q, i) => ({ q, i, r: isDone(q, props.ctx) ? 1 : 0 })).sort((a, b) => b.r - a.r || a.i - b.i).map((x) => x.q))
const doneFree = computed(() => QUESTS.filter((q) => listed(q) && claimedAll.value.includes(q.id)).length)
const totalFree = computed(() => QUESTS.filter((q) => listed(q)).length)

// Tagesmissionen
const localDaily = ref<string[]>([])
const today = computed(() => {
  const d = dailyState(props.daily, props.now)
  d.claimed = [...new Set([...d.claimed, ...localDaily.value.filter((x) => x.startsWith(d.day + ':')).map((x) => x.split(':')[1])])]
  return d
})
const dailies = computed(() => dailyList(props.uid, today.value))
const dCount = (d: DailyDef) => Math.min(today.value.counts[d.key] ?? 0, d.goal)
const dDone = (d: DailyDef) => dCount(d) >= d.goal
const dClaimed = (id: string) => today.value.claimed.includes(id)
// Wochenaufträge (gleiche Zähler, ganze Woche)
const weeklies = computed(() => weeklyFor(props.uid, today.value.week ?? ''))
const wGot = computed(() => [...new Set([...(today.value.wclaimed ?? []), ...localDaily.value.filter((x) => x.startsWith('W' + today.value.week + ':')).map((x) => x.split(':')[1])])])
const wCount = (d: DailyDef) => Math.min((today.value.wcounts ?? {})[d.key] ?? 0, d.goal)
const wDone = (d: DailyDef) => wCount(d) >= d.goal
const wClaimed = (id: string) => wGot.value.includes(id)
const wBonusReady = computed(() => weeklies.value.every((d) => wClaimed(d.id)) && !wClaimed(WEEKLY_BONUS))
const weeklyReady = computed(() => weeklies.value.filter((d) => wDone(d) && !wClaimed(d.id)).length + (wBonusReady.value ? 1 : 0))
// Tagesserie (Anmeldebonus): heute gezählt, Bonus morgen
const streakDays = computed(() => props.streak?.day === dayOf(props.now) || props.streak?.day === dayOf(props.now - 86400000) ? props.streak!.count : 0)
const streakTomorrow = computed(() => loginStreakBonus(nextLoginStreak(props.streak, props.now)))
const streakPips = computed(() => Math.min(9, streakDays.value))
const bonusReady = computed(() => dailies.value.every((d) => dClaimed(d.id)) && !dClaimed(DAILY_BONUS))
const dailyReady = computed(() => dailies.value.filter((d) => dDone(d) && !dClaimed(d.id)).length + (bonusReady.value ? 1 : 0))

// Karrieren: Reihen ohne Ende, jede Stufe verlangt mehr
const localTier = ref<Record<string, number>>({})
const tierOf = (id: string) => Math.max(careerTier(props.careers, id), localTier.value[id] ?? 0)
const short = (n: number) => n >= 1e9 ? (n / 1e9).toLocaleString(intlLocale(), { maximumFractionDigits: 1 }) + ' ' + tl('Mrd.') : n >= 1e6 ? (n / 1e6).toLocaleString(intlLocale(), { maximumFractionDigits: 1 }) + ' ' + tl('Mio.') : n.toLocaleString(intlLocale())
const careerList = computed(() => CAREERS.map((c) => {
  const t = tierOf(c.id), [cur, max] = careerProgress(c, props.ctx, t)
  return { c, t, cur, max, ready: careerReady(c, props.ctx, t), reward: careerRewardText(careerReward(props.ctx.s, c, t)) }
}).sort((a, b) => Number(b.ready) - Number(a.ready) || b.cur / b.max - a.cur / a.max))
const careerReadyCount = computed(() => careerList.value.filter((x) => x.ready).length)
const pillPct = computed(() => { const q = tut.value ?? story.value; return q ? pct(q) : null })
const CAREER_KEY = 'km-career-open'
// Neulinge sehen die Karrieren eingeklappt (erst Einweisung und Tagesmissionen), alle anderen wie gewohnt offen
const careerOpen = ref((() => { try { const v = localStorage.getItem(CAREER_KEY); return v === null ? props.ctx.s.buildings.nervenzentrum > 2 : v !== '0' } catch { return true } })())
watch(careerOpen, (v) => { try { localStorage.setItem(CAREER_KEY, v ? '1' : '0') } catch { /* egal */ } })
const doneDailyN = computed(() => dailies.value.filter((d) => dClaimed(d.id)).length)
const doneWeeklyN = computed(() => weeklies.value.filter((d) => wClaimed(d.id)).length)
const cPct = (cur: number, max: number) => Math.min(100, Math.floor((cur / Math.max(1, max)) * 100))
// Esc schließt das Menüfenster
const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape' && props.popup && !journalOpen.value && !card.value) emit('close') }
const VISIT_KEY = 'km-last-visit'
onMounted(() => {
  window.addEventListener('keydown', onEsc)
  // Rückkehr nach längerer Pause: kurze Zusammenfassung, was jetzt ansteht
  if (props.popup) return
  let last = 0
  try { last = Number(localStorage.getItem(VISIT_KEY) ?? 0) || 0; localStorage.setItem(VISIT_KEY, String(Date.now())) } catch { /* egal */ }
  if (!last || Date.now() - last < 6 * 3_600_000) return
  setTimeout(() => {
    const c = catchUp(props.ctx.s, readyCount.value, Date.now() - last)
    const parts: string[] = []
    if (c.ready) parts.push(c.ready === 1 ? tl('1 Belohnung wartet auf dich') : tl(`${c.ready} Belohnungen warten auf dich`))
    if (c.idleBuild) parts.push(tl('Dein Bauplatz ist frei'))
    if (c.full.length) parts.push(tl(`Lager fast voll: ${fullRes.value}`))
    toast(tl(`Willkommen zurück! Du warst ${Math.max(6, c.hours)} Std. weg`), parts.join(' · ') || tl('Dein Koloss hat in der Zeit weiter produziert.'), 'info', 9000)
  }, 2500)
})
window.addEventListener('pagehide', () => { try { localStorage.setItem(VISIT_KEY, String(Date.now())) } catch { /* egal */ } })
async function claimC(id: string, name: string) {
  busy.value = 'c:' + id; error.value = ''
  try {
    const r = (await api.claimCareer({ id })).data
    localTier.value = { ...localTier.value, [id]: r.tier }
    toast(`🏅 ${name}: Stufe ${r.tier} geschafft`, careerList.value.find((x) => x.c.id === id)?.reward ?? '', 'epic', 5000)
    celebrate('mission'); burst.value++
  } catch (e) { error.value = failMsg(e); toast('⚠ Das hat nicht geklappt', errMsg(e), 'warn', 6500) } finally { busy.value = '' }
}
// Saison (Endspiel ab Kolossherz 8): einlösbare Stufen zählen mit
const seasonOn = computed(() => props.ctx.s.buildings.nervenzentrum >= SEASON_MIN_HERZ)
const localSeason = ref<Record<string, number>>({})
const seasonGotNow = computed<SeasonGot>(() => { const id = seasonId(props.now); return { ...(props.seasonGot ?? {}), [id]: { ...(props.seasonGot?.[id] ?? {}), ...localSeason.value } } })
function onSeasonClaimed(goal: string, tier: number) { localSeason.value = { ...localSeason.value, [goal]: tier }; burst.value++ }
const seasonReady = computed(() => { if (!seasonOn.value) return 0; const id = seasonId(props.now); return seasonDef(id).goals.filter((g) => typeof seasonClaimable(id, g.id, props.ctx.s.buildings.nervenzentrum, props.ctx.stats, props.seasonSnap, seasonGotNow.value) === 'number').length })
const readyCount = computed(() => tut.value
  ? (isDone(tut.value, props.ctx) ? 1 : 0)
  : free.value.filter((q) => isDone(q, props.ctx)).length + dailyReady.value + weeklyReady.value + careerReadyCount.value + seasonReady.value + (story.value && !chapWait.value && isDone(story.value, props.ctx) ? 1 : 0))

watchEffect(() => emit('state', { tut: !!tut.value, ready: readyCount.value }))
// Zeigepfeil: solange der Einweisungsschritt offen ist, leuchtet das gesuchte Gebäude bzw. die Einheit
watchEffect(() => { const q = tut.value; tutFocus.value = q?.focus && !isDone(q, props.ctx) ? q.focus(props.ctx) : null })
/** Mission antippen: dorthin springen, wo man sie erledigt. */
function go(nav: QuestNav | null) {
  if (!nav) return
  emit('go', nav)
  if (props.popup && (window.innerWidth <= 760 || window.innerHeight <= 520)) emit('close')
}
const pct = (q: Quest) => { const [c, m] = q.progress(props.ctx); return Math.min(100, (c / m) * 100) }
const prog = (q: Quest) => { const [c, m] = q.progress(props.ctx); return `${c} / ${m}` }

// Die ersten Meilensteine werden groß gefeiert
const MILESTONE: Record<string, ['mission' | 'win' | 'level', string, string]> = {
  e1: ['mission', 'Erster Ausbau!', 'Dein Koloss wächst. Weiter so.'],
  e4: ['mission', 'Die Brut beginnt!', 'Deine ersten Schwarmjäger sind geschlüpft.'],
  e6: ['win', 'Erster Sieg!', 'Wilde Kolosse sind ab jetzt deine Beute.'],
  e8: ['mission', 'Erste Mutation!', 'Dein Koloss verändert sich.'],
  e9: ['level', 'Einweisung geschafft!', 'Story, Tagesmissionen und freie Missionen warten.'],
}
async function claim(q: Quest) {
  busy.value = q.id; error.value = ''
  try {
    await api.claimQuest({ id: q.id })
    localClaimed.value.push(q.id)
    toast(`🎁 Mission erfüllt: ${q.title}`, rewardText(q.reward), 'epic', 5500)
    // Kapitelfinale: Epilog zeigen
    if (q.chain === 'story' && isLastMission(q)) { const no = chapterNoOf(q.id); const ch = no ? CHAPTER_BY_NO.get(no) : null; if (ch) card.value = { chapter: ch, mode: 'epilogue' } }
    const ms = MILESTONE[q.id]
    if (ms) celebrate(ms[0], ms[1], ms[2]); else celebrate('mission')
    burst.value++
  } catch (e) {
    const m = errMsg(e)
    if (String((e as { message?: string })?.message ?? '').includes('bereits')) localClaimed.value.push(q.id)   // schon erledigt: einfach weiter
    else { error.value = m; toast('⚠ Das hat nicht geklappt', m, 'warn', 6500) }
  } finally { busy.value = '' }
}
async function claimD(id: string, title: string) {
  busy.value = id; error.value = ''
  const weekly = id.startsWith('w_')
  const mark = weekly ? `W${today.value.week}:${id}` : `${today.value.day}:${id}`
  try {
    await api.claimDaily({ id })
    localDaily.value.push(mark)
    const reward = weekly ? { ...weeklyReward(props.ctx.s, id === WEEKLY_BONUS), chronit: weeklyChronit(id === WEEKLY_BONUS) } : dailyReward(props.ctx.s, id === DAILY_BONUS)
    toast(id === DAILY_BONUS ? '🧰 Tagestruhe geöffnet!' : id === WEEKLY_BONUS ? '💎 Wochentruhe geöffnet!' : weekly ? `📅 Wochenauftrag: ${title}` : `☀️ Tagesmission: ${title}`, rewardText(reward), 'epic', 5000)
    burst.value++
  } catch (e) {
    const m = errMsg(e)
    if (String((e as { message?: string })?.message ?? '').includes('bereits')) localDaily.value.push(mark)
    else { error.value = m; toast('⚠ Das hat nicht geklappt', m, 'warn', 6500) }
  } finally { busy.value = '' }
}
async function reroll() {
  busy.value = 'reroll'; error.value = ''
  try { await api.rerollDaily(); toast('🎲 Neu gewürfelt!', 'Drei frische Tagesmissionen.', 'info', 3000) }
  catch (e) { error.value = failMsg(e) } finally { busy.value = '' }
}

/** Ziel hervorheben und – falls es ein Tab ist – direkt öffnen. */
function show(q: Quest) {
  go(navForQuest(q))
  if (!q.target) return
  // Der Tab braucht einen Moment zum Aufbauen: bis zu 5 Versuche, bevor wir aufgeben
  let tries = 0
  const mark = () => {
    const el = document.querySelector(q.target!) as HTMLElement | null
    if (!el) { if (++tries < 5) setTimeout(mark, 160); return }
    el.classList.remove('km-highlight'); void el.offsetWidth
    el.classList.add('km-highlight')
    el.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
    setTimeout(() => el.classList.remove('km-highlight'), 4000)
  }
  setTimeout(mark, 120)
  // Danach zur leuchtenden Karte in der Bauliste oder Werft rollen
  const f = q.focus?.(props.ctx)
  if (f) setTimeout(() => document.querySelector(`.blist li[data-b="${f}"], .ulist li[data-u="${f}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 450)
}

// Aufgeklappte Karte (nicht als Popup): andere Ansichten können darauf reagieren (Galerie-Titel auf dem Handy, style.css)
watchEffect(() => document.documentElement.classList.toggle('km-mt-open', !mini.value && !props.popup))
onBeforeUnmount(() => { document.documentElement.classList.remove('km-mt-open'); window.removeEventListener('keydown', onEsc) })
const justDone = ref(false)
watch(() => tut.value && isDone(tut.value, props.ctx), (d, old) => {
  if (d && !old) {
    justDone.value = true; setTimeout(() => { justDone.value = false }, 2500)
    // Handy: Die große Bauliste verdeckt die Missionskarte. Einklappen und die Karte mit dem Abholknopf zeigen,
    // sonst sieht ein Neuling nach dem Bau nur „Ausbau abgeschlossen“ und weiß nicht weiter.
    if (!props.popup && document.documentElement.classList.contains('km-base-tall')) window.dispatchEvent(new CustomEvent('km-panel', { detail: 'close' }))
    if (!props.popup) mini.value = false
  }
})
</script>

<template>
  <div :class="['mt', { open, mini, ready: readyCount > 0, flash: justDone }]">
    <div :key="burst" class="burst" />
    <!-- Schmale Leiste (Handy) -->
    <div v-if="mini" class="pill" role="button" tabindex="0" :aria-label="$t('Missionen aufklappen')" @click="mini = false" @keydown.enter="mini = false" @keydown.space.prevent="mini = false">
      <span class="pl">📋</span>
      <span class="pt">{{ tut ? $t(tut.title) : story ? $t(story.title) : $t('Missionen') }}</span>
      <span v-if="tut && pillNow" class="pg pn">{{ pillNow }}</span>
      <span v-else-if="tut" class="pg">{{ prog(tut) }}</span>
      <span v-else-if="story" class="pg">{{ prog(story) }}</span>
      <span v-if="readyCount" class="badge">🎁 {{ readyCount }}</span>
      <span class="chev">▸</span>
      <i v-if="pillPct !== null" class="pmini"><b :style="{ width: pillPct + '%' }" /></i>
    </div>
    <template v-else>
    <button v-if="popup" class="minbtn x" :title="$t('Schließen')" @click="emit('close')"><X :size="14" /></button>
    <button v-else class="minbtn" :title="$t('Einklappen')" @click="mini = true; open = false">–</button>

    <!-- Einweisung (Pflicht) -->
    <div v-if="tut" class="cur go" @click="show(tut)">
      <div class="lbl">{{ $t(`📋 Einweisung ${tutIndex}/${TUTORIAL.length}`) }}</div>
      <div class="row"><strong>{{ $t(tut.title) }}</strong><span class="pg">{{ prog(tut) }}</span></div>
      <p class="desc">{{ $t(tut.desc) }}</p>
      <div class="bar"><div :style="{ width: pct(tut) + '%' }" /></div>
      <div class="rw">🎁 {{ $t(rewardText(tut.reward)) }}</div>
      <div class="btns">
        <button v-if="isDone(tut, ctx)" class="claim" :disabled="!!busy" @click.stop="claim(tut)">{{ busy === tut.id ? $t('⏳ Wird abgeholt …') : $t('🎁 Belohnung abholen') }}</button>
        <button v-else-if="tut.hint" class="show" @click.stop="show(tut)">👉 {{ $t(tut.hint) }}</button>
      </div>
      <div v-if="nowInfo" class="wn" @click.stop>
        <b class="wnh">💡 {{ $t('Was jetzt?') }}</b>
        <p v-if="nowInfo.kind === 'claim'">{{ $t('Geschafft! Tippe auf „Belohnung abholen“. Die Rohstoffe sind sofort da.') }}</p>
        <template v-else-if="nowInfo.kind === 'wait'">
          <p>{{ $t(`Dein Bau läuft noch ${fmtDur(nowInfo.remainMs ?? 0)}.`) }}</p>
          <p v-if="nowInfo.freeInMs === 0" class="ok">{{ $t('Die Restzeit ist kurz: Tippe in der Bauliste auf „Gratis fertig“, das kostet nichts.') }}</p>
          <p v-else>{{ $t(`Unter ${nowInfo.freeMin} Minuten Restzeit wird „Gratis fertig“ frei. Das ist in ${fmtDur(nowInfo.freeInMs ?? 0)} so weit.`) }}</p>
        </template>
        <template v-else-if="nowInfo.kind === 'save'">
          <p v-if="nowInfo.via">{{ $t(`Für ${nowInfo.via} brauchst du zuerst ${nowInfo.name} auf Stufe ${nowInfo.level}.`) }}</p>
          <p>{{ $t(`Es fehlen ${nowMissing}.`) }}</p>
          <p v-if="nowInfo.minutes != null">{{ $t(`Deine Minen liefern das in ${nowMin(nowInfo.minutes)}. Du kannst die App zwischendurch schließen.`) }}</p>
          <p v-else>{{ $t('Für Plasma brauchst du einen Plasmazapfer. Baue ihn zuerst, sobald es die anderen Rohstoffe erlauben.') }}</p>
        </template>
        <p v-else-if="nowInfo.kind === 'build'">{{ $t(`Alles da: Baue ${nowInfo.name} auf Stufe ${nowInfo.level}.`) }}<template v-if="nowInfo.via"> {{ $t(`Danach kommt ${nowInfo.via} an die Reihe.`) }}</template></p>
        <template v-else-if="nowInfo.kind === 'raid'">
          <p>{{ $t(`Du hast ${nowInfo.count} Schwarmjäger. Wechsle unten zur Systemkarte, tippe auf einen grauen Koloss und starte den Angriff.`) }}</p>
          <p>{{ $t('Graue Kolosse sind wild und die leichteste Beute. Der Kampf läuft von allein, die Beute kommt mit der Flotte zurück.') }}</p>
        </template>
        <p v-else-if="nowInfo.kind === 'breed'">{{ $t(`Du hast ${nowInfo.count} von ${nowInfo.goal} Schwarmjägern. Bestelle den Rest in der Werft, die Zucht läuft auch offline weiter.`) }}</p>
        <p v-else-if="nowInfo.kind === 'research'">{{ $t('Öffne den Tab „Genom“ und starte irgendein Gen. Erste Forschungen sind kurz und kosten wenig.') }}</p>
        <p v-else-if="nowInfo.kind === 'herd'">{{ $t('Tippe auf den Tab „Herde“ und tritt einer an. Mit Verbündeten in der Nähe produzierst du mehr. Allein geht es auch: Gewinne drei Raubzüge.') }}</p>
      </div>
      <p v-if="fullRes" class="wn warn" @click.stop>⚠ {{ $t(`Lager fast voll (${fullRes}): Was darüber liegt, verdunstet. Gib Rohstoffe aus oder baue das Frachtgewölbe aus.`) }}</p>
    </div>

    <template v-else>
      <button class="head" @click="popup ? emit('close') : (open = !open)">
        📋 {{ $t('Missionen') }}
        <span v-if="readyCount" class="badge">{{ $t(`${readyCount} bereit`) }}</span>
        <span class="chev">{{ open ? '▾' : '▸' }}</span>
      </button>

      <!-- Story (optional, roter Faden) -->
      <div v-if="story && chapWait > 0 && chap" class="story wait">
        <div class="lbl">📖 {{ $t(story.chapter) }} <button class="jbtn" @click.stop="journalOpen = true">{{ $t('Tagebuch') }}</button></div>
        <p class="desc">{{ $t(`Das nächste Kapitel beginnt in ${fmtDur(chapWait)}.`) }}</p>
        <p v-if="open" class="lore">„{{ $t(chap.intro) }}“</p>
      </div>
      <div v-else-if="story" class="story go" @click="show(story)">
        <div class="lbl">📖 {{ $t(story.chapter) }} · {{ chapCnt[0] + 1 }}/{{ chapCnt[1] }} <button class="jbtn" @click.stop="journalOpen = true">{{ $t('Tagebuch') }}</button></div>
        <div class="row"><strong>{{ $t(story.title) }}</strong><span class="pg">{{ prog(story) }}</span></div>
        <p v-if="open && story.lore" class="lore">„{{ $t(story.lore) }}“</p>
        <p v-if="talk" class="talk"><PortraitImg v-if="talkCastId" class="tav" :src="`/img/cast/${talkCastId}.webp`" :name="talk.who" :size="28" round /><span><b>{{ talk.who }}:</b> „{{ $t(talk.line) }}“</span></p>
        <p class="desc">{{ $t(story.desc) }}</p>
        <p v-if="storyBlk" class="sblk">{{ $t(storyBlk.text) }} <button v-if="storyBlk.nav" class="sm" @click.stop="go(storyBlk.nav)">{{ $t(storyBlk.label ?? 'Dorthin') }}</button></p>
        <p v-else-if="storyNow" class="wn" @click.stop>💡 {{ storyNow }}</p>
        <div class="bar"><div :style="{ width: pct(story) + '%' }" /></div>
        <div class="row">
          <span class="rw">🎁 {{ $t(rewardText(story.reward)) }}</span>
          <button v-if="isDone(story, ctx) && !needChoice" class="claim sm" :disabled="!!busy" @click.stop="claim(story)">{{ busy === story.id ? '⏳' : $t('Abholen') }}</button>
          <button v-else-if="story.hint && story.target" class="show sm" @click.stop="show(story)">👉</button>
        </div>
        <div v-if="needChoice && chap && chap.choice" class="choice" @click.stop>
          <p class="desc">{{ $t(chap.choice.question) }}</p>
          <div class="opts"><button v-for="o in chap.choice.options" :key="o.key" class="show sm" :disabled="!!busy" @click.stop="choose(chap.no, o.key)">{{ $t(o.label) }}</button></div>
        </div>
      </div>

      <template v-if="open">
        <SeasonCard v-if="seasonOn" :uid="uid" :now="now" :ctx="ctx" :snap="seasonSnap" :got="seasonGotNow" @claimed="onSeasonClaimed" />
        <Q7Card />
    <SternenrufCard :uid="uid" :now="now" :claimed="ruf" />
        <div class="daily">
          <div class="dh">☀️ {{ $t('Tagesmissionen') }} <span>{{ doneDailyN }}/3 · {{ $t(`neu in ${fmtDur(nextReset(now) - now)}`) }}</span></div>
          <p v-if="newbie" class="dhint">{{ $t('Drei kleine Aufgaben pro Tag, sie zählen von allein mit. Sind alle drei erledigt, wartet die Tagestruhe. Kurz vorbeischauen genügt.') }}</p>
          <div v-for="d in dailies" :key="d.id" :class="['dq', 'go', { done: dDone(d), got: dClaimed(d.id) }]" @click="go(navForDaily(d.key))">
            <div class="row"><strong>{{ $t(d.title) }}</strong><span class="pg">{{ dCount(d) }} / {{ d.goal }}</span></div>
            <p class="desc">{{ $t(d.desc) }}</p>
            <div class="bar"><div :style="{ width: dCount(d) / d.goal * 100 + '%' }" /></div>
            <div class="row">
              <span class="rw">🎁 {{ $t(rewardText({ ...dailyReward(ctx.s), chronit: dailyChronit() })) }}</span>
              <span v-if="dClaimed(d.id)" class="got">✓</span>
              <button v-else-if="dDone(d)" class="claim sm" :disabled="!!busy" @click.stop="claimD(d.id, d.title)">{{ $t('Abholen') }}</button>
            </div>
          </div>
          <div :class="['chest', { ready: bonusReady, got: dClaimed(DAILY_BONUS) }]">
            🧰 {{ $t(`Tagestruhe (${dailies.filter((d) => dClaimed(d.id)).length}/3): ${rewardText({ ...dailyReward(ctx.s, true), chronit: dailyChronit(true) })}`) }}
            <button v-if="bonusReady" class="claim sm" :disabled="!!busy" @click="claimD(DAILY_BONUS, 'Truhe')">{{ $t('Öffnen') }}</button>
            <span v-else-if="dClaimed(DAILY_BONUS)" class="got">✓</span>
          </div>
          <!-- Tagesserie: jeder Besuch zählt, der Bonus wächst bis Tag 9 -->
          <div class="streak lit" :title="$t('Komm jeden Tag vorbei: Der Bonus wächst mit jedem Tag in Folge. Ein verpasster Tag halbiert die Serie nur.')">
            <div class="row"><strong>🔥 {{ streakDays === 1 ? $t(`Tagesserie: ${streakDays} Tag`) : $t(`Tagesserie: ${streakDays} Tage`) }}</strong><span class="sub">{{ $t(`morgen +${streakTomorrow.chronit} ⧗ · ${streakTomorrow.erz} Erz`) }}</span></div>
            <div class="pips"><i v-for="n in 9" :key="n" :class="{ on: n <= streakPips, big: n === 9 }">{{ Math.min(10, 1 + n) }}</i></div>
          </div>
          <button v-if="canReroll(today)" class="dice" :disabled="!!busy" @click="reroll">🎲 {{ $t('Tagesmissionen neu würfeln (1× pro Tag)') }}</button>
        </div>

        <div class="daily">
          <div class="dh week">📅 {{ $t('Wochenaufträge') }} <span>{{ doneWeeklyN }}/3 · {{ $t(`neu in ${fmtDur(nextWeek(now) - now)}`) }}</span></div>
          <p v-if="newbie" class="dhint">{{ $t('Wochenaufträge sind größer und laufen sieben Tage. Du schaffst sie nebenbei.') }}</p>
          <div v-for="d in weeklies" :key="d.id" :class="['dq', 'wq', 'go', { done: wDone(d), got: wClaimed(d.id) }]" @click="go(navForDaily(d.key))">
            <div class="row"><strong>{{ $t(d.title) }}</strong><span class="pg">{{ wCount(d) }} / {{ d.goal }}</span></div>
            <p class="desc">{{ $t(d.desc) }}</p>
            <div class="bar"><div :style="{ width: wCount(d) / d.goal * 100 + '%' }" /></div>
            <div class="row">
              <span class="rw">🎁 {{ $t(rewardText({ ...weeklyReward(ctx.s), chronit: weeklyChronit() })) }}</span>
              <span v-if="wClaimed(d.id)" class="got">✓</span>
              <button v-else-if="wDone(d)" class="claim sm" :disabled="!!busy" @click.stop="claimD(d.id, d.title)">{{ $t('Abholen') }}</button>
            </div>
          </div>
          <div :class="['chest', 'wchest', { ready: wBonusReady, got: wClaimed(WEEKLY_BONUS) }]">
            💎 {{ $t(`Wochentruhe (${weeklies.filter((d) => wClaimed(d.id)).length}/3): ${rewardText({ ...weeklyReward(ctx.s, true), chronit: weeklyChronit(true) })}`) }}
            <button v-if="wBonusReady" class="claim sm" :disabled="!!busy" @click="claimD(WEEKLY_BONUS, 'Truhe')">{{ $t('Öffnen') }}</button>
            <span v-else-if="wClaimed(WEEKLY_BONUS)" class="got">✓</span>
          </div>
        </div>

        <div class="daily careers">
          <button class="dh career" :aria-expanded="careerOpen" @click="careerOpen = !careerOpen">🏅 {{ $t('Karrieren') }} <span>{{ careerOpen ? '▾' : '▸' }} {{ $t('ohne Ende, jede Stufe schwerer') }}</span></button>
          <template v-if="careerOpen">
            <div v-for="x in careerList" :key="x.c.id" :class="['dq', 'cq', { done: x.ready }]">
              <div class="row"><strong>{{ x.c.icon }} {{ $t(x.c.name) }} · {{ $t(`Stufe ${x.t + 1}`) }}</strong><span class="pg" :title="cPct(x.cur, x.max) + ' %'">{{ short(x.cur) }} / {{ short(x.max) }}</span></div>
              <div class="bar"><div :style="{ width: Math.min(100, (x.cur / x.max) * 100) + '%' }" /></div>
              <div class="row">
                <span class="rw">🎁 {{ $t(x.reward) }}</span>
                <button v-if="x.ready" class="claim sm" :disabled="!!busy" @click.stop="claimC(x.c.id, x.c.name)">{{ $t('Abholen') }}</button>
              </div>
            </div>
          </template>
        </div>
        <div class="dh free">🎯 {{ $t('Freie Missionen') }} <span>{{ doneFree }}/{{ totalFree }}</span></div>
        <ul class="list">
          <li v-for="q in free" :key="q.id" :class="['go', { done: isDone(q, ctx) }]" @click="go(navForQuest(q))">
            <div class="row"><strong>{{ $t(q.title) }}</strong><span class="pg">{{ prog(q) }}</span></div>
            <p class="desc">{{ $t(q.desc) }}</p>
            <div class="bar"><div :style="{ width: pct(q) + '%' }" /></div>
            <div class="row">
              <span class="rw">🎁 {{ $t(rewardText(q.reward)) }}</span>
              <button v-if="isDone(q, ctx)" class="claim sm" :disabled="!!busy" @click.stop="claim(q)">{{ $t('Abholen') }}</button>
            </div>
          </li>
          <li v-if="!free.length" class="empty">{{ $t('Alle freien Missionen erfüllt. Die Karrieren oben gehen immer weiter.') }}</li>
        </ul>
        <template v-if="sideGroupList.length">
          <div class="dh side">🧭 {{ $t('Nebenwege') }} <span>{{ sideGroupList.reduce((a, g) => a + g.done, 0) }}/{{ sideGroupList.reduce((a, g) => a + g.total, 0) }}</span></div>
          <ul class="list sidelist">
            <li v-for="g in sideGroupList" :key="g.id" :class="['go', { done: g.current && isDone(g.current, ctx) }]" :style="{ '--sc': g.color }" @click="g.current && go(navForQuest(g.current))">
              <div class="row"><strong class="sw">{{ g.who }}</strong><span class="pg">{{ g.done }}/{{ g.total }}</span></div>
              <template v-if="g.current">
                <div class="row"><b class="st">{{ $t(g.current.title) }}</b><span class="pg">{{ prog(g.current) }}</span></div>
                <p class="desc">{{ $t(g.current.desc) }}</p>
                <p v-if="g.current.side" class="talk sidesay"><i>„{{ $t(g.current.side.say) }}“</i>
                  <button class="talkplay" :title="$t('Vorlesen')" :aria-label="$t('Vorlesen')" @click.stop="sayAloud(g)"><Play :size="12" /></button></p>
                <div class="bar"><div :style="{ width: pct(g.current) + '%' }" /></div>
                <div class="row">
                  <span class="rw">🎁 {{ $t(rewardText(g.current.reward)) }}</span>
                  <button v-if="isDone(g.current, ctx)" class="claim sm" :disabled="!!busy" @click.stop="claim(g.current)">{{ $t('Abholen') }}</button>
                </div>
              </template>
              <p v-else class="desc">{{ $t('Alle Aufgaben erledigt.') }}</p>
            </li>
          </ul>
        </template>
      </template>
    </template>
    </template>
    <p v-if="error" class="err">{{ error }}</p>
    <!-- An die Seite gehängt: Der Kasten hat backdrop-filter und overflow:hidden, darin würden feste Fenster abgeschnitten (v0.102) -->
    <Teleport to="body"><P5Recap v-if="recapNo && !card" :chapter="recapNo" @close="recapNo = null" /></Teleport>
    <Teleport to="body"><StoryCard v-if="card" :chapter="card.chapter" :mode="card.mode" :choices="choicesAll" @close="closeCard" /></Teleport>
    <Teleport to="body"><StoryJournal v-if="journalOpen" :claimed="claimedAll" :story-start="ctx.storyStart" :choices="choicesAll" :now="now" :title="null" :ctx="ctx" @close="journalOpen = false" @go="journalOpen = false; go($event)" /></Teleport>
  </div>
</template>

<style scoped>
.mt { position: absolute; right: 12px; bottom: 52px; width: 290px; z-index: 1; color: #dfe7ff; font: 13px var(--font);
  background: rgba(8,12,28,0.88); border: 1px solid rgba(255,215,106,0.45); border-radius: 10px; padding: 10px 12px;
  backdrop-filter: blur(6px); box-shadow: 0 0 20px rgba(255,215,106,0.12); overflow: hidden; box-sizing: border-box; }
.mt.open { max-height: calc(50vh - 40px); overflow-y: auto; }
.mt.popup { max-height: calc(100vh - 160px); max-height: calc(100dvh - 160px); z-index: 6; box-shadow: 0 18px 50px rgba(0,0,0,0.55); }
.mt.ready { border-color: #7dffb0; box-shadow: 0 0 24px rgba(125,255,176,0.35); }
.mt.flash { animation: flash 0.8s ease-out 3; }
@keyframes flash { 50% { box-shadow: 0 0 40px rgba(125,255,176,0.8); transform: scale(1.02); } }
.burst { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 50% 80%, rgba(255,215,106,0.6), transparent 60%); opacity: 0; animation: burst 1.2s ease-out; }
@keyframes burst { 0% { opacity: 1; transform: scale(0.4); } 100% { opacity: 0; transform: scale(2); } }
.lbl { font-size: 10px; letter-spacing: 1px; color: #ffd76a; text-transform: uppercase; }
.cur strong, .story strong { font-size: 15px; margin: 2px 0; }
.desc { margin: 0 0 6px; opacity: 0.85; font-size: 12px; }
.lore { margin: 2px 0 4px; font-size: 12px; font-style: italic; color: #c9b6ff; }
.talk { display: flex; align-items: flex-start; gap: 7px; } .talk .tav { margin-top: 1px; }
.sidelist li { border-left: 3px solid var(--sc, #c9b6ff); } .sw { color: var(--sc, #c9b6ff); } .st { font-size: 12.5px; }
.sidesay { display: flex; align-items: center; gap: 7px; margin: 2px 0 4px; font-size: 12px; color: #dcd6f5; }
.talk .talkplay { flex: none; display: grid; place-items: center; width: 22px; height: 22px; min-height: 22px; padding: 0; border-radius: 50%; }
.talk { margin: 2px 0 4px; font-size: 12px; line-height: 1.4; color: #dcd6f5; } .talk b { color: #c9b6ff; font-weight: 600; }
.story { margin-top: 8px; padding-top: 8px; border-top: 1px solid rgba(201,182,255,0.3); }
.story .lbl { color: #c9b6ff; }
.jbtn { margin-left: 6px; padding: 1px 8px !important; font-size: 10.5px; border-radius: 999px; }
.story.wait .desc { color: var(--cyan, #7fe3ff); }
.choice { margin-top: 6px; } .choice .opts { display: flex; gap: 6px; flex-wrap: wrap; }
.bar { height: 5px; border-radius: 999px; background: rgba(0,0,0,0.45); overflow: hidden; margin-bottom: 5px; }
.bar div { height: 100%; background: linear-gradient(90deg, #b8860b, #ffd76a); transition: width .6s; }
.ready .cur .bar div, li.done .bar div, .dq.done .bar div { background: linear-gradient(90deg, #2a8a5a, #7dffb0); }
.rw { font-size: 11px; color: #ffd76a; }
.btns { margin-top: 7px; }
.dhint { margin: 0 0 6px; font-size: 11.5px; line-height: 1.4; color: #aeb9dd; }
.wn { margin: 8px 0 0; padding: 7px 9px; border-radius: 10px; font-size: 12px; line-height: 1.45; color: #dfe7ff; background: rgba(127,227,255,0.07); border: 1px solid rgba(127,227,255,0.25); }
.wn p { margin: 3px 0 0; } .wn .ok { color: #7dffb0; }
.wnh { font-size: 10.5px; letter-spacing: 1px; text-transform: uppercase; color: var(--cyan, #7fe3ff); }
.wn.warn { color: #ffd9a8; background: rgba(255,179,106,0.09); border-color: rgba(255,179,106,0.35); }
.pn { color: var(--cyan, #7fe3ff); }
button { background: linear-gradient(180deg, rgba(40,52,110,0.85), rgba(22,30,70,0.85)); color: var(--text); border: 1px solid rgba(110,135,220,0.45); border-radius: 10px; padding: 6px 8px; cursor: pointer; font: inherit; width: 100%; transition: border-color .25s, box-shadow .25s; }
.claim { border-color: #7dffb0; color: #0a2a1a; background: linear-gradient(90deg, #7dffb0, #c8ffdf); font-weight: 700; animation: glow 1s infinite alternate; }
@keyframes glow { to { box-shadow: 0 0 14px #7dffb0; } }
.sm { width: auto; padding: 3px 8px; font-size: 12px; flex: 0 0 auto; }
.sblk { margin: 4px 0 6px; padding: 7px 9px; border-radius: 10px; font-size: 12px; line-height: 1.45; color: #ffe6a8; background: rgba(255,215,106,0.08); border: 1px solid rgba(255,215,106,0.3); }
.sblk .sm { margin-left: 4px; min-height: 30px; }
.show { border-color: #ffd76a; color: #ffd76a; }
.head { display: flex; align-items: center; gap: 6px; border: none; background: none; padding: 0; font-weight: 600; text-align: left; }
.chev { margin-left: auto; }
.badge { background: #7dffb0; color: #0a2a1a; border-radius: 8px; padding: 0 6px; font-size: 11px; }
.list { list-style: none; padding: 0; margin: 6px 0 0; display: grid; gap: 6px; }
.list li { background: linear-gradient(160deg, rgba(30,40,84,0.5), rgba(10,14,34,0.6)); border: 1px solid rgba(150,180,255,0.14); border-radius: 11px; padding: 8px 10px; }
.list li.done { border: 1px solid rgba(125,255,176,0.5); }
.row { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.pg { font-size: 12px; font-weight: 700; color: #ffd76a; white-space: nowrap; }
.empty { opacity: 0.6; text-align: center; }
.err { color: #ff8a8a; margin: 6px 0 0; font-size: 12px; }
.daily { margin-top: 10px; display: grid; gap: 6px; }
.dh.career { background: transparent; border: 0; padding: 0; cursor: pointer; font: inherit; font-weight: 600; color: #bfe3ff; text-align: left; }
.cq.done { border-color: rgba(125,255,176,0.55); }
.dh { font-weight: 600; color: #ffe08a; display: flex; justify-content: space-between; }
.dh span { font-size: 11px; opacity: 0.7; font-weight: 400; }
.dh.free { margin-top: 10px; color: #9fb4ff; }
.dq { background: linear-gradient(160deg, rgba(44,36,18,0.5), rgba(12,15,34,0.6)); border: 1px solid rgba(255,215,106,0.16); border-left: 3px solid rgba(255,215,106,0.55); border-radius: 11px; padding: 8px 10px; }
.dq.done { border-color: rgba(125,255,176,0.5); border-left-color: #7dffb0; box-shadow: 0 0 14px rgba(125,255,176,0.12); }
.dq.got { opacity: 0.5; }
.got { color: #7dffb0; font-weight: 700; }
.chest { font-size: 12px; display: flex; gap: 6px; align-items: center; justify-content: space-between; background: rgba(255,215,106,0.08);
  border: 1px dashed rgba(255,215,106,0.5); border-radius: 11px; padding: 7px 10px; }
.chest.ready { border-style: solid; border-color: #7dffb0; animation: glow 1s infinite alternate; }
.chest.got { opacity: 0.5; }
.dh.week { color: #9fe8ff; }
.wq { background: linear-gradient(160deg, rgba(14,42,64,0.5), rgba(10,14,34,0.6)); border-color: rgba(127,227,255,0.18); border-left-color: rgba(127,227,255,0.6); }
.cq { background: linear-gradient(160deg, rgba(36,26,64,0.5), rgba(10,14,34,0.6)); border-color: rgba(201,182,255,0.18); border-left-color: rgba(201,182,255,0.6); }
.wchest { background: rgba(127,227,255,0.08); border-color: rgba(127,227,255,0.5); }
.streak { padding: 7px 8px; border-radius: 8px; background: linear-gradient(135deg, rgba(255,120,60,0.16), rgba(255,215,106,0.08)); border: 1px solid rgba(255,150,90,0.4); }
.streak.lit { border-color: rgba(255,170,90,0.8); box-shadow: 0 0 14px rgba(255,140,60,0.25); }
.streak .sub { font-size: 11px; color: #ffcf9a; }
.pips { display: grid; grid-template-columns: repeat(9, 1fr); gap: 3px; margin-top: 5px; }
.pips i { font-style: normal; text-align: center; font-size: 10px; padding: 2px 0; border-radius: 5px; background: rgba(0,0,0,0.35); color: #b8a890; }
.pips i.on { background: linear-gradient(135deg, #ff9a5a, #ffd76a); color: #2a1404; font-weight: 700; }
.pips i.big { outline: 1px solid rgba(255,215,106,0.6); }
.dice { border-color: #c9b6ff; color: #e0d4ff; font-size: 12px; }
.pmini { position: absolute; left: 0; right: 0; bottom: 0; height: 2px; background: rgba(0,0,0,0.4); } .pmini b { display: block; height: 100%; background: #ffd76a; }
.pill:focus-visible { outline: 2px solid var(--cyan, #7fe3ff); outline-offset: 2px; border-radius: 8px; }
.mt { overscroll-behavior: contain; }
@media (pointer: coarse) { .claim.sm, .show.sm { min-height: 34px; padding: 5px 12px; } .dice { min-height: 36px; } }
@media (prefers-reduced-motion: reduce) { .claim, .chest.ready, .mt.flash, .burst { animation: none; } .bar div { transition: none; } }
.go { cursor: pointer; transition: background .2s, border-color .2s; }
.go:hover { background-color: rgba(127,227,255,0.08); }
.minbtn.x { display: grid; place-items: center; width: 26px !important; height: 26px; }
.minbtn { position: absolute; top: 4px; right: 6px; width: 22px !important; height: 22px; padding: 0 !important; line-height: 1; border-radius: 6px; z-index: 2; }
.mt.mini { padding: 6px 10px; cursor: pointer; }
.pill { position: relative; display: flex; align-items: center; gap: 7px; white-space: nowrap; overflow: hidden; }
.pill .pt { font-weight: 600; overflow: hidden; text-overflow: ellipsis; flex: 1; }
@media (max-width: 760px) {
  .mt { top: calc(100px + var(--bar2, 0px)); bottom: auto; left: 6px; right: 54px; width: auto; padding: 7px 10px; }
  .mt.open { max-height: 45vh; max-height: 45dvh; }
  .mt.popup { top: calc(76px + var(--bar2, 0px)); right: 6px; max-height: calc(100dvh - 90px - var(--bar2, 0px)); z-index: 12; }
  .cur .rw, .story .lore { display: none; }
}
@media (max-height: 520px) {
  /* Unter der Rohstoffleiste (die sitzt im Querformat oben rechts) */
  .mt { top: 92px; bottom: auto; left: auto; right: 6px; width: 46vw; }
  .mt.mini { width: auto; max-width: 46vw; }
  .mt.open, .mt:not(.mini) { max-height: calc(100vh - 150px); overflow-y: auto; }
  .desc { margin-bottom: 4px; }
}
</style>
