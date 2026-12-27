<script setup lang="ts">
// Freiwillige Spende über PayPal: bringt im Spiel keinen Vorteil (kein Pay-to-win).
import { Coffee } from 'lucide-vue-next'
import { DONATE_URL } from '../legal'
defineProps<{ compact?: boolean }>()
</script>

<template>
  <a class="donate" :class="{ compact }" :href="DONATE_URL" target="_blank" rel="noopener noreferrer" :aria-label="$t('Spendier mir einen Kaffee (öffnet PayPal in neuem Tab)')"
    :title="$t('Freiwillige Spende über PayPal. Kolossmark bleibt kostenlos, eine Spende bringt im Spiel keinen Vorteil.')">
    <Coffee :size="compact ? 14 : 15" /><span>{{ $t('Spendier mir einen Kaffee') }}</span>
  </a>
</template>

<style scoped>
.donate { display: inline-flex; align-items: center; gap: 7px; padding: 6px 14px; border-radius: 999px; font: 600 12.5px var(--font); color: #ffe3b0; text-decoration: none;
  border: 1px solid rgba(255,199,102,0.45); background: linear-gradient(120deg, rgba(120,70,20,0.35), rgba(60,30,10,0.35));
  transition: border-color .25s cubic-bezier(.2,.8,.3,1), box-shadow .25s cubic-bezier(.2,.8,.3,1), transform .25s cubic-bezier(.2,.8,.3,1); }
.donate:hover, .donate:focus-visible { border-color: rgba(255,215,106,0.85); box-shadow: 0 0 16px rgba(255,199,102,0.3); transform: translateY(-1px); outline: none; }
.donate.compact { padding: 4px 11px; font-size: 12px; }
</style>
