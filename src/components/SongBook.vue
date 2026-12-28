<script setup lang="ts">
// Liederbuch: Die Lieder des Kolossgesangs mit Geschichte, Strophe und Meisterschaft. Unbekannte Lieder zeigen nur einen Hinweis.
import { computed, ref } from 'vue'
import { X } from 'lucide-vue-next'
import P10Rhythm from './P10Rhythm.vue'
import { t } from '../i18n'
import { SONGS, SONG_KEYS, MASTERY_NAMES, MASTERY_AT, masteryNext, songEffectParts, lastSungLine, type SongKey } from '../shared/song'
export interface BookEntry { key: SongKey; learned: boolean; count: number; level: number }
const props = defineProps<{ entries: BookEntry[]; chapter?: number }>()
// Stand der Geschichte: übergeben oder, sonst, das zuletzt gezeigte Kapitel (vom Missions-Tracker gemerkt).
const story = () => { if (props.chapter) return props.chapter; try { return Number(localStorage.getItem('km-story-seen') ?? 0) || 1 } catch { return 1 } }
const open = ref<SongKey | null>(null)
const learnedN = computed(() => SONG_KEYS.filter((k) => props.entries.find((e) => e.key === k)?.learned).length)
const toggle = (k: SongKey) => { open.value = open.value === k ? null : k }
// Rhythmus-Übung (Paket p10): Das Lied im Takt tippen. Nur zum Üben, ohne Belohnung und ohne Server.
const practice = ref<SongKey | null>(null)
const pSeed = ref(1)
const pScore = ref<number | null>(null)
const pHud = ref({ left: 0, score: 0, text: '' })
function startPractice(k: SongKey) { pSeed.value = Math.floor(Math.random() * 2 ** 31); pScore.value = null; pHud.value = { left: 0, score: 0, text: '' }; practice.value = k }
const closePractice = () => { practice.value = null }
const byKey = (entries: BookEntry[], k: SongKey) => entries.find((e) => e.key === k)
const effect = (k: SongKey, lvl: number) => { const p = songEffectParts(k, lvl); return t(p.tpl).replace(/\{(\d+)\}/g, (_m, i) => String(p.params[Number(i)])) }
</script>
<template>
  <div class="book">
    <h4>{{ $t('Liederbuch') }} <small>{{ $t(`${learnedN} von ${SONG_KEYS.length} Liedern gelernt`) }}</small></h4>
    <p v-if="!learnedN" class="empty">{{ $t('Noch kein Lied gelernt. Tippe ein Lied an: Es zeigt dir, wie du es freischaltest.') }}</p>
    <ul>
      <li v-for="k in SONG_KEYS" :key="k" :class="{ off: !byKey(entries, k)?.learned, open: open === k }" :style="{ '--sc': SONGS[k].color }">
        <button type="button" class="head" :aria-expanded="open === k" @click="toggle(k)">
          <span class="ic" aria-hidden="true">{{ byKey(entries, k)?.learned ? SONGS[k].icon : '🔒' }}</span>
          <b>{{ byKey(entries, k)?.learned ? $t(SONGS[k].name) : $t('Unbekanntes Lied') }}</b>
          <small v-if="byKey(entries, k)?.learned">{{ $t(MASTERY_NAMES[(byKey(entries, k)?.level ?? 1) - 1]) }} · {{ $t(`${byKey(entries, k)?.count ?? 0}× gesungen`) }}</small>
          <small v-else>{{ $t(SONGS[k].teaser) }}</small>
        </button>
        <div v-if="open === k" class="body">
          <template v-if="byKey(entries, k)?.learned">
            <p class="who">{{ $t('Zuerst gesungen von') }} {{ $t(SONGS[k].singer) }}</p>
            <p class="story">{{ $t(SONGS[k].story) }}</p>
            <blockquote><span v-for="(line, i) in SONGS[k].verse" :key="i">{{ $t(line) }}</span></blockquote>
            <blockquote v-if="(byKey(entries, k)?.level ?? 1) >= 2" class="v2"><span v-for="(line, i) in SONGS[k].verse2" :key="'b' + i">{{ $t(line) }}</span></blockquote>
            <p v-else class="next">{{ $t('Die zweite Strophe erfährst du bei der Meisterschaft „Geübt“.') }}</p>
            <p class="last">{{ $t(lastSungLine(k, story())) }}</p>
            <p class="eff">{{ effect(k, byKey(entries, k)?.level ?? 1) }}</p>
            <button type="button" class="sing" @click="startPractice(k)">{{ $t('Im Takt singen (Übung)') }}</button>
            <p v-if="masteryNext(byKey(entries, k)?.count)" class="next">{{ $t(`Meisterschaft: noch ${MASTERY_AT[(byKey(entries, k)?.level ?? 1)] - (byKey(entries, k)?.count ?? 0)} Mal singen bis „${$t(MASTERY_NAMES[byKey(entries, k)?.level ?? 1])}“.`) }}</p>
            <p v-else class="next">{{ $t('Meisterstufe erreicht: stärkere Wirkung und eine Stunde länger.') }}</p>
          </template>
          <template v-else>
            <p class="story">{{ $t(SONGS[k].teaser) }}</p>
            <p class="next">{{ $t(SONGS[k].learn) }}</p>
          </template>
        </div>
      </li>
    </ul>
    <Teleport to="body">
      <div v-if="practice" class="pr-back" @click.self="closePractice" @keydown.esc="closePractice">
        <div class="pr" role="dialog" aria-modal="true" :aria-label="$t('Walgesang üben')" :style="{ '--sc': SONGS[practice].color }">
          <header>
            <strong>{{ SONGS[practice].icon }} {{ $t(SONGS[practice].name) }}</strong>
            <span v-if="pScore === null" class="hud">⏱ {{ pHud.left }} s · ✦ {{ pHud.score }}<template v-if="pHud.text"> · {{ pHud.text }}</template></span>
            <button type="button" class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="closePractice"><X :size="16" /></button>
          </header>
          <div class="stage">
            <P10Rhythm v-if="pScore === null" :key="pSeed" :seed="pSeed" :song="practice" @hud="(h) => (pHud = h)" @done="(v) => (pScore = v)" />
            <div v-else class="res" aria-live="polite">
              <h3>{{ $t(`${pScore} von 50 Punkten`) }}</h3>
              <p>{{ $t('Übung ohne Belohnung. Das Walgesang-Spiel kommt auch als Minispiel des Tages.') }}</p>
              <button type="button" class="sing" @click="startPractice(practice)">{{ $t('Noch einmal') }}</button>
              <button type="button" class="sing" @click="closePractice">{{ $t('Schließen') }}</button>
            </div>
          </div>
        </div>
      </div>
    </Teleport>
  </div>
</template>
<style scoped>
.book { margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(127,227,255,0.18); }
.empty { margin: 0 0 6px; font-size: 11.5px; color: var(--gold); }
h4 { margin: 0 0 6px; font-family: var(--display); font-size: 13px; color: #dff6ff; }
ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; }
li { border-radius: 12px; border: 1px solid color-mix(in srgb, var(--sc) 30%, transparent); background: rgba(14,20,48,0.55); }
li.off { opacity: 0.7; border-color: rgba(255,255,255,0.12); }
.head { width: 100%; display: grid; grid-template-columns: 26px minmax(0, 1fr); column-gap: 8px; align-items: center; text-align: left; min-height: 44px; padding: 8px 10px !important; background: transparent !important; border: 0 !important; }
.head .ic { grid-row: span 2; font-size: 18px; text-align: center; }
.head b { font-size: 13px; color: var(--sc); }
.head small { font-size: 11px; color: var(--muted); line-height: 1.35; }
.body { padding: 0 12px 10px 12px; }
.body p { margin: 4px 0; font-size: 12px; line-height: 1.5; color: var(--muted); }
.body .who { color: var(--sc); font-weight: 600; }
.body .eff { color: #dff6ff; }
.body .last { font-size: 11.5px; font-style: italic; color: var(--sc); }
.body .next { font-size: 11px; }
.sing { margin: 6px 0 2px; min-height: 40px; padding: 6px 14px !important; border-radius: 999px; font-size: 12.5px; border-color: color-mix(in srgb, var(--sc) 55%, transparent) !important; color: var(--sc); }
.pr-back { position: fixed; inset: 0; z-index: 70; display: grid; place-items: center; padding: 12px; background: rgba(2,3,10,0.62); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); }
.pr { position: relative; width: min(460px, 100%); height: min(600px, 88vh); border-radius: 22px; overflow: hidden; display: grid; grid-template-rows: auto 1fr; background: linear-gradient(160deg, rgba(20,26,60,0.88), rgba(8,11,28,0.94)); border: 1px solid var(--line-strong); box-shadow: 0 30px 80px rgba(0,0,0,0.6), 0 0 50px color-mix(in srgb, var(--sc) 25%, transparent); }
.pr header { display: flex; align-items: center; gap: 10px; padding: 10px 12px; font-family: var(--display); color: var(--sc); }
.pr .hud { margin-left: auto; font-size: 13px; color: #ffe39a; font-variant-numeric: tabular-nums; text-align: right; }
.pr .x { margin-left: auto; display: grid; place-items: center; min-width: 40px; min-height: 40px; padding: 0 !important; border-radius: 10px; }
.pr .hud + .x { margin-left: 8px; }
.pr .stage { position: relative; min-height: 0; }
.pr .res { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 10px; padding: 20px; text-align: center; }
.pr .res h3 { margin: 0; font-size: 22px; color: #eef8ff; }
.pr .res p { margin: 0; font-size: 12.5px; color: var(--muted); }
@media (max-height: 520px) { .pr { height: 96vh; } }
blockquote { margin: 8px 0; padding: 6px 10px; border-left: 3px solid var(--sc); background: color-mix(in srgb, var(--sc) 8%, transparent); border-radius: 0 10px 10px 0; font-style: italic; font-size: 13px; color: #eef8ff; display: grid; gap: 2px; }
</style>
