<script setup lang="ts">
// Rohstoffleiste oben unter der Kopfleiste (Stadt und Galaxie). Gelb ab 90 % Lager, rot, wenn das Lager voll ist.
import { RESOURCE_KEYS, capacity, type PlayerState } from '../shared/economy'
import { RES_LABEL, fmt } from '../format'
import { t } from '../i18n'
import { requestJump } from '../reqJump'
const props = defineProps<{ live: PlayerState }>()
const state = (k: (typeof RESOURCE_KEYS)[number]) => {
  const cap = capacity(props.live.buildings.lager)
  return props.live.res[k] >= cap ? 'full' : props.live.res[k] >= cap * 0.9 ? 'near' : ''
}
const pctOf = (k: (typeof RESOURCE_KEYS)[number]) => Math.round(Math.min(1, props.live.res[k] / Math.max(1, capacity(props.live.buildings.lager))) * 100)
/** Lager fast voll oder voll: Antippen springt zur Lager-Karte (Frachtgewölbe ausbauen). */
function toStorage(k: (typeof RESOURCE_KEYS)[number]) {
  if (!state(k)) return
  requestJump({ kind: 'building', key: 'lager' })
  window.dispatchEvent(new CustomEvent('km-panel', { detail: 'open' }))
}
const tip = (k: (typeof RESOURCE_KEYS)[number]) => {
  const cap = capacity(props.live.buildings.lager)
  const s = state(k)
  const base = `${t(RES_LABEL[k])}: ${fmt(props.live.res[k])} / ${fmt(cap)}`
  return s === 'full' ? `${base} · ${t('Lager voll, Zuwachs geht verloren. Gib Rohstoffe aus oder baue das Lager aus.')}` : s === 'near' ? `${base} · ${t('Lager fast voll')}` : base
}
</script>
<template>
  <div class="hudres" role="group" :aria-label="$t('Rohstoffe')">
    <span v-for="k in RESOURCE_KEYS" :key="k" :class="['rp', k, state(k)]" :title="tip(k)" :aria-label="tip(k)" :style="{ '--f': pctOf(k) + '%' }" :role="state(k) ? 'button' : undefined" tabindex="0" @click="toStorage(k)" @keydown.enter="toStorage(k)" @keydown.space.prevent="toStorage(k)"><b>{{ fmt(live.res[k]) }}</b><small>{{ $t(RES_LABEL[k]) }}</small></span>
    <span class="rp chronit" :title="$t('Chronit: Premium-Währung. Beschleunigt Aufträge und schaltet Plätze frei.')" tabindex="0"><b>⧗ {{ fmt(live.chronit) }}</b><small>{{ $t('Chronit') }}</small></span>
  </div>
</template>
<style scoped>
.hudres { max-width: calc(100vw - 12px); position: absolute; top: 66px; left: 50%; transform: translateX(-50%); display: flex; gap: 6px; z-index: 2; pointer-events: none; }
.rp { pointer-events: auto; display: grid; justify-items: center; line-height: 1.1; padding: 5px 11px; border-radius: 14px; min-width: 64px;
  background: linear-gradient(160deg, rgba(20,26,60,0.62), rgba(8,11,28,0.72)); border: 1px solid var(--line); backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px); }
.rp { position: relative; overflow: hidden; }
.rp.erz::after, .rp.kristall::after, .rp.plasma::after { content: ''; position: absolute; left: 0; bottom: 0; height: 2px; width: var(--f, 0%); background: currentColor; opacity: 0.7; transition: width .6s cubic-bezier(.2,.8,.3,1); }
.rp.erz { color: #ffc58a; } .rp.kristall { color: #9fe8ff; } .rp.plasma { color: #ffa8e8; }
.rp small { color: var(--muted); }
.rp b { font-size: 13px; font-variant-numeric: tabular-nums; } .rp small { font-size: 9.5px; color: var(--muted); letter-spacing: 0.6px; text-transform: uppercase; }
.rp.erz b { color: #ffc58a; } .rp.kristall b { color: #9fe8ff; } .rp.plasma b { color: #ffa8e8; } .rp.chronit b { color: #c9b6ff; }
.rp.near, .rp.full { cursor: pointer; }
.rp.near { border-color: rgba(255,215,106,0.5); } .rp.near b { color: #ffd76a; }
.rp.full { border-color: rgba(255,107,129,0.55); animation: rpFull 2.4s ease-in-out infinite; } .rp.full b { color: #ff6b81; }
@keyframes rpFull { 50% { box-shadow: 0 0 14px rgba(255,107,129,0.4); } }
@media (prefers-reduced-motion: reduce) { .rp.full { animation: none; } }
/* Desktop: Basisfenster links lässt Platz */
@media (min-width: 761px) and (min-height: 521px) { .hudres { left: calc(50% + 170px); } }
@media (max-width: 760px) { .hudres { top: calc(58px + var(--bar2, 0px)); gap: 4px; } .rp { min-width: 0; padding: 4px 8px; } .rp b { font-size: 12px; } }
@media (max-height: 520px) { .hudres { top: 48px; left: auto; right: max(12px, env(safe-area-inset-right)); transform: none; } }
@media (max-width: 360px) { .hudres { gap: 3px; } .rp { padding: 3px 5px; } .rp b { font-size: 11px; } .rp small { font-size: 8.5px; letter-spacing: 0.2px; } }
</style>
