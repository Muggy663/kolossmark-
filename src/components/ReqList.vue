<script setup lang="ts">
// Checkliste der Voraussetzungen: „Benötigt: Frachtgewölbe 3 ✓, Tiefbohrung 1 ✗“. Fehlendes lässt sich antippen und springt zum Eintrag.
import type { ReqCheck } from '../shared/requirements'
defineProps<{ checks: ReqCheck[]; jumpable?: boolean }>()
defineEmits<{ jump: [q: ReqCheck] }>()
</script>

<template>
  <p v-if="checks.length" class="reqlist">
    <span class="rl-h">{{ $t('Benötigt:') }}</span>
    <template v-for="q in checks" :key="q.key">
      <span v-if="!q.ok && jumpable" class="rq bad link" role="link" tabindex="0" :title="$t('Zum fehlenden Eintrag springen')" @click.stop="$emit('jump', q)" @keydown.enter.stop="$emit('jump', q)">{{ q.kind === 'gene' ? '🧬' : '🔒' }} {{ $t(q.name) }} {{ q.level }} ✗ <small>({{ q.have }})</small></span>
      <span v-else :class="['rq', q.ok ? 'ok' : 'bad']">{{ q.kind === 'gene' ? '🧬' : '' }} {{ $t(q.name) }} {{ q.level }} {{ q.ok ? '✓' : '✗' }}<small v-if="!q.ok"> ({{ q.have }})</small></span>
    </template>
  </p>
</template>

<style scoped>
.reqlist { display: flex; flex-wrap: wrap; align-items: baseline; gap: 3px 8px; margin: 0 0 6px; font-size: 11px; color: #ffb38a; }
.rl-h { color: var(--muted, #9aa6d4); }
.rq.ok { color: var(--mint, #7dffb0); }
.rq.bad { color: #ffb38a; }
.rq.link { cursor: pointer; text-decoration: underline dotted; text-underline-offset: 2px; }
.rq.link:hover, .rq.link:focus-visible { color: #fff; outline: none; }
.rq small { opacity: 0.7; }
</style>
