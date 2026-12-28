<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore'
import { db, api, errMsg, failMsg } from '../firebase'
import {
  weekId, weekIndex, weekEndAt, weekTheme, themeOf, rufTarget, rufTier, rufMin, rufClaimable,
  RUF_TIERS, RUF_TIER_NAMES, RUF_CHRONIT, type RufDoc,
} from '../shared/sternenruf'
import { fmt, fmtDur, fmtClock } from '../format'
import { toast } from '../toast'
import { t } from '../i18n'

const props = defineProps<{ uid: string; now: number; claimed?: Record<string, number> }>()
const week = computed(() => weekId(props.now))
const prevWeek = computed(() => `w${weekIndex(props.now) - 1}`)
const data = ref<RufDoc | null>(null)
const prev = ref<RufDoc | null>(null)
let unsub: Unsubscribe | null = null
let unsubPrev: Unsubscribe | null = null
watch(week, (w) => {
  unsub?.(); unsubPrev?.()
  unsub = onSnapshot(doc(db, 'world', 'seraph7', 'ruf', w), (s) => { data.value = s.exists() ? s.data() as RufDoc : null }, () => { data.value = null })
  // Letzte Woche: Belohnung kann noch abgeholt werden
  unsubPrev = onSnapshot(doc(db, 'world', 'seraph7', 'ruf', prevWeek.value), (s) => { prev.value = s.exists() ? s.data() as RufDoc : null }, () => { prev.value = null })
}, { immediate: true })
onBeforeUnmount(() => { unsub?.(); unsubPrev?.() })

const theme = computed(() => data.value ? themeOf(data.value.kind) : weekTheme(props.now))
const target = computed(() => data.value?.target ?? rufTarget(theme.value.kind, 2))
const total = computed(() => data.value?.total ?? 0)
const mine = computed(() => data.value?.contrib?.[props.uid] ?? 0)
const tier = computed(() => rufTier(total.value, target.value))
// Lokal gemerkte Abholungen je Woche (bis der Spielstand vom Server da ist)
const localClaim = ref<Record<string, number>>({})
const upTo = (w: string) => Math.max(props.claimed?.[w] ?? -1, localClaim.value[w] ?? -1)
const claimedUpTo = computed(() => upTo(week.value))
const ready = computed(() => data.value?.target ? rufClaimable(data.value, props.uid, claimedUpTo.value) : [])
const prevReady = computed(() => prev.value?.target ? rufClaimable(prev.value, props.uid, upTo(prevWeek.value)) : [])
const top = computed(() => Object.entries(data.value?.contrib ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5)
  .map(([uid, n]) => ({ uid, n, name: data.value?.names?.[uid] ?? '?' })))
const nextNeed = computed(() => { const f = RUF_TIERS[tier.value + 1]; return f === undefined ? 0 : Math.max(0, Math.ceil(target.value * f - total.value)) })
const nextChronit = computed(() => (tier.value + 1 < RUF_CHRONIT.length ? RUF_CHRONIT[tier.value + 1] : 0))
const busy = ref(false)
const error = ref('')
async function claim(w = week.value, list = ready.value) {
  busy.value = true; error.value = ''
  try {
    const r = await api.claimRuf({ week: w })
    localClaim.value = { ...localClaim.value, [w]: list[list.length - 1] }
    toast('✨ Sternenruf', `${r.data.tiers.map((n) => t(n)).join(' + ')} abgeholt.`, 'epic', 5000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div class="ruf">
    <div class="dh">{{ $t(`✨ Sternenruf · ${theme.title}`) }} <span :title="fmtClock(weekEndAt(now))">{{ $t(`noch ${fmtDur(weekEndAt(now) - now)} (bis ${fmtClock(weekEndAt(now))})`) }}</span></div>
    <p class="desc">{{ $t(theme.desc) }} {{ $t('Alle Kommandanten zählen zusammen – mit oder ohne Herde.') }}</p>
    <div class="bar" role="progressbar" :aria-label="$t('Sternenruf')" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.min(100, Math.round(total / target * 100))">
      <div class="fill" :style="{ width: Math.min(100, total / target * 100) + '%' }" />
      <i v-for="(f, i) in RUF_TIERS" :key="i" :class="{ hit: tier >= i }" :style="{ left: f * 100 + '%' }" />
    </div>
    <div class="row"><span>{{ fmt(Math.floor(total)) }} / {{ fmt(target) }} {{ $t(theme.unit) }}</span><span>{{ $t(`dein Beitrag: ${fmt(Math.floor(mine))}`) }}</span></div>
    <p v-if="nextNeed > 0" class="hint">{{ $t(`Bis ${$t(RUF_TIER_NAMES[tier + 1])}: noch ${fmt(nextNeed)} ${$t(theme.unit)}`) }}<template v-if="nextChronit"> · {{ $t(`bringt ⧗ ${nextChronit} Chronit`) }}</template></p>
    <p v-else class="hint">{{ $t('Höchster Rang erreicht. Alle Belohnungen dieser Woche sind in Reichweite.') }}</p>
    <p class="tiers">
      <span v-for="(n, i) in RUF_TIER_NAMES" :key="n" :class="{ hit: tier >= i, got: claimedUpTo >= i }">{{ $t(n) }} ⧗{{ RUF_CHRONIT[i] }}</span>
    </p>
    <p v-if="mine < rufMin(target)" class="hint">{{ $t(`Belohnt wird, wer mindestens ${fmt(rufMin(target))} ${theme.unit} beiträgt.`) }}</p>
    <button v-if="prevReady.length" class="claim" :disabled="busy" @click="claim(prevWeek, prevReady)">{{ $t(`✨ Letzte Woche: ${prevReady.map((t) => RUF_TIER_NAMES[t]).join(' + ')} abholen`) }}</button>
    <button v-if="ready.length" class="claim" :disabled="busy" @click="claim()">{{ $t(`✨ ${ready.map((t) => RUF_TIER_NAMES[t]).join(' + ')} abholen`) }}</button>
    <ol v-if="top.length" class="top">
      <li v-for="t in top" :key="t.uid" :class="{ me: t.uid === uid }">{{ t.name }} <b>{{ fmt(Math.floor(t.n)) }}</b></li>
    </ol>
    <p v-if="error" class="err">{{ error }}</p>
  </div>
</template>

<style scoped>
.ruf { margin: 8px 0; padding: 8px 9px; border-radius: 10px; border: 1px solid rgba(185,168,255,0.4);
  background: linear-gradient(160deg, rgba(70,50,150,0.35), rgba(8,11,28,0.5)); display: grid; gap: 4px; }
.dh { font-weight: 600; display: flex; justify-content: space-between; gap: 6px; }
.dh span { font-weight: 400; font-size: 11px; color: var(--muted); }
.desc { margin: 0; font-size: 11.5px; color: var(--muted); }
.bar { position: relative; height: 8px; border-radius: 4px; background: rgba(255,255,255,0.08); overflow: visible; }
.fill { height: 100%; border-radius: 4px; background: linear-gradient(90deg, var(--cyan), var(--violet), var(--pink)); transition: width 0.4s cubic-bezier(.2,.8,.3,1); }
.bar i { position: absolute; top: -2px; width: 2px; height: 12px; background: rgba(255,255,255,0.35); transform: translateX(-1px); }
.bar i.hit { background: var(--gold); box-shadow: 0 0 6px var(--gold); }
.row { display: flex; justify-content: space-between; font-size: 11px; }
.tiers { margin: 0; display: flex; gap: 6px; font-size: 11px; }
.tiers span { padding: 1px 6px; border-radius: 8px; border: 1px solid rgba(255,255,255,0.15); opacity: 0.6; }
.tiers span.hit { opacity: 1; border-color: var(--gold); color: var(--gold); }
.tiers span.got { border-color: var(--mint); color: var(--mint); }
.hint { margin: 0; font-size: 11px; color: var(--muted); }
.claim { width: 100%; min-height: 44px; }
.top { margin: 0; padding-left: 18px; font-size: 11px; }
.top li.me { color: var(--gold); }
.top b { float: right; font-weight: 600; }
.err { color: #ff8a8a; margin: 0; font-size: 12px; }
</style>
