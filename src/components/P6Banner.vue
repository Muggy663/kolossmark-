<script setup lang="ts">
// Herden-Banner aus Bausteinen: zwei Farben, ein Symbol, ein Muster. Nur Anzeige (keine Lesezugriffe).
import { computed } from 'vue'
import { Crown, Shield, Sword, Star, Flame, Anchor, Fish, Rocket, Moon, Sun, Skull, Heart, Zap, Leaf, Gem, Compass } from 'lucide-vue-next'
import { BANNER_COLORS, bannerOf } from '../shared/p6herd'

const props = withDefaults(defineProps<{ banner?: unknown; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }>(), { size: 'sm', label: '' })
const ICONS = { crown: Crown, shield: Shield, sword: Sword, star: Star, flame: Flame, anchor: Anchor, fish: Fish, rocket: Rocket, moon: Moon, sun: Sun, skull: Skull, heart: Heart, zap: Zap, leaf: Leaf, gem: Gem, compass: Compass } as const
const b = computed(() => bannerOf(props.banner))
const icon = computed(() => ICONS[b.value.i as keyof typeof ICONS] ?? Shield)
const px = computed(() => ({ xs: 11, sm: 14, md: 22, lg: 38 }[props.size]))
const c1 = computed(() => BANNER_COLORS[b.value.c])
const c2 = computed(() => BANNER_COLORS[b.value.c2])
// Muster als Overlay über dem Verlauf
const STAR_SVG = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16'%3E%3Cpath d='M8 1.5l1.6 3.9 4.2.3-3.2 2.7 1 4.1L8 10.3 4.4 12.5l1-4.1L2.2 5.7l4.2-.3z' fill='white' fill-opacity='.28'/%3E%3C/svg%3E\")"
const overlay = computed(() => b.value.p === 'stripes' ? 'repeating-linear-gradient(135deg, rgba(255,255,255,.2) 0 22%, transparent 22% 44%)'
  : b.value.p === 'rings' ? 'repeating-radial-gradient(circle at 50% 38%, rgba(255,255,255,.22) 0 8%, transparent 8% 18%)'
    : b.value.p === 'stars' ? STAR_SVG : 'none')
const bs = computed(() => b.value.p === 'stars' ? (props.size === 'lg' ? '16px 16px' : props.size === 'md' ? '12px 12px' : '8px 8px') : '100% 100%')
const style = computed(() => ({ '--b1': c1.value, '--b2': c2.value, '--ov': overlay.value, '--bs': bs.value }))
</script>

<template>
  <span :class="['p6b', size]" :style="style" role="img" :aria-label="label || $t('Herdenbanner')">
    <i class="ov" aria-hidden="true" />
    <component :is="icon" :size="px" :stroke-width="2.2" class="ic" aria-hidden="true" />
  </span>
</template>

<style scoped>
.p6b { position: relative; display: inline-grid; place-items: center; flex: none; vertical-align: middle; color: #fff; overflow: hidden;
  background: linear-gradient(160deg, var(--b1), var(--b2)); box-shadow: inset 0 1px 0 rgba(255,255,255,0.35), 0 4px 14px rgba(0,0,0,0.35);
  clip-path: polygon(0 0, 100% 0, 100% 80%, 50% 100%, 0 80%); }
.p6b.xs { width: 14px; height: 17px; }
.p6b.sm { width: 22px; height: 28px; }
.p6b.md { width: 36px; height: 46px; }
.p6b.lg { width: 64px; height: 80px; }
.ov { position: absolute; inset: 0; background: var(--ov); background-size: var(--bs); }
.ic { position: relative; margin-top: -12%; filter: drop-shadow(0 1px 2px rgba(0,0,0,0.55)); }
</style>
