<script setup lang="ts">
// Schnellauswahl: Anteil vom Gesamtbestand (daheim + unterwegs), höchstens was daheim ist.
const props = defineProps<{ allLabel?: string }>()
const emit = defineEmits<{ pick: [share: number] }>()
const SHARES = [0.2, 0.4, 0.6, 0.8]
</script>

<template>
  <div class="pct" :title="$t('Anteil deiner gesamten Flotte – Schiffe unterwegs zählen mit, gewählt werden höchstens die daheim')">
    <button v-for="s in SHARES" :key="s" type="button" @click="emit('pick', s)">{{ s * 100 }} %</button>
    <button type="button" class="all" @click="emit('pick', 1)">{{ $t(props.allLabel ?? 'Alle') }}</button>
    <button type="button" class="none" :title="$t('Auswahl leeren')" @click="emit('pick', 0)">0</button>
  </div>
</template>

<style scoped>
.pct { display: flex; flex-wrap: wrap; gap: 4px; }
.pct button { font-size: 11px; padding: 3px 8px !important; border-radius: 8px; min-width: 40px; }
.pct .all { border-color: rgba(255,215,106,0.55) !important; color: var(--gold) !important; }
.pct .none { min-width: 28px; opacity: 0.7; }
</style>
