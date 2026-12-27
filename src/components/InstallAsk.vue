<script setup lang="ts">
// Einmaliger Hinweis auf dem Handy: Kolossmark als App auf den Startbildschirm legen.
// Android: echter Installieren-Knopf. iPhone: kurze Anleitung über „Teilen“ (dort klappen Benachrichtigungen nur in der App).
import { Smartphone, Share, SquarePlus, Zap, Bell } from 'lucide-vue-next'
import { onMounted, ref } from 'vue'
import { useEscClose } from '../escClose'
const props = defineProps<{ mode: 'prompt' | 'ios' }>()
const emit = defineEmits<{ install: []; later: [] }>()
useEscClose(() => emit('later'))
const primary = ref<HTMLButtonElement | null>(null)
onMounted(() => primary.value?.focus({ preventScroll: true }))
</script>

<template>
  <div class="overlay" @click.self="emit('later')">
    <div class="modal ask install" role="dialog" aria-modal="true" aria-labelledby="inst-h">
      <div class="ico"><Smartphone :size="22" /></div>
      <h2 id="inst-h">{{ $t('Kolossmark als App') }}</h2>
      <p class="lead">{{ $t('Leg deinen Koloss auf den Startbildschirm. Dann ist er mit einem Tipp da, ohne Browserleiste.') }}</p>
      <ul v-if="props.mode === 'ios'">
        <li><Share :size="16" /> <span v-html="$tr('Tippe unten in Safari auf <b>Teilen</b>.')" /></li>
        <li><SquarePlus :size="16" /> <span v-html="$tr('Wähle <b>Zum Home-Bildschirm</b>.')" /></li>
        <li><Bell :size="16" /> {{ $t('Nur so kann dich dein Koloss auf dem iPhone rufen.') }}</li>
      </ul>
      <ul v-else>
        <li><Zap :size="16" /> {{ $t('startet schneller und im Vollbild') }}</li>
        <li><Bell :size="16" /> {{ $t('Benachrichtigungen kommen zuverlässiger an') }}</li>
      </ul>
      <p class="small">{{ $t('Kostenlos, kein App-Store, braucht kaum Speicher.') }}</p>
      <div class="acts">
        <button ref="primary" @click="emit('later')">{{ props.mode === 'ios' ? $t('Verstanden') : $t('Später') }}</button>
        <button v-if="props.mode === 'prompt'" class="primary" @click="emit('install')">{{ $t('Installieren') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.overlay { position: fixed; inset: 0; background: rgba(2,4,14,0.62); backdrop-filter: blur(6px); z-index: 25; display: flex; align-items: center; justify-content: center; padding: 10px; }
.modal { position: relative; width: min(400px, 100%); max-height: 100%; overflow-y: auto; box-sizing: border-box; padding: 22px 20px 18px; border-radius: 20px; color: var(--text);
  background: linear-gradient(160deg, rgba(20,28,64,0.92), rgba(8,10,26,0.95)); border: 1px solid var(--line-strong); box-shadow: 0 30px 80px rgba(0,0,0,0.6);
  animation: rise .35s cubic-bezier(.2,.8,.3,1); }
@keyframes rise { from { transform: translateY(14px); opacity: 0; } to { transform: none; opacity: 1; } }
.ico { width: 44px; height: 44px; border-radius: 14px; display: grid; place-items: center; margin-bottom: 10px; color: #06081a;
  background: linear-gradient(135deg, #7dffb0, #7fe3ff 55%, #a99bff); box-shadow: 0 0 24px rgba(127,227,255,0.45); }
h2 { margin: 0 0 8px; font-size: 18px; }
.lead { margin: 0 0 10px; font-size: 13.5px; line-height: 1.5; color: #cfd8f5; }
ul { list-style: none; margin: 0 0 12px; padding: 0; display: grid; gap: 7px; }
li { display: flex; gap: 9px; align-items: center; font-size: 13px; padding: 8px 11px; border-radius: 12px; border: 1px solid var(--line); background: rgba(255,255,255,0.03); }
li svg { flex: none; color: var(--mint); }
.small { margin: 0 0 14px; font-size: 11.5px; color: var(--muted); }
.acts { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.acts button { padding: 8px 16px; }
@media (max-height: 520px) {
  .modal { width: min(560px, 100%); padding: 14px 16px; }
  .ico { display: none; }
}
</style>
