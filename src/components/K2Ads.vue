<script setup lang="ts">
// Paket k2: Passende Gesuche für Spieler ohne Herde. Nutzt die schon geladene Herdenliste (keine zusätzlichen Lesezugriffe).
import { computed, ref, watch } from 'vue'
import { Megaphone } from 'lucide-vue-next'
import { api } from '../firebase'
import { lang } from '../i18n'
import { useK2Run } from '../k2run'
import { HERD_MAX_MEMBERS, type Herd } from '../shared/herds'
import { K2_ACT_NAME, K2_GOAL_NAME, K2_RECRUIT_GOAL, adScore, type K2Goal } from '../shared/k2herd'
import P6Banner from './P6Banner.vue'

const props = defineProps<{ herds: Herd[] }>()
const { busy, error, run } = useK2Run()
const KEY = 'km-k2-adgoal'
const goal = ref<K2Goal | ''>(((): K2Goal | '' => { try { const v = localStorage.getItem(KEY) ?? ''; return (K2_RECRUIT_GOAL as readonly string[]).includes(v) ? v as K2Goal : '' } catch { return '' } })())
watch(goal, (g) => { try { localStorage.setItem(KEY, g) } catch { /* privat */ } })
const ads = computed(() => props.herds
  .map((h) => ({ h, score: adScore(h, { lang: lang.value, goal: goal.value }) }))
  .filter((x) => x.score >= 0)
  .sort((a, b) => b.score - a.score || b.h.memberCount - a.h.memberCount)
  .slice(0, 4))
const join = (h: Herd) => run(() => api.joinHerd({ herdId: h.id }))
</script>

<template>
  <section v-if="ads.length" class="k2ads" :aria-label="$t('Gesuche passender Herden')">
    <h4><Megaphone :size="15" /> {{ $t('Gesuche für dich') }}</h4>
    <label class="gl">{{ $t('Ich suche') }}
      <select v-model="goal"><option value="">{{ $t('Egal') }}</option><option v-for="g in K2_RECRUIT_GOAL" :key="g" :value="g">{{ $t(K2_GOAL_NAME[g]) }}</option></select>
    </label>
    <ul>
      <li v-for="x in ads" :key="x.h.id">
        <div class="hd"><P6Banner :banner="x.h.banner" size="sm" /> <strong>[{{ x.h.tag }}] {{ x.h.name }}</strong><span class="n">{{ x.h.memberCount }}/{{ HERD_MAX_MEMBERS }}</span></div>
        <div class="tags"><span>{{ x.h.k2?.recruit?.lang.toUpperCase() }}</span><span v-if="x.h.k2?.recruit">{{ $t(K2_ACT_NAME[x.h.k2.recruit.act]) }}</span><span v-if="x.h.k2?.recruit">{{ $t(K2_GOAL_NAME[x.h.k2.recruit.goal]) }}</span></div>
        <p v-if="x.h.k2?.recruit?.text" class="tx">{{ x.h.k2.recruit.text }}</p>
        <button :disabled="busy" @click="join(x.h)">{{ x.h.open ? $t('Beitreten') : $t('Anfrage senden') }}</button>
      </li>
    </ul>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </section>
</template>

<style scoped>
.k2ads h4 { display: flex; align-items: center; gap: 6px; margin: 12px 0 6px; font-family: var(--display); color: var(--gold); }
.gl { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--muted); margin-bottom: 6px; }
.gl select { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 5px; font: inherit; }
ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 8px; }
li { display: grid; gap: 5px; align-content: start; padding: 10px 12px; border-radius: 14px; background: linear-gradient(160deg, rgba(60,50,110,0.4), rgba(8,11,28,0.65)); border: 1px solid rgba(255,215,106,0.3); }
.hd { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; } .n { margin-left: auto; font-size: 12px; color: var(--muted); }
.tags { display: flex; flex-wrap: wrap; gap: 5px; } .tags span { font-size: 11px; padding: 2px 8px; border-radius: 999px; background: rgba(255,255,255,0.07); color: var(--text); }
.tx { margin: 0; font-size: 12.5px; color: var(--muted); overflow-wrap: anywhere; }
.err { color: #ff8a8a; margin: 6px 0 0; }
@media (max-width: 760px) { ul { grid-template-columns: 1fr; } }
</style>
