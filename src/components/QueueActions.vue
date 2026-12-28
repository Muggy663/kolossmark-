<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { api, errMsg, failMsg } from '../firebase'
import { toast } from '../toast'
import { sfx } from '../sound'
import { t } from '../i18n'

// Hinweis: Boolean-Props sind in Vue ohne Vorgabe „false“ – deshalb ausdrücklich true als Standard
const props = withDefaults(defineProps<{ kind: 'build' | 'build2' | 'research' | 'research2' | 'units'; index?: number; cost?: number; chronit: number; speed?: boolean; refund?: number; free?: boolean; refundText?: string }>(), { speed: true })
const busy = ref(false)
const confirm = ref(false)
const error = ref('')
let confirmTimer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => { if (confirmTimer) clearTimeout(confirmTimer) })

async function doSpeed() {
  busy.value = true; error.value = ''
  try {
    await api.speedUpQueue({ kind: props.kind })
    sfx('done')
    if (props.free) toast('⚡ Fertig!', 'Kurze Restzeit: kostenlos fertiggestellt.', 'success', 3000)
    else toast('⧗ Beschleunigt!', `${props.cost} Chronit eingesetzt – sofort fertig.`, 'success', 3000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
async function cancel() {
  if (!confirm.value) { confirm.value = true; if (confirmTimer) clearTimeout(confirmTimer); confirmTimer = setTimeout(() => { confirm.value = false }, 4500); return }
  busy.value = true; error.value = ''
  try {
    await api.cancelQueue({ kind: props.kind, index: props.index ?? 0 })
    const pct = Math.round((props.refund ?? 0) * 100)
    toast('Auftrag abgebrochen', props.refundText ? `${pct} % der Kosten wurden erstattet: ${props.refundText}` : `${pct} % der Kosten wurden erstattet.`, 'info', 4000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false; confirm.value = false }
}
</script>

<template>
  <div class="qa">
    <button v-if="props.speed !== false && free" class="sp free" :disabled="busy" :title="$t('Nur noch wenig Restzeit: kostenlos fertigstellen')" @click="doSpeed">
      ⚡ {{ $t('Gratis fertig') }} <small>{{ $t('kostet nichts') }}</small>
    </button>
    <button v-else-if="props.speed !== false && cost" class="sp" :disabled="busy || chronit < cost" :title="chronit < cost ? $t(`Du hast ${chronit} Chronit`) : $t('Sofort fertigstellen')" @click="doSpeed">
      ⚡ {{ $t('Sofort fertig') }} · <b>{{ cost }} ⧗</b>
    </button>
    <button class="cx" :class="{ sure: confirm }" :aria-live="confirm ? 'assertive' : 'off'" @keydown.esc="confirm = false" @blur="confirm = false" :disabled="busy" :title="$t('Auftrag abbrechen')" :aria-label="$t('Auftrag abbrechen')" @click="cancel">{{ confirm ? $t(`Abbrechen? +${Math.round((refund ?? 0) * 100)} % zurück`) : '✕' }}</button>
    <span v-if="confirm && refundText" class="need refund" role="status">{{ $t(`Du bekommst zurück: ${refundText}`) }}</span>
    <span v-if="props.speed !== false && !free && cost && chronit < cost" class="need">{{ $t(`Dir fehlen ${cost - chronit} ⧗`) }}</span>
    <span v-if="error" class="err" role="alert">{{ error }}</span>
  </div>
</template>

<style scoped>
.qa { display: flex; gap: 5px; align-items: center; margin-top: 6px; flex-wrap: wrap; }
.qa button { padding: 5px 10px; font-size: 12px; border-radius: 9px; }
.sp { flex: 1; font-weight: 600; }
.sp { border-color: rgba(120, 220, 255, 0.7) !important; color: #c8f3ff !important;
  background: linear-gradient(90deg, rgba(40, 120, 200, 0.45), rgba(80, 60, 200, 0.45)) !important; }
.sp b { margin-left: 3px; }
.sp.free { border-color: rgba(125,255,176,0.75) !important; color: #d8ffe9 !important; background: linear-gradient(90deg, rgba(40,150,110,0.5), rgba(40,120,170,0.45)) !important;
  animation: qaFree 2.2s cubic-bezier(.2,.8,.3,1) infinite; }
@keyframes qaFree { 50% { box-shadow: 0 0 16px rgba(125,255,176,0.45); } }
@media (prefers-reduced-motion: reduce) { .sp.free { animation: none; } }
.cx { color: #ffb0b0 !important; border-color: rgba(255, 106, 106, 0.5) !important; }
.cx.sure { background: rgba(140, 20, 30, 0.6) !important; }
.err { font-size: 11px; color: #ff8a8a; }
.need { flex-basis: 100%; font-size: 11px; color: var(--muted, #9aa6d4); }
.sp small { font-weight: 400; opacity: 0.8; margin-left: 4px; }
.need.refund { color: #ffd2a8; }
@media (pointer: coarse) { .qa button { min-height: 40px; } .cx { min-width: 44px; } }
</style>
