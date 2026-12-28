<script setup lang="ts">
// Paket p6: Banner, Herdenbauwerk und Wochen-Rollen der Herde (eigene Komponente, damit HerdTab klein bleibt).
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { Landmark, Flag, Users, Check } from 'lucide-vue-next'
import { api, failMsg } from '../firebase'
import { fmt } from '../format'
import { toast } from '../toast'
import { t } from '../i18n'
import type { Herd } from '../shared/herds'
import { weekId } from '../shared/sternenruf'
import {
  MONUMENT_MAX, MONUMENT_BONUS_PER_LEVEL, MONUMENT_WEIGHT, monumentCost, monumentPoints, monumentMult,
  BANNER_COLORS, BANNER_ICONS, BANNER_PATTERNS, bannerOf,
  ROLE_KEYS, ROLE_INFO, ROLE_CHRONIT, ROLE_MEMBER_CAP, roleViews, rolesOf, type HerdRoleKind,
} from '../shared/p6herd'
import P6Banner from './P6Banner.vue'

const props = defineProps<{ herd: Herd; myId: string; res: { erz: number; kristall: number; plasma: number }; canManage: boolean; now: number }>()

const busy = ref(false)
const error = ref('')
async function run(fn: () => Promise<unknown>, ok = '') {
  error.value = ''; busy.value = true
  try { await fn(); if (ok) toast(ok, '', 'success', 3500) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}

// ── Banner ──
const draft = reactive({ ...bannerOf(props.herd.banner) })
watch(() => props.herd.banner, (b) => Object.assign(draft, bannerOf(b)))
const PATTERN_NAME: Record<string, string> = { none: 'Ohne', stripes: 'Streifen', rings: 'Ringe', stars: 'Sterne' }
const dirty = computed(() => { const b = bannerOf(props.herd.banner); return b.c !== draft.c || b.c2 !== draft.c2 || b.i !== draft.i || b.p !== draft.p })
const saveBanner = () => run(() => api.setHerdBanner({ c: draft.c, c2: draft.c2, i: draft.i, p: draft.p }), t('Banner gespeichert'))

// ── Herdenbauwerk ──
const RES_NAME = { erz: 'Erz', kristall: 'Kristall', plasma: 'Plasma' } as const
const RES_KEYS = ['erz', 'kristall', 'plasma'] as const
const lvl = computed(() => props.herd.monument?.level ?? 0)
const done = computed(() => lvl.value >= MONUMENT_MAX)
const need = computed(() => done.value ? 0 : monumentCost(lvl.value + 1))
const have = computed(() => done.value ? 0 : props.herd.monument?.pts ?? 0)
const pct = computed(() => done.value ? 100 : Math.min(100, Math.round((have.value / Math.max(1, need.value)) * 100)))
const bonus = computed(() => Math.round((monumentMult(props.herd.monument) - 1) * 100))
const donors = computed(() => Object.entries(props.herd.monument?.donors ?? {})
  .filter(([u]) => props.herd.members.includes(u))
  .map(([u, v]) => ({ uid: u, name: props.herd.memberNames[u] ?? '?', v }))
  .sort((a, b) => b.v - a.v))
const give = reactive({ erz: 0, kristall: 0, plasma: 0 })
const givePts = computed(() => monumentPoints({ erz: Math.floor(give.erz || 0), kristall: Math.floor(give.kristall || 0), plasma: Math.floor(give.plasma || 0) }))
function doDonate() {
  const res = { erz: Math.floor(give.erz || 0), kristall: Math.floor(give.kristall || 0), plasma: Math.floor(give.plasma || 0) }
  void run(async () => {
    const r = await api.donateMonument({ res })
    give.erz = 0; give.kristall = 0; give.plasma = 0
    if (r.data.ups) toast(t('Herdenbauwerk wächst'), t(`Stufe ${r.data.level}: alle Mitglieder fördern ${r.data.level} % mehr.`), 'epic', 5000)
  }, t('Danke! Deine Spende steckt im Bauwerk.'))
}

// ── Rollen der Woche ──
const wk = computed(() => weekId(props.now))
const roles = computed(() => rolesOf(props.herd.roles, wk.value))
const myPick = computed<HerdRoleKind | null>(() => roles.value.picks[props.myId]?.role ?? null)
const views = computed(() => roleViews(props.herd.roles, wk.value, props.herd.members))
const myView = computed(() => views.value.find((v) => v.role === myPick.value) ?? null)
const myProg = computed(() => Math.min(ROLE_MEMBER_CAP, roles.value.prog[props.myId] ?? 0))
const CLAIM_KEY = 'km-p6-roleclaimed'
const claimedWk = ref(((): string => { try { return localStorage.getItem(CLAIM_KEY) ?? '' } catch { return '' } })())
const canClaim = computed(() => !!myView.value?.done && myProg.value >= 1 && claimedWk.value !== wk.value)
const SYNC_KEY = 'km-p6-rolesync'
async function sync(force = false) {
  if (!myPick.value) return
  let last = 0
  try { last = Number(localStorage.getItem(SYNC_KEY) ?? 0) } catch { /* privat */ }
  if (!force && Date.now() - last < 10 * 60_000) return
  try { localStorage.setItem(SYNC_KEY, String(Date.now())) } catch { /* privat */ }
  try { await api.syncHerdRole() } catch (e) { if (force) error.value = failMsg(e) }
}
onMounted(() => { void sync() })
watch(myPick, (p, o) => { if (p && !o) { try { localStorage.setItem(SYNC_KEY, String(Date.now())) } catch { /* privat */ } } })
const pick = (r: HerdRoleKind) => run(() => api.pickHerdRole({ role: r }), t('Rolle gewählt'))
async function claim() {
  await run(async () => { await api.syncHerdRole(); await api.claimHerdRole() }, t(`Belohnung abgeholt: +${ROLE_CHRONIT} Chronit`))
  if (!error.value) { claimedWk.value = wk.value; try { localStorage.setItem(CLAIM_KEY, wk.value) } catch { /* privat */ } }
  else if (error.value.includes('schon abgeholt')) { claimedWk.value = wk.value; try { localStorage.setItem(CLAIM_KEY, wk.value) } catch { /* privat */ } }
}
const roleName = (r: HerdRoleKind) => t(ROLE_INFO[r].name)
</script>

<template>
  <div class="p6x">
    <h4 data-sec="monument"><Landmark :size="15" /> {{ $t('Herdenbauwerk') }} <small>{{ $t(`Stufe ${lvl}/${MONUMENT_MAX}`) }}</small></h4>
    <p class="d">{{ $t(`Mit Rohstoffspenden bauen alle gemeinsam ein Bauwerk. Jede Stufe gibt allen Mitgliedern +${MONUMENT_BONUS_PER_LEVEL * 100} % Förderung (höchstens +${MONUMENT_BONUS_PER_LEVEL * 100 * MONUMENT_MAX} %).`) }}</p>
    <div class="mon">
      <div class="bar" role="progressbar" :aria-label="$t('Fortschritt des Herdenbauwerks')" aria-valuemin="0" :aria-valuemax="need || 1" :aria-valuenow="have"><i :style="{ width: pct + '%' }" /></div>
      <p class="d" role="status">
        <b>{{ $t(`Jetzt +${bonus} % Förderung für alle`) }}</b>
        <template v-if="!done"> · {{ $t(`Nächste Stufe: ${fmt(have)} von ${fmt(need)} Punkten`) }}</template>
        <template v-else> · {{ $t('Vollendet!') }}</template>
      </p>
      <form v-if="!done" class="don" @submit.prevent="doDonate">
        <label v-for="r in RES_KEYS" :key="r">{{ $t(RES_NAME[r]) }}
          <input v-model.number="give[r]" type="number" min="0" :max="Math.floor(res[r])" inputmode="numeric" />
        </label>
        <button :disabled="busy || givePts <= 0">{{ $t('Ins Bauwerk spenden') }}</button>
        <small class="d">{{ $t(`Wert: ${fmt(givePts)} Punkte (Erz ${MONUMENT_WEIGHT.erz}, Kristall ${MONUMENT_WEIGHT.kristall}, Plasma ${MONUMENT_WEIGHT.plasma} je Stück)`) }}</small>
      </form>
      <ol v-if="donors.length" class="donors" :aria-label="$t('Spender')">
        <li v-for="(d, i) in donors.slice(0, 10)" :key="d.uid" :class="{ me: d.uid === myId }"><span class="no">{{ i + 1 }}</span><span class="nm">{{ d.name }}</span><span class="v">{{ fmt(d.v) }}</span></li>
      </ol>
      <p v-else class="d">{{ $t('Noch niemand hat gespendet.') }}</p>
    </div>

    <h4 data-sec="roles"><Users :size="15" /> {{ $t('Rollen dieser Woche') }}</h4>
    <p class="d">{{ $t('Wähle einmal pro Woche eine Rolle. Passende Taten zählen für das gemeinsame Rollenziel. Ist es erreicht, holen alle Beitragenden eine kleine Belohnung ab. Neue Woche ab Montag.') }}</p>
    <ul class="roles">
      <li v-for="v in views" :key="v.role" :class="{ mine: myPick === v.role, done: v.done }">
        <div class="rh"><strong>{{ roleName(v.role) }}</strong><span class="pk">{{ $t(`${v.picked} dabei`) }}</span><Check v-if="v.done" :size="14" class="ck" /></div>
        <p class="d">{{ $t(ROLE_INFO[v.role].desc) }}</p>
        <div class="bar" role="progressbar" :aria-label="roleName(v.role)" aria-valuemin="0" :aria-valuemax="v.target" :aria-valuenow="Math.min(v.total, v.target)"><i :style="{ width: Math.min(100, (v.total / Math.max(1, v.target)) * 100) + '%' }" /></div>
        <small class="d">{{ v.picked ? $t(`${v.total} von ${v.target} Punkten`) : $t('Noch niemand hat diese Rolle gewählt.') }}</small>
        <button v-if="!myPick" :disabled="busy" @click="pick(v.role)">{{ $t('Diese Rolle wählen') }}</button>
        <small v-else-if="myPick === v.role" class="you">{{ $t(`Deine Rolle · dein Beitrag ${myProg} von ${ROLE_MEMBER_CAP}`) }}</small>
      </li>
    </ul>
    <div v-if="myPick" class="rolebar">
      <button :disabled="busy" @click="sync(true)">{{ $t('Fortschritt aktualisieren') }}</button>
      <button v-if="canClaim" :disabled="busy" class="ok" @click="claim">{{ $t(`+${ROLE_CHRONIT} Chronit und Rohstoffe abholen`) }}</button>
      <small v-else-if="claimedWk === wk" class="d">{{ $t('Belohnung dieser Woche abgeholt.') }}</small>
    </div>

    <h4 data-sec="banner"><Flag :size="15" /> {{ $t('Herdenbanner') }}</h4>
    <div class="ban">
      <P6Banner :banner="canManage ? draft : herd.banner" size="lg" />
      <div v-if="canManage" class="edit">
        <div class="sw" role="group" :aria-label="$t('Hauptfarbe')"><button v-for="(c, i) in BANNER_COLORS" :key="'a' + i" type="button" :class="{ on: draft.c === i }" :style="{ background: c }" :aria-label="$t(`Hauptfarbe ${i + 1}`)" :aria-pressed="draft.c === i" @click="draft.c = i" /></div>
        <div class="sw" role="group" :aria-label="$t('Zweitfarbe')"><button v-for="(c, i) in BANNER_COLORS" :key="'b' + i" type="button" :class="{ on: draft.c2 === i }" :style="{ background: c }" :aria-label="$t(`Zweitfarbe ${i + 1}`)" :aria-pressed="draft.c2 === i" @click="draft.c2 = i" /></div>
        <div class="ic" role="group" :aria-label="$t('Symbol')"><button v-for="ic in BANNER_ICONS" :key="ic" type="button" :class="{ on: draft.i === ic }" :aria-pressed="draft.i === ic" :aria-label="ic" @click="draft.i = ic"><P6Banner :banner="{ c: 11, c2: 10, i: ic, p: 'none' }" size="xs" /></button></div>
        <div class="pt" role="group" :aria-label="$t('Muster')"><button v-for="p in BANNER_PATTERNS" :key="p" type="button" :class="{ on: draft.p === p }" :aria-pressed="draft.p === p" @click="draft.p = p">{{ $t(PATTERN_NAME[p]) }}</button></div>
        <button :disabled="busy || !dirty" @click="saveBanner">{{ $t('Banner speichern') }}</button>
      </div>
      <p v-else class="d">{{ $t('Anführer und Offiziere stellen das Banner ein.') }}</p>
    </div>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.p6x h4 { display: flex; align-items: center; gap: 6px; margin: 14px 0 6px; font-family: var(--display); color: var(--gold); }
.p6x h4 small { color: var(--muted); font: 600 11.5px var(--font); }
.d { margin: 3px 0 6px; font-size: 12px; color: var(--muted); }
.bar { height: 8px; border-radius: 999px; background: rgba(255,255,255,0.08); overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--cyan), var(--violet), var(--pink)); transition: width 400ms cubic-bezier(.2,.8,.3,1); }
.mon, .ban, .roles li { padding: 10px 12px; border-radius: 14px; background: linear-gradient(160deg, rgba(20,26,60,0.55), rgba(8,11,28,0.65)); border: 1px solid var(--line, rgba(120,160,255,0.18)); }
.don { display: flex; flex-wrap: wrap; gap: 6px 8px; align-items: end; margin: 8px 0; }
.don label { display: grid; gap: 2px; font-size: 11.5px; color: var(--muted); }
.don input { width: 86px; background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 5px; min-width: 0; }
.don small { flex-basis: 100%; }
.donors { list-style: none; margin: 6px 0 0; padding: 0; display: grid; gap: 3px; }
.donors li { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; gap: 6px; font-size: 12px; padding: 3px 6px; border-radius: 8px; background: rgba(255,255,255,0.03); }
.donors li.me { background: rgba(125,255,176,0.1); }
.donors .no { color: var(--muted); text-align: center; } .donors .v { color: var(--gold); font-variant-numeric: tabular-nums; } .donors .nm { overflow-wrap: anywhere; }
.roles { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 8px; }
.roles li { display: grid; gap: 4px; align-content: start; }
.roles li.mine { border-color: rgba(125,255,176,0.55); box-shadow: 0 0 16px rgba(125,255,176,0.12); }
.roles li.done .bar i { background: var(--mint); }
.rh { display: flex; align-items: center; gap: 8px; } .rh .pk { margin-left: auto; font-size: 11px; color: var(--muted); } .ck { color: var(--mint); }
.you { color: var(--mint); }
.rolebar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 8px; }
.ban { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; }
.edit { display: grid; gap: 8px; min-width: 0; flex: 1; }
.sw { display: flex; flex-wrap: wrap; gap: 5px; }
.sw button { width: 24px; height: 24px; min-height: 0; padding: 0; border-radius: 50%; border: 2px solid transparent; }
.sw button.on { border-color: #fff; box-shadow: 0 0 10px rgba(255,255,255,0.4); }
.ic { display: flex; flex-wrap: wrap; gap: 5px; }
.ic button { width: 34px; height: 38px; min-height: 0; padding: 0; display: grid; place-items: center; border-radius: 10px; }
.ic button.on, .pt button.on { border-color: var(--gold); box-shadow: 0 0 12px rgba(255,215,106,0.25); }
.pt { display: flex; flex-wrap: wrap; gap: 5px; } .pt button { padding: 4px 10px; border-radius: 999px; font-size: 12px; }
.err { color: #ff8a8a; margin: 6px 0 0; }
@media (max-width: 760px) { .roles { grid-template-columns: 1fr; } .don input { width: 78px; } }
@media (max-height: 520px) { .roles { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
</style>
