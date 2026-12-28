<script setup lang="ts">
// Saison: das Endspiel ab Kolossherz 8. Fünf Monatsziele in drei Stufen und eine Monatswertung.
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore'
import { Trophy } from 'lucide-vue-next'
import { db, api, failMsg } from '../firebase'
import { fmt, fmtDur, fmtClock } from '../format'
import { toast } from '../toast'
import { celebrate } from '../celebrate'
import { t } from '../i18n'
import type { QuestContext } from '../shared/quests'
import {
  seasonId, seasonDef, seasonEndAt, seasonProgress, seasonTarget, seasonTier, seasonReward, seasonTop,
  SEASON_TIER_NAMES, SEASON_PRIZES, type SeasonSnap, type SeasonGot, type SeasonDoc,
} from '../shared/season'

const props = defineProps<{ uid: string; now: number; ctx: QuestContext; snap?: SeasonSnap | null; got?: SeasonGot | null }>()
const emit = defineEmits<{ claimed: [goal: string, tier: number] }>()
const id = computed(() => seasonId(props.now))
const def = computed(() => seasonDef(id.value))
const board = ref<SeasonDoc | null>(null)
let unsub: Unsubscribe | null = null
watch(id, (m) => {
  unsub?.()
  unsub = onSnapshot(doc(db, 'world', 'seraph7', 'season', m), (s) => { board.value = s.exists() ? s.data() as SeasonDoc : null }, () => { board.value = null })
}, { immediate: true })
onBeforeUnmount(() => unsub?.())

const started = computed(() => props.snap?.id === id.value)
const goals = computed(() => def.value.goals.map((g) => {
  const tier = seasonTier(props.got, id.value, g.id)
  const target = tier < 3 ? seasonTarget(id.value, g, tier) : seasonTarget(id.value, g, 2)
  const cur = seasonProgress(g, props.ctx.stats, props.snap, id.value)
  const r = tier < 3 ? seasonReward(props.ctx.s, tier) : null
  return { g, tier, target, cur, ready: started.value && tier < 3 && cur >= target, reward: r ? t(`⧗ ${r.chronit} · ${r.marken} Tiefenmarken · ${fmt(r.res.erz)} Erz`) : '', pct: target ? Math.min(100, Math.round((cur / target) * 100)) : 0 }
}))
const myPoints = computed(() => board.value?.points?.[props.uid] ?? 0)
const top = computed(() => seasonTop(board.value, 5))
const myRank = computed(() => { const i = seasonTop(board.value, 500).findIndex((e) => e.uid === props.uid); return i < 0 ? 0 : i + 1 })
const prize = computed(() => myRank.value >= 1 && myRank.value <= SEASON_PRIZES.length ? SEASON_PRIZES[myRank.value - 1] : 0)
const busy = ref('')
const error = ref('')
async function claim(goal: string, name: string) {
  busy.value = goal; error.value = ''
  try {
    const r = (await api.claimSeason({ goal })).data
    emit('claimed', goal, r.tier)
    toast(`🏆 Saison: ${name} ${r.tierName}`, r.gold ? 'Alle Ziele auf Gold! Der Titel „Held der Saison“ ist freigeschaltet.' : 'Belohnung eingesammelt.', 'epic', 5500)
    celebrate('mission')
  } catch (e) { error.value = failMsg(e) } finally { busy.value = '' }
}
</script>

<template>
  <div class="season">
    <div class="dh"><span><Trophy :size="14" /> {{ $t(`Saison · ${def.name}`) }}</span><span :title="fmtClock(seasonEndAt(now))">{{ $t(`noch ${fmtDur(seasonEndAt(now) - now)} (bis ${fmtClock(seasonEndAt(now))})`) }}</span></div>
    <p class="desc">{{ $t(def.lore) }} {{ $t('Es zählt, was du in diesem Monat schaffst.') }}</p>
    <p v-if="!started" class="hint">{{ $t('Deine Saison beginnt mit dem nächsten Laden des Spiels.') }}</p>
    <ul class="goals">
      <li v-for="x in goals" :key="x.g.id" :class="{ ready: x.ready, gold: x.tier >= 3 }">
        <div class="gt"><b>{{ $t(x.g.name) }}</b><span class="pips"><i v-for="(n, i) in SEASON_TIER_NAMES" :key="n" :class="['t' + i, { on: x.tier > i }]" :title="$t(n)" /></span></div>
        <small>{{ $t(x.g.desc) }}</small>
        <div class="bar" role="progressbar" :aria-label="$t(x.g.name)" aria-valuemin="0" :aria-valuemax="x.target" :aria-valuenow="Math.min(x.cur, x.target)"><i :style="{ width: Math.min(100, x.target ? (x.cur / x.target) * 100 : 0) + '%' }" /></div>
        <div class="gr">
          <span>{{ fmt(Math.min(x.cur, x.target)) }} / {{ fmt(x.target) }} {{ $t(x.g.unit) }} · {{ x.tier < 3 ? $t(SEASON_TIER_NAMES[x.tier]) : $t('Gold') }}</span>
          <small v-if="started && !x.ready && x.tier < 3">{{ $t(`Noch ${fmt(Math.max(0, x.target - x.cur))} bis ${$t(SEASON_TIER_NAMES[x.tier])}`) }}</small>
          <button v-if="x.ready" class="claim" :disabled="!!busy" :title="x.reward" @click="claim(x.g.id, x.g.name)">{{ $t('Einlösen') }}</button>
        </div>
        <div v-if="x.ready" class="rw">{{ x.reward }}
        </div>
        <div v-else-if="x.tier < 3 && x.reward" class="rw next">{{ $t(`Nächster Rang (${$t(SEASON_TIER_NAMES[x.tier])}): ${x.reward}`) }} · {{ $t(`${x.pct} % geschafft`) }}</div>
      </li>
    </ul>
    <div class="board">
      <span v-html="$tr(`Monatswertung · deine Punkte: <b>${myPoints}</b>`)" />
      <small>{{ $t(`Preise: ⧗ ${SEASON_PRIZES.join(' / ')} Chronit für Platz 1 bis 3. Jede Stufe bringt Punkte (Bronze 1, Silber 2, Gold 3).`) }}</small>
      <ol v-if="top.length" class="top"><li v-for="t in top" :key="t.uid" :class="{ me: t.uid === uid }">{{ t.name }} <b>{{ t.points }}</b></li></ol>
      <small v-if="prize" class="mine">{{ $t(`Platz ${myRank}: ⧗ ${prize} Chronit am Monatsende.`) }}</small>
      <small v-if="myRank > 5">{{ $t(`Du bist aktuell auf Platz ${myRank}.`) }}</small>
    </div>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.season { margin: 8px 0; padding: 9px 10px; border-radius: 12px; border: 1px solid rgba(255,215,106,0.4);
  background: linear-gradient(160deg, rgba(90,60,20,0.32), rgba(8,11,28,0.55)); display: grid; gap: 6px; }
.dh { font-weight: 600; display: flex; justify-content: space-between; gap: 6px; color: var(--gold); }
.dh span:first-child { display: inline-flex; align-items: center; gap: 5px; }
.dh span:last-child { font-weight: 400; font-size: 11px; color: var(--muted); }
.desc, .hint { margin: 0; font-size: 11.5px; color: var(--muted); }
.goals { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
.goals li { display: grid; gap: 3px; padding: 6px 8px; border-radius: 10px; background: rgba(255,255,255,0.035); border: 1px solid rgba(255,255,255,0.08); transition: border-color .3s cubic-bezier(.2,.8,.3,1), box-shadow .3s; }
.goals li.ready { border-color: rgba(125,255,176,0.6); box-shadow: 0 0 12px rgba(125,255,176,0.18); }
.goals li.gold { border-color: rgba(255,215,106,0.55); }
.gt { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 12px; }
.goals small { font-size: 11px; color: var(--muted); }
.pips { display: inline-flex; gap: 3px; }
.pips i { width: 9px; height: 9px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.3); }
.pips i.on.t0 { background: #d8a070; border-color: #d8a070; } .pips i.on.t1 { background: #d6e0ff; border-color: #d6e0ff; } .pips i.on.t2 { background: var(--gold); border-color: var(--gold); box-shadow: 0 0 6px var(--gold); }
.bar { height: 5px; border-radius: 3px; background: rgba(255,255,255,0.08); overflow: hidden; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--gold), #ffb36a); transition: width .4s cubic-bezier(.2,.8,.3,1); }
.gr { display: flex; justify-content: space-between; align-items: center; gap: 6px; font-size: 11px; }
.claim { min-height: 40px; padding: 3px 14px !important; font-size: 11.5px; }
.rw.next { color: var(--muted); }
.board .mine { color: var(--gold); }
.rw { font-size: 10.5px; color: var(--mint); }
.goals li.ready .claim { animation: se-glow 1.8s ease-in-out infinite; }
@keyframes se-glow { 50% { box-shadow: 0 0 10px rgba(125,255,176,0.55); } }
@media (prefers-reduced-motion: reduce) { .goals li.ready .claim { animation: none; } .bar i { transition: none; } }
.board { display: grid; gap: 3px; font-size: 11.5px; }
.board small { color: var(--muted); font-size: 10.5px; }
.top { margin: 0; padding-left: 18px; font-size: 11px; }
.top li.me { color: var(--gold); }
.top b { float: right; font-weight: 600; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
