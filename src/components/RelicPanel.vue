<script setup lang="ts">
// Relikt-Puzzles: 6 Fragmente je Relikt sammeln, doppelte auf dem Markt tauschen, vollständige Relikte geben Boni.
import { ref } from 'vue'
import { api, errMsg } from '../firebase'
import { RELICS, RELIC_KEYS, RELIC_PIECES, fragKey, hasAllPieces, type RelicKey } from '../shared/relics'
import type { PlayerState } from '../shared/economy'
import { toast } from '../toast'
import { sfx } from '../sound'

const props = defineProps<{ live: PlayerState }>()
const busy = ref('')
const error = ref('')
const done = (r: RelicKey) => (props.live.relics ?? []).includes(r)
const count = (r: RelicKey, n: number) => props.live.fragments?.[fragKey(r, n)] ?? 0
const owned = (r: RelicKey) => Array.from({ length: RELIC_PIECES }, (_, i) => count(r, i + 1) > 0).filter(Boolean).length
const celebrate = ref<RelicKey | null>(null)
async function complete(r: RelicKey) {
  busy.value = r; error.value = ''
  try {
    await api.completeRelic({ relic: r })
    celebrate.value = r; setTimeout(() => { celebrate.value = null }, 2600)
    sfx('reward')
    toast(`${RELICS[r].icon} ${RELICS[r].name} vollendet!`, `Dauerhaft: ${RELICS[r].bonus}`, 'epic', 6000)
  } catch (e) { error.value = errMsg(e) } finally { busy.value = '' }
}
</script>

<template>
  <div class="relics">
    <h4>🧩 Relikt-Puzzles</h4>
    <p class="lead">Fragmente findest du bei Siegen über wilde Kolosse (35 %), bei Expeditionen (40 %), beim Piratenschwarm und im Minispiel (ab 20 Punkten).
      Das sechste Teil jedes Relikts ist selten – doppelte Teile tauschst du auf dem Markt. Ein vollständiges Relikt stärkt deinen Koloss für immer.</p>
    <div class="grid">
      <div v-for="r in RELIC_KEYS" :key="r" :class="['relic', { done: done(r), ready: !done(r) && hasAllPieces(live.fragments, r), spin: celebrate === r }]">
        <div class="top"><span class="ic">{{ RELICS[r].icon }}</span><div><strong>{{ RELICS[r].name }}</strong><small>{{ RELICS[r].bonus }}</small></div>
          <span class="cnt">{{ done(r) ? '✓' : `${owned(r)}/${RELIC_PIECES}` }}</span></div>
        <div class="pieces">
          <span v-for="n in RELIC_PIECES" :key="n" :class="['pc', { have: count(r, n) > 0, rare: n === RELIC_PIECES }]" :title="RELICS[r].pieces[n - 1] + (count(r, n) > 1 ? ` (${count(r, n)}×)` : '')"
            :style="{ '--i': n }">{{ count(r, n) > 1 ? count(r, n) : '' }}</span>
        </div>
        <p v-if="!done(r)" class="lore">{{ RELICS[r].lore }}</p>
        <button v-if="!done(r) && hasAllPieces(live.fragments, r)" class="go" :disabled="!!busy" @click="complete(r)">Relikt zusammensetzen</button>
      </div>
    </div>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.relics { display: grid; gap: 6px; margin-bottom: 8px; }
h4 { margin: 0; font-family: var(--display); color: #ffd76a; }
.lead { margin: 0; font-size: 11.5px; color: var(--muted); }
.grid { display: grid; gap: 7px; perspective: 900px; }
.relic { border-radius: 14px; padding: 9px 10px; display: grid; gap: 6px; background: linear-gradient(160deg, rgba(40,32,90,0.5), rgba(10,14,34,0.6)); border: 1px solid rgba(201,182,255,0.25);
  transform-style: preserve-3d; transition: transform .5s cubic-bezier(.2,.8,.3,1), box-shadow .4s; }
.relic.ready { border-color: rgba(255,215,106,0.7); box-shadow: 0 0 22px rgba(255,215,106,0.25); animation: breathe 1.8s ease-in-out infinite; }
.relic.done { border-color: rgba(125,255,176,0.55); background: linear-gradient(160deg, rgba(30,90,70,0.45), rgba(10,14,34,0.6)); }
.relic.spin { animation: spin3d 2.4s cubic-bezier(.2,.8,.3,1); }
@keyframes breathe { 50% { transform: translateZ(14px) rotateX(4deg); } }
@keyframes spin3d { 0% { transform: rotateY(0) scale(1); } 40% { transform: rotateY(540deg) scale(1.08); box-shadow: 0 0 60px rgba(255,215,106,0.7); } 100% { transform: rotateY(720deg) scale(1); } }
.top { display: flex; align-items: center; gap: 8px; }
.top strong { display: block; font-family: var(--display); font-size: 13px; }
.top small { color: var(--mint); font-size: 11px; }
.ic { font-size: 22px; }
.cnt { margin-left: auto; font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }
.pieces { display: grid; grid-template-columns: repeat(6, 1fr); gap: 4px; }
.pc { aspect-ratio: 1; border-radius: 8px; display: grid; place-items: center; font-size: 10px; font-weight: 700; color: #1a1204;
  background: rgba(255,255,255,0.05); border: 1px dashed rgba(170,190,255,0.3); transition: transform .4s cubic-bezier(.2,.8,.3,1); }
.pc.have { background: linear-gradient(135deg, #ffe7a0, #ffb36a); border: none; box-shadow: 0 4px 14px rgba(255,190,90,0.35); transform: rotateY(360deg); transition-delay: calc(var(--i) * 60ms); }
.pc.rare:not(.have) { border-color: rgba(255,138,224,0.55); }
.pc.rare.have { background: linear-gradient(135deg, #ffd0f4, #ff8ae0); }
.lore { margin: 0; font-size: 11px; color: var(--muted); font-style: italic; }
.go { border-radius: 10px; padding: 7px; font-weight: 700; color: #1a1204; border: none; background: linear-gradient(100deg, #ffd76a, #ffb36a); }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
