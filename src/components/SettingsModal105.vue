<script setup lang="ts">
import { computed } from 'vue'
import { X, Gauge, Vibrate, Hand, ALargeSmall, Contrast, Wind, Mic, Volume2, Music, BatteryLow, Languages, UserRound, Play } from 'lucide-vue-next'
import { perfLevel, vibrateOn, oneHand, bigText, highContrast, lessMotion, voiceOn, voiceRate, voiceVolume, speakerStyle, type PerfLevel } from '../prefs'
import { soundOn, ambientOn, toggleSound, setAmbient } from '../sound'
import { saver, setSaver } from '../powerSaver'
import { speakLine, stopVoice, voiceSupported } from '../voice'
import { t } from '../i18n'
import { useEscClose } from '../escClose'
import LangPicker from './LangPicker.vue'

const emit = defineEmits<{ close: [] }>()
useEscClose(() => emit('close'))

const PERF: { key: PerfLevel; label: string; hint: string }[] = [
  { key: 'hoch', label: 'Hoch', hint: 'Volle Bildrate und alle Effekte. Braucht mehr Akku.' },
  { key: 'ausgewogen', label: 'Ausgewogen', hint: 'Standard: schöne Darstellung, bremst bei Ruhe.' },
  { key: 'sparsam', label: 'Sparsam', hint: 'Weniger Effekte und Bilder pro Sekunde, schont den Akku.' },
]
const perfHint = computed(() => PERF.find((p) => p.key === perfLevel.value)?.hint ?? '')
const STYLES: { key: '3d' | '2d' | 'aus'; label: string }[] = [
  { key: '3d', label: '3D' }, { key: '2d', label: '2D' }, { key: 'aus', label: 'Aus' },
]
const canVibrate = typeof navigator !== 'undefined' && 'vibrate' in navigator
const ratePct = computed(() => Math.round(voiceRate.value * 100))
const volPct = computed(() => Math.round(voiceVolume.value * 100))
function testVoice() { stopVoice(); speakLine('Kolossmark', t('So klingt die Stimme der Figuren.')) }
function setVibrate(on: boolean) { vibrateOn.value = on; if (on && canVibrate) { try { navigator.vibrate(40) } catch { /* egal */ } } }
</script>

<template>
  <div class="overlay" @click.self="emit('close')">
    <div class="modal set105" role="dialog" aria-modal="true" :aria-label="$t('Einstellungen')">
      <button class="x" :title="$t('Schließen')" :aria-label="$t('Schließen')" @click="emit('close')"><X :size="18" /></button>
      <h2>{{ $t('Einstellungen') }}</h2>
      <p class="intro">{{ $t('Diese Einstellungen gelten nur für dieses Gerät und bleiben im Browser gespeichert.') }}</p>

      <section class="grp" :aria-label="$t('Darstellung')">
        <h3>{{ $t('Darstellung und Leistung') }}</h3>
        <div class="row">
          <div class="lbl"><Gauge :size="17" aria-hidden="true" /><span>{{ $t('Leistung') }}</span></div>
          <div class="seg" role="group" :aria-label="$t('Leistung')">
            <button v-for="p in PERF" :key="p.key" type="button" :class="{ on: perfLevel === p.key }" :aria-pressed="perfLevel === p.key" @click="perfLevel = p.key">{{ $t(p.label) }}</button>
          </div>
          <p class="hint">{{ $t(perfHint) }}</p>
        </div>
        <div class="row line">
          <div class="lbl"><BatteryLow :size="17" aria-hidden="true" /><span>{{ $t('Akku-Sparmodus') }}</span></div>
          <button type="button" class="sw" role="switch" :aria-checked="saver" :aria-label="$t('Akku-Sparmodus')" :class="{ on: saver }" @click="setSaver(!saver)"><i /></button>
          <p class="hint">{{ $t('Schaltet gemeinsam mit der Stufe „Sparsam“. Bei schwachem Akku springt er von selbst an.') }}</p>
        </div>
        <div class="row line">
          <div class="lbl"><Wind :size="17" aria-hidden="true" /><span>{{ $t('Weniger Bewegung') }}</span></div>
          <button type="button" class="sw" role="switch" :aria-checked="lessMotion" :aria-label="$t('Weniger Bewegung')" :class="{ on: lessMotion }" @click="lessMotion = !lessMotion"><i /></button>
          <p class="hint">{{ $t('Schaltet Animationen und weiche Übergänge ab.') }}</p>
        </div>
      </section>

      <section class="grp" :aria-label="$t('Barrierefreiheit')">
        <h3>{{ $t('Lesbarkeit und Bedienung') }}</h3>
        <div class="row line">
          <div class="lbl"><ALargeSmall :size="17" aria-hidden="true" /><span>{{ $t('Größere Schrift') }}</span></div>
          <button type="button" class="sw" role="switch" :aria-checked="bigText" :aria-label="$t('Größere Schrift')" :class="{ on: bigText }" @click="bigText = !bigText"><i /></button>
        </div>
        <div class="row line">
          <div class="lbl"><Contrast :size="17" aria-hidden="true" /><span>{{ $t('Hoher Kontrast') }}</span></div>
          <button type="button" class="sw" role="switch" :aria-checked="highContrast" :aria-label="$t('Hoher Kontrast')" :class="{ on: highContrast }" @click="highContrast = !highContrast"><i /></button>
        </div>
        <div class="row line">
          <div class="lbl"><Hand :size="17" aria-hidden="true" /><span>{{ $t('Eine-Hand-Modus') }}</span></div>
          <button type="button" class="sw" role="switch" :aria-checked="oneHand" :aria-label="$t('Eine-Hand-Modus')" :class="{ on: oneHand }" @click="oneHand = !oneHand"><i /></button>
          <p class="hint">{{ $t('Fenster docken unten an, wichtige Knöpfe liegen im Daumenbereich.') }}</p>
        </div>
        <div v-if="canVibrate" class="row line">
          <div class="lbl"><Vibrate :size="17" aria-hidden="true" /><span>{{ $t('Vibration') }}</span></div>
          <button type="button" class="sw" role="switch" :aria-checked="vibrateOn" :aria-label="$t('Vibration')" :class="{ on: vibrateOn }" @click="setVibrate(!vibrateOn)"><i /></button>
          <p class="hint">{{ $t('Bei fertigem Bau, Angriff und Belohnung.') }}</p>
        </div>
      </section>

      <section class="grp" :aria-label="$t('Ton')">
        <h3>{{ $t('Ton und Stimme') }}</h3>
        <div class="row line">
          <div class="lbl"><Volume2 :size="17" aria-hidden="true" /><span>{{ $t('Ton') }}</span></div>
          <button type="button" class="sw" role="switch" :aria-checked="soundOn" :aria-label="$t('Ton')" :class="{ on: soundOn }" @click="toggleSound()"><i /></button>
        </div>
        <div class="row line">
          <div class="lbl"><Music :size="17" aria-hidden="true" /><span>{{ $t('Musik') }}</span></div>
          <button type="button" class="sw" role="switch" :aria-checked="ambientOn && soundOn" :aria-label="$t('Musik')" :class="{ on: ambientOn && soundOn }" :disabled="!soundOn" @click="setAmbient(!ambientOn)"><i /></button>
          <p class="hint">{{ $t('Klangteppich: Gesang der Kolosse') }}</p>
        </div>
        <div class="row line">
          <div class="lbl"><Mic :size="17" aria-hidden="true" /><span>{{ $t('Stimme der Figuren') }}</span></div>
          <button type="button" class="sw" role="switch" :aria-checked="voiceOn" :aria-label="$t('Stimme der Figuren')" :class="{ on: voiceOn }" @click="voiceOn = !voiceOn"><i /></button>
          <p v-if="!voiceSupported" class="hint">{{ $t('Dein Browser unterstützt keine Sprachausgabe.') }}</p>
        </div>
        <template v-if="voiceOn">
          <div class="row">
            <label class="lbl" for="set105-rate"><span>{{ $t('Sprechtempo') }}</span><b>{{ ratePct }} %</b></label>
            <input id="set105-rate" v-model.number="voiceRate" type="range" min="0.7" max="1.3" step="0.05" :aria-valuetext="ratePct + ' %'">
          </div>
          <div class="row">
            <label class="lbl" for="set105-vol"><span>{{ $t('Lautstärke') }}</span><b>{{ volPct }} %</b></label>
            <input id="set105-vol" v-model.number="voiceVolume" type="range" min="0" max="1" step="0.05" :aria-valuetext="volPct + ' %'">
          </div>
          <div class="row">
            <div class="lbl"><UserRound :size="17" aria-hidden="true" /><span>{{ $t('Figur beim Sprechen') }}</span></div>
            <div class="seg" role="group" :aria-label="$t('Figur beim Sprechen')">
              <button v-for="s in STYLES" :key="s.key" type="button" :class="{ on: speakerStyle === s.key }" :aria-pressed="speakerStyle === s.key" @click="speakerStyle = s.key">{{ $t(s.label) }}</button>
            </div>
          </div>
          <button v-if="voiceSupported" type="button" class="test" @click="testVoice"><Play :size="15" aria-hidden="true" /> {{ $t('Stimme anhören') }}</button>
        </template>
      </section>

      <section class="grp" :aria-label="$t('Sprache')">
        <h3><Languages :size="16" aria-hidden="true" /> {{ $t('Sprache') }}</h3>
        <LangPicker class="lp" />
      </section>
    </div>
  </div>
</template>

<style scoped>
/* v0.106.3: Fenster-Ebene wie bei den übrigen Fenstern (fehlte: das Fenster lag sonst unter Karte und Stadt) */
.overlay { position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 10px; background: rgba(2,3,10,0.6); backdrop-filter: blur(4px); -webkit-backdrop-filter: blur(4px); }
.modal { position: relative; width: min(520px, calc(100vw - 20px)); box-sizing: border-box; padding: 16px 18px; border-radius: 20px; color: var(--text);
  background: linear-gradient(160deg, rgba(20,26,60,0.96), rgba(8,11,28,0.98)); border: 1px solid var(--line-strong, rgba(150,180,255,0.3)); box-shadow: 0 18px 50px rgba(0,0,0,0.5); }
.x { position: sticky; top: 0; float: right; z-index: 2; width: 40px; height: 40px; padding: 0 !important; display: grid; place-items: center; border-radius: 12px; }
.set105 { max-width: 520px; max-height: min(88vh, 860px); overflow-y: auto; overscroll-behavior: contain; }
@media (max-height: 520px) { .set105 { max-height: calc(100vh - 20px); } }
.set105 h2 { margin: 0 0 4px; }
.intro { margin: 0 0 12px; font-size: 12.5px; color: var(--muted); }
.grp { margin: 0 0 12px; padding: 12px 14px; border-radius: 16px; border: 1px solid var(--line); background: linear-gradient(160deg, rgba(20,26,60,0.5), rgba(8,11,28,0.6)); }
.grp h3 { display: flex; align-items: center; gap: 6px; margin: 0 0 8px; font-family: var(--display); font-size: 13px; letter-spacing: 0.4px; color: var(--cyan); }
.row { display: grid; gap: 6px; padding: 8px 0; border-top: 1px solid rgba(255,255,255,0.05); }
.row:first-of-type { border-top: 0; }
.row.line { grid-template-columns: 1fr auto; align-items: center; }
.row.line .hint { grid-column: 1 / -1; }
.lbl { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 600; color: var(--text); }
.lbl svg { color: var(--cyan); flex: none; }
.lbl b { margin-left: auto; font-weight: 600; color: var(--muted); font-variant-numeric: tabular-nums; }
.hint { margin: 0; font-size: 12px; line-height: 1.4; color: var(--muted); }
.seg { display: flex; gap: 3px; padding: 3px; border-radius: 12px; border: 1px solid var(--line); background: rgba(10,14,34,0.55); }
.seg button { flex: 1; min-height: 40px; padding: 4px 8px; border-radius: 9px; font-size: 13px; font-weight: 600; border: 1px solid transparent; background: transparent; color: var(--muted);
  transition: background .25s cubic-bezier(.2,.8,.3,1), color .25s cubic-bezier(.2,.8,.3,1); }
.seg button:hover { color: var(--text); }
.seg button.on { color: #fff; border-color: rgba(127,227,255,0.45); background: linear-gradient(100deg, rgba(127,227,255,0.22), rgba(169,155,255,0.22)); }
.sw { position: relative; width: 52px; min-width: 52px; height: 32px; padding: 0 !important; border-radius: 16px !important; border: 1px solid var(--line-strong) !important; background: rgba(10,14,34,0.7) !important;
  transition: background .25s cubic-bezier(.2,.8,.3,1), border-color .25s cubic-bezier(.2,.8,.3,1); }
.sw i { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #aab4d8; transition: transform .25s cubic-bezier(.2,.8,.3,1), background .25s; }
.sw.on { border-color: rgba(127,227,255,0.55) !important; background: linear-gradient(100deg, rgba(127,227,255,0.35), rgba(169,155,255,0.35)) !important; }
.sw.on i { transform: translateX(20px); background: #fff; }
.sw:disabled { opacity: 0.45; }
.sw:focus-visible, .seg button:focus-visible, .test:focus-visible { outline: 2px solid var(--cyan); outline-offset: 2px; }
input[type=range] { width: 100%; min-height: 32px; accent-color: #7fe3ff; }
.test { display: inline-flex; align-items: center; justify-content: center; gap: 6px; margin-top: 6px; min-height: 40px; }
.lp { width: 100%; }
@media (max-width: 760px), (max-height: 520px) { .set105 { max-height: 92vh; padding-bottom: 18px; } }
</style>
