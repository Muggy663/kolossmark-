<script setup lang="ts">
// Paket p8: Taktik-Fenster mit Tagesrätsel und Standard-Verteidigungsformation.
import { computed, ref } from 'vue'
import { X, Swords, Shield } from 'lucide-vue-next'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { sfx } from '../sound'
import { fmt } from '../format'
import { dayOf } from '../shared/daily'
import { UNITS, type UnitKey } from '../shared/units'
import { dailyPuzzle, playPuzzle, FORMATIONS, FORMATION_INFO, PUZZLE_REWARD, formationOf, FOCI, FOCUS_INFO, focusOf, type Formation, type Focus } from '../shared/p8battle'
import { useEscClose } from '../escClose'

const props = defineProps<{ now: number; player?: object | null }>()
const mine = computed(() => (props.player ?? {}) as { defFormation?: string; defFocus?: string; puzzle?: { day?: string; done?: boolean } })
const emit = defineEmits<{ close: [] }>()
useEscClose(() => emit('close'))

const day = computed(() => dayOf(props.now))
const puzzle = computed(() => dailyPuzzle(day.value))
const done = ref(mine.value.puzzle?.day === day.value && !!mine.value.puzzle?.done)
const pick = ref<Formation>('ausgewogen')
const preview = computed(() => playPuzzle(puzzle.value, pick.value))
const list = (a: Record<string, number | undefined>) => Object.entries(a).filter(([, n]) => n).map(([k, n]) => `${fmt(n as number)}× ${UNITS[k as UnitKey].name}`)
const busy = ref(false)
const error = ref('')
async function claim() {
  busy.value = true; error.value = ''
  try {
    const r = await api.claimDailyPuzzle({ formation: pick.value })
    if (r.data.rewarded) {
      done.value = true
      sfx('reward')
      toast('Tagesrätsel gelöst', `+${fmt(r.data.reward.erz)} Erz · +${fmt(r.data.reward.kristall)} Kristall · +${r.data.reward.chronit} Chronit`, 'success', 4000)
    } else if (r.data.already) done.value = true
    else error.value = 'Das Ziel ist mit dieser Formation nicht erreicht.'
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const defForm = ref<Formation>(formationOf(mine.value.defFormation))
async function saveDef(f: Formation) {
  const before = defForm.value
  defForm.value = f
  try { await api.setDefFormation({ formation: f }) } catch (e) { defForm.value = before; error.value = failMsg(e) }
}
const defFocus = ref<Focus>(focusOf(mine.value.defFocus))
async function saveDefFocus(f: Focus) {
  const before = defFocus.value
  defFocus.value = f
  try { await api.setDefFormation({ focus: f }) } catch (e) { defFocus.value = before; error.value = failMsg(e) }
}
</script>

<template>
  <div class="p8-back" @click.self="emit('close')">
    <div class="p8" role="dialog" aria-modal="true" :aria-label="$t('Taktik')">
      <header>
        <strong><Swords :size="16" /> {{ $t('Taktik') }}</strong>
        <button class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="16" /></button>
      </header>
      <section>
        <h3>{{ $t('Tagesrätsel') }}</h3>
        <p class="sub">{{ $t(`Ziel: gewinnen und höchstens ${Math.round(puzzle.maxLoss * 100)} % der Flotte verlieren. Wähle die passende Formation.`) }}</p>
        <p class="line"><b>{{ $t('Deine Flotte:') }}</b> {{ list(puzzle.fleet).join(', ') }}</p>
        <p class="line"><b>{{ $t('Gegner:') }}</b> {{ list(puzzle.enemy).join(', ') }}</p>
        <div class="forms" role="group" :aria-label="$t('Formation')">
          <button v-for="f in FORMATIONS" :key="f" type="button" :class="{ on: pick === f }" :aria-pressed="pick === f" @click="pick = f">{{ $t(FORMATION_INFO[f].name) }} <small>{{ $t(FORMATION_INFO[f].short) }}</small></button>
        </div>
        <p :class="['res', preview.ok ? 'good' : 'bad']" role="status">{{ preview.won ? $t(`Sieg, Verluste ${Math.round(preview.lossShare * 100)} %`) : $t('Niederlage') }} · {{ preview.ok ? $t('Ziel erreicht') : $t('Ziel nicht erreicht') }}</p>
        <button class="go" :disabled="busy || done || !preview.ok" @click="claim">{{ done ? $t('✓ Heute gelöst') : $t(`Belohnung holen (${fmt(PUZZLE_REWARD.erz)} Erz · ${fmt(PUZZLE_REWARD.kristall)} Kristall · ${PUZZLE_REWARD.chronit} Chronit)`) }}</button>
      </section>
      <section>
        <h3><Shield :size="14" /> {{ $t('Standard-Verteidigung') }}</h3>
        <p class="sub">{{ $t('Mit dieser Formation verteidigt sich dein Koloss samt Verstärkungen.') }}</p>
        <div class="forms" role="group" :aria-label="$t('Verteidigungsformation')">
          <button v-for="f in FORMATIONS" :key="f" type="button" :class="{ on: defForm === f }" :aria-pressed="defForm === f" @click="saveDef(f)">{{ $t(FORMATION_INFO[f].name) }} <small>{{ $t(FORMATION_INFO[f].short) }}</small></button>
        </div>
        <p class="sub">{{ $t(FORMATION_INFO[defForm].line) }}</p>
        <div class="forms" role="group" :aria-label="$t('Zielwahl')">
          <button v-for="f in FOCI" :key="f" type="button" :class="{ on: defFocus === f }" :aria-pressed="defFocus === f" @click="saveDefFocus(f)">{{ $t(FOCUS_INFO[f].name) }}</button>
        </div>
        <p class="sub">{{ $t(FOCUS_INFO[defFocus].line) }}</p>
      </section>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </div>
  </div>
</template>

<style scoped>
.p8-back { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: rgba(2,3,10,0.6); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); padding: 12px; }
.p8 { width: min(480px, 100%); max-height: 88vh; overflow: auto; border-radius: 20px; padding: 14px 16px; display: grid; gap: 12px; border: 1px solid var(--line); background: linear-gradient(160deg, rgba(20,26,60,0.82), rgba(8,11,28,0.9)); box-shadow: 0 18px 50px rgba(0,0,0,.45); }
header { display: flex; justify-content: space-between; align-items: center; }
header strong { display: flex; gap: 6px; align-items: center; font-family: var(--display); }
section { display: grid; gap: 6px; }
h3 { margin: 0; font-size: 13px; display: flex; gap: 6px; align-items: center; color: var(--cyan); }
.sub { margin: 0; font-size: 11.5px; color: var(--muted); }
.line { margin: 0; font-size: 12px; }
.forms { display: flex; flex-wrap: wrap; gap: 4px; }
.forms button { font-size: 11.5px; padding: 4px 9px !important; border-radius: 999px !important; min-height: 32px; transition: border-color .25s, box-shadow .25s; }
.forms button small { opacity: 0.7; margin-left: 2px; }
.forms button.on { border-color: var(--cyan) !important; color: var(--cyan) !important; box-shadow: 0 0 10px rgba(127,227,255,0.25); }
.res { margin: 0; font-size: 12px; } .res.good { color: var(--mint); } .res.bad { color: #ffb0a0; }
.go { min-height: 40px; font-weight: 700; }
.go:disabled { opacity: 0.5; }
.err { margin: 0; color: #ff8a8a; font-size: 12px; }
@media (max-width: 760px), (max-height: 520px) { .forms button, .go { min-height: 40px; } }
</style>
