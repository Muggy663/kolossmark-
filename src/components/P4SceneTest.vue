<script setup lang="ts">
// „Szenen & Stimmen“ (Paket p4): alle Kapitel-Intros und -Epiloge, Logbuch-Einträge und Gesprächszeilen zum Anhören.
// Spätere Kapitel sind als Spoiler gesperrt, lassen sich aber bewusst freigeben.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { X, Play, Square, Lock, Volume2 } from 'lucide-vue-next'
import PortraitImg from './PortraitImg.vue'
import { CHAPTERS, CAST, LOGBOOK, introWithEchoes, missionTalk, castEntriesFor } from '../shared/story'
import { speakLine, stopVoice, speaking, deviceVoices, voiceSupported, voiceLocked, storyReached, voiceForCast } from '../voice'
import { speakerStyle, voiceRate, voiceVolume } from '../prefs'
import { lang } from '../i18n'
import { NARRATOR_ID, profileFor, castIdFor } from '../p4voices'

const emit = defineEmits<{ close: [] }>()
type Tab = 'kapitel' | 'logbuch' | 'gespraeche' | 'stimmen'
const tab = ref<Tab>('kapitel')
const chNo = ref(Math.min(30, Math.max(1, storyReached.value)))
const castSel = ref(CAST[0]?.id ?? 'maren')
const revealed = ref<Set<number>>(new Set())
const reveal = (no: number) => { revealed.value = new Set([...revealed.value, no]) }
const isOpen = (no: number) => no <= storyReached.value || revealed.value.has(no)

const ch = computed(() => CHAPTERS.find((c) => c.no === chNo.value) ?? CHAPTERS[0])
const intro = computed(() => introWithEchoes(ch.value, null))
const epilogue = computed(() => [ch.value.epilogue, ...(ch.value.epilogueExtra ? [ch.value.epilogueExtra] : [])])
const member = computed(() => CAST.find((c) => c.id === castSel.value) ?? CAST[0])

interface Line { key: string; chapter: number; label: string; who: string; text: string }
const talkLines = computed<Line[]>(() => {
  const m = member.value
  const out: Line[] = []
  for (const c of CHAPTERS) {
    for (const id of c.ids) {
      for (const done of [false, true]) {
        const tl = missionTalk(id, done)
        if (tl && castIdFor(tl.who, CAST) === m.id) out.push({ key: id + (done ? 'd' : 'a'), chapter: c.no, label: `${id} · ${done ? 'erfüllt' : 'läuft'}`, who: tl.who, text: tl.line })
      }
    }
  }
  for (const e of castEntriesFor(m, 30)) out.push({ key: 'e' + e.chapter + e.title, chapter: e.chapter, label: e.title, who: m.name, text: e.text })
  return out.sort((a, b) => a.chapter - b.chapter)
})

const play = (who: string, text: string) => speakLine(who, text, { force: true })
const playRevealing = (no: number, who: string, text: string) => { reveal(no); play(who, text) }
const isPlaying = computed(() => !!speaking.value)

const rate = computed({ get: () => voiceRate.value, set: (v: number) => { voiceRate.value = Number(v) } })
const vol = computed({ get: () => voiceVolume.value, set: (v: number) => { voiceVolume.value = Number(v) } })

const voicesHere = computed(() => deviceVoices.value.filter((v) => v.lang.toLowerCase().replace('_', '-').split('-')[0] === lang.value))
const assigned = computed(() => [{ id: NARRATOR_ID, name: 'Erzähler' }, ...CAST].map((c) => ({ id: c.id, name: c.name, pitch: profileFor(c.id).pitch, voice: voiceForCast(c.id)?.name ?? '' })))

const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { stopVoice(); emit('close') } }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); stopVoice() })
</script>
<template>
  <div class="p4t-back" @click.self="emit('close')">
    <div class="p4t" role="dialog" aria-modal="true" :aria-label="$t('Szenen & Stimmen')">
      <header>
        <h2><Volume2 :size="18" /> {{ $t('Szenen & Stimmen') }}</h2>
        <button class="p4t-x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="stopVoice(); emit('close')"><X :size="16" /></button>
      </header>
      <p v-if="!voiceSupported" class="p4t-warn">{{ $t('Dieses Gerät kann keine Sprache ausgeben. Du siehst die Figuren und die Untertitel.') }}</p>
      <p v-else-if="voiceLocked" class="p4t-hint">{{ $t('Tippe einmal auf einen Abspielknopf, damit das Gerät die Sprachausgabe freigibt.') }}</p>
      <div class="p4t-ctl">
        <label>{{ $t('Tempo') }} <input v-model.number="rate" type="range" min="0.6" max="1.4" step="0.05" /><span>{{ rate.toFixed(2) }}</span></label>
        <label>{{ $t('Lautstärke') }} <input v-model.number="vol" type="range" min="0" max="1" step="0.05" /><span>{{ Math.round(vol * 100) }}%</span></label>
        <div class="p4t-style" role="group" :aria-label="$t('Figur einblenden')">
          <button :class="{ on: speakerStyle === '3d' }" @click="speakerStyle = '3d'">3D</button>
          <button :class="{ on: speakerStyle === '2d' }" @click="speakerStyle = '2d'">2D</button>
          <button :class="{ on: speakerStyle === 'aus' }" @click="speakerStyle = 'aus'">{{ $t('Aus') }}</button>
        </div>
        <button class="p4t-stop" :disabled="!isPlaying" @click="stopVoice()"><Square :size="13" /> {{ $t('Stopp') }}</button>
      </div>
      <nav class="p4t-tabs">
        <button :class="{ on: tab === 'kapitel' }" @click="tab = 'kapitel'">{{ $t('Kapitel') }}</button>
        <button :class="{ on: tab === 'logbuch' }" @click="tab = 'logbuch'">{{ $t('Logbuch') }}</button>
        <button :class="{ on: tab === 'gespraeche' }" @click="tab = 'gespraeche'">{{ $t('Figuren') }}</button>
        <button :class="{ on: tab === 'stimmen' }" @click="tab = 'stimmen'">{{ $t('Gerätestimmen') }}</button>
      </nav>
      <div class="p4t-body">
        <template v-if="tab === 'kapitel' || tab === 'logbuch'">
          <select v-model.number="chNo" class="p4t-sel" :aria-label="$t('Kapitel')">
            <option v-for="c in CHAPTERS" :key="c.no" :value="c.no">{{ $t(`Kapitel ${c.no}`) }} · {{ isOpen(c.no) ? $t(c.title) : $t('gesperrt') }}</option>
          </select>
        </template>

        <template v-if="tab === 'kapitel'">
          <div v-if="!isOpen(chNo)" class="p4t-lock">
            <Lock :size="16" /> {{ $t('Dieses Kapitel hast du noch nicht erreicht. Der Text verrät die Geschichte (Spoiler).') }}
            <button @click="reveal(chNo)">{{ $t('Text anzeigen') }}</button>
          </div>
          <template v-else>
            <h3>{{ $t(ch.title) }}</h3>
            <section class="p4t-card"><b>{{ $t('Anfang') }}</b><p v-for="(p, i) in intro" :key="i">{{ $t(p) }}</p>
              <button class="p4t-play" @click="play('Erzähler', intro.join(' '))"><Play :size="13" /> {{ $t('Vorlesen') }}</button></section>
            <section class="p4t-card"><b>{{ $t('Ende') }}</b><p v-for="(p, i) in epilogue" :key="i">{{ $t(p) }}</p>
              <button class="p4t-play" @click="play('Erzähler', epilogue.join(' '))"><Play :size="13" /> {{ $t('Vorlesen') }}</button></section>
          </template>
          <button v-if="!isOpen(chNo)" class="p4t-play" @click="playRevealing(chNo, 'Erzähler', intro.join(' '))"><Play :size="13" /> {{ $t('Trotzdem anhören') }}</button>
        </template>

        <template v-else-if="tab === 'logbuch'">
          <div v-if="!isOpen(chNo)" class="p4t-lock"><Lock :size="16" /> {{ $t('Gesperrt – Spoiler') }}
            <button @click="playRevealing(chNo, 'Iria Calvane', LOGBOOK[chNo]?.text ?? '')"><Play :size="13" /> {{ $t('Trotzdem anhören') }}</button></div>
          <section v-else-if="LOGBOOK[chNo]" class="p4t-card">
            <b>{{ $t('Logbuch Iria Calvane') }} · {{ $t(`Tag ${LOGBOOK[chNo].day}`) }}</b>
            <p>{{ $t(LOGBOOK[chNo].text) }}</p>
            <button class="p4t-play" @click="play('Iria Calvane', LOGBOOK[chNo].text)"><Play :size="13" /> {{ $t('Vorlesen') }}</button>
          </section>
        </template>

        <template v-else-if="tab === 'gespraeche'">
          <div class="p4t-cast">
            <button v-for="c in CAST" :key="c.id" :class="{ on: castSel === c.id }" :title="c.name" @click="castSel = c.id"><PortraitImg :src="`/img/cast/${c.id}.webp`" :name="c.name" :size="36" round /><span>{{ c.name.split(' ').slice(-1)[0] }}</span></button>
          </div>
          <h3 :style="{ color: member.color }">{{ member.name }} <small>{{ $t(member.role) }}</small></h3>
          <p v-if="!talkLines.length" class="p4t-hint">{{ $t('Zu dieser Figur gibt es noch keine Zeilen.') }}</p>
          <section v-for="l in talkLines" :key="l.key" class="p4t-card">
            <b>{{ $t(`Kapitel ${l.chapter}`) }} · {{ $t(l.label) }}</b>
            <template v-if="isOpen(l.chapter)">
              <p>„{{ $t(l.text) }}“</p>
              <button class="p4t-play" @click="play(l.who, l.text)"><Play :size="13" /> {{ $t('Anhören') }}</button>
            </template>
            <template v-else>
              <p class="p4t-dim"><Lock :size="13" /> {{ $t('Gesperrt – Spoiler') }}</p>
              <button class="p4t-play" @click="playRevealing(l.chapter, l.who, l.text)"><Play :size="13" /> {{ $t('Trotzdem anhören') }}</button>
            </template>
          </section>
        </template>

        <template v-else>
          <p class="p4t-hint">{{ $t('Die Stimmen kommen von deinem Gerät. Jede Figur bekommt je nach Sprache eine passende, soweit vorhanden.') }}</p>
          <section class="p4t-card"><b>{{ $t('Zuordnung in dieser Sprache') }}</b>
            <ul><li v-for="a in assigned" :key="a.id"><span>{{ a.name }}</span><em>{{ a.voice || $t('keine Stimme, nur Untertitel') }}</em></li></ul></section>
          <section class="p4t-card"><b>{{ $t('Stimmen dieser Sprache auf dem Gerät') }} ({{ voicesHere.length }})</b>
            <ul><li v-for="v in voicesHere" :key="v.voiceURI || v.name"><span>{{ v.name }}</span><em>{{ v.lang }}</em></li></ul>
            <p v-if="!voicesHere.length" class="p4t-dim">{{ $t('Keine. Du kannst in den Systemeinstellungen deines Geräts weitere Sprachen laden.') }}</p></section>
        </template>
      </div>
    </div>
  </div>
</template>
<style scoped>
.p4t-back { position: fixed; inset: 0; z-index: 430; display: grid; place-items: center; padding: 10px; background: rgba(2,3,10,0.7); backdrop-filter: blur(6px); }
.p4t { width: min(640px, 100%); max-height: calc(100vh - 20px); max-height: calc(100dvh - 20px - env(safe-area-inset-top) - env(safe-area-inset-bottom)); display: flex; flex-direction: column; border-radius: 20px; overflow: hidden; color: var(--text, #eef);
  background: linear-gradient(160deg, rgba(20,26,60,0.86), rgba(8,11,28,0.94)); backdrop-filter: blur(18px) saturate(1.5); -webkit-backdrop-filter: blur(18px) saturate(1.5);
  border: 1px solid rgba(201,182,255,0.3); box-shadow: 0 18px 50px rgba(0,0,0,0.45); }
header { display: flex; align-items: center; justify-content: space-between; padding: 12px 14px 4px; }
h2 { display: flex; align-items: center; gap: 8px; margin: 0; font-family: var(--display); font-size: 19px; font-weight: 600; }
h3 { margin: 6px 0; font-family: var(--display); font-size: 16px; } h3 small { font-size: 11px; color: var(--muted, #99a); font-weight: 400; }
.p4t-x { display: grid; place-items: center; width: 32px; height: 32px; min-height: 32px; padding: 0; border-radius: 50%; }
.p4t-ctl { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 6px 14px; font-size: 12px; color: var(--muted, #aab); }
.p4t-ctl label { display: inline-flex; align-items: center; gap: 6px; } .p4t-ctl input[type=range] { width: 100px; } .p4t-ctl label span { min-width: 34px; color: var(--text, #eef); }
.p4t-style, .p4t-tabs, .p4t-cast { display: flex; gap: 4px; flex-wrap: wrap; }
.p4t-style button, .p4t-tabs button, .p4t-stop { padding: 5px 10px; min-height: 30px; font-size: 12px; border-radius: 10px; }
.p4t-style button.on, .p4t-tabs button.on, .p4t-cast button.on { border-color: var(--violet, #c9b6ff); box-shadow: 0 0 12px rgba(160,130,255,0.35); }
.p4t-tabs { padding: 4px 14px 8px; }
.p4t-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px 14px 14px; display: grid; gap: 8px; align-content: start; }
.p4t-sel { width: 100%; min-height: 36px; }
.p4t-card { padding: 9px 11px; border-radius: 12px; font-size: 12.5px; line-height: 1.55; color: #dcd6f5; background: rgba(160,130,255,0.07); border: 1px solid rgba(201,182,255,0.2); }
.p4t-card b { display: block; margin-bottom: 3px; font-size: 10.5px; letter-spacing: .1em; text-transform: uppercase; color: var(--violet, #c9b6ff); }
.p4t-card p { margin: 0 0 6px; }
.p4t-card ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; } .p4t-card li { display: flex; justify-content: space-between; gap: 10px; } .p4t-card li em { font-style: normal; color: var(--muted, #99a); text-align: right; }
.p4t-play { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; min-height: 34px; font-size: 12px; border-radius: 10px; }
.p4t-lock { display: grid; gap: 8px; justify-items: start; padding: 10px 12px; border-radius: 12px; font-size: 12.5px; color: #f2dca8; background: rgba(255,215,106,0.07); border: 1px solid rgba(255,215,106,0.25); }
.p4t-dim, .p4t-hint { margin: 0; font-size: 12px; color: var(--muted, #99a); }
.p4t-warn { margin: 0 14px; font-size: 12px; color: var(--red, #ff7a8c); }
.p4t-hint { padding: 0 14px; }
.p4t-cast button { display: grid; justify-items: center; gap: 2px; padding: 4px 6px; min-height: 0; font-size: 10px; border-radius: 12px; }
@media (max-width: 760px), (max-height: 520px) { .p4t-ctl input[type=range] { width: 80px; } .p4t-back { padding: 4px; } .p4t { border-radius: 14px; } }
</style>
