<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { api, db, errMsg, failMsg } from '../firebase'
import {
  HERD_COST, HERD_MAX_MEMBERS, RESONANCE_PER_ALLY, RESONANCE_MAX_ALLIES, RESONANCE_RANGE,
  alliesInRange, roleOf, type Herd, type HerdRole,
  HERD_PROJECTS, HERD_PROJECT_KEYS, HERD_PROJECT_MAX, herdProjectCost, type HerdProjectKey,
  MOTHER_MAX, motherCost, motherOutput, motherBossMult, motherPending,
} from '../shared/herds'
import { RESOURCE_KEYS } from '../shared/economy'
import { fmtClock, fmtDur } from '../format'
import type { Colossus } from '../shared/world'
import type { PlayerState } from '../shared/economy'
import { fmt } from '../format'
import { useConfirmFx } from '../confirmFx'
import HerdChat from './HerdChat.vue'
import P3NewbieBay from './P3NewbieBay.vue'
import P6Banner from './P6Banner.vue'
import P6HerdExtras from './P6HerdExtras.vue'
import P7War from './P7War.vue'
import K2Panel from './K2Panel.vue'
import K2Ads from './K2Ads.vue'
import K2AdLine from './K2AdLine.vue'
import { k2RallyMax } from '../shared/k2herd'
import { shareOrCopy, inviteLink } from '../invite'
import { toast } from '../toast'
import type { HerdRaid } from '../shared/raids'
import { activeAlerts, interceptPlan, canInterceptInTime, canReinforceInTime, pickFastest, slackMs, SIZE_LABEL, reinforceTarget, type HerdAlert } from '../shared/herdAlerts'
import { herdAlerts } from '../herdAlertStore'
import { herdProjects } from '../away'
import { t, lang, intlLocale } from '../i18n'
import { nextWeekStart, splitLeft, contribLevel, rallyPhase, type Contrib } from '../shared/r3herd'
import { HERD_NAME_RE, HERD_DESC_MAX } from '../shared/herds'
import { emptyShips, fleetSpeed, type Ships } from '../shared/units'
import { planFlight, DEFEND_HOURS } from '../shared/missions'
import { colossusPos } from '../shared/world'
import { warpSpeed } from '../shared/economy'
import { fleetSpeedMult } from '../shared/genome'
import { herdSpeedMult } from '../shared/herds'
import { equipSpeed } from '../shared/equipment'
import { relicSpeed } from '../shared/relics'
import { songSpeed } from '../shared/song'
import { webglOk } from '../webgl'
import { defineAsyncComponent } from 'vue'
import { BOSSES, type BossId } from '../shared/boss'
import { SHIP_KEYS, UNITS } from '../shared/units'
import { generateSystem, WORLD_SEED } from '../shared/world'
import { wildLevel } from '../shared/colonies'
import { weekId } from '../shared/sternenruf'
import { RALLY_HOURS, RALLY_BOSSES, RALLY_MAX_FLEETS, rallyShipCount, rallyDue, type Rally } from '../shared/rally'
import { goalOf, goalTarget, goalDone, GOAL_POINTS, GOAL_MEMBER_CAP, GOAL_CHRONIT, HELP_MAX_PER_JOB, HELP_DAILY_MAX } from '../shared/herds'
const Mothership3D = defineAsyncComponent(() => import('./Mothership3D.vue'))

const props = defineProps<{
  herd: Herd | null; myId: string; myName: string; live: PlayerState
  colossus: Colossus; allies: Colossus[]; now: number; allColossi: Colossus[]
  raids?: HerdRaid[]
}>()
const rallyMax = computed(() => props.herd ? k2RallyMax(props.herd) : RALLY_MAX_FLEETS)
const openRaids = computed(() => (props.raids ?? []).filter((r) => r.arriveAt > props.now).sort((a, b) => a.arriveAt - b.arriveAt))

// ── Herden-Alarm: Angriffe auf Mitglieder, verstärken oder abfangen ──
const alertBusy = ref('')
const flightMult = (target: Colossus | null, defend: boolean) =>
  fleetSpeedMult(props.live.genes, false) * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern) * songSpeed(props.colossus, target, defend, props.now)
const alertViews = computed(() => activeAlerts(herdAlerts.value, props.now).map((a) => {
  const mine = a.victim === props.myId
  const target = !mine && a.kind === 'player' ? props.allColossi.find((c) => c.id === a.victim) ?? null : null
  let rShips = emptyShips(), rAt: number | null = null
  if (target) {
    const m = flightMult(target, true)
    const at = (s: Ships) => planFlight(props.colossus, target, s, props.now, m)?.arriveAt ?? null
    rShips = pickFastest(props.live.ships, (s) => canReinforceInTime(a, at(s)))
    rAt = rShips && SHIP_KEYS.some((k) => rShips[k] > 0) ? at(rShips) : null
  }
  let cShips = emptyShips(), cAt: number | null = null
  if (!mine && a.interceptable) {
    const m = flightMult(null, false)
    const from = colossusPos(props.colossus, props.now)
    const at = (s: Ships) => interceptPlan(a, from, props.now, fleetSpeed(s) * m)?.arriveAt ?? null
    cShips = pickFastest(props.live.ships, (s) => canInterceptInTime(a, at(s)))
    cAt = SHIP_KEYS.some((k) => cShips[k] > 0) ? at(cShips) : null
  }
  const rOk = canReinforceInTime(a, rAt), cOk = canInterceptInTime(a, cAt)
  return { a, mine, canReinforce: !!target, rShips, rAt, rOk, cShips, cAt, cOk }
}))
const shipTotal = (s: Ships) => SHIP_KEYS.reduce((n, k) => n + s[k], 0)
const sizeText = (n: number) => t(SIZE_LABEL[Math.max(0, Math.min(3, n))])
const slackText = (at: number | null, impact: number) => at === null ? t('Zu spät: Keine deiner Schiffe schafft es rechtzeitig.') : t(`Ankunft in ${fmtDur(at - props.now)}, ${fmtDur(slackMs({ arriveAt: impact }, at))} vor dem Einschlag`)
async function sendReinforce(v: { a: HerdAlert; rShips: Ships }) {
  alertBusy.value = v.a.fleetId + 'r'
  await run(() => api.launchFleet({ target: reinforceTarget(v.a), ships: { ...v.rShips }, mission: 'defend', hours: DEFEND_HOURS[0] }), t('Verstärkung unterwegs'))
  alertBusy.value = ''
}
async function sendIntercept(v: { a: HerdAlert; cShips: Ships }) {
  alertBusy.value = v.a.fleetId + 'c'
  await run(() => api.launchFleet({ target: 'fl-' + v.a.fleetId, ships: { ...v.cShips }, mission: 'attack' }), t('Abfangflotte unterwegs'))
  alertBusy.value = ''
}

// ── Empfehlungen: Stärke, aktive Mitglieder, Nähe der Bahnen ──
type HerdStats = { score?: number; active?: number; topHerz?: number }
const stats = (h: Herd) => ((h as Herd & { stats?: HerdStats }).stats ?? {}) as HerdStats
/** Anteil der nächsten 24 h, in denen mindestens ein Mitglied in Resonanzreichweite schwimmt. */
function nearness(h: Herd) {
  const mem = props.allColossi.filter((c) => c.herdId === h.id)
  if (!mem.length) return 0
  let hits = 0
  for (let i = 0; i < 24; i++) if (alliesInRange(props.colossus, mem, props.now + i * 3_600_000).length) hits++
  return hits / 24
}
const hq = ref('')
const hSort = ref<'fit' | 'score' | 'active' | 'size'>('fit')
const onlyFree = ref(false)
const ranked = computed(() => {
  const maxScore = Math.max(1, ...list.value.map((h) => stats(h).score ?? 0))
  return list.value.map((h) => {
    const s = stats(h), near = nearness(h)
    const full = h.memberCount >= HERD_MAX_MEMBERS
    const fit = full ? -1 : ((s.score ?? 0) / maxScore) * 0.35 + Math.min(1, (s.active ?? 0) / 5) * 0.35 + near * 0.3
    return { h, s, near, fit }
  }).sort((a, b) => hSort.value === 'score' ? (b.s.score ?? 0) - (a.s.score ?? 0) : hSort.value === 'active' ? (b.s.active ?? 0) - (a.s.active ?? 0) : hSort.value === 'size' ? b.h.memberCount - a.h.memberCount : b.fit - a.fit)
})
const langF = ref('')
const openF = ref(false)
const shownHerds = computed(() => {
  const q = hq.value.trim().toLowerCase()
  return ranked.value.filter((r) => !r.h.newbie && (!q || r.h.name.toLowerCase().includes(q) || r.h.tag.toLowerCase().includes(q)) && (!onlyFree.value || r.h.memberCount < HERD_MAX_MEMBERS)
    && (!langF.value || r.h.lang === langF.value) && (!openF.value || r.h.open))
})
/** Grobe Aktivität einer Herde (Mitglieder der letzten 3 Tage aktiv, laut Herdenstatistik). */
const actClass = (n?: number) => n === undefined ? 'unk' : n >= 3 ? 'hi' : n >= 1 ? 'mid' : 'lo'
const actLabel = (n?: number) => n === undefined ? t('Aktivität unbekannt') : n >= 3 ? t('Sehr aktiv') : n >= 1 ? t('Aktiv') : t('Ruhig')
const LANG_NAME: Record<string, string> = { de: 'Deutsch', en: 'English', fr: 'Français' }
// Gründen: was noch fehlt und ob Name und Kürzel passen
const createProblem = computed(() => {
  if (form.name.trim().length >= 3 && !HERD_NAME_RE.test(form.name.trim())) return t('Im Namen sind nur Buchstaben, Ziffern, Leerzeichen, _ und - erlaubt.')
  if (form.name.trim().length > 0 && form.name.trim().length < 3) return t('Der Name braucht mindestens 3 Zeichen.')
  if (form.tag.length > 0 && form.tag.length < 2) return t('Das Kürzel braucht mindestens 2 Zeichen.')
  if (!canAfford.value) {
    const lack = [props.live.res.erz < HERD_COST.erz ? fmt(HERD_COST.erz - props.live.res.erz) + ' ' + t('Erz') : '', props.live.res.kristall < HERD_COST.kristall ? fmt(HERD_COST.kristall - props.live.res.kristall) + ' ' + t('Kristall') : ''].filter(Boolean).join(' + ')
    return t('Dir fehlen noch') + ' ' + lack + '.'
  }
  return ''
})
function confirmRun(msg: string, fn: () => Promise<unknown>) { if (window.confirm(msg)) void run(fn) }

// ── Einladungen ──
interface Invite { herdId: string; herdName: string; tag: string; fromName: string }
const invites = ref<Invite[]>([])
const unsubInv = onSnapshot(query(collection(db, 'herdInvites'), where('uid', '==', props.myId)),
  (s) => { invites.value = s.docs.map((d) => d.data() as Invite) }, () => {})
onBeforeUnmount(() => unsubInv())
const inviteName = ref('')

const error = ref('')
const info = ref('')
const busy = ref(false)
async function run(fn: () => Promise<unknown>, okText = '') {
  error.value = ''; info.value = ''; busy.value = true
  try { await fn(); info.value = okText } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}

// ── Ohne Herde: Liste und Gründung ──
const list = ref<Herd[]>([])
const form = reactive({ name: '', tag: '', description: '', open: true, lang: lang.value as string })
const canAfford = computed(() => props.live.res.erz >= HERD_COST.erz && props.live.res.kristall >= HERD_COST.kristall)
let unsubList = () => {}
let unsubReq = () => {}
let unsubRal = () => {}

// ── Mit Herde: Anfragen (nur Anführer/Offiziere) ──
interface Req { uid: string; name: string; at: number }
const requests = ref<Req[]>([])
const myRole = computed<HerdRole>(() => props.herd ? roleOf(props.herd, props.myId) : 'member')
const canManage = computed(() => myRole.value !== 'member')

// Neu abonnieren, wenn sich Herde oder eigener Rang ändern
// Vor dem watch anlegen: Mit immediate läuft er sofort und schreibt rallies (sonst Fehler vor der Initialisierung)
const rallies = ref<Rally[]>([])
watch([() => props.herd?.id ?? null, canManage], ([id, manage], old) => {
  const herdChanged = !old || old[0] !== id
  if (herdChanged) unsubList()
  unsubReq(); requests.value = []
  unsubRal(); rallies.value = []
  if (id) {
    unsubRal = onSnapshot(query(collection(db, 'rallies'), where('herdId', '==', id)),
      (s) => { rallies.value = s.docs.map((d) => ({ ...(d.data() as Omit<Rally, 'id'>), id: d.id })) }, () => { rallies.value = [] })
  }
  if (!id) {
    if (herdChanged) {
      unsubList = onSnapshot(query(collection(db, 'herds'), orderBy('memberCount', 'desc'), limit(30)),
        (s) => { list.value = s.docs.map((d) => ({ ...(d.data() as Omit<Herd, 'id'>), id: d.id })) },
        (e) => { error.value = e.message })
    }
  } else if (manage) {
    unsubReq = onSnapshot(collection(db, 'herds', id, 'requests'),
      (s) => { requests.value = s.docs.map((d) => d.data() as Req) }, () => { /* Rang verloren */ })
  }
}, { immediate: true })
onBeforeUnmount(() => { unsubList(); unsubReq(); unsubRal() })

// ── Sammelangriff ──
const openRally = computed(() => rallies.value.find((r) => r.status === 'open') ?? null)
const flyingRallies = computed(() => rallies.value.filter((r) => r.status === 'launched' && (r.arriveAt ?? 0) > props.now))
const wildList = generateSystem(WORLD_SEED).colossi.map((c) => ({ id: c.id, name: c.name, level: wildLevel(c) })).sort((a, b) => a.level - b.level)
const rallyForm = reactive({ target: RALLY_BOSSES[0] as string, hours: 2 })
const rallyShips = reactive<Record<string, number>>({})
const bossName = (id: BossId) => BOSSES[id].colossus.name
const myContrib = computed(() => openRally.value?.contrib[props.myId] ?? null)
const canStartRally = computed(() => !!openRally.value && (canManage.value || openRally.value.organizer === props.myId || rallyDue(openRally.value, props.now)))
const canCancelRally = computed(() => !!openRally.value && (canManage.value || openRally.value.organizer === props.myId))
const contribList = computed(() => Object.entries(openRally.value?.contrib ?? {}).map(([uid, c]) => ({ uid, name: c.name, n: Object.values(c.ships).reduce((a, b) => a + (b ?? 0), 0) })))
const shipsToSend = computed(() => SHIP_KEYS.reduce((a, k) => a + Math.max(0, Math.floor(rallyShips[k] || 0)), 0))
function sendRallyShips() {
  const r = openRally.value
  if (!r) return
  const ships: Record<string, number> = {}
  for (const k of SHIP_KEYS) { const n = Math.floor(rallyShips[k] || 0); if (n > 0) ships[k] = Math.min(n, props.live.ships[k] ?? 0) }
  void run(() => api.joinRally({ rallyId: r.id, ships }), 'Flotte im Sammelpunkt.').then(() => { if (!error.value) for (const k of SHIP_KEYS) rallyShips[k] = 0 })
}
function allShips() { for (const k of SHIP_KEYS) rallyShips[k] = Math.floor(props.live.ships[k] ?? 0) }
// Zuletzt gewähltes Ziel und Sammeldauer merken (nur auf diesem Gerät)
const RALLY_PREF = 'km-rally-pref'
try {
  const p = JSON.parse(localStorage.getItem(RALLY_PREF) ?? '{}') as { target?: string; hours?: number }
  if (typeof p.target === 'string' && ((RALLY_BOSSES as readonly string[]).includes(p.target) || wildList.some((w) => w.id === p.target))) rallyForm.target = p.target
  if (typeof p.hours === 'number' && RALLY_HOURS.includes(p.hours)) rallyForm.hours = p.hours
} catch { /* keine Vorgabe */ }
watch(rallyForm, () => { try { localStorage.setItem(RALLY_PREF, JSON.stringify({ target: rallyForm.target, hours: rallyForm.hours })) } catch { /* privat */ } })
// Sammelangriff: Fortschritt, wer fehlt, Erinnerung kurz vor dem Start (nur im Spiel)
const rallyShipSum = computed(() => contribList.value.reduce((a, c) => a + c.n, 0))
const rallyMissing = computed(() => {
  const r = openRally.value, h = props.herd
  if (!r || !h) return []
  return h.members.filter((u) => !r.contrib[u]).map((u) => h.memberNames[u] ?? '?')
})
const rallyPh = computed(() => openRally.value ? rallyPhase(openRally.value.closesAt, props.now) : 'calm')
const rallyLeftText = computed(() => openRally.value ? fmtDur(Math.max(0, openRally.value.closesAt - props.now)) : '')
const rallyRemind = computed(() => !!openRally.value && !myContrib.value && (rallyPh.value === 'soon' || rallyPh.value === 'urgent'))
const rallyRemindText = computed(() => rallyPh.value === 'urgent'
  ? t('Der Sammelangriff startet gleich. Schick jetzt deine Flotte!')
  : t(`Der Sammelangriff startet in ${rallyLeftText.value}. Du hast noch keine Flotte eingezahlt.`))
const remindedRally = new Set<string>()
watch(rallyRemind, (on) => {
  const r = openRally.value
  if (!on || !r || remindedRally.has(r.id)) return
  remindedRally.add(r.id)
  toast('Sammelangriff startet bald', `Noch ${rallyLeftText.value}. Schick deine Flotte in den Sammelpunkt.`, 'warn', 6000)
}, { immediate: true })
function startRally() {
  const r = openRally.value
  if (!r) return
  void run(async () => {
    const res = await api.launchRally({ rallyId: r.id })
    if (!res.data.launched) throw new Error('Der Sammelangriff wurde abgebrochen: ' + res.data.note)
  }, 'Die Flotten fliegen gemeinsam los!')
}

// ── Herdenhilfe und Wochenziel ──
const goal = computed(() => goalOf(props.herd?.goal, weekId(props.now)))
const goalMax = computed(() => goalTarget(props.herd?.memberCount ?? 2))
const goalReached = computed(() => goalDone(props.herd?.goal, weekId(props.now), props.herd?.memberCount ?? 2))
const myGoalPts = computed(() => goal.value.by[props.myId] ?? 0)
const goalTop = computed(() => Object.entries(goal.value.by).filter(([uid]) => props.herd?.members.includes(uid)).map(([uid, n]) => ({ uid, n, name: props.herd?.memberNames[uid] ?? '?' })).sort((a, b) => b.n - a.n))
const goalIdle = computed(() => (props.herd?.members ?? []).filter((u) => !(goal.value.by[u] > 0)).map((u) => props.herd?.memberNames[u] ?? '?'))
// Herdenhilfe: nach „nichts zu verkürzen“ eine Minute Pause, damit niemand den Server mit Probieren belastet
const helpCool = ref(0)
const helpLast = ref('')
const helpWait = computed(() => Math.max(0, Math.ceil((helpCool.value - props.now) / 1000)))
async function doHelp() {
  if (busy.value || helpWait.value > 0) return
  error.value = ''; info.value = ''; busy.value = true
  try {
    const res = await api.herdHelp()
    const d = res.data as { helped: number; savedMs: number; members?: number; left?: number }
    const min = Math.max(1, Math.round(d.savedMs / 60000))
    helpLast.value = d.members !== undefined && d.left !== undefined
      ? t(`Zuletzt: ${d.helped} Aufträge von ${d.members} Mitgliedern um zusammen ${min} min verkürzt. Heute noch ${d.left} Aufträge frei.`)
      : t(`Geholfen: ${d.helped} Aufträge um zusammen ${min} min verkürzt.`)
    toast('Herdenhilfe', helpLast.value, 'success', 4000)
    helpCool.value = props.now + 15_000
  } catch (e) {
    error.value = failMsg(e)
    if ((e as { code?: string })?.code?.endsWith('failed-precondition')) helpCool.value = props.now + 60_000
  } finally { busy.value = false }
}
// Wochenziel: Restzeit bis zum Wechsel (Montag 00:00 MEZ) und nötiges Tempo
const weekLeftText = computed(() => {
  const s = splitLeft(nextWeekStart(props.now) - props.now)
  return s.d > 0 ? `${s.d} d ${s.h} h` : s.h > 0 ? `${s.h} h ${s.m} min` : `${Math.max(1, s.m)} min`
})
const weekChangeTitle = computed(() => t('Neues Ziel ab') + ' ' + new Date(nextWeekStart(props.now)).toLocaleString(intlLocale(), { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' }))
const goalPace = computed(() => Math.ceil(goalLeft.value / Math.max(1, Math.ceil((nextWeekStart(props.now) - props.now) / 86_400_000))))
const actText = (l: Contrib) => l === 'none' ? t('noch kein Beitrag') : l === 'full' ? t('Maximum erreicht') : t('diese Woche dabei')
// Sprache der Herde ändern (Anführer)
function setHerdLang(l: string) { const p: Record<string, unknown> = { lang: l }; void run(() => api.updateHerd(p as never), 'Gespeichert.') }

const nearby = computed(() => alliesInRange(props.colossus, props.allies, props.now))
const bonusPct = computed(() => Math.min(RESONANCE_MAX_ALLIES, nearby.value.length) * RESONANCE_PER_ALLY * 100)
const members = computed(() => {
  const h = props.herd
  if (!h) return []
  const order: Record<HerdRole, number> = { leader: 0, officer: 1, member: 2 }
  return h.members.map((uid) => {
    const col = props.allColossi.find((c) => c.id === uid)
    return {
      uid, name: h.memberNames[uid] ?? '?', role: roleOf(h, uid),
      near: nearby.value.some((c) => c.id === uid),
      herz: col?.herz ?? 0, pts: goal.value.by[uid] ?? 0, diving: (col?.divingUntil ?? 0) > props.now,
      lvl: contribLevel(goal.value.by[uid] ?? 0, GOAL_MEMBER_CAP), pct: Math.min(100, ((goal.value.by[uid] ?? 0) / GOAL_MEMBER_CAP) * 100),
    }
  }).sort((a, b) => order[a.role] - order[b.role] || a.name.localeCompare(b.name))
})
// Kurzleiste und Sprungmarken: der Herdenreiter ist lang geworden
const root = ref<HTMLElement | null>(null)
function jump(key: string) {
  const el = root.value?.querySelector<HTMLElement>('[data-sec="' + key + '"]')
  if (!el) return
  if (el instanceof HTMLDetailsElement) el.open = true
  el.scrollIntoView({ behavior: 'smooth', block: 'start' })
}
const goalPct = computed(() => Math.min(100, Math.round((goal.value.pts / Math.max(1, goalMax.value)) * 100)))
const roleLabel: Record<HerdRole, string> = { leader: '👑 Anführer', officer: '★ Offizier', member: 'Mitglied' }
const desc = ref('')
watch(() => props.herd?.description, (d) => { desc.value = d ?? '' }, { immediate: true })

// ── Herdenschatz und Projekte ──
const treasury = computed(() => {
  const tr = { erz: 0, kristall: 0, plasma: 0, ...(props.herd?.treasury ?? {}) }
  const p = motherPending(props.herd?.mothership, props.now)
  for (const k of RESOURCE_KEYS) tr[k] += p[k]
  return tr
})
// Herden-Mutterschiff
const motherLv = computed(() => props.herd?.mothership?.level ?? 0)
const motherNext = computed(() => motherCost(motherLv.value + 1))
const motherAffordable = computed(() => RESOURCE_KEYS.every((r) => treasury.value[r] >= motherNext.value[r]))
const show3d = ref(webglOk())
const donate = reactive({ erz: 0, kristall: 0, plasma: 0 })
const RES_NAME = { erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma' } as const
const lv = (k: HerdProjectKey) => props.herd?.projects?.[k] ?? 0
// Bestätigungseffekt für Projekte und Mutterschiff (Kosten kommen aus dem Herdenschatz)
const { fx, fire, on } = useConfirmFx()
async function buyProject(k: HerdProjectKey) {
  const c = herdProjectCost(k, lv(k)), next = lv(k) + 1
  await run(() => api.buyHerdProject({ project: k }), `${HERD_PROJECTS[k].name} ausgebaut!`)
  if (!error.value) fire('p:' + k, c, `⬆ Stufe ${next}`)
}
async function buyMother() {
  const c = motherNext.value, first = !motherLv.value, next = motherLv.value + 1
  await run(() => api.buildMothership(), first ? 'Das Mutterschiff erwacht!' : 'Mutterschiff ausgebaut!')
  if (!error.value) fire('mother', c, first ? '🛸 erwacht' : `⬆ Stufe ${next}`)
}
const affordable = (k: HerdProjectKey) => {
  const c = herdProjectCost(k, lv(k))
  return RESOURCE_KEYS.every((r) => treasury.value[r] >= c[r])
}
function doDonate() {
  const res = { erz: Math.floor(donate.erz || 0), kristall: Math.floor(donate.kristall || 0), plasma: Math.floor(donate.plasma || 0) }
  void run(() => api.donateToHerd({ res }), 'Danke! Deine Spende liegt im Herdenschatz.').then(() => { if (!error.value) { donate.erz = 0; donate.kristall = 0; donate.plasma = 0 } })
}
// Willkommen für neue Mitglieder: einmal je Herde, danach gemerkt (nur auf diesem Gerät)
const WELCOME_KEY = 'km-herd-welcome'
const readList = (k: string): string[] => { try { const v = JSON.parse(localStorage.getItem(k) ?? '[]'); return Array.isArray(v) ? v.slice(-30) : [] } catch { return [] } }
const welcomed = ref<string[]>(readList(WELCOME_KEY))
const showWelcome = computed(() => !!props.herd && !welcomed.value.includes(props.herd.id))
function closeWelcome() {
  if (!props.herd) return
  welcomed.value = [...welcomed.value, props.herd.id]
  try { localStorage.setItem(WELCOME_KEY, JSON.stringify(welcomed.value)) } catch { /* privat */ }
}
// Angeheftete Mitteilung: die Beschreibung der Herde. „Neu“, solange sie seit dem letzten Lesen geändert wurde.
const NOTE_KEY = 'km-herd-note'
const noteHash = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h) }
const noteSeen = ref<Record<string, string>>((() => { try { return JSON.parse(localStorage.getItem(NOTE_KEY) ?? '{}') as Record<string, string> } catch { return {} } })())
const noteNew = computed(() => !!props.herd?.description && !showWelcome.value && noteSeen.value[props.herd.id] !== noteHash(props.herd.description))
function noteRead() {
  if (!props.herd) return
  noteSeen.value = { ...noteSeen.value, [props.herd.id]: noteHash(props.herd.description ?? '') }
  try { localStorage.setItem(NOTE_KEY, JSON.stringify(noteSeen.value)) } catch { /* privat */ }
}
async function shareHerd() {
  const h = props.herd
  if (!h) return
  const text = t('Komm in meine Herde [{0}] {1} bei Kolossmark. Mit meinem Link bekommst du ein Startgeschenk.').replace('{0}', h.tag).replace('{1}', h.name)
  const r = await shareOrCopy('Kolossmark', text, inviteLink(props.myName))
  if (r === 'copied') toast('Text und Link kopiert', 'Jetzt in einen Chat einfügen.', 'success', 3000)
  else if (r === 'failed') toast('Kopieren nicht möglich', 'Dein Browser erlaubt den Zugriff auf die Zwischenablage nicht.', 'warn', 4000)
}
const chatMentions = ref(0)
const goalLeft = computed(() => Math.max(0, goalMax.value - goal.value.pts))
const goalWho = computed(() => Object.values(goal.value.by).filter((n) => n > 0).length)
const grantTo = ref('')
const grant = reactive({ erz: 0, kristall: 0, plasma: 0 })
function doGrant() {
  const res = { erz: Math.floor(grant.erz || 0), kristall: Math.floor(grant.kristall || 0), plasma: Math.floor(grant.plasma || 0) }
  void run(() => api.grantFromHerd({ to: grantTo.value, res }), 'Ausgezahlt.')
}
</script>

<template>
  <div ref="root" class="herd">
    <P3NewbieBay :herd="herd" :herz="live.buildings.nervenzentrum" :now="now" />
    <!-- Ohne Herde -->
    <template v-if="!herd">
      <p class="intro">{{ $t(`Herden sind Bündnisse von Kolossen. Schwimmen Verbündete in deiner Nähe (≤ ${RESONANCE_RANGE} Einheiten), steigt deine Produktion um ${RESONANCE_PER_ALLY * 100} % pro Koloss (max. +${RESONANCE_PER_ALLY * RESONANCE_MAX_ALLIES * 100} %). Herdenmitglieder können sich nicht angreifen.`) }}</p>

      <template v-if="invites.length">
        <h4 class="inv">{{ $t('✉ Einladungen') }}</h4>
        <ul class="hlist">
          <li v-for="i in invites" :key="i.herdId" class="invite">
            <div v-html="$tr(`<strong>[${i.tag}] ${i.herdName}</strong> lädt dich ein <small>(von ${i.fromName})</small>`)" />
            <div class="row2">
              <button class="ok" :disabled="busy" @click="run(() => api.answerInvite({ herdId: i.herdId, accept: true }), 'Willkommen in der Herde!')">{{ $t('Annehmen') }}</button>
              <button :disabled="busy" @click="run(() => api.answerInvite({ herdId: i.herdId, accept: false }))">{{ $t('Ablehnen') }}</button>
            </div>
          </li>
        </ul>
      </template>

      <K2Ads :herds="list" />
      <h4>{{ $t('Herden im System') }}</h4>
      <p v-if="!list.length" class="empty">{{ $t('Noch keine Herden. Gründe die erste!') }}</p>
      <div v-if="list.length > 3" class="hfind">
        <input v-model="hq" type="search" :placeholder="$t('Herde suchen (Name oder Kürzel)')" :aria-label="$t('Herde suchen')" autocomplete="off" spellcheck="false" />
        <select v-model="langF" :aria-label="$t('Sprache')">
          <option value="">{{ $t('Alle Sprachen') }}</option>
          <option v-for="(n, k) in LANG_NAME" :key="k" :value="k">{{ n }}</option>
        </select>
        <select v-model="hSort" :aria-label="$t('Sortierung')">
          <option value="fit">{{ $t('Empfohlen') }}</option>
          <option value="score">{{ $t('Punkte') }}</option>
          <option value="active">{{ $t('Aktive Mitglieder') }}</option>
          <option value="size">{{ $t('Größe') }}</option>
        </select>
        <label><input v-model="onlyFree" type="checkbox" /> {{ $t('Nur mit freiem Platz') }}</label>
        <label><input v-model="openF" type="checkbox" /> {{ $t('Nur offene') }}</label>
        <span class="cnt" role="status">{{ $t(`${shownHerds.length} von ${list.length} Herden`) }}</span>
      </div>
      <p v-if="list.length && !shownHerds.length" class="empty">{{ $t('Keine Herde gefunden.') }}</p>
      <ul class="hlist">
        <li v-for="(r, idx) in shownHerds" :key="r.h.id" :class="{ rec: hSort === 'fit' && !hq && idx === 0 && r.fit > 0 }">
          <span v-if="hSort === 'fit' && !hq && idx === 0 && r.fit > 0" class="recbadge">{{ $t('⭐ Empfohlen für dich') }}</span>
          <div class="head"><strong><P6Banner :banner="r.h.banner" size="sm" /> [{{ r.h.tag }}] {{ r.h.name }}</strong><span>{{ r.h.memberCount }}/{{ HERD_MAX_MEMBERS }}</span></div>
          <div class="badges">
            <span v-if="r.h.lang" class="bdg" :title="$t('Sprache der Herde')">{{ r.h.lang.toUpperCase() }}</span>
            <span class="bdg">{{ r.h.open ? $t('Offen') : $t('Auf Anfrage') }}</span>
            <span :class="['bdg', actClass(r.s.active)]">{{ actLabel(r.s.active) }}</span>
            <i class="mbar sz" :title="$t(`${r.h.memberCount} von ${HERD_MAX_MEMBERS} Plätzen belegt`)" aria-hidden="true"><b :style="{ width: (r.h.memberCount / HERD_MAX_MEMBERS) * 100 + '%' }" /></i>
          </div>
          <div class="metrics">
            <span :title="$t('Ranglistenpunkte')">🏆 {{ fmt(r.s.score ?? 0) }}</span>
            <span :title="$t('In den letzten 3 Tagen aktiv')">🟢 {{ $t(`${r.s.active ?? '–'} aktiv`) }}</span>
            <span :title="$t('Stärkster Koloss (Kolossherz)')">❤ {{ r.s.topHerz ?? '–' }}</span>
            <span :title="$t('Wie oft Mitglieder in den nächsten 24 h in deiner Nähe schwimmen')">📡 {{ $t(`Nähe ${Math.round(r.near * 100)} %`) }}</span>
          </div>
          <p v-if="r.h.description" class="d">{{ r.h.description }}</p>
          <K2AdLine :herd="r.h" />
          <button :disabled="busy || r.h.memberCount >= HERD_MAX_MEMBERS"
            @click="run(() => api.joinHerd({ herdId: r.h.id }), r.h.open ? 'Willkommen in der Herde!' : 'Anfrage gesendet. Ein Anführer muss zustimmen.')">
            {{ r.h.memberCount >= HERD_MAX_MEMBERS ? $t('Voll') : r.h.open ? $t('Beitreten') : $t('Anfrage senden') }}
          </button>
        </li>
      </ul>

      <h4>{{ $t('Eigene Herde gründen') }}</h4>
      <form class="create" @submit.prevent="run(() => api.createHerd({ ...form, tag: form.tag.toUpperCase() }), 'Herde gegründet!')">
        <input v-model="form.name" :placeholder="$t('Name (3–24 Zeichen)')" :aria-label="$t('Name der Herde')" maxlength="24" minlength="3" required />
        <input v-model="form.tag" :placeholder="$t('Kürzel (2–5, z. B. NOVA)')" :aria-label="$t('Kürzel der Herde')" maxlength="5" minlength="2" required class="tag" autocapitalize="characters" spellcheck="false" />
        <textarea v-model="form.description" :placeholder="$t('Beschreibung (optional)')" maxlength="300" rows="2" />
        <small class="cnt">{{ form.description.length }}/{{ HERD_DESC_MAX }}</small>
        <label class="chk">{{ $t('Sprache der Herde') }}
          <select v-model="form.lang" :aria-label="$t('Sprache der Herde')"><option v-for="(n, k) in LANG_NAME" :key="k" :value="k">{{ n }}</option></select>
        </label>
        <label class="chk"><input v-model="form.open" type="checkbox" /> {{ $t('Offen für alle (sonst nur auf Anfrage)') }}</label>
        <p v-if="createProblem" class="cprob" role="status">{{ createProblem }}</p>
        <button :disabled="busy || !canAfford">{{ $t(`Gründen (${fmt(HERD_COST.erz)} Erz, ${fmt(HERD_COST.kristall)} Kristall)`) }}</button>
      </form>
    </template>

    <!-- Mit Herde -->
    <template v-else>
      <h3 class="p6h"><P6Banner :banner="herd.banner" size="md" /> <span>[{{ herd.tag }}] {{ herd.name }}</span></h3>
      <section v-if="showWelcome" class="welcome" :aria-label="$t('Willkommen in der Herde')">
        <b>{{ $t('Willkommen in der Herde!') }}</b>
        <ol>
          <li><button type="button" class="lnk" @click="jump('chat')">{{ $t('Sag im Herdenchat Hallo.') }}</button></li>
          <li><button type="button" class="lnk" @click="jump('goal')">{{ $t('Sammle Punkte für das Wochenziel. Alle bekommen die Belohnung.') }}</button></li>
          <li><button type="button" class="lnk" @click="jump('treasury')">{{ $t('Spende etwas in den Herdenschatz, das stärkt Projekte für alle.') }}</button></li>
        </ol>
        <button type="button" @click="closeWelcome">{{ $t('Verstanden') }}</button>
      </section>
      <div v-if="herd.description" :class="['pinned', { fresh: noteNew }]" role="note">
        <span class="pin">📌 {{ $t('Mitteilung der Anführung') }}<em v-if="noteNew"> · {{ $t('neu') }}</em></span>
        <p class="d">{{ herd.description }}</p>
        <button v-if="noteNew" type="button" class="lnk" @click="noteRead">{{ $t('Gelesen') }}</button>
      </div>
      <div v-if="rallyRemind" :class="['rremind', rallyPh]" role="status">
        <span>{{ rallyRemindText }}</span>
        <button type="button" class="lnk" @click="jump('rally')">{{ $t('Zum Sammelpunkt') }}</button>
      </div>
      <div :class="['reso', { on: bonusPct > 0 }]">
        <strong>{{ $t(`Schwarmresonanz: +${bonusPct} %`) }}</strong>
        <span>{{ $t(`${nearby.length} Verbündete in Reichweite`) }}</span>
      </div>

      <button type="button" class="shareh" @click="shareHerd">{{ $t('Herde teilen') }}</button>
      <nav class="sum" :aria-label="$t('Herde auf einen Blick')">
        <button type="button" @click="jump('members')">{{ $t('👥 Mitglieder') }} <b>{{ herd.memberCount }}/{{ HERD_MAX_MEMBERS }}</b></button>
        <button v-if="alertViews.length" type="button" class="alarm" @click="jump('alerts')">{{ $t('⚠ Angriffe') }} <b>{{ alertViews.length }}</b></button>
        <button type="button" :class="{ done: goalReached }" @click="jump('goal')">{{ $t('🎯 Wochenziel') }} <b>{{ goalPct }} %</b></button>
        <button type="button" @click="jump('treasury')">{{ $t('Schatz') }}</button>
        <button type="button" @click="jump('rally')">{{ $t('🚀 Sammelangriff') }}<b v-if="openRally"> {{ rallyLeftText }}</b></button>
        <button type="button" @click="jump('monument')">{{ $t('Bauwerk') }} <b>{{ herd.monument?.level ?? 0 }}/10</b></button>
        <button type="button" :class="{ alarm: chatMentions > 0 }" @click="jump('chat')">{{ $t('💬 Chat') }}<b v-if="chatMentions > 0"> @{{ chatMentions }}</b></button>
      </nav>

      <template v-if="alertViews.length">
        <h4 class="warn" data-sec="alerts">{{ $t('Angriffe auf deine Herde') }} <small>{{ alertViews.length }}</small></h4>
        <ul class="alerts">
          <li v-for="v in alertViews" :key="v.a.fleetId">
            <b>{{ v.a.attackerName }}</b> → {{ v.a.kind === 'outpost' ? $t(`Außenposten von ${v.a.victimName}`) : v.a.victimName }}
            <span>{{ $t(`Einschlag ${fmtClock(v.a.arriveAt)} · noch ${fmtDur(v.a.arriveAt - now)} · Flotte ${sizeText(v.a.size)}`) }}<template v-if="v.a.joined"> {{ $t(`· Herdenangriff mit ${v.a.joined + 1} Flotten`) }}</template><template v-if="v.a.intercepted"> {{ $t(`· schon ${v.a.intercepted}× abgefangen`) }}</template></span>
            <small v-if="v.mine">{{ $t('Du wirst angegriffen. Deine Herde kann dich verstärken oder den Angriff abfangen.') }}</small>
            <template v-else>
              <div v-if="v.canReinforce" class="arow">
                <button :disabled="busy || !v.rOk" @click="sendReinforce(v)">{{ $t('Verstärken') }}</button>
                <small :class="{ late: !v.rOk }">{{ v.rOk ? slackText(v.rAt, v.a.arriveAt) + ' · ' + $t(`${shipTotal(v.rShips)} Schiffe, 2 h Wache`) : slackText(v.rAt, v.a.arriveAt) }}</small>
              </div>
              <div v-if="v.a.interceptable" class="arow">
                <button :disabled="busy || !v.cOk" @click="sendIntercept(v)">{{ $t('Abfangen') }}</button>
                <small :class="{ late: !v.cOk }">{{ v.cOk ? slackText(v.cAt, v.a.arriveAt) + ' · ' + $t(`${shipTotal(v.cShips)} Schiffe`) : slackText(v.cAt, v.a.arriveAt) }}</small>
              </div>
            </template>
          </li>
        </ul>
      </template>

      <h4 data-sec="members">{{ $t(`Mitglieder (${herd.memberCount}/${HERD_MAX_MEMBERS})`) }}</h4>
      <p class="rolehint">{{ $t('Anführer verwalten alles und ernennen Offiziere. Offiziere nehmen Mitglieder auf, laden ein und starten Sammelangriffe.') }}</p>
      <ul class="mlist">
        <li v-for="m in members" :key="m.uid" :class="{ me: m.uid === myId }">
          <span class="dot" :class="{ near: m.near }" :title="m.near ? $t('in Resonanzreichweite') : ''" />
          <span class="mn">{{ m.name }}<template v-if="m.uid === myId"> {{ $t('(du)') }}</template></span>
          <span class="mmeta">
            <span v-if="m.diving" :title="$t('Taucht gerade im Riss')">🌀</span>
            <span v-if="m.herz" :title="$t('Kolossherz')">❤ {{ m.herz }}</span>
            <span :class="{ zero: !m.pts }" :title="$t('Punkte im Wochenziel')">🎯 {{ m.pts }}</span>
            <i class="mbar" aria-hidden="true"><b :style="{ width: m.pct + '%' }" /></i>
            <span :class="['act', m.lvl]">{{ actText(m.lvl) }}</span>
          </span>
          <span class="role">{{ $t(roleLabel[m.role]) }}</span>
          <span v-if="m.uid !== myId && myRole === 'leader'" class="acts">
            <button v-if="m.role === 'member'" :title="$t('Zum Offizier ernennen')" :aria-label="$t('Zum Offizier ernennen')" @click="run(() => api.setHerdRole({ uid: m.uid, role: 'officer' }))">★</button>
            <button v-if="m.role === 'officer'" :title="$t('Zum Mitglied herabstufen')" :aria-label="$t('Zum Mitglied herabstufen')" @click="run(() => api.setHerdRole({ uid: m.uid, role: 'member' }))">☆</button>
            <button :title="$t('Führung übergeben')" :aria-label="$t('Führung übergeben')" @click="confirmRun($t(`Führung wirklich an ${m.name} übergeben? Du wirst Offizier.`), () => api.setHerdRole({ uid: m.uid, role: 'leader' }))">👑</button>
          </span>
          <button v-if="m.uid !== myId && canManage && m.role !== 'leader' && !(myRole === 'officer' && m.role === 'officer')"
            class="kick" :title="$t('Aus der Herde werfen')" :aria-label="$t('Aus der Herde werfen')" @click="confirmRun($t(`${m.name} aus der Herde werfen?`), () => api.kickHerdMember({ uid: m.uid }))">✕</button>
        </li>
      </ul>

      <h4 data-sec="goal">{{ $t('🎯 Wochenziel der Herde') }}</h4>
      <div class="goal">
        <div class="bar" role="progressbar" :aria-label="$t('Wochenziel der Herde')" aria-valuemin="0" :aria-valuemax="goalMax" :aria-valuenow="Math.min(goal.pts, goalMax)"><i :style="{ width: Math.min(100, (goal.pts / goalMax) * 100) + '%' }" /></div>
        <p class="d" role="status">{{ goalReached ? $t('Ziel erreicht!') : $t(`Noch ${goalLeft} Punkte bis zum Ziel`) }} · {{ $t(`${goalWho} von ${herd.memberCount} haben beigetragen`) }}</p>
        <p class="d wk" :title="weekChangeTitle">{{ $t(`Neues Ziel in ${weekLeftText}`) }}<template v-if="!goalReached && goalLeft > 0"> · {{ $t(`etwa ${goalPace} Punkte pro Tag nötig`) }}</template></p>
        <p v-if="myGoalPts === 0 && !goalReached" class="nudge">{{ $t('Du hast diese Woche noch nichts beigetragen. Eine Spende oder die Herdenhilfe zählt schon.') }}</p>
        <div class="gl"><b>{{ goal.pts }} / {{ goalMax }}</b> <span>{{ $t(`Deine Punkte: ${myGoalPts} / ${GOAL_MEMBER_CAP}`) }}</span></div>
        <p class="d">{{ $t(`Punkte gibt es für Spenden (bis ${GOAL_POINTS.donateMax} je Spende), Herdenhilfe (${GOAL_POINTS.help} je Auftrag) und die Teilnahme an einem Sammelangriff (${GOAL_POINTS.rally}). Wird das Ziel erreicht, holt jeder Beitragende ${GOAL_CHRONIT} Chronit ab. Neues Ziel jede Woche.`) }}</p>
        <button v-if="goalReached && myGoalPts > 0" :disabled="busy" @click="run(() => api.claimHerdGoal(), `Belohnung abgeholt: +${GOAL_CHRONIT} Chronit`)">{{ $t(`+${GOAL_CHRONIT} Chronit abholen`) }}</button>
        <ol v-if="goalTop.length" class="gtopl" :aria-label="$t('Beiträge diese Woche')">
          <li v-for="g in goalTop" :key="g.uid" :class="{ me: g.uid === myId }"><span class="gn">{{ g.name }}</span><i class="mbar" aria-hidden="true"><b :style="{ width: Math.min(100, (g.n / GOAL_MEMBER_CAP) * 100) + '%' }" /></i><span class="gv">{{ g.n }}</span></li>
        </ol>
        <small v-if="goalIdle.length" class="gtop">{{ $t('Noch ohne Beitrag:') }} {{ goalIdle.slice(0, 8).join(', ') }}<template v-if="goalIdle.length > 8"> …</template></small>
      </div>

      <P6HerdExtras :herd="herd" :my-id="myId" :res="live.res" :can-manage="canManage" :now="now" />
      <P7War :herd-id="herd.id" :now="now" />
      <K2Panel v-if="!herd.newbie" :herd="herd" :my-id="myId" :res="live.res" :now="now" :all-colossi="allColossi" />

      <h4>{{ $t('🤝 Herdenhilfe') }}</h4>
      <p class="d">{{ $t(`Verkürzt die laufenden Bau- und Forschungsaufträge deiner Herdenmitglieder um ein paar Minuten (je Auftrag helfen höchstens ${HELP_MAX_PER_JOB} Mitglieder, du kannst ${HELP_DAILY_MAX} Aufträge am Tag verkürzen).`) }}</p>
      <button :disabled="busy || herd.memberCount < 2 || helpWait > 0" @click="doHelp">{{ helpWait > 0 ? $t(`Wieder prüfen in ${helpWait} s`) : $t('Allen helfen') }}</button>
      <p v-if="helpLast" class="d" role="status">{{ helpLast }}</p>

      <h4 data-sec="treasury">{{ $t('Herdenschatz') }}</h4>
      <div class="treasury">
        <span v-for="r in RESOURCE_KEYS" :key="r"><b>{{ fmt(treasury[r]) }}</b> {{ $t(RES_NAME[r]) }}</span>
      </div>
      <form class="donate" @submit.prevent="doDonate">
        <label v-for="r in RESOURCE_KEYS" :key="r">{{ $t(RES_NAME[r]) }}
          <input v-model.number="donate[r]" type="number" min="0" :max="Math.floor(live.res[r])" inputmode="numeric" />
        </label>
        <button :disabled="busy || donate.erz + donate.kristall + donate.plasma <= 0">{{ $t('Spenden') }}</button>
      </form>

      <h4>{{ $t('🛸 Herden-Mutterschiff') }}</h4>
      <div :class="['mother', { 'fx-on': on('mother') }]">
        <span v-if="on('mother')" :key="fx!.id" class="fx-float">{{ $t(fx!.text) }}</span>
        <Mothership3D v-if="motherLv && show3d" :level="motherLv" @failed="show3d = false" />
        <div v-else-if="motherLv" class="m2d"><span>🛸</span></div>
        <p class="d">{{ motherLv ? $t(`Stufe ${motherLv}/${MOTHER_MAX}`) : $t('Noch nicht gebaut.') }} {{ $t('Das Mutterschiff produziert Rohstoffe direkt in den Herdenschatz und stärkt jeden Angriff eurer Mitglieder auf den Urkoloss.') }}</p>
        <div v-if="motherLv" class="peff">{{ $t(`+${fmt(motherOutput(motherLv).erz)} Erz · +${fmt(motherOutput(motherLv).kristall)} Kristall · +${fmt(motherOutput(motherLv).plasma)} Plasma pro Stunde · +${Math.round((motherBossMult(motherLv) - 1) * 100)} % Angriff gegen den Urkoloss`) }}</div>
        <template v-if="motherLv < MOTHER_MAX">
          <div class="pcost">
            <span v-for="r in RESOURCE_KEYS" :key="r" :class="{ miss: treasury[r] < motherNext[r] }">{{ fmt(motherNext[r]) }} {{ $t(RES_NAME[r]) }}</span>
          </div>
          <button v-if="canManage" :disabled="busy || !motherAffordable" @click="buyMother">{{ motherLv ? $t(`Auf Stufe ${motherLv + 1} ausbauen`) : $t('Mutterschiff bauen') }}</button>
          <p v-else class="d">{{ $t('Anführer und Offiziere bauen es aus dem Herdenschatz. Spenden helfen!') }}</p>
        </template>
      </div>

      <h4>{{ $t('Herdenprojekte') }}</h4>
      <p class="d">{{ $t('Projekte wirken für alle Mitglieder. Anführer und Offiziere bauen sie mit dem Herdenschatz aus.') }}</p>
      <ul class="plist">
        <li v-for="k in HERD_PROJECT_KEYS" :key="k" :class="{ done: lv(k) >= HERD_PROJECT_MAX, 'fx-on': on('p:' + k) }">
          <span v-if="on('p:' + k)" :key="fx!.id" class="fx-float">{{ $t(fx!.text) }}</span>
          <div class="head"><strong>{{ $t(HERD_PROJECTS[k].name) }}</strong><span class="plv">{{ $t(`Stufe ${lv(k)}/${HERD_PROJECT_MAX}`) }}</span></div>
          <p class="d">{{ $t(HERD_PROJECTS[k].desc) }}</p>
          <div class="peff">{{ $t('Jetzt:') }} {{ lv(k) ? $t(HERD_PROJECTS[k].effect(lv(k))) : $t('noch ohne Wirkung') }}<template v-if="lv(k) < HERD_PROJECT_MAX"> ➜ {{ $t(HERD_PROJECTS[k].effect(lv(k) + 1)) }}</template></div>
          <template v-if="lv(k) < HERD_PROJECT_MAX">
            <div class="pcost">
              <span v-for="r in RESOURCE_KEYS" :key="r" :class="{ miss: treasury[r] < herdProjectCost(k, lv(k))[r] }">{{ fmt(herdProjectCost(k, lv(k))[r]) }} {{ $t(RES_NAME[r]) }}</span>
            </div>
            <button v-if="canManage" :disabled="busy || !affordable(k)" @click="buyProject(k)">{{ $t('Ausbauen') }}</button>
          </template>
        </li>
      </ul>

      <details v-if="myRole === 'leader'" class="settings">
        <summary>{{ $t('Aus dem Schatz auszahlen') }}</summary>
        <select v-model="grantTo">
          <option value="" disabled>{{ $t('Mitglied wählen') }}</option>
          <option v-for="m in members.filter((x) => x.uid !== myId)" :key="m.uid" :value="m.uid">{{ m.name }}</option>
        </select>
        <div class="donate">
          <label v-for="r in RESOURCE_KEYS" :key="r">{{ $t(RES_NAME[r]) }}
            <input v-model.number="grant[r]" type="number" min="0" :max="treasury[r]" inputmode="numeric" />
          </label>
          <button :disabled="busy || !grantTo || grant.erz + grant.kristall + grant.plasma <= 0" @click="doGrant">{{ $t('Auszahlen') }}</button>
        </div>
      </details>

      <details v-if="herd.log?.length" class="sec" data-sec="log">
        <summary>{{ $t('Herdenchronik') }} <small>{{ herd.log.length }}</small></summary>
        <ul class="hlog">
          <li v-for="(e, i) in herd.log" :key="i"><span class="time">{{ fmtClock(e.at) }}</span> {{ $t(e.text) }}</li>
        </ul>
      </details>

      <template v-if="canManage && requests.length">
        <h4 class="warn">{{ $t('Aufnahmeanfragen') }}</h4>
        <ul class="mlist">
          <li v-for="r in requests" :key="r.uid">
            <span class="mn">{{ r.name }}</span>
            <button @click="run(() => api.respondHerdRequest({ herdId: herd!.id, uid: r.uid, accept: true }))">{{ $t('Annehmen') }}</button>
            <button @click="run(() => api.respondHerdRequest({ herdId: herd!.id, uid: r.uid, accept: false }))">{{ $t('Ablehnen') }}</button>
          </li>
        </ul>
      </template>

      <form v-if="canManage" class="invform" @submit.prevent="run(() => api.inviteToHerd({ name: inviteName }), 'Einladung verschickt.').then(() => { inviteName = '' })">
        <input v-model="inviteName" :placeholder="$t('Kommandant einladen (Name)')" :aria-label="$t('Kommandant einladen (Name)')" maxlength="20" autocomplete="off" spellcheck="false" enterkeyhint="send" />
        <button :disabled="busy || inviteName.length < 3">{{ $t('✉ Einladen') }}</button>
      </form>

      <details class="sec" data-sec="rally" :open="!!openRally || flyingRallies.length > 0">
      <summary>{{ $t('🚀 Sammelangriff') }} <small v-if="openRally">{{ $t('läuft') }}</small></summary>
      <template v-if="openRally">
        <div class="rally">
          <div class="head"><strong>{{ openRally.targetName }}</strong><span :class="['rleft', rallyPh]">{{ $t(`Start in ${fmtDur(Math.max(0, openRally.closesAt - now))}`) }} · {{ fmtClock(openRally.closesAt) }}</span></div>
          <div class="rprog">
            <div class="bar" role="progressbar" :aria-label="$t('Flotten im Sammelpunkt')" aria-valuemin="0" :aria-valuemax="rallyMax" :aria-valuenow="contribList.length"><i :style="{ width: (contribList.length / rallyMax) * 100 + '%' }" /></div>
            <small>{{ $t(`${contribList.length} von ${rallyMax} Flotten, zusammen ${fmt(rallyShipSum)} Schiffe`) }}</small>
          </div>
          <p class="d">{{ $t(`Organisator: ${openRally.organizerName}. Die Flotten sammeln sich an seinem Koloss und fliegen zusammen los (höchstens ${rallyMax} Flotten, je Mitglied eine). Der Einschlag richtet sich nach der langsamsten Flotte.`) }}</p>
          <ul class="rl">
            <li v-for="c in contribList" :key="c.uid" :class="{ me: c.uid === myId }"><b>{{ c.name }}</b><template v-if="c.uid === myId"> {{ $t('(du)') }}</template> {{ $t(`${fmt(c.n)} Schiffe`) }}</li>
            <li v-if="!contribList.length" class="d">{{ $t('Noch keine Flotte im Sammelpunkt.') }}</li>
          </ul>
          <small v-if="rallyMissing.length" class="d">{{ $t('Noch nicht dabei:') }} {{ rallyMissing.slice(0, 8).join(', ') }}<template v-if="rallyMissing.length > 8"> …</template></small>
          <div class="rships">
            <label v-for="k in SHIP_KEYS.filter((x) => (live.ships[x] ?? 0) > 0)" :key="k">{{ $t(UNITS[k].name) }} <small>{{ fmt(live.ships[k]) }}</small>
              <input v-model.number="rallyShips[k]" type="number" min="0" :max="Math.floor(live.ships[k])" inputmode="numeric" />
            </label>
          </div>
          <div class="row2">
            <button :disabled="busy || shipsToSend <= 0" @click="sendRallyShips">{{ $t('Flotte einzahlen') }}</button>
            <button :disabled="busy" @click="allShips">{{ $t('Alle Schiffe') }}</button>
            <button v-if="myContrib" :disabled="busy" @click="run(() => api.withdrawRally({ rallyId: openRally!.id }), 'Schiffe zurückgeholt.')">{{ $t('Zurückholen') }}</button>
          </div>
          <div class="row2">
            <button v-if="canStartRally" class="go" :disabled="busy || !contribList.length" @click="startRally">{{ $t('Jetzt starten') }}</button>
            <button v-if="canCancelRally" class="kick" :disabled="busy" @click="run(() => api.cancelRally({ rallyId: openRally!.id }), 'Sammelangriff abgebrochen.')">{{ $t('Abbrechen') }}</button>
          </div>
        </div>
      </template>
      <form v-else class="rform" @submit.prevent="run(() => api.openRally({ target: rallyForm.target, hours: rallyForm.hours }), 'Sammelangriff eröffnet. Schick jetzt deine Flotte!')">
        <p class="d">{{ $t('Ruf die Herde zusammen: Alle schicken ihre Flotten zu deinem Koloss und fliegen gemeinsam gegen einen Uralten oder wilden Koloss. Für Uralte zählt die Rangliste eurer Herde.') }}</p>
        <select v-model="rallyForm.target">
          <optgroup :label="$t('Uralte')"><option v-for="b in RALLY_BOSSES" :key="b" :value="b">{{ bossName(b) }}</option></optgroup>
          <optgroup :label="$t('Wilde Kolosse')"><option v-for="w in wildList" :key="w.id" :value="w.id">{{ w.name }} ({{ $t(`Stufe ${w.level}`) }})</option></optgroup>
        </select>
        <select v-model.number="rallyForm.hours" :aria-label="$t('Sammeldauer')">
          <option v-for="h in RALLY_HOURS" :key="h" :value="h">{{ h < 1 ? $t(`${h * 60} Minuten sammeln`) : $t(`${h} h sammeln`) }}</option>
        </select>
        <button :disabled="busy">{{ $t('Sammelangriff eröffnen') }}</button>
      </form>
      <ul v-if="flyingRallies.length" class="raids">
        <li v-for="r in flyingRallies" :key="r.id" class="mine">
          <b>{{ r.targetName }}</b> <span>{{ $t(`${Object.keys(r.contrib).length} Flotten unterwegs, Einschlag ${fmtClock(r.arriveAt!)} · noch ${fmtDur(r.arriveAt! - now)}`) }}</span>
        </li>
      </ul>
      </details>

      <details class="sec" data-sec="raids" :open="openRaids.length > 0">
      <summary>{{ $t('⚔ Herdenangriffe') }} <small>{{ openRaids.length }}</small></summary>
      <p v-if="!openRaids.length" class="hint">{{ $t('Wer aus der Herde angreift, kündigt das hier automatisch an. Andere tippen dasselbe Ziel an und schließen sich mit einem Haken an – alle Flotten schlagen gemeinsam ein.') }}</p>
      <ul v-else class="raids">
        <li v-for="r in openRaids" :key="r.leaderId" :class="{ mine: r.owner === myId }">
          <b>{{ r.ownerName }}</b> → {{ r.targetName }}<template v-if="r.system === 'vorrh'"> (Vorrh-12)</template>
          <span>{{ $t(`Einschlag ${fmtClock(r.arriveAt)} · noch ${fmtDur(r.arriveAt - now)}`) }}</span>
          <small v-if="r.members.length">{{ $t(`dabei: ${r.members.join(', ')}`) }}</small>
          <small v-else-if="r.owner !== myId">{{ r.system === 'vorrh' ? $t('Ziel in Vorrh-12 antippen → „anschließen“') : $t('Ziel auf der Karte antippen → „anschließen“') }}</small>
        </li>
      </ul>
      </details>

      <h4 data-sec="chat">{{ $t('Herdenchat') }}</h4>
      <HerdChat :herd-id="herd.id" :my-id="myId" :my-name="myName" :pins="herd.pins" :can-pin="canManage" @mentions="chatMentions = $event" />

      <details v-if="myRole === 'leader'" class="settings">
        <summary>{{ $t('Einstellungen') }}</summary>
        <label class="chk">
          <input type="checkbox" :checked="herd.open" @change="run(() => api.updateHerd({ open: ($event.target as HTMLInputElement).checked }))" />
          {{ $t('Offen für alle') }}
        </label>
        <textarea v-model="desc" maxlength="300" rows="2" :placeholder="$t('Beschreibung')" />
        <button @click="run(() => api.updateHerd({ description: desc }), 'Gespeichert.')">{{ $t('Beschreibung speichern') }}</button>
        <label class="chk">{{ $t('Sprache der Herde') }}
          <select :value="herd.lang ?? ''" :aria-label="$t('Sprache der Herde')" @change="setHerdLang(($event.target as HTMLSelectElement).value)">
            <option value="" disabled>{{ $t('Nicht angegeben') }}</option>
            <option v-for="(n, k) in LANG_NAME" :key="k" :value="k">{{ n }}</option>
          </select>
        </label>
      </details>

      <button class="leave" :disabled="busy" @click="run(() => api.leaveHerd())">{{ $t('Herde verlassen') }}</button>
    </template>
    <p v-if="info" class="ok">{{ $t(info) }}</p>
  </div>
</template>

<style scoped>
.herd { display: grid; gap: 6px; }
.sum { position: sticky; top: 0; z-index: 3; display: flex; gap: 5px; overflow-x: auto; padding: 5px 4px; margin: 0 -4px; border-radius: 12px; scrollbar-width: none;
  background: linear-gradient(160deg, rgba(14,18,44,0.94), rgba(8,11,28,0.94)); border-bottom: 1px solid var(--line, rgba(150,180,255,0.2)); }
.sum::-webkit-scrollbar { display: none; }
.sum button { flex: none; padding: 4px 10px; border-radius: 999px; font-size: 11.5px; white-space: nowrap; }
.sum button b { margin-left: 3px; color: var(--gold, #ffd76a); }
.sum button.alarm { border-color: rgba(255,107,107,0.6); color: #ff9a9a; }
.sum button.done { border-color: rgba(125,255,176,0.6); color: var(--mint, #7dffb0); }
.sec { border-radius: 12px; border: 1px solid var(--line, rgba(150,180,255,0.18)); background: rgba(20,26,60,0.3); padding: 0 8px 8px; font-size: 12.5px; }
.sec > summary { cursor: pointer; padding: 8px 2px; margin: 0 0 4px; color: #9fb4ff; font-weight: 700; font-size: 14px; }
.sec > summary small { color: var(--muted); font-weight: 500; margin-left: 4px; }
.sec[open] > summary { border-bottom: 1px solid rgba(150,180,255,0.12); }
.mmeta { display: flex; gap: 8px; font-size: 11px; color: var(--muted); white-space: nowrap; }
.mlist li { flex-wrap: wrap; }
[data-sec] { scroll-margin-top: 48px; }
h3 { margin: 0; color: #7dffb0; }
h3.p6h { display: flex; align-items: center; gap: 10px; }
.head strong { display: inline-flex; align-items: center; gap: 6px; }
h4 { margin: 8px 0 2px; color: #9fb4ff; }
h4.warn { color: #ffb36a; }
.intro, .d, .empty { font-size: 12px; opacity: 0.75; margin: 0; }
.hlist, .mlist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.hlist li { background: rgba(30,40,80,0.45); border-radius: 6px; padding: 8px; display: grid; gap: 4px; }
.head { display: flex; justify-content: space-between; }
.create { display: grid; gap: 5px; }
.cprob { margin: 0; font-size: 11.5px; color: #ffb36a; }
.hfind { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: center; font-size: 11.5px; color: var(--muted); }
.hfind input[type=search] { flex: 1 1 140px; min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 999px; padding: 4px 10px; font-size: 12px; }
.hfind select { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 3px 6px; font-size: 12px; }
.hfind label { display: inline-flex; gap: 4px; align-items: center; white-space: nowrap; }
.rolehint { margin: 0 0 4px; font-size: 11px; color: var(--muted); }
.create input, textarea { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 4px; padding: 5px; font: inherit; resize: vertical; }
.chk { font-size: 12px; display: flex; gap: 6px; align-items: center; }
.reso { background: rgba(125,255,176,0.06); border: 1px solid rgba(125,255,176,0.25); border-radius: 6px; padding: 6px 8px; display: grid; }
.reso.on { background: rgba(125,255,176,0.15); border-color: #7dffb0; box-shadow: 0 0 12px rgba(125,255,176,0.25); }
.reso span { font-size: 12px; opacity: 0.8; }
.mlist li { display: flex; align-items: center; gap: 6px; background: rgba(30,40,80,0.35); border-radius: 5px; padding: 4px 6px; }
.dot { width: 8px; height: 8px; border-radius: 50%; background: #3a4a8a; flex: 0 0 auto; }
.dot.near { background: #7dffb0; box-shadow: 0 0 6px #7dffb0; }
.mn { flex: 1; }
.role { font-size: 11px; opacity: 0.7; }
.acts { display: flex; gap: 2px; }
.acts button, .kick { padding: 1px 5px !important; font-size: 11px; }
.kick { color: #ff8a8a !important; }
.settings { font-size: 12px; display: grid; gap: 5px; }
.settings summary { cursor: pointer; color: #9fb4ff; }
.settings textarea { width: 100%; box-sizing: border-box; }
.leave { margin-top: 6px; color: #ff8a8a !important; }
.err { color: #ff8a8a; margin: 0; }
.hlist li { position: relative; }
.hlist li.rec { border: 1px solid rgba(255,215,106,0.6); box-shadow: 0 0 18px rgba(255,215,106,0.18); background: linear-gradient(135deg, rgba(80,60,10,0.35), rgba(30,40,80,0.45)); }
.recbadge { font-size: 10px; color: #ffd76a; letter-spacing: 0.5px; font-weight: 700; }
.metrics { display: flex; flex-wrap: wrap; gap: 8px; font-size: 11px; color: var(--muted); }
h4.inv { color: #9fe8ff; }
.invite { border: 1px solid rgba(127,227,255,0.5); }
.row2 { display: flex; gap: 6px; } .row2 button { flex: 1; } .row2 .ok { border-color: #7dffb0; color: #7dffb0; }
.invform { display: flex; gap: 5px; } .invform input { flex: 1; min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 5px; }
.ok { color: #7dffb0; margin: 0; }
.mother { display: grid; gap: 6px; padding: 8px; border-radius: 14px; border: 1px solid rgba(169,155,255,0.35); background: linear-gradient(160deg, rgba(60,40,140,0.35), rgba(10,14,34,0.55)); }
.mother button { border-radius: 10px; padding: 7px; font-weight: 700; }
.m2d { height: 90px; display: grid; place-items: center; font-size: 46px; border-radius: 12px; background: radial-gradient(circle, rgba(110,70,220,0.4), transparent 70%); animation: mfloat 3s ease-in-out infinite; }
@keyframes mfloat { 50% { transform: translateY(-6px); } }
.treasury { display: flex; flex-wrap: wrap; gap: 10px; font-size: 12px; background: rgba(255,215,106,0.07); border: 1px solid rgba(255,215,106,0.25); border-radius: 10px; padding: 6px 8px; }
.treasury b { color: var(--gold, #ffd76a); }
.donate { display: grid; grid-template-columns: repeat(3, 1fr) auto; gap: 5px; align-items: end; }
.donate label { display: grid; gap: 2px; font-size: 11px; color: var(--muted); }
.donate input, .settings select { min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 5px; font: inherit; }
.plist { list-style: none; padding: 0; margin: 0; display: grid; gap: 6px; }
.plist li { background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); border: 1px solid var(--line, rgba(255,255,255,0.08)); border-radius: 12px; padding: 8px; display: grid; gap: 4px; }
.plist li.done { border-color: rgba(125,255,176,0.5); }
.plv { font-size: 11px; color: var(--muted); }
.peff { font-size: 12px; color: #9fe8ff; }
.pcost { display: flex; flex-wrap: wrap; gap: 8px; font-size: 11px; opacity: 0.85; }
.pcost .miss { color: #ff8a8a; }
.hlog { list-style: none; padding: 0; margin: 0; display: grid; gap: 2px; font-size: 11.5px; opacity: 0.85; max-height: 160px; overflow-y: auto; }
.hlog .time { opacity: 0.55; margin-right: 4px; }
@media (max-width: 420px) { .donate { grid-template-columns: repeat(3, 1fr); } .donate button { grid-column: 1 / -1; } }
.goal { display: grid; gap: 4px; padding: 8px; border-radius: 12px; border: 1px solid rgba(255,215,106,0.3); background: rgba(255,215,106,0.06); }
.bar { height: 8px; border-radius: 6px; background: rgba(255,255,255,0.1); overflow: hidden; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, #7dffb0, #ffd76a); transition: width 400ms cubic-bezier(.2,.8,.3,1); }
.gl { display: flex; justify-content: space-between; font-size: 12px; } .gl span { color: var(--muted); }
.gtop { color: var(--muted); font-size: 11px; }
.wk { color: var(--cyan, #7fe3ff); opacity: 0.9; }
.nudge { margin: 0; font-size: 11.5px; color: var(--gold, #ffd76a); }
.gtopl { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; font-size: 11.5px; }
.gtopl li { display: grid; grid-template-columns: minmax(0, 9em) 1fr 2.2em; gap: 6px; align-items: center; }
.gtopl li.me .gn { color: var(--mint, #7dffb0); font-weight: 700; }
.gtopl .gn { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.gtopl .gv { text-align: right; font-variant-numeric: tabular-nums; color: var(--gold, #ffd76a); }
.mbar { display: inline-block; flex: none; width: 46px; height: 5px; border-radius: 4px; background: rgba(255,255,255,0.1); overflow: hidden; vertical-align: middle; }
.gtopl .mbar { width: auto; display: block; }
.mbar b { display: block; height: 100%; background: linear-gradient(90deg, #7dffb0, #ffd76a); }
.mbar.sz { width: 60px; } .mbar.sz b { background: linear-gradient(90deg, #7fe3ff, #a99bff); }
.act { font-size: 10.5px; padding: 0 6px; border-radius: 999px; border: 1px solid rgba(150,180,255,0.25); }
.act.none { color: var(--muted); } .act.some { color: var(--cyan, #7fe3ff); border-color: rgba(127,227,255,0.4); } .act.full { color: var(--mint, #7dffb0); border-color: rgba(125,255,176,0.45); }
.badges { display: flex; flex-wrap: wrap; gap: 4px 6px; align-items: center; }
.bdg { font-size: 10.5px; padding: 0 7px; border-radius: 999px; border: 1px solid rgba(150,180,255,0.28); color: var(--muted); }
.bdg.hi { color: var(--mint, #7dffb0); border-color: rgba(125,255,176,0.5); } .bdg.mid { color: var(--cyan, #7fe3ff); border-color: rgba(127,227,255,0.45); }
.cnt { font-size: 11px; color: var(--muted); font-variant-numeric: tabular-nums; }
.rremind { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; padding: 6px 10px; border-radius: 12px; font-size: 12px; border: 1px solid rgba(255,215,106,0.5); background: rgba(255,215,106,0.08); color: var(--gold, #ffd76a); }
.rremind.urgent { border-color: rgba(255,107,107,0.6); background: rgba(255,107,107,0.1); color: #ff9a9a; animation: rpulse 1.6s ease-in-out infinite; }
@keyframes rpulse { 50% { box-shadow: 0 0 14px rgba(255,107,107,0.35); } }
.rleft.soon { color: var(--gold, #ffd76a); } .rleft.urgent { color: #ff9a9a; }
.rprog { display: grid; gap: 3px; } .rprog small { color: var(--muted); font-size: 11px; }
.rl li.me b { color: var(--mint, #7dffb0); }
@media (prefers-reduced-motion: reduce) { .rremind.urgent { animation: none; } }
.rally, .rform { display: grid; gap: 6px; padding: 8px; border-radius: 12px; border: 1px solid rgba(255,138,106,0.4); background: linear-gradient(160deg, rgba(70,30,20,0.35), rgba(10,14,34,0.55)); }
.rl { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; font-size: 12px; }
.rships { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 5px; }
.rships label { display: grid; gap: 2px; font-size: 11px; color: var(--muted); }
.rships input, .rform select { min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 5px; font: inherit; }
.row2 .go { border-color: #ffb36a; color: #ffb36a; }
.raids { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 6px; }
.raids li { display: grid; gap: 2px; padding: 7px 9px; border-radius: 10px; font-size: 12px; border: 1px solid rgba(255,179,106,0.35); background: rgba(80,40,10,0.2); }
.raids li.mine { border-color: rgba(255,215,106,0.55); }
.raids span, .raids small { color: var(--muted); font-size: 11px; }
.alerts { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 6px; }
.alerts li { display: grid; gap: 4px; padding: 8px 10px; border-radius: 12px; font-size: 12px; border: 1px solid rgba(255,107,107,0.5); background: linear-gradient(160deg, rgba(90,20,30,0.35), rgba(10,14,34,0.55)); box-shadow: 0 0 14px rgba(255,107,107,0.12); }
.alerts span, .alerts small { color: var(--muted); font-size: 11px; }
.alerts .arow { display: grid; grid-template-columns: auto 1fr; gap: 8px; align-items: center; }
.alerts .arow button { min-width: 92px; border-color: rgba(125,255,176,0.55); color: var(--mint); }
.alerts .arow small.late { color: #ff8a8a; }
.welcome { display: grid; gap: 6px; padding: 9px 11px; border-radius: 12px; border: 1px solid rgba(125,255,176,0.4); background: rgba(125,255,176,0.07); font-size: 12.5px; }
.welcome b { color: var(--mint, #7dffb0); }
.welcome ol { margin: 0; padding-left: 18px; display: grid; gap: 4px; }
.welcome button:last-child { justify-self: end; padding: 4px 12px; }
.lnk { background: none !important; border: none !important; box-shadow: none !important; padding: 0 !important; color: var(--cyan, #7fe3ff); text-align: left; font: inherit; text-decoration: underline; cursor: pointer; }
.pinned { display: grid; gap: 3px; padding: 7px 10px; border-radius: 10px; border-left: 3px solid var(--gold, #ffd76a); background: rgba(255,215,106,0.07); }
.pinned.fresh { box-shadow: 0 0 14px rgba(255,215,106,0.28); }
.pinned .pin { font-size: 11px; color: var(--gold, #ffd76a); } .pinned .pin em { font-style: normal; color: var(--mint, #7dffb0); }
.pinned .d { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
.shareh { justify-self: start; padding: 4px 12px; font-size: 12px; }
.mlist li.me { box-shadow: inset 2px 0 0 var(--gold, #ffd76a); }
.mmeta .zero { opacity: 0.45; }
</style>
