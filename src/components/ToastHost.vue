<script setup lang="ts">
import { toasts } from '../toast'
</script>

<template>
  <div class="toasts">
    <TransitionGroup name="t">
      <div v-for="t in toasts" :key="t.id" :class="['toast', t.kind]">
        <div class="shine" />
        <strong>{{ t.title }}</strong>
        <span v-if="t.text">{{ t.text }}</span>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toasts { position: fixed; top: 70px; left: 50%; transform: translateX(-50%); z-index: 30; display: grid; gap: 8px; pointer-events: none; width: min(380px, 92vw); }
.toast { position: relative; overflow: hidden; padding: 10px 14px; border-radius: 10px; font: 13px var(--font); color: #fff;
  background: rgba(12,18,40,0.92); border: 1px solid #3a4a8a; box-shadow: 0 6px 30px rgba(0,0,0,0.5); display: grid; gap: 2px; backdrop-filter: blur(6px); }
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
@keyframes pop { from { opacity: 0; transform: translateY(-16px) scale(0.85); } }
</style>
