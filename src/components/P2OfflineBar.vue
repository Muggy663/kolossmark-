<script setup lang="ts">
// Schmale Leiste oben, solange das Gerät offline ist (v0.105, Paket p2).
import { WifiOff } from 'lucide-vue-next'
import { online, pending } from '../p2offline'
</script>

<template>
  <transition name="p2off">
    <div v-if="!online" class="p2off" role="status" aria-live="polite">
      <WifiOff :size="14" />
      <span v-if="pending > 0">{{ pending === 1 ? $t('Offline – 1 Aktion wartet') : $t(`Offline – ${pending} Aktionen warten`) }}</span>
      <span v-else>{{ $t('Offline – Aktionen sind gerade nicht möglich') }}</span>
    </div>
  </transition>
</template>

<style scoped>
.p2off { position: fixed; z-index: 900; left: 50%; top: max(8px, env(safe-area-inset-top)); transform: translateX(-50%); display: inline-flex; align-items: center; gap: 7px;
  max-width: calc(100vw - 20px); padding: 6px 14px; border-radius: 999px; font-size: 12px; font-weight: 600; color: #ffe2b0; pointer-events: none;
  background: linear-gradient(160deg, rgba(60,40,14,0.9), rgba(28,18,8,0.92)); border: 1px solid rgba(255,190,110,0.45);
  box-shadow: 0 10px 28px rgba(0,0,0,0.45); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); }
.p2off-enter-active, .p2off-leave-active { transition: opacity .25s cubic-bezier(.2,.8,.3,1), transform .25s cubic-bezier(.2,.8,.3,1); }
.p2off-enter-from, .p2off-leave-to { opacity: 0; transform: translateX(-50%) translateY(-8px); }
</style>
