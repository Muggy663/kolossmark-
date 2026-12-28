<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import { Castle, X, Swords, Coins, Crown, Play, ScrollText, Flag, Clock, TrendingUp } from 'lucide-vue-next'
import { useEscClose } from '../escClose'
import { guardianImage } from '../k6tower'
const hideImg = (e: Event) => { const el = e.target as HTMLElement | null; if (el) el.style.display = 'none' }
// 3D-Szene als eigener Teil des Pakets, damit der Turm-Dialog schnell aufgeht
const TowerScene = defineAsyncComponent(() => import('./TowerScene.vue'))
import { api, errMsg, failMsg } from '../firebase'
import { toast } from '../toast'
import { t as tl } from '../i18n'
import { fmt, fmtDur } from '../format'
import { lootSnap, announceLoot, gearOutLines, showGearLoot, type GearOutLike } from '../gearLoot'
import { winChance, type BattleResult } from '../shared/combat'
import { armyValue } from '../shared/boss'
import { UNITS, type UnitKey } from '../shared/units'
import type { PlayerState } from '../shared/economy'
import type { Fleet, Report } from '../shared/types'
import {
  allShips, towerFloor, towerArmy, towerMods, towerState, floorReward, towerSold, soldReady, TOWER_TRIES, FAME_FLOORS, isGuardian, type TowerState,
} from '../shared/tower'
import { towerChapter, towerFragment, towerFragments, CHAPTER_LEN } from '../shared/towerStory'

// Geschichte: Kapitel der Etage, auf der du stehst, und alle freigeschalteten Fragmente
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0')
const story = (parts: string[]) => parts.map((p) => tl(p)).join(' ')
const chapter = computed(() => towerChapter(Math.max(1, t.value.best + 1)))
const chapterStyle = computed(() => ({ '--ta': hex(chapter.value.theme.a), '--tc': hex(chapter.value.theme.accent) }))
const fragments = computed(() => towerFragments(t.value.best))
const SEEN_KEY = 'km-turm-gelesen'
const seen = ref(0)
try { seen.value = Number(localStorage.getItem(SEEN_KEY)) || 0 } catch { /* kein Speicher */ }
const fresh = computed(() => fragments.value.filter((f) => f.floor > seen.value).length)
// Neueste zuerst; was seit dem letzten Öffnen dazukam, bleibt beim Lesen hervorgehoben
const fragmentsNewest = computed(() => [...fragments.value].reverse())
const seenAtOpen = ref(0)
function markSeen(e: Event) {
  if (!(e.target as HTMLDetailsElement).open) return
  seenAtOpen.value = seen.value
  seen.value = t.value.best
  try { localStorage.setItem(SEEN_KEY, String(seen.value)) } catch { /* kein Speicher */ }
}
// Wegmarken im Kapitel: zehn Etagen, Wächter hervorgehoben
const pips = computed(() => Array.from({ length: CHAPTER_LEN }, (_, i) => {
  const floor = chapter.value.from + i
  return { floor, done: floor <= t.value.best, next: floor === t.value.best + 1, guard: isGuardian(floor) }
}))
const nextGuard = computed(() => { let f = next.value.floor; while (!isGuardian(f)) f++; return towerFloor(f) })
const nextFame = computed(() => FAME_FLOORS.find((f) => f > t.value.best) ?? 0)
const guardLine = computed(() => tl(`Nächster Wächter mit Fragment: Etage ${nextGuard.value.floor} · ${tl(nextGuard.value.rule.name)}`))
// Ergebnis: neue Fragmente und Kapitelwechsel der letzten Runde
const lastFrags = computed(() => (last.value?.cleared ?? []).map((f) => towerFragment(f)).filter((f): f is NonNullable<typeof f> => !!f))
const lastChapter = computed(() => {
  const c = last.value?.cleared ?? []
  const hit = c.find((f) => f === 1 || (f - 1) % CHAPTER_LEN === 0)
  return hit ? towerChapter(hit) : null
})

const props = defineProps<{ live: PlayerState; tower?: TowerState | null; now: number; myName: string; fleets?: Fleet[]; myId?: string }>()
const emit = defineEmits<{ close: []; replay: [Report] }>()
useEscClose(() => emit('close'))

const busy = ref(false)
const resultKey = ref(0)
const lootLine = ref('')
const confirmRush = ref(false)
const error = ref('')
const last = ref<{ floor: number; won: boolean; cleared: number[]; battle: BattleResult; reward: { erz: number; kristall: number; plasma: number; chronit: number } } | null>(null)
// Nach einem Kampf sofort weiterzeigen, auch bevor der Spielstand neu ankommt
const localBest = ref(0)
const localLosses = ref(-1)
const t = computed(() => {
  const s = towerState(props.tower, props.now)
  return { ...s, best: Math.max(s.best, localBest.value), losses: Math.max(s.losses, localLosses.value) }
})
const next = computed(() => towerFloor(t.value.best + 1))
const away = computed(() => (props.fleets ?? []).filter((f) => f.owner === props.myId && !f.sonar))
const army = computed(() => towerArmy(allShips(props.live.ships, away.value)))
const awayCount = computed(() => away.value.length)
const myValue = computed(() => armyValue(army.value))
const chance = computed(() => Object.keys(army.value).length ? winChance(army.value, next.value.army, towerMods(props.live, next.value), 8) : 0)
const reward = computed(() => floorReward(props.live, next.value.floor))
const tries = computed(() => Math.max(0, TOWER_TRIES - t.value.losses))
const sold = computed(() => towerSold(props.live, t.value.best))
const soldOpen = ref(true)
// Versuche erneuern sich mit dem Tageswechsel (UTC, wie am Server)
const untilReset = computed(() => { const d = new Date(props.now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) - props.now })
// Wie nah ist die Flotte am Wert der Echo-Flotte? (nur Orientierung, die Siegchance zählt)
const valuePct = computed(() => next.value.value > 0 ? Math.round((myValue.value / next.value.value) * 100) : 0)
const gapK = computed(() => Math.max(0, next.value.value - myValue.value) / 1000)
const toGuard = computed(() => nextGuard.value.floor - next.value.floor)
const canSold = computed(() => soldOpen.value && soldReady({ ...props.tower, best: t.value.best } as TowerState, props.now))
// Leiter: die nächsten Etagen von oben nach unten
const ladder = computed(() => Array.from({ length: 6 }, (_, i) => towerFloor(t.value.best + 6 - i)))
const units = (a: Partial<Record<UnitKey, number>>) => (Object.entries(a) as [UnitKey, number][]).filter(([, n]) => n > 0)
const chanceText = computed(() => !Object.keys(army.value).length ? tl('keine Kampfschiffe') : chance.value >= 0.85 ? tl('sehr gut') : chance.value >= 0.55 ? tl('gut') : chance.value >= 0.25 ? tl('knapp') : chance.value > 0 ? tl('gering') : tl('aussichtslos'))

async function fight(count: number) {
  busy.value = true; error.value = ''
  try {
    const snap = lootSnap()
    confirmRush.value = false; lootLine.value = ''
    const r = (await api.towerFight({ count })).data
    const gear = (r as { gear?: GearOutLike }).gear
    last.value = { floor: r.floor, won: r.won, cleared: r.cleared, battle: r.battle, reward: r.reward }
    localBest.value = r.best
    resultKey.value++
    if (gearOutLines(gear).length) { lootLine.value = gearOutLines(gear).join(', '); showGearLoot(gear, 'Leerenturm', () => {}) }
    else if (r.cleared.length) announceLoot(snap, 'Leerenturm', (l) => { lootLine.value = l.join(', ') })
    if (!r.won) localLosses.value = t.value.losses + 1
    if (r.cleared.length) toast('🗼 Leerenturm', r.cleared.length > 1 ? `${r.cleared.length} Etagen bezwungen – jetzt auf Etage ${r.best}.` : `Etage ${r.best} bezwungen.`, 'success', 3500)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
// Sturmlauf bei geringer Chance erst nach Bestätigung
function rush() {
  if (chance.value < 0.25 && !confirmRush.value) { confirmRush.value = true; return }
  void fight(10)
}
async function claimSold() {
  busy.value = true; error.value = ''
  try {
    const r = (await api.claimTowerSold()).data
    soldOpen.value = false
    toast('🗼 Turmsold', `+${fmt(r.erz)} Erz, +${fmt(r.kristall)} Kristall, +${fmt(r.plasma)} Plasma${r.chronit ? `, +${r.chronit} Chronit` : ''}`, 'success', 4000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
function watchFight() {
  const l = last.value
  if (!l) return
  emit('replay', {
    id: `turm-${l.floor}-${Date.now()}`, kind: 'battle', participants: [], createdAt: Date.now(),
    attackerName: props.myName, defenderName: tl(`Echo von Etage ${l.floor}`), targetKind: 'void',
    battle: l.battle, loot: { erz: 0, kristall: 0, plasma: 0 },
  } as Report)
}
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal tower" role="dialog" aria-modal="true" :aria-label="$t('Leerenturm')">
      <button class="close" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2><Castle :size="19" /> {{ $t('Leerenturm') }}</h2>
      <details class="lead" :open="t.best === 0">
        <summary>{{ $t('So funktioniert der Turm') }}</summary>
        <p v-html="$tr('Ein Turm aus geronnener Leere. Jede Etage spiegelt eine stärkere Echo-Flotte. Deine Schiffe kämpfen gegen Spiegelbilder und gehen dabei <b>nicht verloren</b>. Siege kosten nichts, jede Niederlage verbraucht einen Versuch.')" />
      </details>

      <TowerScene :best="t.best" :busy="busy" :result-key="resultKey" :result="last ? { won: last.won, cleared: last.cleared, floor: last.floor } : null" />
      <section class="chap" :style="chapterStyle">
        <h3><span class="cno">{{ $t(`Kapitel ${chapter.no}`) }}</span> {{ $t(chapter.title) }}</h3>
        <p class="story">{{ story(chapter.parts) }}</p>
        <ol class="track" :aria-label="$t('Fortschritt im Kapitel')">
          <li v-for="p in pips" :key="p.floor" :class="{ done: p.done, next: p.next, guard: p.guard }" :aria-current="p.next ? 'step' : undefined" :title="$t(`Etage ${p.floor}`)"><span>{{ p.floor }}</span></li>
        </ol>
        <p class="ahead">
          <span><Flag :size="12" /> {{ guardLine }}</span>
          <span v-if="nextFame"><Crown :size="12" /> {{ $t(`Ruhmeshalle: Etage ${nextFame}`) }}</span>
        </p>
      </section>
      <div class="chips">
        <span class="chip gold"><Crown :size="14" /> {{ $t('Höchste Etage') }} <b>{{ t.best }}</b></span>
        <span :class="['chip', { low: tries <= 1 }]"><Swords :size="14" /> {{ $t('Versuche heute') }} <b>{{ tries }} / {{ TOWER_TRIES }}</b></span>
        <span v-if="tries < TOWER_TRIES" class="chip" :title="$t('Die Versuche erneuern sich zum Tageswechsel (UTC).')"><Clock :size="14" /> {{ $t(`Neue Versuche in ${fmtDur(untilReset)}`) }}</span>
        <button v-if="canSold" class="chip sold" :disabled="busy" @click="claimSold"><Coins :size="14" /> {{ $t('Turmsold abholen') }}</button>
      </div>
      <p v-if="canSold" class="soldinfo">{{ sold.chronit
        ? $t(`Turmsold heute: ${fmt(sold.res.erz)} Erz · ${fmt(sold.res.kristall)} Kristall · ${fmt(sold.res.plasma)} Plasma · ${sold.chronit} Chronit. Je höher du stehst, desto mehr gibt es.`)
        : $t(`Turmsold heute: ${fmt(sold.res.erz)} Erz · ${fmt(sold.res.kristall)} Kristall · ${fmt(sold.res.plasma)} Plasma. Je höher du stehst, desto mehr gibt es.`) }}</p>

      <div class="grid">
        <ol class="ladder" :aria-label="$t('Die nächsten Etagen')">
          <li v-for="f in ladder" :key="f.floor" :class="{ next: f.floor === next.floor, guard: f.guardian }">
            <span class="no">{{ f.floor }}</span><span class="rn">{{ f.guardian ? $t('Wächter · ') : '' }}{{ $t(f.rule.name) }}</span>
          </li>
          <li class="done"><span class="no">{{ t.best || '–' }}</span><span class="rn">{{ $t('bezwungen') }}</span></li>
        </ol>

        <section class="floor">
          <h3>{{ $t(`Etage ${next.floor}`) }}<span v-if="next.guardian" class="gtag">{{ $t('Wächter') }}</span></h3>
          <img v-if="next.guardian" class="k6guard" :src="guardianImage(next.floor)" alt="" width="120" height="120" loading="lazy" decoding="async" @error="hideImg" />
          <p class="rule"><b>{{ $t(next.rule.name) }}:</b> {{ $t(next.rule.desc) }}<template v-if="next.guardian"> {{ $t('Der Wächter ist 30 % stärker und kämpft 10 % härter.') }}</template></p>
          <div class="cols">
            <div>
              <h4>{{ $t('Echo-Flotte') }}</h4>
              <ul class="units"><li v-for="[k, n] in units(next.army)" :key="k">{{ fmt(n) }}× {{ $t(UNITS[k].name) }}</li></ul>
              <small>{{ next.scale > 1 ? $t(`Wert ≈ ${fmt(next.value / 1000)} Tsd. · Echos ${next.scale.toFixed(1)}× zäher`) : $t(`Wert ≈ ${fmt(next.value / 1000)} Tsd.`) }}</small>
            </div>
            <div>
              <h4>{{ $t('Deine ganze Flotte') }}</h4>
              <ul v-if="units(army).length" class="units"><li v-for="[k, n] in units(army)" :key="k">{{ fmt(n) }}× {{ $t(UNITS[k].name) }}</li></ul>
              <template v-else><p class="muted">{{ $t('Noch keine Kampfschiffe. Frachter und Späher kämpfen nicht mit.') }}</p><p class="muted unlock">{{ $t('So schaltest du den Turm frei: Baue in der Werft Kampfschiffe, dann kannst du die erste Etage angreifen.') }}</p></template>
              <small v-if="units(army).length">{{ awayCount ? $t(awayCount > 1 ? `Wert ≈ ${fmt(myValue / 1000)} Tsd. · inkl. ${awayCount} Flotten unterwegs` : `Wert ≈ ${fmt(myValue / 1000)} Tsd. · inkl. ${awayCount} Flotte unterwegs`) : $t(`Wert ≈ ${fmt(myValue / 1000)} Tsd.`) }}</small>
            </div>
          </div>
          <p v-if="units(army).length" class="vgl"><TrendingUp :size="13" /> {{ gapK > 0 ? $t(`Deine Flotte erreicht ${valuePct} % vom Wert der Echo-Flotte. Es fehlen etwa ${fmt(gapK)} Tsd. Wert.`) : $t(`Deine Flotte liegt über dem Wert der Echo-Flotte (${valuePct} %).`) }}<template v-if="toGuard > 0"> {{ $t(toGuard === 1 ? 'Danach wartet ein Wächter.' : `Bis zum nächsten Wächter: ${toGuard} Etagen.`) }}</template></p>
          <div class="odds">
            <span>{{ $t('Siegchance:') }} <b :class="chance >= 0.55 ? 'good' : chance >= 0.25 ? 'mid' : 'bad'">{{ chanceText }} ({{ Math.round(chance * 100) }} %)</b></span>
            <span>{{ $t(reward.chronit
              ? `Belohnung: ${fmt(reward.res.erz)} Erz · ${fmt(reward.res.kristall)} Kristall · ${fmt(reward.res.plasma)} Plasma · ${reward.chronit} Chronit`
              : `Belohnung: ${fmt(reward.res.erz)} Erz · ${fmt(reward.res.kristall)} Kristall · ${fmt(reward.res.plasma)} Plasma`) }}</span>
          </div>
          <p v-if="units(army).length && chance < 0.25" class="warnline">{{ $t('Die Siegchance ist gering. Eine Niederlage kostet einen Versuch.') }}</p>
          <p v-if="!tries" class="warnline">{{ $t('Keine Versuche mehr heute. Morgen öffnet sich der Turm wieder.') }}</p>
          <div class="actions">
            <button class="primary" :disabled="busy || !tries || !units(army).length" @click="fight(1)"><Swords :size="15" /> {{ $t(`Etage ${next.floor} angreifen`) }}</button>
            <button :class="{ danger: confirmRush }" :disabled="busy || !tries || !units(army).length" :title="$t(`Kämpft Etage ${next.floor} bis ${next.floor + 9}, eine nach der anderen, und stoppt bei der ersten Niederlage`)" @click="rush"><Play :size="15" /> {{ confirmRush ? $t('Trotz geringer Chance starten?') : $t('Sturmlauf (bis 10)') }}</button>
          </div>
        </section>
      </div>

      <div v-if="last" :class="['result', last.won ? 'win' : 'loss']" role="status" aria-live="polite">
        <p v-if="last.cleared.length"><b>{{ $t(last.cleared.length > 1 ? `Etagen ${last.cleared[0]}–${last.cleared[last.cleared.length - 1]} bezwungen` : `Etage ${last.cleared[0]} bezwungen`) }}.</b>
          {{ $t(last.reward.chronit
            ? `+${fmt(last.reward.erz)} Erz · +${fmt(last.reward.kristall)} Kristall · +${fmt(last.reward.plasma)} Plasma · +${last.reward.chronit} Chronit`
            : `+${fmt(last.reward.erz)} Erz · +${fmt(last.reward.kristall)} Kristall · +${fmt(last.reward.plasma)} Plasma`) }}</p>
        <p v-if="lootLine" class="loot">🎁 {{ $t('Neue Beute im Lager') }}: {{ lootLine }}</p>
        <p v-if="!last.won">{{ $t(`Das Echo von Etage ${last.floor} war zu stark. Stärke deine Flotte oder versuche es noch einmal – jeder Kampf verläuft etwas anders.`) }}</p>
        <p v-if="lastChapter" class="newchap">{{ $t(`Neues Kapitel: ${lastChapter.title}`) }}</p>
        <p v-for="fr in lastFrags" :key="fr.floor" class="newfrag"><ScrollText :size="13" /> <span><b>{{ $t(`Fragment von Etage ${fr.floor}`) }}:</b> {{ story(fr.parts) }}</span></p>
        <p v-if="!last.won" class="muted">{{ tries ? $t(tries === 1 ? 'Noch 1 Versuch heute.' : `Noch ${tries} Versuche heute.`) : $t('Alle Versuche für heute sind verbraucht. Morgen öffnet sich der Turm wieder.') }}</p>
        <div class="rbtns">
          <button v-if="tries && units(army).length" class="primary" :disabled="busy" @click="fight(1)">{{ last.won ? $t(`Weiter zu Etage ${next.floor}`) : $t(`Etage ${next.floor} noch einmal versuchen`) }}</button>
          <button @click="watchFight">{{ $t('Letzten Kampf ansehen') }}</button>
        </div>
      </div>

      <details v-if="fragments.length" class="log" @toggle="markSeen">
        <summary><ScrollText :size="14" /> {{ $t('Fragmente aus dem Turm') }} <span class="cnt">{{ fragments.length }}</span><span v-if="fresh" class="new">{{ $t('neu') }}</span></summary>
        <ol>
          <li v-for="fr in fragmentsNewest" :key="fr.floor" :class="{ isnew: fr.floor > seenAtOpen && seenAtOpen < t.best }"><b :aria-label="$t(`Etage ${fr.floor}`)">{{ fr.floor }}</b><span>{{ story(fr.parts) }}</span></li>
        </ol>
      </details>
      <p v-if="error" class="err">{{ error }}</p>
      <p class="foot">{{ $t('Etagen 10, 25, 50, 75 und 100: Wer sie als Erste(r) erreicht, kommt in die Ruhmeshalle. Rangliste unter Ranglisten → Leerenturm.') }}</p>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; background: rgba(2,3,10,0.6); backdrop-filter: blur(4px); }
.modal { position: relative; width: min(720px, calc(100vw - 20px)); max-height: calc(100dvh - 30px); overflow-y: auto; padding: 16px 18px; border-radius: 20px;
  background: linear-gradient(160deg, rgba(26,22,66,0.88), rgba(8,11,28,0.94)); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
  border: 1px solid var(--line, rgba(150,180,255,0.25)); box-shadow: 0 18px 50px rgba(0,0,0,0.45), inset 0 1px 0 rgba(190,160,255,0.15); }
h2 { margin: 0 0 4px; display: flex; align-items: center; gap: 8px; font-family: var(--display); color: var(--violet, #b48cff); }
h3 { margin: 0 0 4px; font-family: var(--display); display: flex; align-items: center; gap: 8px; font-size: 17px; }
h4 { margin: 0 0 3px; font-size: 12px; color: var(--muted); font-weight: 600; }
.lead { margin: 0 0 10px; font-size: 12.5px; color: var(--muted); }
.lead summary { cursor: pointer; padding: 6px 0; min-height: 28px; color: var(--violet, #b48cff); font-weight: 600; }
.lead p { margin: 2px 0 0; }
.vgl { display: flex; align-items: flex-start; gap: 6px; margin: 0 0 4px; font-size: 11.5px; color: var(--muted); }
.vgl svg { flex: none; margin-top: 2px; color: var(--cyan); }
.unlock { color: var(--gold); margin-top: 3px; }
/* Schließen bleibt beim Scrollen sichtbar, Tippfläche 40 px */
.close { position: sticky; top: 0; float: right; z-index: 5; display: grid; place-items: center; width: 40px; height: 40px; min-width: 40px; margin: -6px -8px 0 6px; padding: 0 !important; border: none !important; background: none !important; box-shadow: none !important; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 6px; }
.chip { display: inline-flex; align-items: center; gap: 5px; padding: 5px 10px; border-radius: 999px; font-size: 12px; border: 1px solid rgba(150,180,255,0.25); background: rgba(20,26,60,0.55); }
.chip.gold { border-color: rgba(255,215,106,0.45); color: var(--gold); }
.chip.low { border-color: rgba(255,120,120,0.5); color: #ffb0b0; }
.chip.sold { cursor: pointer; border-color: rgba(125,255,176,0.6); color: var(--mint); box-shadow: 0 0 12px rgba(125,255,176,0.25); animation: pulse 2.4s cubic-bezier(.2,.8,.3,1) infinite; }
@keyframes pulse { 50% { box-shadow: 0 0 20px rgba(125,255,176,0.45); } }
.soldinfo { margin: 0 0 8px; font-size: 11.5px; color: var(--muted); }
.grid { display: grid; grid-template-columns: 130px 1fr; gap: 12px; align-items: start; }
.ladder { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.ladder li { display: flex; align-items: center; gap: 6px; padding: 5px 7px; border-radius: 10px; font-size: 11px; background: rgba(40,30,90,0.35); border: 1px solid rgba(180,140,255,0.16); color: var(--muted); }
.ladder li .no { font-family: var(--display); font-weight: 700; min-width: 24px; color: var(--text); }
.ladder li.guard { border-color: rgba(255,120,200,0.35); }
.ladder li.guard .no { color: var(--pink, #ff7ad0); }
.ladder li.next { border-color: rgba(180,140,255,0.75); color: var(--text); box-shadow: 0 0 14px rgba(180,140,255,0.35); background: rgba(80,50,160,0.45); }
.ladder li.done { border-style: dashed; border-color: rgba(255,215,106,0.35); }
.ladder li.done .no { color: var(--gold); }
.floor { padding: 10px 12px; border-radius: 16px; background: rgba(20,26,60,0.5); border: 1px solid rgba(150,180,255,0.18); }
.k6guard { float: right; width: 96px; height: 96px; margin: 0 0 6px 10px; border-radius: 14px; object-fit: cover; border: 1px solid rgba(255,90,190,0.4); box-shadow: 0 8px 24px rgba(0,0,0,.4); }
.gtag { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(255,90,190,0.18); color: var(--pink, #ff7ad0); border: 1px solid rgba(255,90,190,0.4); font-family: var(--font); }
.rule { margin: 0 0 8px; font-size: 12px; color: #d6ccff; }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.units { list-style: none; margin: 0 0 3px; padding: 0; font-size: 12px; display: grid; gap: 1px; }
small, .muted { color: var(--muted); font-size: 11px; margin: 0; }
.odds { display: grid; gap: 2px; margin: 8px 0; font-size: 12px; }
.good { color: var(--mint); } .mid { color: var(--gold); } .bad { color: #ff9a9a; }
.warnline { margin: 0 0 6px; font-size: 11.5px; color: #ffb36a; }
.rbtns { display: flex; flex-wrap: wrap; gap: 6px; }
.actions { display: flex; flex-wrap: wrap; gap: 6px; }
.actions button { display: inline-flex; align-items: center; gap: 6px; }
.result { margin-top: 10px; padding: 8px 12px; border-radius: 14px; font-size: 12.5px; display: grid; gap: 4px; justify-items: start; }
.result p { margin: 0; }
.result .loot { color: #ffe9a8; font-weight: 600; }
.actions button.danger { border-color: rgba(255,120,120,0.6); color: #ffd0d0; }
@media (prefers-reduced-motion: no-preference) { .result { animation: tw-pop .35s cubic-bezier(.2,.8,.3,1); } }
@keyframes tw-pop { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
.result.win { border: 1px solid rgba(125,255,176,0.45); background: rgba(20,70,50,0.3); }
.result.loss { border: 1px solid rgba(255,120,120,0.4); background: rgba(80,20,30,0.3); }
.chap { --ta: #6a58ff; --tc: #9fe8ff; margin: 0 0 8px; padding: 9px 12px; border-radius: 14px; background: linear-gradient(160deg, color-mix(in srgb, var(--ta) 22%, rgba(12,14,36,0.7)), rgba(8,11,28,0.6)); border: 1px solid color-mix(in srgb, var(--ta) 45%, transparent); }
.chap h3 { margin: 0 0 3px; font-size: 15px; }
.cno { font: 600 11px var(--font); letter-spacing: 0.06em; text-transform: uppercase; color: var(--tc); }
.story { margin: 0 0 8px; font-size: 12.5px; line-height: 1.5; color: #e4dcff; font-style: italic; }
.track { list-style: none; margin: 0 0 6px; padding: 0; display: grid; grid-template-columns: repeat(10, 1fr); gap: 3px; }
.track li { height: 20px; display: grid; place-items: center; border-radius: 6px; font-size: 10px; color: var(--muted); background: rgba(20,26,60,0.55); border: 1px solid rgba(150,180,255,0.14); }
.track li.done { background: color-mix(in srgb, var(--ta) 55%, rgba(20,26,60,0.6)); color: #fff; border-color: color-mix(in srgb, var(--tc) 50%, transparent); }
.track li.guard { border-color: rgba(255,120,200,0.55); }
.track li.guard.done { background: rgba(200,50,150,0.55); }
.track li.next { color: #fff; border-color: var(--tc); box-shadow: 0 0 10px color-mix(in srgb, var(--tc) 60%, transparent); }
.ahead { margin: 0; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 11px; color: var(--muted); }
.ahead span { display: inline-flex; align-items: center; gap: 4px; }
.newchap { color: var(--violet, #b48cff); font-weight: 600; }
.newfrag { display: flex; gap: 6px; align-items: flex-start; font-style: italic; color: #e4dcff; }
.newfrag svg { flex: none; margin-top: 2px; color: var(--violet, #b48cff); }
.log { margin-top: 10px; border-radius: 14px; background: rgba(20,26,60,0.45); border: 1px solid rgba(150,180,255,0.16); }
.log summary { cursor: pointer; padding: 8px 12px; font-size: 12.5px; display: flex; align-items: center; gap: 6px; list-style: none; }
.log summary::-webkit-details-marker { display: none; }
.cnt { color: var(--muted); font-size: 11px; }
.new { padding: 1px 7px; border-radius: 999px; font-size: 10px; background: rgba(125,255,176,0.16); color: var(--mint); border: 1px solid rgba(125,255,176,0.45); }
.log ol { list-style: none; margin: 0; padding: 0 12px 10px; display: grid; gap: 6px; max-height: 220px; overflow-y: auto; }
.log li { display: grid; grid-template-columns: 34px 1fr; gap: 8px; font-size: 12px; line-height: 1.45; color: #d6ccff; }
.log li b { font-family: var(--display); color: var(--pink, #ff7ad0); }
.log li.isnew { color: #fff; } .log li.isnew b { text-shadow: 0 0 8px rgba(255,122,208,0.7); }
.err { color: #ff8a8a; margin: 8px 0 0; font-size: 12px; }
.foot { margin: 10px 0 0; font-size: 11px; color: var(--muted); }
@media (max-width: 760px) {
  .modal { padding: 14px 12px; }
  .grid { grid-template-columns: 1fr; }
  .ladder { display: flex; flex-direction: row-reverse; }
  .ladder li { flex: 1; flex-direction: column; gap: 0; padding: 4px 2px; text-align: center; }
  .ladder li .rn { display: none; }
  .ladder li .no { min-width: 0; }
}
@media (max-width: 420px) { .cols { grid-template-columns: 1fr; } }
@media (max-height: 520px) and (orientation: landscape) {
  .modal { max-height: calc(100dvh - 12px); padding: 10px 14px; }
  .lead:not([open]) p { display: none; }
  .story { font-size: 11.5px; margin-bottom: 5px; }
}
</style>
