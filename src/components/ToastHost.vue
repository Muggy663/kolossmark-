<script setup lang="ts">
import { computed } from 'vue'
import { toasts } from '../toast'
// Auf kleinen Bildschirmen nur die zwei neuesten Hinweise – sonst verdecken sie die Karte
const small = window.innerWidth <= 760 || window.innerHeight <= 520
const shown = computed(() => toasts.slice(small ? -2 : -3))
</script>

<template>
  <div class="toasts">
    <TransitionGroup name="t">
      <div v-for="t in shown" :key="t.id" :class="['toast', t.kind]">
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
.toast strong { font-size: 14px; }
.toast span { opacity: 0.8; }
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
@keyframes pop { from { opacity: 0; transform: translateY(-16px) scale(0.85); } }
/* Handy quer: Das Fenster liegt rechts, Meldungen bleiben links */
@media (max-height: 520px) { .toasts { left: 8px; transform: none; width: min(300px, 46vw); } }
</style>
<style>
/* Großes Fenster auf dem Handy: Meldungen unten zeigen, damit sie die Tableiste (Bauen, Genom, Werft …) nicht verdecken */
@media (max-width: 760px) { body.km-tall .toasts { top: auto; bottom: 14px; } }
body.km-menu .toasts { opacity: 0; transition: opacity .25s; }
</style>
