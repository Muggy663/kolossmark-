<script setup lang="ts">
import { computed, ref } from 'vue'
import { X } from 'lucide-vue-next'
import { wipeAnnounced, wipeCountdown, WIPE_TITLE, type WipeNotice } from '../shared/wipe'
// Ankündigung des geplanten Wipes: klein, schließbar (kommt am nächsten Tag und in der letzten Stunde wieder).
const props = defineProps<{ notice: WipeNotice | null; now: number }>()
const KEY = 'km-wipe-hide'
const dayKey = (t: number) => new Date(t + 3_600_000).toISOString().slice(0, 10)
const hiddenFor = ref((() => { try { return localStorage.getItem(KEY) ?? '' } catch { return '' } })())
const cd = computed(() => (props.notice ? wipeCountdown(props.notice.at, props.now) : null))
const lastHour = computed(() => !!cd.value && !cd.value.over && cd.value.d === 0 && cd.value.h === 0)
const show = computed(() => wipeAnnounced(props.notice, props.now) && (lastHour.value || hiddenFor.value !== dayKey(props.now)))
const left = computed(() => {
  const c = cd.value
  if (!c) return ''
  if (c.over) return 'Es geht gleich los …'
  if (c.d > 0) return `Noch ${c.d} T ${c.h} Std`
  if (c.h > 0) return `Noch ${c.h} Std ${c.m} Min`
  return `Noch ${c.m} Min`
})
function hide() {
  hiddenFor.value = dayKey(props.now)
  try { localStorage.setItem(KEY, hiddenFor.value) } catch { /* privat */ }
}
</script>
<template>
  <div v-if="show" class="wipe-banner" role="status">
    <p><b>{{ $t('Ein neues Zeitalter naht') }}</b> · {{ $tr(left) }}<br />
      {{ $t('Am 31.12. um 23:59 Uhr beginnt ein neues Zeitalter: Alle starten neu. Als Dank bekommst du den Titel Pionier.') }}</p>
    <button class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="hide"><X :size="14" /></button>
    <span hidden>{{ WIPE_TITLE }}</span>
  </div>
</template>
<style scoped>
.wipe-banner { position: fixed; z-index: 60; left: 50%; transform: translateX(-50%); top: calc(env(safe-area-inset-top, 0px) + 6px); width: min(94vw, 460px);
  display: flex; gap: 8px; align-items: flex-start; padding: 7px 10px; border-radius: 10px; font-size: 12px; line-height: 1.35;
  background: rgba(24, 18, 46, 0.94); border: 1px solid rgba(255, 210, 120, 0.55); color: #ffe9b8; box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45); }
.wipe-banner p { margin: 0; flex: 1; }
.wipe-banner .x { flex: none; background: transparent; border: 0; color: inherit; padding: 4px; min-width: 28px; min-height: 28px; display: grid; place-items: center; cursor: pointer; }
@media (max-height: 520px) { .wipe-banner { top: 4px; width: min(70vw, 460px); font-size: 11px; } }
</style>
