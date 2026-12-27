<script setup lang="ts">
// Checkliste der Voraussetzungen: „Benötigt: Frachtgewölbe 3 ✓, Tiefbohrung 1 ✗“. Fehlendes lässt sich antippen und springt zum Eintrag.
// v0.101: jede Bedingung als eigene Marke (grün erfüllt, orange fehlt), Fehlendes mit großer Tippfläche, Leertaste und Eingabe springen.
// Der Sprung selbst (Tab, Bereich, Filter, Scrollen, Hervorheben) steht in reqJump.ts und wird vom Basisfenster ausgeführt.
// „Weg zum Ziel“: ist `state` und `target` gesetzt, zeigt die Liste die ganze Kette der fehlenden Voraussetzungen in Arbeitsreihenfolge.
import { computed, ref } from 'vue'
import { requirementChain, type ChainStep, type ReqCheck, type ReqState, type ReqTarget } from '../shared/requirements'
import { requestJump } from '../reqJump'
const props = defineProps<{ checks: ReqCheck[]; jumpable?: boolean; state?: ReqState; target?: ReqTarget }>()
const emit = defineEmits<{ jump: [q: ReqCheck | ChainStep] }>()
const open = ref(false)
/** Alles erfüllt: nur eine ruhige Zeile statt vieler grüner Marken (antippen zeigt sie). */
const allOk = computed(() => props.checks.length > 0 && props.checks.every((c) => c.ok))
const showAll = ref(false)
const okTitle = computed(() => props.checks.map((c) => `${c.name} ${c.level}`).join(', '))
/** Nur sinnvoll, wenn mehr als ein Schritt nötig ist (sonst zeigt die Marke schon alles). */
const chain = computed<ChainStep[]>(() => props.jumpable && props.state && props.target ? requirementChain(props.state, props.target) : [])
const okCount = computed(() => props.checks.filter((c) => c.ok).length)
/** Lange Ketten: erst die ersten Schritte zeigen, den Rest auf Wunsch. */
const CHAIN_SHOWN = 5
const allSteps = ref(false)
const shownChain = computed(() => allSteps.value ? chain.value : chain.value.slice(0, CHAIN_SHOWN))
function go(q: ReqCheck | ChainStep) {
  const level = 'to' in q ? q.to : q.level
  requestJump({ kind: q.kind, key: q.key, level })
  emit('jump', q)
}
</script>
<template>
  <div v-if="checks.length" class="reqwrap">
    <p v-if="allOk && !showAll && jumpable" class="reqlist">
      <span class="rl-h">{{ $t('Benötigt:') }}</span>
      <span class="rq ok link" role="button" tabindex="0" :title="okTitle" @click.stop="showAll = true" @keydown.enter.stop="showAll = true" @keydown.space.prevent.stop="showAll = true">✓ {{ $t('alles erfüllt') }}</span>
    </p>
    <p v-else class="reqlist">
      <span class="rl-h">{{ $t('Benötigt:') }}</span>
      <span v-if="checks.length > 2" class="rl-c" :title="$t('Erfüllte Voraussetzungen')">{{ okCount }}/{{ checks.length }}</span>
      <template v-for="q in checks" :key="q.key">
        <span v-if="!q.ok && jumpable" class="rq bad link" role="link" tabindex="0" :aria-label="$t(`Fehlt: ${q.name} Stufe ${q.level}, du hast ${q.have}. Antippen zeigt den Eintrag.`)" :title="$t('Zum fehlenden Eintrag springen')" @click.stop="go(q)" @keydown.enter.stop="go(q)" @keydown.space.prevent.stop="go(q)">{{ q.kind === 'gene' ? '🧬' : '🔒' }} {{ $t(q.name) }} {{ q.level }} ✗ <small>({{ q.have }})</small></span>
        <span v-else :class="['rq', q.ok ? 'ok' : 'bad']">{{ q.kind === 'gene' ? '🧬' : '' }} {{ $t(q.name) }} {{ q.level }} {{ q.ok ? '✓' : '✗' }}<small v-if="!q.ok"> ({{ q.have }})</small></span>
      </template>
      <button v-if="chain.length > 1" type="button" class="rl-way" :aria-expanded="open" @click.stop="open = !open">🧭 {{ $t('Weg zum Ziel') }} <small>{{ $t(`${chain.length} Schritte`) }}</small> {{ open ? '▴' : '▾' }}</button>
    </p>
    <ol v-if="open && chain.length > 1" class="rl-chain" :aria-label="$t('Weg zum Ziel')" role="list">
      <li v-for="(s, i) in shownChain" :key="s.key + i">
        <span class="n">{{ i + 1 }}</span>
        <span class="t">{{ s.kind === 'gene' ? '🧬' : '🏗' }} <b>{{ $t(s.name) }}</b> <small>{{ s.from }} → {{ s.to }}</small></span>
        <button type="button" class="go" @click.stop="go(s)">{{ i === 0 ? $t('Zuerst: hin') : $t('Hin') }}</button>
      </li>
      <li v-if="chain.length > CHAIN_SHOWN" class="more"><button type="button" class="go" :aria-expanded="allSteps" @click.stop="allSteps = !allSteps">{{ allSteps ? $t('Weniger zeigen') : $t(`${chain.length - CHAIN_SHOWN} weitere Schritte zeigen`) }}</button></li>
    </ol>
  </div>
</template>
<style scoped>
.reqwrap { margin: 0 0 6px; }
.reqlist { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; margin: 0 0 6px; font-size: 11px; color: #ffb38a; }
.reqwrap .reqlist { margin-bottom: 0; }
.rl-h { color: var(--muted, #9aa6d4); }
.rq { padding: 1px 8px; border-radius: 999px; border: 1px solid rgba(255,179,138,0.35); background: rgba(255,179,138,0.08); font-variant-numeric: tabular-nums; }
.rq.ok { color: var(--mint, #7dffb0); border-color: rgba(125,255,176,0.35); background: rgba(125,255,176,0.08); }
.rq.bad { color: #ffb38a; }
.rq.link { cursor: pointer; border-style: dashed; }
.rq.link:hover, .rq.link:focus-visible { color: #fff; border-color: rgba(255,255,255,0.6); outline: none; }
.rq small { opacity: 0.7; }
.rl-way { font: inherit; font-size: 11px; padding: 1px 9px; border-radius: 999px; border: 1px solid rgba(127,227,255,0.45); background: rgba(127,227,255,0.1); color: #aeeaff; cursor: pointer; width: auto; margin: 0; }
.rl-c { font-size: 10.5px; padding: 0 6px; border-radius: 999px; background: rgba(255,255,255,0.08); color: var(--muted, #9aa6d4); font-variant-numeric: tabular-nums; }
.rl-chain li.more { justify-content: center; }
.rl-way small { opacity: 0.75; }
.rl-chain { max-height: 210px; overflow-y: auto; overscroll-behavior: contain; list-style: none; margin: 6px 0 0; padding: 6px 8px; display: grid; gap: 4px; border-radius: 8px; border: 1px solid rgba(127,227,255,0.25); background: rgba(127,227,255,0.06); font-size: 11.5px; }
.rl-chain li { display: flex; align-items: center; gap: 8px; min-width: 0; }
.rl-chain .n { flex: none; width: 18px; height: 18px; border-radius: 50%; display: grid; place-items: center; font-size: 10.5px; background: rgba(127,227,255,0.2); color: #cdf3ff; }
.rl-chain .t { flex: 1; min-width: 0; overflow-wrap: anywhere; color: var(--text, #e8ecff); }
.rl-chain .t small { opacity: 0.7; font-variant-numeric: tabular-nums; }
.rl-chain .go { flex: none; width: auto; margin: 0; padding: 3px 10px; font-size: 11px; border-radius: 999px; }
@media (pointer: coarse) { .rq.link { padding: 5px 10px; } .reqlist { gap: 6px; } .rl-way { padding: 5px 12px; } .rl-chain .go { padding: 7px 12px; } }
</style>
