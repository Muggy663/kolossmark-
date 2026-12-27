<script setup lang="ts">
// Ladebildschirm beim Start: Verbindung, Spielstand und die 3D-Modelle werden wirklich vorgeladen (Zwischenspeicher des Browsers),
// damit Stadt, Karte und Kampf danach ohne Nachladen starten. Der Balken zeigt echten Fortschritt, dazu wechselnde Tipps.
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import HeroBackdrop from './HeroBackdrop.vue'
import { APP_VERSION } from '../version'
import { t } from '../i18n'

/** 0 = verbinde, 1 = Spielstand laden, 2 = Spielstand da (nur noch Modelle) */
const props = defineProps<{ stage: 0 | 1 | 2 }>()
const emit = defineEmits<{ assets: [] }>()

const base = import.meta.env.BASE_URL
const FILES = [
  ...['koloss_mini', 'koloss', 'kolossherz', 'gebaeude', 'ship_jaeger', 'ship_lanze', 'ship_leviathan', 'uralte', 'mutterschiff'].map((n) => `${base}models/kolossmark/${n}.glb`),
  `${base}draco/draco_wasm_wrapper.js`, `${base}draco/draco_decoder.wasm`,
]
const assetFrac = ref(0)
const TIPS = [
  'Zieht dein Koloss durch einen Asteroidengürtel, fördert er dort den dreifachen Ertrag.',
  'Die Wale in Seraph-7 haben Stufen. Besiege Stufe 1, dann wird Stufe 2 frei.',
  'Kommandanten sammeln auf Einsätzen Erfahrung und wählen auf Stufe 3, 6 und 9 eine Fähigkeit.',
  'Ein Außenposten sammelt Vorrat und liefert ihn, sobald dein Koloss durch seinen Gürtel zieht. Plane die Bahn mit dem Fernrohr.',
  'Eine Schildkuppel schützt deinen Koloss, wenn du länger nicht spielst.',
  'Im Leerensturm gibt es weniger Erz und Kristall, dafür mehr Plasma.',
  'Tippe in der Stadt auf ein Gebäude, um Kosten und Ausbau zu sehen.',
  'Stehst du in einer Herde, wirken Resonanz und Herdenprojekte für alle.',
]
const tip = ref(Math.floor(Math.random() * TIPS.length))
let timer = 0
const target = computed(() => {
  const s = props.stage === 0 ? 8 : props.stage === 1 ? 26 : 46
  return Math.min(100, s + assetFrac.value * (100 - 46))
})
const shown = ref(4)
let raf = 0
// Anzeige läuft weich hinterher, springt nie zurück und überholt das Ziel nicht
function tick() { if (shown.value < target.value) shown.value = Math.min(target.value, shown.value + Math.max(0.35, (target.value - shown.value) * 0.08)); raf = requestAnimationFrame(tick) }
const label = computed(() => assetFrac.value >= 1 && props.stage === 2 ? t('Bereit') : props.stage === 0 ? t('Verbinde mit Seraph-7 …') : props.stage === 1 ? t('Lade Spielstand …') : t('Wecke den Koloss …'))

async function preload() {
  let done = 0
  const finish = () => { done++; assetFrac.value = done / FILES.length }
  const cap = new Promise<void>((r) => setTimeout(r, 9000))   // langsames Netz: nach 9 s trotzdem weiter
  // Hoechstens 3 gleichzeitig: die wichtigsten Modelle (Reihenfolge der Liste) kommen zuerst und die Leitung wird nicht zerteilt
  let next = 0
  const worker = async () => {
    while (next < FILES.length) {
      const u = FILES[next++]
      await fetch(u).then((r) => r.arrayBuffer()).catch(() => undefined).finally(finish)
    }
  }
  await Promise.race([Promise.all([worker(), worker(), worker()]), cap])
  assetFrac.value = 1
  emit('assets')
}
// Hängt der Start länger als 20 s, erscheint ein Neu-laden-Knopf
const slow = ref(false)
let slowTimer = 0
const reload = () => window.location.reload()
onMounted(() => { slowTimer = window.setTimeout(() => { slow.value = true }, 20000) })
onBeforeUnmount(() => clearTimeout(slowTimer))
onMounted(() => { void preload(); raf = requestAnimationFrame(tick); timer = window.setInterval(() => { tip.value = (tip.value + 1) % TIPS.length }, 4200) })
onBeforeUnmount(() => { cancelAnimationFrame(raf); clearInterval(timer) })
</script>

<template>
  <div class="loading" role="status" aria-live="polite">
    <HeroBackdrop />
    <div class="box">
      <div class="logo"><span>K</span></div>
      <h1>KOLOSSMARK</h1>
      <p class="sub">{{ $t('Sternenkolosse · Seraph-7') }}</p>
      <div class="bar" :aria-valuenow="Math.round(shown)" aria-valuemin="0" aria-valuemax="100" role="progressbar"><i :style="{ width: shown + '%' }" /></div>
      <p class="phase">{{ label }}</p>
      <transition name="tp" mode="out-in"><p :key="tip" class="tip">{{ $t(TIPS[tip]) }}</p></transition>
    </div>
    <div v-if="slow" class="slow">
      <span>{{ $t('Das dauert länger als gewöhnlich. Prüfe deine Verbindung.') }}</span>
      <button type="button" @click="reload">{{ $t('Neu laden') }}</button>
    </div>
    <p class="ver">{{ $t(`Version ${APP_VERSION}`) }}</p>
  </div>
</template>

<style scoped>
.loading { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; background: #04050c; color: var(--text); overflow: hidden; }
.box { position: relative; z-index: 2; width: min(380px, calc(100vw - 40px)); display: grid; justify-items: center; gap: 6px; text-align: center; }
.logo { width: 64px; height: 64px; border-radius: 20px; display: grid; place-items: center; font: 800 30px var(--display); color: #0a0d22;
  background: linear-gradient(135deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 0 40px rgba(150,170,255,0.45); animation: float 3.2s ease-in-out infinite; }
h1 { margin: 10px 0 0; font: 700 26px var(--display); letter-spacing: 6px; background: linear-gradient(90deg, #fff, #c9d6ff, #c9b6ff, #7fe3ff, #fff); background-size: 200% auto;
  -webkit-background-clip: text; background-clip: text; color: transparent; animation: sh 6s linear infinite; }
.sub { margin: 0 0 14px; font-size: 12px; letter-spacing: 1px; color: var(--muted); }
.bar { width: 100%; height: 8px; border-radius: 6px; background: rgba(255,255,255,0.08); border: 1px solid rgba(150,180,255,0.18); overflow: hidden; }
.bar i { display: block; height: 100%; border-radius: 6px; background: linear-gradient(90deg, #7fe3ff, #a99bff 55%, #ff9be6); box-shadow: 0 0 14px rgba(127,227,255,0.7); transition: width .25s linear; position: relative; overflow: hidden; }
.bar i::after { content: ''; position: absolute; inset: 0; background: linear-gradient(100deg, transparent 20%, rgba(255,255,255,0.55) 50%, transparent 80%); animation: shim 1.4s infinite; }
.phase { margin: 8px 0 0; font-size: 12.5px; color: #bdf4ff; letter-spacing: 0.4px; }
.tip { margin: 16px 0 0; min-height: 3.2em; font-size: 13px; line-height: 1.45; color: #dfe7ff; padding: 10px 14px; border-radius: 14px; background: linear-gradient(160deg, rgba(20,26,60,0.55), rgba(8,11,28,0.6)); border: 1px solid rgba(150,180,255,0.16); backdrop-filter: blur(10px); }
.ver { position: absolute; z-index: 2; bottom: calc(14px + env(safe-area-inset-bottom)); margin: 0; font-size: 11px; color: var(--muted); letter-spacing: 0.5px; }
.slow { position: absolute; z-index: 2; bottom: calc(44px + env(safe-area-inset-bottom)); display: grid; justify-items: center; gap: 6px; padding: 0 20px; font-size: 12.5px; color: #ffd9a8; text-align: center; }
.slow button { padding: 6px 16px; border-radius: 10px; }
.tp-enter-active, .tp-leave-active { transition: opacity .35s cubic-bezier(.2,.8,.3,1), transform .35s cubic-bezier(.2,.8,.3,1); }
.tp-enter-from { opacity: 0; transform: translateY(6px); } .tp-leave-to { opacity: 0; transform: translateY(-6px); }
@keyframes float { 50% { transform: translateY(-5px); } }
@keyframes sh { to { background-position: 200% center; } }
@keyframes shim { from { transform: translateX(-100%); } to { transform: translateX(100%); } }
@media (prefers-reduced-motion: reduce) { .logo, h1, .bar i::after { animation: none; } }
</style>
