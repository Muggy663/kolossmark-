<script setup lang="ts">
import { sternResearchMult } from '../shared/factions'
import { computed, ref, watch } from 'vue'
import { GENES, BRANCHES, geneCost, geneTime, geneCap, geneUnlocked, type GeneKey, type BranchKey } from '../shared/genome'
import { relayResearch, RESOURCE_KEYS, WORLD_SPEED, speedCost, speedFree, refundShare, hasLab2, LAB2_COST, type PlayerState } from '../shared/economy'
import QueueActions from './QueueActions.vue'
import TipBox from './TipBox.vue'
import ReqList from './ReqList.vue'
import { requirementsMet, geneTarget } from '../shared/requirements'
import { jumpFocus, isJumpHl, requestJump } from '../reqJump'
import { api, errMsg, failMsg } from '../firebase'
import { RES_LABEL, fmt, fmtDur, lackOf } from '../format'
import { ratesPerHour, etaAfford, clockAt } from '../shared/r5util'
import { intlLocale } from '../i18n'
import { useConfirmFx } from '../confirmFx'
import { t } from '../i18n'
import { toast } from '../toast'
import { keepAnchor } from '../subscroll'
import BerufungCard from './BerufungCard.vue'
import SongCard from './SongCard.vue'
import P9SpecCard from './P9SpecCard.vue'
import type { SongState } from '../shared/song'
import type { BerufungKey } from '../shared/berufung'

const props = defineProps<{ live: PlayerState; now: number; berufung?: BerufungKey | null; berufungAt?: number; song?: SongState | null }>()
const busy = ref(false)
const error = ref('')
const lab = computed(() => props.live.buildings.genlabor)
/** Alle Voraussetzungen für die nächste Stufe (Vorstufe im Baum, Gebäude und andere Gene). */
const reqOf = (g: GeneKey) => requirementsMet(props.live, geneTarget(g, props.live.genes[g] + 1))
/** Gesperrtes Gen: erste fehlende Voraussetzung zeigen. Gen am Labor-Limit: zum Genlabor. */
function jumpFirst(g: GeneKey) {
  const m = reqOf(g).missing[0]
  if (m) requestJump({ kind: m.kind, key: m.key, level: m.level })
}
/** Zustand des Knopfes: gesperrt (Wegweiser), am Labor-Limit (Wegweiser), voll, erforschbar. */
const gState = (g: GeneKey) => !geneOpen(g) ? 'lock' : props.live.genes[g] >= GENES[g].maxLevel ? 'max' : props.live.genes[g] >= geneCap(g, lab.value) ? 'cap' : 'go'
const jumpLab = () => requestJump({ kind: 'building', key: 'genlabor' })
/** Anzahl jetzt erforschbarer Gene je Zweig (für den Punkt am Zweigknopf). */
const openIn = (b: (typeof BRANCHES)[number]) => (b.genes as GeneKey[]).filter((g) => geneOpen(g) && props.live.genes[g] < GENES[g].maxLevel && props.live.genes[g] < geneCap(g, lab.value)).length
const geneOpen = (g: GeneKey) => geneUnlocked(g, props.live.genes) && reqOf(g).ok
const { fx, fire, on } = useConfirmFx()

function canAfford(g: GeneKey) {
  const c = geneCost(g, props.live.genes[g] + 1)
  return RESOURCE_KEYS.every((k) => props.live.res[k] >= c[k])
}
async function go(g: GeneKey) {
  busy.value = true; error.value = ''
  const c = geneCost(g, props.live.genes[g] + 1)
  try { await api.research({ gene: g }); fire('g:' + g, c, t('🧬 Forschung läuft')) } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const branch = ref<BranchKey>((localStorage.getItem('km-branch') as BranchKey) || 'bergbau')
watch(branch, (b) => localStorage.setItem('km-branch', b))
/** Zweig wählen, ohne dass die Liste unter dem Finger springt. */
function pickBranch(e: Event, k: BranchKey) { keepAnchor((e.currentTarget as HTMLElement).parentElement, () => { branch.value = k }) }
// Filter „nur erforschbar“ (pro Gerät gemerkt): blendet gesperrte und fertige Gene aus
const onlyOpen = ref(localStorage.getItem('km-gopen') === '1')
watch(onlyOpen, (v) => localStorage.setItem('km-gopen', v ? '1' : '0'))
// Sprung zu einem Gen (aus einer fehlenden Voraussetzung): Zweig des Gens öffnen, Filter ausschalten, der es verstecken könnte
watch(() => jumpFocus.value?.id, () => {
  const j = jumpFocus.value
  if (!j || j.kind !== 'gene') return
  const b = BRANCHES.find((x) => (x.genes as string[]).includes(j.key))
  if (b) branch.value = b.key
  onlyOpen.value = false
}, { immediate: true })
const branchGenes = computed(() => {
  const l = BRANCHES.find((b) => b.key === branch.value)!.genes as GeneKey[]
  return onlyOpen.value ? l.filter((g) => geneOpen(g) && props.live.genes[g] < GENES[g].maxLevel) : l
})
/** Anteil des Preises, der schon im Lager liegt (für den Vorratsbalken). */
const pct = (k: (typeof RESOURCE_KEYS)[number], need: number) => need <= 0 ? 100 : Math.round(Math.min(1, props.live.res[k] / need) * 100)
// Etwa wann reicht der Vorrat? (grob, ohne Gürtel und Resonanz)
const rates = computed(() => ratesPerHour(props.live))
const etaText = (g: GeneKey) => {
  const ms = etaAfford(props.live.res, geneCost(g, props.live.genes[g] + 1), rates.value)
  return ms == null ? '' : ms <= 0 ? '' : ' ' + t(`Etwa in ${fmtDur(ms)} leistbar.`)
}
const doneAt = (ts: number) => clockAt(ts, props.now, intlLocale())
const lab2On = computed(() => hasLab2(props.live, props.now))
const canResearch = (g: GeneKey) => {
  const s = props.live
  if (s.research?.gene === g || s.research2?.gene === g) return false
  return !s.research || (lab2On.value && !s.research2)
}
async function buyLab() {
  busy.value = true; error.value = ''
  try { await api.buyLabSlot() } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
const progress2 = computed(() => {
  const r = props.live.research2
  if (!r) return 0
  const total = geneTime(r.gene, r.level, lab.value, WORLD_SPEED) * relayResearch(props.live.buildings.subraum) * (GENES[r.gene].branch === 'technik' ? sternResearchMult(props.live.rep) : 1)
  return Math.max(0, Math.min(1, 1 - (r.finishAt - props.now) / total))
})
/** Summe der Stufen und mögliches Maximum eines Zweigs. */
const branchSum = (b: (typeof BRANCHES)[number]) => (b.genes as GeneKey[]).reduce((a, g) => a + (props.live.genes[g] ?? 0), 0)
const branchMax = (b: (typeof BRANCHES)[number]) => (b.genes as GeneKey[]).reduce((a, g) => a + GENES[g].maxLevel, 0)
const progress = computed(() => {
  const r = props.live.research
  if (!r) return 0
  const total = geneTime(r.gene, r.level, lab.value, WORLD_SPEED) * relayResearch(props.live.buildings.subraum) * (GENES[r.gene].branch === 'technik' ? sternResearchMult(props.live.rep) : 1)
  return Math.max(0, Math.min(1, 1 - (r.finishAt - props.now) / total))
})
</script>

<template>
  <div class="genome">
    <BerufungCard :herz="live.buildings.nervenzentrum" :current="berufung" :changed-at="berufungAt" :now="now" :chronit="live.chronit" />
    <SongCard :herz="live.buildings.nervenzentrum" :plasma="live.res.plasma" :song="song" :now="now" />
    <P9SpecCard :live="live" :now="now" />
    <p v-if="lab === 0" class="note" v-html="$tr('🧬 Baue ein <strong>Genlabor</strong> (Tab „Bauen“), um das Genom deines Kolosses zu entschlüsseln. Gene verändern den Koloss selbst – dauerhaft.')" />
    <p v-else class="lead">{{ $t(`Genlabor Stufe ${lab}: Gene bis Stufe ${lab * 2} erforschbar.`) }}</p>

    <div v-if="live.research" class="queue">
      {{ GENES[live.research.gene].icon }} {{ $t(GENES[live.research.gene].name) }} → {{ $t(`Stufe ${live.research.level}`) }}
      <strong>{{ fmtDur(live.research.finishAt - now) }}</strong>
      <small class="done">{{ $t(`fertig um ${doneAt(live.research.finishAt)}`) }}</small>
      <div class="pbar" role="progressbar" :aria-label="$t('Forschungsfortschritt')" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(progress * 100)"><div class="pfill" :style="{ width: progress * 100 + '%' }" /></div>
      <QueueActions kind="research" :cost="speedCost(live, 'research', now)" :free="speedFree(live, 'research', now)" :chronit="live.chronit" :refund="refundShare(live, 'research', 0, now)" />
    </div>
    <div v-if="live.research2" class="queue q2">
      <span class="slot">{{ $t('2. Labor') }}</span> {{ GENES[live.research2.gene].icon }} {{ $t(GENES[live.research2.gene].name) }} → {{ $t(`Stufe ${live.research2.level}`) }}
      <strong>{{ fmtDur(live.research2.finishAt - now) }}</strong>
      <small class="done">{{ $t(`fertig um ${doneAt(live.research2.finishAt)}`) }}</small>
      <div class="pbar" role="progressbar" :aria-label="$t('Forschungsfortschritt')" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(progress2 * 100)"><div class="pfill" :style="{ width: progress2 * 100 + '%' }" /></div>
      <QueueActions kind="research2" :cost="speedCost(live, 'research2', now)" :free="speedFree(live, 'research2', now)" :chronit="live.chronit" :refund="refundShare(live, 'research2', 0, now)" />
    </div>
    <div v-if="live.research" class="slot2">
      <span>{{ lab2On ? $t(`⧗ Zweiter Forschungsplatz aktiv · noch ${fmtDur((live.lab2Until ?? 0) - now)}`) : $t('Zwei Gene gleichzeitig erforschen? Zweiter Forschungsplatz für 24 h.') }}</span>
      <button :disabled="busy || live.chronit < LAB2_COST" @click="buyLab">{{ lab2On ? '+24 h' : $t('Freischalten') }} ({{ LAB2_COST }} ⧗)</button>
    </div>

    <div class="branches" role="group" :aria-label="$t('Genzweige')">
      <button v-for="b in BRANCHES" :key="b.key" :class="{ on: branch === b.key }" :aria-pressed="branch === b.key" :aria-label="$t(`${b.name}: ${branchSum(b)} von ${branchMax(b)} Stufen`)" @click="pickBranch($event, b.key)">
        <span class="bi">{{ b.icon }}</span>{{ $t(b.name) }}<i v-if="openIn(b)" class="bopen" :title="$t('Hier ist etwas erforschbar')" /><small>{{ branchSum(b) }}/{{ branchMax(b) }}</small>
      </button>
    </div>
    <p class="blead">{{ $t(BRANCHES.find((b) => b.key === branch)?.desc ?? '') }} {{ $t('Gene weiter unten im Zweig brauchen eine Vorstufe.') }}</p>
    <button type="button" class="gfilter" :aria-pressed="onlyOpen" @click="onlyOpen = !onlyOpen">{{ onlyOpen ? '☑' : '☐' }} {{ $t('Nur erforschbare Gene zeigen') }}</button>
    <p v-if="!branchGenes.length" class="gempty">{{ $t('Hier ist nichts erforschbar: Schalte den Filter aus, um alle Gene des Zweigs zu sehen.') }} <button type="button" class="gfilter" @click="onlyOpen = false">{{ $t('Filter ausschalten') }}</button></p>
    <ul class="glist tree">
      <li v-for="(g, gi) in branchGenes" :key="g" :data-g="g"
        :class="{ active: live.research?.gene === g || live.research2?.gene === g, locked: !geneOpen(g), jumphl: isJumpHl('gene', g), child: !!GENES[g].requires, root: gi === 0, 'fx-on': on('g:' + g) }">
        <span v-if="on('g:' + g)" :key="fx!.id" class="fx-float">{{ fx!.text }}</span>
        <ReqList v-if="live.genes[g] < GENES[g].maxLevel" :checks="reqOf(g).all" jumpable :state="live" :target="geneTarget(g, live.genes[g] + 1)" />
        <img class="gimg" :src="`/img/g/${g}.webp`" :alt="$t(GENES[g].name)" width="76" height="76" loading="lazy" decoding="async" />
        <div class="head">
          <span class="ic">{{ GENES[g].icon }}</span>
          <strong>{{ $t(GENES[g].name) }}</strong>
          <span class="lvl">{{ live.genes[g] }}/{{ GENES[g].maxLevel }}</span>
        </div>
        <p class="desc">{{ $t(GENES[g].desc) }}</p>
        <p class="eff">
          {{ $t('Jetzt:') }} {{ live.genes[g] ? $t(GENES[g].effect(live.genes[g])) : '—' }}
          <span class="next">→ {{ $t(GENES[g].effect(live.genes[g] + 1)) }}</span>
        </p>
        <div class="dna" role="img" :aria-label="$t(`Stufe ${live.genes[g]} von ${GENES[g].maxLevel}`)"><span v-for="i in GENES[g].maxLevel" :key="i" :class="{ on: i <= live.genes[g] }" /></div>
        <div class="cost">
          <template v-for="k in RESOURCE_KEYS" :key="k">
            <span :class="[k, 'cs']" :style="{ opacity: live.res[k] >= geneCost(g, live.genes[g] + 1)[k] ? 1 : 0.6, '--p': pct(k, geneCost(g, live.genes[g] + 1)[k]) }">
              {{ $t(RES_LABEL[k]) }} {{ fmt(geneCost(g, live.genes[g] + 1)[k]) }}
            </span>
          </template>
          <span>⏱ {{ fmtDur(geneTime(g, live.genes[g] + 1, Math.max(1, lab), WORLD_SPEED) * relayResearch(live.buildings.subraum) * (GENES[g].branch === 'technik' ? sternResearchMult(live.rep) : 1)) }}</span>
        </div>
        <p v-if="geneOpen(g) && live.genes[g] < GENES[g].maxLevel && live.genes[g] < geneCap(g, lab) && lackOf(live.res, geneCost(g, live.genes[g] + 1))" class="lack">{{ $t(`Es fehlen: ${lackOf(live.res, geneCost(g, live.genes[g] + 1))}`) }}{{ etaText(g) }}</p>
        <button :class="{ lockgo: gState(g) === 'lock' || gState(g) === 'cap' }" :disabled="busy || gState(g) === 'max' || (gState(g) === 'go' && (!canResearch(g) || !canAfford(g)))" @click="gState(g) === 'lock' ? jumpFirst(g) : gState(g) === 'cap' ? jumpLab() : go(g)">
          {{ !geneOpen(g) ? $t('Gesperrt') : live.genes[g] >= GENES[g].maxLevel ? $t('Voll entwickelt')
            : live.genes[g] >= geneCap(g, lab) ? $t(`Genlabor ${Math.ceil((live.genes[g] + 1) / 2)} nötig`)
            : $t('Erforschen') }}
        </button>
      </li>
    </ul>
    <TipBox id="genom" :title="$t('So funktioniert das Genom')">
      <li v-html="$tr('Gene wirken <b>dauerhaft</b> auf deinen ganzen Koloss.')" />
      <li v-html="$tr('Jede <b>Genlabor</b>-Stufe erlaubt 2 weitere Genstufen und forscht schneller.')" />
      <li v-html="$tr('Es läuft immer nur <b>eine</b> Forschung. Lange Forschungen am besten über Nacht starten.')" />
      <li v-html="$tr('Für Einsteiger lohnt sich <b>Stoffwechsel</b> (mehr Produktion), für Kämpfer <b>Panzerhaut</b> und <b>Brutinstinkt</b>.')" />
    </TipBox>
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
/* ───── Look 2030 ───── */
h4 { font-family: var(--display); }
.queue { border-radius: 14px; padding: 9px 11px; background: linear-gradient(135deg, rgba(127,227,255,0.14), rgba(169,155,255,0.1)); border: 1px solid rgba(127,227,255,0.45); box-shadow: 0 0 22px rgba(127,227,255,0.12); }
.glist { gap: 8px; }
.glist li { position: relative; border-radius: 14px; padding: 10px 11px 11px 13px; background: linear-gradient(160deg, rgba(28,36,78,0.55), rgba(10,14,34,0.55)); border: 1px solid rgba(150,180,255,0.12); transition: border-color .3s cubic-bezier(.2,.8,.3,1); }
.glist li::before { content: ''; position: absolute; left: 0; top: 12px; bottom: 12px; width: 3px; border-radius: 0 3px 3px 0; background: var(--acc, #7fe3ff); box-shadow: 0 0 10px var(--acc, #7fe3ff); opacity: 0.8; }
.glist li:hover { border-color: rgba(170,200,255,0.35); }
.glist li.active { border-color: rgba(127,227,255,0.6); }
.glist li strong { font-family: var(--display); font-weight: 600; }
.glist button { border-radius: 10px; padding: 7px; font-weight: 600; }
.glist button:not(:disabled) { background: linear-gradient(100deg, rgba(127,227,255,0.22), rgba(169,155,255,0.22) 55%, rgba(255,155,230,0.2)); border-color: rgba(170,200,255,0.55); }.glist li { --acc: #7dffb0; }
.branches { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin: 6px 0; }
.branches button { display: grid; justify-items: center; gap: 1px; padding: 6px 2px; border-radius: 11px; font-size: 10.5px; background: rgba(20,26,60,0.5); }
.branches button.on { border-color: var(--mint); color: #fff; background: linear-gradient(160deg, rgba(125,255,176,0.22), rgba(20,26,60,0.6)); box-shadow: 0 0 14px rgba(125,255,176,0.2); }
.branches .bi { font-size: 16px; } .branches small { color: var(--mint); font-size: 10px; }
.blead { margin: 0 0 6px; font-size: 11.5px; color: var(--muted); }
.tree li.child { margin-left: 16px; }
.tree li.child::after { content: ''; position: absolute; left: -11px; top: -10px; width: 10px; height: 30px; border-left: 2px solid rgba(125,255,176,0.35); border-bottom: 2px solid rgba(125,255,176,0.35); border-bottom-left-radius: 8px; }
.tree li.locked { opacity: 0.6; }
.reqline { margin: 0 0 4px; font-size: 11px; color: #ffb38a; } .reqline.ok { color: var(--mint); }
.queue.q2 { margin-top: 6px; border-color: rgba(255,155,230,0.45); }
.queue .slot { font-size: 10px; letter-spacing: 0.5px; text-transform: uppercase; color: #ffb8ee; margin-right: 4px; }
.slot2 { display: flex; align-items: center; gap: 8px; font-size: 11.5px; color: #bdf4ff; margin: 6px 0 8px; padding: 6px 8px; border-radius: 12px; border: 1px dashed rgba(127,227,255,0.35); }
.slot2 span { flex: 1; } .slot2 button { white-space: nowrap; min-height: 40px; border-radius: 9px; padding: 5px 8px; font-size: 11.5px; }
@media (max-width: 760px) { .glist .desc { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; font-size: 12px; } .blead { font-size: 11.5px; } }
.gimg { position: absolute; top: 6px; right: 8px; width: 76px; height: 76px; object-fit: contain; pointer-events: none;
  filter: drop-shadow(0 6px 14px rgba(0,0,0,0.55)) drop-shadow(0 0 10px rgba(125,255,176,0.22)); transition: transform .35s cubic-bezier(.2,.8,.3,1); }
.glist li:hover .gimg { transform: translateY(-2px) scale(1.05); }
.glist li > .head, .glist li > .desc, .glist li > .eff, .glist li > .reqline { padding-right: 80px; }
.glist li > .head .lvl { margin-left: auto; }
.tree li.locked .gimg { filter: grayscale(0.8) drop-shadow(0 6px 14px rgba(0,0,0,0.5)); }
@media (max-width: 760px) { .gimg { width: 60px; height: 60px; } .glist li > .head, .glist li > .desc, .glist li > .eff, .glist li > .reqline { padding-right: 62px; } }
.lack { margin: 0 0 6px; font-size: 11.5px; color: #ffb38a; }
.queue .done { display: block; clear: both; margin-top: 2px; font-size: 11px; color: var(--muted); }
.glist button, .branches button { min-height: 40px; }
.gfilter { width: auto; margin: 0 0 8px; min-height: 40px; padding: 4px 10px; border-radius: 10px; font-size: 11.5px; background: rgba(20,26,60,0.5); }
.gfilter[aria-pressed=true] { border-color: var(--mint); color: #fff; }
.bopen { position: absolute; top: 4px; right: 6px; width: 7px; height: 7px; border-radius: 50%; background: var(--mint); box-shadow: 0 0 8px var(--mint); }
.branches button { position: relative; }
.gempty .gfilter { display: block; margin: 6px 0 0; }
.gempty { margin: 0 0 8px; padding: 8px 10px; border-radius: 12px; border: 1px dashed rgba(125,255,176,0.35); font-size: 12px; color: var(--muted); }
</style>
