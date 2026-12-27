<script setup lang="ts">
import { Globe } from 'lucide-vue-next'
import { LANGS, lang, setLang, type Lang } from '../i18n'

defineProps<{ compact?: boolean }>()
const pick = (l: Lang) => { if (l !== lang.value) void setLang(l) }
</script>

<template>
  <div :class="['langpick', { compact }]" role="group" :aria-label="$t('Sprache')" @click.stop>
    <Globe :size="15" class="gl" aria-hidden="true" />
    <button v-for="l in LANGS" :key="l.key" type="button" :class="{ on: lang === l.key }" :title="l.label" :lang="l.key" :aria-label="l.label" :aria-pressed="lang === l.key" @click="pick(l.key)">
      {{ compact ? l.short : l.label }}
    </button>
  </div>
</template>

<style scoped>
.langpick { display: flex; align-items: center; gap: 3px; padding: 3px; border-radius: 12px; border: 1px solid var(--line); background: rgba(10,14,34,0.55); }
.gl { margin: 0 3px 0 5px; color: var(--cyan); flex: none; }
.langpick button { flex: 1; min-width: 0; padding: 5px 8px; border-radius: 9px; font-size: 12px; font-weight: 600; border: 1px solid transparent; background: transparent; color: var(--muted); white-space: nowrap;
  transition: background .25s cubic-bezier(.2,.8,.3,1), color .25s cubic-bezier(.2,.8,.3,1); }
.langpick button:hover { color: var(--text); }
.langpick button.on { color: #fff; border-color: rgba(127,227,255,0.45); background: linear-gradient(100deg, rgba(127,227,255,0.22), rgba(169,155,255,0.22)); }
.langpick.compact button { padding: 4px 7px; font-size: 11.5px; }
</style>
