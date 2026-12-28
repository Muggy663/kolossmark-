<script setup lang="ts">
// Optionales Tutorial: hebt Bedienelemente hervor und wartet bei Aufgaben auf die Aktion des Spielers.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { tutorial, nextStep, prevStep, stopTutorial } from '../tutorial'
import type { PlayerState } from '../shared/economy'
import { mainView, type MainView } from '../view'
import PortraitImg from './PortraitImg.vue'
import P3TutVideo from './P3TutVideo.vue'
import { speakLine, stopVoice } from '../voice'
import { IRIA_STEPS, STEP_VIDEO } from '../shared/p3onboard'

const props = defineProps<{ live: PlayerState | null; inHerd: boolean }>()

interface Step {
  title: string
  text: string
  target?: string
  task?: string
  done?: () => boolean
  /** Ansicht, die dieser Schritt braucht */
  view?: MainView
}

// Erst handeln, dann erklären: Die erste Karte ist gleich die erste Aufgabe, danach nur noch das Nötigste.
const steps: Step[] = [
  {
    title: '⛏ Deine erste Aufgabe', target: '.blist li[data-b=erzbohrer]', task: 'Tippe beim Erzbohrer auf „Ausbauen auf 2“.',
    text: 'Erz ist die Grundlage für fast alles: Gebäude, Schiffe und Gene.',
    done: () => !!props.live && (props.live.queue?.building === 'erzbohrer' || props.live.buildings.erzbohrer >= 2),
  },
  { title: 'Deine Rohstoffe', target: '.res', text: 'Erz baut, Kristall forscht und Plasma brütet. Alles fließt ständig, auch offline. Das Lager ist begrenzt: Wird es voll, verdunstet der Überschuss. Das Frachtgewölbe vergrößert es.' },
  { title: 'Deine Stadt', view: 'stadt', target: '.cityview', text: 'Hier wächst deine Stadt auf dem Rücken deines Kolosses. Jeder Ausbau ist sichtbar. Unten wechselst du zwischen Stadt, System und Galaxie.' },
  { title: 'Das System Seraph-7', view: 'system', target: '.wrap > canvas', text: 'Alle Kolosse ziehen eigene Bahnen um die Sonne, deiner ist gold umrandet. Graue Kolosse sind wild und deine erste Beute. In farbigen Asteroidengürteln förderst du dreifach.' },
  { title: '📋 Deine Missionen', target: '.mt', text: 'Folge den Missionen Schritt für Schritt, jede bringt eine Belohnung. Die Karte „Was jetzt?“ sagt dir immer, was als Nächstes fehlt. Kurze Bauzeiten schließt du kostenlos mit „Gratis fertig“ ab. Neue Bereiche schalten sich nach und nach frei. Über ❓ im Menü kannst du die Einführung wiederholen.' },
]

const step = computed(() => steps[Math.min(tutorial.step, steps.length - 1)])
// v0.105 p3: Iria Calvane begleitet jeden Schritt mit ein bis zwei Sätzen (und spricht sie, wenn die Sprachausgabe an ist)
const iriaText = computed(() => IRIA_STEPS[Math.min(tutorial.step, IRIA_STEPS.length - 1)])
const videoKey = computed(() => STEP_VIDEO[tutorial.step])
let speakTimer = 0
watch(() => [tutorial.active, tutorial.step] as const, ([on]) => {
  clearTimeout(speakTimer)
  if (!on) { stopVoice(); return }
  speakTimer = window.setTimeout(() => speakLine('Iria Calvane', iriaText.value, { portrait: '/img/cast/iria.webp', silentStage: true }), 500)
}, { immediate: true })
const rect = ref<DOMRect | null>(null)
let timer = 0

const cardEl = ref<HTMLElement | null>(null)
const cardH = ref(200)
let scrolledFor = -1
function measure() {
  const sel = step.value.target
  const el = sel ? document.querySelector(sel) as HTMLElement | null : null
  // Ziel einmal je Schritt in die Mitte holen (z. B. den Erzbohrer in der Bauliste)
  if (el && scrolledFor !== tutorial.step && el.getBoundingClientRect().height < window.innerHeight * 0.6) { scrolledFor = tutorial.step; el.scrollIntoView({ block: 'center', behavior: 'smooth' }) }
  rect.value = el ? el.getBoundingClientRect() : null
  if (cardEl.value) cardH.value = cardEl.value.offsetHeight
  if (step.value.done?.()) nextStep(steps.length)
}
// Eingabetaste = Weiter (nur bei reinen Erklärschritten und wenn kein Eingabefeld den Fokus hat)
function onKey(e: KeyboardEvent) {
  if (!tutorial.active || step.value.task || e.key !== 'Enter') return
  const el = document.activeElement as HTMLElement | null
  if (el && /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName)) return
  nextStep(steps.length)
}
onMounted(() => { measure(); timer = window.setInterval(measure, 300); window.addEventListener('keydown', onKey) })
onBeforeUnmount(() => { clearInterval(timer); clearTimeout(speakTimer); window.removeEventListener('keydown', onKey) })
watch(() => tutorial.step, measure)
watch(() => [tutorial.active, tutorial.step], () => {
  if (!tutorial.active) return
  if (step.value.view) mainView.value = step.value.view
  // Handy: Schritte im Basis-Fenster öffnen es ganz, alle anderen klappen es ein
  const t = step.value.target ?? ''
  window.dispatchEvent(new CustomEvent('km-panel', { detail: /^\.(res|sub|blist)/.test(t) ? 'open' : 'close' }))
}, { immediate: true })

// Spotlight nur für kleine Elemente; bei der großen Karte genügt die Karte selbst
const spot = computed(() => {
  const r = rect.value
  if (!r || (r.width > window.innerWidth * 0.8 && r.height > window.innerHeight * 0.5)) return null
  const pad = 6
  return { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }
})
const cardStyle = computed(() => {
  const s = spot.value
  const w = Math.min(330, window.innerWidth - 24)
  if (!s) return { left: `${(window.innerWidth - w) / 2}px`, top: `${window.innerHeight * 0.3}px`, width: `${w}px` }
  const H = window.innerHeight, h = cardH.value, gap = 12
  const left = `${Math.max(12, Math.min(s.left, window.innerWidth - w - 12))}px`
  // Rechts daneben (breite Bildschirme), sonst darunter, sonst darüber, sonst unten angeheftet. Nie über dem Ziel.
  const right = s.left + s.width + 14
  if (right + w < window.innerWidth) return { left: `${right}px`, top: `${Math.max(12, Math.min(s.top, H - h - 12))}px`, width: `${w}px` }
  const below = s.top + s.height + gap
  if (below + h <= H - 12) return { left, top: `${below}px`, width: `${w}px` }
  const above = s.top - gap - h
  if (above >= 12) return { left, top: `${above}px`, width: `${w}px` }
  return s.top > H / 2 ? { left, top: '12px', width: `${w}px` } : { left, top: `${H - h - 12}px`, width: `${w}px` }
})
</script>

<template>
  <div v-if="tutorial.active" class="tut">
    <div v-if="spot" class="spot" :style="{ left: spot.left + 'px', top: spot.top + 'px', width: spot.width + 'px', height: spot.height + 'px' }" />
    <div ref="cardEl" class="card" role="dialog" aria-live="polite" :aria-label="$t(step.title)" :style="cardStyle">
      <div class="prog">{{ tutorial.step + 1 }} / {{ steps.length }}</div>
      <h3>{{ $t(step.title) }}</h3>
      <p>{{ $t(step.text) }}</p>
      <p v-if="step.task" class="task">👉 {{ $t(step.task) }}</p>
      <P3TutVideo :name="videoKey" />
      <div class="iria"><PortraitImg src="/img/cast/iria.webp" name="Iria Calvane" :size="34" round /><p><b>Iria</b> {{ $t(iriaText) }}</p></div>
      <div class="btns">
        <button v-if="!tutorial.mandatory" type="button" class="link skip" @click="stopTutorial">{{ $t('Beenden') }}</button>
        <button v-if="step.task" type="button" class="link pass" @click="nextStep(steps.length)">{{ $t('Überspringen') }}</button>
        <span class="grow" />
        <button v-if="tutorial.step > 0 && !step.task" type="button" class="back" @click="prevStep">{{ $t('Zurück') }}</button>
        <button v-if="!step.task" type="button" class="next" @click="nextStep(steps.length)">{{ tutorial.step === steps.length - 1 ? $t('Los geht’s!') : $t('Weiter') }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tut { position: fixed; inset: 0; z-index: 35; pointer-events: none; }
.spot { position: fixed; border-radius: 10px; border: 2px solid #ffd76a; box-shadow: 0 0 0 9999px rgba(2,3,10,0.55), 0 0 24px #ffd76a;
  transition: all .35s cubic-bezier(.2,.8,.3,1); animation: spotPulse 1.4s infinite alternate; }
@keyframes spotPulse { to { box-shadow: 0 0 0 9999px rgba(2,3,10,0.55), 0 0 40px #ffd76a; } }
.card { position: fixed; pointer-events: auto; background: linear-gradient(160deg, #141c40, #0a0f24); border: 1px solid #ffd76a; border-radius: 12px;
  padding: 14px 16px; color: #dfe7ff; font: 13px var(--font); box-shadow: 0 10px 40px rgba(0,0,0,0.6); transition: all .35s cubic-bezier(.2,.8,.3,1); box-sizing: border-box; }
.prog { font-size: 10px; opacity: 0.75; letter-spacing: 1px; }
h3 { margin: 2px 0 6px; color: #ffd76a; }
p { margin: 0 0 8px; line-height: 1.45; }
.task { color: #7dffb0; font-weight: 600; animation: taskBlink 1s infinite alternate; }
@keyframes taskBlink { to { opacity: 0.6; } }
.iria { display: flex; gap: 9px; align-items: flex-start; margin: 0 0 8px; padding: 8px 10px; border-radius: 12px; border: 1px solid rgba(127,227,255,0.22); background: rgba(127,227,255,0.06); }
.iria p { margin: 0; font-size: 12px; font-style: italic; color: var(--muted); line-height: 1.4; }
.iria b { font-style: normal; color: var(--cyan); margin-right: 4px; }
/* Handy quer: wenig Höhe – Iria-Zeile und Video weglassen, sonst springt die Karte über/unter das Ziel */
@media (max-height: 520px) { .iria, .card :deep(.tv) { display: none; } }
.btns { display: flex; gap: 6px; align-items: center; }
.btns .grow { flex: 1; }
.btns button { font: inherit; cursor: pointer; border-radius: 10px !important; padding: 7px 14px !important; transition: filter .25s cubic-bezier(.2,.8,.3,1); }
.btns .next { font-weight: 700; color: #0a0a1c !important; border: 0 !important; background: linear-gradient(100deg, var(--cyan), var(--violet) 55%, var(--pink)) !important; box-shadow: 0 0 14px rgba(169,155,255,0.35); }
.btns .back { color: var(--text) !important; background: rgba(20,26,60,0.6) !important; border: 1px solid var(--line) !important; }
.btns .link { padding: 4px 2px !important; font-size: 12px; color: var(--muted) !important; background: none !important; border: 0 !important; box-shadow: none !important; text-decoration: underline; text-underline-offset: 3px; }
.btns button:hover { filter: brightness(1.12); }
.btns .next, .btns .back { min-height: 38px; }
@media (prefers-reduced-motion: reduce) { .spot, .task { animation: none; } .spot, .card { transition: none; } }
</style>
