<script setup lang="ts">
import { computed, ref } from 'vue'
import { Shield, CloudFog, X } from 'lucide-vue-next'
import { SHIELDS, CLOAK_MIN, CLOAK_PRODUCTION } from '../shared/protection'
import type { PlayerState } from '../shared/economy'
import type { Colossus } from '../shared/world'
import { api, errMsg, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmtDur, fmtClock } from '../format'
import { useEscClose } from '../escClose'

const props = defineProps<{ live: PlayerState; colossus: Colossus; now: number; cooldownUntil?: number; protectedUntil?: number }>()
const emit = defineEmits<{ close: [] }>()
useEscClose(() => emit('close'))
const busy = ref(false)
const error = ref('')

const shieldLeft = computed(() => Math.max(0, (props.colossus.shieldUntil ?? 0) - props.now))
const cooldownLeft = computed(() => Math.max(0, (props.cooldownUntil ?? 0) - props.now))
const cloakSince = computed(() => props.live.cloakedSince ?? null)
const cloakCanEnd = computed(() => cloakSince.value != null && props.now >= cloakSince.value + CLOAK_MIN)
const newbieLeft = computed(() => Math.max(0, (props.protectedUntil ?? 0) - props.now))

async function run(fn: () => Promise<unknown>, ok: string) {
  busy.value = true; error.value = ''
  try { await fn(); toast(ok, '', 'success', 3000) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal" role="dialog" aria-modal="true" :aria-label="$t('Schutz deines Kolosses')">
      <button class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2>{{ $t('Schutz deines Kolosses') }}</h2>
      <p v-if="newbieLeft" class="newbie">{{ $t(`🐣 Neulingsschutz noch ${fmtDur(newbieLeft)} – andere Spieler und Leerenpiraten greifen dich so lange nicht an. Piraten kommen erst nach Schutz und Einweisung.`) }}</p>

      <section class="box shield">
        <h3><Shield :size="18" /> {{ $t('Schildkuppel') }}</h3>
        <p>{{ $t('Eine schimmernde Kuppel macht deinen Koloss für Angriffe unverwundbar – auch gegen Piraten. Spionage ist weiter möglich. Greifst du selbst einen Spieler an, bricht die Kuppel zusammen. Nach Ablauf lädt sie sich 12 Stunden auf.') }}</p>
        <p v-if="shieldLeft" class="state on">{{ $t(`Aktiv · noch ${fmtDur(shieldLeft)}`) }}</p>
        <p v-else-if="cooldownLeft" class="state">{{ $t(`Lädt auf · bereit in ${fmtDur(cooldownLeft)}`) }}</p>
        <div v-else class="opts">
          <button v-for="o in SHIELDS" :key="o.hours" :disabled="busy || live.buildings.nervenzentrum < o.herz || live.chronit < o.chronit || !!cloakSince"
            @click="run(() => api.buyShield({ hours: o.hours }), `🛡 Schildkuppel für ${o.hours} h aktiv`)">
            <b>{{ o.hours }} h</b><span>⧗ {{ o.chronit }}</span>
            <small v-if="live.buildings.nervenzentrum < o.herz">{{ $t(`Kolossherz ${o.herz}`) }}</small>
          </button>
        </div>
      </section>

      <section class="box cloak">
        <h3><CloudFog :size="18" /> {{ $t('Tarnnebel (Urlaubsmodus)') }}</h3>
        <p>{{ $t(`Dein Koloss hüllt sich in Nebel: unsichtbar, nicht angreifbar, nicht ausspionierbar. Dafür produziert er nur ${CLOAK_PRODUCTION * 100} % und kann keine Flotten starten. Mindestdauer 48 Stunden.`) }}</p>
        <template v-if="cloakSince">
          <p class="state on">{{ $t(`Aktiv seit ${fmtClock(cloakSince)}`) }}</p>
          <button :disabled="busy || !cloakCanEnd" @click="run(() => api.endCloak(), 'Der Nebel lichtet sich')">
            {{ cloakCanEnd ? $t('Tarnnebel beenden') : $t(`Beenden möglich in ${fmtDur(cloakSince + CLOAK_MIN - now)}`) }}
          </button>
        </template>
        <button v-else :disabled="busy" @click="run(() => api.startCloak(), '🌫 Tarnnebel aktiv')">{{ $t('Tarnnebel aktivieren') }}</button>
      </section>
      <p v-if="error" class="err" role="alert">{{ error }}</p>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(2,4,14,0.7); backdrop-filter: blur(6px); z-index: 25; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(520px, 100%); max-height: 100%; overflow-y: auto; box-sizing: border-box; padding: 20px; border-radius: 20px; color: var(--text);
  background: linear-gradient(160deg, rgba(20,28,64,0.92), rgba(8,10,26,0.95)); border: 1px solid var(--line-strong); box-shadow: 0 30px 80px rgba(0,0,0,0.6); }
.x { position: absolute; top: 12px; right: 12px; background: none !important; border: none !important; box-shadow: none !important; }
h2 { margin: 0 0 10px; font-size: 18px; }
h3 { display: flex; gap: 8px; align-items: center; margin: 0 0 6px; font-size: 15px; }
.newbie { font-size: 12.5px; color: var(--mint); margin: 0 0 10px; }
.box { border-radius: 14px; padding: 12px; margin-bottom: 10px; border: 1px solid var(--line); }
.box p { margin: 0 0 8px; font-size: 12.5px; color: var(--muted); line-height: 1.45; }
.shield { background: linear-gradient(160deg, rgba(40,120,200,0.18), rgba(20,30,70,0.2)); border-color: rgba(127,227,255,0.35); }
.shield h3 { color: var(--cyan); }
.cloak { background: linear-gradient(160deg, rgba(120,90,200,0.18), rgba(20,30,70,0.2)); border-color: rgba(201,182,255,0.35); }
.cloak h3 { color: var(--violet); }
.state { color: var(--text) !important; font-weight: 600; }
.state.on { color: var(--mint) !important; }
.opts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.opts button { display: grid; gap: 2px; padding: 8px 4px; }
.opts b { font-size: 15px; } .opts span { color: #9fe8ff; font-size: 12px; } .opts small { font-size: 10px; color: #ffb38a; }
.box > button { width: 100%; padding: 8px; }
.err { color: #ff8a8a; margin: 0; }
</style>
