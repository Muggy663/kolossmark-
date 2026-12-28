<script setup lang="ts">
import { useEscClose } from '../escClose'
// Tagebuch: alle Kapitel mit Erzähltexten, Entscheidungen und freigeschalteten Ehrentiteln.
import { computed, nextTick, onMounted, ref } from 'vue'
import { X, BookOpen, Lock, Check, Award, User, ScrollText, Play, Compass, GitFork, Skull, Images, History } from 'lucide-vue-next'
import { QUEST_BY_ID, type Quest, type QuestContext } from '../shared/quests'
import { storyBlockFor, type GateNav, type StoryBlock } from '../shared/storyBlock'
import { intlLocale } from '../i18n'
import { CHAPTERS, CHAPTER_BY_NO, STORY_TITLES, chapterCounts, chapterState, chosenOption, introWithEchoes, waitMs, missionTalk, reachedChapter, LOGBOOK, CAST, castEntriesFor, castKnown } from '../shared/story'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmtDur } from '../format'
import PortraitImg from './PortraitImg.vue'
import P5Bestiary from './P5Bestiary.vue'
import P5Gallery from './P5Gallery.vue'
import P5Recap from './P5Recap.vue'
import { SIDE_SERIES, SIDE_BY_SERIES, SEASON_INFO, CONSEQUENCES, sideVisible, type SeasonKind } from '../shared/p5side'
import { chapterImage } from '../shared/p5lore'
import { useChapterImages } from '../p5media'
import { speakLine } from '../voice'
import { t } from '../i18n'
const props = defineProps<{ claimed: string[]; storyStart?: Record<string, number> | null; choices?: Record<string, string> | null; now: number; title?: string | null; ctx?: QuestContext | null }>()
const emit = defineEmits<{ close: []; go: [nav: GateNav] }>()
useEscClose(() => emit('close'))
const tab = ref<'kapitel' | 'figuren' | 'wege' | 'folgen' | 'tiere' | 'galerie'>('kapitel')
const { chapters: chapImgs } = useChapterImages()
const recapNo = ref<number | null>(null)
// Nebenwege: je Reihe alle Aufgaben mit Stand (erledigt, aktuell, gesperrt)
const wege = computed(() => [...SIDE_SERIES.map((s) => ({ id: s.id, who: s.who, role: s.role, color: s.color })), ...(['fruehling', 'sommer'] as SeasonKind[]).map((k) => ({ id: k, who: SEASON_INFO[k].who, role: SEASON_INFO[k].name, color: k === 'fruehling' ? '#8affc1' : '#ffd76a' }))].map((g) => {
  const qs = SIDE_BY_SERIES(g.id)
  const first = qs.find((q) => !props.claimed.includes(q.id))
  const season = qs.some((q) => q.season)
  return { ...g, season, steps: qs.map((q) => ({ q, got: props.claimed.includes(q.id), now: q.id === first?.id && sideVisible(q, props.claimed, false, props.now), cur: props.ctx && !props.claimed.includes(q.id) ? q.progress(props.ctx) : null })) }
}).filter((g) => !g.season || g.steps.some((x) => x.got || x.now)))
const say = (who: string, text: string) => speakLine(who, t(text), { translated: true, force: true })
// Entscheidungen und ihre Folgen
const decisions = computed(() => CHAPTERS.filter((c) => c.choice).map((c) => {
  const key = props.choices?.[c.no] ?? null
  const opt = chosenOption(c, props.choices)
  const folgen = key ? CONSEQUENCES.filter((x) => x.from === c.no && x.key === key) : []
  const echoes = key ? (c.echoes ?? []).length : 0
  return { c, key, opt, folgen, reachedFolge: folgen.map((x) => ({ x, got: props.claimed.includes(CHAPTER_BY_NO.get(x.chapter)?.ids.at(-1) ?? '') })) , echoes }
}))
const hideImg = (e: Event) => { const el = e.target; if (el instanceof HTMLElement) el.style.display = 'none' }

const reached = computed(() => reachedChapter(props.claimed))
const cast = computed(() => CAST.filter((c) => castKnown(c, reached.value)).map((c) => ({ c, entries: castEntriesFor(c, reached.value), more: c.entries.length - castEntriesFor(c, reached.value).length })))
const talkOf = (id: string) => missionTalk(id, true)
const worn = ref<string | null>(props.title ?? null)
const busy = ref('')
const error = ref('')
const rows = computed(() => CHAPTERS.map((ch) => ({ ch, state: chapterState(ch, props.claimed, props.storyStart, props.now), counts: chapterCounts(ch, props.claimed) })))
const open = ref<number | null>(rows.value.find((r) => r.state === 'current' || r.state === 'waiting')?.ch.no ?? null)
const honors = computed(() => STORY_TITLES.map((t) => ({ ...t, got: props.claimed.includes(t.finale) })))
const q = ref('')
const shown = computed(() => {
  const k = q.value.trim().toLowerCase()
  if (!k) return rows.value
  return rows.value.filter((r) => r.state !== 'locked' && [r.ch.title, ...introWithEchoes(r.ch, props.choices), r.ch.epilogue, ...claimedMissions(r.ch.ids).map((m) => m.title + ' ' + (m.lore ?? ''))].join(' ').toLowerCase().includes(k))
})
const pctRead = computed(() => Math.round(rows.value.reduce((a, r) => a + (r.counts[1] ? r.counts[0] / r.counts[1] : 0), 0) / Math.max(1, rows.value.length) * 100))
const sjEl = ref<HTMLElement | null>(null)
onMounted(() => nextTick(() => { sjEl.value?.querySelector('li.current, li.waiting')?.scrollIntoView({ block: 'nearest' }) }))
const doneCount = computed(() => rows.value.filter((r) => r.state === 'done').length)
/** „Was fehlt noch?“: alle Missionen des Kapitels mit Fortschritt und versteckter Hürde (nur wenn der Spielstand bekannt ist). */
interface Todo { q: Quest; claimed: boolean; now: boolean; cur: string; max: string; block: StoryBlock | null }
const num = (n: number) => n.toLocaleString(intlLocale())
function todoOf(ids: string[]): Todo[] {
  const c = props.ctx
  const first = ids.find((id) => !props.claimed.includes(id))
  return ids.map((id) => QUEST_BY_ID.get(id)).filter((q): q is Quest => !!q).map((q) => {
    const claimed = props.claimed.includes(q.id)
    const [cur, max] = c && !claimed ? q.progress(c) : [0, 1]
    return { q, claimed, now: q.id === first, cur: num(cur), max: num(max), block: c && !claimed && cur < max ? storyBlockFor(q, c) : null }
  })
}
const claimedMissions = (ids: string[]) => ids.filter((id) => props.claimed.includes(id)).map((id) => QUEST_BY_ID.get(id)!).filter(Boolean)
async function wear(id: string, name: string | null) {
  busy.value = id; error.value = ''
  try { await api.setTitle({ id }); worn.value = name; toast('🏅 Ehrentitel', name ? `Du trägst jetzt „${name}“.` : 'Kein Titel mehr sichtbar.', 'success', 3000) }
  catch (e) { error.value = failMsg(e) } finally { busy.value = '' }
}
</script>
<template>
  <div class="sj-back" @click.self="emit('close')">
    <div ref="sjEl" class="sj" role="dialog" aria-modal="true" :aria-label="$t('Tagebuch')">
      <button class="sj-x" :title="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2><BookOpen :size="18" /> {{ $t('Tagebuch') }}</h2>
      <p class="lead">{{ $t(`${doneCount} von ${CHAPTERS.length} Kapiteln abgeschlossen`) }}</p>
      <div class="rd" role="progressbar" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="pctRead"><i :style="{ width: pctRead + '%' }" /></div>
      <div v-if="honors.some((h) => h.got)" class="honors">
        <div v-for="h in honors.filter((x) => x.got)" :key="h.id" :class="['honor', { on: worn === h.name }]">
          <Award :size="13" /> <span>{{ $t(h.name) }}</span>
          <button v-if="worn !== h.name" :disabled="!!busy" @click="wear(h.id, h.name)">{{ $t('Tragen') }}</button>
          <button v-else :disabled="!!busy" @click="wear('', null)">{{ $t('ablegen') }}</button>
        </div>
      </div>
      <div class="tabs" role="tablist">
        <button role="tab" :aria-selected="tab === 'kapitel'" :class="{ on: tab === 'kapitel' }" @click="tab = 'kapitel'"><BookOpen :size="13" /> {{ $t('Kapitel') }}</button>
        <button role="tab" :aria-selected="tab === 'figuren'" :class="{ on: tab === 'figuren' }" @click="tab = 'figuren'"><User :size="13" /> {{ $t('Figuren') }}</button>
        <button role="tab" :aria-selected="tab === 'wege'" :class="{ on: tab === 'wege' }" @click="tab = 'wege'"><Compass :size="13" /> {{ $t('Nebenwege') }}</button>
        <button role="tab" :aria-selected="tab === 'folgen'" :class="{ on: tab === 'folgen' }" @click="tab = 'folgen'"><GitFork :size="13" /> {{ $t('Entscheidungen') }}</button>
        <button role="tab" :aria-selected="tab === 'tiere'" :class="{ on: tab === 'tiere' }" @click="tab = 'tiere'"><Skull :size="13" /> {{ $t('Bestiarium') }}</button>
        <button role="tab" :aria-selected="tab === 'galerie'" :class="{ on: tab === 'galerie' }" @click="tab = 'galerie'"><Images :size="13" /> {{ $t('Galerie') }}</button>
      </div>
      <ul v-if="tab === 'wege'" class="wege">
        <li v-for="g in wege" :key="g.id" class="weg" :style="{ '--fc': g.color }">
          <div class="fh"><span class="fn"><b>{{ g.who }}</b><small>{{ $t(g.role) }}</small></span><span class="cn">{{ g.steps.filter((x) => x.got).length }}/{{ g.steps.length }}</span></div>
          <div v-for="x in g.steps" :key="x.q.id" :class="['ws', { got: x.got, now: x.now }]">
            <template v-if="x.got || x.now">
              <span class="wm"><Check v-if="x.got" :size="12" /><template v-else>▸</template></span>
              <span class="wt"><b>{{ $t(x.q.title) }}</b><span>{{ $t(x.q.desc) }}</span><i v-if="x.q.side">„{{ $t(x.q.side.say) }}“</i></span>
              <button v-if="x.q.side" class="pl" :title="$t('Vorlesen')" :aria-label="$t('Vorlesen')" @click="say(x.q.side.who, x.q.side.say)"><Play :size="12" /></button>
              <span v-if="x.cur" class="tp">{{ num(x.cur[0]) }} / {{ num(x.cur[1]) }}</span>
            </template>
            <template v-else><span class="wm"><Lock :size="11" /></span><span class="wt"><b>???</b></span></template>
          </div>
        </li>
      </ul>
      <div v-else-if="tab === 'folgen'" class="folgen">
        <p class="lead">{{ $t('Deine Entscheidungen und was sie später bewirken.') }}</p>
        <div v-for="d in decisions" :key="d.c.no" :class="['dec', { off: !d.key }]">
          <b>{{ $t(`Kapitel ${d.c.no}`) }} · {{ $t(d.c.title) }}</b>
          <template v-if="d.opt"><p class="choice"><b>{{ $t(d.opt.label) }}.</b> {{ $t(d.opt.text) }}</p>
            <p v-for="f in d.reachedFolge" :key="f.x.chapter" :class="['fo', { got: f.got }]">{{ $t(`Folge in Kapitel ${f.x.chapter}`) }}: {{ $t(f.x.text) }}</p>
            <p v-if="d.echoes && !d.reachedFolge.length" class="fo">{{ $t('Die Folgen zeigen sich in späteren Kapiteln.') }}</p></template>
          <p v-else class="fo">{{ reached >= d.c.no ? $t('Noch keine Entscheidung getroffen.') : '???' }}</p>
        </div>
      </div>
      <P5Bestiary v-else-if="tab === 'tiere'" :ctx="ctx" />
      <P5Gallery v-else-if="tab === 'galerie'" :reached="reached" :ctx="ctx" />
      <ul v-if="tab === 'figuren'" class="cast">
        <li v-for="m in cast" :key="m.c.id" class="fig" :style="{ '--fc': m.c.color }">
          <div class="fh"><span class="pt"><User :size="18" /><PortraitImg class="pimg" :src="`/img/cast/${m.c.id}.webp`" :name="m.c.name" :size="56" round /></span><span class="fn"><b>{{ m.c.name }}</b><small>{{ $t(m.c.role) }}</small></span></div>
          <p class="bio">{{ $t(m.c.bio) }}</p>
          <div v-for="(e, i) in m.entries" :key="i" class="fe"><b>{{ $t(e.title) }}</b><span>{{ $t(e.text) }}</span></div>
          <p v-if="m.more > 0" class="fm"><Lock :size="11" /> {{ $t(`${m.more} weitere Einträge schalten sich mit dem Fortgang der Geschichte frei.`) }}</p>
        </li>
      </ul>
      <div v-else-if="tab === 'kapitel'" class="srch"><input v-model="q" type="search" :placeholder="$t('Im Tagebuch suchen …')" :aria-label="$t('Im Tagebuch suchen …')"></div>
      <ul v-if="tab === 'kapitel'">
        <li v-for="r in shown" :key="r.ch.no" :class="[r.state, { open: open === r.ch.no }]">
          <button class="head" :disabled="r.state === 'locked'" @click="open = open === r.ch.no ? null : r.ch.no">
            <span class="no"><Check v-if="r.state === 'done'" :size="13" /><Lock v-else-if="r.state === 'locked'" :size="12" /><template v-else>{{ r.ch.no }}</template></span>
            <span class="tt">{{ r.state === 'locked' ? $t(`Kapitel ${r.ch.no}`) + ' · ???' : $t(r.ch.title) }}</span>
            <span class="cn">{{ r.counts[0] }}/{{ r.counts[1] }}</span>
          </button>
          <div v-if="r.state !== 'locked' && r.counts[1]" class="cbar"><i :style="{ width: Math.round(r.counts[0] / r.counts[1] * 100) + '%' }" /></div>
          <div v-if="open === r.ch.no && r.state !== 'locked'" class="body">
            <img v-if="chapterImage(r.ch.no, chapImgs)" class="cimg" :src="chapterImage(r.ch.no, chapImgs) ?? ''" alt="" loading="lazy" decoding="async" @error="hideImg">
            <button v-if="r.ch.no >= 3" class="recapbtn" @click="recapNo = r.ch.no"><History :size="12" /> {{ $t('Was bisher geschah') }}</button>
            <p v-if="r.state === 'waiting'" class="wait">{{ $t(`Das Kapitel beginnt in ${fmtDur(waitMs(r.ch.no, storyStart, now))}.`) }}</p>
            <div v-if="(r.state === 'current' || r.state === 'waiting') && ctx" class="todo">
              <b class="tdh">{{ $t('Was fehlt noch?') }}</b>
              <div v-for="m in todoOf(r.ch.ids)" :key="m.q.id" :class="['ti', { done: m.claimed, now: m.now }]">
                <span class="tm"><Check v-if="m.claimed" :size="12" /><template v-else>{{ m.now ? '▸' : '·' }}</template></span>
                <span class="tn">{{ $t(m.q.title) }}</span>
                <span v-if="!m.claimed" class="tp">{{ m.cur }} / {{ m.max }}</span>
                <p v-if="m.block" class="tblk">{{ $t(m.block.text) }} <button v-if="m.block.nav" @click="emit('go', m.block.nav)">{{ $t(m.block.label ?? 'Dorthin') }}</button></p>
              </div>
            </div>
            <p v-for="(p, i) in introWithEchoes(r.ch, choices)" :key="'i' + i" class="intro">{{ $t(p) }}</p>
            <div v-for="q in claimedMissions(r.ch.ids)" :key="q.id" class="mi"><b>{{ $t(q.title) }}</b><span v-if="q.lore">{{ $t(q.lore) }}</span><span v-if="talkOf(q.id)" class="tk"><i>{{ talkOf(q.id)!.who }}:</i> „{{ $t(talkOf(q.id)!.line) }}“</span></div>
            <p v-if="LOGBOOK[r.ch.no]" class="log"><ScrollText :size="12" /> <b>{{ $t('Logbuch Iria Calvane') }} · {{ $t(`Tag ${LOGBOOK[r.ch.no].day}`) }}</b> {{ $t(LOGBOOK[r.ch.no].text) }}</p>
            <p v-for="f in CONSEQUENCES.filter((x) => x.chapter === r.ch.no && choices?.[x.from] === x.key)" :key="'f' + f.from" class="fo got">{{ $t(`Folge deiner Entscheidung in Kapitel ${f.from}`) }}: {{ $t(f.text) }}</p>
            <p v-if="chosenOption(r.ch, choices)" class="choice"><b>{{ $t(chosenOption(r.ch, choices)!.label) }}.</b> {{ $t(chosenOption(r.ch, choices)!.text) }}</p>
            <p v-if="r.state === 'done'" class="epi">{{ $t(r.ch.epilogue) }}<template v-if="r.ch.epilogueExtra"> {{ $t(r.ch.epilogueExtra) }}</template></p>
          </div>
        </li>
      </ul>
      <p v-if="tab === 'kapitel' && q && !shown.length" class="nores">{{ $t('Nichts gefunden.') }}</p>
      <p v-if="error" class="err">{{ error }}</p>
      <P5Recap v-if="recapNo" :chapter="recapNo" @close="recapNo = null" />
    </div>
  </div>
</template>
<style scoped>
.sj-back { position: fixed; inset: 0; z-index: 400; display: grid; place-items: center; background: rgba(2,3,10,0.6); backdrop-filter: blur(4px); }
.sj { position: relative; width: min(560px, calc(100vw - 20px)); max-height: calc(100dvh - 40px - env(safe-area-inset-top) - env(safe-area-inset-bottom)); overflow-y: auto; overscroll-behavior: contain; padding: 16px 18px; border-radius: 20px;
  background: linear-gradient(160deg, rgba(20,26,60,0.85), rgba(8,11,28,0.92)); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
  border: 1px solid var(--line, rgba(150,180,255,0.25)); box-shadow: 0 18px 50px rgba(0,0,0,0.45); }
h2 { margin: 0 0 2px; display: flex; align-items: center; gap: 8px; font-family: var(--display); color: var(--violet, #c9b6ff); }
.lead { margin: 0 0 10px; font-size: 12.5px; color: var(--muted); }
/* X bleibt beim Scrollen oben sichtbar und ist groß genug zum Tippen (v0.102) */
.sj-x { position: sticky; top: 0; float: right; z-index: 3; display: grid; place-items: center; width: 40px; height: 40px; margin: -6px -8px 0 6px; padding: 0 !important; border-radius: 13px; color: #fff;
  background: linear-gradient(160deg, rgba(44,56,122,0.88), rgba(14,18,44,0.9)) !important; border: 1px solid rgba(160,185,255,0.4) !important; box-shadow: 0 6px 16px rgba(0,0,0,0.42) !important; }
.honors { display: grid; gap: 5px; margin-bottom: 10px; }
.honor { display: flex; align-items: center; gap: 7px; padding: 6px 9px; border-radius: 12px; font-size: 12.5px; color: var(--gold, #ffd76a); border: 1px solid rgba(255,215,106,0.3); background: rgba(255,215,106,0.06); }
.honor span { flex: 1; } .honor.on { box-shadow: 0 0 16px rgba(255,215,106,0.25); } .honor button { padding: 3px 10px !important; font-size: 11.5px; }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
li { border-radius: 14px; border: 1px solid rgba(150,180,255,0.16); background: rgba(20,26,60,0.4); overflow: hidden; }
li.current, li.waiting { border-color: rgba(201,182,255,0.5); } li.locked { opacity: 0.5; }
.head { display: flex; align-items: center; gap: 9px; width: 100%; padding: 8px 10px; text-align: left; background: none !important; border: none !important; box-shadow: none !important; color: var(--text); font-size: 13px; }
.no { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; font-size: 11px; background: rgba(160,130,255,0.18); color: var(--violet, #c9b6ff); }
li.done .no { background: rgba(110,240,190,0.18); color: var(--mint, #6ef0be); }
.tt { flex: 1; font-family: var(--display); } .cn { font-size: 11px; color: var(--muted); }
.body { padding: 2px 12px 11px; display: grid; gap: 7px; font-size: 12.5px; line-height: 1.55; }
.intro { margin: 0; color: #dcd6f5; font-style: italic; } .epi { margin: 0; color: #e4dcff; border-top: 1px solid rgba(201,182,255,0.2); padding-top: 7px; }
.wait { margin: 0; color: var(--cyan, #7fe3ff); }
.mi { display: grid; gap: 1px; } .mi b { font-size: 12px; } .mi span { color: var(--muted); font-size: 11.5px; }
.choice { margin: 0; padding: 6px 9px; border-radius: 10px; background: rgba(160,130,255,0.1); font-size: 12px; }
.tabs { display: flex; gap: 6px; margin-bottom: 8px; } .tabs button { display: inline-flex; align-items: center; gap: 5px; padding: 5px 12px !important; font-size: 12px; opacity: .7; } .tabs button.on { opacity: 1; border-color: rgba(201,182,255,0.6) !important; }
.mi .tk { color: #dcd6f5; font-size: 11.5px; } .mi .tk i { color: var(--violet, #c9b6ff); font-style: normal; }
.log { margin: 0; padding: 6px 9px; border-radius: 10px; font-size: 12px; color: #c8e8f5; background: rgba(127,227,255,0.07); border: 1px solid rgba(127,227,255,0.2); } .log b { color: var(--cyan, #7fe3ff); font-weight: 600; }
.cast { gap: 8px; } .fig { padding: 9px 11px; border-color: color-mix(in srgb, var(--fc) 35%, transparent); display: grid; gap: 6px; }
.fh { display: flex; align-items: center; gap: 9px; } .pt { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; color: var(--fc); background: color-mix(in srgb, var(--fc) 14%, transparent); border: 1px solid color-mix(in srgb, var(--fc) 45%, transparent); }
.fn { display: grid; } .fn b { font-family: var(--display); font-size: 13.5px; color: var(--fc); } .fn small { font-size: 11px; color: var(--muted); }
.bio { margin: 0; font-size: 12.5px; line-height: 1.5; color: #dcd6f5; } .fe { display: grid; gap: 1px; padding-left: 9px; border-left: 2px solid color-mix(in srgb, var(--fc) 40%, transparent); font-size: 12px; line-height: 1.5; } .fe b { font-size: 12px; } .fe span { color: var(--muted); }
.fh .pt { position: relative; flex: none; width: 56px; height: 56px; }
.pt .pimg { position: absolute; inset: 0; box-shadow: 0 0 12px color-mix(in srgb, var(--fc) 40%, transparent); border-color: color-mix(in srgb, var(--fc) 55%, transparent); }
.fm { display: flex; align-items: center; gap: 5px; margin: 0; font-size: 11px; color: var(--muted); }
.rd { height: 4px; border-radius: 999px; background: rgba(0,0,0,0.4); overflow: hidden; margin: -4px 0 10px; } .rd i { display: block; height: 100%; background: linear-gradient(90deg, var(--violet, #c9b6ff), var(--cyan, #7fe3ff)); transition: width .5s; }
.srch { margin-bottom: 8px; } .srch input { width: 100%; box-sizing: border-box; padding: 7px 11px; border-radius: 11px; font: inherit; font-size: 12.5px; color: var(--text); background: rgba(8,11,28,0.6); border: 1px solid rgba(150,180,255,0.25); }
.nores { margin: 8px 0 0; font-size: 12px; color: var(--muted); text-align: center; }
.tabs { position: sticky; top: 0; z-index: 2; padding: 4px 0; background: rgba(10,14,34,0.94); }
@media (prefers-reduced-motion: reduce) { .rd i { transition: none; } }
.tabs { overflow-x: auto; flex-wrap: nowrap; scrollbar-width: none; } .tabs::-webkit-scrollbar { display: none; } .tabs button { flex: none; white-space: nowrap; }
.cimg { width: 100%; max-height: 150px; object-fit: cover; border-radius: 12px; }
.recapbtn { justify-self: start; display: inline-flex; align-items: center; gap: 5px; padding: 4px 11px !important; font-size: 11.5px; min-height: 28px; }
.wege, .folgen { display: grid; gap: 8px; } .weg { padding: 9px 11px; border-color: color-mix(in srgb, var(--fc) 35%, transparent); display: grid; gap: 6px; }
.weg .fn b { color: var(--fc); } .weg .fh { justify-content: space-between; }
.ws { display: grid; grid-template-columns: 16px 1fr auto auto; gap: 2px 6px; align-items: start; font-size: 12px; line-height: 1.45; color: var(--muted); } .ws.now { color: var(--text); }
.wm { text-align: center; color: var(--violet, #c9b6ff); } .ws.got .wm { color: var(--mint, #6ef0be); }
.wt { display: grid; gap: 1px; } .wt b { font-size: 12px; } .wt i { color: #dcd6f5; font-size: 11.5px; }
.pl { width: 24px; height: 24px; min-height: 24px; padding: 0 !important; display: grid; place-items: center; border-radius: 50%; }
.dec { padding: 9px 11px; border-radius: 14px; border: 1px solid rgba(150,180,255,0.16); background: rgba(20,26,60,0.4); display: grid; gap: 6px; font-size: 12.5px; } .dec.off { opacity: .6; } .dec p { margin: 0; }
.fo { font-size: 12px; line-height: 1.45; color: var(--muted); padding: 5px 9px; border-radius: 9px; border: 1px dashed rgba(201,182,255,0.3); } .fo.got { color: #e4dcff; border-style: solid; background: rgba(160,130,255,0.08); }
.err { color: #ff8a8a; margin: 8px 0 0; font-size: 12px; }
.cbar { height: 3px; margin: 0 10px 6px; border-radius: 999px; background: rgba(0,0,0,0.35); overflow: hidden; } .cbar i { display: block; height: 100%; background: linear-gradient(90deg, var(--violet, #c9b6ff), var(--mint, #6ef0be)); }
.todo { display: grid; gap: 4px; padding: 7px 9px; border-radius: 12px; background: rgba(127,227,255,0.06); border: 1px solid rgba(127,227,255,0.2); }
.tdh { font-size: 10.5px; letter-spacing: 1px; text-transform: uppercase; color: var(--cyan, #7fe3ff); }
.ti { display: grid; grid-template-columns: 16px 1fr auto; gap: 2px 6px; align-items: baseline; font-size: 12px; } .ti.done { color: var(--muted); } .ti.now .tn { color: var(--text); font-weight: 600; }
.tm { color: var(--violet, #c9b6ff); text-align: center; } .ti.done .tm { color: var(--mint, #6ef0be); } .tp { font-size: 11px; color: var(--muted); }
.tblk { grid-column: 2 / 4; margin: 0 0 3px; padding: 5px 8px; border-radius: 9px; font-size: 11.5px; line-height: 1.45; color: #ffe6a8; background: rgba(255,215,106,0.08); border: 1px solid rgba(255,215,106,0.28); }
.tblk button { margin-left: 4px; padding: 3px 10px !important; min-height: 28px; font-size: 11.5px; }
</style>
