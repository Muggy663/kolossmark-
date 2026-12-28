<script setup lang="ts">
// Kommandanten: anwerben, Stufe und Erfahrung sehen. Eingesetzt werden sie beim Flottenstart im Zielfenster.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { doc, onSnapshot } from 'firebase/firestore'
import { Crosshair, Compass, Package, ShieldPlus, Lock } from 'lucide-vue-next'
import { api, auth, db, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmt, RES_LABEL, lackOf } from '../format'
import { RESOURCE_KEYS, type PlayerState } from '../shared/economy'
import { HEROES, HERO_KEYS, HERO_MAX, HERO_UNLOCK_HERZ, HERO_XP, PERKS, PERK_LEVELS, LOGBOOK, heroLevel, heroProgress, heroSlots, recruitCost, canPay, heroEffect, openPerk, perkText, isActiveHero, activeCount, recruitedCount, respecCost, HERO_SWAP_COOLDOWN_MS, RESPEC_COOLDOWN_MS, type HeroKey } from '../shared/heroes'
import { myHeroes, busyHeroes, gearState, heroSwapAt } from '../heroStore'
import type { GearState } from '../shared/gear'
import PortraitImg from './PortraitImg.vue'
import GearLager from './GearLager.vue'
import HeroGear from './HeroGear.vue'
import { useConfirmFx } from '../confirmFx'
import { t } from '../i18n'

const props = defineProps<{ live: PlayerState }>()
const ICON = { ass: Crosshair, navi: Compass, quarti: Package, schild: ShieldPlus } as const
const busy = ref('')
const { fx, fire, on } = useConfirmFx()
const owned = computed(() => HERO_KEYS.filter((k) => myHeroes.value[k]))
const slots = computed(() => heroSlots(props.live.buildings.nervenzentrum))
const activeN = computed(() => activeCount(myHeroes.value))
const cost = computed(() => recruitCost(recruitedCount(myHeroes.value)))
const free = computed(() => activeN.value < slots.value)
// Ausrüstungslager und Wechselpause live aus dem Spielerdokument
const now = ref(Date.now())
let unsub: (() => void) | null = null, tick = 0
onMounted(() => {
  tick = window.setInterval(() => { now.value = Date.now() }, 20000)
  const uid = auth.currentUser?.uid
  if (uid) unsub = onSnapshot(doc(db, 'players', uid), (s) => { const d = s.data() as { gear?: GearState; heroSwapAt?: number } | undefined; gearState.value = d?.gear ?? {}; heroSwapAt.value = d?.heroSwapAt ?? 0 }, () => {})
})
onBeforeUnmount(() => { unsub?.(); window.clearInterval(tick) })
const swapLeft = computed(() => Math.max(0, heroSwapAt.value + HERO_SWAP_COOLDOWN_MS - now.value))
const respecLeft = (k: HeroKey) => Math.max(0, (myHeroes.value[k]?.respecAt ?? 0) + RESPEC_COOLDOWN_MS - now.value)
const hasPerks = (k: HeroKey) => !!myHeroes.value[k]?.perks?.some((p) => p === 0 || p === 1)
const benched = (k: HeroKey) => !isActiveHero(myHeroes.value[k])
const gearOpen = ref<HeroKey | ''>('')
const respecOpen = ref<HeroKey | ''>('')
const fmtLeft = (ms: number) => (ms >= 3600000 ? Math.ceil(ms / 3600000) + ' ' + t('Std.') : Math.max(1, Math.ceil(ms / 60000)) + ' ' + t('Min.'))
async function setActive(k: HeroKey, active: boolean) {
  busy.value = k
  try { await api.setHeroActive({ hero: k, active }); heroSwapAt.value = Date.now(); toast(active ? `🎖 ${HEROES[k].name} ist eingesetzt` : `🛏 ${HEROES[k].name} ruht im Quartier`, active ? t('Wähle sie beim nächsten Flottenstart aus.') : t('Erfahrung, Fähigkeiten und Ausrüstung bleiben erhalten.'), 'success', 4000) } catch (e) { failMsg(e) } finally { busy.value = '' }
}
async function respec(k: HeroKey) {
  busy.value = k
  try { await api.respecPerks({ hero: k }); respecOpen.value = ''; toast(`✦ ${HEROES[k].name}: Fähigkeiten zurückgesetzt`, t('Wähle sie neu aus.'), 'success', 4000) } catch (e) { failMsg(e) } finally { busy.value = '' }
}
const affordable = computed(() => canPay(props.live.res, props.live.goods.splitter, cost.value))
// Was fehlt noch zum Anwerben?
const lackLine = computed(() => {
  const c = cost.value
  if (!c || affordable.value) return ''
  const parts = [lackOf(props.live.res, c.res)]
  if (props.live.goods.splitter < c.splitter) parts.push(`${c.splitter - props.live.goods.splitter} ${t('Splitter')}`)
  return t('Es fehlen:') + ' ' + parts.filter(Boolean).join(' · ')
})
// Sortierung der Liste (wird auf diesem Gerät gemerkt)
type SortKey = 'std' | 'stufe' | 'bereit'
const SORT_KEY = 'km-helden-sort'
const SORTS: [SortKey, string][] = [['std', 'Standard'], ['stufe', 'Stufe'], ['bereit', 'Bereit']]
const sort = ref<SortKey>((() => { try { const v = localStorage.getItem(SORT_KEY); return v === 'stufe' || v === 'bereit' ? v : 'std' } catch { return 'std' } })())
function setSort(v: SortKey) { sort.value = v; try { localStorage.setItem(SORT_KEY, v) } catch { /* kein Speicher */ } }
const readyScore = (k: HeroKey) => (!myHeroes.value[k] ? 0 : benched(k) ? 1 : busyHeroes.value.includes(k) ? 2 : 3)
const sortedKeys = computed(() => {
  const base = [...HERO_KEYS]
  if (sort.value === 'stufe') return base.sort((a, b) => Number(!!myHeroes.value[b]) - Number(!!myHeroes.value[a]) || heroLevel(xp(b)) - heroLevel(xp(a)))
  if (sort.value === 'bereit') return base.sort((a, b) => readyScore(b) - readyScore(a))
  return base
})
/** Nächste Kolossherz-Stufe mit einem weiteren Platz. */
const nextSlotHerz = computed(() => [HERO_UNLOCK_HERZ, 8, 11, 14].find((h) => heroSlots(h) > slots.value) ?? null)
const xp = (k: HeroKey) => myHeroes.value[k]?.xp ?? 0
const chosen = (k: HeroKey, i: number): number => { const c = myHeroes.value[k]?.perks?.[i]; return c === 0 || c === 1 ? c : -1 }
const got = (k: HeroKey, i: number) => { const c = chosen(k, i); return c >= 0 ? PERKS[k][i][c as 0 | 1] : null }
const logOpen = ref<HeroKey | ''>('')
// Fähigkeit wählen ist nur gegen Splitter änderbar: zweiter Tipp bestätigt
const armed = ref('')
let armTimer: ReturnType<typeof setTimeout> | null = null
onBeforeUnmount(() => { if (armTimer) clearTimeout(armTimer) })
function arm(id: string): boolean {
  if (armed.value === id) { armed.value = ''; return true }
  armed.value = id
  if (armTimer) clearTimeout(armTimer)
  armTimer = setTimeout(() => { armed.value = '' }, 5000)
  return false
}
const askPerk = (k: HeroKey, tier: number, pick: number) => { if (arm(`p:${k}:${tier}:${pick}`)) void pickPerk(k, tier, pick) }
async function pickPerk(k: HeroKey, tier: number, pick: number) {
  busy.value = k + tier
  try {
    const r = await api.choosePerk({ hero: k, tier, pick })
    const perks = [...(myHeroes.value[k]?.perks ?? [])]; perks[tier] = pick
    myHeroes.value = { ...myHeroes.value, [k]: { ...myHeroes.value[k]!, perks } }
    fire('h:' + k, null, t(`✦ ${r.data.perk}`), 'reward'); toast(`✨ ${HEROES[k].name}: ${r.data.perk}`, perkText(PERKS[k][tier][pick]), 'success', 4000)
  } catch (e) { failMsg(e) } finally { busy.value = '' }
}
async function recruit(k: HeroKey) {
  busy.value = k
  const rc = cost.value
  try {
    await api.recruitHero({ hero: k })
    myHeroes.value = { ...myHeroes.value, [k]: { xp: 0 } }
    fire('h:' + k, rc?.res ?? null, rc ? t(`🎖 angeworben · ✴ −${rc.splitter}`) : t('🎖 angeworben'), 'reward')
    toast(`🎖 ${HEROES[k].name} fliegt für dich`, `${HEROES[k].role}: ${heroEffect(k, 1)}. Wähle sie beim nächsten Flottenstart aus.`, 'epic', 6000)
  } catch (e) { failMsg(e) } finally { busy.value = '' }
}
</script>

<template>
  <div class="heroes">
    <details class="lead" :open="!owned.length">
      <summary>{{ $t('So funktionieren Kommandanten') }}</summary>
      <p>{{ $t(`Kommandanten begleiten eine Flotte und verstärken sie. Auf jedem Einsatz sammeln sie Erfahrung, bis Stufe ${HERO_MAX}. Wähle sie im Zielfenster beim Start aus.`) }}</p>
      <p>{{ $t('Wechseln: Kommandanten lassen sich jederzeit ins Quartier schicken und gegen andere tauschen, sobald sie zu Hause sind. Erfahrung, Fähigkeiten und Ausrüstung bleiben erhalten. Nach einem Wechsel ruht der Tausch 6 Stunden.') }}</p>
    </details>
    <p class="slots"><span v-html="$tr(`Plätze: <b>${activeN} / ${slots}</b>`)" /><template v-if="nextSlotHerz"> · {{ $t(`weiterer Platz ab Kolossherz ${nextSlotHerz}`) }}</template></p>
    <p v-if="!slots" class="empty"><Lock :size="12" /> {{ $t(`So schaltest du Kommandanten frei: Baue das Nervenzentrum auf Stufe ${HERO_UNLOCK_HERZ} aus.`) }}</p>
    <GearLager v-if="owned.length" />
    <div v-if="owned.length > 1" class="sortbar" role="group" :aria-label="$t('Sortierung')">
      <span>{{ $t('Sortieren:') }}</span>
      <button v-for="o in SORTS" :key="o[0]" type="button" :class="{ on: sort === o[0] }" :aria-pressed="sort === o[0]" @click="setSort(o[0])">{{ $t(o[1]) }}</button>
    </div>
    <ul class="hlist">
      <li v-for="k in sortedKeys" :key="k" :class="{ own: !!myHeroes[k], bench: !!myHeroes[k] && benched(k), 'fx-on': on('h:' + k) }" :style="{ '--hc': HEROES[k].color }">
        <span v-if="on('h:' + k)" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
        <div class="por"><component :is="ICON[k]" :size="22" /><PortraitImg class="pimg" :src="`/img/heroes/${k}.webp`" :name="HEROES[k].name" :size="52" /><span v-if="myHeroes[k]" class="lv">{{ heroLevel(xp(k)) }}</span></div>
        <div class="body">
          <div class="top"><strong>{{ $t(HEROES[k].name) }}</strong><span class="role">{{ $t(HEROES[k].role) }}</span></div>
          <p class="lore">{{ $t(HEROES[k].lore) }}</p>
          <template v-if="myHeroes[k]">
            <p class="eff">{{ $t(heroEffect(k, heroLevel(xp(k)))) }}<template v-if="heroLevel(xp(k)) < HERO_MAX">&nbsp;<span class="ar">➜</span>&nbsp;<b>{{ $t(heroEffect(k, heroLevel(xp(k)) + 1)) }}</b></template></p>
            <div class="xp" :title="heroLevel(xp(k)) < HERO_MAX ? $t(`${xp(k)} / ${HERO_XP[heroLevel(xp(k))]} Erfahrung`) : $t('Höchste Stufe')"><i :style="{ width: heroProgress(xp(k)) * 100 + '%' }" /></div>
            <p class="xpt">{{ heroLevel(xp(k)) < HERO_MAX ? $t(`Stufe ${heroLevel(xp(k))} · ${fmt(xp(k))} / ${fmt(HERO_XP[heroLevel(xp(k))])} Erfahrung`) : $t(`Stufe ${HERO_MAX} · Höchste Stufe`) }}</p>
            <p class="state">{{ benched(k) ? $t('💤 im Quartier') : busyHeroes.includes(k) ? $t('✈ mit einer Flotte unterwegs') : $t('✓ bereit') }}</p>
            <div class="acts">
              <button v-if="benched(k)" :disabled="!!busy || !free || swapLeft > 0" @click="setActive(k, true)">{{ $t('Einsetzen') }}</button>
              <button v-else :disabled="!!busy || busyHeroes.includes(k) || swapLeft > 0" :title="busyHeroes.includes(k) ? $t('Erst nach der Heimkehr der Flotte') : ''" @click="setActive(k, false)">{{ $t('Ins Quartier') }}</button>
              <button v-if="!benched(k)" :class="{ on: gearOpen === k }" @click="gearOpen = gearOpen === k ? '' : k">{{ $t('Ausrüstung') }}</button>
              <button v-if="hasPerks(k)" :disabled="!!busy" @click="respecOpen = respecOpen === k ? '' : k">{{ $t('Fähigkeiten neu verteilen') }}</button>
            </div>
            <p v-if="swapLeft > 0" class="hint">{{ $t('Nächster Wechsel in') }} {{ fmtLeft(swapLeft) }}</p>
            <p v-else-if="benched(k) && !free" class="hint">{{ $t('Alle Plätze belegt: schicke zuerst einen anderen Kommandanten ins Quartier.') }}</p>
            <div v-if="respecOpen === k" class="respec">
              <p>{{ $t('Alle gewählten Fähigkeiten werden zurückgesetzt, du wählst sie danach neu. Das kostet Rohstoffe und Splitter, kein Chronit. Danach 3 Tage Pause für diesen Kommandanten.') }}</p>
              <p class="cost"><span v-for="r in RESOURCE_KEYS" :key="r" :class="[r, { no: live.res[r] < respecCost(heroLevel(xp(k))).res[r] }]">{{ $t(RES_LABEL[r]) }} {{ fmt(respecCost(heroLevel(xp(k))).res[r]) }}</span><span :class="{ no: live.goods.splitter < respecCost(heroLevel(xp(k))).splitter }">✴ {{ respecCost(heroLevel(xp(k))).splitter }}</span></p>
              <button :disabled="!!busy || respecLeft(k) > 0 || !canPay(live.res, live.goods.splitter, respecCost(heroLevel(xp(k))))" @click="respec(k)">{{ respecLeft(k) > 0 ? $t('Pause noch') + ' ' + fmtLeft(respecLeft(k)) : $t('Jetzt neu verteilen') }}</button>
            </div>
            <HeroGear v-if="gearOpen === k && !benched(k)" :hero="k" />
            <!-- Fähigkeiten: auf Stufe 3, 6 und 9 je eine von zwei -->
            <div class="perks">
              <template v-for="(pair, i) in PERKS[k]" :key="i">
                <div v-if="got(k, i)" class="perk got">✦ {{ $t(got(k, i)!.name) }} <small>{{ $t(perkText(got(k, i)!)) }}</small></div>
                <div v-else-if="openPerk(myHeroes[k]) === i" class="choose">
                  <span class="ch">{{ $t(`Stufe ${PERK_LEVELS[i]}: Fähigkeit wählen`) }}</span>
                  <button v-for="(p, j) in pair" :key="j" :disabled="!!busy" :aria-pressed="armed === `p:${k}:${i}:${j}`" :class="{ armed: armed === `p:${k}:${i}:${j}` }" @click="askPerk(k, i, j)">{{ $t(p.name) }} <small>{{ $t(perkText(p)) }}</small><small v-if="armed === `p:${k}:${i}:${j}`" class="ask">{{ $t('Noch einmal tippen zum Wählen. Später nur gegen Splitter änderbar.') }}</small></button>
                </div>
                <div v-else-if="heroLevel(xp(k)) < PERK_LEVELS[i]" class="perk lock">{{ $t(`Stufe ${PERK_LEVELS[i]}: ${pair[0].name} oder ${pair[1].name}`) }}</div>
              </template>
            </div>
            <button class="logbtn" @click="logOpen = logOpen === k ? '' : k">{{ $t(`📖 Logbuch (${LOGBOOK[k].filter((e) => heroLevel(xp(k)) >= e.lv).length}/${LOGBOOK[k].length})`) }}</button>
            <ol v-if="logOpen === k" class="log">
              <li v-for="e in LOGBOOK[k]" :key="e.lv" :class="{ locked: heroLevel(xp(k)) < e.lv }">
                <b>{{ $t(e.title) }}</b>
                <p v-if="heroLevel(xp(k)) >= e.lv">{{ $t(e.text) }}</p>
                <p v-else>{{ $t(`🔒 Ab Stufe ${e.lv}`) }}</p>
              </li>
            </ol>
          </template>
          <template v-else>
            <p class="eff">{{ $t(`${heroEffect(k, 1)} auf Stufe 1, bis ${heroEffect(k, HERO_MAX)}`) }}</p>
            <p v-if="free && cost" class="cost"><span v-for="r in RESOURCE_KEYS" :key="r" :class="[r, { no: live.res[r] < cost.res[r] }]">{{ $t(RES_LABEL[r]) }} {{ fmt(cost.res[r]) }}</span><span :class="{ no: live.goods.splitter < cost.splitter }">✴ {{ cost.splitter }}</span></p>
            <p v-if="free && lackLine" class="hint lack">{{ lackLine }}</p>
            <button v-if="free" class="rec" :disabled="!!busy || !affordable" @click="recruit(k)">{{ cost ? $t('Anwerben') : $t('Kostenlos anwerben') }}</button>
            <p v-else class="lock"><Lock :size="12" /> {{ slots ? $t('Kein freier Platz') : $t(`Ab Kolossherz ${HERO_UNLOCK_HERZ}`) }}</p>
          </template>
        </div>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.armed { outline: 2px solid #ffd76a; }
.ask { display: block; color: #ffe9a8; }
.heroes { display: grid; gap: 8px; }
.lead { margin: 0; font-size: 12px; color: var(--muted); line-height: 1.45; }
.lead summary { cursor: pointer; min-height: 32px; display: flex; align-items: center; font-weight: 600; color: #c9b6ff; }
.lead p { margin: 0 0 4px; }
.empty { margin: 0; display: flex; align-items: center; gap: 5px; font-size: 12px; color: var(--gold); }
.xpt { margin: 0; font-size: 10.5px; color: var(--muted); }
.lack { color: #ffb36a; }
.sortbar { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 11.5px; color: var(--muted); }
.sortbar button { min-height: 40px; padding: 4px 12px !important; border-radius: 999px !important; font-size: 12px; }
.sortbar button.on { border-color: var(--cyan) !important; color: var(--cyan); }
.slots { margin: 0; font-size: 12px; color: #c9b6ff; }
.hlist { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
.hlist > li { display: grid; grid-template-columns: 52px 1fr; gap: 10px; padding: 10px; border-radius: 14px; background: linear-gradient(160deg, rgba(28,36,78,0.55), rgba(10,14,34,0.55)); border: 1px solid rgba(150,180,255,0.14); }
.hlist > li.own { border-color: color-mix(in srgb, var(--hc) 45%, transparent); box-shadow: 0 0 18px color-mix(in srgb, var(--hc) 14%, transparent); }
.por { position: relative; width: 52px; height: 52px; border-radius: 16px; display: grid; place-items: center; color: var(--hc);
  background: radial-gradient(circle at 35% 30%, color-mix(in srgb, var(--hc) 40%, transparent), rgba(8,11,28,0.9) 70%); border: 1px solid color-mix(in srgb, var(--hc) 55%, transparent); }
li:not(.own) .por { filter: grayscale(0.6); opacity: 0.7; }
.por .pimg { position: absolute; inset: 0; border-radius: 16px; }
.hlist > li:not(.own) .pimg { filter: grayscale(0.7) brightness(0.7); }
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
.rec { margin-top: 3px; min-height: 40px; padding: 6px 12px; border-radius: 10px; font-weight: 700; }
.rec:not(:disabled) { color: #0a0a18; border: none; background: linear-gradient(100deg, var(--hc), #fff 140%); }
.perks { display: grid; gap: 4px; margin-top: 4px; }
.perk { font-size: 11.5px; padding: 4px 8px; border-radius: 9px; border: 1px dashed rgba(170,190,255,0.25); color: var(--muted); }
.perk.got { border: 1px solid color-mix(in srgb, var(--hc) 50%, transparent); color: #fff; background: color-mix(in srgb, var(--hc) 14%, transparent); }
.perk small, .choose small { color: var(--mint); margin-left: 4px; }
.choose { display: grid; gap: 4px; padding: 6px; border-radius: 10px; border: 1px solid color-mix(in srgb, var(--hc) 60%, transparent); background: color-mix(in srgb, var(--hc) 10%, transparent); animation: pulseC 1.6s ease-in-out infinite; }
@keyframes pulseC { 50% { box-shadow: 0 0 14px color-mix(in srgb, var(--hc) 40%, transparent); } }
.choose .ch { font-size: 11px; color: var(--hc); font-weight: 700; }
.choose button { text-align: left; min-height: 40px; padding: 6px 9px; border-radius: 9px; font-size: 12px; }
.logbtn { justify-self: start; margin-top: 4px; min-height: 40px; padding: 3px 12px !important; border-radius: 999px !important; font-size: 11.5px; }
.log { list-style: none; margin: 2px 0 0; padding: 0; display: grid; gap: 6px; }
.log li { display: block; padding: 6px 8px; border-radius: 10px; background: rgba(4,6,18,0.5); border-left: 2px solid var(--hc); font-size: 11.5px; }
.log li.locked { opacity: 0.5; border-left-color: rgba(170,190,255,0.3); }
.log p { margin: 2px 0 0; color: #c8d0ec; line-height: 1.45; }
.acts { display: flex; flex-wrap: wrap; gap: 5px; margin-top: 2px; }
.acts button { min-height: 40px; padding: 4px 12px !important; border-radius: 999px !important; font-size: 11.5px; }
.acts button.on { border-color: var(--hc) !important; }
.hint { margin: 0; font-size: 11px; color: var(--muted); }
.respec { display: grid; gap: 5px; padding: 8px; border-radius: 10px; border: 1px solid rgba(255,138,224,0.35); background: rgba(255,138,224,0.06); }
.respec p { margin: 0; font-size: 11.5px; color: #c8d0ec; line-height: 1.45; }
.respec button { justify-self: start; padding: 6px 12px; border-radius: 10px; font-size: 12px; }
li.bench .por { filter: grayscale(0.5); opacity: 0.8; }
.lock { margin: 2px 0 0; display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; color: var(--muted); }
</style>
