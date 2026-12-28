<script setup lang="ts">
// Paket k2: Herdenforschung (aus dem Herdenschatz) und Herdenlager (einlegen, an Mitglieder in Not verteilen).
import { computed, reactive, ref } from 'vue'
import { FlaskConical, Warehouse } from 'lucide-vue-next'
import { api } from '../firebase'
import { fmt } from '../format'
import { t } from '../i18n'
import { newReqId, useK2Run } from '../k2run'
import { motherPending, type Herd, type HerdRes } from '../shared/herds'
import {
  K2_TECH, K2_TECH_KEYS, k2Can, k2Lv, k2Of, k2Rank, k2TechCost, storeCap, storeToday, storeGiveTarget, storeGiveGiver,
  STORE_DEPOSIT_DAY, STORE_NEED_FRACTION, STORE_ONCE_MAX, type K2TechKey,
} from '../shared/k2herd'

const props = defineProps<{ herd: Herd; myId: string; res: HerdRes; now: number }>()
const { busy, error, run } = useK2Run()
const KEYS = ['erz', 'kristall', 'plasma'] as const
const NAME = { erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma' } as const

// ── Forschung ──
const canTech = computed(() => k2Can(props.herd, props.myId, 'tech'))
const treasury = computed<HerdRes>(() => {
  const tr = { erz: 0, kristall: 0, plasma: 0, ...(props.herd.treasury ?? {}) }
  const p = motherPending(props.herd.mothership, props.now)
  return { erz: tr.erz + p.erz, kristall: tr.kristall + p.kristall, plasma: tr.plasma + p.plasma }
})
const techs = computed(() => K2_TECH_KEYS.map((key) => {
  const lv = k2Lv(props.herd, key), max = K2_TECH[key].max
  const cost = lv < max ? k2TechCost(key, lv) : null
  const afford = !!cost && KEYS.every((k) => treasury.value[k] >= cost[k])
  return { key, lv, max, cost, afford }
}))
const costText = (c: HerdRes) => KEYS.filter((k) => c[k] > 0).map((k) => `${fmt(c[k])} ${t(NAME[k])}`).join(', ')
const research = (key: K2TechKey, lv: number) => run(() => api.k2Tech({ key, level: lv + 1 }), t('Erforscht'))

// ── Lager ──
const day = (n: number) => new Date(n + 3_600_000).toISOString().slice(0, 10)
const store = computed(() => storeToday(k2Of(props.herd).store, day(props.now)))
const cap = computed(() => storeCap(props.herd))
const rank = computed(() => k2Rank(props.herd, props.myId))
const depLeft = computed(() => Math.max(0, (rank.value === 0 ? STORE_DEPOSIT_DAY.recruit : STORE_DEPOSIT_DAY.member) - (store.value.dep[props.myId] ?? 0)))
const canGive = computed(() => k2Can(props.herd, props.myId, 'give'))
const giveLeft = computed(() => Math.max(0, storeGiveGiver(props.herd) - (store.value.out[props.myId] ?? 0)))
const dep = reactive({ erz: 0, kristall: 0, plasma: 0 })
const depRes = computed(() => ({ erz: Math.max(0, Math.floor(dep.erz || 0)), kristall: Math.max(0, Math.floor(dep.kristall || 0)), plasma: Math.max(0, Math.floor(dep.plasma || 0)) }))
const depTotal = computed(() => depRes.value.erz + depRes.value.kristall + depRes.value.plasma)
const depOk = computed(() => depTotal.value > 0 && depTotal.value <= depLeft.value && KEYS.every((k) => depRes.value[k] <= props.res[k] && depRes.value[k] <= STORE_ONCE_MAX))
const rid = ref(newReqId())
async function deposit() {
  const ok = await run(() => api.k2Store({ op: 'deposit', res: { ...depRes.value }, reqId: rid.value }), t('Eingelegt'))
  if (ok) { dep.erz = 0; dep.kristall = 0; dep.plasma = 0; rid.value = newReqId() }
}
const to = ref('')
const give = reactive({ erz: 0, kristall: 0, plasma: 0 })
const giveRes = computed(() => ({ erz: Math.max(0, Math.floor(give.erz || 0)), kristall: Math.max(0, Math.floor(give.kristall || 0)), plasma: Math.max(0, Math.floor(give.plasma || 0)) }))
const giveTotal = computed(() => giveRes.value.erz + giveRes.value.kristall + giveRes.value.plasma)
const giveOk = computed(() => !!to.value && giveTotal.value > 0 && giveTotal.value <= giveLeft.value && KEYS.every((k) => giveRes.value[k] <= store.value.res[k] && giveRes.value[k] <= STORE_ONCE_MAX))
const gid = ref(newReqId())
const others = computed(() => props.herd.members.filter((m) => m !== props.myId).map((m) => ({ uid: m, name: props.herd.memberNames[m] ?? '?', got: store.value.got[m] ?? 0 })))
async function doGive() {
  const ok = await run(() => api.k2Store({ op: 'give', to: to.value, res: { ...giveRes.value }, reqId: gid.value }), t('Verteilt'))
  if (ok) { give.erz = 0; give.kristall = 0; give.plasma = 0; gid.value = newReqId() }
}
const logTime = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
</script>

<template>
  <div class="k2e">
    <h5><FlaskConical :size="14" /> {{ $t('Herdenforschung') }}</h5>
    <p class="d">{{ $t('Kleine Verbesserungen für die ganze Herde. Bezahlt wird aus dem Herdenschatz. Anführer und Offiziere (je nach Rechten) starten die Forschung.') }}</p>
    <ul class="tech">
      <li v-for="x in techs" :key="x.key" :class="{ maxed: x.lv >= x.max }">
        <div class="th"><strong>{{ $t(K2_TECH[x.key].name) }}</strong><span class="pips" :aria-label="$t(`Stufe ${x.lv} von ${x.max}`)"><i v-for="n in x.max" :key="n" :class="{ on: n <= x.lv }" /></span></div>
        <p class="d">{{ $t(K2_TECH[x.key].desc) }}</p>
        <div class="eff">{{ $t('Jetzt:') }} {{ x.lv ? $t(K2_TECH[x.key].effect(x.lv)) : $t('noch ohne Wirkung') }}<template v-if="x.lv < x.max"> ➜ {{ $t(K2_TECH[x.key].effect(x.lv + 1)) }}</template></div>
        <template v-if="x.cost">
          <small class="d">{{ $t('Kosten:') }} {{ costText(x.cost) }}</small>
          <button v-if="canTech" :disabled="busy || !x.afford" @click="research(x.key, x.lv)">{{ x.afford ? $t(`Stufe ${x.lv + 1} erforschen`) : $t('Im Herdenschatz fehlt etwas') }}</button>
        </template>
        <small v-else class="you">{{ $t('Voll erforscht') }}</small>
      </li>
    </ul>

    <h5><Warehouse :size="14" /> {{ $t('Herdenlager') }}</h5>
    <p class="d">{{ $t(`Mitglieder legen Rohstoffe ein. Anführer und Offiziere (je nach Rechten) verteilen sie an Mitglieder in Not: Ein Rohstoff muss unter ${Math.round(STORE_NEED_FRACTION * 100)} % des Lagers liegen. Es gibt Tageslimits, jede Bewegung steht im Protokoll.`) }}</p>
    <div class="stock">
      <div v-for="k in KEYS" :key="k"><span>{{ $t(NAME[k]) }}</span><b>{{ fmt(store.res[k]) }}</b><small>/ {{ fmt(cap) }}</small></div>
    </div>
    <form class="don" @submit.prevent="deposit">
      <label v-for="k in KEYS" :key="k">{{ $t(NAME[k]) }}<input v-model.number="dep[k]" type="number" min="0" :max="Math.floor(res[k])" inputmode="numeric" /></label>
      <button :disabled="busy || !depOk">{{ $t('Einlegen') }}</button>
      <small class="d">{{ $t(`Heute noch ${fmt(depLeft)} Rohstoffe möglich${rank === 0 ? ' (Rekruten: weniger)' : ''}.`) }}</small>
    </form>
    <form v-if="canGive" class="don" @submit.prevent="doGive">
      <label class="wide">{{ $t('An Mitglied') }}
        <select v-model="to"><option value="">{{ $t('Bitte wählen') }}</option><option v-for="m in others" :key="m.uid" :value="m.uid">{{ m.name }}<template v-if="m.got"> · {{ $t(`heute ${fmt(m.got)}`) }}</template></option></select>
      </label>
      <label v-for="k in KEYS" :key="k">{{ $t(NAME[k]) }}<input v-model.number="give[k]" type="number" min="0" :max="Math.floor(store.res[k])" inputmode="numeric" /></label>
      <button :disabled="busy || !giveOk">{{ $t('Verteilen') }}</button>
      <small class="d">{{ $t(`Du kannst heute noch ${fmt(giveLeft)} verteilen, ein Mitglied höchstens ${fmt(storeGiveTarget(herd))}.`) }}</small>
    </form>
    <ol v-if="store.log.length" class="log" :aria-label="$t('Protokoll des Herdenlagers')">
      <li v-for="(l, i) in store.log" :key="i"><time>{{ logTime(l.at) }}</time> {{ l.text }}</li>
    </ol>
    <p v-else class="d">{{ $t('Noch keine Bewegungen im Lager.') }}</p>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.k2e h5 { display: flex; align-items: center; gap: 6px; margin: 12px 0 6px; font-family: var(--display); color: var(--cyan); }
.d { margin: 3px 0 6px; font-size: 12px; color: var(--muted); }
.tech { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 8px; }
.tech li { display: grid; gap: 4px; align-content: start; padding: 10px 12px; border-radius: 14px; background: linear-gradient(160deg, rgba(20,26,60,0.55), rgba(8,11,28,0.65)); border: 1px solid var(--line, rgba(120,160,255,0.18)); }
.tech li.maxed { border-color: rgba(125,255,176,0.45); }
.th { display: flex; align-items: center; gap: 8px; } .pips { margin-left: auto; display: flex; gap: 3px; }
.pips i { width: 9px; height: 9px; border-radius: 50%; background: rgba(255,255,255,0.12); } .pips i.on { background: var(--mint); box-shadow: 0 0 8px rgba(125,255,176,0.5); }
.eff { font-size: 12px; color: var(--text); }
.you { color: var(--mint); }
.stock { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 8px; }
.stock > div { display: grid; padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,0.04); }
.stock span { font-size: 11.5px; color: var(--muted); } .stock b { color: var(--gold); font-variant-numeric: tabular-nums; } .stock small { color: var(--muted); font-size: 11px; }
.don { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: end; margin: 8px 0; }
.don label { display: grid; gap: 2px; font-size: 11.5px; color: var(--muted); }
.don .wide { flex-basis: 100%; }
.don input, .don select { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 5px; min-width: 0; font: inherit; }
.don input { width: 86px; }
.don small { flex-basis: 100%; }
.log { margin: 6px 0 0; padding-left: 0; list-style: none; display: grid; gap: 3px; font-size: 12px; }
.log li { padding: 3px 8px; border-radius: 8px; background: rgba(255,255,255,0.03); overflow-wrap: anywhere; } .log time { color: var(--muted); margin-right: 6px; }
.err { color: #ff8a8a; margin: 6px 0 0; }
@media (max-width: 760px) { .tech { grid-template-columns: 1fr; } .don input { width: 78px; } }
@media (max-height: 520px) { .tech { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
