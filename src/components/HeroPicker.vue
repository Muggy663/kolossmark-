<script setup lang="ts">
// Auswahl des begleitenden Kommandanten beim Flottenstart (Zielfenster, Expedition, Einsammeln).
import { watch } from 'vue'
import { HEROES, HERO_KEYS, heroLevel, heroEffect, isActiveHero, type HeroKey } from '../shared/heroes'
import { myHeroes, busyHeroes } from '../heroStore'
import PortraitImg from './PortraitImg.vue'

const model = defineModel<HeroKey | ''>({ default: '' })
// Unterwegs oder nicht mehr vorhanden: Auswahl zurücksetzen
watch([busyHeroes, myHeroes], () => { if (model.value && (busyHeroes.value.includes(model.value) || !isActiveHero(myHeroes.value[model.value]))) model.value = '' }, { deep: true })
const xp = (k: HeroKey) => myHeroes.value[k]?.xp ?? 0
</script>

<template>
  <div v-if="HERO_KEYS.some((k) => isActiveHero(myHeroes[k]))" class="heropick" role="group" :aria-label="$t('Kommandant')">
    <span class="hl">{{ $t('Kommandant') }}</span>
    <button type="button" :class="{ on: !model }" :aria-pressed="!model" @click="model = ''">{{ $t('Ohne') }}</button>
    <button v-for="k in HERO_KEYS.filter((x) => isActiveHero(myHeroes[x]))" :key="k" type="button" :class="{ on: model === k }" :aria-pressed="model === k" :style="{ '--hc': HEROES[k].color }"
      :disabled="busyHeroes.includes(k)" :title="busyHeroes.includes(k) ? $t('Schon mit einer Flotte unterwegs') : $t(heroEffect(k, heroLevel(xp(k))))" @click="model = k">
      <PortraitImg class="pav" :src="`/img/heroes/${k}.webp`" :name="HEROES[k].name" :size="20" round />{{ HEROES[k].name.split(' ')[0] }} <small>{{ heroLevel(xp(k)) }}</small>
    </button>
    <small v-if="model" class="heff">{{ $t(HEROES[model].role) }}: {{ $t(heroEffect(model, heroLevel(xp(model)))) }}</small>
  </div>
</template>

<style scoped>
.heropick { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; margin: 6px 0; }
.hl { font-size: 11px; color: var(--muted); margin-right: 2px; }
.heropick button { --hc: #9fb4ff; padding: 4px 9px !important; border-radius: 999px !important; font-size: 12px; }
.heropick button .pav { display: inline-block; vertical-align: middle; margin: -2px 5px -2px -4px; border: 0; box-shadow: 0 0 0 1px var(--hc); }
.heropick button small { opacity: 0.7; margin-left: 2px; }
.heropick button.on { color: #0a0a18 !important; background: var(--hc) !important; border-color: transparent !important; box-shadow: 0 0 12px color-mix(in srgb, var(--hc) 50%, transparent); }
.heff { flex-basis: 100%; font-size: 11.5px; color: var(--mint); }
</style>
