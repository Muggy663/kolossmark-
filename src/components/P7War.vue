<script setup lang="ts">
// Herdenduell: herausfordern, Zeitfenster wählen, Stand ansehen, Ergebnis abholen.
import { computed, onMounted, ref, watch } from 'vue'
import { Swords, Clock, Trophy, Check, X } from 'lucide-vue-next'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { t, intlLocale } from '../i18n'
import { fmtDur } from '../format'
import { DUEL_WINDOW_MS, DUEL_POINTS, DUEL_MIN_TOTAL } from '../shared/p7war'
import type { P7DuelStatus } from '../p7types'

const props = defineProps<{ herdId: string; now: number }>()
const st = ref<P7DuelStatus | null>(null)
const target = ref('')
const busy = ref(false)
const error = ref('')

async function load() {
  try { st.value = (await api.p7DuelStatus()).data } catch (e) { error.value = failMsg(e) }
}
onMounted(load)
watch(() => props.herdId, load)
// Während das Fenster läuft, alle 60 s aktualisieren (eine kleine Abfrage)
let lastPoll = 0
watch(() => props.now, (n) => {
  const d = duel.value
  if (d && (d.phase === 'running') && n - lastPoll > 60_000) { lastPoll = n; load() }
})

const live = computed(() => (st.value && st.value.inHerd ? st.value : null))
const duel = computed(() => live.value?.duel ?? null)
const fmtT = (ms: number) => new Date(ms).toLocaleString(intlLocale(), { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' })
const opp = computed(() => (duel.value ? (duel.value.side === 'a' ? duel.value.bName : duel.value.aName) : ''))
const mineScore = computed(() => (duel.value?.score ? (duel.value.side === 'a' ? duel.value.score.a : duel.value.score.b) : 0))
const theirScore = computed(() => (duel.value?.score ? (duel.value.side === 'a' ? duel.value.score.b : duel.value.score.a) : 0))
const resultWord = computed(() => {
  const r = duel.value?.result
  if (!r) return ''
  if (r.winner === 'void') return t('Ohne Ergebnis (zu wenig Kämpfe)')
  if (r.winner === 'draw') return t('Unentschieden')
  return r.winner === duel.value!.side ? t('Sieg') : t('Niederlage')
})

async function run(f: () => Promise<void>) {
  if (busy.value) return
  busy.value = true; error.value = ''
  try { await f(); await load() } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const challenge = () => run(async () => { await api.p7DuelChallenge({ target: target.value }); target.value = ''; toast('⚔ Herausforderung gestellt', undefined, 'success') })
const pick = (i: number | 'decline') => run(async () => { await api.p7DuelRespond({ id: duel.value!.id, pick: i }) })
const cancel = () => run(async () => { await api.p7DuelCancel({ id: duel.value!.id }) })
const claim = () => run(async () => {
  const r = (await api.p7DuelClaim({ id: duel.value!.id })).data
  toast(r.winner === 'void' ? 'Duell ohne Ergebnis' : r.winner === 'draw' ? 'Duell unentschieden' : r.winner === r.side ? '🏆 Duell gewonnen' : 'Duell verloren', r.chronit ? t(`+${r.chronit} Chronit für deinen Einsatz`) : undefined, r.winner === r.side ? 'epic' : 'info')
})
</script>

<template>
  <section v-if="live" class="p7w" :aria-label="$t('Herdenduell')">
    <h4><Swords :size="15" /> {{ $t('Herdenduell') }} <small v-if="live.title">{{ live.title }} · {{ live.wins }}</small></h4>
    <p v-if="error" class="err" role="alert">{{ error }}</p>

    <template v-if="!duel">
      <p class="muted">{{ $t(`Zwei Stunden Wettstreit gegen eine ähnlich starke Herde. Zählt: erfolgreiche Angriffe auf deren Mitglieder (${DUEL_POINTS.win}), abgewehrte Angriffe (${DUEL_POINTS.repel}) und Schaden am Urkoloss. Kein Raub-Bonus. Der Sieg bringt ${live.chronit.win} Chronit je Teilnehmer, sonst ${live.chronit.other}.`) }}</p>
      <p v-if="live.last" class="muted">{{ $t(`Zuletzt gegen ${live.last.vs}: ${live.last.r}`) }}</p>
      <p v-if="live.cool > now" class="muted"><Clock :size="13" /> {{ $t(`Duellpause noch ${fmtDur(live.cool - now)}`) }}</p>
      <p v-else-if="live.eligible" class="muted">{{ $t(live.eligible) }}</p>
      <form v-else-if="live.isLeader" class="add" @submit.prevent="challenge">
        <input v-model="target" :placeholder="$t('Name oder Kürzel der Herde')" maxlength="40" :aria-label="$t('Name oder Kürzel der Herde')" />
        <button class="primary" :disabled="busy || !target.trim()">{{ $t('Herausfordern') }}</button>
      </form>
      <p v-else class="muted">{{ $t('Nur die Anführung kann eine Herde herausfordern.') }}</p>
    </template>

    <template v-else>
      <p class="vs"><b>[{{ duel.side === 'a' ? duel.aTag : duel.bTag }}]</b> {{ $t('gegen') }} <b>{{ opp }}</b></p>

      <template v-if="duel.phase === 'proposed'">
        <p class="muted"><Clock :size="13" /> {{ $t(`Antwort bis ${fmtT(duel.respondBy)} (Berliner Zeit).`) }}</p>
        <template v-if="duel.side === 'b'">
          <p v-if="live.isLeader" class="muted">{{ $t('Wähle ein Zeitfenster (2 Stunden) oder lehne ab:') }}</p>
          <div v-if="live.isLeader" class="opts">
            <button v-for="(o, i) in duel.options" :key="o" :disabled="busy" @click="pick(i)"><Check :size="13" /> {{ fmtT(o) }}</button>
            <button class="danger" :disabled="busy" @click="pick('decline')"><X :size="13" /> {{ $t('Ablehnen') }}</button>
          </div>
          <p v-else class="muted">{{ $t('Die Anführung wählt ein Zeitfenster.') }}</p>
        </template>
        <template v-else>
          <p class="muted">{{ $t('Die andere Herde wählt aus drei Zeitfenstern.') }}</p>
          <button v-if="live.isLeader" :disabled="busy" @click="cancel">{{ $t('Zurückziehen') }}</button>
        </template>
      </template>

      <template v-else-if="duel.phase === 'scheduled' && duel.start">
        <p class="big"><Clock :size="15" /> {{ fmtT(duel.start) }} – {{ fmtT(duel.start + DUEL_WINDOW_MS) }}</p>
        <p class="muted">{{ $t(`Beginnt in ${fmtDur(Math.max(0, duel.start - now))}. Dann zählen zwei Stunden lang eure Kämpfe.`) }}</p>
      </template>

      <template v-else-if="(duel.phase === 'running' || duel.phase === 'ended') && duel.score">
        <p class="score"><span class="me">{{ mineScore }}</span> : <span class="th">{{ theirScore }}</span></p>
        <p class="muted">{{ $t(`Dein Beitrag: ${duel.score.mine} Punkte`) }} <template v-if="duel.phase === 'running' && duel.end">· {{ $t(`noch ${fmtDur(Math.max(0, duel.end - now))}`) }}</template></p>
        <p v-if="duel.phase === 'ended'" class="muted">{{ $t(`Unter ${DUEL_MIN_TOTAL} Punkten gesamt bleibt das Duell ohne Ergebnis.`) }}</p>
        <button v-if="duel.phase === 'ended'" class="primary" :disabled="busy" @click="claim"><Trophy :size="14" /> {{ $t('Ergebnis abholen') }}</button>
      </template>
    </template>
  </section>
</template>

<style scoped>
.p7w { margin: 14px 0; padding: 12px; border-radius: 16px; border: 1px solid var(--line); background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); }
h4 { display: flex; align-items: center; gap: 6px; margin: 0 0 6px; font-family: var(--display); color: var(--gold); }
h4 small { margin-left: auto; font: 600 11.5px var(--font); color: var(--mint); }
.muted { margin: 4px 0; font-size: 12.5px; line-height: 1.45; color: var(--muted); display: flex; gap: 6px; align-items: flex-start; }
.vs { margin: 4px 0; font-size: 14px; }
.big { display: flex; align-items: center; gap: 6px; margin: 4px 0; font-size: 14px; color: var(--cyan); }
.add { display: flex; gap: 6px; margin-top: 6px; }
.add input { flex: 1; min-width: 0; }
.opts { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.opts button { display: inline-flex; align-items: center; gap: 5px; }
.score { margin: 6px 0; font: 700 26px var(--display); text-align: center; font-variant-numeric: tabular-nums; }
.score .me { color: var(--mint); }
.score .th { color: var(--red, #ff7a7a); }
.err { margin: 4px 0; padding: 6px 9px; border-radius: 10px; font-size: 12.5px; color: #ffb4b4; background: rgba(255,80,80,0.1); border: 1px solid rgba(255,100,100,0.3); }
</style>
