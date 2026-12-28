<script setup lang="ts">
import { ref, onBeforeUnmount } from 'vue'
import type { PlayerState } from '../shared/economy'
import { REBIRTH_HERZ, REBIRTH_CHRONIT, rebirthMult } from '../shared/evolution'
import { api, errMsg, failMsg } from '../firebase'
import { toast } from '../toast'

const props = defineProps<{ live: PlayerState }>()
const step = ref(0)
const busy = ref(false)
const error = ref('')
const nowBonus = () => Math.round((rebirthMult(props.live.rebirths ?? 0) - 1) * 100)
let armTimer: ReturnType<typeof setTimeout> | null = null
onBeforeUnmount(() => { if (armTimer) clearTimeout(armTimer) })
const nextBonus = () => Math.round((rebirthMult((props.live.rebirths ?? 0) + 1) - 1) * 100)
function cancel() { if (armTimer) clearTimeout(armTimer); step.value = 0 }
async function go() {
  if (step.value < 1) { if (armTimer) clearTimeout(armTimer); step.value = 1; armTimer = setTimeout(() => { step.value = 0 }, 10000); return }
  if (armTimer) clearTimeout(armTimer)
  busy.value = true; error.value = ''
  try {
    const r = await api.rebirth({ confirm: 'NEU SCHLÜPFEN' })
    toast('🔥 Wiedergeburt!', `Dein Koloss ist neu geschlüpft – zum ${r.data.rebirths}. Mal. Dauerhaft +${Math.round((rebirthMult(r.data.rebirths) - 1) * 100)} % Produktion.`, 'epic', 9000)
    step.value = 0
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <section class="rb">
    <h4>{{ $t('🔥 Wiedergeburt') }} <span v-if="live.rebirths">{{ $t(`bisher ${live.rebirths}×`) }}</span></h4>
    <p v-html="$tr(`Ab Kolossherz ${REBIRTH_HERZ} kann dein Koloss freiwillig neu schlüpfen. Gebäude, Gene, Schiffe und Rohstoffe beginnen von vorn – dafür produziert er für immer <b>+${nextBonus()} %</b> (höchstens +50 %; jetzt +${nowBonus()} %) und du bekommst ${REBIRTH_CHRONIT} Chronit. Es bleiben: Chronit, Sondergüter, Relikte, Ruf, Titel und deine Kolonien (wieder auf Stufe 1).`)" />
    <p class="cmp">{{ $t(`Produktion dauerhaft: +${nowBonus()} % ➜ +${nextBonus()} %`) }}</p>
    <button :class="{ danger: step === 1 }" aria-live="polite" :disabled="busy || live.buildings.nervenzentrum < REBIRTH_HERZ" @click="go">
      {{ live.buildings.nervenzentrum < REBIRTH_HERZ ? $t(`Ab Kolossherz ${REBIRTH_HERZ} (du: ${live.buildings.nervenzentrum})`) : step === 1 ? $t('Wirklich? Alles beginnt neu – noch einmal tippen') : $t('Neu schlüpfen') }}
    </button>
    <button v-if="step === 1" class="cancel" @click="cancel">{{ $t('Abbrechen') }}</button>
    <p v-if="error" class="err">{{ error }}</p>
  </section>
</template>

<style scoped>
.rb { display: grid; gap: 6px; margin-top: 10px; padding: 10px; border-radius: 14px; border: 1px solid rgba(255,150,60,0.35); background: linear-gradient(160deg, rgba(80,30,10,0.35), rgba(8,11,28,0.6)); }
h4 { margin: 0; color: #ffb36a; display: flex; justify-content: space-between; font-size: 13px; } h4 span { color: var(--muted); font-weight: 400; font-size: 11px; }
p { margin: 0; font-size: 12px; color: var(--muted); } p b { color: #ffd76a; }
.danger { border-color: #ff6a6a !important; color: #ffb0b0 !important; }
.cancel { font-size: 12px; }
.rb button { min-height: 44px; }
.cmp { color: #ffd76a; font-weight: 600; }
.err { color: #ff8a8a; }
</style>
