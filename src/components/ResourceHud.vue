<script setup lang="ts">
// Rohstoffleiste oben unter der Kopfleiste (Stadt und Galaxie). Rot, wenn das Lager voll ist.
import { RESOURCE_KEYS, capacity, type PlayerState } from '../shared/economy'
import { RES_LABEL, fmt } from '../format'

defineProps<{ live: PlayerState }>()
</script>

<template>
  <div class="hudres">
    <span v-for="k in RESOURCE_KEYS" :key="k" :class="['rp', k, { full: live.res[k] >= capacity(live.buildings.lager) }]"><b>{{ fmt(live.res[k]) }}</b><small>{{ $t(RES_LABEL[k]) }}</small></span>
    <span class="rp chronit"><b>⧗ {{ live.chronit }}</b><small>{{ $t('Chronit') }}</small></span>
  </div>
</template>

<style scoped>
.hudres { position: absolute; top: 66px; left: 50%; transform: translateX(-50%); display: flex; gap: 6px; z-index: 2; pointer-events: none; }
.rp { display: grid; justify-items: center; line-height: 1.1; padding: 5px 11px; border-radius: 14px; min-width: 64px;
  background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); border: 1px solid var(--line); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
.rp b { font-size: 13px; font-variant-numeric: tabular-nums; } .rp small { font-size: 9.5px; color: var(--muted); letter-spacing: 0.6px; text-transform: uppercase; }
.rp.erz b { color: #ffc58a; } .rp.kristall b { color: #9fe8ff; } .rp.plasma b { color: #ffa8e8; } .rp.chronit b { color: #c9b6ff; }
.rp.full { border-color: rgba(255,107,129,0.55); } .rp.full b { color: #ff6b81; }
/* Desktop: Basisfenster links lässt Platz */
@media (min-width: 761px) and (min-height: 521px) { .hudres { left: calc(50% + 170px); } }
@media (max-width: 760px) { .hudres { top: calc(58px + var(--bar2, 0px)); gap: 4px; } .rp { min-width: 0; padding: 4px 8px; } .rp b { font-size: 12px; } }
@media (max-height: 520px) { .hudres { top: 48px; left: auto; right: 12px; transform: none; } }
</style>
