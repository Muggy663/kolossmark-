<script setup lang="ts">
// Paket k2: Abzeichen der Herde (freigeschaltete Erfolge) am Banner. Nur Anzeige.
import { computed } from 'vue'
import { Rocket, Sword, Flame, Skull, Landmark, Crown, Gem, Anchor, Star, Zap, Compass, Shield, Heart } from 'lucide-vue-next'
import { achUnlocked } from '../shared/k2herd'
import type { Herd } from '../shared/herds'

const props = withDefaults(defineProps<{ herd: Herd; max?: number; locked?: boolean }>(), { max: 6, locked: false })
const ICONS = { rocket: Rocket, sword: Sword, flame: Flame, skull: Skull, landmark: Landmark, crown: Crown, gem: Gem, anchor: Anchor, star: Star, zap: Zap, compass: Compass, shield: Shield, heart: Heart } as const
const iconOf = (n: string) => ICONS[n as keyof typeof ICONS] ?? Star
const list = computed(() => achUnlocked(props.herd).sort((a, b) => (props.herd.k2?.ach?.[b.key] ?? 0) - (props.herd.k2?.ach?.[a.key] ?? 0)))
const shown = computed(() => list.value.slice(0, props.max))
</script>

<template>
  <span v-if="shown.length" class="k2b" role="list" :aria-label="$t('Abzeichen der Herde')">
    <span v-for="a in shown" :key="a.key" class="bd" role="listitem" :title="$t(a.name)"><component :is="iconOf(a.icon)" :size="13" /></span>
    <span v-if="list.length > shown.length" class="more">+{{ list.length - shown.length }}</span>
  </span>
</template>

<style scoped>
.k2b { display: inline-flex; align-items: center; gap: 3px; vertical-align: middle; }
.bd { display: inline-grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; color: var(--gold); background: radial-gradient(circle at 35% 30%, rgba(255,215,106,0.28), rgba(255,215,106,0.06)); border: 1px solid rgba(255,215,106,0.4); }
.more { font-size: 11px; color: var(--muted); }
</style>
