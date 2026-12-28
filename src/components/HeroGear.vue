<script setup lang="ts">
// Ausrüstung eines Kommandanten: sechs Plätze, Werte, Verstärken, Schmieden und Wechsel aus dem Lager.
import { computed, ref } from 'vue'
import { api, failMsg } from '../firebase'
import { HEROES, STAT_LABEL, type HeroKey, type HeroStat } from '../shared/heroes'
import {
  GEAR_SLOTS, SLOT_DEF, TIER_NAMES, TIER_MAX, TIER_COLORS, gearPct, gearBonus, setBonusPct, canAfford, enhanceCost, forgeCost, levelCap, SET_BONUS, type GearSlot, type GearItem,
} from '../shared/gear'
import { myHeroes, gearState } from '../heroStore'
import { costParts, doEnhance, doForge } from '../gearActions'
import GearIcon from './GearIcon.vue'

const props = defineProps<{ hero: HeroKey }>()
const STATS: HeroStat[] = ['attack', 'speed', 'cargo', 'hull']
const worn = computed(() => myHeroes.value[props.hero]?.gear ?? {})
const sel = ref<GearSlot>('kompass')
const busy = ref(false)
const item = computed<GearItem | undefined>(() => worn.value[sel.value])
const main = computed(() => HEROES[props.hero].stat)
const bonus = (stat: HeroStat) => Math.round(gearBonus(worn.value, main.value, stat) * 1000) / 10
const setPct = computed(() => setBonusPct(worn.value))
const nextSet = computed(() => SET_BONUS.find((b) => b.pct > setPct.value) ?? null)
const candidates = computed(() => (gearState.value.inv ?? []).filter((i) => i.slot === sel.value).sort((a, b) => b.tier - a.tier || b.lv - a.lv))
const enh = computed(() => (item.value ? enhanceCost(item.value) : null))
const forge = computed(() => (item.value ? forgeCost(item.value) : null))
// Vorschau: was Verstärken (eine Stufe) oder Schmieden an Hauptwert bringt, in Prozentpunkten
const r1 = (x: number) => Math.round(x * 10) / 10
const enhGain = computed(() => (item.value && enh.value ? r1(gearPct({ tier: item.value.tier, lv: item.value.lv + 1 }) - gearPct(item.value)) : 0))
const forgeGain = computed(() => (item.value && forge.value ? r1(gearPct({ tier: item.value.tier + 1, lv: item.value.lv }) - gearPct(item.value)) : 0))
/** Änderung der vier Werte, wenn auf dem gewählten Platz stattdessen cand läge (in Prozentpunkten). */
function diff(cand: GearItem | null) {
  const next = { ...worn.value }
  if (cand) next[sel.value] = cand; else delete next[sel.value]
  return STATS.map((s) => ({ s, d: Math.round((gearBonus(next, main.value, s) - gearBonus(worn.value, main.value, s)) * 1000) / 10 })).filter((x) => x.d !== 0)
}
// Vergleich Hauptwert: getragen ➜ Kandidat
const nowPct = computed(() => (item.value ? r1(gearPct(item.value)) : 0))
const bestCand = computed(() => candidates.value.map((c) => ({ c, g: diff(c).reduce((a, x) => a + x.d, 0) })).filter((x) => x.g > 0).sort((a, b) => b.g - a.g)[0]?.c ?? null)
const slotStats = (s: GearSlot, it: { tier: number; lv: number }) => SLOT_DEF[s].stats.map(([st, share]) => ({ st: st === 'main' ? main.value : st, v: Math.round(gearPct(it) * share * 10) / 10 }))

async function run(f: () => Promise<unknown>) { if (busy.value) return; busy.value = true; try { await f() } finally { busy.value = false } }
const target = () => ({ hero: props.hero as string, slot: sel.value as string })
const enhance = (n: number) => run(() => doEnhance(target(), n))
const forgeIt = () => run(() => doForge(target()))
const equip = (c: GearItem) => run(async () => { try { await api.equipGear({ hero: props.hero, itemId: c.id }) } catch (e) { failMsg(e) } })
const unequip = () => run(async () => { try { await api.equipGear({ hero: props.hero, slot: sel.value }) } catch (e) { failMsg(e) } })
</script>

<template>
  <div class="hg">
    <div class="slots">
      <button v-for="s in GEAR_SLOTS" :key="s" type="button" class="sl" :class="{ on: sel === s }" :aria-pressed="sel === s" @click="sel = s">
        <GearIcon :gslot="s" :tier="worn[s]?.tier ?? 0" :lv="worn[s]?.lv" :empty="!worn[s]" :size="52" :on="sel === s" />
        <span>{{ $t(SLOT_DEF[s].name) }}</span>
      </button>
    </div>

    <p class="sum">
      <span v-for="s in STATS" :key="s" :class="{ main: s === main }">{{ $t(STAT_LABEL[s]) }} <b>+{{ bonus(s) }} %</b></span>
    </p>
    <p class="set" :class="{ on: setPct > 0 }">
      {{ setPct ? $t(`Satzbonus: +${setPct} % auf alle Werte`) : $t('Kein Satzbonus') }}
      <small v-if="nextSet">{{ $t(`Nächster: +${nextSet.pct} % mit ${nextSet.n} Stücken ab`) }} {{ $t(TIER_NAMES[nextSet.minTier]) }}</small>
    </p>

    <div class="detail" :style="{ '--tc': item ? TIER_COLORS[item.tier] : '#6f7aa8' }">
      <p class="dh"><b>{{ $t(SLOT_DEF[sel].name) }}</b> <small>{{ $t(SLOT_DEF[sel].blurb) }}</small></p>
      <template v-if="item">
        <p class="it"><span class="rar">{{ $t(TIER_NAMES[item.tier]) }}</span> · {{ $t(`Stufe ${item.lv} / ${levelCap(item.tier)}`) }}</p>
        <p class="st"><span v-for="x in slotStats(sel, item)" :key="x.st">{{ $t(STAT_LABEL[x.st]) }} +{{ x.v }} %</span></p>
        <div v-if="enh" class="act">
          <span class="cl">
            <span v-for="c in costParts(enh)" :key="c.k" :class="{ no: !c.ok }">{{ c.n }} {{ c.label }}</span>
          </span>
          <button class="go" :disabled="busy || !canAfford(gearState.mats, enh)" :title="$t(`Hauptwert +${enhGain} %`)" @click="enhance(1)">{{ $t('Verstärken') }} <small class="gain">+{{ enhGain }} %</small></button>
          <button :disabled="busy || !canAfford(gearState.mats, enh)" :title="$t('Bis zu 10 Stufen, solange das Material reicht')" @click="enhance(10)">×10</button>
        </div>
        <div v-else-if="forge" class="act">
          <span class="cl">
            <span v-for="c in costParts(forge)" :key="c.k" :class="{ no: !c.ok }">{{ c.n }} {{ c.label }}</span>
          </span>
          <button class="go" :disabled="busy || !canAfford(gearState.mats, forge)" @click="forgeIt()">{{ $t('Schmieden zu') }} {{ $t(TIER_NAMES[item.tier + 1]) }} <small class="gain">+{{ forgeGain }} %</small></button>
        </div>
        <p v-else-if="item.tier >= TIER_MAX" class="max">{{ $t('Höchste Seltenheit und Stufe erreicht.') }}</p>
        <p v-if="forge" class="hint">{{ $t('Höchststufe erreicht: jetzt lässt sich das Stück schmieden. Die Stufe bleibt erhalten.') }}</p>
        <button class="off" :disabled="busy" @click="unequip()">{{ $t('Ablegen (ins Lager)') }}</button>
      </template>
      <p v-else class="none">{{ $t('Leer. Lege ein Stück aus dem Lager an. Beute fällt bei Raubzügen, Uralten, Schwärmen, Turm, Tauchgängen, Missionen und Splitterjagd.') }}</p>
    </div>

    <div v-if="candidates.length" class="cands">
      <p class="ch">{{ $t('Im Lager für diesen Platz') }}<template v-if="item"> · {{ $t(`getragen: ${$t(TIER_NAMES[item.tier])} · ${item.lv} (${nowPct} %)`) }}</template></p>
      <button v-if="bestCand" class="bestbtn" :disabled="busy" @click="equip(bestCand)">{{ $t('Bestes Stück anlegen') }}</button>
      <div v-for="c in candidates" :key="c.id" class="cand">
        <GearIcon :gslot="c.slot" :tier="c.tier" :lv="c.lv" :size="40" />
        <span class="cn">{{ $t(TIER_NAMES[c.tier]) }} · {{ c.lv }}
          <small v-for="x in diff(c)" :key="x.s" :class="x.d > 0 ? 'up' : 'dn'">{{ $t(STAT_LABEL[x.s]) }} {{ x.d > 0 ? '+' : '' }}{{ x.d }} %</small>
          <small v-if="!diff(c).length" class="eq">{{ $t('keine Änderung') }}</small>
          <small class="eq">{{ $t(`Hauptwert ${nowPct} % ➜ ${r1(gearPct(c))} %`) }}</small>
        </span>
        <button :disabled="busy" @click="equip(c)">{{ $t('Anlegen') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.gain { margin-left: 4px; color: var(--mint); font-weight: 700; }
.hg { display: grid; gap: 8px; margin-top: 4px; padding: 8px; border-radius: 12px; background: rgba(4,6,18,0.5); border: 1px solid rgba(150,180,255,0.12); }
.slots { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
.sl { display: grid; justify-items: center; gap: 3px; padding: 5px 2px !important; border-radius: 10px !important; font-size: 10.5px; background: transparent; border: 1px solid transparent !important; min-width: 0; }
.sl.on { background: rgba(150,180,255,0.08) !important; border-color: rgba(150,180,255,0.3) !important; }
.sl span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted); }
.sum { margin: 0; display: flex; flex-wrap: wrap; gap: 3px 12px; font-size: 11.5px; color: var(--muted); }
.sum b { color: var(--mint); font-weight: 700; } .sum .main { color: #dfe4f7; }
.set { margin: 0; font-size: 11.5px; color: var(--muted); } .set.on { color: var(--gold); }
.set small { display: block; font-size: 10.5px; color: var(--muted); }
.detail { display: grid; gap: 4px; padding: 8px 10px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--tc) 45%, transparent); background: linear-gradient(160deg, color-mix(in srgb, var(--tc) 10%, transparent), rgba(8,11,28,0.6)); }
.detail p { margin: 0; }
.dh small { color: var(--muted); margin-left: 5px; font-size: 11px; }
.it { font-size: 12px; } .rar { color: var(--tc); font-weight: 700; }
.st { display: flex; flex-wrap: wrap; gap: 2px 10px; font-size: 11.5px; color: var(--mint); }
.act { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.cl { display: flex; flex-wrap: wrap; gap: 2px 9px; font-size: 11.5px; flex: 1 1 140px; color: var(--gold); }
.cl .no { color: var(--red); opacity: 0.85; }
.bestbtn { justify-self: start; min-height: 40px; padding: 4px 12px !important; border-radius: 999px !important; font-size: 12px; }
.act button { min-height: 40px; padding: 6px 12px; border-radius: 10px; font-size: 12px; }
.hint, .none, .max { font-size: 11px; color: var(--muted); line-height: 1.4; }
.off { justify-self: start; min-height: 40px; padding: 3px 12px !important; border-radius: 999px !important; font-size: 11px; }
.cands { display: grid; gap: 5px; }
.ch { margin: 0; font-size: 11px; color: var(--muted); }
.cand { display: flex; align-items: center; gap: 8px; padding: 4px 6px; border-radius: 9px; background: rgba(255,255,255,0.03); }
.cn { flex: 1; min-width: 0; font-size: 12px; display: flex; flex-wrap: wrap; gap: 0 8px; align-items: baseline; }
.cn small { font-size: 11px; } .up { color: var(--mint); } .dn { color: var(--red); } .eq { color: var(--muted); }
.cand button { min-height: 40px; padding: 5px 12px; border-radius: 9px; font-size: 12px; }
@media (max-width: 420px) { .slots { grid-template-columns: repeat(3, 1fr); } }
@media (max-height: 520px) and (orientation: landscape) { .slots { grid-template-columns: repeat(6, 1fr); } }
</style>
