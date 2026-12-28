<script setup lang="ts">
// Paket k2: Zeile mit dem Aushang einer Herde in der Herdensuche (nur Anzeige).
import { K2_ACT_NAME, K2_GOAL_NAME } from '../shared/k2herd'
import type { Herd } from '../shared/herds'
defineProps<{ herd: Herd }>()
</script>

<template>
  <p v-if="herd.k2?.recruit?.on" class="k2line">
    <b>{{ $t('Sucht:') }}</b> {{ $t(K2_GOAL_NAME[herd.k2.recruit.goal]) }} · {{ $t(K2_ACT_NAME[herd.k2.recruit.act]) }}<template v-if="herd.k2.recruit.text"> · {{ herd.k2.recruit.text }}</template>
  </p>
</template>

<style scoped>
.k2line { margin: 3px 0 6px; font-size: 12px; color: var(--gold); overflow-wrap: anywhere; }
</style>
