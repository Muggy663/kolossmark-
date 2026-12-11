<script setup lang="ts">
// Optionales Tutorial: hebt Bedienelemente hervor und wartet bei Aufgaben auf die Aktion des Spielers.
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { tutorial, nextStep, prevStep, stopTutorial } from '../tutorial'
import type { PlayerState } from '../shared/economy'

const props = defineProps<{ live: PlayerState | null; inHerd: boolean }>()

interface Step {
  title: string
  text: string
  target?: string
  task?: string
  done?: () => boolean
}

const steps: Step[] = [
  { title: '🐋 Willkommen, Kommandant!', text: 'Du lenkst einen Sternenkoloss – ein lebendes Wesen, so groß wie ein Mond. Auf seinem Rücken baust du deine Stadt, während er unaufhaltsam durch das System Seraph-7 treibt.' },
  { title: 'Die Sternenkarte', target: '.wrap > canvas', text: 'Alle Kolosse ziehen auf eigenen Bahnen um die Sonne. Ziehen verschiebt die Karte, Mausrad oder zwei Finger zoomen. Deiner ist gold umrandet.' },
  { title: 'Deine Rohstoffe', target: '.res', text: 'Erz, Kristall und Plasma fließen ständig – auch wenn du offline bist. Das Lager begrenzt, wie viel du horten kannst.' },
  { title: 'Dein Koloss', target: '.cview', text: 'Hier siehst du deine Stadt. Jedes Gebäude wächst sichtbar mit seiner Stufe.' },
  {
    title: 'Erste Aufgabe: Erzbohrer', target: '.blist li:first-child', task: 'Baue den Erzbohrer aus.',
    text: 'Erz ist die Grundlage für fast alles. Klicke auf „Ausbauen“.',
    done: () => !!props.live && (props.live.queue?.building === 'erzbohrer' || props.live.buildings.erzbohrer >= 2),
  },
  { title: 'Asteroidengürtel', target: '.sub', text: 'Zieht dein Koloss durch einen Gürtel (braun = Erz, blau = Kristall, pink = Plasma), förderst du dort den dreifachen Ertrag. Die Bahn bestimmt deine Wirtschaft!' },
  { title: '❤ Das Kolossherz', target: '.blist li.heart', text: 'Das Kolossherz ist dein Hauptgebäude. Es bestimmt den Rang deines Kolosses (vom Jungtier bis zum Sternengott), wie hoch andere Gebäude wachsen dürfen und schaltet neue Gebäude frei.' },
  { title: '🧬 Genom', target: '[data-tab=genom]', text: 'Mit einem Genlabor veränderst du deinen Koloss selbst: mehr Produktion, schnellere Zucht, härtere Panzer, schnellere Flotten.' },
  { title: '🚀 Brutwerft', target: '[data-tab=werft]', text: 'In der Brutwerft züchtest du Schiffe für Angriffe und Türme, die deinen Rücken verteidigen.' },
  { title: 'Ziele finden', target: '.wrap > canvas', text: 'Graue Kolosse sind wild und herrenlos – ideale erste Beute. Klicke einen an: Deine Flotte fliegt einen Abfangkurs zum vorausberechneten Treffpunkt.' },
  { title: '🛰 Spionage & 🌌 Expeditionen', target: '[data-tab=flotten]', text: 'Späherdrohnen verraten dir Abwehr, Lager und die Siegchance eines Angriffs. Expeditionen führen in die Leere jenseits der Bahnen – mit Schätzen, aber auch Gefahren.' },
  { title: '⚖ Nomadenhandel', target: '[data-tab=handel]', text: 'An drei Stationen tauschen Nomaden Rohstoffe und Sondergüter wie ✴ Sternensplitter und 🔮 Leerenperlen zu wechselnden Tageskursen. Am Basar selbst entfällt die Gebühr.' },
  { title: '☠ Leerenpiraten', target: '.wrap > canvas', text: 'Nach der Einweisung tauchen Piraten auf und greifen deinen Koloss an – höchstens einmal pro Tag und mit Vorwarnung. Abgewehrte Piraten bringen Kopfgeld und Leerenperlen.' },
  { title: '🐋 Herden', target: '[data-tab=herde]', text: 'Schließe dich einer Herde an! Schwimmen Verbündete in deiner Nähe, steigt deine Produktion (Schwarmresonanz). Herdenmitglieder können sich nicht angreifen.' },
  { title: '⚡ Leerensturm', target: '.stormchip', text: 'Regelmäßig fegt ein Sturmkeil durch das System. Wer drin ist, verliert Erz- und Kristallproduktion, erntet aber das Zweieinhalbfache an Plasma. Verbündete in der Nähe schirmen ab.' },
  { title: '🔥 Der Urkoloss', target: '.wrap > canvas', text: 'Irgendwo zieht Urkoloss Vhaal seine Bahn – ein Gigant, den nur Herden gemeinsam erlegen. Seine Panzer wachsen nicht nach, und die Beute wird nach Schadensanteil verteilt.' },
  { title: '💬 Mach mit!', target: '.community', text: 'Kolossmark ist ein Community-Projekt. Teile Ideen, melde Fehler und stimme ab – was die Community will, wird gebaut.' },
  { title: '📋 Deine Einweisung', target: '.mt', text: 'Hier stehen deine Missionen. Erfülle die Einweisung Schritt für Schritt – jede Mission bringt eine Belohnung. Danach warten freie Missionen auf dich. Über ❓ kannst du diese Einführung wiederholen.' },
]

const step = computed(() => steps[Math.min(tutorial.step, steps.length - 1)])
const rect = ref<DOMRect | null>(null)
let timer = 0

function measure() {
  const sel = step.value.target
  const el = sel ? document.querySelector(sel) as HTMLElement | null : null
  rect.value = el ? el.getBoundingClientRect() : null
  if (step.value.done?.()) nextStep(steps.length)
}
onMounted(() => { measure(); timer = window.setInterval(measure, 300) })
onBeforeUnmount(() => clearInterval(timer))
watch(() => tutorial.step, measure)

// Spotlight nur für kleine Elemente; bei der großen Karte genügt die Karte selbst
const spot = computed(() => {
  const r = rect.value
  if (!r || r.width > window.innerWidth * 0.8) return null
  const pad = 6
  return { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }
})
const cardStyle = computed(() => {
  const s = spot.value
  const w = Math.min(330, window.innerWidth - 24)
  if (!s) return { left: `${(window.innerWidth - w) / 2}px`, top: `${window.innerHeight * 0.3}px`, width: `${w}px` }
  const right = s.left + s.width + 14
  if (right + w < window.innerWidth) return { left: `${right}px`, top: `${Math.max(12, Math.min(s.top, window.innerHeight - 240))}px`, width: `${w}px` }
  const below = s.top + s.height + 12
  return { left: `${Math.max(12, Math.min(s.left, window.innerWidth - w - 12))}px`, top: `${Math.min(below, window.innerHeight - 230)}px`, width: `${w}px` }
})
</script>

<template>
  <div v-if="tutorial.active" class="tut">
    <div v-if="spot" class="spot" :style="{ left: spot.left + 'px', top: spot.top + 'px', width: spot.width + 'px', height: spot.height + 'px' }" />
    <div class="card" :style="cardStyle">
      <div class="prog">{{ tutorial.step + 1 }} / {{ steps.length }}</div>
      <h3>{{ step.title }}</h3>
      <p>{{ step.text }}</p>
      <p v-if="step.task" class="task">👉 {{ step.task }}</p>
      <div class="btns">
        <button v-if="!tutorial.mandatory" class="skip" @click="stopTutorial">Beenden</button>
        <button v-if="tutorial.step > 0" @click="prevStep">Zurück</button>
        <button class="next" @click="nextStep(steps.length)">{{ step.task ? 'Überspringen' : tutorial.step === steps.length - 1 ? 'Los geht’s!' : 'Weiter' }}</button>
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
.prog { font-size: 10px; opacity: 0.6; letter-spacing: 1px; }
h3 { margin: 2px 0 6px; color: #ffd76a; }
p { margin: 0 0 8px; line-height: 1.45; }
.task { color: #7dffb0; font-weight: 600; animation: taskBlink 1s infinite alternate; }
@keyframes taskBlink { to { opacity: 0.6; } }
.btns { display: flex; gap: 6px; justify-content: flex-end; }
button { background: linear-gradient(180deg, rgba(40,52,110,0.85), rgba(22,30,70,0.85)); color: var(--text); border: 1px solid rgba(110,135,220,0.45); border-radius: 6px; padding: 5px 10px; cursor: pointer; font: inherit; }
.next { border-color: #ffd76a; color: #ffd76a; background: #3a2e08; }
.skip { margin-right: auto; opacity: 0.7; }
</style>
