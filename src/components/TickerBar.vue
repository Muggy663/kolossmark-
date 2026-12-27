<script setup lang="ts">
// Ereignis-Ticker: wechselnde Kurzmeldungen aus der Welt (Bosse gefallen, neue Kolosse, Kometen, Trümmer).
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { cometAt, nextCometAt } from '../shared/fields'
import { fmtDur } from '../format'
import { t } from '../i18n'
import { tickerLinesQ7 } from '../shared/content103q7'

const props = defineProps<{ items: { text: string; at: number }[]; now: number }>()
const lines = computed(() => {
  const out = props.items.filter((i) => props.now - i.at < 24 * 3_600_000).map((i) => t(i.text))
  const c = cometAt(props.now)
  out.unshift(c ? t(`☄ ${c.name} zieht durchs System – Frachtlarven können Kristall einsammeln (noch ${fmtDur(c.until - props.now)})`) : t(`☄ Nächster Komet in ${fmtDur(nextCometAt(props.now) - props.now)}`))
  out.push(...tickerLinesQ7(props.now, t))
  return out
})
const idx = ref(0)
const paused = ref(false)
let timer = 0
onMounted(() => { timer = window.setInterval(() => { if (paused.value || document.hidden) return; idx.value = (idx.value + 1) % Math.max(1, lines.value.length) }, 7000) })
onBeforeUnmount(() => clearInterval(timer))
// Tippen oder Enter blättert zur nächsten Meldung
const next = () => { idx.value = (idx.value + 1) % Math.max(1, lines.value.length) }
const current = computed(() => lines.value[idx.value % Math.max(1, lines.value.length)] ?? '')
</script>

<template>
  <div v-if="current" class="ticker" :title="lines.join('\n')" tabindex="0" role="button" :aria-label="$t('Nächste Meldung')" aria-live="off" @click="next" @keydown.enter.prevent="next" @keydown.space.prevent="next" @focus="paused = true" @blur="paused = false" @mouseenter="paused = true" @mouseleave="paused = false" @touchstart.passive="paused = true" @touchend.passive="paused = false">
    <transition name="tk" mode="out-in"><span :key="current">{{ current }}</span></transition>
  </div>
</template>

<style scoped>
.ticker { position: absolute; top: 62px; left: 50%; transform: translateX(-50%); z-index: 1; max-width: min(560px, calc(100vw - 24px));
  padding: 5px 14px; border-radius: 14px; font-size: 12px; color: #dfe7ff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; pointer-events: auto;
  background: linear-gradient(160deg, rgba(20,26,60,0.6), rgba(8,11,28,0.7)); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  border: 1px solid rgba(150,180,255,0.22); box-shadow: 0 10px 30px rgba(0,0,0,0.35); }
.ticker span { display: inline-block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; vertical-align: bottom; }
.tk-enter-active, .tk-leave-active { transition: opacity .35s cubic-bezier(.2,.8,.3,1), transform .35s cubic-bezier(.2,.8,.3,1); }
@media (prefers-reduced-motion: reduce) { .tk-enter-active, .tk-leave-active { transition: none; } }
.ticker { cursor: pointer; }
.ticker:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
.tk-enter-from { opacity: 0; transform: translateY(6px); } .tk-leave-to { opacity: 0; transform: translateY(-6px); }
@media (max-width: 760px) { .ticker { top: auto; bottom: calc(var(--base-space, 0px) + 54px); font-size: 11px; max-width: calc(100vw - 90px); left: 12px; transform: none; transition: bottom .3s cubic-bezier(.2,.8,.3,1); } }
@media (min-width: 761px) and (min-height: 521px) { .ticker.incity { top: 116px; } }
@media (max-height: 520px) { .ticker { display: none; } }
</style>
