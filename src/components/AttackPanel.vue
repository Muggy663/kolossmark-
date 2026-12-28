<script setup lang="ts">
import { songSpeed, songActive } from '../shared/song'
import ShipPercent from './ShipPercent.vue'
import HeroPicker from './HeroPicker.vue'
import PortraitImg from './PortraitImg.vue'
import FleetStats from './FleetStats.vue'
import { statsOf } from '../fleetStats'
import { favTargets, toggleFav, pushRecent, lastFleetAt, saveLastFleetAt } from '../targetMemory'
import { computed, reactive, ref, watch } from 'vue'
import { emptyShips, SHIP_KEYS, UNITS, fleetCargo, fleetSpeed, type Ships, type ShipKey } from '../shared/units'
import { planFlight, planFirstRaid, isFastStartRaid, wildDefense } from '../shared/missions'
import { generateSystem, WORLD_SEED, type Colossus } from '../shared/world'
import { warpSpeed, type PlayerState } from '../shared/economy'
import { fleetSpeedMult } from '../shared/genome'
import { BOSSES, isBossId, bossHealth, bossReward, bossBonus, isBossAlive, type BossState, type BossId } from '../shared/boss'
import type { ScoutIntel } from '../shared/frontier'
import { chanceWords, lossWords, recommendFraction, scaleShips, cargoTopUp, tameMissing } from '../shared/r2fleet'
import { estimateOutlook8, lossRangeText, bossMods, rangeText, FORMATIONS, FORMATION_INFO, formationOf, FOCI, FOCUS_INFO, focusOf, type Formation, type Focus } from '../shared/p8battle'
import { t } from '../i18n'
import type { Army } from '../shared/combat'
import { api, errMsg, failMsg } from '../firebase'
import { cachedRankings } from '../rankCache'
import { isWeakTarget } from '../shared/protection'
import type { Rankings } from '../shared/ranking'
import { sfx } from '../sound'
import { toast } from '../toast'
import { fmt, fmtDur, fmtClock } from '../format'
import { totalHint, herdProjects, shareOfTotal } from '../away'
import { SWARM_ID, SWARM_MAX_WAVES, swarmArmy, swarmReward } from '../shared/swarm'
import { TAME_WINS, TAME_COST, colonySlots, nextColonySlotHerz, launchColonies, COLONY_LAUNCH_LEVEL, wildLevel } from '../shared/colonies'
import { eliteToday, type EliteRule } from '../shared/elite'
import { dayOf } from '../shared/daily'
import { WILD_IDS, wildUnlocked, wildBelow, wildRepeatCount, wildRepeatMult, WILD_TANK_H, firstClearReward, wildRingOf, wildEff, wildRingMult } from '../shared/wild'
import { herdSpeedMult } from '../shared/herds'
import { equipSpeed } from '../shared/equipment'
import { relicSpeed } from '../shared/relics'
import type { HerdRaid } from '../shared/raids'
import { VORRH_COLOSSI, GATE_WARPKERN, isVorrhId, planGateFlight } from '../shared/vorrh'
import { HEROES, HERO_KEYS, heroLevel, heroMult, heroEffect, type HeroKey } from '../shared/heroes'
import { myHeroes, busyHeroes } from '../heroStore'
import { AFTERBURNER_MULT, afterburnerCost } from '../shared/afterburner'
import { WEEKLY_ID, WEEKLY_MIN_HERZ, WEEKLY_TRIES, WEEKLY_SAVE, WEEKLY_PRIZES, WEEKLY_TAIL_PRIZE, WEEKLY_TAIL_MIN, weeklyArmy, weeklyDef, weeklyTop, weeklyTriesLeft, weeklyEndAt, weeklyWeek, type WeeklyDoc, type WeeklyMine } from '../shared/weekly'

const props = defineProps<{
  target: Colossus; home: Colossus; live: PlayerState; now: number
  boss?: BossState | null; myHerdId?: string | null; myId?: string
  intel?: { intel: ScoutIntel; at: number } | null
  swarmWins?: number
  wildWins?: number
  /** Höchste besiegte Wal-Stufe, letzter Angriff auf diesen Wal und wann er zuletzt überfallen wurde. */
  wildMax?: number
  wildHit?: { at: number; n: number } | null
  wildRaidAt?: number
  tamed?: { tamedBy: string; tamedName: string } | null
  raids?: HerdRaid[]
  /** Wochenwal: öffentliche Wertung und eigener Stand. */
  weekly?: WeeklyDoc | null
  weeklyMine?: WeeklyMine | null
  /** Einweisung abgeschlossen (sonst fliegen Raubzüge auf kleine Wale schnell). */
  tutDone?: boolean
}>()
const emit = defineEmits<{ launched: [] }>()

const mode = ref<'attack' | 'scout'>('attack')
const pick = reactive<Ships>(emptyShips())
const busy = ref(false)
const error = ref('')
const info = ref('')

const isBoss = computed(() => isBossId(props.target.id))
const bossId = computed<BossId>(() => isBossId(props.target.id) ? props.target.id : 'urkoloss')
const bossDef = computed(() => BOSSES[bossId.value])
const herzOk = computed(() => props.live.buildings.nervenzentrum >= bossDef.value.minHerz)
const herdOk = computed(() => !bossDef.value.herdOnly || !!props.myHerdId)
const isSwarm = computed(() => props.target.id === SWARM_ID)
const wave = computed(() => Math.min(SWARM_MAX_WAVES - 1, props.swarmWins ?? 0))
const reward = computed(() => swarmReward(wave.value))
const isWeekly = computed(() => props.target.id === WEEKLY_ID)
const isWild = computed(() => !props.target.owner && !isBoss.value && !isSwarm.value && !isWeekly.value)
const wkDef = computed(() => weeklyDef(props.now))
const wkArmy = computed(() => weeklyArmy(props.now, props.live.buildings.nervenzentrum))
const wkLeft = computed(() => weeklyTriesLeft(props.weeklyMine, weeklyWeek(props.now), dayOf(props.now)))
const wkTop = computed(() => weeklyTop(props.weekly, 5))
const wkMyPoints = computed(() => (props.myId ? props.weekly?.points?.[props.myId] ?? 0 : 0))
const wkMyPlace = computed(() => { if (!props.myId || !wkMyPoints.value) return 0; return weeklyTop(props.weekly, 1000).findIndex((x) => x.uid === props.myId) + 1 })
const wkHerzOk = computed(() => props.live.buildings.nervenzentrum >= WEEKLY_MIN_HERZ)
const isProtected = computed(() => (props.target.protectedUntil ?? 0) > props.now)
const rows = computed<ShipKey[]>(() => mode.value === 'scout' ? ['spaeher'] : SHIP_KEYS.filter((k) => k !== 'spaeher'))
const sel = computed<Ships>(() => {
  const s: Ships = emptyShips()
  for (const k of rows.value) s[k] = Math.max(0, Math.min(props.live.ships[k], Math.floor(pick[k] || 0)))
  return s
})
const total = computed(() => SHIP_KEYS.reduce((s, k) => s + sel.value[k], 0))
/** Begleitender Kommandant (nur verfügbare, also angeworben und nicht unterwegs). */
const hero = ref<HeroKey | ''>('')
const freeHeroes = computed(() => HERO_KEYS.filter((k) => myHeroes.value[k] && !busyHeroes.value.includes(k)))
watch(freeHeroes, (l) => { if (hero.value && !l.includes(hero.value)) hero.value = '' })
const heroXp = computed(() => hero.value ? myHeroes.value[hero.value]?.xp ?? 0 : 0)
/** Plasma-Nachbrenner: schneller hin und zurück, kostet Plasma nach Flottenwert. */
const boost = ref(false)
const boostCost = computed(() => afterburnerCost(sel.value))
const boostOk = computed(() => props.live.res.plasma >= boostCost.value)
watch(boostOk, (okNow) => { if (!okNow) boost.value = false })
const sMult = computed(() => fleetSpeedMult(props.live.genes, mode.value === 'scout') * herdSpeedMult(herdProjects.value) * relicSpeed(props.live.relics) * equipSpeed(props.live.equipment) * warpSpeed(props.live.buildings.warpkern) * heroMult(hero.value || null, hero.value ? myHeroes.value[hero.value] : undefined, 'speed') * (boost.value ? AFTERBURNER_MULT : 1) * songSpeed(props.home, null, false, props.now))
const speed = computed(() => Math.round(fleetSpeed(sel.value) * sMult.value))
// Startpunkt: eigener Koloss oder eine Kolonie ab COLONY_LAUNCH_LEVEL
const wildCols = new Map([...generateSystem(WORLD_SEED).colossi, ...VORRH_COLOSSI].map((c) => [c.id, c]))
const toVorrh = computed(() => isVorrhId(props.target.id))
// Kolonien in Vorrh-12 erreichen nur Ziele in Vorrh-12
const origins = computed(() => launchColonies(props.live.colonies).filter((c) => c.id !== props.target.id && wildCols.has(c.id) && (toVorrh.value || !isVorrhId(c.id))))
const gateLocked = computed(() => toVorrh.value && (props.live.buildings.warpkern ?? 0) < GATE_WARPKERN)
const fromId = ref('')
// Gewählte Kolonie fällt weg (z. B. neues Ziel ist genau diese Kolonie) → zurück zum eigenen Koloss
watch(origins, (o) => { if (fromId.value && !o.some((c) => c.id === fromId.value)) fromId.value = '' })
const origin = computed(() => (fromId.value && wildCols.get(fromId.value)) || props.home)
/** Flugplan: nach Vorrh-12 durchs Sprungtor, außer der Start liegt schon dort. */
// Erster Raubzug: wie auf dem Server höchstens FIRST_RAID_MAX_MS Flug (nur vom eigenen Koloss, nicht als Anschluss)
const firstRaid = computed(() => !toVorrh.value && !fromId.value && !joining.value && isFastStartRaid({ wildMax: props.wildMax ?? 0, targetIsWild: isWild.value, mission: mode.value, tutorialDone: props.tutDone ?? true, level: wLvl.value }))
const planFrom = (o: Colossus) => toVorrh.value && !isVorrhId(o.id) ? planGateFlight(o, props.target, sel.value, props.now, sMult.value) : firstRaid.value && o === props.home ? planFirstRaid(o, props.target, sel.value, props.now, sMult.value) : planFlight(o, props.target, sel.value, props.now, sMult.value)
const plan = computed(() => total.value ? planFrom(origin.value) : null)
// Herdenangriff: offener Angriff eines Verbündeten auf dasselbe Ziel
const openRaid = computed(() => mode.value === 'attack' ? props.raids?.find((r) => r.target === props.target.id && r.owner !== props.myId && r.arriveAt - props.now > 60_000) ?? null : null)
const joinRaid = ref(true)
const joining = computed(() => !!openRaid.value && joinRaid.value)
/** Minuten, die die eigene Flotte zu spät käme (≤ 0 = pünktlich). */
const lateMin = computed(() => joining.value && plan.value ? Math.ceil((plan.value.arriveAt - openRaid.value!.arriveAt) / 60_000) : 0)
/** Flugzeit vom eigenen Koloss zum Vergleich. */
const homePlan = computed(() => total.value && fromId.value ? planFrom(props.home) : null)

const wRing = computed(() => wildRingOf(props.wildMax ?? 0))
/** Elite-Wal des Tages (mehr Beute, aber zäher oder wütender). */
const elite = computed<EliteRule | null>(() => (isWild.value ? eliteToday(dayOf(props.now), WILD_IDS).get(props.target.id) ?? null : null))
/** Bekannte Abwehr: wild/Urkoloss offen, Spieler nur per Spionagebericht. */
const known = computed<{ army: Army; source: string; genes?: PlayerState['genes'] } | null>(() => {
  if (isSwarm.value) return { army: swarmArmy(wave.value), source: `Welle ${wave.value + 1}` }
  if (isWeekly.value) return { army: wkArmy.value, source: 'Abwehr für dein Kolossherz' }
  if (isWild.value) return { army: wildDefense(props.target, wRing.value), source: 'Späherbericht' }
  if (isBoss.value && props.boss) return { army: props.boss.defense, source: 'Beobachtung' }
  const i = props.intel
  if (i?.intel.army) return { army: i.intel.army, source: `Spionage von ${fmtClock(i.at)}`, genes: i.intel.genes as PlayerState['genes'] }
  return null
})
/** Zusatzwucht der Abwehr (Wal-Ringe, Elite, Wochenwal) für Siegchance und Verlust-Schätzung. */
const defMods = computed(() => isWild.value ? { hull: wildRingMult(wLvl.value) * (elite.value?.hull ?? 1), attack: wildRingMult(wLvl.value) * (elite.value?.attack ?? 1), shield: elite.value?.shield ?? 1 } : isWeekly.value ? { hull: (wkDef.value.mods.defenderHull ?? 1) * (wkDef.value.mods.defenderTowerHull ?? 1), attack: wkDef.value.mods.defenderAttack ?? 1, shield: wkDef.value.mods.defenderShield ?? 1 } : 1)
/** Formation (p8): wird je Gerät gemerkt, ohne Wahl gilt „ausgewogen“ wie bisher. */
const FORM_KEY = 'km-formation'
const formation = ref<Formation>((() => { try { return formationOf(localStorage.getItem(FORM_KEY)) } catch { return 'ausgewogen' } })())
function setFormation(f: Formation) { formation.value = f; try { localStorage.setItem(FORM_KEY, f) } catch { /* Speicher voll: egal */ } }
/** Zielwahl (k3): wird je Gerät gemerkt, ohne Wahl gilt „Front zuerst“ wie bisher. */
const FOCUS_KEY = 'km-focus'
const focus = ref<Focus>((() => { try { return focusOf(localStorage.getItem(FOCUS_KEY)) } catch { return 'front' } })())
function setFocus(f: Focus) { focus.value = f; try { localStorage.setItem(FOCUS_KEY, f) } catch { /* Speicher voll: egal */ } }
/** Phase und Wochen-Schwäche des Uralten (nur wenn er lebt). */
const bossFx = computed(() => isBoss.value && props.boss && bossAlive.value ? bossMods(bossId.value, hp.value, props.now) : null)
/** Zusatzfaktoren der Abwehr als Objekt (Phase des Uralten, Wal-Ringe, Elite, Wochenwal). */
const defFx = computed(() => {
  const d = defMods.value
  const base = typeof d === 'number' ? { hull: d, attack: d } : d
  return bossFx.value ? { hull: bossFx.value.defenderHull, attack: bossFx.value.defenderAttack } : base
})
const myKindAttack = computed(() => bossFx.value?.attackerKindAttack)
/** Siegchance, Verlustspanne und Beute-Erwartung aus Probekämpfen (fester Seed). */
const outlook = computed(() => {
  if (mode.value !== 'attack' || !total.value || !known.value) return null
  const l = props.intel?.intel.loot
  const res = l && !isWild.value && !isBoss.value ? { erz: l.erz * 2, kristall: l.kristall * 2, plasma: l.plasma * 2 } : undefined
  return estimateOutlook8(sel.value, props.live.genes, known.value.army, known.value.genes, { formation: formation.value, focus: focus.value, defMult: defFx.value, kindAttack: myKindAttack.value, res, runs: 12, noRebuild: isBoss.value })
})
/** Bekannte Abwehr als Text; bei ungenauem Spähbericht gerundete Spannen („ca. 120–160“). */
const knownLine = computed(() => {
  const k = known.value
  if (!k) return ''
  const rg = k.source.startsWith('Spionage') ? props.intel?.intel.armyRange : undefined
  const list = Object.entries(k.army).filter(([, n]) => n).map(([key, n]) => {
    const r = rg?.[key]
    return `${r ? rangeText(r) : fmt(n as number)}× ${t(UNITS[key as keyof typeof UNITS].name)}`
  })
  return list.join(', ') || t('keine Abwehr')
})
const chance = computed(() => outlook.value ? outlook.value.chance : null)
const words = computed(() => chance.value === null ? null : chanceWords(chance.value))
/** Fast alle Kampfschiffe verlassen den Koloss: daheim fehlt dann die Abwehr. */
const allGone = computed(() => {
  if (mode.value !== 'attack') return false
  const have = SHIP_KEYS.reduce((a, k) => a + (k === 'spaeher' ? 0 : props.live.ships[k]), 0)
  return have >= 10 && total.value >= have * 0.9
})
/** Spionagebericht älter als 3 Stunden (nur bei Spielern). */
const staleIntel = computed(() => !!props.intel && !isWild.value && !isBoss.value && !isSwarm.value && !isWeekly.value && props.now - props.intel.at > 3 * 3_600_000)
/** Plünderbare Beute laut Bericht übersteigt den Laderaum der gewählten Flotte. */
const lootShort = computed(() => {
  const l = props.intel?.intel.loot
  if (mode.value !== 'attack' || !l || !total.value || isWild.value) return null
  const loot = l.erz + l.kristall + l.plasma, cap = fleetCargo(sel.value)
  return loot > 0 && cap < loot * 0.9 ? { cap, loot } : null
})
const chanceColor = computed(() => chance.value === null ? '' : chance.value >= 0.75 ? '#7dffb0' : chance.value >= 0.4 ? '#ffd76a' : '#ff6a6a')

const bossAlive = computed(() => !!props.boss && isBossAlive(props.boss))
const hp = computed(() => props.boss ? bossHealth(props.boss) : 1)
const topDamage = computed(() => {
  const b = props.boss
  if (!b) return []
  const sum = Object.values(b.damage).reduce((a, c) => a + c, 0) || 1
  return Object.entries(b.damage).sort((a, c) => c[1] - a[1]).slice(0, 5)
    .map(([uid, d]) => ({ uid, name: b.names[uid] ?? '?', pct: (d / sum) * 100 }))
})
const wLvl = computed(() => isWild.value ? wildEff(wildLevel(props.target), wRing.value) : 0)
const wildLocked = computed(() => isWild.value && props.wildMax != null && !wildUnlocked(wLvl.value, props.wildMax))
const repeatN = computed(() => wildRepeatCount(props.wildHit, props.now))
const tankPct = computed(() => Math.round(Math.max(0, Math.min(1, (props.now - (props.wildRaidAt ?? 0)) / (WILD_TANK_H * 3_600_000))) * 100))
const firstClearNew = computed(() => isWild.value && props.wildMax != null && wLvl.value > props.wildMax && !wildLocked.value)
const wildBelowOf = wildBelow
const fcr = computed(() => firstClearReward(wLvl.value))
const canAttack = computed(() => (!isBoss.value || (herdOk.value && herzOk.value && bossAlive.value)) && (!isWeekly.value || (wkHerzOk.value && wkLeft.value > 0)) && !props.tamed && !wildLocked.value)
// Zähmen
const slots = computed(() => colonySlots(props.live.buildings.nervenzentrum))
const nextSlotHerz = computed(() => nextColonySlotHerz(props.live.buildings.nervenzentrum))
const coloniesUsed = computed(() => props.live.colonies?.length ?? 0)
const tameLeft = computed(() => Math.max(0, TAME_WINS - (props.wildWins ?? 0)))
const tameMiss = computed(() => tameMissing({ res: props.live.res, goods: props.live.goods }, TAME_COST))
const TAME_LABEL: Record<string, string> = { erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma', splitter: '✴ Splitter', perlen: '🔮 Perlen' }
const tameMissText = computed(() => tameMiss.value.map((m) => `${fmt(m.need)} ${t(TAME_LABEL[m.key])}`).join(' · '))
const canTame = computed(() => isWild.value && !props.tamed && tameLeft.value === 0 && coloniesUsed.value < slots.value)
const taming = ref(false)
const openColonyWin = () => window.dispatchEvent(new CustomEvent('km-colonies', { detail: props.target.id }))
async function tame() {
  taming.value = true; error.value = ''
  try {
    await api.tameColossus({ wildId: props.target.id })
    toast('🐋 Koloss gezähmt!', `${props.target.name} ist jetzt deine Kolonie und liefert Rohstoffe. Ausbauen und bebauen im Kolonie-Fenster.`, 'epic', 6000)
    sfx('reward')
  } catch (e) { error.value = failMsg(e) } finally { taming.value = false }
}

/** Voreinstellungen: nur Kampfschiffe (ohne Frachter/Tragwale), zuletzt gesendete Flotte, leeren. */
const LAST_KEY = 'km-last-fleet'
const isFighter = (k: ShipKey) => UNITS[k].attack >= 5
function pickFighters() { for (const k of rows.value) pick[k] = isFighter(k) ? props.live.ships[k] : 0 }
function readLast(): Partial<Record<ShipKey, number>> | null {
  try { const r = localStorage.getItem(LAST_KEY + '-' + mode.value); return r ? JSON.parse(r) : null } catch { return null }
}
const hasLast = () => { const l = readLast(); return !!l && rows.value.some((k) => (l[k] ?? 0) > 0) }
function pickLast() { const l = readLast(); if (!l) return; for (const k of rows.value) pick[k] = Math.min(props.live.ships[k], Math.max(0, Math.floor(l[k] ?? 0))) }
const isFavTarget = computed(() => favTargets.value.some((x) => x.id === props.target.id))
function toggleStar() { const on = toggleFav(props.target.id, props.target.name); toast(on ? '★ Ziel gemerkt' : 'Ziel nicht mehr gemerkt', props.target.name, 'info', 1800) }
/** Letzte Flotte, die gegen genau dieses Ziel flog. */
const lastAtTarget = computed(() => { const l = lastFleetAt(props.target.id + '|' + mode.value); return l && rows.value.some((k) => (l[k] ?? 0) > 0) ? l : null })
function pickLastAt() { const l = lastAtTarget.value; if (!l) return; for (const k of rows.value) pick[k] = Math.min(props.live.ships[k], Math.max(0, Math.floor(l[k] ?? 0))) }
/** Kräfte der gewählten Flotte gegen die bekannte Abwehr (nur Anzeige, die Siegchance rechnet genauer). */
const compare = computed(() => {
  if (mode.value !== 'attack' || !total.value || !known.value) return null
  const me = statsOf(sel.value), foe = statsOf(known.value.army as Partial<Record<string, number>>)
  return foe.count ? { me, foe } : null
})
function pickNone() { for (const k of rows.value) pick[k] = 0; recNote.value = '' }
/** Hinweis nach „Empfohlen“ bzw. „Laderaum ergänzen“. */
const recNote = ref('')
/** Kleinste Kampfflotte, die laut Probekämpfen mit mindestens 80 % gewinnt (ohne Frachter). */
function pickRecommended() {
  const k = known.value
  if (!k) return
  const fighters = rows.value.filter(isFighter)
  const rec = recommendFraction((f) => estimateOutlook8({ ...emptyShips(), ...scaleShips(props.live.ships, fighters, f) }, props.live.genes, k.army, k.genes, { formation: formation.value, focus: focus.value, defMult: defFx.value, kindAttack: myKindAttack.value, runs: 8, noRebuild: isBoss.value }).chance, 0.8)
  const sc = scaleShips(props.live.ships, fighters, rec.share)
  for (const key of rows.value) pick[key] = sc[key] ?? 0
  recNote.value = rec.reached ? t(`Empfohlen: ${Math.round(rec.share * 100)} % deiner Kampfschiffe (Siegchance etwa ${Math.round(rec.chance * 100)} %).`) : t(`Auch alle Kampfschiffe reichen nur für etwa ${Math.round(rec.chance * 100)} % Siegchance.`)
}
/** Gewählte Schiffe plus Frachter und Tragwale, bis der Laderaum die plünderbare Beute fasst. */
function pickWithCargo() {
  const l = lootShort.value
  if (!l) return
  const sc = cargoTopUp(props.live.ships, { ...sel.value }, l.loot)
  for (const key of rows.value) pick[key] = sc[key] ?? 0
  recNote.value = t('Frachter und Tragwale ergänzt. Sie machen die Flotte langsamer.')
}
/** Anteil der verfügbaren Schiffe übernehmen (0 … 1). */
function share(p: number) { for (const k of rows.value) pick[k] = shareOfTotal(props.live.ships[k], k, p) }
// Erster Raubzug: Wer noch keinen Wal besiegt hat, bekommt alle Schiffe vorgewählt (sonst steht alles auf 0 und der Startknopf ist gesperrt)
watch(() => props.target.id, () => { recNote.value = '' })
watch(() => props.target.id, () => {
  if (isWild.value && mode.value === 'attack' && !(props.wildMax ?? 0) && total.value === 0) share(1)
}, { immediate: true })

// Stärkeschutz: Hinweis aus der Rangliste (alle 15 min neu berechnet). Entscheiden tut der Server.
const isPlayerTarget = computed(() => !!props.target.owner && !isBoss.value && !isSwarm.value && !isWeekly.value)
const ranks = ref<Rankings | null>(null)
watch(() => props.target.id, async () => {
  if (!isPlayerTarget.value) return
  try { ranks.value = await cachedRankings() } catch { /* ohne Rangliste kein Hinweis */ }
}, { immediate: true })
const weakTarget = computed(() => {
  if (!isPlayerTarget.value || !ranks.value || !props.myId) return null
  const me = ranks.value.players.find((x) => x.uid === props.myId)
  const them = ranks.value.players.find((x) => x.uid === props.target.id)
  return me && them && isWeakTarget(me.score, them.score) ? { me: me.score, them: them.score } : null
})

// Eigener Neulingsschutz endet nur bei Angriffen auf echte Spieler
const myProtected = computed(() => (props.home.protectedUntil ?? 0) > props.now)
const losesProtection = computed(() => mode.value === 'attack' && !isWild.value && !isBoss.value && !isWeekly.value && !isSwarm.value && myProtected.value)
const confirmLoss = ref(false)

async function launch() {
  if (losesProtection.value && !confirmLoss.value) { confirmLoss.value = true; return }
  confirmLoss.value = false
  error.value = ''; info.value = ''; busy.value = true
  try {
    sfx('launch')
    await api.launchFleet({ target: props.target.id, ships: { ...sel.value }, mission: mode.value, ...(fromId.value && origin.value !== props.home ? { from: fromId.value } : {}), ...(joining.value ? { joinFleet: openRaid.value!.leaderId } : {}), ...(hero.value ? { hero: hero.value } : {}), ...(boost.value && !firstRaid.value ? { boost: true } : {}), ...(mode.value === 'attack' && formation.value !== 'ausgewogen' ? { formation: formation.value } : {}), ...(mode.value === 'attack' && focus.value !== 'front' ? { focus: focus.value } : {}) })
    try { localStorage.setItem(LAST_KEY + '-' + mode.value, JSON.stringify(sel.value)) } catch { /* Speicher voll: egal */ }
    saveLastFleetAt(props.target.id + '|' + mode.value, { ...sel.value })
    pushRecent(props.target.id, props.target.name)
    toast(mode.value === 'scout' ? '🛰 Drohnen unterwegs' : isBoss.value ? `🔥 Auf zu ${props.target.name}!` : '⚔ Flotte gestartet', `Ziel: ${props.target.name} · Ankunft ${plan.value ? fmtClock(plan.value.arriveAt) : ''}`, 'success', 3500)
    for (const k of SHIP_KEYS) pick[k] = 0
    if (hero.value) busyHeroes.value = [...busyHeroes.value, hero.value]
    hero.value = ''
    boost.value = false
    emit('launched')
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="attack">
    <div class="tgtbar">
      <button type="button" :class="['star', { on: isFavTarget }]" :aria-pressed="isFavTarget" :title="isFavTarget ? $t('Aus der Merkliste entfernen') : $t('Ziel merken (Merkliste auf der Karte unter Jagd)')" @click="toggleStar">{{ isFavTarget ? '★' : '☆' }} {{ isFavTarget ? $t('Gemerkt') : $t('Merken') }}</button>
    </div>
    <!-- Piratenschwarm -->
    <div v-if="isSwarm" class="swarm">
      <p class="lore">{{ $t(`☠ Das Mutterschiff der Leerenpiraten. Freiwilliger Kampf: Jeder Sieg bringt eine Belohnung, danach wartet eine stärkere Welle (bis ${SWARM_MAX_WAVES}). Verlierst du, sind die Schiffe weg – also gut abwägen.`) }}</p>
      <p class="gen">{{ $t(`Belohnung Welle ${wave + 1}: ${fmt(reward.res.erz)} Erz · ${fmt(reward.res.kristall)} Kristall · ${fmt(reward.res.plasma)} Plasma · 🔮 ${reward.perlen} · ⧗ ${reward.chronit}`) }}<template v-if="reward.urkern"> · {{ $t('🔥 Urkern') }}</template></p>
    </div>
    <!-- Urkoloss -->
    <div v-if="isBoss" class="boss">
<PortraitImg class="bimg" :src="`/img/boss/${bossId}.webp`" :name="target.name" :size="72" />
      <p class="lore">{{ $t(bossDef.lore) }} {{ $t('Die Panzer der Uralten wachsen nicht nach. Die Beute wird nach Schadensanteil geteilt. Wer mindestens 5 % beiträgt, erhält dazu Chronit und ab bestimmten Stufen 🔥 Urkerne.') }}</p>
      <template v-if="boss && bossAlive">
        <div class="hpbar"><div class="hp" :style="{ width: hp * 100 + '%' }" /><span>{{ (hp * 100).toFixed(1) }} %</span></div>
        <p v-if="bossFx" class="bphase" role="status">{{ $t(`Phase ${bossFx.phase.phase}: ${bossFx.phase.name}`) }}<template v-if="bossFx.phase.phase > 1"> {{ $t(`(Abwehr +${Math.round((bossFx.defenderAttack - 1) * 100)} % Schaden, +${Math.round((bossFx.defenderHull - 1) * 100)} % Hülle)`) }}</template> · <b>{{ $t(`Schwäche der Woche: ${UNITS[bossFx.weak].name} (+20 % Schaden)`) }}</b></p>
        <p v-if="bossDef.herdOnly" class="gen" v-html="$tr(`<b>Stufe ${boss.generation + 1}</b> eurer Herde. Nach jedem Fall kehrt der Uralte 45 % stärker zurück, ohne Obergrenze. Mehr Angreifer = mehr Beute (+10 % je Kommandant, bis +100 %). Grundbeute: ${fmt(bossReward(boss.generation, bossId).erz)} Erz, ${fmt(bossReward(boss.generation, bossId).kristall)} Kristall, ${fmt(bossReward(boss.generation, bossId).plasma)} Plasma`)" />
        <p v-else class="gen" v-html="$tr(`<b>Stufe ${boss.generation + 1}</b> deiner eigenen Brutmutter. Nach jedem Fall kehrt sie 45 % stärker zurück, ohne Obergrenze. Grundbeute: ${fmt(bossReward(boss.generation, bossId).erz)} Erz, ${fmt(bossReward(boss.generation, bossId).kristall)} Kristall, ${fmt(bossReward(boss.generation, bossId).plasma)} Plasma`)" />
        <p class="gen">{{ bossBonus(boss.generation, bossId).urkern ? $t(`Bonus ab 5 % Schaden: ${bossBonus(boss.generation, bossId).chronit} Chronit und ${bossBonus(boss.generation, bossId).urkern} 🔥 Urkern`) : $t(`Bonus ab 5 % Schaden: ${bossBonus(boss.generation, bossId).chronit} Chronit`) }}</p>
        <ol v-if="topDamage.length" class="top">
          <li v-for="t in topDamage" :key="t.uid" :class="{ me: t.uid === myId }">{{ t.name }} <span>{{ t.pct.toFixed(1) }} %</span></li>
        </ol>
      </template>
      <p v-else-if="boss" class="rest">{{ $t(`💤 ${target.name} ruht`) }}<template v-if="boss.respawnAt"> {{ $t(`bis ${fmtClock(boss.respawnAt)}`) }}</template>.
        <template v-if="boss.lastKiller"> {{ $t(`Zuletzt erlegt von ${boss.lastKiller}.`) }}</template></p>
      <p v-if="!herdOk" class="need">{{ $t(`🐋 Nur Mitglieder einer Herde können ${target.name} angreifen.`) }}</p>
      <p v-else-if="!bossDef.herdOnly" class="gen">{{ $t('⚔ Auch allein angreifbar.') }}</p>
      <p v-if="!herzOk" class="need">{{ $t(`🫀 Benötigt Kolossherz ${bossDef.minHerz} (du: ${live.buildings.nervenzentrum}).`) }}</p>
      <p class="gen">{{ $t(`Erwacht ${Math.round(bossDef.respawnMs / 3600000)} h nach dem Fall neu.`) }}</p>
    </div>

    <!-- Wochenwal -->
    <div v-if="isWeekly" class="weekly">
      <p class="wkrule">🐋 <b>{{ $t('Wal der Woche.') }}</b> {{ $t(wkDef.rule) }} {{ $t(wkDef.tip) }}</p>
      <p class="gen">{{ $t(`Jeder kämpft allein gegen eine Abwehr passend zu deinem Kolossherz. 1 % zerstörte Abwehr = 1 Punkt, wer sie ganz vernichtet, bekommt bis zu 50 Zusatzpunkte für wenig Verluste. ${Math.round(WEEKLY_SAVE * 100)} % deiner Verluste kommen heim, zerstörte Abwehr bringt Rohstoffe.`) }}</p>
      <p v-if="wkMyPlace" class="wkstat" v-html="$tr(`Heute noch <b>${wkLeft} von ${WEEKLY_TRIES}</b> Kämpfen · deine Wochenpunkte: <b>${wkMyPoints}</b> (Platz ${wkMyPlace})`)" />
      <p v-else class="wkstat" v-html="$tr(`Heute noch <b>${wkLeft} von ${WEEKLY_TRIES}</b> Kämpfen · deine Wochenpunkte: <b>${wkMyPoints}</b>`)" />
      <ol v-if="wkTop.length" class="top">
        <li v-for="t in wkTop" :key="t.uid" :class="{ me: t.uid === myId }">{{ t.name }} <span>{{ $t(`${t.points} Pkt.`) }}</span></li>
      </ol>
      <p class="gen">{{ $t(`Wertung endet ${fmtClock(weeklyEndAt(now))} (in ${fmtDur(weeklyEndAt(now) - now)}). Preise: ⧗ ${WEEKLY_PRIZES.join(' / ')} Chronit für Platz 1 bis 3, ⧗ ${WEEKLY_TAIL_PRIZE} für alle anderen ab ${WEEKLY_TAIL_MIN} Punkten.`) }}</p>
      <p v-if="!wkHerzOk" class="need">{{ $t(`🫀 Ab Kolossherz ${WEEKLY_MIN_HERZ} (du: ${live.buildings.nervenzentrum}).`) }}</p>
      <p v-else-if="wkLeft <= 0" class="need">{{ $t('Für heute sind deine Kämpfe aufgebraucht. Morgen geht es weiter.') }}</p>
    </div>

    <!-- Kolonie / Zähmung -->
    <div v-if="tamed" class="colony"><span v-html="$tr(`🐋 Gezähmt – Kolonie von <b>${tamed.tamedName}</b>. Kolonien kann man nicht überfallen.`)" />
      <button v-if="tamed.tamedBy === myId" type="button" class="sm" style="margin-left:6px" @click="openColonyWin">{{ $t('Kolonie öffnen') }}</button></div>
    <div v-else-if="isWild && (slots > 0 || coloniesUsed > 0)" class="tame">
      <div :class="['tbar', { ready: tameLeft === 0 }]" role="progressbar" aria-valuemin="0" :aria-valuemax="TAME_WINS" :aria-valuenow="Math.min(wildWins ?? 0, TAME_WINS)" :aria-label="$t('Zähmung')"><span>{{ $t(`Zähmung: ${Math.min(wildWins ?? 0, TAME_WINS)}/${TAME_WINS} Siege`) }}</span><i :style="{ width: Math.min(1, (wildWins ?? 0) / TAME_WINS) * 100 + '%' }" /></div>
      <p v-if="tameLeft > 0" class="thint next">{{ tameLeft === 1 ? $t('Noch 1 Sieg bis zur Zähmung.') : $t(`Noch ${tameLeft} Siege bis zur Zähmung.`) }}</p>
      <p v-else-if="coloniesUsed < slots && tameMiss.length" class="thint next miss">{{ $t(`Bereit zum Zähmen, es fehlen noch: ${tameMissText}`) }}</p>
      <p v-else-if="coloniesUsed < slots" class="thint next ok">{{ $t('✓ Alles bereit: Du kannst diesen Koloss zähmen.') }}</p>
      <p class="thint">{{ $t(`Nach ${TAME_WINS} Siegen lässt sich der Koloss zähmen (${fmt(TAME_COST.res.erz)} Erz · ${fmt(TAME_COST.res.kristall)} Kristall · ${fmt(TAME_COST.res.plasma)} Plasma · ✴ ${TAME_COST.splitter} · 🔮 ${TAME_COST.perlen}). Kolonien: ${coloniesUsed}/${slots} (mehr mit höherem Kolossherz).`) }}</p>
      <p v-if="coloniesUsed >= slots && nextSlotHerz" class="thint full">{{ $t(`Alle Kolonieplätze belegt. Der nächste Platz öffnet sich mit Kolossherz ${nextSlotHerz} (du hast ${live.buildings.nervenzentrum}). Alternativ löst du in der Basis unter „Kolonien“ eine Kolonie auf.`) }}</p>
      <button v-if="canTame" class="tamebtn" :disabled="taming || tameMiss.length > 0" @click="tame">{{ $t('🐋 Koloss zähmen') }}</button>
    </div>
    <div v-if="isWild && !tamed" class="wildinfo">
      <p class="wl">{{ $t(`🐋 Stufe ${wLvl} · Beute-Tank ${tankPct} %`) }}</p>
    <p v-if="elite" class="gen">{{ $t(`★ Elite-Wal heute: ${$t(elite.name)} (${$t(elite.desc)}). Beute ×${elite.loot} und 30 % Chance auf ein Relikt-Fragment.`) }}</p>
      <p v-if="wildLocked" class="gatelock">{{ $t(`🔒 Gesperrt: Besiege erst einen Wal der Stufe ${wildBelow(wLvl)}.`) }}</p>
      <p v-else-if="repeatN > 0" class="need">{{ $t(`⚠ Heute schon angegriffen: Der Wal ist ${Math.round((wildRepeatMult(repeatN) - 1) * 100)} % stärker.`) }}</p>
      <p v-else-if="tankPct < 40" class="need">{{ $t(`Der Tank ist erst zu ${tankPct} % gefüllt, die Beute fällt kleiner aus.`) }}</p>
      <p v-if="firstClearNew" class="gen">{{ $t(`🏆 Erster Sieg über Stufe ${wLvl}: einmalig ⧗ ${fcr.chronit} · ✴ ${fcr.splitter}`) }}<template v-if="fcr.perlen"> · ◉ {{ fcr.perlen }}</template></p>
    </div>
    <p v-if="known" class="intel">
      🔎 {{ $t(known.source) }}: {{ knownLine }}
    </p>
    <p v-if="known && intel?.intel.fuzz && known.source.startsWith('Spionage')" class="unknown">{{ $t('Ungefähre Zahlen: Mit mehr Späherdrohnen wird der Bericht genauer.') }}</p>
    <p v-else-if="!isBoss && !isWeekly" class="unknown">{{ $t('❔ Abwehr unbekannt – schicke Späherdrohnen.') }}</p>
    <p v-if="intel?.intel.res && !isWild" class="intel">{{ $t(`💰 Lager: ${fmt(intel.intel.res.erz)} Erz · ${fmt(intel.intel.res.kristall)} Kristall · ${fmt(intel.intel.res.plasma)} Plasma`) }}<span v-if="intel.intel.loot"> · {{ $t(`höchstens ${fmt(intel.intel.loot.erz + intel.intel.loot.kristall + intel.intel.loot.plasma)} plünderbar`) }}</span></p>

    <div v-if="!isBoss && !isWeekly" class="modes" role="group" :aria-label="$t('Auftrag')">
      <button :class="{ on: mode === 'attack' }" :aria-pressed="mode === 'attack'" @click="mode = 'attack'">{{ $t('⚔ Angriff') }}</button>
      <button :class="{ on: mode === 'scout' }" :aria-pressed="mode === 'scout'" @click="mode = 'scout'">{{ $t('🛰 Spionieren') }}</button>
    </div>

    <p v-if="toVorrh" :class="gateLocked ? 'gatelock' : 'gen'">{{ $t('🌀 Ziel in Vorrh-12: Der Flug führt durchs Sprungtor (15 min Sprung) – kein Rückruf möglich.') }}<template v-if="gateLocked"> {{ $t(`Dafür brauchst du einen Warpkern der Stufe ${GATE_WARPKERN} (du: ${live.buildings.warpkern ?? 0}).`) }}</template></p>
    <p v-if="mode === 'attack' && songActive(target, now, 'wirr')" class="songwarn">{{ $t(`🌀 ${target.name} singt das Lied der Verwirrung: Angreifer kämpfen bis ${fmtClock(target.song!.until)} mit 15 % weniger Angriffskraft.`) }}</p>
    <p v-if="isProtected && mode === 'attack'" class="prot">{{ $t(`🛡 Neulingsschutz bis ${fmtClock(target.protectedUntil!)} – Spionage ist erlaubt.`) }}</p>
    <template v-else-if="canAttack || mode === 'scout'">
      <div v-for="k in rows" :key="k" class="row">
        <label>{{ $t(UNITS[k].name) }} <small class="us">➤{{ UNITS[k].speed }}</small></label>
        <input v-model.number="pick[k]" type="number" min="0" :max="live.ships[k]" inputmode="numeric" :aria-label="$t(UNITS[k].name)" />
        <button type="button" class="avail maxb" :title="$t('Alle von dieser Sorte einsetzen')" :aria-label="$t(`Alle ${live.ships[k]} einsetzen: ${$t(UNITS[k].name)}`)" :disabled="!live.ships[k]" @click="pick[k] = live.ships[k]">/ {{ live.ships[k] }} <small>{{ totalHint(live.ships[k], k) }}</small></button>
      </div>
      <ShipPercent :all-label="mode === 'scout' ? $t('Alle Drohnen') : $t('Alle Schiffe')" @pick="share" />
      <div class="presets">
        <button v-if="mode === 'attack' && known" type="button" class="rec" :title="$t('Die kleinste Kampfflotte mit mindestens 80 % Siegchance')" @click="pickRecommended">{{ $t('Empfohlen') }}</button>
        <button v-if="mode === 'attack'" type="button" :title="$t('Alle Kampfschiffe, ohne Frachter und Tragwale')" @click="pickFighters">{{ $t('Nur Kampfschiffe') }}</button>
        <button v-if="hasLast()" type="button" :title="$t('Die Flotte, die du zuletzt losgeschickt hast')" @click="pickLast">{{ $t('Wie zuletzt') }}</button>
        <button v-if="lastAtTarget" type="button" :title="$t('Die Flotte, die zuletzt gegen dieses Ziel geflogen ist')" @click="pickLastAt">{{ $t('Wie gegen dieses Ziel') }}</button>
        <button v-if="total" type="button" @click="pickNone">{{ $t('Leeren') }}</button>
      </div>
      <p v-if="recNote" class="recnote" role="status">{{ recNote }}</p>
      <div v-if="mode === 'attack'" class="forms" role="group" :aria-label="$t('Formation')">
        <button v-for="f in FORMATIONS" :key="f" type="button" :class="{ on: formation === f }" :aria-pressed="formation === f" :title="$t(FORMATION_INFO[f].line)" @click="setFormation(f)">{{ $t(FORMATION_INFO[f].name) }} <small>{{ $t(FORMATION_INFO[f].short) }}</small></button>
        <p class="fline">{{ $t(FORMATION_INFO[formation].line) }}</p>
      </div>
      <div v-if="mode === 'attack'" class="forms k3focus" role="group" :aria-label="$t('Zielwahl')">
        <button v-for="f in FOCI" :key="f" type="button" :class="{ on: focus === f }" :aria-pressed="focus === f" :title="$t(FOCUS_INFO[f].line)" @click="setFocus(f)">{{ $t(FOCUS_INFO[f].name) }}</button>
        <p class="fline">{{ $t(FOCUS_INFO[focus].line) }}</p>
      </div>
      <FleetStats :ships="sel" :mult="sMult" />
      <p v-if="compare" class="cmp">{{ $t(`Du: Angriff ${fmt(compare.me.attack)} · Hülle ${fmt(compare.me.hull)} | Ziel: Angriff ${fmt(compare.foe.attack)} · Hülle ${fmt(compare.foe.hull)}`) }}</p>
      <label v-if="origins.length" class="origin">{{ $t('Start von') }}
        <select v-model="fromId">
          <option value="">{{ $t('Eigener Koloss') }}</option>
          <option v-for="c in origins" :key="c.id" :value="c.id">{{ $t(`🐋 Kolonie ${c.name}`) }}</option>
        </select>
      </label>
      <HeroPicker v-model="hero" />
      <p v-if="mode === 'scout'" class="hint">{{ $t('Mehr Drohnen als das Ziel besitzt = genauerer Bericht. Hat das Ziel doppelt so viele, werden deine abgefangen. Drohnen sind Einwegsonden und vergehen nach dem Bericht. Wild- und Urkolosse liefern immer einen vollständigen Bericht.') }}</p>
      <div v-if="chance !== null" class="chance" role="status" :style="{ borderColor: chanceColor, color: chanceColor }">
        <span v-html="$tr(`Siegchance ≈ <strong>${outlook ? outlook.percent : Math.round(chance * 100)} %</strong>`)" />
        <div class="cbar" role="meter" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="outlook ? outlook.percent : Math.round(chance * 100)" :aria-label="$t('Siegchance')"><div :style="{ width: chance * 100 + '%', background: chanceColor }" /></div>
        <p v-if="words && outlook" class="outl"><b>{{ $t(words.text) }}</b> · {{ $t('Erwartet:') }} {{ $t(lossWords(outlook.lossShare)) }}<template v-if="outlook.lostShips > 0"> ({{ $t(`etwa ${fmt(outlook.lostShips)} Schiffe`) }})</template></p>
        <p v-if="outlook && outlook.lossHigh >= 0.05" class="outl">{{ $t(`Verlustspanne: ${lossRangeText(outlook.lossLow, outlook.lossHigh)} deiner Flotte`) }}</p>
        <p v-if="outlook && outlook.loot > 0" class="outl">{{ $t(`Beute-Erwartung: etwa ${fmt(outlook.loot)} Rohstoffe`) }}</p>
      </div>
      <p v-if="chance !== null && chance < 0.4" class="lowchance">{{ chance < 0.15 ? $t('⚠ Aussichtslos: Du verlierst fast sicher einen Großteil deiner Schiffe. Spioniere weiter oder schicke mehr.') : $t('⚠ Riskant: Gut möglich, dass du Schiffe verlierst. Mehr Schiffe oder ein Kommandant erhöhen die Chance.') }}</p>
      <p v-if="staleIntel && mode === 'attack'" class="lowchance">{{ $t(`⏳ Der Spionagebericht ist ${fmtDur(now - (intel?.at ?? now))} alt. Die Abwehr kann sich seitdem geändert haben.`) }}
        <button v-if="live.ships.spaeher > 0" type="button" class="rescan" @click="mode = 'scout'">{{ $t('🛰 Neu ausspähen') }}</button></p>
      <p v-if="allGone" class="lowchance">{{ $t('⚠ Du schickst fast alle Schiffe weg. Daheim fehlen sie, falls Piraten oder Spieler angreifen.') }}</p>
      <p v-if="lootShort" class="hint">{{ $t(`📦 Laderaum reicht für ${fmt(lootShort.cap)} von bis zu ${fmt(lootShort.loot)} Beute. Mehr Frachter oder Tragwale mitschicken.`) }}
        <button type="button" class="rescan" @click="pickWithCargo">{{ $t('Laderaum ergänzen') }}</button></p>
      <div v-if="openRaid" :class="['raid', { on: joining, late: joining && lateMin > 0 }]">
        <label><input v-model="joinRaid" type="checkbox" /> <span v-html="$tr(`⚔ Dem Herdenangriff von <b>${openRaid.ownerName}</b> anschließen`)" /></label>
        <small>{{ $t(`Gemeinsamer Einschlag um ${fmtClock(openRaid.arriveAt)}`) }}<template v-if="openRaid.members.length"> · {{ $t(`schon dabei: ${openRaid.members.join(', ')}`) }}</template>. {{ $t('Alle Schiffe kämpfen zusammen, Beute nach Laderaum, Bossschaden nach Flottenwert.') }}</small>
        <small v-if="joining && plan && lateMin > 0" class="warn">{{ $t(`Zu langsam: deine Flotte käme ${lateMin} min zu spät. Schnellere Schiffe wählen.`) }}</small>
        <small v-else-if="joining && plan" class="okay">{{ $t('✓ Pünktlich – deine Flotte wartet am Ziel.') }}</small>
      </div>
      <p v-if="plan" class="eta">
        <span class="spd">{{ $t(`➤ ${speed} E/h`) }}<template v-if="sMult > 1.001"> ({{ $t(`+${Math.round((sMult - 1) * 100)} % Boni`) }})</template></span><br />
        {{ mode === 'attack' && !isWeekly && !isBoss ? $t(`Flugzeit ${fmtDur(plan.arriveAt - now)} · Einschlag ${fmtClock(plan.arriveAt)}`) : $t(`Flugzeit ${fmtDur(plan.arriveAt - now)} · Ankunft ${fmtClock(plan.arriveAt)}`) }}<br />
        <template v-if="mode === 'attack' && !boost">{{ $t(`Zurück daheim etwa ${fmtClock(plan.arriveAt + (plan.arriveAt - now))}`) }}<br /></template>
        <template v-if="homePlan">{{ $t(`vom eigenen Koloss: ${fmtDur(homePlan.arriveAt - now)} · Rückflug immer zum eigenen Koloss`) }}<br /></template>
        <template v-if="mode === 'attack'">{{ $t(`Laderaum ${fmt(fleetCargo(sel))}`) }}</template>
      </p>
      <p v-else-if="total" class="miss">{{ $t('Ziel ist mit diesem Tempo nicht innerhalb von 48 h erreichbar.') }}</p>
      <label v-if="total && !firstRaid" :class="['burn', { on: boost, off: !boostOk }]" :title="boostOk ? $t('Die Flotte verbrennt Plasma und fliegt hin und zurück schneller.') : $t('Dafür fehlt dir Plasma.')">
        <input v-model="boost" type="checkbox" :disabled="!boostOk || busy" />
        <span v-html="$tr(`<b>Plasma-Nachbrenner</b> +${Math.round((AFTERBURNER_MULT - 1) * 100)} % Tempo hin und zurück <small>${fmt(boostCost)} Plasma</small>`)" />
      </label>
      <p v-if="weakTarget && mode === 'attack'" class="weak">{{ $t(`⚖ Stärkeschutz: ${target.name} hat weniger als ein Fünftel deiner Punkte (${fmt(weakTarget.them)} gegen ${fmt(weakTarget.me)}). Ein Angriff geht nur, wenn er dich in den letzten 48 h angegriffen hat oder seit 7 Tagen nicht mehr da war.`) }}</p>
      <p v-if="losesProtection" :class="['warnprot', { loud: confirmLoss }]">
        {{ $t('🛡 Achtung: Mit einem Angriff auf einen Spieler endet dein Neulingsschutz sofort.') }}
        <template v-if="confirmLoss"> {{ $t('Klicke erneut, um trotzdem anzugreifen.') }}</template>
      </p>
      <button class="go" :disabled="busy || !plan || gateLocked || (joining && lateMin > 0)" @click="launch">
        {{ mode === 'scout' ? $t('🛰 Drohnen losschicken') : isBoss ? $t('🔥 Uralten angreifen') : isWeekly ? $t('🐋 Wochenwal angreifen') : $t('⚔ Angriff starten') }}
      </button>
    </template>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
    <p v-if="info" class="ok" role="status">{{ info }}</p>
  </div>
</template>

<style scoped>
.attack { margin-top: 8px; border-top: 1px solid rgba(120,160,255,0.2); padding-top: 8px; display: grid; gap: 5px; }
.intel { margin: 0; font-size: 12px; color: #ffb38a; }
.tgtbar { display: flex; justify-content: flex-end; }
.star { font-size: 11.5px; padding: 3px 10px !important; border-radius: 999px !important; min-height: 28px; }
.star.on { color: var(--gold) !important; border-color: rgba(255,215,106,0.6) !important; }
.cmp { margin: 0; font-size: 11.5px; color: var(--muted); }
.unknown { margin: 0; font-size: 12px; color: #9fb4ff; }
.prot { margin: 0; color: #7dffb0; font-size: 12px; }
.songwarn { margin: 0; font-size: 12px; color: #cfc2ff; padding: 6px 9px; border-radius: 10px; border: 1px solid rgba(169,155,255,0.4); background: rgba(60,40,120,0.25); }
.weak { margin: 0; font-size: 12px; color: #ffd76a; padding: 6px 9px; border-radius: 10px; border: 1px solid rgba(255,215,106,0.35); background: rgba(60,50,20,0.25); }
.raid { display: grid; gap: 3px; padding: 7px 9px; border-radius: 10px; border: 1px solid rgba(125,255,176,0.3); background: rgba(20,60,40,0.25); font-size: 12px; }
.raid label { display: flex; gap: 6px; align-items: center; }
.raid small { color: var(--muted); font-size: 11px; }
.raid.on { border-color: rgba(125,255,176,0.6); }
.raid.late { border-color: rgba(255,106,106,0.6); }
.raid .warn { color: #ffb0b0; } .raid .okay { color: var(--mint); }
.wildinfo { display: grid; gap: 4px; margin: 4px 0; }
.wildinfo .wl { margin: 0; font-size: 12px; color: #8dffc0; font-weight: 600; }
.gatelock { margin: 0; font-size: 12px; color: #ffb0b0; padding: 6px 8px; border-radius: 10px; border: 1px solid rgba(255,106,106,0.4); background: rgba(80,10,20,0.3); }
.origin { display: flex; align-items: center; gap: 6px; font-size: 12px; color: var(--muted); }
.origin select { flex: 1; min-width: 0; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 4px; font-size: 12px; }
.warnprot { margin: 0; font-size: 12px; color: #ffd76a; }
.warnprot.loud { color: #ff8a8a; font-weight: 700; }
.modes { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; }
.modes button.on { border-color: #ffd76a !important; color: #ffd76a !important; }
.row { display: grid; grid-template-columns: 1fr 72px 64px; gap: 8px; align-items: center; font-size: 12px; }
.row > :last-child { text-align: right; color: var(--muted); font-variant-numeric: tabular-nums; }
.row input { background: rgba(8,12,32,0.7); color: #fff; border: 1px solid var(--line-strong); border-radius: 9px; padding: 5px 8px; width: 100%; box-sizing: border-box; font-variant-numeric: tabular-nums; transition: border-color .2s, box-shadow .2s; }
.row input:focus { outline: none; border-color: var(--cyan); box-shadow: 0 0 0 3px rgba(127,227,255,0.18); }
.avail { opacity: 0.6; }
.mini { font-size: 11px; justify-self: start; }
.presets { display: flex; flex-wrap: wrap; gap: 4px; }
.presets button { font-size: 11px; padding: 4px 9px !important; border-radius: 999px !important; min-height: 30px; }
.lowchance { margin: 0; font-size: 12px; color: #ffb0a0; padding: 6px 9px; border-radius: 10px; border: 1px solid rgba(255,106,106,0.4); background: rgba(80,10,20,0.25); }
.hint { margin: 0; font-size: 11px; opacity: 0.7; }
.chance { border: 1px solid; border-radius: 6px; padding: 5px 8px; font-size: 12px; }
.cbar { height: 5px; background: rgba(0,0,0,0.4); border-radius: 3px; overflow: hidden; margin-top: 4px; }
.cbar div { height: 100%; transition: width .3s; }
.eta { margin: 0; font-size: 12px; color: #ffd76a; }
.burn { display: flex; align-items: center; gap: 8px; padding: 6px 9px; border-radius: 10px; border: 1px solid rgba(255,138,224,0.3); background: rgba(80,20,70,0.22); font-size: 12px; cursor: pointer; transition: border-color .25s, box-shadow .25s; }
.burn small { color: #ffb8f0; margin-left: 4px; }
.burn.on { border-color: rgba(255,138,224,0.75); box-shadow: 0 0 14px rgba(255,138,224,0.25); }
.burn.off { opacity: 0.55; cursor: default; }
.spd { color: #9fe8ff; font-weight: 600; }
.us { opacity: 0.5; font-size: 10px; }
.miss { margin: 0; font-size: 12px; color: #999; }
.go { padding: 6px !important; border-color: #ff5a5a !important; color: #ffb0b0 !important; background: #3a1018 !important; }
.go:disabled { opacity: 0.4; }
.err { margin: 0; color: #ff8a8a; }
.ok { margin: 0; color: #7dffb0; }
.colony { background: rgba(201,182,255,0.12); border: 1px solid rgba(201,182,255,0.45); border-radius: 12px; padding: 8px; margin-bottom: 6px; font-size: 12px; }
.tame { border: 1px dashed rgba(125,255,176,0.4); border-radius: 12px; padding: 7px 8px; margin-bottom: 6px; display: grid; gap: 4px; }
.tbar { position: relative; height: 18px; border-radius: 9px; background: rgba(255,255,255,0.06); overflow: hidden; font-size: 11px; display: flex; align-items: center; padding: 0 8px; }
.tbar span { position: relative; z-index: 1; }
.tbar.ready { border: 1px solid rgba(125,255,176,0.55); box-shadow: 0 0 12px rgba(125,255,176,0.2); }
.thint.next { color: var(--text); font-size: 11.5px; } .thint.next.miss { color: #ffd76a; } .thint.next.ok { color: var(--mint); }
.tamebtn:disabled { opacity: 0.45; }
.forms { display: flex; flex-wrap: wrap; gap: 4px; }
.forms button { font-size: 11.5px; padding: 4px 9px !important; border-radius: 999px !important; min-height: 30px; }
.forms button small { opacity: 0.7; margin-left: 2px; }
.forms button.on { border-color: var(--cyan) !important; color: var(--cyan) !important; box-shadow: 0 0 10px rgba(127,227,255,0.25); }
.forms .fline { flex-basis: 100%; margin: 0; font-size: 11px; color: var(--muted); }
.bphase { margin: 0; font-size: 12px; color: #ffb38a; } .bphase b { color: var(--gold); }
@media (max-width: 760px), (max-height: 520px) { .forms button { min-height: 40px; } }
.outl { margin: 4px 0 0; font-size: 11.5px; color: var(--text); } .outl b { color: inherit; }
.recnote { margin: 0; font-size: 11.5px; color: var(--mint); }
.presets .rec { border-color: rgba(125,255,176,0.55) !important; color: var(--mint) !important; }
.rescan { margin-left: 6px; font-size: 11px; padding: 3px 9px !important; border-radius: 999px !important; min-height: 30px; }
.maxb { background: transparent !important; border: 1px dashed rgba(160,190,255,0.25) !important; border-radius: 9px !important; color: var(--muted) !important; text-align: right; padding: 4px 6px !important; cursor: pointer; font-variant-numeric: tabular-nums; }
.maxb:hover:not(:disabled) { border-color: var(--cyan) !important; color: var(--text) !important; }
.maxb:disabled { opacity: 0.4; cursor: default; }
.eta { padding: 7px 10px; border-radius: 10px; background: rgba(255,215,106,0.07); border: 1px solid rgba(255,215,106,0.22); line-height: 1.5; }
.go { min-height: 44px; font-weight: 700; }
@media (max-width: 760px), (max-height: 520px) {
  .row { grid-template-columns: 1fr 76px minmax(72px, auto); }
  .row input, .maxb, .presets button, .modes button, .star, .rescan { min-height: 40px; }
  .go { position: sticky; bottom: 0; z-index: 2; box-shadow: 0 -10px 14px rgba(8,11,28,0.85); }
}
.tbar i { position: absolute; left: 0; top: 0; bottom: 0; background: linear-gradient(90deg, rgba(125,255,176,0.45), rgba(127,227,255,0.45)); }
.thint { margin: 0; font-size: 11px; color: var(--muted); }
.tamebtn { padding: 7px !important; font-weight: 700; color: #04140b !important; border: none !important; background: linear-gradient(100deg, #7dffb0, #7fe3ff) !important; border-radius: 10px; }
.swarm { background: linear-gradient(135deg, rgba(120,20,90,0.35), rgba(30,10,40,0.4)); border: 1px solid rgba(255,58,208,0.4); border-radius: 12px; padding: 8px; margin-bottom: 6px; }
.swarm .lore { margin: 0 0 4px; font-size: 11.5px; color: #ffc4f0; }
.boss { display: grid; gap: 5px; }
.boss .bimg { justify-self: start; border-color: rgba(255, 160, 120, 0.4); }
.lore { margin: 0; font-size: 12px; opacity: 0.8; font-style: italic; }
.hpbar { position: relative; height: 14px; border-radius: 7px; background: #2a0a0a; border: 1px solid #ff6a3a; overflow: hidden; }
.hp { height: 100%; background: linear-gradient(90deg, #ff3a1a, #ffb36a); box-shadow: 0 0 12px #ff6a3a; transition: width .6s; }
.hpbar span { position: absolute; inset: 0; text-align: center; font-size: 10px; line-height: 14px; font-weight: 700; text-shadow: 0 0 3px #000; }
.gen { margin: 0; font-size: 11px; color: #ffd76a; }
.top { margin: 0; padding-left: 18px; font-size: 12px; }
.top li span { float: right; opacity: 0.7; }
.top li.me { color: #ffd76a; }
.weekly { display: grid; gap: 5px; padding: 8px 10px; border-radius: 12px; border: 1px solid rgba(127,227,255,0.35); background: linear-gradient(160deg, rgba(20,50,80,0.45), rgba(8,14,36,0.5)); }
.wkrule { margin: 0; font-size: 12px; color: #bfefff; }
.wkstat { margin: 0; font-size: 12px; color: var(--text); }
.rest { margin: 0; color: #9fb4ff; }
.need { margin: 0; color: #7dffb0; font-size: 12px; }
.heropick { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin: 6px 0; }
.heropick .hl { font-size: 11px; color: var(--muted); margin-right: 2px; }
.heropick button { --hc: #9fb4ff; padding: 4px 9px !important; border-radius: 999px !important; font-size: 12px; }
.heropick button small { opacity: 0.7; margin-left: 2px; }
.heropick button.on { color: #0a0a18 !important; background: var(--hc) !important; border-color: transparent !important; box-shadow: 0 0 12px color-mix(in srgb, var(--hc) 50%, transparent); }
.heropick .heff { flex-basis: 100%; font-size: 11.5px; color: var(--mint); }
</style>
