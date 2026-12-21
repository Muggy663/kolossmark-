<script setup lang="ts">
import { computed, ref } from 'vue'
import { FACTIONS, FACTION_KEYS, REP_LEVELS, REP_NAMES, repLevel, repProgress, tributeRep, TRIBUTE_MIN } from '../shared/factions'
import type { PlayerState } from '../shared/economy'
import { api, errMsg, failMsg } from '../firebase'
import { fmt } from '../format'
import { toast } from '../toast'

const props = defineProps<{ live: PlayerState }>()
const open = ref(false)
const tribute = ref({ erz: 5000, kristall: 0, plasma: 0 })
const value = computed(() => tribute.value.erz + tribute.value.kristall * 1.6 + tribute.value.plasma * 3)
const busy = ref(false)
const error = ref('')
const pts = (k: keyof typeof FACTIONS) => props.live.rep?.[k] ?? 0
async function pay() {
  busy.value = true; error.value = ''
  try {
    const r = await api.payTribute({ erz: Math.floor(tribute.value.erz || 0), kristall: Math.floor(tribute.value.kristall || 0), plasma: Math.floor(tribute.value.plasma || 0) })
    toast('☠ Tribut angenommen', `Die Piraten grinsen. +${r.data.gained} Ruf.`, 'success', 4000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <section class="fac">
    <button class="head" @click="open = !open">{{ $t('🤝 Ruf bei den Fraktionen') }} <span class="chev">{{ open ? '▾' : '▸' }}</span></button>
    <div class="bars">
      <div v-for="k in FACTION_KEYS" :key="k" class="f" :title="$t(FACTIONS[k].desc)">
        <span>{{ FACTIONS[k].icon }} {{ $t(FACTIONS[k].name) }} · <b>{{ $t(REP_NAMES[repLevel(pts(k))]) }}</b></span>
        <i class="bar"><i :style="{ width: repProgress(pts(k)) * 100 + '%' }" /></i>
      </div>
    </div>
    <template v-if="open">
      <div v-for="k in FACTION_KEYS" :key="k" class="detail">
        <strong>{{ FACTIONS[k].icon }} {{ $t(FACTIONS[k].name) }}</strong> <small>{{ $t(`${fmt(Math.floor(pts(k)))} Punkte`) }}<template v-if="repLevel(pts(k)) < REP_LEVELS.length - 1"> · {{ $t(`nächste Stufe bei ${fmt(REP_LEVELS[repLevel(pts(k)) + 1])}`) }}</template></small>
        <p>{{ $t(FACTIONS[k].desc) }} <em>{{ $t(FACTIONS[k].how) }}</em></p>
        <p class="perk" v-if="repLevel(pts(k))">{{ $t(`Jetzt: ${FACTIONS[k].perks[repLevel(pts(k))]}`) }}</p>
        <p class="perk next" v-if="repLevel(pts(k)) < REP_LEVELS.length - 1">{{ $t(`Nächste Stufe: ${FACTIONS[k].perks[repLevel(pts(k)) + 1]}`) }}</p>
        <div v-if="k === 'piraten'" class="trib">
          <label>{{ $t('Erz') }} <input v-model.number="tribute.erz" type="number" min="0" /></label>
          <label>{{ $t('Kristall') }} <input v-model.number="tribute.kristall" type="number" min="0" /></label>
          <label>{{ $t('Plasma') }} <input v-model.number="tribute.plasma" type="number" min="0" /></label>
          <button :disabled="busy || value < TRIBUTE_MIN" @click="pay">{{ $t(`☠ Tribut zahlen (+${tributeRep(value)} Ruf)`) }}</button>
        </div>
      </div>
      <p v-if="error" class="err">{{ error }}</p>
    </template>
  </section>
</template>

<style scoped>
.fac { display: grid; gap: 6px; padding: 10px; border-radius: 14px; border: 1px solid rgba(255,215,106,0.3); background: linear-gradient(160deg, rgba(60,45,20,0.3), rgba(8,11,28,0.6)); }
.head { display: flex; justify-content: space-between; align-items: center; background: none !important; border: none !important; box-shadow: none !important; padding: 0 !important; font-weight: 600; font-size: 13px; color: var(--gold); }
.bars { display: grid; gap: 5px; }
.f { display: grid; gap: 2px; font-size: 11.5px; }
.bar { display: block; height: 4px; border-radius: 2px; background: rgba(255,255,255,0.08); overflow: hidden; }
.bar i { display: block; height: 100%; background: linear-gradient(90deg, var(--gold), #ffb36a); }
.detail { display: grid; gap: 3px; padding-top: 6px; border-top: 1px solid rgba(255,215,106,0.15); font-size: 12px; }
.detail small { color: var(--muted); } .detail p { margin: 0; color: var(--muted); font-size: 11.5px; } .detail em { color: #cfd8ff; font-style: normal; }
.perk { color: var(--mint) !important; } .perk.next { color: #ffd7a8 !important; }
.trib { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
.trib label { display: grid; font-size: 10.5px; color: var(--muted); }
.trib input { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 6px; padding: 4px; min-width: 0; }
.trib button { grid-column: 1 / -1; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
