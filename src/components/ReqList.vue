<script setup lang="ts">
// Checkliste der Voraussetzungen: „Benötigt: Frachtgewölbe 3 ✓, Tiefbohrung 1 ✗“. Fehlendes lässt sich antippen und springt zum Eintrag.
// v0.101: jede Bedingung als eigene Marke (grün erfüllt, orange fehlt), Fehlendes mit großer Tippfläche, Leertaste und Eingabe springen.
import type { ReqCheck } from '../shared/requirements'
defineProps<{ checks: ReqCheck[]; jumpable?: boolean }>()
defineEmits<{ jump: [q: ReqCheck] }>()
</script>
<template>
  <p v-if="checks.length" class="reqlist">
    <span class="rl-h">{{ $t('Benötigt:') }}</span>
    <template v-for="q in checks" :key="q.key">
      <span v-if="!q.ok && jumpable" class="rq bad link" role="link" tabindex="0" :title="$t('Zum fehlenden Eintrag springen')" @click.stop="$emit('jump', q)" @keydown.enter.stop="$emit('jump', q)" @keydown.space.prevent.stop="$emit('jump', q)">{{ q.kind === 'gene' ? '🧬' : '🔒' }} {{ $t(q.name) }} {{ q.level }} ✗ <small>({{ q.have }})</small></span>
      <span v-else :class="['rq', q.ok ? 'ok' : 'bad']">{{ q.kind === 'gene' ? '🧬' : '' }} {{ $t(q.name) }} {{ q.level }} {{ q.ok ? '✓' : '✗' }}<small v-if="!q.ok"> ({{ q.have }})</small></span>
    </template>
  </p>
</template>
<style scoped>
.reqlist { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin: 0 0 6px; font-size: 11px; color: #ffb38a; }
.rl-h { color: var(--muted, #9aa6d4); }
.rq { padding: 1px 8px; border-radius: 999px; border: 1px solid rgba(255,179,138,0.35); background: rgba(255,179,138,0.08); font-variant-numeric: tabular-nums; }
.rq.ok { color: var(--mint, #7dffb0); border-color: rgba(125,255,176,0.35); background: rgba(125,255,176,0.08); }
.rq.bad { color: #ffb38a; }
.rq.link { cursor: pointer; border-style: dashed; }
.rq.link:hover, .rq.link:focus-visible { color: #fff; border-color: rgba(255,255,255,0.6); outline: none; }
.rq small { opacity: 0.7; }
@media (pointer: coarse) { .rq.link { padding: 5px 10px; } .reqlist { gap: 6px; } }
</style>
