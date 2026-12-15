<script setup lang="ts">
// Kommandanten: anwerben, Stufe und Erfahrung sehen. Eingesetzt werden sie beim Flottenstart im Zielfenster.
import { computed, ref } from 'vue'
import { Crosshair, Compass, Package, ShieldPlus, Lock } from 'lucide-vue-next'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { sfx } from '../sound'
import { fmt, RES_LABEL } from '../format'
import { RESOURCE_KEYS, type PlayerState } from '../shared/economy'
import { HEROES, HERO_KEYS, HERO_MAX, HERO_UNLOCK_HERZ, HERO_XP, heroLevel, heroProgress, heroSlots, recruitCost, canPay, heroEffect, type HeroKey } from '../shared/heroes'
import { myHeroes, busyHeroes } from '../heroStore'

const props = defineProps<{ live: PlayerState }>()
const ICON = { ass: Crosshair, navi: Compass, quarti: Package, schild: ShieldPlus } as const
const busy = ref('')
const owned = computed(() => HERO_KEYS.filter((k) => myHeroes.value[k]))
const slots = computed(() => heroSlots(props.live.buildings.nervenzentrum))
const cost = computed(() => recruitCost(owned.value.length))
const free = computed(() => owned.value.length < slots.value)
const affordable = computed(() => canPay(props.live.res, props.live.goods.splitter, cost.value))
/** Nächste Kolossherz-Stufe mit einem weiteren Platz. */
const nextSlotHerz = computed(() => [HERO_UNLOCK_HERZ, 8, 11, 14].find((h) => heroSlots(h) > slots.value) ?? null)
const xp = (k: HeroKey) => myHeroes.value[k]?.xp ?? 0
async function recruit(k: HeroKey) {
  busy.value = k
  try {
    await api.recruitHero({ hero: k })
    myHeroes.value = { ...myHeroes.value, [k]: { xp: 0 } }
    sfx('reward')
    toast(`🎖 ${HEROES[k].name} fliegt für dich`, `${HEROES[k].role}: ${heroEffect(k, 1)}. Wähle sie beim nächsten Flottenstart aus.`, 'epic', 6000)
  } catch (e) { failMsg(e) } finally { busy.value = '' }
}
</script>

<template>
  <div class="heroes">
    <p class="lead">Kommandanten begleiten eine Flotte und verstärken sie. Auf jedem Einsatz sammeln sie Erfahrung, bis Stufe {{ HERO_MAX }}. Wähle sie im Zielfenster beim Start aus.</p>
    <p class="slots">Plätze: <b>{{ owned.length }} / {{ slots }}</b><template v-if="nextSlotHerz"> · weiterer Platz ab Kolossherz {{ nextSlotHerz }}</template></p>
    <ul class="hlist">
      <li v-for="k in HERO_KEYS" :key="k" :class="{ own: !!myHeroes[k] }" :style="{ '--hc': HEROES[k].color }">
        <div class="por"><component :is="ICON[k]" :size="22" /><span v-if="myHeroes[k]" class="lv">{{ heroLevel(xp(k)) }}</span></div>
        <div class="body">
          <div class="top"><strong>{{ HEROES[k].name }}</strong><span class="role">{{ HEROES[k].role }}</span></div>
          <p class="lore">{{ HEROES[k].lore }}</p>
          <template v-if="myHeroes[k]">
            <p class="eff">{{ heroEffect(k, heroLevel(xp(k))) }}<template v-if="heroLevel(xp(k)) < HERO_MAX">&nbsp;<span class="ar">➜</span>&nbsp;<b>{{ heroEffect(k, heroLevel(xp(k)) + 1) }}</b></template></p>
            <div class="xp" :title="heroLevel(xp(k)) < HERO_MAX ? `${xp(k)} / ${HERO_XP[heroLevel(xp(k))]} Erfahrung` : 'Höchste Stufe'"><i :style="{ width: heroProgress(xp(k)) * 100 + '%' }" /></div>
            <p class="state">{{ busyHeroes.includes(k) ? '✈ mit einer Flotte unterwegs' : '✓ bereit' }}</p>
          </template>
          <template v-else>
            <p class="eff">{{ heroEffect(k, 1) }} auf Stufe 1, bis {{ heroEffect(k, HERO_MAX) }}</p>
            <p v-if="free && cost" class="cost"><span v-for="r in RESOURCE_KEYS" :key="r" :class="[r, { no: live.res[r] < cost.res[r] }]">{{ RES_LABEL[r] }} {{ fmt(cost.res[r]) }}</span><span :class="{ no: live.goods.splitter < cost.splitter }">✴ {{ cost.splitter }}</span></p>
            <button v-if="free" class="rec" :disabled="!!busy || !affordable" @click="recruit(k)">{{ cost ? 'Anwerben' : 'Kostenlos anwerben' }}</button>
            <p v-else class="lock"><Lock :size="12" /> {{ slots ? 'Kein freier Platz' : `Ab Kolossherz ${HERO_UNLOCK_HERZ}` }}</p>
          </template>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.heroes { display: grid; gap: 8px; }
.lead { margin: 0; font-size: 12px; color: var(--muted); line-height: 1.45; }
.slots { margin: 0; font-size: 12px; color: #c9b6ff; }
.hlist { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.hlist li { display: grid; grid-template-columns: 52px 1fr; gap: 10px; padding: 10px; border-radius: 14px; background: linear-gradient(160deg, rgba(28,36,78,0.55), rgba(10,14,34,0.55)); border: 1px solid rgba(150,180,255,0.14); }
.hlist li.own { border-color: color-mix(in srgb, var(--hc) 45%, transparent); box-shadow: 0 0 18px color-mix(in srgb, var(--hc) 14%, transparent); }
.por { position: relative; width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; color: var(--hc);
  background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--hc) 40%, transparent), rgba(8,11,28,0.9) 70%); border: 1px solid color-mix(in srgb, var(--hc) 55%, transparent); }
li:not(.own) .por { filter: grayscale(0.6); opacity: 0.7; }
.lv { position: absolute; right: -5px; bottom: -5px; min-width: 20px; height: 20px; border-radius: 10px; display: grid; place-items: center; font-size: 11px; font-weight: 800; color: #0a0a18; background: var(--hc); box-shadow: 0 0 10px var(--hc); }
.body { min-width: 0; display: grid; gap: 3px; }
.top { display: flex; align-items: baseline; gap: 7px; flex-wrap: wrap; }
.top strong { font-family: var(--display); font-size: 13.5px; }
.role { font-size: 11px; color: var(--hc); }
.lore { margin: 0; font-size: 11.5px; color: var(--muted); font-style: italic; line-height: 1.4; }
.eff { margin: 2px 0 0; font-size: 12px; color: #dfe4f7; }
.eff b { color: var(--mint); font-weight: 600; } .eff .ar { color: var(--gold); }
.xp { height: 5px; border-radius: 3px; background: rgba(255,255,255,0.08); overflow: hidden; }
.xp i { display: block; height: 100%; background: linear-gradient(90deg, var(--hc), #fff); transition: width .6s cubic-bezier(.2,.8,.3,1); }
.state { margin: 0; font-size: 11px; color: var(--muted); }
.cost { margin: 2px 0; display: flex; flex-wrap: wrap; gap: 3px 9px; font-size: 11.5px; }
.cost .erz { color: #e0a878; } .cost .kristall { color: #7fe3ff; } .cost .plasma { color: #ff8ae0; }
.cost .no { opacity: 0.45; }
.rec { margin-top: 3px; padding: 6px 10px; border-radius: 10px; font-weight: 700; }
.rec:not(:disabled) { color: #0a0a18; border: none; background: linear-gradient(100deg, var(--hc), #fff 140%); }
.lock { margin: 2px 0 0; display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: var(--muted); }
</style>
