<script setup lang="ts">
// Eine Zeile mit den Kennzahlen einer Flotte: Schiffe, Angriff, Hülle, Laderaum, Tempo.
import { computed } from 'vue'
import { statsOf } from '../fleetStats'
import { fmt } from '../format'
import { UNITS, SHIP_KEYS } from '../shared/units'

const props = defineProps<{ ships: Partial<Record<string, number>>; mult?: number }>()
const s = computed(() => statsOf(props.ships))
const speed = computed(() => Math.round(s.value.speed * (props.mult ?? 1)))
/** Langsamstes Schiff, falls es die Flotte spürbar bremst (mindestens 30 % langsamer als das schnellste). */
const slow = computed(() => {
  const spd = (k: (typeof SHIP_KEYS)[number]) => UNITS[k].speed ?? 0
  const have = SHIP_KEYS.filter((k) => (props.ships[k] ?? 0) > 0 && spd(k) > 0)
  if (have.length < 2) return null
  const lo = have.reduce((a, k) => (spd(k) < spd(a) ? k : a))
  const hi = Math.max(...have.map(spd))
  return hi / spd(lo) >= 1.3 ? lo : null
})
</script>

<template>
  <p v-if="s.count" class="fstats" role="group" :aria-label="$t('Flottenübersicht')">
    <span :title="$t('Anzahl der Schiffe')"><b>{{ fmt(s.count) }}</b> {{ $t('Schiffe') }}</span>
    <span :title="$t('Summe des Angriffswerts')">{{ $t('Angriff') }} <b>{{ fmt(s.attack) }}</b></span>
    <span :title="$t('Summe von Hülle und Schild')">{{ $t('Hülle') }} <b>{{ fmt(s.hull) }}</b></span>
    <span v-if="s.cargo" :title="$t('Laderaum für Beute')">{{ $t('Laderaum') }} <b>{{ fmt(s.cargo) }}</b></span>
    <span v-if="speed" :title="$t('Tempo des langsamsten Schiffs')">{{ $t('Tempo') }} <b>{{ fmt(speed) }}</b> {{ $t('E/h') }}</span>
    <span v-if="slow" class="slow" :title="$t('Ohne dieses Schiff wäre die Flotte schneller.')">{{ $t(`gebremst von ${$t(UNITS[slow].name)}`) }}</span>
  </p>
</template>

<style scoped>
.fstats { margin: 0; display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 11.5px; color: var(--muted); padding: 5px 8px; border-radius: 10px; background: rgba(120,160,255,0.07); border: 1px solid rgba(120,160,255,0.16); }
.fstats .slow { color: #ffd76a; }
.fstats b { color: var(--text); font-variant-numeric: tabular-nums; }
</style>
