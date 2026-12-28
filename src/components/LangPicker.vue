<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { Globe, ChevronDown, Check } from 'lucide-vue-next'
import { LANGS, lang, setLang, type Lang } from '../i18n'

// menu: kleines Globus-Menü (Startseite). Ohne menu: die Knopfreihe wie bisher (Einstellungen).
const props = defineProps<{ compact?: boolean; menu?: boolean }>()
const open = ref(false)
const root = ref<HTMLElement | null>(null)
const pick = (l: Lang) => { if (l !== lang.value) void setLang(l); open.value = false }
const away = (e: Event) => { if (root.value && !root.value.contains(e.target as Node)) open.value = false }
const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') open.value = false }
watch(open, (o) => {
  if (o) { document.addEventListener('pointerdown', away); document.addEventListener('keydown', esc) }
  else { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) }
})
onBeforeUnmount(() => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc) })
const cur = () => LANGS.find((l) => l.key === lang.value)
</script>

<template>
  <div v-if="props.menu" ref="root" class="langmenu" @click.stop>
    <button type="button" class="lm-btn" :aria-label="$t('Sprache')" :aria-expanded="open" aria-haspopup="true" @click="open = !open">
      <Globe :size="16" aria-hidden="true" /><span class="lm-cur">{{ cur()?.short }}</span><ChevronDown :size="14" class="lm-chev" aria-hidden="true" />
    </button>
    <div v-if="open" class="lm-pop" role="group" :aria-label="$t('Sprache')">
      <button v-for="l in LANGS" :key="l.key" type="button" :class="{ on: lang === l.key }" :lang="l.key" :aria-pressed="lang === l.key" @click="pick(l.key)">
        <span>{{ l.label }}</span><Check v-if="lang === l.key" :size="15" aria-hidden="true" />
      </button>
    </div>
  </div>
  <div v-else :class="['langpick', { compact }]" role="group" :aria-label="$t('Sprache')" @click.stop>
    <Globe :size="15" class="gl" aria-hidden="true" />
    <button v-for="l in LANGS" :key="l.key" type="button" :class="{ on: lang === l.key }" :title="l.label" :lang="l.key" :aria-label="l.label" :aria-pressed="lang === l.key" @click="pick(l.key)">
      {{ compact ? l.short : l.label }}
    </button>
  </div>
</template>

<style scoped>
.langpick { display: flex; flex-wrap: wrap; align-items: center; gap: 3px; padding: 3px; border-radius: 12px; border: 1px solid var(--line); background: rgba(10,14,34,0.55); }
.gl { margin: 0 3px 0 5px; color: var(--cyan); flex: none; }
.langpick button { flex: 1 1 auto; min-width: 0; padding: 5px 8px; border-radius: 9px; font-size: 12px; font-weight: 600; border: 1px solid transparent; background: transparent; color: var(--muted); white-space: nowrap;
  transition: background .25s cubic-bezier(.2,.8,.3,1), color .25s cubic-bezier(.2,.8,.3,1); }
.langpick button:hover { color: var(--text); }
.langpick button.on { color: #fff; border-color: rgba(127,227,255,0.45); background: linear-gradient(100deg, rgba(127,227,255,0.22), rgba(169,155,255,0.22)); }
.langpick.compact button { padding: 4px 7px; font-size: 11.5px; }

/* Globus-Menü */
.langmenu { position: relative; }
.lm-btn { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 11px !important; border-radius: 12px !important; font-size: 12.5px; font-weight: 700; letter-spacing: 0.5px; color: #e3eaff;
  background: rgba(20,26,60,0.55) !important; border: 1px solid var(--line-strong) !important; backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
.lm-btn svg:first-child { color: var(--cyan); }
.lm-chev { opacity: 0.7; transition: transform .25s cubic-bezier(.2,.8,.3,1); }
.lm-btn[aria-expanded=true] .lm-chev { transform: rotate(180deg); }
.lm-pop { position: absolute; right: 0; top: calc(100% + 8px); z-index: 20; min-width: 170px; display: grid; gap: 2px; padding: 6px; border-radius: 16px;
  background: linear-gradient(160deg, rgba(22,28,64,0.95), rgba(8,11,28,0.97)); border: 1px solid var(--line-strong); box-shadow: 0 18px 50px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.08);
  backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px); animation: lmin .2s cubic-bezier(.2,.8,.3,1) both; }
.lm-pop button { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 44px; padding: 0 12px !important; border-radius: 11px !important; font-size: 14px; font-weight: 600; text-align: left;
  color: var(--text); background: transparent !important; border: 1px solid transparent !important; box-shadow: none !important; }
.lm-pop button:hover { background: rgba(127,227,255,0.1) !important; }
.lm-pop button.on { color: #fff; border-color: rgba(127,227,255,0.4) !important; background: linear-gradient(100deg, rgba(127,227,255,0.18), rgba(169,155,255,0.18)) !important; }
.lm-pop button.on svg { color: var(--mint); }
@keyframes lmin { from { opacity: 0; transform: translateY(-6px) scale(0.97); } }
@media (prefers-reduced-motion: reduce) { .lm-pop { animation: none; } }
</style>
