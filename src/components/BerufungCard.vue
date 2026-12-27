<script setup lang="ts">
// Berufung des Wals: vier Rollen mit kleinen Vorteilen. Erste Wahl frei, Wechsel nach einer Woche frei, früher gegen Chronit.
import { computed, onBeforeUnmount, ref } from 'vue'
import { Shield, HeartPulse, Swords, Eye } from 'lucide-vue-next'
import { BERUFUNGEN, BERUFUNG_KEYS, BERUFUNG_MIN_HERZ, berufungBlock, berufungWechselKosten, berufungWartezeit, type BerufungKey } from '../shared/berufung'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'

const props = defineProps<{ herz: number; current?: BerufungKey | null; changedAt?: number; now: number; chronit?: number }>()
const kosten = computed(() => berufungWechselKosten(props.current, props.changedAt, props.now))
const wartezeit = computed(() => (props.changedAt ? berufungWartezeit(props.changedAt, props.now) : ''))
const ICONS = { bollwerk: Shield, quellwal: HeartPulse, klingenwal: Swords, seher: Eye }
const busy = ref(false)
const error = ref('')
const open = ref(false)
const armed = ref<BerufungKey | null>(null)
let armTimer: ReturnType<typeof setTimeout> | null = null
const unlocked = computed(() => props.herz >= BERUFUNG_MIN_HERZ)
const cur = computed(() => (props.current ? BERUFUNGEN[props.current] : null))
onBeforeUnmount(() => { if (armTimer) clearTimeout(armTimer) })
function toggle() { open.value = !open.value; armed.value = null }
// Ein Wechsel gegen Chronit braucht einen zweiten Tipp, die kostenlose Wahl nicht
function ask(k: BerufungKey) {
  if (kosten.value > 0 && props.current !== k && armed.value !== k) {
    armed.value = k
    if (armTimer) clearTimeout(armTimer)
    armTimer = setTimeout(() => { armed.value = null }, 6000)
    return
  }
  armed.value = null
  void pick(k)
}
async function pick(k: BerufungKey) {
  busy.value = true; error.value = ''
  try {
    await api.chooseBerufung({ berufung: k })
    toast(`Berufung: ${BERUFUNGEN[k].name}`, `Dein Wal ist jetzt ${BERUFUNGEN[k].role}. ${BERUFUNGEN[k].plus}.`, 'epic', 5000)
    open.value = false
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="berufung">
    <header>
      <b>{{ $t('Berufung') }}</b>
      <span v-if="!unlocked" class="lock">{{ $t(`ab Kolossherz ${BERUFUNG_MIN_HERZ}`) }}</span>
      <span v-else-if="cur" class="now"><component :is="ICONS[cur.key]" :size="14" /> {{ $t(cur.name) }} · {{ $t(cur.role) }}</span>
      <button v-if="unlocked" type="button" class="chg" :aria-expanded="open" @click="toggle">{{ open ? $t('Schließen') : cur ? $t('Wechseln') : $t('Wählen') }}</button>
    </header>
    <p v-if="!unlocked" class="hint">{{ $t('Mit der Berufung bekommt dein Wal eine Rolle (Wächter, Heiler, Schaden oder Seher) und kleine Vorteile. Später braucht man sie für Gruppeninhalte.') }}</p>
    <p v-else-if="cur" class="hint">{{ $t(cur.plus) }}</p>
    <p v-else class="hint">{{ $t('Wähle die Rolle deines Wals. Die erste Wahl ist frei. Ein späterer Wechsel ist nach einer Woche kostenlos, früher gegen Chronit.') }}</p>
    <div v-if="open && unlocked" class="grid">
      <button v-for="k in BERUFUNG_KEYS" :key="k" type="button" :class="['opt', k, { on: current === k }]" :disabled="busy || !!berufungBlock(herz, current, changedAt, now, k) || (kosten > 0 && (chronit ?? 0) < kosten)" :aria-pressed="current === k" @click="ask(k)">
        <span class="ic"><component :is="ICONS[k]" :size="20" /></span>
        <b>{{ $t(BERUFUNGEN[k].name) }}</b><em>{{ $t(BERUFUNGEN[k].role) }}</em>
        <small>{{ $t(BERUFUNGEN[k].desc) }}</small>
        <small class="plus">{{ $t(BERUFUNGEN[k].plus) }}</small>
        <small v-if="armed === k" class="cost">{{ $t(`Noch einmal tippen: ${kosten} Chronit ausgeben`) }}</small>
        <small v-else-if="kosten > 0 && current !== k" class="cost">{{ $t(`Wechsel: ${kosten} Chronit`) }}</small>
      </button>
      <p v-if="kosten > 0" class="hint wait">{{ $t(`Ein Wechsel kostet jetzt ${kosten} Chronit (du hast ${Math.floor(chronit ?? 0)}). In ${wartezeit} ist er kostenlos.`) }}</p>
    </div>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.berufung { margin: 0 0 10px; padding: 10px 12px; border-radius: 14px; border: 1px solid rgba(180,140,255,0.3); background: linear-gradient(160deg, rgba(40,30,90,0.45), rgba(10,14,36,0.5)); }
header { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; }
header b { font-family: var(--display); color: #e6dcff; }
.lock { color: var(--muted); font-size: 12px; }
.now { display: inline-flex; align-items: center; gap: 5px; padding: 2px 10px; border-radius: 999px; background: rgba(125,255,176,0.1); border: 1px solid rgba(125,255,176,0.4); color: var(--mint); font-size: 12px; font-weight: 600; }
.chg { margin-left: auto; padding: 4px 12px !important; font-size: 12px; border-radius: 999px !important; }
.hint { margin: 6px 0 0; font-size: 12px; color: var(--muted); line-height: 1.45; }
.hint.wait { grid-column: 1 / -1; color: #ffd9a0; }
.grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-top: 10px; }
.opt { display: grid; gap: 2px; justify-items: start; text-align: left; padding: 10px 11px !important; border-radius: 14px !important; background: rgba(20,26,60,0.6) !important; }
.opt .ic { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 10px; margin-bottom: 4px; background: rgba(150,130,255,0.18); color: #cfc2ff; }
.opt.bollwerk .ic { background: rgba(100,170,255,0.2); color: #8fc4ff; } .opt.quellwal .ic { background: rgba(125,255,176,0.18); color: var(--mint); }
.opt.klingenwal .ic { background: rgba(255,120,120,0.18); color: #ff9a9a; } .opt.seher .ic { background: rgba(255,215,106,0.16); color: var(--gold); }
.opt b { font-size: 13.5px; } .opt em { font-style: normal; font-size: 11px; color: var(--cyan); }
.opt small { font-size: 11px; color: var(--muted); line-height: 1.35; } .opt small.plus { color: #cfe0ff; margin-top: 3px; }
.opt small.cost { color: #ffd9a0; font-weight: 600; }
.opt.on { border-color: var(--mint) !important; box-shadow: 0 0 16px rgba(125,255,176,0.25); }
.opt:disabled { opacity: 0.55; }
.err { color: #ff8a8a; margin: 6px 0 0; font-size: 12px; }
@media (max-width: 420px) { .grid { grid-template-columns: 1fr; } }
</style>
