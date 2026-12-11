<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  QUESTS, TUTORIAL, currentTutorial, isDone, rewardText, type Quest, type QuestContext,
} from '../shared/quests'
import {
  dailyFor, dailyState, dailyReward, nextReset, DAILY_BONUS, type DailyDef, type DailyState,
} from '../shared/daily'
import { fmtDur } from '../format'
import { api, errMsg } from '../firebase'
import { toast } from '../toast'

const props = defineProps<{ ctx: QuestContext; claimed: string[]; uid: string; daily: DailyState | null | undefined; now: number }>()

// Tagesmissionen
const today = computed(() => dailyState(props.daily, props.now))
const dailies = computed(() => dailyFor(props.uid, today.value.day))
const dCount = (d: DailyDef) => Math.min(today.value.counts[d.key] ?? 0, d.goal)
const dDone = (d: DailyDef) => dCount(d) >= d.goal
const dClaimed = (id: string) => today.value.claimed.includes(id)
const bonusReady = computed(() => dailies.value.every((d) => dClaimed(d.id)) && !dClaimed(DAILY_BONUS))
const dailyReady = computed(() => dailies.value.filter((d) => dDone(d) && !dClaimed(d.id)).length + (bonusReady.value ? 1 : 0))
async function claimD(id: string, title: string) {
  busy.value = id; error.value = ''
  try {
    await api.claimDaily({ id })
    const r = dailyReward(props.ctx.s, id === DAILY_BONUS)
    toast(id === DAILY_BONUS ? '🧰 Tagestruhe geöffnet!' : `☀️ Tagesmission: ${title}`, rewardText(r), 'epic', 5000)
    burst.value++
  } catch (e) { error.value = errMsg(e) } finally { busy.value = '' }
}

const open = ref(false)
const busy = ref('')
const error = ref('')

const tut = computed(() => currentTutorial(props.claimed))
const tutIndex = computed(() => tut.value ? TUTORIAL.indexOf(tut.value) + 1 : TUTORIAL.length)
const free = computed(() => QUESTS.filter((q) => q.chain === 'frei' && !props.claimed.includes(q.id)))
const readyCount = computed(() => tut.value
  ? (isDone(tut.value, props.ctx) ? 1 : 0)
  : free.value.filter((q) => isDone(q, props.ctx)).length + dailyReady.value)
const doneFree = computed(() => QUESTS.filter((q) => q.chain === 'frei' && props.claimed.includes(q.id)).length)
const totalFree = QUESTS.filter((q) => q.chain === 'frei').length

const pct = (q: Quest) => { const [c, m] = q.progress(props.ctx); return Math.min(100, (c / m) * 100) }
const prog = (q: Quest) => { const [c, m] = q.progress(props.ctx); return `${c}/${m}` }

async function claim(q: Quest) {
  busy.value = q.id; error.value = ''
  try {
    await api.claimQuest({ id: q.id })
    toast(`🎁 Mission erfüllt: ${q.title}`, rewardText(q.reward), 'epic', 5500)
    burst.value++
  } catch (e) { error.value = errMsg(e) } finally { busy.value = '' }
}

/** Ziel hervorheben und – falls es ein Tab ist – direkt öffnen. */
function show(q: Quest) {
  if (!q.target) return
  const el = document.querySelector(q.target) as HTMLElement | null
  if (!el) return
  if (el.dataset.tab) el.click()
  el.classList.remove('km-highlight'); void el.offsetWidth
  el.classList.add('km-highlight')
  setTimeout(() => el.classList.remove('km-highlight'), 4000)
}

// Sobald die aktuelle Mission erfüllt ist, kurz aufleuchten
const justDone = ref(false)
watch(() => tut.value && isDone(tut.value, props.ctx), (d, old) => {
  if (d && !old) { justDone.value = true; setTimeout(() => { justDone.value = false }, 2500) }
})
const burst = ref(0)
</script>

<template>
  <div :class="['mt', { open, ready: readyCount > 0, flash: justDone }]">
    <div :key="burst" class="burst" />
    <!-- Kompakt: aktuelle Einweisung -->
    <div v-if="tut" class="cur">
      <div class="lbl">📋 Einweisung {{ tutIndex }}/{{ TUTORIAL.length }}</div>
      <strong>{{ tut.title }}</strong>
      <p>{{ tut.desc }}</p>
      <div class="bar"><div :style="{ width: pct(tut) + '%' }" /></div>
      <div class="rw">🎁 {{ rewardText(tut.reward) }}</div>
      <div class="btns">
        <button v-if="isDone(tut, ctx)" class="claim" :disabled="!!busy" @click="claim(tut)">🎁 Belohnung abholen</button>
        <button v-else-if="tut.target" class="show" @click="show(tut)">👉 {{ tut.hint ?? 'Zeigen' }}</button>
      </div>
    </div>
    <div v-else class="cur">
      <button class="head" @click="open = !open">
        📋 Missionen · {{ doneFree }}/{{ totalFree }}
        <span v-if="readyCount" class="badge">{{ readyCount }} bereit</span>
        <span class="chev">{{ open ? '▾' : '▸' }}</span>
      </button>
    </div>

    <!-- Ausgeklappt: Tagesmissionen und freie Missionen -->
    <div v-if="!tut && open" class="daily">
      <div class="dh">☀️ Tagesmissionen <span>neu in {{ fmtDur(nextReset(now) - now) }}</span></div>
      <div v-for="d in dailies" :key="d.id" :class="['dq', { done: dDone(d), got: dClaimed(d.id) }]">
        <div class="row"><strong>{{ d.title }}</strong><span class="pg">{{ dCount(d) }}/{{ d.goal }}</span></div>
        <p>{{ d.desc }}</p>
        <div class="bar"><div :style="{ width: dCount(d) / d.goal * 100 + '%' }" /></div>
        <div class="row">
          <span class="rw">🎁 {{ rewardText(dailyReward(ctx.s)) }}</span>
          <span v-if="dClaimed(d.id)" class="got">✓</span>
          <button v-else-if="dDone(d)" class="claim sm" :disabled="!!busy" @click="claimD(d.id, d.title)">Abholen</button>
        </div>
      </div>
      <div :class="['chest', { ready: bonusReady, got: dClaimed(DAILY_BONUS) }]">
        🧰 Tagestruhe ({{ dailies.filter((d) => dClaimed(d.id)).length }}/3): {{ rewardText(dailyReward(ctx.s, true)) }}
        <button v-if="bonusReady" class="claim sm" :disabled="!!busy" @click="claimD(DAILY_BONUS, 'Truhe')">Öffnen</button>
        <span v-else-if="dClaimed(DAILY_BONUS)" class="got">✓</span>
      </div>
    </div>
    <ul v-if="!tut && open" class="list">
      <li v-for="q in free" :key="q.id" :class="{ done: isDone(q, ctx) }">
        <div class="row"><strong>{{ q.title }}</strong><span class="pg">{{ prog(q) }}</span></div>
        <p>{{ q.desc }}</p>
        <div class="bar"><div :style="{ width: pct(q) + '%' }" /></div>
        <div class="row">
          <span class="rw">🎁 {{ rewardText(q.reward) }}</span>
          <button v-if="isDone(q, ctx)" class="claim sm" :disabled="!!busy" @click="claim(q)">Abholen</button>
        </div>
      </li>
      <li v-if="!free.length" class="empty">Alle Missionen erfüllt. Neue folgen!</li>
    </ul>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.mt { position: absolute; right: 12px; bottom: 52px; width: 290px; z-index: 1; color: #dfe7ff; font: 13px system-ui;
  background: rgba(8,12,28,0.88); border: 1px solid rgba(255,215,106,0.45); border-radius: 10px; padding: 10px 12px;
  backdrop-filter: blur(6px); box-shadow: 0 0 20px rgba(255,215,106,0.12); overflow: hidden; }
.mt.open { max-height: calc(50vh - 40px); overflow-y: auto; }
.mt.ready { border-color: #7dffb0; box-shadow: 0 0 24px rgba(125,255,176,0.35); }
.mt.flash { animation: flash 0.8s ease-out 3; }
@keyframes flash { 50% { box-shadow: 0 0 40px rgba(125,255,176,0.8); transform: scale(1.02); } }
.burst { position: absolute; inset: 0; pointer-events: none; background: radial-gradient(circle at 50% 80%, rgba(255,215,106,0.6), transparent 60%); opacity: 0; animation: burst 1.2s ease-out; }
@keyframes burst { 0% { opacity: 1; transform: scale(0.4); } 100% { opacity: 0; transform: scale(2); } }
.lbl { font-size: 10px; letter-spacing: 1px; color: #ffd76a; text-transform: uppercase; }
.cur strong { display: block; font-size: 15px; margin: 2px 0; }
.cur p, .list p { margin: 0 0 6px; opacity: 0.8; font-size: 12px; }
.bar { height: 5px; border-radius: 3px; background: rgba(0,0,0,0.45); overflow: hidden; margin-bottom: 5px; }
.bar div { height: 100%; background: linear-gradient(90deg, #b8860b, #ffd76a); transition: width .6s; }
.ready .cur .bar div, li.done .bar div { background: linear-gradient(90deg, #2a8a5a, #7dffb0); }
.rw { font-size: 11px; color: #ffd76a; }
.btns { margin-top: 7px; }
button { background: #1a2348; color: #dfe7ff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 6px 8px; cursor: pointer; font: inherit; width: 100%; }
.claim { border-color: #7dffb0; color: #0a2a1a; background: linear-gradient(90deg, #7dffb0, #c8ffdf); font-weight: 700; animation: glow 1s infinite alternate; }
@keyframes glow { to { box-shadow: 0 0 14px #7dffb0; } }
.claim.sm { width: auto; padding: 3px 8px; font-size: 12px; }
.show { border-color: #ffd76a; color: #ffd76a; }
.head { display: flex; align-items: center; gap: 6px; border: none; background: none; padding: 0; font-weight: 600; text-align: left; }
.chev { margin-left: auto; }
.badge { background: #7dffb0; color: #0a2a1a; border-radius: 8px; padding: 0 6px; font-size: 11px; }
.list { list-style: none; padding: 0; margin: 8px 0 0; display: grid; gap: 6px; }
.list li { background: rgba(30,40,80,0.45); border-radius: 6px; padding: 7px; }
.list li.done { border: 1px solid rgba(125,255,176,0.5); }
.row { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
.pg { font-size: 11px; opacity: 0.7; }
.empty { opacity: 0.6; text-align: center; }
.daily { margin-top: 8px; display: grid; gap: 6px; }
.dh { font-weight: 600; color: #ffe08a; display: flex; justify-content: space-between; }
.dh span { font-size: 11px; opacity: 0.7; font-weight: 400; }
.dq { background: rgba(80,60,10,0.35); border-radius: 6px; padding: 7px; }
.dq p { margin: 0 0 5px; opacity: 0.8; font-size: 12px; }
.dq.done { border: 1px solid rgba(125,255,176,0.5); }
.dq.got { opacity: 0.5; }
.got { color: #7dffb0; font-weight: 700; }
.chest { font-size: 12px; display: flex; gap: 6px; align-items: center; justify-content: space-between; background: rgba(255,215,106,0.08);
  border: 1px dashed rgba(255,215,106,0.5); border-radius: 6px; padding: 6px 8px; }
.chest.ready { border-style: solid; border-color: #7dffb0; animation: glow 1s infinite alternate; }
.chest.got { opacity: 0.5; }
.err { color: #ff8a8a; margin: 6px 0 0; font-size: 12px; }
@media (max-width: 700px) {
  .mt.open { max-height: 45vh; }
  .mt { top: 96px; bottom: auto; left: 6px; right: 6px; width: auto; padding: 7px 10px; }
  .cur p, .rw { display: none; }
}
</style>
