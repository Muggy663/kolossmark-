<script setup lang="ts">
// Ein Ausrüstungsstück als Bild mit Seltenheits-Rahmen und Stufenplakette.
import { TIER_COLORS, TIER_NAMES, SLOT_DEF, type GearSlot } from '../shared/gear'
import { gearImg } from '../gearActions'

defineProps<{ gslot: GearSlot; tier: number; lv?: number; size?: number; empty?: boolean; on?: boolean }>()
</script>

<template>
  <span class="gi" :class="{ empty, on }" :style="{ '--tc': TIER_COLORS[tier], '--sz': (size ?? 56) + 'px' }" :title="$t(SLOT_DEF[gslot].name) + (empty ? '' : ' · ' + $t(TIER_NAMES[tier]))">
    <img :src="gearImg(gslot, tier)" :alt="$t(SLOT_DEF[gslot].name) + (empty ? '' : ', ' + $t(TIER_NAMES[tier]) + (lv !== undefined ? ', ' + $t(`Stufe ${lv}`) : ''))" loading="lazy" draggable="false" />
    <small v-if="!empty && lv !== undefined" class="glv">{{ lv }}</small>
  </span>
</template>

<style scoped>
.gi { position: relative; display: inline-block; width: var(--sz); height: var(--sz); border-radius: 22%; flex: none; }
.gi img { width: 100%; height: 100%; display: block; border-radius: 22%; object-fit: cover; }
.gi.empty img { filter: grayscale(1) brightness(0.45); opacity: 0.45; }
.gi:not(.empty) { box-shadow: 0 0 10px color-mix(in srgb, var(--tc) 35%, transparent); }
.gi.on { box-shadow: 0 0 0 2px var(--tc), 0 0 16px color-mix(in srgb, var(--tc) 60%, transparent); }
.glv { position: absolute; right: -3px; top: -3px; min-width: 18px; height: 18px; padding: 0 3px; box-sizing: border-box; border-radius: 9px; display: grid; place-items: center; font-size: 10.5px; font-weight: 800; color: #0a0a18; background: var(--tc); }
</style>
