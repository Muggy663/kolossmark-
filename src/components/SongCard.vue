<script setup lang="ts">
// Kolossgesang: ab Kolossherz 5 einmal am Tag eines von drei Liedern anstimmen (Regeln in shared/song.ts).
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { Megaphone, Tornado, Music, Users } from 'lucide-vue-next'
import { SONGS, SONG_KEYS, SONG_MIN_HERZ, MASTERY_NAMES, songCost, songActive, songReady, songEffectParts, type SongKey, type SongState } from '../shared/song'
import SongBook, { type BookEntry } from './SongBook.vue'
import { api, failMsg } from '../firebase'
import { toast } from '../toast'
import { fmt, fmtDur } from '../format'
import { sfx } from '../sound'
import { t } from '../i18n'

const props = defineProps<{ herz: number; plasma: number; song?: SongState | null; now: number }>()
const ICONS = { ruf: Megaphone, wirr: Tornado, lock: Music, herd: Users }
const busy = ref(false)
const armed = ref<SongKey | null>(null)
let armTimer: ReturnType<typeof setTimeout> | null = null
const error = ref('')
const unlocked = computed(() => props.herz >= SONG_MIN_HERZ)
const cost = computed(() => songCost(props.herz))
const holder = computed(() => ({ song: props.song ?? null }))
const active = computed(() => (songActive(holder.value, props.now) ? SONGS[props.song!.key] : null))
const ready = computed(() => songReady(holder.value, props.now))
const book = ref<BookEntry[]>([])
const showBook = ref(false)
const stage = ref<{ key: SongKey; lines: string[] } | null>(null)
let stageTimer: ReturnType<typeof setTimeout> | null = null
/** Wirkung eines Liedes, übersetzbar mit Platzhaltern (gleiche Texte wie songEffectText). */
function songEffect(k: SongKey, lvl: number): string {
  const p = songEffectParts(k, lvl)
  return t(p.tpl).replace(/\{(\d+)\}/g, (_m, i) => String(p.params[Number(i)]))
}
const BARS = Array.from({ length: 21 }, (_, i) => i)
const entryOf = (k: SongKey) => book.value.find((e) => e.key === k)
const learned = (k: SongKey) => entryOf(k)?.learned ?? k === 'ruf'
const lvlOf = (k: SongKey) => entryOf(k)?.level ?? 1
const known = computed(() => SONG_KEYS.filter((k) => learned(k)))
async function loadBook() {
  try { const r = await api.getSongbook(); book.value = r.data.songs as BookEntry[] } catch { /* Liederbuch bleibt leer, Gesang geht trotzdem */ }
}
onMounted(loadBook)
onBeforeUnmount(() => { if (stageTimer) clearTimeout(stageTimer); if (armTimer) clearTimeout(armTimer) })
// Erster Tipp zeigt die Kosten und das Ergebnis, der zweite singt (Plasma ist knapp)
function pick(k: SongKey) {
  if (armed.value !== k) {
    armed.value = k
    if (armTimer) clearTimeout(armTimer)
    armTimer = setTimeout(() => { armed.value = null }, 6000)
    return
  }
  armed.value = null
  void sing(k)
}
async function sing(k: SongKey) {
  busy.value = true; error.value = ''
  try {
    const before = lvlOf(k)
    await api.singSong({ song: k })
    sfx('reward')
    stage.value = { key: k, lines: SONGS[k].verse }
    if (stageTimer) clearTimeout(stageTimer)
    stageTimer = setTimeout(() => { stage.value = null }, 5200)
    toast(SONGS[k].name, SONGS[k].desc, 'epic', 5000)
    await loadBook()
    if (lvlOf(k) > before) toast(SONGS[k].name, t(`Meisterschaft: ${t(MASTERY_NAMES[lvlOf(k) - 1])}`), 'epic', 5000)
  } catch (e) { error.value = failMsg(e) } finally { busy.value = false }
}
</script>

<template>
  <div :class="['song', { singing: !!active }]" :style="active ? { '--sc': active.color } : undefined">
    <header>
      <b>{{ $t('Kolossgesang') }}</b>
      <span v-if="!unlocked" class="lock">{{ $t(`ab Kolossherz ${SONG_MIN_HERZ}`) }}</span>
      <span v-else-if="active" class="now"><component :is="ICONS[active.key]" :size="14" /> {{ $t(active.name) }} · {{ $t(`noch ${fmtDur(song!.until - now)}`) }}</span>
      <span v-else-if="!ready" class="wait">{{ $t(`Nächstes Lied in ${fmtDur((song?.readyAt ?? now) - now)}`) }}</span>
      <span v-else class="ready">{{ $t('Bereit zu singen') }}</span>
    </header>
    <p v-if="!unlocked" class="hint">{{ $t('Ab Kolossherz 5 singt dein Koloss einmal am Tag ein Lied: schnellere Flotten, verwirrte Angreifer oder mehr Beute bei wilden Walen. Alle sehen auf der Karte, wer gerade singt.') }}</p>
    <p v-else-if="active" class="hint">{{ $t(active.desc) }}</p>
    <div v-if="active" class="wave" aria-hidden="true"><i v-for="i in BARS" :key="i" :style="{ '--i': i }" /></div>
    <div v-if="unlocked && ready && !active" class="grid">
      <button v-for="k in known" :key="k" type="button" :class="['opt', k]" :style="{ '--sc': SONGS[k].color }" :disabled="busy || plasma < cost" :aria-pressed="armed === k" @click="pick(k)">
        <span class="ic"><component :is="ICONS[k]" :size="18" /></span>
        <b>{{ $t(SONGS[k].name) }}</b>
        <small>{{ songEffect(k, lvlOf(k)) }}</small>
        <em>{{ $t(MASTERY_NAMES[lvlOf(k) - 1]) }} · {{ $t(`${fmt(cost)} Plasma`) }}<template v-if="armed === k"> · <strong>{{ $t(`Noch einmal tippen: ${fmt(plasma - cost)} Plasma bleiben`) }}</strong></template></em>
      </button>
    </div>
    <p v-if="unlocked && ready && !active && plasma < cost" class="hint warn">{{ $t(`Ein Lied kostet ${fmt(cost)} Plasma.`) }}</p>
    <p v-if="error" class="err">{{ error }}</p>
    <button v-if="unlocked" type="button" class="bookbtn" :aria-expanded="showBook" @click="showBook = !showBook">{{ showBook ? $t('Liederbuch schließen') : $t('Liederbuch öffnen') }}</button>
    <SongBook v-if="unlocked && showBook" :entries="book" />
    <Teleport to="body">
      <div v-if="stage" class="songstage" role="status" :style="{ '--sc': SONGS[stage.key].color }" @click="stage = null">
        <div class="wave big" aria-hidden="true"><i v-for="i in BARS" :key="i" :style="{ '--i': i }" /></div>
        <b>{{ $t(SONGS[stage.key].name) }}</b>
        <p v-for="(line, i) in stage.lines" :key="i">{{ $t(line) }}</p>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.song { margin: 0 0 10px; padding: 10px 12px; border-radius: 14px; border: 1px solid rgba(127,227,255,0.28); background: linear-gradient(160deg, rgba(20,40,90,0.45), rgba(10,14,36,0.5));
  transition: border-color .35s cubic-bezier(.2,.8,.3,1), box-shadow .35s cubic-bezier(.2,.8,.3,1); }
.song.singing { border-color: color-mix(in srgb, var(--sc) 60%, transparent); box-shadow: 0 0 18px color-mix(in srgb, var(--sc) 22%, transparent); }
header { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 13px; }
header b { font-family: var(--display); color: #dff6ff; }
.lock, .wait { color: var(--muted); font-size: 12px; }
.ready { color: var(--mint); font-size: 12px; font-weight: 600; }
.now { display: inline-flex; align-items: center; gap: 5px; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 600;
  color: var(--sc); border: 1px solid color-mix(in srgb, var(--sc) 55%, transparent); background: color-mix(in srgb, var(--sc) 12%, transparent); }
.hint { margin: 6px 0 0; font-size: 12px; color: var(--muted); line-height: 1.45; }
.hint.warn { color: #ffd9a0; }
.grid { display: grid; gap: 6px; margin-top: 10px; }
.opt { display: grid; grid-template-columns: 32px minmax(0, 1fr); column-gap: 10px; row-gap: 2px; align-items: start; text-align: left; padding: 9px 11px !important; border-radius: 14px !important; background: rgba(20,26,60,0.6) !important; }
.opt .ic { grid-row: span 3; display: grid; place-items: center; width: 32px; height: 32px; border-radius: 10px; color: var(--sc); background: color-mix(in srgb, var(--sc) 16%, transparent); }
.opt[aria-pressed="true"] { outline: 2px solid var(--sc); }
.opt em strong { color: #ffe9a8; }
.opt b { font-size: 13px; }
.opt small { font-size: 11px; color: var(--muted); line-height: 1.35; }
.opt em { font-style: normal; font-size: 11px; color: var(--sc); margin-top: 2px; }
.opt:not(:disabled):hover { border-color: color-mix(in srgb, var(--sc) 55%, transparent) !important; }
.opt:disabled { opacity: 0.55; }
.err { color: #ff8a8a; margin: 6px 0 0; font-size: 12px; }
.bookbtn { margin-top: 10px; font-size: 12px; padding: 6px 12px !important; }
.wave { display: flex; align-items: center; justify-content: center; gap: 3px; height: 28px; margin-top: 8px; }
.wave i { display: block; width: 3px; height: 100%; border-radius: 3px; background: var(--sc); box-shadow: 0 0 8px color-mix(in srgb, var(--sc) 60%, transparent);
  transform-origin: center; transform: scaleY(0.25); animation: songwave 1.6s cubic-bezier(.4,0,.6,1) infinite; animation-delay: calc(var(--i) * -0.11s); }
.wave.big { height: 64px; gap: 4px; }
.wave.big i { width: 4px; }
.songstage { position: fixed; inset: 0; z-index: 9000; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 16px; text-align: center;
  background: radial-gradient(ellipse at center, color-mix(in srgb, var(--sc) 22%, rgba(4,5,12,0.82)), rgba(4,5,12,0.88) 70%); animation: songstagein 5.2s ease both; cursor: pointer; }
.songstage b { font-family: var(--display); font-size: 20px; color: var(--sc); text-shadow: 0 0 18px color-mix(in srgb, var(--sc) 55%, transparent); margin-top: 10px; }
.songstage p { margin: 0; font-size: 15px; font-style: italic; color: #eef8ff; max-width: 90vw; }
@keyframes songwave { 0%, 100% { transform: scaleY(0.2); } 50% { transform: scaleY(1); } }
@keyframes songstagein { 0% { opacity: 0; } 12% { opacity: 1; } 85% { opacity: 1; } 100% { opacity: 0; } }
@media (prefers-reduced-motion: reduce) {
  .wave i { animation: none; transform: scaleY(0.55); }
  .songstage { animation: none; }
}
@media (max-height: 520px) { .wave.big { height: 36px; } .songstage b { font-size: 16px; } .songstage p { font-size: 13px; } }
</style>
