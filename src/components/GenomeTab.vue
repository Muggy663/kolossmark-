<script setup lang="ts">
import { computed, ref } from 'vue'
import { GENES, GENE_KEYS, geneCost, geneTime, geneCap, type GeneKey } from '../shared/genome'
import { RESOURCE_KEYS, WORLD_SPEED, speedCost, refundShare, type PlayerState } from '../shared/economy'
import QueueActions from './QueueActions.vue'
import { api, errMsg } from '../firebase'
import { RES_LABEL, fmt, fmtDur } from '../format'

const props = defineProps<{ live: PlayerState; now: number }>()
const busy = ref(false)
const error = ref('')
const lab = computed(() => props.live.buildings.genlabor)

function canAfford(g: GeneKey) {
  const c = geneCost(g, props.live.genes[g] + 1)
  return RESOURCE_KEYS.every((k) => props.live.res[k] >= c[k])
}
async function go(g: GeneKey) {
  busy.value = true; error.value = ''
  try { await api.research({ gene: g }) } catch (e) { error.value = errMsg(e) } finally { busy.value = false }
}
const progress = computed(() => {
  const r = props.live.research
  if (!r) return 0
  const total = geneTime(r.gene, r.level, lab.value, WORLD_SPEED)
  return Math.max(0, Math.min(1, 1 - (r.finishAt - props.now) / total))
})
</script>

<template>
  <div class="genome">
    <p v-if="lab === 0" class="note">
      🧬 Baue ein <strong>Genlabor</strong> (Tab „Bauen“), um das Genom deines Kolosses zu entschlüsseln.
      Gene verändern den Koloss selbst – dauerhaft.
    </p>
    <p v-else class="lead">Genlabor Stufe {{ lab }}: Gene bis Stufe {{ lab * 2 }} erforschbar.</p>

    <div v-if="live.research" class="queue">
      {{ GENES[live.research.gene].icon }} {{ GENES[live.research.gene].name }} → Stufe {{ live.research.level }}
      <strong>{{ fmtDur(live.research.finishAt - now) }}</strong>
      <div class="pbar"><div class="pfill" :style="{ width: progress * 100 + '%' }" /></div>
      <QueueActions kind="research" :cost="speedCost(live, 'research', now)" :chronit="live.chronit" :refund="refundShare(live, 'research', 0, now)" />
    </div>

    <ul class="glist">
      <li v-for="g in GENE_KEYS" :key="g" :class="{ active: live.research?.gene === g }">
        <div class="head">
          <span class="ic">{{ GENES[g].icon }}</span>
          <strong>{{ GENES[g].name }}</strong>
          <span class="lvl">{{ live.genes[g] }}/{{ GENES[g].maxLevel }}</span>
        </div>
        <p class="desc">{{ GENES[g].desc }}</p>
        <p class="eff">
          Jetzt: {{ live.genes[g] ? GENES[g].effect(live.genes[g]) : '—' }}
          <span class="next">→ {{ GENES[g].effect(live.genes[g] + 1) }}</span>
        </p>
        <div class="dna"><span v-for="i in GENES[g].maxLevel" :key="i" :class="{ on: i <= live.genes[g] }" /></div>
        <div class="cost">
          <template v-for="k in RESOURCE_KEYS" :key="k">
            <span :class="k" :style="{ opacity: live.res[k] >= geneCost(g, live.genes[g] + 1)[k] ? 1 : 0.45 }">
              {{ RES_LABEL[k] }} {{ fmt(geneCost(g, live.genes[g] + 1)[k]) }}
            </span>
          </template>
          <span>⏱ {{ fmtDur(geneTime(g, live.genes[g] + 1, Math.max(1, lab), WORLD_SPEED)) }}</span>
        </div>
        <button :disabled="busy || !!live.research || !lab || live.genes[g] >= geneCap(g, lab) || !canAfford(g)" @click="go(g)">
          {{ live.genes[g] >= GENES[g].maxLevel ? 'Voll entwickelt'
            : live.genes[g] >= geneCap(g, lab) ? `Genlabor ${Math.ceil((live.genes[g] + 1) / 2)} nötig`
            : 'Erforschen' }}
        </button>
      </li>
    </ul>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.note { background: rgba(125,255,176,0.08); border: 1px solid rgba(125,255,176,0.3); border-radius: 6px; padding: 8px; margin: 0 0 8px; }
.lead { font-size: 12px; opacity: 0.75; margin: 0 0 8px; }
.queue { background: rgba(125,255,176,0.1); border: 1px solid rgba(125,255,176,0.45); border-radius: 6px; padding: 6px 8px; margin-bottom: 10px; }
.queue strong { float: right; color: #7dffb0; }
.pbar { height: 6px; margin-top: 6px; border-radius: 3px; background: rgba(0,0,0,0.45); overflow: hidden; }
.pfill { height: 100%; background: linear-gradient(90deg, #2a8a5a, #7dffb0); box-shadow: 0 0 8px #7dffb0; transition: width 1s linear; }
.glist { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.glist li { background: rgba(20,50,45,0.4); border: 1px solid transparent; border-radius: 6px; padding: 8px; }
.glist li.active { border-color: rgba(125,255,176,0.6); box-shadow: 0 0 12px rgba(125,255,176,0.2); }
.head { display: flex; gap: 6px; align-items: center; }
.ic { font-size: 16px; }
.lvl { margin-left: auto; opacity: 0.7; font-size: 12px; }
.desc { margin: 3px 0; font-size: 12px; opacity: 0.7; }
.eff { margin: 3px 0; font-size: 12px; color: #7dffb0; }
.next { opacity: 0.6; }
.dna { display: flex; gap: 2px; margin: 4px 0 6px; }
.dna span { flex: 1; height: 4px; border-radius: 2px; background: rgba(125,255,176,0.12); }
.dna span.on { background: linear-gradient(90deg, #7dffb0, #ff8ae0); box-shadow: 0 0 4px #7dffb0; }
.cost { display: flex; flex-wrap: wrap; gap: 8px; font-size: 12px; margin-bottom: 6px; }
.erz { color: #e0a878; } .kristall { color: #7fe3ff; } .plasma { color: #ff8ae0; }
button { width: 100%; }
.err { color: #ff8a8a; }
</style>
