<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { toasts, dismissToast } from '../toast'
// Auf kleinen Bildschirmen nur die zwei neuesten Hinweise – sonst verdecken sie die Karte
const small = window.innerWidth <= 760 || window.innerHeight <= 520
const shown = computed(() => toasts.slice(small ? -2 : -3))
// Offline-Hinweis: bleibt sichtbar, bis die Verbindung zurück ist
const online = ref(navigator.onLine)
const setOn = () => { online.value = true }
const setOff = () => { online.value = false }
onMounted(() => { window.addEventListener('online', setOn); window.addEventListener('offline', setOff) })
onBeforeUnmount(() => { window.removeEventListener('online', setOn); window.removeEventListener('offline', setOff) })
</script>

<template>
  <div v-if="!online" class="offline" role="status">{{ $t('Keine Verbindung. Dein Spielstand wird nachgeladen, sobald du wieder online bist.') }}</div>
  <div class="toasts" role="status" aria-live="polite">
    <TransitionGroup name="t">
      <div v-for="t in shown" :key="t.id" :class="['toast', t.kind]" :role="t.kind === 'warn' ? 'alert' : undefined" :title="$t('Antippen zum Schließen')" @click="dismissToast(t.id)">
        <div class="shine" />
        <strong>{{ t.title }}</strong>
        <span v-if="t.text">{{ t.text }}</span>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts { position: fixed; bottom: 96px; left: 50%; transform: translateX(-50%); z-index: 30; display: grid; gap: 8px; pointer-events: none; width: min(380px, 92vw); }
.toast { position: relative; overflow: hidden; padding: 10px 14px; border-radius: 16px; font: 13px var(--font); color: #fff;
  background: linear-gradient(160deg, rgba(20,26,60,0.82), rgba(8,11,28,0.9)); border: 1px solid rgba(150,180,255,0.28); box-shadow: 0 18px 50px rgba(0,0,0,0.45); display: grid; gap: 2px;
  backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5); }
.toast { pointer-events: auto; cursor: pointer; background-color: rgba(8,11,28,0.94); }
.toast.epic, .toast.warn { background-color: rgba(12,18,40,0.95); }
.toast strong { font-size: 14px; }
.toast span { opacity: 0.8; overflow-wrap: anywhere; }
.success { border-color: #7dffb0; box-shadow: 0 0 24px rgba(125,255,176,0.3); }
.success strong { color: #7dffb0; }
.warn { border-color: #ff6a6a; }
.warn strong { color: #ff8a8a; }
.epic { border-color: #ffd76a; box-shadow: 0 0 34px rgba(255,215,106,0.45); background: linear-gradient(135deg, rgba(60,40,5,0.95), rgba(12,18,40,0.95)); }
.epic strong { color: #ffd76a; font-size: 16px; letter-spacing: 1px; }
.shine { position: absolute; inset: 0; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,0.18) 50%, transparent 70%);
  transform: translateX(-100%); animation: shine 1.4s ease-out 0.2s; }
@keyframes shine { to { transform: translateX(100%); } }
.t-enter-active { animation: pop 0.45s cubic-bezier(.2,1.4,.4,1); }
.t-leave-active { transition: all 0.35s; }
.t-leave-to { opacity: 0; transform: translateY(-10px); }
@media (max-width: 760px), (max-height: 520px) {
  .toasts { bottom: auto; top: calc(58px + var(--bar2, 0px)); gap: 6px; }
  .toast { padding: 7px 11px; font-size: 12px; border-radius: 14px; }
  .toast strong { font-size: 13px; } .epic strong { font-size: 14px; letter-spacing: 0.5px; }
  .toast span { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
}
/* Neu (verb2): Offline-Pille, Notch-Abstand, weniger Bewegung */
.offline { position: fixed; top: calc(8px + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); z-index: 31; max-width: min(420px, calc(100vw - 24px)); padding: 6px 14px; border-radius: 14px; font: 12px var(--font); color: #ffd9de; text-align: center;
  background: linear-gradient(160deg, rgba(70,16,28,0.9), rgba(20,8,16,0.92)); border: 1px solid rgba(255,107,129,0.55); box-shadow: 0 10px 30px rgba(0,0,0,0.4); pointer-events: none; }
@media (prefers-reduced-motion: reduce) { .t-enter-active { animation: none; } .shine { animation: none; display: none; } }
@keyframes pop { from { opacity: 0; transform: translateY(-16px) scale(0.85); } }
/* Handy quer: Das Fenster liegt rechts, Meldungen bleiben links */
@media (max-height: 520px) { .toasts { left: max(8px, env(safe-area-inset-left)); transform: none; width: min(300px, 46vw); } }
</style>
<style>
/* Großes Fenster auf dem Handy: Meldungen unten zeigen, damit sie die Tableiste (Bauen, Genom, Werft …) nicht verdecken */
@media (max-width: 760px) { body.km-tall .toasts { top: auto; bottom: 14px; } }
body.km-menu .toasts { opacity: 0; transition: opacity .25s; }
</style>
