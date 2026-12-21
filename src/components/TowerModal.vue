<script setup lang="ts">
import { computed, defineAsyncComponent, ref } from 'vue'
import { Castle, X, Swords, Coins, Crown, Play } from 'lucide-vue-next'
// 3D-Szene als eigener Teil des Pakets, damit der Turm-Dialog schnell aufgeht
const TowerScene = defineAsyncComponent(() => import('./TowerScene.vue'))
import { api, errMsg, failMsg } from '../firebase'
import { toast } from '../toast'
import { t as tl } from '../i18n'
import { fmt } from '../format'
import { winChance, type BattleResult } from '../shared/combat'
import { armyValue } from '../shared/boss'
import { UNITS, type UnitKey } from '../shared/units'
import type { PlayerState } from '../shared/economy'
import type { Fleet, Report } from '../shared/types'
import {
  allShips, towerFloor, towerArmy, towerMods, towerState, floorReward, towerSold, soldReady, TOWER_TRIES, type TowerState,
} from '../shared/tower'

const props = defineProps<{ live: PlayerState; tower?: TowerState | null; now: number; myName: string; fleets?: Fleet[]; myId?: string }>()
const emit = defineEmits<{ close: []; replay: [Report] }>()

const busy = ref(false)
const resultKey = ref(0)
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
const canSold = computed(() => soldOpen.value && soldReady({ ...props.tower, best: t.value.best } as TowerState, props.now))
// Leiter: die nächsten Etagen von oben nach unten
const ladder = computed(() => Array.from({ length: 6 }, (_, i) => towerFloor(t.value.best + 6 - i)))
const units = (a: Partial<Record<UnitKey, number>>) => (Object.entries(a) as [UnitKey, number][]).filter(([, n]) => n > 0)
const chanceText = computed(() => !Object.keys(army.value).length ? tl('keine Kampfschiffe') : chance.value >= 0.85 ? tl('sehr gut') : chance.value >= 0.55 ? tl('gut') : chance.value >= 0.25 ? tl('knapp') : chance.value > 0 ? tl('gering') : tl('aussichtslos'))

async function fight(count: number) {
  busy.value = true; error.value = ''
  try {
    const r = (await api.towerFight({ count })).data
    last.value = { floor: r.floor, won: r.won, cleared: r.cleared, battle: r.battle, reward: r.reward }
    localBest.value = r.best
    resultKey.value++
    if (!r.won) localLosses.value = t.value.losses + 1
    if (r.cleared.length) toast('🗼 Leerenturm', r.cleared.length > 1 ? `${r.cleared.length} Etagen bezwungen – jetzt auf Etage ${r.best}.` : `Etage ${r.best} bezwungen.`, 'success', 3500)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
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
    <div class="modal tower">
      <button class="close" :title="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2><Castle :size="19" /> {{ $t('Leerenturm') }}</h2>
      <p class="lead" v-html="$tr('Ein Turm aus geronnener Leere. Jede Etage spiegelt eine stärkere Echo-Flotte. Deine Schiffe kämpfen gegen Spiegelbilder und gehen dabei <b>nicht verloren</b>. Siege kosten nichts, jede Niederlage verbraucht einen Versuch.')" />

      <TowerScene :best="t.best" :busy="busy" :result-key="resultKey" :result="last ? { won: last.won, cleared: last.cleared, floor: last.floor } : null" />
      <div class="chips">
        <span class="chip gold"><Crown :size="14" /> {{ $t('Höchste Etage') }} <b>{{ t.best }}</b></span>
        <span :class="['chip', { low: tries <= 1 }]"><Swords :size="14" /> {{ $t('Versuche heute') }} <b>{{ tries }} / {{ TOWER_TRIES }}</b></span>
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
              <p v-else class="muted">{{ $t('Noch keine Kampfschiffe. Frachter und Späher kämpfen nicht mit.') }}</p>
              <small v-if="units(army).length">{{ awayCount ? $t(awayCount > 1 ? `Wert ≈ ${fmt(myValue / 1000)} Tsd. · inkl. ${awayCount} Flotten unterwegs` : `Wert ≈ ${fmt(myValue / 1000)} Tsd. · inkl. ${awayCount} Flotte unterwegs`) : $t(`Wert ≈ ${fmt(myValue / 1000)} Tsd.`) }}</small>
            </div>
          </div>
          <div class="odds">
            <span>{{ $t('Siegchance:') }} <b :class="chance >= 0.55 ? 'good' : chance >= 0.25 ? 'mid' : 'bad'">{{ chanceText }} ({{ Math.round(chance * 100) }} %)</b></span>
            <span>{{ $t(reward.chronit
              ? `Belohnung: ${fmt(reward.res.erz)} Erz · ${fmt(reward.res.kristall)} Kristall · ${fmt(reward.res.plasma)} Plasma · ${reward.chronit} Chronit`
              : `Belohnung: ${fmt(reward.res.erz)} Erz · ${fmt(reward.res.kristall)} Kristall · ${fmt(reward.res.plasma)} Plasma`) }}</span>
          </div>
          <div class="actions">
            <button class="primary" :disabled="busy || !tries || !units(army).length" @click="fight(1)"><Swords :size="15" /> {{ $t(`Etage ${next.floor} angreifen`) }}</button>
            <button :disabled="busy || !tries || !units(army).length" :title="$t('Kämpft Etage für Etage, bis zu 10, und stoppt bei der ersten Niederlage')" @click="fight(10)"><Play :size="15" /> {{ $t('Sturmlauf (bis 10)') }}</button>
          </div>
        </section>
      </div>

      <div v-if="last" :class="['result', last.won ? 'win' : 'loss']">
        <p v-if="last.cleared.length"><b>{{ $t(last.cleared.length > 1 ? `Etagen ${last.cleared[0]}–${last.cleared[last.cleared.length - 1]} bezwungen` : `Etage ${last.cleared[0]} bezwungen`) }}.</b>
          {{ $t(last.reward.chronit
            ? `+${fmt(last.reward.erz)} Erz · +${fmt(last.reward.kristall)} Kristall · +${fmt(last.reward.plasma)} Plasma · +${last.reward.chronit} Chronit`
            : `+${fmt(last.reward.erz)} Erz · +${fmt(last.reward.kristall)} Kristall · +${fmt(last.reward.plasma)} Plasma`) }}</p>
        <p v-if="!last.won">{{ $t(`Das Echo von Etage ${last.floor} war zu stark. Stärke deine Flotte oder versuche es noch einmal – jeder Kampf verläuft etwas anders.`) }}</p>
        <button @click="watchFight">{{ $t('Letzten Kampf ansehen') }}</button>
      </div>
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
.close { position: absolute; top: 10px; right: 10px; border: none !important; background: none !important; box-shadow: none !important; }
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
.gtag { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(255,90,190,0.18); color: var(--pink, #ff7ad0); border: 1px solid rgba(255,90,190,0.4); font-family: var(--font); }
.rule { margin: 0 0 8px; font-size: 12px; color: #d6ccff; }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.units { list-style: none; margin: 0 0 3px; padding: 0; font-size: 12px; display: grid; gap: 1px; }
small, .muted { color: var(--muted); font-size: 11px; margin: 0; }
.odds { display: grid; gap: 2px; margin: 8px 0; font-size: 12px; }
.good { color: var(--mint); } .mid { color: var(--gold); } .bad { color: #ff9a9a; }
.actions { display: flex; flex-wrap: wrap; gap: 6px; }
.actions button { display: inline-flex; align-items: center; gap: 6px; }
.result { margin-top: 10px; padding: 8px 12px; border-radius: 14px; font-size: 12.5px; display: grid; gap: 4px; justify-items: start; }
.result p { margin: 0; }
.result.win { border: 1px solid rgba(125,255,176,0.45); background: rgba(20,70,50,0.3); }
.result.loss { border: 1px solid rgba(255,120,120,0.4); background: rgba(80,20,30,0.3); }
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
  .lead { display: none; }
}
</style>
