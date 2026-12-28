<script setup lang="ts">
// Paket k2: „Herde ausbauen“. Wochenbericht, Erfolge, Planer, Forschung und Lager, Kartenziel, Aushang und Rechte in einer Komponente.
// Liest nur das schon abonnierte Herdendokument (keine zusätzlichen Listener).
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { Trophy, ScrollText, Target, Megaphone, KeyRound, CalendarDays, FlaskConical, Rocket, Sword, Flame, Skull, Landmark, Crown, Gem, Anchor, Star, Zap, Compass, Shield, Heart, X } from 'lucide-vue-next'
import { api } from '../firebase'
import { fmt } from '../format'
import { lang, t } from '../i18n'
import { useK2Run } from '../k2run'
import type { Colossus } from '../shared/world'
import type { Herd, HerdRes } from '../shared/herds'
import {
  K2_ACH, K2_ACT_NAME, K2_GOAL_NAME, K2_RECRUIT_ACT, K2_RECRUIT_GOAL, K2_RIGHTS, K2_RIGHT_NAME, K2_RIGHT_OPTIONS, K2_MIN_NAME, K2_RANK_NAME, K2_RECRUITS_MAX,
  achNew, k2Can, k2Of, k2Rank, permOf, weeklyReport, type K2Act, type K2Goal, type K2Min,
} from '../shared/k2herd'
import { weekId } from '../shared/sternenruf'
import K2Plan from './K2Plan.vue'
import K2Eco from './K2Eco.vue'
import K2Badges from './K2Badges.vue'

const props = defineProps<{ herd: Herd; myId: string; res: HerdRes; now: number; allColossi: Colossus[] }>()
const { busy, error, run } = useK2Run()
const k2 = computed(() => k2Of(props.herd))
const isLeader = computed(() => props.herd.leader === props.myId)

// ── Wochenbericht: beim ersten Öffnen nach Montag ──
const REP_KEY = 'km-k2-rep-' + props.herd.id
const seen = ref(((): string => { try { return localStorage.getItem(REP_KEY) ?? '' } catch { return '' } })())
const report = computed(() => weeklyReport(props.herd, props.now))
const showReport = computed(() => !!report.value && seen.value !== report.value.week && weekId(props.now) !== report.value.week)
function closeReport() { if (!report.value) return; seen.value = report.value.week; try { localStorage.setItem(REP_KEY, report.value.week) } catch { /* privat */ } }
const achName = (key: string) => { const a = K2_ACH.find((x) => x.key === key); return a ? t(a.name) : key }

// ── Erfolge: der Server rechnet nach und trägt ein ──
const ICONS = { rocket: Rocket, sword: Sword, flame: Flame, skull: Skull, landmark: Landmark, crown: Crown, gem: Gem, anchor: Anchor, star: Star, zap: Zap, compass: Compass, shield: Shield, heart: Heart } as const
const achViews = computed(() => K2_ACH.map((a) => {
  const [cur, max] = a.progress(props.herd)
  return { a, cur: Math.min(cur, max), max, at: k2.value.ach?.[a.key] ?? 0, done: cur >= max }
}))
const doneCount = computed(() => achViews.value.filter((v) => v.at).length)
let lastSync = ''
async function syncAch() {
  const keys = achNew(props.herd).join(',')
  if (!keys || keys === lastSync) return
  lastSync = keys
  try { await api.k2Achieve() } catch { /* nächster Versuch beim nächsten Öffnen */ }
}
onMounted(() => { void syncAch() })
watch(() => achNew(props.herd).join(','), () => { void syncAch() })

// ── Kartenziel ──
const canTarget = computed(() => k2Can(props.herd, props.myId, 'target'))
const target = computed(() => k2.value.target ?? null)
const q = ref('')
const hits = computed(() => {
  const s = q.value.trim().toLowerCase()
  if (s.length < 2) return []
  return props.allColossi.filter((c) => c.name.toLowerCase().includes(s)).slice(0, 8)
})
const setTarget = (id: string) => run(async () => { await api.k2Target({ id }); q.value = '' }, t('Herdenziel gesetzt'))
const clearTarget = () => run(() => api.k2Target({ clear: true }), t('Herdenziel entfernt'))

// ── Aushang ──
const canAd = computed(() => k2Can(props.herd, props.myId, 'ad'))
const ad = reactive({ on: false, lang: lang.value as string, act: 'mid' as K2Act, goal: 'build' as K2Goal, text: '' })
function loadAd() { const r = k2.value.recruit; if (r) { ad.on = r.on; ad.lang = r.lang; ad.act = r.act; ad.goal = r.goal; ad.text = r.text } }
loadAd()
watch(() => k2.value.recruit, loadAd)
const LANG_NAME: Record<string, string> = { de: 'Deutsch', en: 'English', fr: 'Français' }
const saveAd = () => run(() => api.k2Recruit({ on: ad.on, lang: ad.lang, act: ad.act, goal: ad.goal, text: ad.text }), t('Aushang gespeichert'))

// ── Rechte ──
const draft = reactive<Record<string, K2Min>>({})
function loadPerms() { for (const r of K2_RIGHTS) draft[r] = permOf(props.herd, r) }
loadPerms()
watch(() => k2.value.perms, loadPerms)
const permsDirty = computed(() => K2_RIGHTS.some((r) => draft[r] !== permOf(props.herd, r)))
const savePerms = () => run(() => api.k2Perms({ perms: { ...draft } }), t('Rechte gespeichert'))
const recruits = computed(() => new Set(k2.value.recruits ?? []))
const rankables = computed(() => props.herd.members.filter((m) => m !== props.herd.leader && !props.herd.officers.includes(m)).map((m) => ({ uid: m, name: props.herd.memberNames[m] ?? '?', rec: recruits.value.has(m) })))
const setRecruit = (uid: string, on: boolean) => run(() => api.k2Perms({ recruit: { uid, on } }))
const myRankName = computed(() => t(K2_RANK_NAME[k2Rank(props.herd, props.myId)]))
const iconOf = (n: string) => ICONS[n as keyof typeof ICONS] ?? Star
const pct = (c: number, m: number) => Math.min(100, Math.round((c / Math.max(1, m)) * 100))
</script>

<template>
  <div class="k2">
    <h4 data-sec="k2"><Trophy :size="15" /> {{ $t('Herde ausbauen') }} <K2Badges :herd="herd" /></h4>

    <section v-if="showReport && report" class="rep" role="status" :aria-label="$t('Wochenbericht')">
      <button type="button" class="x" :aria-label="$t('Schließen')" @click="closeReport"><X :size="14" /></button>
      <strong><ScrollText :size="14" /> {{ $t('Wochenbericht') }}</strong>
      <p>{{ report.done ? $t(`Das Wochenziel wurde erreicht: ${fmt(report.pts)} von ${fmt(report.target)} Punkten.`) : $t(`Das Wochenziel wurde knapp verfehlt: ${fmt(report.pts)} von ${fmt(report.target)} Punkten.`) }}</p>
      <p v-if="report.top.length">{{ $t('Die Besten:') }} <template v-for="(b, i) in report.top" :key="i"><b>{{ b.name }}</b> ({{ fmt(b.pts) }})<template v-if="i < report.top.length - 1">, </template></template></p>
      <p v-if="report.ach.length">{{ $t('Neue Erfolge:') }} {{ report.ach.map(achName).join(', ') }}</p>
      <p>{{ $t(`Herdenbauwerk: Stufe ${report.monument}.`) }}</p>
    </section>

    <details class="sec" open>
      <summary><Trophy :size="14" /> {{ $t('Erfolge') }} <small>{{ doneCount }} / {{ K2_ACH.length }}</small></summary>
      <ul class="ach">
        <li v-for="v in achViews" :key="v.a.key" :class="{ got: v.at, ready: !v.at && v.done }">
          <component :is="iconOf(v.a.icon)" :size="18" class="ic" />
          <div class="tx">
            <b>{{ $t(v.a.name) }}</b>
            <small class="d">{{ $t(v.a.desc) }}</small>
            <div v-if="!v.at" class="bar" role="progressbar" :aria-label="$t(v.a.name)" aria-valuemin="0" :aria-valuemax="v.max" :aria-valuenow="v.cur"><i :style="{ width: pct(v.cur, v.max) + '%' }" /></div>
          </div>
        </li>
      </ul>
    </details>

    <details class="sec">
      <summary><CalendarDays :size="14" /> {{ $t('Planer') }}</summary>
      <K2Plan :herd="herd" :my-id="myId" :now="now" />
    </details>

    <details class="sec">
      <summary><FlaskConical :size="14" /> {{ $t('Forschung und Lager') }}</summary>
      <K2Eco :herd="herd" :my-id="myId" :res="res" :now="now" />
    </details>

    <details class="sec">
      <summary><Target :size="14" /> {{ $t('Herdenziel auf der Karte') }}</summary>
      <p class="d">{{ $t('Der Anführer markiert einen Koloss. Alle Mitglieder sehen die Markierung auf der Sternenkarte.') }}</p>
      <div v-if="target" class="tg"><Target :size="16" /> <b>{{ target.label }}</b> <small class="d">{{ $t(`gesetzt von ${target.by}`) }}</small>
        <button v-if="canTarget" type="button" class="ghost" :disabled="busy" @click="clearTarget">{{ $t('Entfernen') }}</button>
      </div>
      <p v-else class="d">{{ $t('Gerade ist kein Ziel markiert.') }}</p>
      <div v-if="canTarget" class="srch">
        <label>{{ $t('Koloss suchen') }}<input v-model="q" maxlength="40" :placeholder="$t('Name eingeben')" /></label>
        <ul v-if="hits.length"><li v-for="c in hits" :key="c.id"><button type="button" :disabled="busy" @click="setTarget(c.id)">{{ c.name }}<template v-if="c.herdTag"> [{{ c.herdTag }}]</template></button></li></ul>
        <small v-else-if="q.trim().length >= 2" class="d">{{ $t('Kein Koloss gefunden.') }}</small>
      </div>
    </details>

    <details class="sec">
      <summary><Megaphone :size="14" /> {{ $t('Rekrutierungs-Aushang') }} <small>{{ k2.recruit?.on ? $t('hängt aus') : $t('aus') }}</small></summary>
      <p class="d">{{ $t('Der Aushang erscheint in der Herdensuche. Spieler ohne Herde sehen passende Gesuche zuerst.') }}</p>
      <form v-if="canAd" class="frm" @submit.prevent="saveAd">
        <label class="chk"><input v-model="ad.on" type="checkbox" /> {{ $t('Aushang aktiv') }}</label>
        <label>{{ $t('Sprache') }}<select v-model="ad.lang"><option v-for="(n, k) in LANG_NAME" :key="k" :value="k">{{ n }}</option></select></label>
        <label>{{ $t('Aktivität') }}<select v-model="ad.act"><option v-for="a in K2_RECRUIT_ACT" :key="a" :value="a">{{ $t(K2_ACT_NAME[a]) }}</option></select></label>
        <label>{{ $t('Ziel') }}<select v-model="ad.goal"><option v-for="g in K2_RECRUIT_GOAL" :key="g" :value="g">{{ $t(K2_GOAL_NAME[g]) }}</option></select></label>
        <label class="wide">{{ $t('Kurztext') }}<input v-model="ad.text" maxlength="120" /></label>
        <button :disabled="busy">{{ $t('Aushang speichern') }}</button>
      </form>
      <p v-else class="d">{{ $t('Anführer und Offiziere (je nach Rechten) bearbeiten den Aushang.') }}</p>
    </details>

    <details class="sec">
      <summary><KeyRound :size="14" /> {{ $t('Rechte und Ränge') }} <small>{{ $t(`Du: ${myRankName}`) }}</small></summary>
      <p class="d">{{ $t('Rechte stellt nur der Anführer ein. Der Rang „Rekrut“ hat keine Verwaltungsrechte und kleinere Tageslimits im Lager.') }}</p>
      <ul class="perms">
        <li v-for="r in K2_RIGHTS" :key="r">
          <span>{{ $t(K2_RIGHT_NAME[r]) }}</span>
          <select v-if="isLeader" v-model="draft[r]" :aria-label="$t(K2_RIGHT_NAME[r])"><option v-for="m in K2_RIGHT_OPTIONS[r]" :key="m" :value="m">{{ $t(K2_MIN_NAME[m]) }}</option></select>
          <b v-else>{{ $t(K2_MIN_NAME[permOf(herd, r)]) }}</b>
        </li>
      </ul>
      <button v-if="isLeader" :disabled="busy || !permsDirty" @click="savePerms">{{ $t('Rechte speichern') }}</button>
      <template v-if="isLeader && rankables.length">
        <p class="d">{{ $t(`Rekruten (höchstens ${K2_RECRUITS_MAX}):`) }}</p>
        <ul class="rec"><li v-for="m in rankables" :key="m.uid"><span>{{ m.name }}</span><button type="button" :class="{ on: m.rec }" :aria-pressed="m.rec" :disabled="busy" @click="setRecruit(m.uid, !m.rec)">{{ m.rec ? $t('Rekrut') : $t('Mitglied') }}</button></li></ul>
      </template>
    </details>
    <p v-if="error" class="err" role="alert">{{ error }}</p>
  </div>
</template>

<style scoped>
.k2 h4 { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin: 14px 0 6px; font-family: var(--display); color: var(--gold); }
.d { margin: 3px 0 6px; font-size: 12px; color: var(--muted); }
.rep { position: relative; display: grid; gap: 4px; padding: 11px 36px 11px 13px; margin-bottom: 8px; border-radius: 14px; background: linear-gradient(160deg, rgba(60,50,110,0.55), rgba(8,11,28,0.7)); border: 1px solid rgba(255,215,106,0.4); box-shadow: 0 0 22px rgba(255,215,106,0.1); }
.rep strong { display: flex; align-items: center; gap: 6px; color: var(--gold); } .rep p { margin: 0; font-size: 13px; }
.rep .x { position: absolute; top: 6px; right: 6px; width: 28px; height: 28px; min-height: 0; padding: 0; display: grid; place-items: center; border-radius: 50%; }
.sec { margin: 6px 0; border-radius: 14px; border: 1px solid var(--line, rgba(120,160,255,0.18)); background: linear-gradient(160deg, rgba(20,26,60,0.45), rgba(8,11,28,0.55)); padding: 0 12px 10px; }
.sec > summary { display: flex; align-items: center; gap: 7px; cursor: pointer; padding: 10px 0; font-weight: 600; list-style: none; min-height: 40px; }
.sec > summary::-webkit-details-marker { display: none; }
.sec > summary small { margin-left: auto; color: var(--muted); font-weight: 500; }
.ach { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 6px; }
.ach li { display: flex; gap: 10px; align-items: flex-start; padding: 8px 10px; border-radius: 12px; background: rgba(255,255,255,0.03); opacity: 0.75; }
.ach li.got { opacity: 1; border: 1px solid rgba(255,215,106,0.4); } .ach li.got .ic { color: var(--gold); }
.ach li.ready .ic { color: var(--cyan); }
.ach .tx { display: grid; gap: 2px; min-width: 0; flex: 1; } .ach .ic { flex: none; margin-top: 2px; color: var(--muted); }
.bar { height: 6px; border-radius: 999px; background: rgba(255,255,255,0.08); overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, var(--cyan), var(--violet)); transition: width 400ms cubic-bezier(.2,.8,.3,1); }
.tg { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 12px; background: rgba(255,215,106,0.08); color: var(--gold); }
.tg .ghost { margin-left: auto; }
.srch { display: grid; gap: 6px; margin-top: 8px; } .srch label, .frm label { display: grid; gap: 2px; font-size: 11.5px; color: var(--muted); }
.srch ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; } .srch li button { padding: 5px 10px; border-radius: 999px; font-size: 12px; }
input, select { background: #0d1430; color: #fff; border: 1px solid #3a4a8a; border-radius: 8px; padding: 6px; min-width: 0; font: inherit; }
.frm { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 8px; align-items: end; } .frm .wide, .frm button { grid-column: 1 / -1; }
.frm .chk { display: flex; align-items: center; gap: 6px; grid-column: 1 / -1; } .frm .chk input { width: 18px; height: 18px; }
.perms, .rec { list-style: none; margin: 0 0 8px; padding: 0; display: grid; gap: 4px; }
.perms li, .rec li { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 4px 8px; border-radius: 8px; background: rgba(255,255,255,0.03); font-size: 12.5px; }
.rec button { padding: 3px 10px; border-radius: 999px; font-size: 12px; min-height: 30px; } .rec button.on { border-color: var(--gold); }
.ghost { background: transparent; }
.err { color: #ff8a8a; margin: 6px 0 0; }
@media (max-width: 760px) { .ach { grid-template-columns: 1fr; } }
@media (prefers-reduced-motion: reduce) { .bar i { transition: none; } }
</style>
